// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-16, guards-17, guards-27, guards-41),
 * DR-252, DR-260: the two commands.
 * `spex verify [--full | --revise] [--output <folder>] [<guard>…]`
 * checks every guard, or the ones named, and exits 0 only when each
 * passes. `spex approve <guard>` prints what a person is approving
 * and writes the approval record: the whole review, or with a last
 * record what changed since it. Both keep their own exits, as
 * `spex lint` does.
 */

import { lstatSync, readlinkSync, realpathSync, statSync } from "node:fs";
import * as nodeModule from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { resolveBase } from "../resolve-base.js";
import { compareApproval, itemLabel, prepareApproval, readApproval, type Inputs } from "./approval.js";
import { REPORT_FILE, keptBySpex, leaveReport, prepareKeep } from "./checks.js";
import { inside, removeCopies } from "./copy.js";
import { listGuards, loadGuard, type Guard } from "./files.js";
import { earlierTexts } from "./history.js";
import { stopProcesses } from "./processes.js";
import { readRecord } from "./record.js";
import { agentWords, barredReasons, broughtReasons, headState, newAgentRun, notFit, settleLate } from "./agent.js";
import { refuse, refuseUse, sayApproved, sayBroughtInStep, sayCount, sayGuard, sayHeading, sayNoGuards, sayChanges, sayReview, type Since as Approved } from "./report.js";
import { reportFile } from "./report-json.js";
import { findTools, type Tools } from "./tlc.js";
import { formFaults } from "./translation.js";
import { GuardError } from "./types.js";
import { UNEXPECTED, checkGuard, passes, spexVersion, type GuardReport } from "./verify.js";
import { endProgress, progressOn, startProgress } from "./progress.js";

/** The first option among a command's words, if any. */
function optionIn(args: readonly string[]): string | undefined {
  return args.find((arg) => arg.startsWith("-") && arg !== "-");
}

function causeOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether nothing stands at `path`. A path below a file has nothing
 * there either: one system says so and another calls it no folder,
 * and both are taken alike, so that a run refuses the same on each. */
function absent(path: string): boolean {
  try {
    return lstatSync(path, { throwIfNoEntry: false }) === undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOTDIR") return true;
    throw error;
  }
}

/** A path with every link in the part of it that exists followed, a
 * link that leads to a place that is not there yet too: where it
 * would be written is where it leads. */
function realPath(path: string, hops = 0): string {
  let known = resolve(path);
  const rest: string[] = [];
  while (absent(known) && dirname(known) !== known) {
    rest.unshift(known.slice(dirname(known).length).replace(/^[\\/]/, ""));
    known = dirname(known);
  }
  try {
    return join(realpathSync.native(known), ...rest);
  } catch (error) {
    // No more links than a system follows before it calls them a loop.
    if (hops >= 40 || absent(known) || !lstatSync(known).isSymbolicLink()) throw error;
    return join(realPath(resolve(dirname(known), readlinkSync(known)), hops + 1), ...rest);
  }
}

/**
 * Why the OS temp folder cannot hold a run's copies and generated
 * files, or null: it lies in the project, where a run writes nothing
 * and where a copied folder could hold the copy being made of it
 * (guards-28).
 */
function tempFault(root: string): string | null {
  let temp: string;
  try {
    temp = realpathSync.native(tmpdir());
    if (!inside(realpathSync.native(root), temp)) return null;
  } catch {
    // A temp folder that is not there fails by itself where it is used.
    return null;
  }
  return `the OS temp folder ${temp} lies in the project \u2014 point TMPDIR, or TEMP and TMP on Windows, at a folder outside it`;
}

/**
 * Why `--output <folder>` cannot be used, or null: the folder, links
 * followed, lies in the project. What a run generates is kept outside
 * it alone, ignored by Git or not, so that no guard, of this run or of
 * a later one, meets it among the files it copies
 * (guards-28).
 */
function keepFault(root: string, keep: string): string | null {
  if (inside(realpathSync.native(root), keep)) return "the folder lies in the project \u2014 name a folder outside it";
  // Nothing is kept in a file: the folder, or the part of its path
  // that is there, is a folder.
  let standing = keep;
  while (absent(standing) && dirname(standing) !== standing) standing = dirname(standing);
  return statSync(standing).isDirectory() ? null : `${standing} is no folder`;
}

/**
 * `spex verify [--full | --revise] [--output <folder>] [<guard>…]`
 * (guards-17). With `--revise`, the agent `SPEX_AGENT` names brings
 * a guard whose code changed and model did not in step (guards-64);
 * without it, no agent is called, whatever `SPEX_AGENT` holds
 * (guards-70). Returns the exit status: 0 when every guard it
 * checked passes or there is none, 3 where an agent's command revised
 * a file and the run is fit to publish, else 1; and 1 where a report
 * file `--output` asks for could not be written. An interrupt stops the
 * copy being checked, removes every copy and exits 130 at once; a
 * quit exits 131, a request to end 143 and a hangup 129 the same way
 * (guards-27).
 */
export async function verify(words: string[]): Promise<number> {
  const args: string[] = [];
  let kept: string | undefined;
  let full = false;
  let revise = false;
  for (let at = 0; at < words.length; at += 1) {
    const word = words[at];
    if (word === "--full") full = true;
    else if (word === "--revise") revise = true;
    else if (word === "--output" || word.startsWith("--output=")) {
      const value = word === "--output" ? words[++at] : word.slice("--output=".length);
      if (value === undefined || value === "") {
        refuseUse("verify", "--output needs a folder");
        return 1;
      }
      kept = value;
    } else if (word.startsWith("-") && word !== "-") {
      refuseUse("verify", `unknown option ${word}`);
      return 1;
    } else args.push(word);
  }
  // `--revise` is refused with `--full`, whatever `SPEX_AGENT` holds,
  // and then without an agent to call (guards-27, guards-64).
  if (revise && full) {
    refuseUse("verify", "--revise cannot be given with --full");
    return 1;
  }
  const agentCommand = revise ? agentWords() : null;
  if (revise && agentCommand === null) {
    refuseUse("verify", "--revise needs an agent \u2014 name its command in SPEX_AGENT");
    return 1;
  }
  // The process of a copy tells of the modules it loads through
  // module.registerHooks, which Node has from 22.15.
  if (typeof nodeModule.registerHooks !== "function") {
    refuse("verify", `needs Node 22.15 or newer to see what a copy's process loads; this is Node ${process.versions.node}`);
    return 1;
  }
  let root: string;
  let known: string[];
  try {
    root = resolveBase(undefined);
    known = listGuards(root);
  } catch (error) {
    refuse("verify", causeOf(error));
    return 1;
  }
  const unknown = args.find((name) => !known.includes(name));
  if (unknown !== undefined) {
    refuse("verify", `${unknown} is no guard under guards/`);
    return 1;
  }
  // A later mention cannot check an agent's revision in the same run.
  const names = args.length > 0 ? [...new Set(args)] : known;
  let keep: string | null = null;
  if (kept !== undefined) {
    let fault: string | null;
    try {
      keep = realPath(kept);
      fault = keepFault(root, keep);
    } catch (error) {
      refuse("verify", `--output ${kept}: ${causeOf(error)}`);
      return 1;
    }
    if (fault !== null) {
      refuse("verify", `--output ${kept}: ${fault}`);
      return 1;
    }
    // What a run writes is `<folder>/<guard>`: a guard named as a
    // folder that holds the project would be given the project itself.
    // Links are followed, and the name is as the file system keeps it:
    // one that ignores case holds the project under another spelling.
    const base = realpathSync.native(root);
    let holds: string | undefined;
    let taken: string | undefined;
    try {
      holds = names.find((name) => inside(realPath(join(keep as string, name)), base));
      taken = names.find((name) => !absent(join(keep as string, name)) && !keptBySpex(join(keep as string, name)));
    } catch (error) {
      // The folder lies where this user may not look.
      refuse("verify", `--output ${kept}: ${causeOf(error)}`);
      return 1;
    }
    if (holds !== undefined) {
      refuse("verify", `--output ${kept}: ${join(resolve(kept), holds)} holds the project \u2014 name another folder`);
      return 1;
    }
    if (taken !== undefined) {
      refuse("verify", `--output ${kept}: ${join(resolve(kept), taken)} was not kept by spex verify \u2014 remove it, or name another folder`);
      return 1;
    }
  }
  if (names.length === 0) {
    sayNoGuards();
    return 0;
  }
  const temp = tempFault(root);
  if (temp !== null) {
    refuse("verify", temp);
    return 1;
  }

  // A signal stops the copy's processes with all they started, removes
  // every copy and exits at once with 128 plus the signal's number.
  // Each process a run starts leads a session of its own, so no key
  // typed at the terminal reaches it: SIGQUIT is handled as well.
  const signals = { SIGINT: 130, SIGQUIT: 131, SIGTERM: 143, SIGHUP: 129 } as const;
  const stops = Object.entries(signals).map(([signal, status]) => {
    const stop = (): void => {
      endProgress();
      stopProcesses();
      removeCopies();
      process.exit(status);
    };
    process.on(signal, stop);
    return (): void => void process.off(signal, stop);
  });
  try {
    // Java and the jar are found once, and only when a guard needs TLC.
    let found: Promise<Tools> | undefined;
    const tools = (): Promise<Tools> => (found ??= findTools());
    // With `--revise`, the agent `SPEX_AGENT` names brings a guard in
    // step (guards-64); without it, none is called (guards-70).
    const words = agentCommand;
    // Each guard's check record as it stood before any agent's command
    // ran, the one whose parts a run keeps (guards-76).
    const agent = words === null ? null : { words, run: newAgentRun(), records: new Map(names.map((name) => [name, readRecord(root, name)])) };
    // Every guard's folder is made anew before the first is checked, so
    // that nothing an earlier run left for any of them is taken for
    // what this one found, however far it comes (guards-41).
    for (const name of keep === null ? [] : names) {
      try {
        prepareKeep(keep as string, name);
      } catch (error) {
        refuse("verify", `--output ${kept}: ${causeOf(error).replace(/^--output: /, "")}`);
        return 1;
      }
    }
    // The report files that could not be written, told once the whole
    // report is printed: the run then exits 1, whatever else it found
    // (guards-27).
    const unwritten: string[] = [];
    const leave = (report: GuardReport): void => {
      if (keep === null) return;
      const cause = leaveReport(keep, report.name, reportFile(report, spexVersion()));
      if (cause !== null) unwritten.push(`--output ${kept}: ${report.name}/${REPORT_FILE}: ${cause}`);
    };
    const end = (status: number): number => {
      for (const cause of unwritten) refuse("verify", cause);
      return unwritten.length === 0 ? status : 1;
    };
    startProgress(names.length);
    sayHeading();
    let passing = 0;
    // Where an agent may revise the project's files, the blocks are
    // printed at the end of the run: whether what it revised is
    // committed is found then (guards-65).
    const held: GuardReport[] = [];
    for (const [before, name] of names.entries()) {
      progressOn(name, before + 1);
      // One guard's check is no other's: an error Spex did not expect
      // while it checked this one leaves this one not checked, and the
      // guards after it are checked all the same (guards-17).
      let report: GuardReport;
      try {
        report = await checkGuard(root, name, { tools, keep, full, agent });
      } catch (error) {
        report = { name, cannot: [{ cause: `${UNEXPECTED}${causeOf(error)}`, note: null, steps: [] }] };
      }
      if (agent !== null) {
        held.push(report);
        continue;
      }
      if (passes(report)) passing += 1;
      sayGuard(report);
      leave(report);
    }
    if (agent === null) {
      sayCount(passing, names.length);
      return end(passing === names.length ? 0 : 1);
    }
    // What a process an agent's command left running did after the
    // command ended is that command's doing (guards-65).
    settleLate(root, agent.run);
    const revised = agent.run.revised.size > 0;
    const head = revised ? headState(root) : null;
    for (const report of held) {
      if (head !== null && "brought" in report && report.brought !== null) report.reasons.push(...broughtReasons(report.brought, head));
      // A guard is checked once in a run; were it checked again, a
      // change an agent may not make, called for it at one block,
      // would keep every block of it from passing (guards-81).
      if ("reasons" in report) report.reasons.push(...barredReasons(agent.run, report.name, report.brought));
      if (passes(report)) passing += 1;
      sayGuard(report);
    }
    // The reasons are complete only now that every block is printed.
    for (const report of held) leave(report);
    sayCount(passing, names.length);
    if (head === null) return end(passing === names.length ? 0 : 1);
    // A run in which an agent's command revised a file exits 3 where it
    // is fit to publish, and 1 otherwise (guards-27).
    const lines = notFit(agent.run, head);
    sayBroughtInStep(lines);
    return end(lines === null ? 3 : 1);
  } catch (error) {
    // Nothing about a guard: the run itself could not go on.
    refuse("verify", causeOf(error));
    return 1;
  } finally {
    endProgress();
    for (const off of stops) off();
    removeCopies();
  }
}

/**
 * `spex approve [--full] <guard>` (guards-16, guards-86). Returns the
 * exit status: 0 with the record written or already current, else 1.
 * It prints the whole review where `--full` is given, before or after
 * the guard and as often as given, where there is no last record or it
 * cannot be read; else what changed since the last record. It runs no
 * TLC and asks no question.
 */
export async function approve(words: string[]): Promise<number> {
  const full = words.includes("--full");
  const args = words.filter((word) => word !== "--full");
  const option = optionIn(args);
  if (option !== undefined) {
    refuseUse("approve", `unknown option ${option}`);
    return 1;
  }
  if (args.length === 0) {
    refuseUse("approve", "missing <guard>");
    return 1;
  }
  if (args.length > 1) {
    refuseUse("approve", `unexpected argument ${args[1]}`);
    return 1;
  }
  const name = args[0];
  try {
    const root = resolveBase(undefined);
    if (!listGuards(root).includes(name)) {
      refuse("approve", `${name} is no guard under guards/`);
      return 1;
    }
    let guard: Guard;
    try {
      guard = loadGuard(root, name);
    } catch (error) {
      refuse("approve", `${name} cannot be checked — ${causeOf(error)}`);
      return 1;
    }
    // A translation's form is checked by its text; TLC is not run.
    const faults = guard.translations.flatMap((translation) =>
      formFaults(translation).map(
        (fault) => `${translation.file}${fault.line === null ? "" : `:${fault.line}:${fault.col}`}: ${fault.message}`,
      ),
    );
    if (faults.length > 0) {
      refuse("approve", `${name} cannot be checked — ${faults.join("; ")}`);
      return 1;
    }
    let since: Approved;
    let last: Inputs | null = null;
    try {
      last = readApproval(root, name);
      since = last === null ? null : compareApproval(guard.inputs, last);
    } catch (error) {
      if (!(error instanceof GuardError)) throw error;
      since = error.message;
    }
    const record = prepareApproval(root, name, guard.inputs);
    if (full || since === null || typeof since === "string" || last === null) {
      await sayReview(guard, since, record.path, record.write !== null);
    } else {
      // Each changed or gone item's earlier wording, by the digest the
      // last record holds, in one walk of the history for them all.
      const sought = new Map<string, string>();
      for (const label of [...since.changed, ...since.gone]) sought.set(label.slice("item ".length), last[label]);
      const found = since.approved ? new Map<string, string>() : earlierTexts(root, sought);
      const earlier = new Map([...found].map(([id, text]) => [itemLabel(id), text]));
      await sayChanges(guard, since, earlier, record.path, record.write !== null);
    }
    if (record.write !== null) {
      record.write();
      await sayApproved(name, record.path);
    }
    return 0;
  } catch (error) {
    refuse("approve", causeOf(error));
    return 1;
  }
}
