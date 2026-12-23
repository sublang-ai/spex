// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts`, whose binding has probes
 * alone, with records that are not the model's: what TLC finds in
 * each sequence, and the result it gives.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GETS, GUARD_YAML, NEXT, NOT_REPRODUCED_REASON, PROOFS_CAUSE, swap, useFixture } from "./guards-fixture.test.js";
import {
  BOTH,
  CASES_LINES,
  NEXT_RECORDS,
  PFILES,
  PGUARD_FILE,
  PROBES_CASES,
  TESTS,
  TESTS_MJS,
  WAITS_RECORDS,
  causes,
  endLine,
  forbiddenCase,
  keptFault,
  leave,
  onCode,
  probesVerified,
  recordLine,
  replay,
  reset,
  resultLine,
  sequence,
  start,
  take,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

describe("spex verify: what TLC finds in the tests' records", { concurrency: 3 }, () => {
  it("a record not the model's at a second place, a forbidden effect after it, is Code differs and never Violated", async () => {
    const leaveCount = sequence("3", "TestLeaveCount", [take("ann", true, "ann", []), leave("ann", null, 1), take("bob", true, "bob", []), take("cy", true, "bob", ["cy"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + leaveCount }));
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole",
        PROBES_CASES,
        // Records 3 and 4 of TestLeaveCount, cy's take of a held lock granted among them,
        // are not judged.
        "    10 records in 3 sequences: 7 matched, 0 gave an effect the rule forbids, 1 not the model's, 2 not judged; the rule applied at 3; they reached 5 of the model's 52 steps",
        '    Code differs from the model — found at record 2 of the sequence "TestLeaveCount" (4711.jsonl, seq "3")',
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. leave who=ann",
        "         the model gives holder=none queue=0",
        "         the code gave   holder=none queue=1",
        "         not forbidden by the rule",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Code differs from the model");
    assert.ok(!ran.stdout.includes("Violated"), "no violation");
    // The kept fault's copy replays the same lines: no forbidden effect is judged there.
    assert.deepEqual(keptFault(ran.lines), ["  Kept fault grants-twice: not caught — the code gave no effect the rule forbids in 8 records judged; 1 not matched"]);
    assert.equal(ran.lines.at(-1), verdict("Code differs from the model", ["kept fault grants-twice not caught", NOT_REPRODUCED_REASON]));
  });

  it("a test that takes the lock twice as its holder is Code differs: the model does not find the event legal", async () => {
    const ran = await probesVerified({
      [TESTS]: `${TESTS_MJS}
test("the holder takes again", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("ann");
});
`,
    });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        "    11 records in 4 sequences: 10 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps",
        '    Code differs from the model — found at record 2 of the sequence "the holder takes again" (<pid>.jsonl, seq "4")',
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=ann",
        "         the model does not find the event legal here",
        "         the code gave   granted=false holder=ann waiting={ann}",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Code differs from the model");
  });

  it("a violation before a gap in one sequence is Violated on the code, the sequence told as not whole", async () => {
    const gap =
      start("3", "TestGrantGap") +
      recordLine("3", 1, take("ann", true, "ann", [])) +
      recordLine("3", 2, take("bob", true, "ann", ["bob"])) +
      recordLine("3", 4, leave("ann", "bob", 0)) +
      endLine("3", 5);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + gap }));
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole",
        // TestGrantGap opens the first case too, and fails it.
        "    1 of 2 permitted cases opened a sequence and went as their steps state",
        // Places 1 and 2 are handed to TLC; the record at place 4 is not judged.
        "    9 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 4; they reached 5 of the model's 52 steps",
        '    Violated on the code — found at record 2 of the sequence "TestGrantGap" (4711.jsonl, seq "3")',
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=bob",
        "         the model gives granted=false holder=ann waiting={bob}",
        "         the code gave   granted=true holder=ann waiting={bob}",
        "         forbidden by the rule",
        '    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestGrantGap" (4711.jsonl, seq "3")',
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
    assert.deepEqual(causes(ran.lines), ['    a sequence of records is not whole: "TestGrantGap" (4711.jsonl, seq "3"): place 3 is missing']);
    assert.deepEqual(forbiddenCase(ran.lines), [
      `  Forbidden case "${GETS}": the code as it stands does this`,
      '    "TestGrantGap" (4711.jsonl, seq "3")',
    ]);
    assert.equal(ran.code, 1);
  });

  it("the tests alone show the breach on the code, so the same grant through the module cannot catch the fault", async () => {
    const grant = sequence("3", "TestGrant", [take("ann", true, "ann", []), take("bob", true, "ann", ["bob"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + grant }, BOTH));
    assert.deepEqual(forbiddenCase(ran.lines), [
      `  Forbidden case "${GETS}": the code as it stands does this`,
      '    "TestGrant" (4711.jsonl, seq "3")',
    ]);
    // The module grants Bob the lock in both cases of the same two
    // takes. Only its grant to Cy in the next case catches the fault.
    assert.deepEqual(keptFault(ran.lines), [
      `  Kept fault grants-twice: caught at step 2 of the permitted case "${NEXT}"`,
      "    1. take who=ann -> granted=true holder=ann waiting={}",
      "    2. take who=cy",
      "       the model gives granted=false holder=ann waiting={cy}",
      "       the code gave   granted=true holder=ann waiting={cy}",
      "       forbidden by the rule",
    ], ran.stdout);
    assert.equal(ran.lines.at(-1), verdict("Violated on the code"));
  });

  it("a mismatch before the forbidden case's last step in a test adds no failed case on the code", async () => {
    const guard = swap(PFILES[PGUARD_FILE], `  - case: ${GETS}
    steps:
      - { event: take, params: { who: ann } }`, `  - case: ${GETS}
    steps:
      - { event: take, params: { who: ann }, effect: { holder: ann } }`);
    const wrongHolder = sequence("3", "TestHolder", [take("ann", true, null, []), WAITS_RECORDS[1]]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + wrongHolder }, { [PGUARD_FILE]: guard }));
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Code differs from the model");
    assert.ok(!ran.stdout.includes("Case failed"), ran.stdout);
    assert.equal(ran.lines.at(-1), verdict("Code differs from the model", ["kept fault grants-twice not caught", NOT_REPRODUCED_REASON]));
  });

  it("a test that opens a case and reports another value of a field it states is Case failed, and no difference", async () => {
    const ran = await probesVerified(
      replay({ "4711.jsonl": sequence("1", "a second taker waits", WAITS_RECORDS) + sequence("2", "the first waiting user is next", [...NEXT_RECORDS.slice(0, 3), leave("ann", "bob", 2)]) }),
    );
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 2 sequences of records, each whole",
        "    1 of 2 permitted cases opened a sequence and went as their steps state",
        // The fourth record is not the model's, and it is a failed case alone.
        "    6 records in 2 sequences: 5 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 4 of the model's 52 steps",
        '    Case failed — case "the first waiting user is next", step 4, field queue: stated 1, observed 2, in the sequence "the first waiting user is next" (4711.jsonl, seq "2")',
      ],
      ran.stdout,
    );
    assert.ok(!ran.stdout.includes("Code differs from the model"), "no difference from the model");
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Case failed");
    assert.deepEqual(causes(ran.lines), [], "the proofs are not checked after a failed case (guards-17)");
    assert.equal(ran.lines.at(-1), verdict("Case failed", ["kept fault grants-twice not caught", NOT_REPRODUCED_REASON]));
  });

  it("a sequence that opens two cases, the second failing at an earlier step than the first, is Case failed for both, and no difference", async () => {
    // The second permitted case entered so that one sequence opens both: bob takes before cy,
    // and its first step states the holder, which the first case's first step does not.
    const guardFile = swap(
      swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"),
      "      - { event: take, params: { who: ann } }\n      - { event: take, params: { who: cy } }\n      - { event: take, params: { who: bob } }\n",
      "      - { event: take, params: { who: ann }, effect: { holder: ann } }\n      - { event: take, params: { who: bob } }\n      - { event: take, params: { who: cy } }\n",
    );
    // Record 1 is not the model's in its holder, which the second case states at its step 1;
    // record 2 grants bob's take, which the first case states refused at its step 2.
    const both = sequence("1", "TestBoth", [take("ann", true, null, []), take("bob", true, "ann", ["bob"]), take("cy", false, "ann", ["bob", "cy"]), leave("ann", "bob", 1)]);
    const ran = await probesVerified(replay({ "4711.jsonl": both }, { [PGUARD_FILE]: guardFile }));
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 1 sequence of records, whole",
        "    0 of 2 permitted cases opened a sequence and went as their steps state",
        // TLC stops at record 1, which is a failed case of the second case alone.
        "    4 records in 1 sequence: 0 matched, 0 gave an effect the rule forbids, 1 not the model's, 3 not judged; the rule applied at 0; they reached 0 of the model's 52 steps",
        'Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestBoth" (4711.jsonl, seq "1")',
        'Case failed — case "the first waiting user is next", step 1, field holder: stated ann, observed none, in the sequence "TestBoth" (4711.jsonl, seq "1")',
      ].map((line) => (line.startsWith("Case failed") ? `    ${line}` : line)),
      ran.stdout,
    );
    assert.ok(!ran.stdout.includes("Code differs from the model"), "no difference from the model");
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Case failed");
  });

  it("tests that never reach a state where the rule applies: the rule applied at no record", async () => {
    const ran = await probesVerified(replay({ "4711.jsonl": sequence("1", "TestFree", [take("ann", true, "ann", []), leave("ann", null, 0), reset()]) }));
    assert.deepEqual(onCode(ran.lines), [
      "  On the code: the project's tests ran with the probes on: 1 sequence of records, whole",
      "    0 of 2 permitted cases opened a sequence and went as their steps state",
      "    3 records in 1 sequence: 3 matched, 0 not judged; the rule applied at 0; they reached 3 of the model's 52 steps",
    ]);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Inconclusive"));
    assert.deepEqual(causes(ran.lines), [
      '    a permitted case was not seen on the code: "a second taker waits"',
      '    a permitted case was not seen on the code: "the first waiting user is next"',
      "    the rule applied at no record",
      ...PROOFS_CAUSE,
    ]);
    assert.deepEqual(keptFault(ran.lines), ["  Kept fault grants-twice: not caught — the code gave no effect the rule forbids in 3 records judged"]);
  });
});
