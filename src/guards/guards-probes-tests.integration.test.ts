// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244 and DR-252: `spex verify` on the
 * second guard of `guards-probes-fixture.test.ts` with tests that end
 * with another status, that run in two processes and at once in one,
 * whose name holds a line end, that leave a permitted case unopened,
 * and that write one sequence of 5,000 synthetic records.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { NOT_REPRODUCED, NOT_REPRODUCED_REASON, OTHER_FAULT, PROOFS_CAUSE, PROVED, WAITING_FAULT, scratch, useFixture } from "./guards-fixture.test.js";
import {
  CASES_LINES,
  NEXT_RECORDS,
  PFAULT_FILE,
  PGUARD,
  PROBES_CASES,
  TESTS,
  TESTS_MJS,
  WAITS_RECORDS,
  caughtAt,
  causes,
  forbiddenCase,
  countsLine,
  keptFault,
  onCode,
  planned,
  probesVerified,
  replay,
  resultLine,
  sequence,
  synthetic,
  take,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

/** The fixture's tests and its counts, for a scenario that adds a test
 * that writes no record. */
const COUNTS = "    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps";

describe("spex verify: the tests the probes run in", { concurrency: 3 }, () => {
  it("tests that end with status 1, every record matched: Inconclusive; on the kept fault's copy a forbidden record catches it", async () => {
    const ran = await probesVerified({ [TESTS]: `${TESTS_MJS}\ntest("fails on purpose", () => {\n  assert.fail("on purpose");\n});\n` });
    assert.deepEqual(onCode(ran.lines), ["  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole", PROBES_CASES, COUNTS], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    assert.deepEqual(causes(ran.lines), ["    the tests ended with status 1", ...PROOFS_CAUSE]);
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), "whatever the status, a forbidden record catches the fault");
    assert.equal(ran.lines.at(-1), verdict("Inconclusive"));
    assert.equal(ran.code, 1);
  });

  it("tests that fail on the kept fault's copy by their own assertion, with no forbidden record: not caught, the count and the status named", async () => {
    // The lock passes to the last waiting user: the second test's leave gives another
    // holder, which the rule does not forbid, and its assertion fails.
    const ran = await probesVerified({ [PFAULT_FILE]: null, [`guards/${PGUARD}/faults/last-waiting.patch`]: OTHER_FAULT });
    assert.deepEqual(onCode(ran.lines), ["  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole", PROBES_CASES, COUNTS], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
    assert.deepEqual(keptFault(ran.lines), ["  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 9 records judged; 1 not matched; the tests ended with status 1"]);
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated", ["kept fault last-waiting not caught", NOT_REPRODUCED_REASON]));
  });

  it("a kept fault that grants only while another user waits, and a test that reaches it: caught at a record, and the forbidden case reproduced by no kept fault", async () => {
    // The forbidden case's two takes find no one waiting: this fault grants nothing there.
    const ran = await probesVerified({
      [PFAULT_FILE]: null,
      [`guards/${PGUARD}/faults/grants-the-waiting.patch`]: WAITING_FAULT,
      [TESTS]: `${TESTS_MJS}\ntest("a waiting user takes again", (t) => {\n  const lock = probed(t);\n  lock.take("ann");\n  lock.take("cy");\n  lock.take("bob");\n  assert.equal(lock.take("bob"), false);\n});\n`,
    });
    assert.match(keptFault(ran.lines)[0], /^ {2}Kept fault grants-the-waiting: caught at record 4 of the sequence "a waiting user takes again" \(<pid>\.jsonl, seq "4"\)$/, ran.stdout);
    assert.deepEqual(forbiddenCase(ran.lines), [NOT_REPRODUCED]);
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated", [NOT_REPRODUCED_REASON]));
    assert.equal(ran.code, 1, PROVED ? "the guard does not pass for the forbidden case alone" : "nor for the proofs");
  });

  it("two test processes that each number their sequences from 1, and tests at once in one process: every sequence whole and judged", async () => {
    const keep = join(scratch, "keep-processes");
    mkdirSync(keep);
    const ran = await probesVerified(
      {
        "test/second.test.mjs": `import { describe, it } from "node:test";
import { probed } from "./probed.mjs";

const pause = () => new Promise((done) => setTimeout(done, 20));

describe("at once", { concurrency: 2 }, () => {
  it("cy then bob", async (t) => {
    const lock = probed(t);
    lock.take("cy");
    await pause();
    lock.take("bob");
    await pause();
    lock.leave("cy");
  });
  it("bob then ann", async (t) => {
    const lock = probed(t);
    lock.take("bob");
    await pause();
    lock.take("ann");
    await pause();
    lock.leave("bob");
  });
});
`,
      },
      { keep },
    );
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 5 sequences of records, each whole",
        PROBES_CASES,
        // The second file's two sequences of 3 records each, the rule applying at the
        // second take of each.
        "    15 records in 5 sequences: 15 matched, 0 not judged; the rule applied at 5; they reached 12 of the model's 52 steps",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
    const files = readdirSync(join(keep, PGUARD, "lines"));
    assert.equal(files.length, 2, "a file for each process");
    const [interleaved] = files
      .map((file) => readFileSync(join(keep, PGUARD, "lines", file), "utf8"))
      .filter((text) => text.includes("cy then bob"));
    const seqs = interleaved.trimEnd().split("\n").map((line) => (JSON.parse(line) as { seq: string }).seq);
    assert.deepEqual([...new Set(seqs)], ["1", "2"], "the second process numbers its sequences from 1");
    assert.notDeepEqual(seqs, [...seqs].sort(), "and the lines of its two tests stand mixed");
    const listed = readFileSync(join(keep, PGUARD, "sequences.txt"), "utf8").split("\n").filter((line) => line.startsWith("records "));
    assert.equal(listed.filter((line) => line.includes(', seq "1"): whole')).length, 2, `two sequences numbered 1, each whole:\n${listed.join("\n")}`);
  });

  it("a test whose name holds a line end and TLA+ text: one comment line in SpexRecords.tla, and the name as JSON writes it", async () => {
    const keep = join(scratch, "keep-name");
    mkdirSync(keep);
    const name = 'TestOdd\nASSUME FALSE (* \\* "';
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + sequence("3", name, [take("ann", true, "ann", []), take("ann", false, "ann", ["ann"])]) }), { keep });
    const shown = `${JSON.stringify(name)} (4711.jsonl, seq "3")`;
    assert.equal(shown, '"TestOdd\\nASSUME FALSE (* \\\\* \\"" (4711.jsonl, seq "3")');
    assert.ok(ran.lines.includes(`    Code differs from the model — found at record 2 of the sequence ${shown}`), ran.stdout);
    const tla = readFileSync(join(keep, PGUARD, "records", "SpexRecords.tla"), "utf8").split("\n");
    assert.deepEqual(
      tla.filter((line) => line.includes("TestOdd") || line.includes("ASSUME FALSE")),
      [`  \\* 3: ${shown}`],
      "the name stands in one comment line",
    );
  });

  it("no test that opens one permitted case: that case was not seen on the code", async () => {
    const ran = await probesVerified(replay({ "4711.jsonl": sequence("1", "a second taker waits", WAITS_RECORDS) }));
    assert.deepEqual(onCode(ran.lines), [
      "  On the code: the project's tests ran with the probes on: 1 sequence of records, whole",
      "    1 of 2 permitted cases opened a sequence and went as their steps state",
      "    2 records in 1 sequence: 2 matched, 0 not judged; the rule applied at 1; they reached 2 of the model's 52 steps",
    ], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    assert.deepEqual(causes(ran.lines), ['    a permitted case was not seen on the code: "the first waiting user is next"', ...PROOFS_CAUSE]);
  });

  it("a test that opens a permitted case to its second step alone: that case was not seen on the code", async () => {
    const ran = await probesVerified(replay({ "4711.jsonl": sequence("1", "a second taker waits", WAITS_RECORDS) + sequence("2", "the first two", NEXT_RECORDS.slice(0, 2)) }));
    assert.deepEqual(onCode(ran.lines).slice(1), [
      "    1 of 2 permitted cases opened a sequence and went as their steps state",
      "    4 records in 2 sequences: 4 matched, 0 not judged; the rule applied at 2; they reached 3 of the model's 52 steps",
    ], ran.stdout);
    assert.deepEqual(causes(ran.lines), ['    a permitted case was not seen on the code: "the first waiting user is next"', ...PROOFS_CAUSE]);
  });

  it("one sequence of 5,000 records is matched to its end", async () => {
    const options = { records: 5000, mean: 8, one: true };
    const { truth, runs } = await planned(options);
    assert.deepEqual(runs, [1]);
    const ran = await probesVerified(synthetic(options));
    assert.deepEqual(onCode(ran.lines), [
      "  On the code: the project's tests ran with the probes on: 1 sequence of records, whole",
      "    0 of 2 permitted cases opened a sequence and went as their steps state",
      countsLine(truth, "1 sequence"),
    ], ran.stdout);
    assert.equal(truth.matched, 5000, "every record the model's");
    assert.ok(!causes(ran.lines).some((line) => line.includes("TLC")), "TLC judged it in one run");
  });
});
