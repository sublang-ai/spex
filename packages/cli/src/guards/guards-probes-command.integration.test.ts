// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-252: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts` with a test command that
 * cannot start, one that never ends, and one that writes no line; and
 * declarations of probes and a test command that a guard refuses.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BINDING_MJS, GUARD, MODULE, PROOFS_CAUSE, block, gone, scratch, spex, swap, useFixture } from "./guards-fixture.test.js";
import {
  CASES_LINES,
  PBINDING_YAML,
  PDECLARATION,
  PFAULT_FILE,
  PGUARD,
  PMODULE,
  PROBE,
  PROBES_CASES,
  PROBE_MJS,
  PROBES_LINE,
  TESTS_LINE,
  TEST_ENV,
  causes,
  keptFault,
  onCode,
  pblock,
  plimit,
  probesCannot,
  probesProject,
  probesVerified,
  probesWithinLimit,
  resultLine,
} from "./guards-probes-fixture.test.js";

useFixture();

const declared = (from: string, to: string): Record<string, string> => ({ [PDECLARATION]: swap(PBINDING_YAML, from, to) });

/** What a run whose tests wrote no sequence shows on the code. */
const NOTHING = [
  "  On the code: the project's tests ran with the probes on: no sequence of records",
  "    0 of 2 permitted cases opened a sequence and went as their steps state",
  "    0 records in 0 sequences: 0 matched, 0 not judged; the rule applied at 0; they reached 0 of the model's 40 steps",
];
const UNSEEN = [
  '    a permitted case was not seen on the code: "a second taker waits"',
  '    a permitted case was not seen on the code: "the first waiting user is next"',
];

describe("spex verify: a test command that does not run the tests", { concurrency: 3 }, () => {
  it("a test command that names a program that is not there: a failing binding, Inconclusive", async () => {
    const ran = await probesVerified(declared(TESTS_LINE, "tests: [no-such-program-of-spex]"));
    const cause = "the test command (no-such-program-of-spex) could not start: spawn no-such-program-of-spex ENOENT";
    assert.deepEqual(onCode(ran.lines), NOTHING, ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
    assert.deepEqual(causes(ran.lines), [`    a failing binding: ${cause}`, ...UNSEEN, ...PROOFS_CAUSE]);
    assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — the binding failed: ${cause}`]);
    assert.equal(ran.code, 1);
  });

  it("a test command that never ends: stopped at the limit, what it wrote before judged, nothing left running", async () => {
    // A stand-in for tests that never end: it writes the two cases, then waits.
    const pids = join(scratch, "hang-pids.txt");
    const hang = `import { appendFileSync } from "node:fs";
import { join } from "node:path";
appendFileSync(process.env.HANG_PIDS, \`\${process.pid}\\n\`);
appendFileSync(join(process.env.SPEX_RECORDS, "4711.jsonl"), ${JSON.stringify(CASES_LINES)});
setInterval(() => {}, 1000);
`;
    const { ran, seconds } = await probesWithinLimit(
      (limit) => ({ ...declared(TESTS_LINE, "tests: [node, test/hang.mjs]"), ...plimit(limit), "test/hang.mjs": hang }),
      // Any run of a tool that reaches the limit, those on the proofs where there is a proof system.
      /TLC was stopped|TLC's parser was stopped|the proof system was stopped|while it judged/,
      { env: { HANG_PIDS: pids } },
    );
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 2 sequences of records, each whole",
        PROBES_CASES,
        "    6 records in 2 sequences: 6 matched, 0 not judged; the rule applied at 3; they reached 5 of the model's 40 steps",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
    assert.deepEqual(causes(ran.lines), [`    a timeout: the tests were not done after ${seconds} seconds`, ...PROOFS_CAUSE]);
    assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — a timeout: the tests were not done after ${seconds} seconds`]);
    const started = readFileSync(pids, "utf8").trim().split("\n").map(Number);
    assert.ok(started.length >= 2, "the test command ran on the code and on the kept fault's copy");
    for (const pid of started) assert.ok(gone(pid), `the test command's process ${pid} was stopped`);
  });

  it("a test command that writes no line: a failing binding, Inconclusive", async () => {
    const ran = await probesVerified(declared(TESTS_LINE, "tests: [node, -e, 'process.exit(0)']"));
    const cause = "the tests wrote no sequence of records: a probe appends its lines to a file <name>.jsonl in the folder SPEX_RECORDS names";
    assert.deepEqual(onCode(ran.lines), NOTHING, ran.stdout);
    assert.deepEqual(causes(ran.lines), [`    a failing binding: ${cause}`, ...UNSEEN, ...PROOFS_CAUSE]);
    assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — the binding failed: ${cause}`]);
  });

  it("a test command that removes the folder of records: a failing binding, and no word that the tests wrote nothing", async () => {
    const remove = "require('node:fs').rmSync(process.env.SPEX_RECORDS, { recursive: true })";
    const ran = await probesVerified(declared(TESTS_LINE, `tests: ["node", "-e", ${JSON.stringify(remove)}]`));
    assert.deepEqual(onCode(ran.lines), NOTHING, ran.stdout);
    const found = causes(ran.lines);
    assert.ok(found[0].startsWith("    a failing binding: the folder of records could not be read: ENOENT"), ran.stdout);
    assert.ok(!ran.stdout.includes("wrote no sequence of records"), "what the tests wrote is not known");
    assert.ok(!/spex-guard-/.test(ran.stdout), "the cause names no folder of the run");
    assert.deepEqual(found.slice(1), [...UNSEEN, ...PROOFS_CAUSE]);
    assert.ok(keptFault(ran.lines)[0].startsWith("  Kept fault grants-twice: not caught — the binding failed: the folder of records could not be read: ENOENT"));
    assert.equal(ran.code, 1);
  });

  it("an error Spex did not expect in one guard leaves that guard not checked, and the next is checked all the same", async () => {
    // The first guard's module makes a folder where its process writes what it observed, which
    // no cause of this package covers.
    const broken = `import { mkdirSync, rmSync } from "node:fs";\nrmSync("../result.jsonl", { force: true });\nmkdirSync("../result.jsonl");\n${BINDING_MJS}`;
    const dir = await probesProject({ [MODULE]: broken });
    const ran = await spex(dir, ["verify", GUARD, PGUARD], { env: TEST_ENV });
    const first = block(ran.stdout);
    assert.equal(first.length, 2, ran.stdout);
    assert.ok(first[1].startsWith("  Cannot be checked — an error Spex did not expect: "), ran.stdout);
    const second = pblock(ran.stdout);
    assert.ok(second.some((line) => line.startsWith("  Result:")), "the guard after it is checked and printed");
    assert.equal(ran.stdout.trimEnd().split("\n").at(-1), `${second.at(-1) === "  Passes" ? 1 : 0} of 2 guards pass.`);
    assert.equal(ran.code, 1);
  });

  it("probes and a test command a declaration or a patch may not hold: each refused by its words, the guard cannot be checked", async () => {
    const file = `${PDECLARATION}: `;
    const rows: [Record<string, string | null>, string][] = [
      [declared(`${TESTS_LINE}\n`, ""), `${file}probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, …]`],
      [declared(`${PROBES_LINE}\n`, ""), `${file}tests: a binding with a test command names each probe, as probes: [<path>, …]`],
      [{ ...declared(PROBES_LINE, "probes: [extra/probe.mjs]"), "extra/probe.mjs": PROBE_MJS }, `${file}probes: 'extra/probe.mjs' is not copied: list it under files, or keep it in the binding's folder`],
      [{ ...declared(PROBES_LINE, `probes: [${PMODULE}]`), [PMODULE]: BINDING_MJS }, `${file}probes: '${PMODULE}' is the binding's declaration or its module`],
      [
        {
          [PFAULT_FILE]: `The probe writes nothing.

diff --git a/${PROBE} b/${PROBE}
--- a/${PROBE}
+++ b/${PROBE}
@@ -7,3 +7,3 @@
 function line(sequence, spex, rest) {
-  if (!folder) return;
+  return;
   const n = sequence.n;
`,
        },
        `${PFAULT_FILE}: ${PROBE} is a probe of the binding; a kept fault changes the code, never the binding`,
      ],
    ];
    for (const [change, said] of rows) assert.deepEqual(await probesCannot(change), [`  Cannot be checked — ${said}`]);
  });
});
