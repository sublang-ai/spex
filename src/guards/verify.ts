// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-12, guards-17 to guards-25, guards-28,
 * guards-36, guards-38, guards-39, guards-42, guards-50 to guards-57,
 * guards-61 to guards-63, guards-71, guards-72, guards-76), DR-243,
 * DR-244, DR-252, DR-258, DR-260 and DR-265: what
 * `spex verify` does for one guard. It
 * loads the guard and compares its inputs with the approval record.
 * Without the code, TLC reads each translation alone, evaluates the
 * cases under each, compares the translations and model-checks the
 * first one in name order, at the declared values.
 * On a copy of the code, the binding's module causes each case,
 * permitted and forbidden, in the item's order, and every step of the
 * model once, and the project's tests run with the probes on, writing
 * their records. TLC walks every sequence of records, the module's and
 * the tests', through the model and says of each record whether it was
 * matched, forbidden, not the model's or not legal. The same is done on
 * a copy with each kept fault, unless the kept faults' inputs are still
 * those the check record says every kept fault was caught on. Each copy is checked for forbidden
 * cases. Only a violation absent from the project's own run catches
 * a fault. Last, where nothing found so far says that the model or the
 * code must change, the proofs are checked, for any values
 * (`proofs.ts`). This file settles the result and whether the guard passes.
 * It calls no language model and draws nothing at random. It prints nothing:
 * `report.ts` does. It writes nothing in the project but the guard's
 * check record (guards-76).
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { compareApproval, readApproval, type ApprovalState, type Inputs } from "./approval.js";
import {
  checkCases,
  type CasesCheck,
  checkForm,
  checkModel,
  compareTranslations,
  judgeRecords,
  prepareKeep,
  quoted,
  runFolder,
  seconds,
  type Cannot,
  type CaseFailure,
  type Comparison,
  type Halted,
  type Row,
  type Shop,
  type Shown,
  type Table,
} from "./checks.js";
import { makeCopy, makeHome, relativeToCopy, removeCopy, removeFolder, type Copy } from "./copy.js";
import { declarationModule } from "./declaration.js";
import { checkProofs, type ProofCheck } from "./proofs.js";
import {
  NoTranslation,
  changedSinceLoaded,
  sinkFault,
  loadGuard,
  loadGuardCore,
  type GuardCore,
  type Binding,
  type BindingKind,
  type Fault,
  type Guard,
  type Limits,
} from "./files.js";
import { bringInStep, noteOwnWrite, type AgentRun, type Brought } from "./agent.js";
import { ofCodePath } from "./head.js";
import { applyPatch } from "./patch.js";
import { lastWords, runProcess, type Ran } from "./processes.js";
import { progress } from "./progress.js";
import {
  codeDigest,
  codeInputs,
  faultsDigest,
  faultsDigestNow,
  faultsDigestOf,
  faultsFiles,
  isFileError,
  mapDigest,
  modelDigest,
  readRecord,
  recordPath,
  writeRecord,
  type CheckRecord,
  type RecordRead,
  type RecordWrite,
} from "./record.js";
import {
  caseOpenings,
  copyValues,
  moduleCaseName,
  moduleSequence,
  moduleStepName,
  newBook,
  reach,
  readRecords,
  runsOf,
  stepFailure,
  type Book,
  type Judged,
  type RecordsRead,
  type Sequence,
} from "./records.js";
import type { Job, Line } from "./runner.js";
import { canon, key, showTla, type Tla } from "./tla.js";
import type { Tools } from "./tlc.js";
import type { Translation } from "./translation.js";
import {
  GuardError,
  UNEXPECTED,
  byText,
  sameFields,
  showFields,
  showValue,
  type Call,
  type Case,
  type Fields,
  type Type,
  type Value,
} from "./types.js";

/** The results a guard can have (guards-23), the highest first. */
export type Result =
  | "Rule broken on the model"
  | "Violated on the code"
  | "Code differs from the model"
  | "Case failed"
  | "Inconclusive"
  | "Rule proved, code validated";

/** The result of a guard that passes. */
export const PASSING: Result = "Rule proved, code validated";

/** A record the code gave that the model does not match, with the
 * records before it in its sequence: where it was found, the nearest
 * records before it with their effects, its own event, the model's
 * effect, or null where the model does not find the event legal, and
 * the code's. */
export type Finding = {
  /** The tests' sequence it was found in, by its name; null for a
   * sequence the module caused. */
  sequence: string | null;
  /** Its sequence's name, the module's too, as `sequences.txt` of
   * `--output` lists it. */
  name: string;
  /** The case the module caused it in, by its kind and label, or null. */
  case: { kind: Case["kind"]; label: string } | null;
  /** Its place in the sequence, from 1. */
  at: number;
  /** The records before it that are not shown. */
  earlier: number;
  /** The records shown before it. */
  steps: Shown[];
  last: Call;
  model: string | null;
  gave: string;
  /** The translation whose model's effect `model` is, where another
   * translation that judged the sequence gives another there; null
   * where every translation that judged it gives this one. */
  by: string | null;
};

/** What one translation says of the record at which the translations
 * part: it is matched, or it is the first this translation does not
 * match, with its model's effect there, or null where its model does
 * not find the event legal. */
export type Answer = { translation: string; said: Judged["said"]; model: string | null };

/** A sequence of records the translations judge differently, as a
 * report shows it (guards-61): the records every translation matched,
 * the nearest of them, the record at which they part with the effect
 * the code gave, and each translation's answer there. */
export type Dispute = { earlier: number; steps: Shown[]; last: Call; gave: string; answers: Answer[] };

/** A stated effect field, of those a case compares, the code did not give;
 * `sequence` names the tests' sequence it opened, or is null where
 * the module caused it, and `name` names either. */
export type CaseEffect = { case: string; step: number; field: string; stated: Value; observed: Value; sequence: string | null; name: string };

/** How a process ended where it did not end as it should: `error` is
 * the module's own failure, as the copy's process reported it. */
export type Ended = { ended: "not-started" | "signal" | "timeout" | "error" } | { ended: "status"; status: number };

/** What a cause or a kept fault's reason is, for the report file
 * (guards-97). It is said where the sentence for a person is built, so
 * that nothing has to be read back out of the sentence. */
export type What =
  | {
      kind:
        | "binding-failed"
        | "tests-left-processes"
        | "sequence-not-whole"
        | "case-not-seen"
        | "rule-applied-at-no-record"
        | "not-validated"
        | "patch-does-not-apply"
        | "patch-changes-nothing"
        | "also-on-the-code"
        /** Its sequence is the fault's `dispute`. */
        | "judged-differently";
    }
  | ({ kind: "command-failed"; command: number } & Ended)
  | ({ kind: "module-failed" | "tests-failed" } & Ended)
  | { kind: "outside-file"; file: string }
  | { kind: "tlc-halted"; during: "records" }
  | { kind: "nothing-forbidden"; unit: "steps" | "records"; count: number; differing: number };

const BINDING_FAILED: What = { kind: "binding-failed" };
const RECORDS_HALTED: What = { kind: "tlc-halted", during: "records" };

/** What left the checks short of a result, in the order found. */
export type Cause =
  | { kind: "cases" }
  | { kind: "differ" }
  | { kind: "not compared"; cause: string }
  /** Which run was stopped; the check of cases where it is not said. */
  | { kind: "stopped"; cause: string; during?: "model" | "steps" | "records" }
  | { kind: "never applied" }
  | { kind: "binding"; cause: string; what: What }
  | { kind: "outside"; file: string }
  | { kind: "timeout"; seconds: number; what: What }
  | { kind: "not repeated"; steps: Shown[]; last: Call; gave: string; other: string }
  | { kind: "said"; text: string; what: What }
  | { kind: "judged differently"; text: string; shown: Dispute }
  | { kind: "proofs"; reason: string };

/** What ended the module's process before every sequence was caused. */
type Short = Extract<Cause, { kind: "binding" | "outside" | "timeout" }>;

/** What TLC found on the model of the judging translation. */
export type OnModel =
  | { kind: "checked"; states: number; steps: number; applied: number; collision: string | null }
  | { kind: "broken"; steps: Shown[]; last: Call; effect: string }
  | { kind: "not checked"; cause: string };

/** The records of one copy, the module's and the tests', as TLC
 * judged them. `matched`, `forbidden`, `differs` and `notJudged` add
 * up to `records`; `differs` counts the records not the model's and
 * those whose event the model does not find legal. */
export type Counts = {
  records: number;
  sequences: number;
  matched: number;
  forbidden: number;
  differs: number;
  notJudged: number;
  /** The records at which the rule applied. */
  applied: number;
  /** The model's steps the matched records reached, of `steps`. */
  reached: number;
  steps: number;
  /** The matched records beyond the declared values. */
  beyond: number;
  /** The translation these counts are as judged by, where another
   * translation judged a sequence otherwise, applied the rule at
   * another number of its records or did not judge one, so that they
   * are no finding of all; null where they are. */
  by: string | null;
};

/** What the tests on the unpatched copy found. */
export type OnCode = {
  /** What the binding has: a module, probes or both. */
  kind: Exclude<BindingKind, "neither">;
  /** The steps of the model, and how many of them the module caused. */
  steps: number;
  tested: number;
  /** Of those caused: the code gave the model's effect, an effect
   * the rule forbids or another effect, an earlier step of the
   * sequence had already differed, or TLC judged no record of the
   * sequence. The five add up to `tested`. */
  same: number;
  forbidden: number;
  differs: number;
  notReached: number;
  notJudged: number;
  /** The permitted cases; how many cases were caused by the module,
   * forbidden ones among them, or how many permitted cases opened a
   * sequence of the tests; and how many permitted cases went as their
   * steps state. */
  cases: number;
  casesCaused: number;
  casesAsStated: number;
  /** The tests' sequences and how many are whole; null where the
   * tests were not run. */
  tests: { sequences: number; whole: number } | null;
  counts: Counts;
  /** The runs of TLC made to judge the records under the judging
   * translation, and what ended the last of them, which then judged
   * nothing; null where each came to its end. */
  judged: { runs: number; halted: Halted["kind"] | null };
  /** The first record the rule forbids and the first other record the
   * model does not match, in the order of sequences. */
  violation: Finding | null;
  difference: Finding | null;
  failed: CaseEffect[];
};

/** One kept fault: caught, with the forbidden record's sequence, or
 * not, with why. `tried` is false where no copy was made for it, so
 * its patch was never tried. */
export type FaultCheck = {
  name: string;
  tried: boolean;
  /** How the judging of its copy's records ended, where TLC was given
   * them, whether or not the fault is caught. */
  judged?: OnCode["judged"];
  /** The sequence the reason names, where the translations judge it
   * differently. */
  dispute?: Dispute | null;
  /** The forbidden cases it reproduced, in the item's order, each with
   * the first sequence of its copy that reproduced it (guards-71). */
  reproduced: Reproduced[];
} & (
  | { caught: Finding; reason: null }
  /** Why it was not, in words and as the report file says it. */
  | { caught: null; reason: string | null; why: What }
);

/** A forbidden case and the first sequence that showed it on a copy. */
export type Reproduced = { label: string; sequence: string };

/** The project's own sequence, or each kept fault's first sequence. */
export type ForbiddenCase = { label: string; onCode: string | null; by: { fault: string; sequence: string }[] };

/** What a block says of bringing a guard in step: that `--revise` is
 * not given (guards-70), or that the change already revises the guard
 * (guards-63). */
export type AgentLine =
  | { kind: "not revised" }
  | { kind: "again" }
  /** What the agent's command changed, added or removed, sorted
   * (guards-65). */
  | { kind: "command"; brought: Brought };

/** How a guard's inputs stand; `unreadable` is why its record could
 * not be read. */
export type Approval = ApprovalState & {
  unreadable: string | null;
  /** The agent's command that brought the guard in step changed or
   * added its approval record, whatever it holds (guards-65). */
  wrote?: boolean;
};

/** Everything found for one guard that could be checked. */
export type Checked = {
  name: string;
  behavior: string;
  /** The behavior item's statement. */
  statement: string;
  /** What the block says of bringing the guard in step, after the
   * sentence; null where it says nothing (guards-63, guards-70). */
  agent: AgentLine | null;
  approval: Approval;
  /** What the block says of the check record: why it could not be
   * read (guards-62), and what the run did to it (guards-76). */
  record: { unreadable: string | null; wrote: RecordWrite; recheckProofs: boolean };
  /** Steps 4, 5 and 9 were not run, as the check record holds them
   * (guards-63). */
  notRunAgain: boolean;
  /** Step 8 was not run: the kept faults were taken from the check
   * record (guards-63). */
  faultsNotRunAgain: boolean;
  cases: { count: number; permitted: number; forbidden: number; translations: string[]; failures: CaseFailure[] };
  /** How the translations compare; null for a guard with one. */
  compared: Comparison | null;
  /** The translation whose model was checked and judges the code. */
  judging: string;
  model: OnModel | null;
  /** How the proofs stand, or why they were not checked; `not run
   * again` where they are taken from the check record (guards-63). */
  proofs: ProofCheck | { kind: "not checked"; cause: string } | { kind: "not run again" };
  /** The tests on the code, or why there were none. */
  code: OnCode | null;
  notValidated: string | null;
  result: Result;
  /** What left the checks short, in the order they print. */
  causes: Cause[];
  /** What the result rests on (guards-23). */
  assumes: string[];
  versions: {
    spex: string;
    node: string;
    tlc: string | null;
    pinned: boolean;
    java: string;
    /** The proof system found, with the variable that named it; null
     * where none was found. */
    proof: { version: string; solvers: string[]; variable: string | null; pinned: boolean } | null;
  };
  revision: string;
  /** The digest of the copied files; null where no copy was made. */
  digest: string | null;
  /** The code part alone, from the unpatched copy (guards-76). */
  copiedCode: string | null;
  /** The digest of the kept faults' inputs as loaded for step 1 and
   * copied for step 6 (guards-76); null where it cannot be taken. */
  faultsLoaded: string | null;
  limits: Limits;
  faults: FaultCheck[];
  /** Each forbidden case, in the item's order, and what reproduced it. */
  forbidden: ForbiddenCase[];
  /** Why it does not pass; empty where it passes. The reasons on what
   * the agent left not committed are added at the end of the run. */
  reasons: string[];
  /** How the agent's command brought it in step, where one did
   * (guards-65); null where none ran. */
  brought: Brought | null;
  /** Steps 4, 5 and 9 found, in this run, all that a check record's
   * `model` part says (guards-79). */
  established: boolean;
};

/** A guard an agent's command left not checked further (guards-65):
 * its name and sentence, the agent's lines and the cause of its
 * result, `Inconclusive`. */
export type NotFurther = { name: string; behavior: string; statement: string; agent: AgentLine; inconclusive: string };

/** The declaration in TLA+, as a file. */
const DECLARATION_FILE = "Declaration.tla";

/** The most records a finding prints before the one it is about. */
const MOST_SHOWN = 20;

export { UNEXPECTED };

/** One guard's part of the report. */
export type GuardReport = CannotReport | Checked | NotFurther;

/** A guard that cannot be checked: its causes, and, where an agent's
 * command ran for it in this run, what that command revised
 * (guards-18, guards-65). */
export type CannotReport = { name: string; cannot: Cannot[]; agent?: AgentLine };

/** Whether a guard's report is one that passes. */
export function passes(report: GuardReport): boolean {
  return !("cannot" in report) && !("inconclusive" in report) && report.reasons.length === 0;
}

// ---------------------------------------------------------------
// One copy and its processes (guards-12, guards-53)
// ---------------------------------------------------------------

/** Run one program in a copy: its working folder the copy, its temp
 * folder the copy's own, stopped at the time limit with all it
 * started (guards-12). `more` adds to its environment. The copy's
 * fresh folder, which its temp folder names, marks every process the
 * program starts, so that on Linux one that left its group is found. */
function runIn(copy: Copy, program: string, args: string[], limit: number, more: NodeJS.ProcessEnv = {}): Promise<Ran> {
  return runProcess(program, args, {
    cwd: copy.folder,
    env: { ...withoutRecords(process.env), TMPDIR: copy.scratch, TMP: copy.scratch, TEMP: copy.scratch, ...more },
    seconds: limit,
    // What the code prints takes no part in a result; its errors are
    // kept only to say why a process ended early.
    errors: join(copy.home, "errors.txt"),
    mark: copy.home,
  });
}

/** `: <cause>` for a process that ended early, or nothing where it
 * gave none. */
function becauseOf(said: string): string {
  const cause = lastWords(said);
  return cause === "" ? "" : `: ${cause}`;
}

/** How a process that ended by itself, or by a signal, ended. */
function endedWith(code: number | null): Ended {
  return code === null ? { ended: "signal" } : { ended: "status", status: code };
}

/** How the test command ended: its words, why it could not start,
 * its status, whether it was stopped at the limit, the cause it gave
 * and how long it took. */
type TestsRan = {
  words: string[];
  failed: string | null;
  code: number | null;
  timedOut: boolean;
  /** `: <cause>`, or empty, told relative to the copy. */
  because: string;
  /** It ended by itself and left a process running (guards-53). */
  left: boolean;
  seconds: number;
};

/** What became of one copy. */
type CopyRun =
  | { kind: "patch"; cause: string }
  | { kind: "nothing" }
  | { kind: "binding"; cause: string; what: What }
  | { kind: "timeout"; what: What }
  | {
      kind: "done";
      /** The effects the module observed, by the sequence's place in
       * the job; empty for a binding with probes alone. */
      observed: Map<number, Fields[]>;
      /** What ended the module's process before every sequence was
       * caused. */
      short: Short[];
      /** The test command, or null where it was not run. */
      tests: TestsRan | null;
      /** The lines the tests wrote, or null where none were read. */
      read: RecordsRead | null;
      /** Why the folder of records could not be read, or null: none of
       * its lines is then read. */
      unread: string | null;
      /** The copy's different records. */
      book: Book;
    };

/** What a binding lacks that a test on the code needs, found before
 * any copy is made (guards-36), or null. */
function lacking(binding: Binding): string | null {
  if (binding.kind === "neither") return "no binding.mjs and no tests";
  if (binding.files.length === 0) return "the declaration names no files";
  return null;
}

/** Leave each file of records as the tests wrote it, byte for byte,
 * in `<keep>/<folder>`. */
function keepLines(from: string, keep: string, folder: string): void {
  const to = join(keep, folder);
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from).sort(byText)) {
    const path = join(from, file);
    if (/^.+\.jsonl$/.test(file) && lstatSync(path).isFile()) copyFileSync(path, join(to, file));
  }
}

/** The system's own word for what kept a file or folder from being
 * read, as `ENOENT: no such file or directory, scandir '…'`. */
function systemCause(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Make one copy, apply the fault's patch where there is one, run the
 * binding's commands, the copy's process on `sequences` where the
 * binding has a module, and the test command where it has one, read
 * the lines the tests wrote, and remove the copy. A binding that lacks
 * its module and its tests, or its files, gets no copy.
 *
 * Every copy of a run holds the same files, so that no result joins
 * what two versions of the code did (guards-12): the binding's folder
 * and the probes as they were when the guard was loaded, and, where `held` is
 * the state of the copy of the project's code, the files that copy
 * held. A copy that holds others is not made.
 */
async function runCopy(
  shop: Shop,
  sequences: Call[][],
  fault: Fault | null,
  held: string | null,
): Promise<{ digest: string | null; state?: string; run: CopyRun; revision?: string; copiedCode?: string }> {
  const { guard } = shop;
  const { binding, limits } = guard;
  const lacks = lacking(binding);
  if (lacks !== null) return { digest: null, run: { kind: "binding", cause: lacks, what: BINDING_FAILED } };
  let copy: Copy;
  let copiedCode: string | undefined;
  try {
    const inputs = fault === null ? codeInputs(guard.root, binding) : undefined;
    copy = makeCopy(guard.root, [...binding.files, binding.folder], inputs);
    copiedCode = inputs?.digest();
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    return { digest: null, run: { kind: "binding", cause: `the copy could not be made: ${cause}`, what: BINDING_FAILED } };
  }
  // The binding's folder as the copy holds it and as it was when the
  // guard was loaded: a file not then there is a change too, so that
  // no helper added since enters a copy.
  const within = `${binding.folder}/`;
  const copied = copy.files.filter((path) => path.startsWith(within));
  const listed = [...new Set([...binding.folderFiles, ...copied])].sort(byText);
  const outside = binding.probes.filter((path) => !path.startsWith(within));
  const input = changedSinceLoaded(binding.loaded, copy.folder, [...listed, ...outside]);
  const moved = input !== null ? `: ${input}` : held !== null && copy.state !== held ? "" : null;
  if (moved !== null) {
    removeCopy(copy);
    const cause = `the copy could not be made: the project's files changed while the guard was checked${moved}`;
    return { digest: null, run: { kind: "binding", cause, what: BINDING_FAILED } };
  }
  // The revision is read with the copy of the project's code, so that
  // it names what was copied: the declared paths, and each place a
  // link among them led to, whose files Git lists elsewhere (guards-26).
  const revised = fault === null ? { revision: revision(guard.root, [...binding.files, binding.folder, ...copy.linked]) } : {};
  const done = (run: CopyRun) => ({ digest: copy.digest, state: copy.state, run, copiedCode, ...revised });
  // No cause names the copy's fresh folder: a path into the copy is
  // told relative to it, so two runs tell the same cause (guards-36).
  const told = (cause: string): string => relativeToCopy(cause, copy.home);
  try {
    if (fault !== null) {
      const patched = applyPatch(copy.folder, fault.patch);
      if (!patched.applies) return done({ kind: "patch", cause: patched.cause });
      if (!patched.changed) return done({ kind: "nothing" });
    }
    for (const [index, command] of binding.commands.entries()) {
      const shown = `command ${index + 1} (${command.join(" ")})`;
      const program = command[0] === "node" ? process.execPath : command[0];
      const ran = await runIn(copy, program, command.slice(1), limits.seconds);
      const failed = (ended: Ended): What => ({ kind: "command-failed", command: index + 1, ...ended });
      if (ran.failed !== null) return done({ kind: "binding", cause: told(`${shown} could not start: ${ran.failed}`), what: failed({ ended: "not-started" }) });
      if (ran.timedOut) return done({ kind: "timeout", what: failed({ ended: "timeout" }) });
      if (ran.code !== 0) {
        const status = ran.code === null ? "ended early" : `ended with status ${ran.code}`;
        return done({ kind: "binding", cause: told(`${shown} ${status}${becauseOf(ran.errors)}`), what: failed(endedWith(ran.code)) });
      }
    }

    // The module's sequences, where the binding has a module.
    const observed = new Map<number, Fields[]>();
    const short: Short[] = [];
    if (binding.module) {
      const job: Job = {
        root: realpathSync.native(guard.root),
        copy: copy.folder,
        result: join(copy.home, "result.jsonl"),
        module: `${binding.folder}/binding.mjs`,
        values: binding.vocabulary.sets,
        events: binding.events,
        sequences,
      };
      const jobFile = join(copy.home, "job.json");
      writeFileSync(jobFile, JSON.stringify(job));
      const runner = fileURLToPath(new URL("./runner.js", import.meta.url));
      const ran = await runIn(copy, process.execPath, [runner, jobFile], limits.seconds);

      // The sequences the process caused to their end before it ended
      // stand (guards-23). A line cut short by its end is not read.
      let finished = false;
      const text = existsSync(job.result) ? readFileSync(job.result, "utf8") : "";
      for (const written of text.split("\n")) {
        let line: Line;
        try {
          line = JSON.parse(written) as Line;
        } catch {
          continue;
        }
        if (line.kind === "observed") observed.set(line.at, line.effects);
        else if (line.kind === "outside") short.push({ kind: "outside", file: line.file });
        else if (line.kind === "ended") short.push({ kind: "binding", cause: told(line.cause), what: { kind: "module-failed", ended: "error" } });
        else if (line.kind === "finished") finished = true;
      }
      if (!finished && short.length === 0) {
        if (ran.timedOut) short.push({ kind: "timeout", seconds: limits.seconds, what: { kind: "module-failed", ended: "timeout" } });
        else {
          const status = ran.code === null ? "" : ` (status ${ran.code})`;
          short.push({
            kind: "binding",
            cause: told(`the process ended before every sequence was caused${status}${becauseOf(ran.failed ?? ran.errors)}`),
            what: { kind: "module-failed", ...(ran.failed !== null ? { ended: "not-started" } : endedWith(ran.code)) },
          });
        }
      }
    }

    // The project's tests with the probes on, where the binding names
    // them and the module, if any, caused every sequence (guards-53).
    let book = newBook(binding);
    let tests: TestsRan | null = null;
    let read: RecordsRead | null = null;
    let unread: string | null = null;
    if (binding.tests !== null && short.length === 0) {
      const words = binding.tests;
      const program = words[0] === "node" ? process.execPath : words[0];
      const began = Date.now();
      const ran = await runIn(copy, program, words.slice(1), limits.seconds, { SPEX_RECORDS: copy.records });
      tests = {
        words,
        failed: ran.failed === null ? null : told(ran.failed),
        code: ran.code,
        timedOut: ran.timedOut,
        because: told(becauseOf(ran.errors)),
        left: ran.left,
        seconds: (Date.now() - began) / 1000,
      };
      if (ran.failed === null) {
        // What the tests left may be past reading: a folder they
        // removed, a file they closed to its reader. That is the
        // binding's failure and no error of the run (guards-36): none
        // of the lines is read, so no half-read file counts.
        try {
          read = await readRecords(copy.records, book);
        } catch (error) {
          // Only what the system refused: any other error is Spex's own.
          if (typeof (error as NodeJS.ErrnoException | null)?.code !== "string" || error instanceof GuardError) throw error;
          unread = told(systemCause(error));
          book = newBook(binding);
          read = { sequences: [], refused: [], strays: [] };
        }
        if (unread === null && shop.keep !== null) keepLines(copy.records, shop.keep, fault === null ? "lines" : `lines-${fault.name}`);
      }
    }
    return done({ kind: "done", observed, short, tests, read, unread, book });
  } finally {
    removeCopy(copy);
  }
}

// ---------------------------------------------------------------
// What the records show against the model
// ---------------------------------------------------------------

/** The rows of the table in the order they are tried: shortest
 * sequences first, ties in TLC's order. */
function inOrder(table: Table): { row: Row; path: Row[] }[] {
  return table.rows
    .map((row, at) => ({ row, at, path: table.paths.get(row.from) as Row[] }))
    .sort((a, b) => a.path.length - b.path.length || a.at - b.at);
}

/** What a sequence of a copy is: the module's for a case, permitted or
 * forbidden, or for a step of the model, or the tests'. */
type Source = { kind: "case"; entry: Case } | { kind: "step" } | { kind: "tests" };

/** How values are shown: a declared value or another of its set at
 * its place in the copy's values, by which the members of a set are
 * put in order. */
type Places = Map<string, number>;

function placesOf(book: Book): Places {
  const places: Places = new Map();
  for (const { values } of Object.values(copyValues(book))) values.forEach((value, at) => places.set(value, at));
  return places;
}

/** A value of a declared type with a set's members in order. */
function arranged(type: Type, value: Value, places: Places): Value {
  if (type.kind === "optional") return value === null ? null : arranged(type.of, value, places);
  if (type.kind !== "set" || !Array.isArray(value)) return value;
  const rank = (member: Value): number =>
    typeof member === "string" ? (places.get(member) ?? Number.MAX_SAFE_INTEGER) : typeof member === "number" ? member : Number(member);
  return value.map((member) => arranged(type.of, member, places)).sort((a, b) => rank(a) - rank(b));
}

/** Named values in the declared order, each arranged. */
function arrangedFields(declared: Record<string, Type>, fields: Fields, places: Places): Fields {
  const out: Fields = {};
  for (const [name, type] of Object.entries(declared)) if (Object.hasOwn(fields, name)) out[name] = arranged(type, fields[name], places);
  return out;
}

/** A TLA+ value TLC printed as a value of a record, or undefined. */
function valueOfTla(value: Tla): Value | undefined {
  if (typeof value !== "object") return value;
  if ("m" in value) return value.m === "Missing" ? null : undefined;
  if ("s" in value) {
    const members = value.s.map(valueOfTla);
    return members.some((member) => member === undefined) ? undefined : (members as Value[]);
  }
  return undefined;
}

/**
 * Settle what one copy's records show: the module's sequences from the
 * effects it observed, then the tests' sequences, all judged by TLC in
 * the run folders `name`, `name~2`, …; the cases; the counts; and the
 * model's steps the matched records reached.
 */
type Assessed = {
  code: OnCode;
  /** What the module's sequences did not repeat, or null. */
  notRepeated: Cause | null;
  /** What the test command and the lines it wrote leave short, in the
   * order of the run's steps. */
  causes: Cause[];
  /** Why TLC judged no record of a run, or null. */
  halted: Halted | null;
  /** Why no finding stands in a sequence the first translation found
   * one in, or null: the first sequence the translations judge
   * differently, or what stopped another translation's run (guards-61). */
  unsettled: string | null;
  /** The first sequence the translations judge differently, or null. */
  dispute: Dispute | null;
  /** The sequences, for what `--output` leaves. */
  sequences: Sequence[];
  /** On the project's copy, every prefix ending in a violation. */
  violations: Set<string>;
  /** Whether a violation on this copy was already found on the code. */
  inherited: boolean;
  /** The forbidden cases this copy showed, excluding the project's
   * own on a fault's copy. */
  reproduced: Reproduced[];
};

/** A fault's copy has its own record numbers. Look up its records by
 * their canonical text in the project's book, so the same events,
 * params and observed effects have the same numbers on both copies. */
type ProjectBreaches = {
  index: ReadonlyMap<string, number>;
  violations: ReadonlySet<string>;
  cases: ReadonlyMap<string, string>;
};

function alsoOnCode(project: ProjectBreaches, book: Book, sequence: Sequence, matched: number): boolean {
  if (project.violations.size === 0) return false;
  const prefix: number[] = [];
  for (let i = 0; i <= matched; i += 1) {
    const number = project.index.get(book.records[sequence.handed[i]].text);
    if (number === undefined) return false;
    prefix.push(number);
  }
  return project.violations.has(prefix.join(","));
}

/** What a translation says of one sequence, in a report's words. */
function saidOf(answer: Judged): string {
  if (answer.said === "matched") return "every record matched";
  const what = answer.said === "forbidden" ? "forbidden by the rule" : answer.said === "differs" ? "not the model's" : "not legal";
  return `record ${answer.matched + 1} ${what}`;
}

async function assess(
  shop: Shop,
  name: string,
  judging: Translation,
  others: readonly Translation[],
  cases: readonly Case[],
  table: Table,
  run: Extract<CopyRun, { kind: "done" }>,
  project: ProjectBreaches | null,
): Promise<Assessed | { cannot: Cannot[] }> {
  const { binding } = shop.guard;
  const { book, observed, read, tests } = run;
  const kind = binding.kind as OnCode["kind"];
  const rows = inOrder(table);

  // The same sequence caused again gives the same effects.
  const first = new Map<string, Fields>();
  let notRepeated: Cause | null = null;
  const repeats = (calls: readonly Call[], effects: readonly Fields[]): void => {
    let prefix = "";
    for (const [at, effect] of effects.entries()) {
      prefix += `\n${JSON.stringify(calls[at])}`;
      const known = first.get(prefix);
      if (known === undefined) first.set(prefix, effect);
      else if (!sameFields(known, effect) && notRepeated === null) {
        notRepeated = {
          kind: "not repeated",
          steps: calls.slice(0, at).map((call, index) => ({ call, effect: showFields(effects[index]) })),
          last: calls[at],
          gave: showFields(known),
          other: showFields(effect),
        };
      }
    }
  };

  // The sequences: each the module caused to its end, its cases first,
  // permitted and forbidden in the item's order, and then each step of
  // the model, then the tests'.
  const sequences: Sequence[] = [];
  const sources: Source[] = [];
  cases.forEach((entry, index) => {
    const effects = observed.get(index);
    if (effects === undefined) return;
    const calls = entry.steps.map((step) => ({ event: step.event, params: step.params }));
    repeats(calls, effects);
    sequences.push(moduleSequence(book, moduleCaseName(entry.kind, entry.label), calls, effects));
    sources.push({ kind: "case", entry });
  });
  rows.forEach(({ row, path }, index) => {
    const effects = observed.get(cases.length + index);
    if (effects === undefined) return;
    const calls = [...path.map((step) => step.call), row.call];
    repeats(calls, effects);
    sequences.push(moduleSequence(book, moduleStepName(index + 1), calls, effects));
    sources.push({ kind: "step" });
  });
  for (const sequence of read?.sequences ?? []) {
    sequences.push(sequence);
    sources.push({ kind: "tests" });
  }

  // TLC judges every sequence, the module's then the tests'.
  const check = await judgeRecords(shop, name, judging, sequences, book);
  if (check.kind === "cannot") return { cannot: check.cannot };
  const { judged, halted } = check;

  // TLC compared the translations at the declared values alone. Where
  // their agreement is not proved for any values, `others` holds every
  // translation after the first, and where the copy's records hold a
  // value outside the declared ones, each of them judges the same
  // sequences in runs of its own. A finding stands only in a sequence
  // every translation judges alike, so that no result and no caught
  // fault rests on which translation is first in name order (guards-61).
  const unsure = new Set<number>();
  const differing: string[] = [];
  const stoppedOthers: Cause[] = [];
  // For a sequence a stopped run left unjudged, that run's cause.
  const unjudgedBy = new Map<number, Cause>();
  // What each translation that judged a sequence said of it, in name
  // order, and the sequences of which they say otherwise.
  const answered = new Map<number, { translation: string; judged: Judged }[]>();
  const differs = new Set<number>();
  let firstDiffering: number | undefined;
  // Whether another translation applies the rule at another number of
  // a sequence's records: the count of those is then the first's alone.
  let appliedOtherwise = false;
  // The sequences all judge alike but for the model's effect where
  // the first does not match: that effect is then the first's alone.
  const modelOfFirst = new Set<number>();
  if (others.length > 0 && book.homes.size > 0) {
    const upTo = judged.indexOf(null);
    const again = upTo < 0 ? sequences : sequences.slice(0, upTo);
    const said: string[][] = again.map((_, k) => [`${judging.name}: ${saidOf(judged[k] as Judged)}`]);
    again.forEach((_, k) => answered.set(k, [{ translation: judging.name, judged: judged[k] as Judged }]));
    for (const other of again.length === 0 ? [] : others) {
      const second = await judgeRecords(shop, `${name}@${other.name}`, other, again, book);
      if (second.kind === "cannot") return { cannot: second.cannot };
      const halt = second.halted;
      const stoppedHere: Cause | null =
        halt === null
          ? null
          : halt.kind === "timeout"
            ? { kind: "stopped", cause: `${halt.cause} under translation ${other.name}`, during: "records" }
            : { kind: "said", text: `${halt.cause} under translation ${other.name}`, what: RECORDS_HALTED };
      if (stoppedHere !== null) stoppedOthers.push(stoppedHere);
      again.forEach((_, k) => {
        const first = judged[k] as Judged;
        const answer = second.judged[k];
        if (answer === null) {
          unsure.add(k);
          if (stoppedHere !== null && !unjudgedBy.has(k)) unjudgedBy.set(k, stoppedHere);
          return;
        }
        said[k].push(`${other.name}: ${saidOf(answer)}`);
        answered.get(k)?.push({ translation: other.name, judged: answer });
        if (answer.applied !== first.applied) appliedOtherwise = true;
        if (answer.matched !== first.matched || answer.said !== first.said) differs.add(k);
        else if (key(answer.model ?? "") !== key(first.model ?? "")) modelOfFirst.add(k);
      });
    }
    for (const k of [...differs].sort((a, b) => a - b)) {
      firstDiffering ??= k;
      unsure.add(k);
      differing.push(`${sequences[k].name}: ${said[k].join("; ")}`);
    }
  }

  const places = placesOf(book);
  const { events } = binding;
  const callShown = (call: Call): Call => ({ event: call.event, params: arrangedFields(events[call.event].params, call.params, places) });
  const effectShown = (call: Call, effect: Fields): string => showFields(arrangedFields(events[call.event].effect, effect, places));
  const modelShown = (call: Call, model: Tla | null): string => {
    const declared = events[call.event].effect;
    // An event with no effect field has the one effect `<<>>`: any
    // other value of the model is shown as TLC printed it.
    if (Object.keys(declared).length === 0) return model === null || key(model) === key({ t: [] }) ? "" : showTla(canon(model));
    const record = model !== null && typeof model === "object" && "r" in model ? model.r : null;
    const whole = (): string => (model === null ? "" : showTla(canon(model)));
    // A record of other fields than the declared ones is shown whole:
    // a field left out could be all that parts it from the code's.
    if (record === null || Object.keys(record).length !== Object.keys(declared).length) return whole();
    const fields: Fields = {};
    for (const field of Object.keys(declared)) {
      const value = Object.hasOwn(record, field) ? valueOfTla(record[field]) : undefined;
      if (value === undefined) return whole();
      fields[field] = value;
    }
    return effectShown(call, fields);
  };

  // The cases: the module's own sequences where it has a module, else
  // every sequence of the tests that opens with one. A case compares
  // every field its steps state, a forbidden case's last step aside,
  // whose record TLC alone judges (guards-21). A record that differs in
  // a field the case compares is a failed case. One sequence of the
  // tests may open several cases, so it may hold a failed step of each:
  // every one is kept, whichever case is listed first.
  const failedAt = new Map<number, Set<number>>();
  const failed: CaseEffect[] = [];
  const causes: Cause[] = [];
  let casesCaused = 0;
  let casesAsStated = 0;
  const compares = (entry: Case): number => (entry.kind === "forbidden" ? entry.steps.length - 1 : entry.steps.length);
  const failure = (entry: Case, k: number, sequence: string | null): boolean => {
    const found = stepFailure(entry.steps, sequences[k].handed, book, compares(entry));
    if (found === null) return false;
    failedAt.set(k, (failedAt.get(k) ?? new Set<number>()).add(found.step));
    const declared = events[entry.steps[found.step - 1].event].effect;
    for (const one of found.differences) {
      failed.push({
        case: entry.label,
        step: found.step,
        field: one.field,
        stated: arranged(declared[one.field], one.stated, places),
        observed: arranged(declared[one.field], one.observed, places),
        sequence,
        name: sequences[k].name,
      });
    }
    return true;
  };
  const notSeen: string[] = [];
  // On either copy the tests can show a forbidden case, even beside
  // a module. On the project's copy this lookup only names breaches:
  // a missing opening or a mismatch adds no case failure (guards-56).
  const opened = new Map<Case, number[]>();
  if (binding.module) {
    sources.forEach((source, k) => {
      if (source.kind !== "case") return;
      // The line on the permitted cases counts them alone (guards-26).
      const permitted = source.entry.kind === "permitted";
      if (permitted) casesCaused += 1;
      if (!failure(source.entry, k, null) && permitted) casesAsStated += 1;
    });
  }
  for (const entry of cases) {
    const forbidden = entry.kind === "forbidden";
    if (forbidden ? binding.tests === null : binding.module) continue;
    const openings = caseOpenings(entry.steps, sequences, book, compares(entry));
    if (forbidden) opened.set(entry, openings.map((opening) => opening.sequence));
    if (forbidden && (project === null || binding.module)) continue;
    if (openings.length === 0) {
      if (!forbidden) notSeen.push(entry.label);
      continue;
    }
    if (!forbidden) casesCaused += 1;
    let any = false;
    for (const opening of openings) if (failure(entry, opening.sequence, sequences[opening.sequence].name)) any = true;
    if (!any && !forbidden) casesAsStated += 1;
  }

  // What TLC said of each sequence, read into the counts and the
  // findings (guards-55, guards-57).
  const counts: Counts = {
    records: 0,
    sequences: sequences.length,
    matched: 0,
    forbidden: 0,
    differs: 0,
    notJudged: 0,
    applied: 0,
    reached: 0,
    steps: table.rows.length,
    beyond: 0,
    by: null,
  };
  const code: OnCode = {
    kind,
    steps: rows.length,
    tested: 0,
    same: 0,
    forbidden: 0,
    differs: 0,
    notReached: 0,
    notJudged: 0,
    cases: cases.filter((entry) => entry.kind === "permitted").length,
    casesCaused,
    casesAsStated,
    tests: tests === null ? null : { sequences: read?.sequences.length ?? 0, whole: read?.sequences.filter((one) => one.why === null).length ?? 0 },
    counts,
    judged: { runs: check.runs, halted: halted?.kind ?? null },
    violation: null,
    difference: null,
    failed,
  };
  // Compare all confirmed violations through the offending record,
  // before abbreviating any sequence for display (guards-24).
  const violations = new Set<string>();
  const inherited = new Set<number>();
  // The first sequence whose forbidden record does not stand.
  let unsettledAt: number | undefined;
  const findingOf = (k: number, answer: Judged): Finding => {
    const sequence = sequences[k];
    const source = sources[k];
    const before = sequence.handed.slice(0, answer.matched);
    const earlier = Math.max(0, before.length - MOST_SHOWN);
    const record = book.records[sequence.handed[answer.matched]];
    return {
      sequence: source.kind === "tests" ? sequence.name : null,
      name: sequence.name,
      case: source.kind === "case" ? { kind: source.entry.kind, label: source.entry.label } : null,
      at: answer.matched + 1,
      earlier,
      steps: before.slice(earlier).map((number) => {
        const one = book.records[number];
        return { call: callShown(one.call), effect: effectShown(one.call, one.effect) };
      }),
      last: callShown(record.call),
      model: answer.said === "not legal" ? null : modelShown(record.call, answer.model),
      gave: effectShown(record.call, record.effect),
      by: modelOfFirst.has(k) ? judging.name : null,
    };
  };
  // A sequence the translations judge differently, to the record at
  // which they part: the first that some translation does not match.
  const disputeOf = (k: number): Dispute => {
    const sequence = sequences[k];
    const each = answered.get(k) ?? [];
    const at = Math.min(...each.map((one) => one.judged.matched));
    const before = sequence.handed.slice(0, at);
    const earlier = Math.max(0, before.length - MOST_SHOWN);
    const record = book.records[sequence.handed[at]];
    return {
      earlier,
      steps: before.slice(earlier).map((number) => {
        const one = book.records[number];
        return { call: callShown(one.call), effect: effectShown(one.call, one.effect) };
      }),
      last: callShown(record.call),
      gave: effectShown(record.call, record.effect),
      answers: each.map(({ translation, judged: one }) => ({
        translation,
        said: one.matched > at ? "matched" : one.said,
        model: one.matched > at || one.said === "not legal" ? null : modelShown(record.call, one.model),
      })),
    };
  };
  sequences.forEach((sequence, k) => {
    counts.records += sequence.records;
    const step = sources[k].kind === "step";
    if (step) code.tested += 1;
    const answer = judged[k];
    if (answer === null) {
      counts.notJudged += sequence.records;
      if (step) code.notJudged += 1;
      return;
    }
    const stopped = answer.said === "matched" ? 0 : 1;
    counts.matched += answer.matched;
    counts.applied += answer.applied;
    counts.notJudged += sequence.records - answer.matched - stopped;
    if (step) {
      const n = sequence.handed.length;
      if (answer.matched === n) code.same += 1;
      else if (answer.matched < n - 1) code.notReached += 1;
      else if (answer.said === "forbidden") code.forbidden += 1;
      else code.differs += 1;
    }
    if (answer.said === "forbidden") {
      counts.forbidden += 1;
      if (unsure.has(k)) unsettledAt ??= k;
      else if (project !== null && alsoOnCode(project, book, sequence, answer.matched)) inherited.add(k);
      else {
        if (project === null) violations.add(sequence.handed.slice(0, answer.matched + 1).join(","));
        code.violation ??= findingOf(k, answer);
      }
    } else if (answer.said !== "matched") {
      counts.differs += 1;
      // A record that differs in a field its case's step states is a
      // failed case, and no difference from the model.
      if (answer.said === "differs" && failedAt.get(k)?.has(answer.matched + 1)) return;
      if (!unsure.has(k)) code.difference ??= findingOf(k, answer);
    }
  });
  const reached = reach(table, sequences, judged, book);
  counts.reached = reached.reached.size;
  counts.beyond = reached.beyond;

  // What the test command and its lines leave short, in the order of
  // the run's steps (guards-53, guards-51, guards-52, guards-56).
  if (tests !== null) {
    const ended = (how: Ended): What => ({ kind: "tests-failed", ...how });
    if (tests.failed !== null) {
      causes.push({ kind: "binding", cause: `the test command (${tests.words.join(" ")}) could not start: ${tests.failed}`, what: ended({ ended: "not-started" }) });
    } else if (tests.timedOut) {
      causes.push({ kind: "said", text: `a timeout: the tests were not done after ${seconds(shop.guard.limits.seconds)}`, what: ended({ ended: "timeout" }) });
    } else if (tests.code === null) {
      causes.push({ kind: "said", text: `the tests were ended before they finished${tests.because}`, what: ended(endedWith(tests.code)) });
    } else if (tests.code !== 0) {
      causes.push({ kind: "said", text: `the tests ended with status ${tests.code}${tests.because}`, what: ended(endedWith(tests.code)) });
    }
    if (tests.left) causes.push({ kind: "said", text: "the tests left processes running when they ended", what: { kind: "tests-left-processes" } });
  }
  if (read !== null) {
    const [one, ...more] = read.refused;
    if (one !== undefined) {
      const others = more.length === 0 ? "" : `, and ${more.length} more ${more.length === 1 ? "line" : "lines"}`;
      causes.push({ kind: "binding", cause: `a probe wrote what is no line of the binding: ${one.file}:${one.line}: ${one.cause}${others}`, what: BINDING_FAILED });
    }
    for (const stray of read.strays) causes.push({ kind: "binding", cause: `${printedName(stray)} in the folder of records is no file of records`, what: BINDING_FAILED });
    if (run.unread !== null) {
      causes.push({ kind: "binding", cause: `the folder of records could not be read: ${run.unread}`, what: BINDING_FAILED });
    } else if (read.sequences.length === 0 && !tests?.timedOut) {
      causes.push({
        kind: "binding",
        cause: "the tests wrote no sequence of records: a probe appends its lines to a file <name>.jsonl in the folder SPEX_RECORDS names",
        what: BINDING_FAILED,
      });
    }
    const broken = read.sequences.filter((sequence) => sequence.why !== null);
    if (broken.length > 0) {
      const more = broken.length > 1 ? `, and ${broken.length - 1} more` : "";
      causes.push({ kind: "said", text: `a sequence of records is not whole: ${broken[0].name}: ${broken[0].why}${more}`, what: { kind: "sequence-not-whole" } });
    }
  }
  for (const label of notSeen) causes.push({ kind: "said", text: `a permitted case was not seen on the code: "${label}"`, what: { kind: "case-not-seen" } });
  if (halted !== null) {
    causes.push(halted.kind === "timeout" ? { kind: "stopped", cause: halted.cause, during: "records" } : { kind: "said", text: halted.cause, what: RECORDS_HALTED });
  } else if (counts.applied === 0 && counts.matched + counts.forbidden + counts.differs > 0) {
    causes.push({ kind: "said", text: "the rule applied at no record", what: { kind: "rule-applied-at-no-record" } });
  }
  // What the other translations left unsettled (guards-61): a run
  // stopped at the time limit before one out of memory, as listed.
  causes.push(...stoppedOthers.filter((one) => one.kind === "stopped"), ...stoppedOthers.filter((one) => one.kind !== "stopped"));
  const differently =
    differing.length === 0
      ? null
      : `the translations judge a sequence of records differently: ${differing[0]}${differing.length > 1 ? `, and ${differing.length - 1} more` : ""}`;
  const dispute = firstDiffering === undefined ? null : disputeOf(firstDiffering);
  if (differently !== null && dispute !== null) causes.push({ kind: "judged differently", text: differently, shown: dispute });
  counts.by = unsure.size > 0 || appliedOtherwise ? judging.name : null;
  // Why no forbidden record stands, for a kept fault: the sequences
  // judged differently, else the run that left the first translation's
  // forbidden record unjudged.
  const left = unsettledAt === undefined ? undefined : unjudgedBy.get(unsettledAt);
  const unsettled = differently ?? (left === undefined ? null : left.kind === "stopped" ? left.cause : left.kind === "said" ? left.text : null);

  // The same test on both copies (guards-72). A case already seen on
  // the project earns no fault credit, even if the fault gave another
  // forbidden effect that fits the stated fields (guards-71).
  const reproduced: Reproduced[] = [];
  for (const entry of cases) {
    if (entry.kind !== "forbidden" || project?.cases.has(entry.label)) continue;
    const seen = [
      ...sources.flatMap((source, k) => (source.kind === "case" && source.entry === entry ? [k] : [])),
      ...(opened.get(entry) ?? []),
    ];
    const at = seen.find((k) => {
      if (inherited.has(k)) return false;
      const answer = judged[k];
      return (
        answer !== null &&
        answer.said === "forbidden" &&
        answer.matched === entry.steps.length - 1 &&
        !unsure.has(k) &&
        sequences[k].handed.length >= entry.steps.length &&
        stepFailure(entry.steps, sequences[k].handed, book) === null
      );
    });
    if (at !== undefined) reproduced.push({ label: entry.label, sequence: sequences[at].name });
  }
  return { code, notRepeated, causes, halted, unsettled, dispute, sequences, violations, inherited: inherited.size > 0, reproduced };
}

/** What `--output` leaves of one copy's sequences: one line for each,
 * with its run and its number there, each line refused, then the test
 * command as run (guards-41). */
function keepSequences(keep: string, name: string, assessed: Assessed, run: Extract<CopyRun, { kind: "done" }>): void {
  const { sequences } = assessed;
  const runs = runsOf(sequences);
  const lines = sequences.map((sequence, k) => {
    const at = runs.findIndex((one) => k >= one.from && k < one.to);
    const where = at < 0 ? "no run" : `${runFolder(name, at + 1)} ${k - runs[at].from + 1}`;
    const whole = sequence.why === null ? "whole" : `not whole: ${sequence.why}`;
    return `${where}: ${sequence.name}: ${whole}; ${sequence.records} ${sequence.records === 1 ? "record" : "records"}, ${sequence.handed.length} handed to TLC`;
  });
  for (const one of run.read?.refused ?? []) lines.push(`refused: ${one.file}:${one.line}: ${one.cause}`);
  const { tests } = run;
  if (tests !== null) {
    const ended =
      tests.failed !== null
        ? `could not start: ${tests.failed}`
        : tests.timedOut
          ? "stopped at the time limit"
          : tests.code === null
            ? "ended by a signal"
            : `status ${tests.code}`;
    lines.push(`test command: ${tests.words.map(quoted).join(" ")}: ${ended}, ${tests.seconds.toFixed(1)} seconds`);
  }
  writeFileSync(join(keep, `${name === "records" ? "sequences" : `sequences${name.slice("records".length)}`}.txt`), `${lines.join("\n")}\n`);
}

// ---------------------------------------------------------------
// One guard
// ---------------------------------------------------------------

/** The version of this CLI. */
export function spexVersion(): string {
  try {
    const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
      version?: unknown;
    };
    return typeof manifest.version === "string" ? manifest.version : "unknown";
  } catch {
    return "unknown";
  }
}

/** The short Git commit of the root, `with changes` where Git reports
 * a change in the copied files, or that there is none. */
function revision(root: string, paths: readonly string[]): string {
  // --no-optional-locks keeps Git from writing anything into .git, and
  // a path is the name of a file, never a pattern: `[id].ts` is not
  // `i.ts`.
  const git = (args: string[]): string =>
    execFileSync("git", ["--no-optional-locks", "--literal-pathspecs", "-C", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  try {
    const commit = git(["rev-parse", "--short", "HEAD"]).trim();
    if (commit === "") return "no Git revision";
    const changes = git(["status", "--porcelain", "--", ...paths]).trim();
    return `revision ${commit}${changes === "" ? "" : " with changes"}`;
  } catch {
    return "no Git revision";
  }
}

/**
 * What a result rests on (guards-23), as DR-244 lists it: that the
 * translations say what the rule's item says and what the code does,
 * that the declaration says what
 * the rule is about, that a proof rests on nothing beyond the
 * declaration's assumptions, that the proof system and its solvers
 * are sound, that values outside the declared ones are given to TLC
 * in the declared order, that the module and the probes report every
 * event truly and in order, and that the tests reach the behavior that
 * matters. Each is said with how it is held; the last two by what the
 * binding has, and the one on the order only where a record can hold
 * such a value of a set with an order: the binding has probes, and
 * `ordered` says its declaration gives a set an order.
 */
export function assumptions(proof: Checked["versions"]["proof"], kind: BindingKind = "module", ordered = false): string[] {
  // Each line names an assumption and the means by which it is held,
  // not what this run found: that is in the lines above it.
  const reports =
    kind === "probes"
      ? "the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole"
      : kind === "both"
        ? "the module and the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole"
        : "the module reports every event truly and in order: checked in part, by each kept fault";
  const reach =
    kind === "probes"
      ? "the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps"
      : "the tests reach the behavior that matters: not checked; the module tries each step of the model once";
  return [
    "the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model",
    "the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault",
    "a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files",
    "TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII",
    `the proof system${proof === null ? "" : ` ${proof.version}`} and its solvers are sound: not checked`,
    ...(ordered && (kind === "probes" || kind === "both")
      ? ["values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice"]
      : []),
    reports,
    reach,
  ];
}

/** What a run of `spex verify` shares between its guards. */
export type Run = {
  /** Java and the jar, found once; a GuardError where they are not. */
  tools: () => Promise<Tools>;
  /** The folder of `--output`, or null. */
  keep: string | null;
  /** With `--full`, nothing is taken from any check record and no
   * agent is called (guards-63). */
  full?: boolean;
  /** With `--revise`, which comes only without `--full` and with
   * `SPEX_AGENT` naming an agent: its words and what its commands did
   * in the run (guards-64, guards-65); null otherwise, no agent being
   * called (guards-70). */
  agent?: { words: string[]; run: AgentRun; records?: ReadonlyMap<string, RecordRead> } | null;
};

/** What the change since a guard's check record calls for on it
 * (guards-63): what the block says of bringing it in step, whether
 * the proofs are checked whatever the code did, whether steps 4, 5
 * and 9 are taken from the record, and the record's `faults` digest
 * where the kept faults may be taken from it too, as they are where
 * the digest taken of what was loaded and copied still matches. */
type Plan = { agent: AgentLine | null; prove: boolean; notRunAgain: boolean; faults: string | null };

/** Whether an agent's command in this run changed, added or removed
 * one of the guard's model files, a file of its code or its check
 * record (guards-63): an item's file counting as a model file. */
function revisedByAgent(root: string, guard: GuardCore, run: AgentRun): boolean {
  if (run.last?.revisedCode.has(guard.name)) return true;
  const own = [`${guard.folder}/guard.yaml`, `${guard.binding.folder}/binding.yaml`, recordPath(guard.name)];
  const folders = [`${guard.folder}/translations/`, `${guard.folder}/proofs/`];
  const items = [guard.items.guard, guard.items.behavior, ...guard.items.cited].map((item) => item.file);
  for (const path of run.revised) {
    if (own.includes(path) || items.includes(path) || folders.some((folder) => path.startsWith(folder))) return true;
    if (ofCodePath(root, guard.binding, path)) return true;
  }
  return false;
}

/** Why a kept fault was not caught, in words and as the report file
 * says it. */
type Reason = { reason: string; why: What };

/** Why a kept fault was not caught on a copy whose module's process
 * did not cause every sequence. */
function shortReason(cause: Short, limits: Limits): Reason {
  switch (cause.kind) {
    case "binding":
      return { reason: `the binding failed: ${cause.cause}`, why: cause.what };
    case "timeout":
      return { reason: `a timeout: not done after ${seconds(limits.seconds)}`, why: cause.what };
    case "outside":
      return { reason: `a project file was loaded from outside the copy: ${cause.file}`, why: { kind: "outside-file", file: cause.file } };
  }
}

/**
 * Check one guard (guards-17).
 */
export async function checkGuard(root: string, name: string, run: Run): Promise<GuardReport> {
  // What an agent's command did for this guard in this run, where one
  // ran: a guard that then cannot be checked still says it (guards-65).
  let agent: AgentLine | null = null;
  const ran = (): { agent?: AgentLine } => agent?.kind === "command" ? { agent } : {};
  const cannot = (cause: string): GuardReport => ({ name, cannot: [{ cause, note: null, steps: [] }], ...ran() });
  const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));
  progress({ kind: "read" });

  // The check record, read and compared with the guard as it stands,
  // before any agent's command runs for it (guards-62). A guard whose
  // declaration, guard file or items do not load is one whose model
  // the change touches, so that step 1 finds the error.
  const read = readRecord(root, name);
  // The record as it stood before any agent's command in this run: a
  // part a run keeps is never one an agent wrote (guards-76).
  const prior = run.agent?.records?.get(name) ?? read;
  const full = run.full === true;
  let core: GuardCore | null = null;
  if (!full && read.record !== null) {
    try {
      core = loadGuardCore(root, name);
    } catch {
      // The load below reports the error.
    }
  }
  const agentRun = run.agent?.run ?? null;
  // A guard whose files an agent's command in this run changed takes
  // nothing from its record, and is not brought in step again.
  const byAgent = agentRun !== null && core !== null && revisedByAgent(root, core, agentRun);
  let stepsOnly = false;
  let faultsAs: string | null = null;
  let brought: Brought | null = null;
  if (!full && !byAgent && core !== null) {
    const model = read.record?.model;
    const modelAs = model !== undefined && model.sha256 === modelDigest(root, core);
    const code = read.record?.code;
    const codeAs = code === undefined || code.sha256 === codeDigest(root, core.binding);
    if (!codeAs && !modelAs) agent = { kind: "again" };
    else if (codeAs && modelAs) {
      stepsOnly = true;
      // The kept faults are as recorded where the record's `faults`
      // digest is that of their inputs as they stand (guards-62).
      const faults = read.record?.faults;
      if (faults !== undefined && faults.sha256 === faultsDigestNow(root, core)) faultsAs = faults.sha256;
    }
    else if (!codeAs && (run.agent ?? null) === null) {
      // Without `--revise`, no agent is called (guards-70).
      agent = { kind: "not revised" };
      stepsOnly = true;
    } else if (!codeAs && run.agent != null) {
      // Brought in step first (guards-64): what its command did settles
      // the guard (guards-65), which is then loaded as the command left
      // it and checked by every step.
      progress({ kind: "agent" });
      brought = await bringInStep(root, name, run.agent.words, run.agent.run);
      progress({ kind: "read" });
      if (brought !== null) {
        // Keep the command in the report even if checking stops here.
        agent = { kind: "command", brought };
        // Rows 1 to 3: not checked further.
        if (brought.cause !== null) {
          return { name, behavior: brought.rule.id, statement: brought.rule.statement, agent, inconclusive: brought.cause };
        }
      }
    }
  }

  // 1. Load. A guard with no translation yet has its declaration all
  // the same: `--output` leaves it in TLA+, for those who draft one.
  let guard: Guard;
  try {
    guard = loadGuard(root, name);
  } catch (error) {
    if (error instanceof NoTranslation && run.keep !== null) {
      try {
        const kept = prepareKeep(run.keep, name);
        writeFileSync(join(kept, DECLARATION_FILE), declarationModule(error.binding, error.binding.name));
      } catch (failure) {
        if (!(failure instanceof GuardError)) throw failure;
        return cannot(failure.message);
      }
    }
    return cannot(error instanceof GuardError ? error.message : `${UNEXPECTED}${said(error)}`);
  }
  // A sink held outside the code the rule depends on leaves the guard
  // one that cannot be checked, on every kind of run (guards-83).
  try {
    const sink = sinkFault(root, guard.binding);
    if (sink !== null) return cannot(`${guard.binding.folder}/binding.yaml: ${sink}`);
  } catch (error) {
    return cannot(`${UNEXPECTED}${said(error)}`);
  }
  // The digests of the files the checks read, taken as they are loaded
  // and compared when the checks end (guards-76, guards-79).
  const loaded: Loaded = { model: mapDigest(guard.modelFiles), code: codeDigest(root, guard.binding) };
  // The comparison decided whether to call an agent. Reuse also
  // requires the model actually loaded to match the record (guards-63).
  if (stepsOnly && loaded.model !== read.record?.model?.sha256) stepsOnly = false;

  // 2. The inputs against the approval record.
  let approval: Approval;
  let record: Inputs | null = null;
  try {
    record = readApproval(root, name);
    approval = { ...compareApproval(guard.inputs, record), unreadable: null };
  } catch (error) {
    if (!(error instanceof GuardError)) throw error;
    approval = { approved: false, recorded: true, changed: [], added: [], gone: [], unreadable: error.message };
  }
  // A record of its own the agent's command changed or added is told
  // as the agent's, whatever it holds (guards-65).
  if (brought?.wroteRecord) {
    approval = { approved: false, recorded: true, changed: [], added: [], gone: [], unreadable: null, wrote: true };
  } else if (approval.approved && brought !== null && brought.changedItems.length > 0) {
    // The working text can match the approved digest even though the
    // agent changed the item in the commit (guards-65).
    approval = { ...approval, approved: false, changed: brought.changedItems };
  }

  // The steps the change since the check record calls for (guards-63).
  // The proofs are checked whatever the code did with `--full`, and
  // where the record held this very model before any agent's command:
  // it would else lose a `model` part that still holds (guards-17).
  const prove = full || prior.record?.model?.sha256 === loaded.model;
  const plan: Plan = { agent, prove, notRunAgain: stepsOnly, faults: stepsOnly ? faultsAs : null };

  // TLC, and where it runs.
  let tools: Tools;
  progress({ kind: "tools" });
  try {
    tools = await run.tools();
  } catch (error) {
    if (!(error instanceof GuardError)) throw error;
    return cannot(error.message);
  }
  const home = makeHome();
  try {
    const shop: Shop = {
      tools,
      guard,
      home,
      keep: run.keep === null ? null : prepareKeep(run.keep, name),
      version: { tlc: null },
    };
    const report = await check(guard, approval, shop, plan);
    if ("cannot" in report) return { ...report, ...ran() };
    if (brought !== null) {
      report.brought = brought;
      // Another guard's approved item or record changed: this guard
      // does not pass in this run (guards-65).
      if (brought.others !== null) report.reasons.push(`the agent changed what a person approves: ${brought.others}`);
    }
    // The record that is true of the guard as it stands, written once
    // its checks end and before the run's end finds what is committed
    // (guards-76).
    report.record = {
      unreadable: read.unreadable,
      wrote: keepRecord(
        root,
        guard,
        report,
        stepsOnly ? (read.record?.model ?? null) : null,
        report.faultsNotRunAgain ? (read.record?.faults ?? null) : null,
        prior,
        loaded,
        run,
      ),
      recheckProofs: report.proofs.kind === "not accepted" && prior.record?.model?.sha256 === loaded.model,
    };
    return report;
  } catch (error) {
    if (!(error instanceof GuardError)) throw error;
    return cannot(error.message);
  } finally {
    removeFolder(home);
  }
}

/** The digests of a guard's model files and of its code as the guard
 * was loaded for its checks. The code digest can be unreadable. */
type Loaded = { model: string; code: string | null };

/**
 * Write the guard's check record that is true of it as it stands
 * (guards-76): the `model` part where steps 4, 5 and 9 established it in
 * this run (guards-79), or the record's own where they were taken
 * from it; the `code` part where the guard passes, else the one the
 * record held before any agent's command in this run (`prior`). A
 * part whose files changed while the guard was checked, their digest
 * when its checks end not the one they had when it was loaded, is not
 * written anew: the record keeps the part `prior` held. Spex's own
 * write is no agent's doing (guards-65).
 */
function keepRecord(
  root: string,
  guard: Guard,
  report: Checked,
  taken: CheckRecord["model"] | null,
  takenFaults: CheckRecord["faults"] | null,
  prior: RecordRead,
  loaded: Loaded,
  run: Run,
): RecordWrite {
  const standing = readRecord(root, guard.name);
  const held = prior.record;
  const part: CheckRecord = {};
  const { tlc, proof } = report.versions;
  // The guard as it then stands, with fresh item digests and the
  // binding the guard now names, read once; null where it no longer
  // loads, a failure kept so that no later part reads it again.
  let now: GuardCore | null | undefined;
  const fresh = (): GuardCore | null => {
    if (now !== undefined) return now;
    now = null;
    try {
      now = loadGuardCore(root, guard.name);
    } catch (error) {
      if (!(error instanceof GuardError) && !isFileError(error)) throw error;
    }
    return now;
  };
  // The digest of its model files then, taken once and shared by the
  // model and faults parts; null where it cannot be taken.
  let modelNow: string | null | undefined;
  const closingModel = (): string | null => {
    if (modelNow !== undefined) return modelNow;
    const core = fresh();
    modelNow = core === null ? null : modelDigest(root, core);
    return modelNow;
  };
  if (taken !== null) part.model = taken;
  else if (report.established && tlc !== null && proof !== null) {
    // A guard that no longer loads cannot earn a new model part.
    const sha256 = closingModel();
    if (sha256 !== null && sha256 === loaded.model) part.model = { proofs: proof.version, sha256, spex: report.versions.spex, tlc };
    else if (held?.model !== undefined) part.model = held.model;
  }
  const code = report.reasons.length === 0 ? codeDigest(root, guard.binding) : null;
  const codeAnew = code !== null && code === loaded.code && code === report.copiedCode;
  if (codeAnew) part.code = { sha256: code };
  else if (held?.code !== undefined) part.code = held.code;
  // The kept faults: the record's own part where they were taken from
  // it; a part taken anew only where step 8 ran in this run and the
  // code part is written anew, its digests the same when loaded and
  // copied as when the checks end; and otherwise none (guards-76).
  if (takenFaults !== null) part.faults = takenFaults;
  else if (codeAnew && report.faultsLoaded !== null) {
    const core = fresh();
    const model = closingModel();
    if (core !== null && model !== null && faultsDigestOf(root, core, model, code) === report.faultsLoaded) part.faults = { sha256: report.faultsLoaded };
  }
  const wrote = writeRecord(root, guard.name, part, standing);
  if (wrote !== null && run.agent != null) noteOwnWrite(root, run.agent.run, recordPath(guard.name));
  return wrote;
}

/**
 * Wait for runs started together, every one to its end, and hand
 * back what each found. Where runs fail, the failure told is that of
 * the first in the order given, whichever ended first: the same
 * inputs give the same report, and no run outlives its guard.
 */
async function together<T extends readonly unknown[]>(runs: T): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  const ended = await Promise.allSettled(runs);
  for (const one of ended) if (one.status === "rejected") throw one.reason;
  return ended.map((one) => (one as PromiseFulfilledResult<unknown>).value) as { -readonly [K in keyof T]: Awaited<T[K]> };
}

/** Why a kept fault whose copy was judged was not caught: the first
 * that holds in the order of the run's steps (guards-24). */
function faultReason(guard: Guard, made: Extract<CopyRun, { kind: "done" }>, assessed: Assessed): Reason {
  const { limits, binding } = guard;
  if (assessed.inherited) return { reason: "every violation on this copy was also found on the code as it stands", why: { kind: "also-on-the-code" } };
  // No record's effect is forbidden under every translation: the
  // first translation found one, or another did (guards-61).
  if (assessed.unsettled !== null) {
    return { reason: assessed.unsettled, why: assessed.dispute === null ? RECORDS_HALTED : { kind: "judged-differently" } };
  }
  if (made.short.length > 0) return shortReason(made.short[0], limits);
  const { tests } = made;
  if (tests?.failed != null) {
    const reason = `the binding failed: the test command (${tests.words.join(" ")}) could not start: ${tests.failed}`;
    return { reason, why: { kind: "tests-failed", ended: "not-started" } };
  }
  if (tests?.timedOut) {
    return { reason: `a timeout: the tests were not done after ${seconds(limits.seconds)}`, why: { kind: "tests-failed", ended: "timeout" } };
  }
  const failing = assessed.causes.find((cause) => cause.kind === "binding");
  if (failing?.kind === "binding") return { reason: `the binding failed: ${failing.cause}`, why: failing.what };
  if (assessed.halted !== null) return { reason: assessed.halted.cause, why: RECORDS_HALTED };
  const found = assessed.code;
  if (binding.kind === "module") {
    const other = found.differs + found.notReached;
    return {
      reason:
        `the code gave no effect the rule forbids in ${found.tested} ${found.tested === 1 ? "step" : "steps"} tested` +
        (other === 0 ? "" : `; ${other} did not give the model's effect`),
      why: { kind: "nothing-forbidden", unit: "steps", count: found.tested, differing: other },
    };
  }
  const { counts } = found;
  const judged = counts.matched + counts.forbidden + counts.differs;
  const status =
    tests === null || tests.code === 0
      ? ""
      : tests.code === null
        ? "; the tests were ended before they finished"
        : `; the tests ended with status ${tests.code}`;
  const left = tests?.left ? "; the tests left processes running when they ended" : "";
  return {
    reason:
      `the code gave no effect the rule forbids in ${judged} ${judged === 1 ? "record" : "records"} judged` +
      (counts.differs === 0 ? "" : `; ${counts.differs} not matched`) +
      status +
      left,
    why: { kind: "nothing-forbidden", unit: "records", count: judged, differing: counts.differs },
  };
}

async function check(guard: Guard, approval: Approval, shop: Shop, plan: Plan): Promise<{ name: string; cannot: Cannot[] } | Checked> {
  const { name, root, translations, limits } = guard;
  // The first translation in name order: its model is checked and
  // judges the code.
  const judging: Translation = translations[0];
  // Where the model is as the check record holds it, the form of the
  // translations, TLC without the code and the proofs are not run
  // again: what they found is taken from the record, and one run of
  // TLC lists the model's steps, which the code is tested and judged
  // against (guards-63).
  const stepsOnly = plan.notRunAgain;
  progress({ kind: stepsOnly ? "code" : "model" });

  // 4. Each translation alone, every fault of every one.
  const forms = stepsOnly ? [] : await together(translations.map((translation) => checkForm(shop, translation)));
  if (forms.some((faults) => faults.length > 0)) {
    return { name, cannot: forms.flat().map((cause) => ({ cause, note: null, steps: [] })) };
  }

  // 5. Without the code: the model, the translations against
  // each other, the cases. The runs start together.
  const [model, compared, cases] = stepsOnly
    ? [await checkModel(shop, judging, true), null, { kind: "done", failures: [] } as CasesCheck]
    : await together<[
        ReturnType<typeof checkModel>,
        ReturnType<typeof compareTranslations> | null,
        ReturnType<typeof checkCases>,
      ]>([checkModel(shop, judging), translations.length > 1 ? compareTranslations(shop) : null, checkCases(shop)]);
  const unreadable: Cannot[] = [];
  // A translation TLC could not go on in is told once: as the model
  // run met it, else the comparison, else the cases.
  const told = new Set<string>();
  for (const found of [model, compared, cases]) {
    if (found?.kind !== "cannot") continue;
    for (const one of found.cannot) {
      const file = /^(.*?\.tla)(:\d+:\d+)?: /.exec(one.cause)?.[1] ?? one.cause;
      if (!told.has(file)) unreadable.push(one);
      told.add(file);
    }
  }
  if (unreadable.length > 0) return { name, cannot: unreadable };
  if (cases.kind === "cannot" || compared?.kind === "cannot" || model.kind === "cannot") {
    throw new GuardError("TLC could not check the guard");
  }

  const causes: Cause[] = [];
  const failures = cases.kind === "done" ? cases.failures : [];
  const casesFailed = cases.kind === "stopped" || failures.length > 0;
  if (cases.kind === "stopped") causes.push({ kind: "stopped", cause: cases.cause });
  else if (failures.length > 0) causes.push({ kind: "cases" });
  if (compared?.kind === "differ") causes.push({ kind: "differ" });
  if (compared?.kind === "not compared") causes.push({ kind: "not compared", cause: compared.cause });
  // The run that only lists the model's steps checks nothing of the
  // rule: where it is stopped, the code is not validated, and that the
  // rule applies is taken from the check record.
  const listing = stepsOnly && model.kind === "not checked" ? `${model.cause} while it listed the model's steps` : null;
  if (listing !== null) causes.push({ kind: "stopped", cause: listing, during: "steps" });
  else if (model.kind === "not checked") causes.push({ kind: "stopped", cause: `${model.cause} while it checked the model`, during: "model" });
  if (!stepsOnly && model.kind === "checked" && model.applied === 0) causes.push({ kind: "never applied" });

  // Where the checks without the code first fell short.
  const short = listing !== null
    ? listing
    : casesFailed
    ? "the check of cases without the code failed"
    : compared?.kind === "differ"
      ? "the translations differ"
      : compared?.kind === "not compared"
        ? "the translations were not compared"
        : model.kind === "broken"
          ? "the rule is broken on the model"
          : model.kind === "not checked"
            ? "the model was not checked"
            : model.applied === 0 && !stepsOnly
              ? "the rule applies at no step of the model"
              : null;

  // A rule broken on the model, or a case that is not as marked, is a
  // finding the code can bear out or refute: the code is validated all
  // the same, where the translations agree and the rule applies
  // (guards-17). The run that found the rule broken stopped there, so
  // another lists the model's steps.
  const onward =
    !stepsOnly &&
    cases.kind === "done" &&
    (compared === null || compared.kind === "agreement") &&
    (model.kind === "broken" || (failures.length > 0 && model.kind === "checked" && model.applied > 0));
  const steps = onward && model.kind === "broken" ? await checkModel(shop, judging, true, "steps") : model;
  if (steps.kind === "cannot") return { name, cannot: steps.cannot };
  const unlisted = onward && steps.kind === "not checked" ? `${steps.cause} while it listed the model's steps` : null;
  if (unlisted !== null) causes.push({ kind: "stopped", cause: unlisted, during: "steps" });

  // Why the code is not validated, where it is not.
  const notValidated = onward ? unlisted : short;

  // Accepted proofs show that the translations agree for any values.
  // Those the check record holds were accepted; this run's are checked
  // only after the code, so every other translation judges the records
  // too (guards-61).
  const others = stepsOnly ? [] : translations.slice(1);

  // The revision as the copy of the project's code read it; null
  // where no copy was made, and it is then read at the end.
  let revised: string | null = null;

  // 6 and 7. Every case and every step of the model, and the
  // project's tests, on a copy; TLC judges their records.
  let digest: string | null = null;
  let copiedCode: string | null = null;
  // The digest of the kept faults' inputs as loaded and copied, and
  // whether they are taken from the check record (guards-63).
  let faultsLoaded: string | null = null;
  let faultsTaken = false;
  let code: OnCode | null = null;
  let project: ProjectBreaches = { index: new Map(), violations: new Set(), cases: new Map() };
  const faults: FaultCheck[] = [];
  if (notValidated !== null || steps.kind !== "checked") {
    for (const fault of guard.faults) {
      faults.push({ name: fault.name, tried: false, caught: null, reason: notValidated, why: { kind: "not-validated" }, reproduced: [] });
    }
  } else {
    const { table } = steps;
    // Every case, permitted and forbidden, in the item's order, before
    // the steps of the model (guards-21).
    const caused = guard.cases;
    const sequences: Call[][] = [
      ...caused.map((entry) => entry.steps.map((step) => ({ event: step.event, params: step.params }))),
      ...inOrder(table).map(({ row, path }) => [...path.map((step) => step.call), row.call]),
    ];
    progress({ kind: "code" });
    const copied = await runCopy(shop, sequences, null, null);
    digest = copied.digest;
    copiedCode = copied.copiedCode ?? null;
    revised = copied.revision ?? null;
    if (copied.run.kind === "binding") causes.push({ kind: "binding", cause: copied.run.cause, what: copied.run.what });
    else if (copied.run.kind === "timeout") causes.push({ kind: "timeout", seconds: limits.seconds, what: copied.run.what });
    else if (copied.run.kind === "done") {
      const assessed = await assess(shop, "records", judging, others, caused, table, copied.run, null);
      if ("cannot" in assessed) return { name, cannot: assessed.cannot };
      if (shop.keep !== null) keepSequences(shop.keep, "records", assessed, copied.run);
      code = assessed.code;
      project = {
        index: copied.run.book.index,
        violations: assessed.violations,
        cases: new Map(assessed.reproduced.map(({ label, sequence }) => [label, sequence])),
      };
      if (assessed.notRepeated !== null) causes.push(assessed.notRepeated);
      causes.push(...copied.run.short, ...assessed.causes);
    }

    // The kept faults' inputs as loaded for step 1 and copied for step
    // 6 (guards-76): where they are still those the check record's
    // `faults` digest was taken of, no kept fault is tried (guards-63).
    if (copiedCode !== null) {
      faultsLoaded = faultsDigest(mapDigest(guard.modelFiles), copiedCode, faultsFiles(guard.binding, guard.faultFiles));
    }
    faultsTaken = plan.faults !== null && faultsLoaded === plan.faults;

    // 8. The same on a copy with each kept fault. Without a copy of
    // the project's code there is no digest to hold a fault's copy to,
    // so no fault is tried (guards-24).
    const without = faultsTaken ? null : digest === null && copied.run.kind === "binding" ? copied.run.cause : null;
    for (const fault of without === null ? [] : guard.faults) {
      faults.push({ name: fault.name, tried: false, caught: null, reason: `the binding failed: ${without}`, why: BINDING_FAILED, reproduced: [] });
    }
    for (const [index, fault] of (without === null && !faultsTaken ? guard.faults : []).entries()) {
      progress({ kind: "fault", at: index + 1, of: guard.faults.length });
      const patched = await runCopy(shop, sequences, fault, copied.state ?? null);
      const notCaught = (reason: string, why: What): void => {
        faults.push({ name: fault.name, tried: true, caught: null, reason, why, reproduced: [] });
      };
      const made = patched.run;
      if (patched.digest === null && made.kind === "binding") {
        faults.push({ name: fault.name, tried: false, caught: null, reason: `the binding failed: ${made.cause}`, why: made.what, reproduced: [] });
      } else if (made.kind === "patch") notCaught(`the patch does not apply: ${made.cause}`, { kind: "patch-does-not-apply" });
      else if (made.kind === "nothing") notCaught("the patch changes nothing", { kind: "patch-changes-nothing" });
      else if (made.kind === "binding") notCaught(`the binding failed: ${made.cause}`, made.what);
      else if (made.kind === "timeout") notCaught(`a timeout: not done after ${seconds(limits.seconds)}`, made.what);
      else {
        const folder = `records-${fault.name}`;
        const assessed = await assess(shop, folder, judging, others, caused, table, made, project);
        if ("cannot" in assessed) return { name, cannot: assessed.cannot };
        if (shop.keep !== null) keepSequences(shop.keep, folder, assessed, made);
        const found = assessed.code.violation;
        const { reproduced } = assessed;
        if (found !== null) faults.push({ name: fault.name, tried: true, caught: found, reason: null, reproduced });
        else {
          const { reason, why } = faultReason(guard, made, assessed);
          const dispute = reason === assessed.unsettled ? assessed.dispute : null;
          faults.push({ name: fault.name, tried: true, caught: null, reason, why, dispute, reproduced });
        }
        faults[faults.length - 1].judged = assessed.code.judged;
      }
    }
  }

  // 9. The proofs, for any values, last of all. Where TLC found
  // something wrong at the declared values, a statement is false or its
  // check did not settle. Where the code broke the rule, differed from
  // the model or failed a case, the code or the model is to change, so
  // the proofs wait, unless the plan has them checked all the same
  // (guards-17).
  const refuted =
    code?.violation != null
      ? "the rule is violated on the code"
      : code?.difference != null
        ? "the code differs from the model"
        : code !== null && code.failed.length > 0
          ? "a case failed on the code"
          : null;
  const unproved = short ?? (plan.prove ? null : refuted);
  const proofs: Checked["proofs"] = stepsOnly
    ? { kind: "not run again" }
    : unproved === null
      ? await checkProofs(shop)
      : { kind: "not checked", cause: unproved };

  // Proofs not accepted leave the checks short, after what the code
  // left short.
  if (proofs.kind === "not accepted") causes.push({ kind: "proofs", reason: proofs.reason });

  // The one result, the highest row found (guards-23). A record not
  // judged for any cause leaves the result Inconclusive.
  const withModule = code !== null && code.kind !== "probes";
  const complete =
    code !== null && (!withModule || (code.tested === code.steps && code.casesAsStated === code.cases));
  const result: Result =
    code?.violation != null
      ? "Violated on the code"
      : code?.difference != null
        ? "Code differs from the model"
        : model.kind === "broken"
          ? "Rule broken on the model"
          : code !== null && code.failed.length > 0
            ? "Case failed"
            : causes.length > 0 || !complete || code?.notReached !== 0 || code?.notJudged !== 0 || code?.counts.notJudged !== 0
              ? "Inconclusive"
              : PASSING;

  // Whether it passes (guards-25).
  const system = shop.tools.proof;
  const proof =
    system.kind === "found"
      ? { version: system.version, solvers: system.solvers, variable: system.variable, pinned: system.pinned }
      : null;
  const reasons: string[] = [];
  if (!approval.approved) reasons.push("not approved");
  if (casesFailed) reasons.push("the check of cases without the code failed");
  // Where steps 4, 5 and 9 were not run, the translations' agreement is
  // taken from the check record (guards-25); their number is counted on
  // the guard as it stands.
  if (translations.length < 2) reasons.push("only one translation");
  if (compared?.kind === "differ") reasons.push("the translations differ");
  if (compared?.kind === "not compared") reasons.push("the translations were not compared");
  if (result !== PASSING) reasons.push(`the result is ${result}`);
  // The number of kept faults is counted on the guard as it stands,
  // whether or not they are taken from the record (guards-25).
  if (guard.faults.length === 0) reasons.push("no kept fault");
  // Each kind of reason in name order: every fault not caught, then
  // every fault not tried (guards-26).
  for (const fault of faults) if (fault.caught === null && fault.tried) reasons.push(`kept fault ${fault.name} not caught`);
  for (const fault of faults) if (!fault.tried) reasons.push(`kept fault ${fault.name} not tried`);
  // A case the code itself showed already rules out a pass by the
  // result. Only other cases need reproduction by a fault (guards-25).
  const forbidden: ForbiddenCase[] = guard.cases
    .filter((entry) => entry.kind === "forbidden")
    .map((entry) => ({
      label: entry.label,
      onCode: project.cases.get(entry.label) ?? null,
      by: faults.flatMap((fault) =>
        fault.reproduced.filter((one) => one.label === entry.label).map((one) => ({ fault: fault.name, sequence: one.sequence })),
      ),
    }));
  // Kept faults taken from the record reproduce every forbidden case,
  // as the record holds it (guards-25).
  for (const entry of faultsTaken ? [] : forbidden) {
    if (entry.onCode === null && entry.by.length === 0) reasons.push(`forbidden case "${entry.label}" reproduced by no kept fault`);
  }

  return {
    name,
    behavior: guard.items.behavior.id,
    statement: guard.items.behavior.statement,
    agent: plan.agent,
    approval,
    record: { unreadable: null, wrote: null, recheckProofs: false },
    notRunAgain: plan.notRunAgain,
    faultsNotRunAgain: faultsTaken,
    cases: {
      count: guard.cases.length,
      permitted: guard.cases.filter((entry) => entry.kind === "permitted").length,
      forbidden: guard.cases.filter((entry) => entry.kind === "forbidden").length,
      translations: translations.map((translation) => translation.name),
      failures,
    },
    compared,
    judging: judging.name,
    model:
      model.kind === "checked"
        ? {
            kind: "checked",
            states: model.table.paths.size,
            steps: model.table.rows.length,
            applied: model.applied,
            collision: model.collision,
          }
        : model,
    proofs,
    code,
    notValidated,
    result,
    causes,
    assumes: [
      ...assumptions(proof, guard.binding.kind, Object.keys(guard.binding.vocabulary.orders).length > 0),
      // What steps 4, 5 and 9 would have found rests on the check record
      // (guards-23).
      ...(stepsOnly ? ["the check record is true of this model: not checked"] : []),
      // What the kept faults would have found rests on it too.
      ...(faultsTaken ? ["the check record is true of these kept faults: not checked"] : []),
    ],
    versions: {
      spex: spexVersion(),
      node: process.versions.node,
      tlc: shop.version.tlc,
      pinned: shop.tools.pinned,
      java: shop.tools.javaVersion,
      proof,
    },
    revision: revised ?? revision(root, [...guard.binding.files, guard.binding.folder]),
    digest,
    copiedCode,
    faultsLoaded: faultsTaken ? null : faultsLoaded,
    limits,
    faults,
    forbidden,
    reasons,
    brought: null,
    // Every case as marked under every translation, the translations
    // in agreement or one, the model checked with the rule applying at
    // some step, and the proofs accepted (guards-79).
    established:
      !stepsOnly &&
      !casesFailed &&
      cases.kind === "done" &&
      (compared === null || compared.kind === "agreement") &&
      model.kind === "checked" &&
      model.applied > 0 &&
      proofs.kind === "accepted",
  };
}

/** The environment without an outer SPEX_RECORDS: only the test command is given one, by Spex. */
function withoutRecords(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const rest = { ...env };
  delete rest.SPEX_RECORDS;
  return rest;
}

/** An entry's name as it stands where it is plain, else as JSON writes it, so no name a test chose adds a line to the report. */
function printedName(name: string): string {
  return /^[\x20-\x7e]+$/.test(name) ? name : JSON.stringify(name);
}
