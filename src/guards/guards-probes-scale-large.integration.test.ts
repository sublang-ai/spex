// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-60), DR-244: `spex verify --output` on the
 * second guard of `guards-probes-fixture.test.ts` with tests that
 * write 250,000 synthetic records from two processes, at a time limit
 * of 120 seconds: three runs, the counts as planted, and the first
 * planted violation found.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { scratch, useFixture } from "./guards-fixture.test.js";
import { PGUARD, causes, countsLine, handedIn, keptRuns, onCode, planned, plimit, probesVerified, synthetic, type Truth } from "./guards-probes-fixture.test.js";

useFixture();

describe("spex verify: 250,000 records", () => {
  it("are judged in three runs, the counts exactly as planted, the first planted violation found", async () => {
    const options = { records: 250_000, mean: 8 };
    const { truth, runs } = await planned(options);
    assert.equal(runs.length, 3);
    assert.ok(runs.slice(0, 2).every(Boolean));
    const keep = join(scratch, "keep-large");
    mkdirSync(keep);
    const ran = await probesVerified(synthetic(options, plimit(120)), { keep });
    assert.deepEqual(keptRuns(join(keep, PGUARD), "records"), [["records", runs[0]], ["records~2", runs[1]], ["records~3", runs[2]]]);
    for (const run of ["records", "records~2", "records~3"]) assert.ok(handedIn(join(keep, PGUARD), run) <= 100_000, `${run} holds no more than the most records`);
    const shown = onCode(ran.lines);
    assert.deepEqual(shown.slice(0, 3), [
      `  On the code: the project's tests ran with the probes on: ${truth.sequences} sequences of records, each whole`,
      "    0 of 2 permitted cases opened a sequence and went as their steps state",
      countsLine(truth, `${truth.sequences} sequences`),
    ], ran.stdout);
    assert.ok(truth.forbidden > 0 && truth.differs > 0 && truth.notJudged > 0, "faults were planted, with records after them");
    const first = truth.firstForbidden as NonNullable<Truth["firstForbidden"]>;
    assert.equal(shown[3], `    Violated on the code — found at record ${first.n} of the sequence "Test${first.id}" (4711.jsonl, seq "${first.seq}")`);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
    assert.ok(!causes(ran.lines).some((line) => /TLC|timeout/.test(line)), `no run stopped at the time limit: ${causes(ran.lines).join("\n")}`);
  });
});
