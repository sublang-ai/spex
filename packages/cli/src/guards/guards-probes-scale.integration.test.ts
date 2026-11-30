// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts` with tests that write many
 * synthetic records: 25,000 different records in 110,000, judged in
 * several runs. The counts the report
 * gives are those the synthetic lines were made to hold, worked out
 * apart from Spex as they are written; so are the runs, by the bounds
 * of a run. 250,000 records are in
 * `guards-probes-scale-large.integration.test.ts`, and one sequence of
 * 5,000 in `guards-probes-tests.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { scratch, useFixture } from "./guards-fixture.test.js";
import { PGUARD, causes, countsLine, keptRuns, onCode, planned, plimit, probesVerified, synthetic, type Truth } from "./guards-probes-fixture.test.js";

useFixture();

describe("spex verify: many different records", () => {
  it("25,000 different records in 110,000: runs records, records~2 and on, one line of counts, the counts one run would give", async () => {
    const options = { records: 110_000, mean: 8, outside: 2000, share: 33 };
    const { truth, runs, different } = await planned(options);
    assert.ok(different > 25_000 && different < 26_000, `about 25,000 different records: ${different}`);
    assert.ok(runs.length >= 2, "more than one run");
    const keep = join(scratch, "keep-different");
    mkdirSync(keep);
    const ran = await probesVerified(synthetic(options, plimit(120)), { keep });
    const kept = join(keep, PGUARD);
    // Each run closed before the sequence that would bring it past 100,000 records or
    // 20,000 different ones, on the code and on the kept fault's copy.
    const names = runs.map((_, at) => (at === 0 ? "records" : `records~${at + 1}`));
    assert.deepEqual(keptRuns(kept, "records"), names.map((name, at) => [name, runs[at]]));
    assert.deepEqual(keptRuns(kept, "records-grants-twice"), names.map((name, at) => [name.replace("records", "records-grants-twice"), runs[at]]));
    assert.deepEqual(
      onCode(ran.lines).slice(0, 3),
      [`  On the code: the project's tests ran with the probes on: ${truth.sequences} sequences of records, each whole`, "    0 of 2 permitted cases opened a sequence and went as their steps state", countsLine(truth, `${truth.sequences} sequences`)],
      ran.stdout,
    );
    assert.equal(onCode(ran.lines).filter((line) => / records in /.test(line)).length, 1, "one line of counts");
    const first = truth.firstForbidden as NonNullable<Truth["firstForbidden"]>;
    assert.equal(onCode(ran.lines)[3], `    Violated on the code — found at record ${first.n} of the sequence "Test${first.id}" (4711.jsonl, seq "${first.seq}")`);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
    assert.ok(!causes(ran.lines).some((line) => line.includes("TLC")), "no run of TLC stopped");
  });
});
