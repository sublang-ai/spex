// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-98), DR-268: the report file `report.json`
 * that `spex verify --output <folder>` leaves for each guard, from runs
 * of the built CLI on the fixture projects. Every file is also held to
 * the block the same run printed: each `text` and each reason stands
 * there, and `passes` says what its last line says. Each kind of cause
 * and reason, from reports made up, is in `report-json.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { KEPT_FILE } from "./checks.js";
import { OTHER, OTHER_GUARD_FILE, SECOND, changedSinceRecord, standIn, withAgent } from "./guards-agent-fixture.test.js";
import {
  A,
  B,
  BINDING_MJS,
  BINDING_YAML,
  CODE,
  DECLARATION,
  GETS,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  MODULE,
  NO_PROOF_SYSTEM,
  OTHER_FAULT,
  PROOFS,
  PROOF_B_FILE,
  PROVED,
  SHORT_LIMITS,
  SPEX_VERSION,
  SRC,
  STEPS,
  TRANSLATIONS,
  WAITS,
  block,
  project,
  scratch,
  spex,
  swap,
  tools,
  useFixture,
  write,
  type Change,
  type Ran,
} from "./guards-fixture.test.js";
import {
  PBINDING_YAML,
  PDECLARATION,
  PGUARD,
  PGUARD_FILE,
  TESTS,
  TESTS_LINE,
  TESTS_MJS,
  TEST_ENV,
  pblock,
  probesProject,
} from "./guards-probes-fixture.test.js";
import { recorded } from "./guards-record-fixture.test.js";

useFixture();

const REPORT = "report.json";

/** The parts of a report file the scenarios look at one by one. */
type Fault = { name: string; outcome: string; caught?: unknown; reason?: Record<string, unknown>; judged: unknown };
type Report = {
  passes: boolean;
  result: string | null;
  cannot?: unknown;
  reasons?: string[];
  causes?: Record<string, unknown>[];
  faults?: Fault[] | null;
  [key: string]: unknown;
};

let made = 0;

/** A folder of its own for `--output`, not made yet. */
function fresh(): string {
  made += 1;
  return join(scratch, `report-${made}`);
}

function textOf(keep: string, guard = GUARD): string {
  return readFileSync(join(keep, guard, REPORT), "utf8");
}

/** Every `text` a value holds, at any depth. */
function textsIn(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, held]) => (key === "text" ? [String(held)] : textsIn(held)));
}

/** The report file of `guard`, held to `lines`, the guard's block of
 * the whole report. */
function reported(keep: string, lines: string[], guard = GUARD): Report {
  const report = JSON.parse(textOf(keep, guard)) as Report;
  const printed = lines.join("\n");
  for (const text of textsIn(report)) assert.ok(printed.includes(text), `the block holds ${JSON.stringify(text)}:\n${printed}`);
  for (const reason of report.reasons ?? []) assert.ok(lines.at(-1)?.includes(reason), `the last line holds ${JSON.stringify(reason)}:\n${printed}`);
  assert.equal(report.passes, lines.at(-1) === "  Passes", printed);
  return report;
}

/** Check lock-9 of `dir` with `--output keep` and read its report file. */
async function checked(dir: string, keep: string, args: string[] = [], env?: Record<string, string | null>): Promise<{ ran: Ran; report: Report }> {
  const ran = await spex(dir, ["verify", ...args, "--output", keep], { env });
  assert.equal(ran.stderr, "", ran.stdout);
  return { ran, report: reported(keep, block(ran.stdout)) };
}

/** The same for lock-10, whose binding has probes alone. */
async function probed(change: Change, env: Record<string, string | null> = {}): Promise<{ report: Report; keep: string; printed: string }> {
  const keep = fresh();
  const ran = await spex(await probesProject(change), ["verify", "--output", keep, PGUARD], { env: { ...TEST_ENV, ...env } });
  assert.equal(ran.stderr, "", ran.stdout);
  return { report: reported(keep, pblock(ran.stdout), PGUARD), keep, printed: ran.stdout };
}

/** Try a scenario that waits for a time limit with the short limit,
 * and with the longer one where a run of TLC that was not to reach the
 * limit was stopped at the first. */
async function withLimit<T extends { printed: string }>(scenario: (seconds: number) => Promise<T>, other = /TLC was stopped after/): Promise<T> {
  const [first, second] = SHORT_LIMITS;
  const tried = await scenario(first);
  return other.test(tried.printed) ? scenario(second) : tried;
}

const ANN_TAKES = { event: "take", params: { who: "ann" }, effect: "granted=true holder=ann waiting={}" };
const BOB = { event: "take", params: { who: "bob" } };
const WAITS_NAME = `the module, the permitted case "${WAITS}"`;
const GETS_NAME = `the module, the forbidden case "${GETS}"`;

/** The take of a held lock, granted, as the rule forbids. */
const GRANTED = {
  sequence: WAITS_NAME,
  case: { kind: "permitted", label: WAITS },
  at: 2,
  earlier: 0,
  steps: [ANN_TAKES],
  last: BOB,
  model: "granted=false holder=ann waiting={bob}",
  gave: "granted=true holder=ann waiting={bob}",
  disputed: false,
};

/** The report file of the fixture's guard, approved, on its first run. */
const FIRST = {
  format: 1,
  spex: SPEX_VERSION,
  guard: GUARD,
  passes: PROVED,
  result: PROVED ? "Rule proved, code validated" : "Inconclusive",
  reasons: PROVED ? [] : ["the result is Inconclusive"],
  causes: PROVED ? [] : [{ kind: "proofs-not-accepted", text: `the proofs were not accepted: ${NO_PROOF_SYSTEM}` }],
  judging: "a",
  cases: { kind: "checked", failures: [] },
  comparison: { kind: "agreement" },
  model: { kind: "checked" },
  proofs: PROVED ? { kind: "accepted" } : { kind: "not-accepted", text: NO_PROOF_SYSTEM },
  code: {
    module: { steps: STEPS, tested: STEPS, same: STEPS, forbidden: 0, differs: 0, notReached: 0, notJudged: 0 },
    cases: { permitted: 2, caused: 2, asStated: 2 },
    tests: null,
    records: {
      count: 156, sequences: 55, matched: 156, forbidden: 0, differs: 0, notJudged: 0,
      applied: 76, reached: STEPS, steps: STEPS, beyond: 0, disputed: false,
    },
    judged: { runs: 1, halted: null },
    violation: null,
    difference: null,
    failed: [],
  },
  faults: [{ name: "grants-twice", outcome: "caught", caught: GRANTED, judged: { runs: 1, halted: null } }],
  forbidden: [{ case: GETS, onCode: null, by: [{ fault: "grants-twice", sequence: GETS_NAME }] }],
};

describe("spex verify --output: a guard's report file", { concurrency: 2 }, () => {
  it("is what the block says, the same bytes for the same inputs and whichever report is printed, and is replaced with its folder", async () => {
    const dir = await project();
    const keep = fresh();
    await checked(dir, keep);
    const first = textOf(keep);
    assert.equal(first, `${JSON.stringify(FIRST, null, 2)}\n`);
    await checked(dir, keep, ["--full"]);
    assert.equal(textOf(keep), first, "[guards-17]");
    // Under `SPEX_REPORT=short` the block printed is not the whole one.
    const short = await spex(dir, ["verify", "--full", "--output", keep], { env: { SPEX_REPORT: "short" } });
    assert.ok(short.stdout.includes("Short report:"), short.stdout);
    assert.equal(textOf(keep), first, "[guards-95]");

    // The guard no longer loads: nothing an earlier run left stands.
    write(dir, GUARD_FILE, "format: 1\n");
    const { report } = await checked(dir, keep);
    assert.equal(report.result, null);
    assert.deepEqual(readdirSync(join(keep, GUARD)).sort(), [REPORT, KEPT_FILE].sort(), "[guards-41]");
  });

  it("has null for what the check record holds", async () => {
    const { ran, report } = await checked(await recorded(), fresh());
    assert.equal(ran.code, 0, ran.stdout);
    assert.deepEqual(report, {
      ...FIRST,
      passes: true, result: "Rule proved, code validated", reasons: [], causes: [],
      cases: null, comparison: null, model: null, proofs: null, faults: null,
      forbidden: [{ case: GETS, onCode: null, by: null }],
    });
  });

  it("has a violation with its sequence, the case that failed, the forbidden case the code does and the fault that shows nothing more", async () => {
    // A second take is granted before the lines the kept fault's patch names.
    const grants = swap(
      CODE,
      "  if (lock.holder === null) {",
      "  if (lock.holder !== null && !lock.waiting.includes(who)) {\n    lock.waiting.push(who);\n    return true;\n  }\n  if (lock.holder === null) {",
    );
    const keep = fresh();
    const { ran, report } = await checked(await project({ [SRC]: grants }), keep);
    assert.equal(ran.code, 1);
    assert.deepEqual(report, {
      ...FIRST,
      passes: false,
      result: "Violated on the code",
      reasons: ["the result is Violated on the code", "kept fault grants-twice not caught"],
      causes: [],
      proofs: { kind: "not-checked", text: "the rule is violated on the code" },
      code: {
        module: { steps: STEPS, tested: STEPS, same: 10, forbidden: 6, differs: 0, notReached: 36, notJudged: 0 },
        cases: { permitted: 2, caused: 2, asStated: 1 },
        tests: null,
        records: {
          count: 156, sequences: 55, matched: 61, forbidden: 45, differs: 0, notJudged: 50,
          applied: 45, reached: 10, steps: STEPS, beyond: 0, disputed: false,
        },
        judged: { runs: 1, halted: null },
        violation: GRANTED,
        difference: null,
        failed: [{ case: WAITS, step: 2, field: "granted", stated: false, observed: true, sequence: WAITS_NAME }],
      },
      faults: [
        {
          name: "grants-twice",
          outcome: "not-caught",
          reason: { kind: "also-on-the-code", text: "every violation on this copy was also found on the code as it stands" },
          judged: { runs: 1, halted: null },
        },
      ],
      forbidden: [{ case: GETS, onCode: GETS_NAME, by: [] }],
    });
    const listed = readFileSync(join(keep, GUARD, "sequences.txt"), "utf8");
    for (const name of [WAITS_NAME, GETS_NAME]) assert.ok(listed.includes(`: ${name}: whole;`), `${name} is listed:\n${listed}`);
  });

  it("has a command of the binding that failed, by its number and how it ended", async () => {
    const withCommand = (command: string, limits = "60"): Promise<string> =>
      project({
        [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, --version]\n  - ${command}\n`,
        [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limits}`),
      });
    const failed = (report: Report, ended: object): void => {
      const { text, ...cause } = report.causes?.[0] ?? {};
      assert.equal(typeof text, "string");
      assert.deepEqual(cause, { kind: "command-failed", command: 2, ...ended });
      assert.equal(report.result, "Inconclusive");
      assert.equal(report.code, null);
      // The kept fault's copy runs the same commands.
      const { text: said, ...reason } = report.faults?.[0].reason ?? {};
      assert.equal(typeof said, "string");
      assert.deepEqual(reason, cause);
      assert.equal(report.faults?.[0].outcome, "not-caught");
      assert.equal(report.faults?.[0].judged, null);
    };
    failed((await checked(await withCommand('[node, -e, "process.exit(3)"]'), fresh())).report, { ended: "status", status: 3 });
    failed((await checked(await withCommand("[spex-no-such-program]"), fresh())).report, { ended: "not-started" });
    const slow = await withLimit(async (seconds) => {
      const dir = await withCommand('[node, -e, "setTimeout(() => {}, 600000)"]', String(seconds));
      const { ran, report } = await checked(dir, fresh());
      return { printed: ran.stdout, report };
    });
    failed(slow.report, { ended: "timeout" });
  });

  it("has the project's tests that failed, by how they ended", async () => {
    const withTests = (command: string, limits = "60"): Change => ({
      [PDECLARATION]: swap(PBINDING_YAML, TESTS_LINE, `tests: ${command}`),
      [PGUARD_FILE]: swap(swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"), "seconds: 60", `seconds: ${limits}`),
    });
    const failed = (report: Report, ended: object): void => {
      const { text, ...cause } = report.causes?.[0] ?? {};
      assert.equal(typeof text, "string");
      assert.deepEqual(cause, { kind: "tests-failed", ...ended });
      assert.equal(report.result, "Inconclusive");
    };
    failed((await probed(withTests('[node, -e, "process.exit(3)"]'))).report, { ended: "status", status: 3 });
    const none = (await probed(withTests("[spex-no-such-program]"))).report;
    failed(none, { ended: "not-started" });
    assert.equal(none.faults?.[0].reason?.kind, "tests-failed");
    const slow = await withLimit((seconds) => probed(withTests('[node, -e, "setTimeout(() => {}, 600000)"]', String(seconds))));
    failed(slow.report, { ended: "timeout" });
    assert.equal(slow.report.faults?.[0].reason?.kind, "tests-failed");
  });

  it("has the module's process that ended before every sequence was caused, by how it ended", async () => {
    const taking = (does: string): Change => ({
      [MODULE]: swap(BINDING_MJS, "    const granted = take(state.lock, who);", `    ${does}\n    const granted = take(state.lock, who);`),
    });
    const ends: [string, object][] = [
      ["process.exit(7);", { ended: "status", status: 7 }],
      ['throw new Error("no take");', { ended: "error" }],
      ...(process.platform === "win32" ? [] : [['process.kill(process.pid, "SIGKILL");', { ended: "signal" }] as [string, object]]),
    ];
    for (const [does, ended] of ends) {
      const { report } = await checked(await project(taking(does)), fresh());
      const { text, ...cause } = report.causes?.[0] ?? {};
      assert.equal(typeof text, "string");
      assert.deepEqual(cause, { kind: "module-failed", ...ended }, does);
    }
  });

  it("has a kept fault caught by an earlier run of its records than the one stopped", { skip: process.platform === "win32" && "a stand-in Java is a shell script" }, async () => {
    // A test that, once a held lock is granted, writes one more sequence:
    // with it the copy has more records than one run of TLC is given
    // (guards-54), so a second run judges it alone. The suite's Java
    // stands for that second run and never ends.
    const many = `
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { create, take } from "../src/lock.mjs";
test("many takes and leaves", () => {
  const lock = create();
  take(lock, "ann");
  if (!process.env.SPEX_RECORDS || !take(lock, "bob")) return;
  const lines = [{ spex: "start", seq: "1", n: 0, test: "many" }];
  for (let n = 1; n <= 100000; n += 2) {
    lines.push({ spex: "record", seq: "1", n, event: "take", params: { who: "ann" }, effect: { granted: true, holder: "ann", waiting: [] } });
    lines.push({ spex: "record", seq: "1", n: n + 1, event: "leave", params: { who: "ann" }, effect: { holder: null, queue: 0 } });
  }
  lines.push({ spex: "end", seq: "1", n: 100001 });
  writeFileSync(join(process.env.SPEX_RECORDS, "many.jsonl"), lines.map((line) => JSON.stringify(line) + "\\n").join(""));
});
`;
    const home = join(scratch, "java-held");
    const java = join(home, "bin", "java");
    mkdirSync(dirname(java), { recursive: true });
    const real = `'${tools.java.replace(/'/g, `'\\''`)}'`;
    writeFileSync(java, `#!/bin/sh\ncase "$(pwd -P)" in\n  */records-grants-twice~2) exec sleep 600;;\n  *) exec ${real} "$@";;\nesac\n`);
    chmodSync(java, 0o755);
    const { report, keep } = await withLimit(
      (seconds) =>
        probed(
          {
            [TESTS]: `${TESTS_MJS}${many}`,
            [PGUARD_FILE]: swap(swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"), "seconds: 60", `seconds: ${seconds}`),
          },
          { JAVA_HOME: home },
        ),
      // The held run is stopped and says so nowhere: the fault is caught.
      /TLC was stopped after|a timeout:/,
    );
    const [fault] = report.faults ?? [];
    assert.equal(fault.outcome, "caught", JSON.stringify(report.faults));
    assert.deepEqual(fault.judged, { runs: 2, halted: "timeout" });
    const listed = readFileSync(join(keep, PGUARD, "sequences-grants-twice.txt"), "utf8").split("\n");
    const runs = new Set(listed.flatMap((line) => /^(records\S*) \d+: /.exec(line)?.[1] ?? []));
    assert.deepEqual([...runs], ["records-grants-twice", "records-grants-twice~2"]);
  });

  it("has the causes alone of a guard that cannot be checked, and stays where a run does not name the guard", async () => {
    const dir = await project({ ...SECOND, [A]: null, [B]: null, [PROOFS]: null, [OTHER_GUARD_FILE]: "format: 1\n" }, { approve: false });
    const keep = fresh();
    const ran = await spex(dir, ["verify", "--output", keep]);
    assert.equal(ran.code, 1);
    const cause = (text: string): object => ({ cannot: [{ text, note: null, steps: [] }] });
    const head = (guard: string): object => ({ format: 1, spex: SPEX_VERSION, guard, passes: false, result: null });
    assert.deepEqual(reported(keep, block(ran.stdout)), { ...head(GUARD), ...cause(`${TRANSLATIONS}: no translation; a guard needs two or more`) });
    const lines = ran.stdout.split("\n");
    const other = reported(keep, lines.slice(lines.indexOf(OTHER), lines.indexOf("", lines.indexOf(OTHER))), OTHER);
    const [{ text }] = other.cannot as { text: string }[];
    assert.ok(text.startsWith(`${OTHER_GUARD_FILE}: `), text);
    assert.deepEqual(other, { ...head(OTHER), ...cause(text) });

    const before = textOf(keep, OTHER);
    write(keep, `${OTHER}/notes.txt`, "x");
    await checked(dir, keep, [GUARD]);
    assert.equal(textOf(keep, OTHER), before, "[guards-41]");
    assert.deepEqual(readdirSync(join(keep, OTHER)).sort(), ["notes.txt", REPORT, KEPT_FILE].sort());
  });

  it("with --revise, has the reasons the end of the run gives, and the cause of a guard the agent left not checked further", async () => {
    const fault = `guards/${GUARD}/faults/last-waiting.patch`;
    const adds = standIn(`write(${JSON.stringify(fault)}, ${JSON.stringify(OTHER_FAULT)});`);
    const keep = fresh();
    const revised = await withAgent(await changedSinceRecord(), ["--output", keep], adds);
    const report = reported(keep, revised.lines);
    const reasons = ["kept fault last-waiting not caught", `brought in step, not committed: ${fault}`];
    assert.deepEqual(report.reasons, [...(PROVED ? [] : ["the result is Inconclusive"]), ...reasons]);
    assert.equal(revised.lines.at(-1), `  Does not pass — ${report.reasons?.join("; ")}`);

    const changes = standIn(`write(${JSON.stringify(SRC)}, read(${JSON.stringify(SRC)}) + "// Another.\\n");`);
    const further = await withAgent(await changedSinceRecord(), ["--output", keep], changes);
    assert.deepEqual(reported(keep, further.lines), {
      format: 1,
      spex: SPEX_VERSION,
      guard: GUARD,
      passes: false,
      result: "Inconclusive",
      reasons: ["the result is Inconclusive"],
      causes: [{ kind: "agent", text: `the agent changed code the rule depends on: ${SRC}` }],
    });
    assert.deepEqual(readdirSync(join(keep, GUARD)).sort(), [REPORT, KEPT_FILE].sort());
  });

  it("is not left by a run that is interrupted, nor any part of it", { skip: process.platform === "win32" }, async () => {
    // The signal comes from inside the run, from an event that never
    // returns.
    const hanging = swap(
      BINDING_MJS,
      "    const granted = take(state.lock, who);",
      '    process.kill(process.ppid, "SIGINT");\n    await new Promise(() => {});\n    const granted = take(state.lock, who);',
    ).replace("  take(state, { who }) {", "  async take(state, { who }) {");
    const dir = await project({ [MODULE]: hanging, [B]: null, [PROOF_B_FILE]: null });
    const keep = fresh();
    // What an earlier run left goes too.
    write(keep, `${GUARD}/${KEPT_FILE}`, "Kept by spex verify.\n");
    write(keep, `${GUARD}/${REPORT}`, "{}\n");
    const ran = await spex(dir, ["verify", "--output", keep]);
    assert.equal(ran.code, 130, `${ran.stdout}${ran.stderr}`);
    const left = readdirSync(join(keep, GUARD));
    assert.ok(left.includes("model"), left.join(" "));
    assert.deepEqual(left.filter((name) => name.startsWith("report")), []);
  });

  it("is not written into a folder that no longer bears the mark, and the run says so after its report and fails", async () => {
    const keep = fresh();
    const folder = join(keep, GUARD);
    const mine = standIn(`remove(${JSON.stringify(folder)}); write(${JSON.stringify(join(folder, "notes.txt"))}, "mine");`);
    const ran = await withAgent(await changedSinceRecord(), ["--output", keep], mine);
    assert.equal(ran.code, 1);
    assert.equal(ran.stderr, `spex verify: --output ${keep}: ${GUARD}/${REPORT}: ${realpathSync.native(folder)} was not kept by spex verify\n`);
    assert.ok(ran.stdout.endsWith("0 of 1 guards pass.\n"), ran.stdout);
    assert.deepEqual(readdirSync(folder), ["notes.txt"]);
    assert.equal(readFileSync(join(folder, "notes.txt"), "utf8"), "mine");
  });

  it("that cannot be written fails a run in which every guard passes", async () => {
    // The module puts a folder where the file is to stand, once Spex has
    // made the guard's folder: the run before this one asks for none.
    const keep = fresh();
    const folder = join(keep, GUARD);
    const taken = `import { existsSync, mkdirSync } from "node:fs";
if (existsSync(${JSON.stringify(join(folder, KEPT_FILE))})) mkdirSync(${JSON.stringify(join(folder, REPORT))}, { recursive: true });
`;
    const ran = await spex(await recorded({ [MODULE]: taken + BINDING_MJS }), ["verify", "--output", keep]);
    assert.ok(ran.stdout.endsWith("1 of 1 guards pass.\n"), ran.stdout);
    assert.ok(ran.stderr.startsWith(`spex verify: --output ${keep}: ${GUARD}/${REPORT}: `), ran.stderr);
    assert.equal(ran.stderr.trimEnd().split("\n").length, 1, ran.stderr);
    assert.equal(ran.code, 1, "[guards-27]");
    assert.deepEqual(readdirSync(folder).filter((name) => name.startsWith(`${REPORT}.`)), [], "nothing of it is left");
  });

  it("whose folder cannot be made is refused before any guard is checked", { skip: process.platform !== "linux" && "needs a folder in which nobody makes another" }, async () => {
    const keep = "/sys/spex-no-such-folder";
    const ran = await spex(await project({}, { approve: false }), ["verify", "--output", keep]);
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.match(ran.stderr, /^spex verify: --output \/sys\/spex-no-such-folder: E[A-Z]+: .*\n$/, "[guards-27]");
    assert.equal(existsSync(keep), false);
  });
});
