// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: the rows of
 * `guards-probes-lines.integration.test.ts` that it does not hold, and
 * an entry of the folder of records that is no file of records.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PROOFS_CAUSE, useFixture } from "./guards-fixture.test.js";
import {
  CASES_LINES,
  PROBES_CASES,
  causes,
  keptFault,
  onCode,
  probesVerified,
  refusedRows,
  replay,
  resultLine,
  type RefusedRow,
} from "./guards-probes-fixture.test.js";

useFixture();

const ROWS: RefusedRow[] = [
  { line: "a field missing", bad: { spex: "record", seq: "3", n: 2, event: "take", params: { who: "bob" }, effect: { granted: false, holder: "ann" } }, cause: "event take: effect: no value for 'waiting'", placed: true },
  { line: "a number out of its range", bad: { spex: "record", seq: "3", n: 2, event: "leave", params: { who: "ann" }, effect: { holder: null, queue: 7 } }, cause: "event leave: effect: queue: expected 0..2, found 7", placed: true },
  { line: "a value with a space at its end", bad: { spex: "record", seq: "3", n: 2, event: "take", params: { who: "bob " }, effect: { granted: false, holder: "ann", waiting: ["bob "] } }, cause: 'event take: params: who: "bob " cannot be a value (printable ASCII, no space at either end)', placed: true },
  { line: "a last line with no line end", bad: '{"spex":"record","seq":"3","n":2,"event":"le', cause: "the line is cut short: it has no line end", placed: false, why: "it has no end" },
];

describe("spex verify: a probe that writes what is no line of the binding, more", { concurrency: 3 }, () => {
  refusedRows(ROWS);

  it("a file in the folder of records that is no .jsonl file is a failing binding that names it", async () => {
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES, "notes.txt": "a note\n" }));
    assert.deepEqual(onCode(ran.lines), [
      "  On the code: the project's tests ran with the probes on: 2 sequences of records, each whole",
      PROBES_CASES,
      "    6 records in 2 sequences: 6 matched, 0 not judged; the rule applied at 3; they reached 5 of the model's 40 steps",
    ], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
    assert.deepEqual(causes(ran.lines), ["    a failing binding: notes.txt in the folder of records is no file of records", ...PROOFS_CAUSE]);
    assert.deepEqual(keptFault(ran.lines), ["  Kept fault grants-twice: not caught — the binding failed: notes.txt in the folder of records is no file of records"]);
  });
});
