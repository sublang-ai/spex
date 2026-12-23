// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244 and DR-252: what the integration
 * suites on probes and records share. Beside the fixture's guard of
 * `guards-fixture.test.ts` stands a second guard, lock-10, on a
 * second binding, `lock-tests`, that has probes alone: a probe of
 * plain `.mjs` in `test/` that writes the three lines and the helper
 * the tests call, which causes each event and records it, both named
 * under `probes`, and a test for each permitted case, run by
 * `node --test`, with `files: [src, test]`.
 * Each scenario checks lock-10 alone, in a folder of its own.
 *
 * Where a probe's misbehavior is the subject, the test command is
 * `node test/replay.mjs`, which copies plain files of lines kept in
 * `test/lines/` into the folder SPEX_RECORDS names.
 *
 * This file holds no test: it is named as one so that it stays out of
 * the published package.
 */

import { it } from "node:test";
import assert from "node:assert/strict";
import { cpSync, readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import {
  BINDING_MJS,
  BINDING_YAML,
  FAULT,
  GETS,
  GUARD_YAML,
  PROOF_A,
  PROOF_B,
  PROOFS_CAUSE,
  PROVED,
  SHORT_LIMITS,
  SPEC,
  SPEC_FILE,
  TRANSLATION_A,
  TRANSLATION_B,
  filesOf,
  lineOf,
  scratch,
  spex,
  swap,
  template,
  under,
  write,
  type Change,
  type Ran,
} from "./guards-fixture.test.js";

export const PGUARD = "lock-10";
export const PBINDING = "guards/bindings/lock-tests";
export const PDECLARATION = `${PBINDING}/binding.yaml`;
export const PMODULE = `${PBINDING}/binding.mjs`;
export const PROBE = "test/lock-probe.mjs";
export const TESTS = "test/lock.test.mjs";
/** The helper the tests call: it causes each event and records it,
 * so it is a probe too (guards-50). */
export const HELPER = "test/probed.mjs";
export const REPLAY = "test/replay.mjs";
export const PGUARD_FILE = `guards/${PGUARD}/guard.yaml`;
export const PFAULT_FILE = `guards/${PGUARD}/faults/grants-twice.patch`;
export const PAPPROVAL = `guards/${PGUARD}/approval.json`;

/** The second guard's item: the fixture's, checked through the tests. */
export const PSPEC = `${SPEC.trimEnd()}

### lock-10

When \`spex verify\` checks the lock through the project's tests, it shall find that a held lock stays with its holder [[lock-3](#lock-3)], reading the rule by these cases:

- permitted — a second taker waits: ann takes the free lock and gets it, and bob takes it;
  the lock is refused, stays with ann, and bob waits;
- forbidden — a second taker gets the lock: the same two takes, ending with the lock granted;
- permitted — the first waiting user is next: ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits.
`;

/** The test command of the second binding. */
export const TESTS_LINE = "tests: [node, --test, 'test/*.test.mjs']";

/** The second binding's probes: the probe and the helper. */
export const PROBES_LINE = `probes: [${PROBE}, ${HELPER}]`;

export const PBINDING_YAML = swap(BINDING_YAML, "files:\n  - src\n", `files: [src, test]\n${PROBES_LINE}\n${TESTS_LINE}\n`);

/** The probe: where SPEX_RECORDS names a folder, each sequence's lines
 * go to this process's file there; otherwise it writes nothing. */
export const PROBE_MJS = `import { appendFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.env.SPEX_RECORDS;
let sequences = 0;

function line(sequence, spex, rest) {
  if (!folder) return;
  const n = sequence.n;
  sequence.n += 1;
  appendFileSync(join(folder, \`\${process.pid}.jsonl\`), \`\${JSON.stringify({ spex, seq: sequence.seq, n, ...rest })}\\n\`);
}

/** A fresh sequence for a fresh lock, named by its test. */
export function begin(test) {
  sequences += 1;
  const sequence = { seq: String(sequences), n: 0 };
  line(sequence, "start", { test });
  return sequence;
}

export function record(sequence, event, params, effect) {
  line(sequence, "record", { event, params, effect });
}

export function end(sequence) {
  line(sequence, "end", {});
}
`;

/** What the tests share: a fresh lock whose takes and leaves are
 * recorded, the sequence ended in the test's tear-down. */
export const PROBED = `import { create, leave, take } from "../src/lock.mjs";
import { begin, end, record } from "./lock-probe.mjs";

export function probed(t) {
  const lock = create();
  const sequence = begin(t.name);
  t.after(() => end(sequence));
  return {
    take(who) {
      const granted = take(lock, who);
      record(sequence, "take", { who }, { granted, holder: lock.holder, waiting: [...lock.waiting] });
      return granted;
    },
    leave(who) {
      leave(lock);
      record(sequence, "leave", { who }, { holder: lock.holder, queue: lock.waiting.length });
      return lock.holder;
    },
  };
}
`;

/** A test for each permitted case, and one more. */
export const TESTS_MJS = `import { test } from "node:test";
import assert from "node:assert/strict";
import { probed } from "./probed.mjs";

test("a second taker waits", (t) => {
  const lock = probed(t);
  assert.equal(lock.take("ann"), true);
  assert.equal(lock.take("bob"), false);
});

test("the first waiting user is next", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("cy");
  lock.take("bob");
  assert.equal(lock.leave("ann"), "bob");
});

test("a lock left free", (t) => {
  const lock = probed(t);
  lock.take("bob");
  lock.leave("bob");
  assert.equal(lock.take("cy"), true);
});
`;

export const REPLAY_MJS = `import { cpSync, readFileSync, readdirSync } from "node:fs";
if (process.env.SPEX_RECORDS) cpSync(new URL("./lines", import.meta.url), process.env.SPEX_RECORDS, { recursive: true });
`;

export const PFILES: Readonly<Record<string, string>> = {
  [SPEC_FILE]: PSPEC,
  [PDECLARATION]: PBINDING_YAML,
  [PROBE]: PROBE_MJS,
  [HELPER]: PROBED,
  [TESTS]: TESTS_MJS,
  [PGUARD_FILE]: swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"),
  [`guards/${PGUARD}/translations/a.tla`]: TRANSLATION_A,
  [`guards/${PGUARD}/translations/b.tla`]: TRANSLATION_B,
  [`guards/${PGUARD}/proofs/a_proofs.tla`]: PROOF_A,
  [`guards/${PGUARD}/proofs/b_proofs.tla`]: PROOF_B,
  [PFAULT_FILE]: FAULT,
};

/** The second binding with the first's module too. */
export const BOTH: Change = { [PMODULE]: BINDING_MJS };

/** The suite runs under `node --test`, which tells the processes it
 * starts that they run within a test file: a `node --test` the tests
 * of a copy run would then run no file. The variable is taken away
 * for the runs of the CLI. */
export const TEST_ENV: Record<string, string | null> = { NODE_TEST_CONTEXT: null };

let made = 0;

/** A fresh copy of the fixture project with the second guard and
 * `change` made, lock-10 approved through the CLI unless told otherwise. */
export async function probesProject(change: Change = {}, options: { approve?: boolean } = {}): Promise<string> {
  made += 1;
  const dir = join(scratch, `probes-${made}`);
  cpSync(template, dir, { recursive: true });
  for (const [path, text] of Object.entries(PFILES)) write(dir, path, text);
  for (const [path, text] of Object.entries(change)) write(dir, path, text);
  if (options.approve !== false) {
    const approved = await spex(dir, ["approve", PGUARD]);
    assert.equal(approved.code, 0, `the second guard is approved: ${approved.stderr}${approved.stdout}`);
  }
  return dir;
}

/** lock-10's block of a report. */
export function pblock(stdout: string): string[] {
  const lines = stdout.split("\n");
  const start = lines.findIndex((line) => line === PGUARD || line.startsWith(`${PGUARD} — `));
  assert.ok(start >= 0, `the report has a block for ${PGUARD}:\n${stdout}`);
  const end = lines.indexOf("", start);
  return lines.slice(start, end < 0 ? undefined : end);
}

/** Each process's file of records named `<pid>.jsonl` in a report,
 * the number written `<pid>`, so that two runs print the same lines.
 * The files of lines the scenarios write, `4711.jsonl` and
 * `4712.jsonl`, keep their names. */
export function nopid(lines: string[]): string[] {
  return lines.map((line) => line.replace(/\b(?!471[12]\.)\d+\.jsonl\b/g, "<pid>.jsonl"));
}

/** Verify lock-10 alone with `change` made; the run leaves the
 * project's files as they were. */
export async function probesVerified(
  change: Change = {},
  options: { approve?: boolean; env?: Record<string, string | null>; keep?: string } = {},
): Promise<Ran & { dir: string; lines: string[] }> {
  const dir = await probesProject(change, options);
  const files = filesOf(dir, { records: false });
  const ran = await spex(dir, ["verify", ...(options.keep === undefined ? [] : ["--output", options.keep]), PGUARD], { env: { ...TEST_ENV, ...options.env } });
  assert.deepEqual(filesOf(dir, { records: false }), files, "the project holds the same files with the same bytes but the check record");
  return { ...ran, dir, lines: pblock(ran.stdout) };
}

/** Verify lock-10 with `change` made, where it cannot be checked, and
 * return the lines under its name. */
export async function probesCannot(change: Change): Promise<string[]> {
  const ran = await probesVerified(change, { approve: false });
  assert.equal(ran.lines[0], PGUARD, `a guard that cannot be checked prints its name alone: ${ran.stdout}`);
  assert.ok(ran.lines[1].startsWith("  Cannot be checked — "), ran.stdout);
  assert.equal(ran.code, 1, "a guard that cannot be checked exits 1");
  return ran.lines.slice(1);
}

/** The test command replaced by one that copies the files of lines
 * `files` holds, by name, into the folder SPEX_RECORDS names. */
export function replay(files: Record<string, string>, change: Change = {}): Change {
  const lines: Change = {};
  for (const [name, text] of Object.entries(files)) lines[`test/lines/${name}`] = text;
  return { [PDECLARATION]: swap(PBINDING_YAML, TESTS_LINE, `tests: [node, ${REPLAY}]`), [REPLAY]: REPLAY_MJS, ...lines, ...change };
}

// ---------------------------------------------------------------
// Lines a probe writes
// ---------------------------------------------------------------

export type Rec = { event: string; params?: Record<string, unknown>; effect?: Record<string, unknown> };

export const take = (who: string, granted: boolean, holder: string | null, waiting: string[]): Rec => ({ event: "take", params: { who }, effect: { granted, holder, waiting } });
export const leave = (who: string, holder: string | null, queue: number): Rec => ({ event: "leave", params: { who }, effect: { holder, queue } });
export const reset = (): Rec => ({ event: "reset" });

/** A whole sequence's lines: its start, its records and its end. */
export function sequence(seq: string, test: string | null, records: Rec[]): string {
  return [start(seq, test), ...records.map((rec, at) => recordLine(seq, at + 1, rec)), endLine(seq, records.length + 1)].join("");
}

export function start(seq: string, test: string | null): string {
  return `${JSON.stringify({ spex: "start", seq, n: 0, ...(test === null ? {} : { test }) })}\n`;
}

export function recordLine(seq: string, n: number, rec: Rec): string {
  return `${JSON.stringify({ spex: "record", seq, n, ...rec })}\n`;
}

export function endLine(seq: string, n: number): string {
  return `${JSON.stringify({ spex: "end", seq, n })}\n`;
}

/** The two permitted cases, each in a whole sequence of its own, as
 * the tests of the second binding write them. */
export const WAITS_RECORDS: Rec[] = [take("ann", true, "ann", []), take("bob", false, "ann", ["bob"])];
export const NEXT_RECORDS: Rec[] = [
  take("ann", true, "ann", []),
  take("cy", false, "ann", ["cy"]),
  take("bob", false, "ann", ["cy", "bob"]),
  leave("ann", "bob", 1),
];
export const CASES_LINES = sequence("1", "a second taker waits", WAITS_RECORDS) + sequence("2", "the first waiting user is next", NEXT_RECORDS);

// ---------------------------------------------------------------
// What the second guard's report shares
// ---------------------------------------------------------------

export const PROBES_CASES = "    the 2 permitted cases each opened a sequence and went as their steps state";
export const PROBES_ASSUME = [
  "             values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice",
  "             the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole",
  "             the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps",
];

/** Verify lock-10 with the change made for a time limit, where only
 * the test command is to reach it. A report with a line that `other`
 * matches shows another run stopped at the limit: the scenario is
 * then tried with the longer one. */
export async function probesWithinLimit(
  change: (seconds: number) => Change,
  other: RegExp,
  options: { env?: Record<string, string | null> } = {},
): Promise<{ ran: Awaited<ReturnType<typeof probesVerified>>; seconds: number }> {
  for (const seconds of SHORT_LIMITS) {
    const ran = await probesVerified(change(seconds), options);
    if (seconds === SHORT_LIMITS.at(-1) || !ran.lines.some((line) => other.test(line))) return { ran, seconds };
  }
  throw new Error("no time limit to try");
}

/** The guard file of lock-10 with a time limit of `seconds`. */
export function plimit(seconds: number): Change {
  return { [PGUARD_FILE]: swap(swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"), "limits: { seconds: 60 }", `limits: { seconds: ${seconds} }`) };
}

// ---------------------------------------------------------------
// Synthetic records at scale
// ---------------------------------------------------------------

/**
 * A test command that writes synthetic lines for the lock, as two test
 * processes would, to `4711.jsonl` and `4712.jsonl`: a lock that
 * follows the model, its users the declared three or, in `share`
 * percent of the sequences, four drawn from them and `outside` others,
 * with an effect the rule forbids planted in one sequence in 500 and
 * another effect not the model's in one in 700, each with records
 * after it. Seeded, so every run writes the same bytes. `synth` with
 * no folder writes nothing and returns what a right judge must count,
 * and for each sequence in the order Spex numbers them its records and
 * the keys of its different records.
 */
export const SYNTH_MJS = `import { createWriteStream } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function synth({ records, mean, outside = 0, share = 20, one = false }, folder) {
  let seed = 20261129;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const names = ["ann", "bob", "cy", ...Array.from({ length: outside }, (_, i) => \`\${i % 2 ? "u" : "U"}\${String(i).padStart(5, "0")}/\${i % 7}\`)];
  const files = folder ? [0, 1].map((k) => createWriteStream(join(folder, \`\${4711 + k}.jsonl\`))) : null;
  const truth = { sequences: 0, records: 0, matched: 0, forbidden: 0, differs: 0, notJudged: 0, applied: 0, beyond: 0, firstForbidden: null };
  // The steps of the model the matched records reach, followed as Spex follows TLC's table.
  const reached = new Set();
  const declared = (who) => names.indexOf(who) < 3;
  const order = [[], []];
  let written = 0;
  while (written < records) {
    truth.sequences += 1;
    const id = truth.sequences;
    const seq = String(Math.ceil(id / 2));
    const length = one ? records : Math.min(records - written, 1 + Math.floor(rnd() * (2 * mean - 1)));
    const fault = one ? null : id % 500 === 0 ? "forbidden" : id % 700 === 0 ? "differs" : null;
    const pool = outside > 0 && rnd() * 100 < share ? Array.from(new Set(Array.from({ length: 4 }, () => names[Math.floor(rnd() * names.length)]))) : names.slice(0, 3);
    let holder = null, waiting = [], stopped = false, planted = false, inside = true;
    const keys = new Set();
    let text = \`{"spex":"start","seq":"\${seq}","n":0,"test":"Test\${id}"}\\n\`;
    for (let n = 1; n <= length; n += 1) {
      const free = pool.filter((user) => user !== holder && !waiting.includes(user));
      const roll = rnd();
      const state = JSON.stringify([holder, [...waiting].sort()]);
      const wasPlanted = planted;
      let event, params = {}, effect, applies = false;
      if (holder !== null && (roll < 0.35 || free.length === 0 || waiting.length === 2)) {
        event = "leave"; params = { who: holder };
        waiting.sort();
        holder = waiting.shift() ?? null;
        effect = { holder, queue: waiting.length };
        if (fault === "differs" && !planted) { effect.queue = effect.queue === 0 ? 1 : 0; planted = true; }
      } else if (roll > 0.95) {
        event = "reset"; holder = null; waiting = [];
      } else {
        const who = free[Math.floor(rnd() * free.length)];
        event = "take"; params = { who };
        const granted = holder === null;
        applies = !granted;
        if (granted) holder = who; else waiting.push(who);
        effect = { granted, holder, waiting: [...waiting] };
        if (fault === "forbidden" && !planted && !granted) {
          effect.granted = true; planted = true;
          if (truth.firstForbidden === null && id % 2 === 0) truth.firstForbidden = { id, seq, n };
        }
      }
      truth.records += 1;
      if (!stopped && planted === wasPlanted) {
        if (inside && (event === "reset" || declared(params.who))) reached.add(\`\${state} \${event} \${params.who ?? ""}\`);
        else { inside = false; truth.beyond += 1; }
      }
      if (stopped) truth.notJudged += 1;
      else {
        if (applies) truth.applied += 1;
        if (planted) { truth[fault] += 1; stopped = true; } else truth.matched += 1;
      }
      keys.add(JSON.stringify([event, params, effect === undefined ? null : { ...effect, ...(effect.waiting ? { waiting: [...effect.waiting].sort() } : {}) }]));
      text += JSON.stringify({ spex: "record", seq, n, event, ...(event === "reset" ? {} : { params, effect }) }) + "\\n";
    }
    text += \`{"spex":"end","seq":"\${seq}","n":\${length + 1}}\\n\`;
    written += length;
    order[id % 2].push({ length, keys: folder ? null : [...keys] });
    if (files && !files[id % 2].write(text)) await once(files[id % 2], "drain");
  }
  if (files) for (const file of files) { file.end(); await once(file, "finish"); }
  truth.reached = reached.size;
  // Spex numbers 4711.jsonl's sequences before 4712.jsonl's, each file's in the order of its lines.
  return { truth, sequences: [...order[0], ...order[1]] };
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href && process.env.SPEX_RECORDS) {
  await synth(JSON.parse(process.argv[2]), process.env.SPEX_RECORDS);
}
`;

export type SynthOptions = { records: number; mean: number; outside?: number; share?: number; one?: boolean };
export type Truth = { sequences: number; records: number; matched: number; forbidden: number; differs: number; notJudged: number; applied: number; beyond: number; reached: number; firstForbidden: { id: number; seq: string; n: number } | null };

/** The change that makes the tests write synthetic lines by `options`. */
export function synthetic(options: SynthOptions, change: Change = {}): Change {
  return {
    "test/synth.mjs": SYNTH_MJS,
    [PDECLARATION]: swap(PBINDING_YAML, TESTS_LINE, `tests: [node, test/synth.mjs, '${JSON.stringify(options)}']`),
    ...change,
  };
}

/** What the synthetic lines of `options` hold, and the runs Spex is to
 * cut them into: a run closed before the sequence that would bring it
 * past `most` records or `different` different records. */
export async function planned(options: SynthOptions, most = 100_000, different = 20_000): Promise<{ truth: Truth; runs: number[]; different: number }> {
  const file = join(scratch, `synth-${made}-${Date.now()}.mjs`);
  write(scratch, file.slice(scratch.length + 1), SYNTH_MJS);
  const module = (await import(pathToFileURL(file).href)) as {
    synth: (o: SynthOptions, folder: null) => Promise<{ truth: Truth; sequences: { length: number; keys: string[] }[] }>;
  };
  const { truth, sequences } = await module.synth(options, null);
  const runs: number[] = [];
  const all = new Set<string>();
  let records = 0;
  let keys = new Set<string>();
  let count = 0;
  for (const one of sequences) {
    const fresh = one.keys.filter((key) => !keys.has(key)).length;
    if (count > 0 && (records + one.length > most || keys.size + fresh > different)) {
      runs.push(count);
      records = 0;
      keys = new Set();
      count = 0;
    }
    for (const key of one.keys) {
      keys.add(key);
      all.add(key);
    }
    records += one.length;
    count += 1;
  }
  if (count > 0) runs.push(count);
  return { truth, runs, different: all.size };
}

// ---------------------------------------------------------------
// Reading a block
// ---------------------------------------------------------------

/** The line `On the code:` and the lines under it, each process's file
 * named `<pid>.jsonl`. */
export function onCode(lines: string[]): string[] {
  return nopid([lineOf(lines, "  On the code:"), ...under(lines, "  On the code:")]);
}

/** The causes under `Result:`: the lines above what it assumes. */
export function causes(lines: string[]): string[] {
  const below = under(lines, "  Result:");
  const at = below.findIndex((line) => line.startsWith("    assumes:"));
  return nopid(at < 0 ? below : below.slice(0, at));
}

/** The kept fault's line and the lines under it. */
export function keptFault(lines: string[]): string[] {
  return nopid([lineOf(lines, "  Kept fault"), ...under(lines, "  Kept fault")]);
}

/** The last line where the result is `result`, the kept fault's words
 * after it where there are some; a result that would pass is
 * Inconclusive where the run has no proof system. */
export function verdict(result: string, also: string[] = []): string {
  const shown = result === "Rule proved, code validated" && !PROVED ? "Inconclusive" : result;
  const why = [...(shown === "Rule proved, code validated" ? [] : [`the result is ${shown}`]), ...also];
  return why.length === 0 ? "  Passes" : `  Does not pass — ${why.join("; ")}`;
}

/** The result line for `result`, as `verdict` reads it. */
export function resultLine(result: string): string {
  return `  Result: ${result === "Rule proved, code validated" && !PROVED ? "Inconclusive" : result}`;
}

/** The forbidden case's line and the lines under it, each process's
 * file named `<pid>.jsonl`. */
export function forbiddenCase(lines: string[]): string[] {
  return nopid([lineOf(lines, "  Forbidden case"), ...under(lines, "  Forbidden case")]);
}

/** The forbidden case reproduced by the kept fault grants-twice on the
 * sequence `name`. */
export function reproducedBy(name: string): string[] {
  return [`  Forbidden case "${GETS}": reproduced by kept fault grants-twice`, `    grants-twice: ${name}`];
}

/** The kept fault grants-twice, caught at record 2 of the sequence
 * `name`. */
export function caughtAt(name: string): string[] {
  return [
    `  Kept fault grants-twice: caught at record 2 of the sequence ${name}`,
    "    1. take who=ann -> granted=true holder=ann waiting={}",
    "    2. take who=bob",
    "       the model gives granted=false holder=ann waiting={bob}",
    "       the code gave   granted=true holder=ann waiting={bob}",
    "       forbidden by the rule",
  ];
}

// ---------------------------------------------------------------
// Lines that are no lines of the binding
// ---------------------------------------------------------------

/** A line a probe writes at place 2 of a third sequence, after the
 * two permitted cases: what it is, its text or object, the cause it is
 * told by, whether it has a place, and why its sequence is not whole
 * where it is not one that cannot be read there. */
export type RefusedRow = { line: string; bad: string | Record<string, unknown>; cause: string; placed: boolean; why?: string };

/** A scenario for each row: the third sequence's first record is ann's
 * take, its bad line at the file's line 13. */
export function refusedRows(rows: readonly RefusedRow[]): void {
  for (const row of rows) {
    it(`${row.line}: a failing binding with the file, the line and the cause, the other sequences judged`, async () => {
      const text = typeof row.bad === "string" ? row.bad : `${JSON.stringify(row.bad)}\n`;
      const cut = typeof row.bad === "string" && !row.bad.endsWith("\n");
      // A line with no place stands in no sequence: the third is whole, with bob's take.
      const third =
        start("3", "TestBad") +
        recordLine("3", 1, take("ann", true, "ann", [])) +
        text +
        (row.placed || cut ? "" : recordLine("3", 2, take("bob", false, "ann", ["bob"]))) +
        (cut ? "" : endLine("3", 3));
      const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + third }));
      // The two cases' 6 records, each matched; the third sequence's first record matched
      // and, where the bad line has a place, the record there not judged.
      const records = 6 + (row.placed ? 2 : cut ? 1 : 2);
      const matched = row.placed ? 7 : records;
      const whole = row.placed || cut ? "2 whole" : "each whole";
      assert.deepEqual(
        onCode(ran.lines),
        [
          `  On the code: the project's tests ran with the probes on: 3 sequences of records, ${whole}`,
          PROBES_CASES,
          `    ${records} records in 3 sequences: ${matched} matched, ${records - matched} not judged; the rule applied at ${matched === 8 ? 4 : 3}; they reached 5 of the model's 52 steps`,
        ],
        ran.stdout,
      );
      assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
      const failing = `a probe wrote what is no line of the binding: 4711.jsonl:13: ${row.cause}`;
      const why = row.why ?? (row.placed ? "place 2 cannot be read" : null);
      assert.deepEqual(causes(ran.lines), [
        `    a failing binding: ${failing}`,
        ...(why === null ? [] : [`    a sequence of records is not whole: "TestBad" (4711.jsonl, seq "3"): ${why}`]),
        ...PROOFS_CAUSE,
      ]);
      assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — the binding failed: ${failing}`], "a refused line never catches a kept fault");
      assert.equal(ran.code, 1);
    });
  }
}

/** The line of counts for what the lines hold. */
export function countsLine(truth: Truth, sequences: string): string {
  const other = truth.forbidden + truth.differs > 0 ? `${truth.forbidden} gave an effect the rule forbids, ${truth.differs} not the model's, ` : "";
  const beyond = truth.beyond > 0 ? `; ${truth.beyond} matched beyond the declared values` : "";
  return `    ${truth.records} records in ${sequences}: ${truth.matched} matched, ${other}${truth.notJudged} not judged; the rule applied at ${truth.applied}; they reached ${truth.reached} of the model's 52 steps${beyond}`;
}

/** The runs a `--output` folder holds for `name`, each with the count of
 * its sequences in `sequences.txt`. */
export function keptRuns(kept: string, name: string): [string, number][] {
  const list = readFileSync(join(kept, name === "records" ? "sequences.txt" : `sequences${name.slice("records".length)}.txt`), "utf8").split("\n");
  const runs = readdirSync(kept).filter((entry) => entry === name || entry.startsWith(`${name}~`)).sort((a, b) => Number(a.split("~")[1] ?? 1) - Number(b.split("~")[1] ?? 1));
  return runs.map((run) => [run, list.filter((line) => line.startsWith(`${run} `)).length]);
}

/** The records a kept run was handed, by `sequences.txt`. */
export function handedIn(kept: string, run: string): number {
  const list = readFileSync(join(kept, "sequences.txt"), "utf8").split("\n");
  return list.filter((line) => line.startsWith(`${run} `)).reduce((sum, line) => sum + Number(/, (\d+) handed to TLC$/.exec(line)?.[1] ?? 0), 0);
}
