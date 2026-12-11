// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts` with tests that write,
 * beside the two permitted cases, a third sequence that is not whole:
 * the result is Inconclusive with its why, and the records before the
 * gap are judged.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NOT_REPRODUCED_REASON, PROOFS_CAUSE, useFixture } from "./guards-fixture.test.js";
import {
  CASES_LINES,
  PROBES_CASES,
  causes,
  endLine,
  keptFault,
  leave,
  onCode,
  probesVerified,
  recordLine,
  replay,
  resultLine,
  start,
  take,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

const ANN = take("ann", true, "ann", []);
const BOB = take("bob", false, "ann", ["bob"]);
const r = (n: number, rec: typeof ANN): string => recordLine("3", n, rec);

/** Each way a sequence is not whole: its lines, its name and why, its
 * records and how many of them are matched. The rule applies at bob's
 * take wherever it is handed to TLC. */
const ROWS: { probe: string; lines: string; name: string; why: string; records: number; matched: number }[] = [
  { probe: "skips a place", lines: start("3", "TestSkip") + r(1, ANN) + r(3, leave("ann", null, 0)) + endLine("3", 4), name: '"TestSkip" (4711.jsonl, seq "3")', why: "place 2 is missing", records: 2, matched: 1 },
  { probe: "writes a place twice", lines: start("3", "TestTwice") + r(1, ANN) + r(2, BOB) + r(2, BOB) + r(3, leave("ann", "bob", 0)) + endLine("3", 4), name: '"TestTwice" (4711.jsonl, seq "3")', why: "place 2 is written twice", records: 4, matched: 1 },
  { probe: "writes no start", lines: r(1, ANN) + r(2, BOB) + endLine("3", 3), name: '(4711.jsonl, seq "3")', why: "it has no start", records: 2, matched: 0 },
  { probe: "writes its start twice", lines: start("3", "TestStart") + start("3", "TestStart") + r(1, ANN) + endLine("3", 2), name: '"TestStart" (4711.jsonl, seq "3")', why: "its start is written twice", records: 1, matched: 0 },
  { probe: "writes no end", lines: start("3", "TestNoEnd") + r(1, ANN) + r(2, BOB), name: '"TestNoEnd" (4711.jsonl, seq "3")', why: "it has no end", records: 2, matched: 2 },
  { probe: "writes a record after its end", lines: start("3", "TestAfter") + r(1, ANN) + endLine("3", 2) + r(3, BOB), name: '"TestAfter" (4711.jsonl, seq "3")', why: "a line stands after its end", records: 2, matched: 1 },
];

describe("spex verify: a sequence of records that is not whole", { concurrency: 3 }, () => {
  for (const row of ROWS) {
    it(`a probe that ${row.probe}: Inconclusive, ${row.why}, the records before the gap judged`, async () => {
      const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + row.lines }));
      // The two cases' 6 records, each matched, the rule applying at 3 of them.
      const records = 6 + row.records;
      const matched = 6 + row.matched;
      const applied = 3 + (row.matched === 2 ? 1 : 0);
      assert.deepEqual(
        onCode(ran.lines),
        [
          "  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole",
          PROBES_CASES,
          `    ${records} records in 3 sequences: ${matched} matched, ${records - matched} not judged; the rule applied at ${applied}; they reached 5 of the model's 52 steps`,
        ],
        ran.stdout,
      );
      assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
      assert.deepEqual(causes(ran.lines), [`    a sequence of records is not whole: ${row.name}: ${row.why}`, ...PROOFS_CAUSE]);
      assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — the code gave no effect the rule forbids in ${matched} records judged`]);
      assert.equal(ran.lines.at(-1), verdict("Inconclusive", ["kept fault grants-twice not caught", NOT_REPRODUCED_REASON]));
      assert.equal(ran.code, 1);
    });
  }
});
