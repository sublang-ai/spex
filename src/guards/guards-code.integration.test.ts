// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-29, guards-33), DR-243 and DR-244: `spex
 * verify` on variants of the fixture project of `guards-fixture.test.ts`,
 * each with one change to its code: the results a test on the code
 * gives, in a permitted case, a step of the model or a forbidden case.
 * A failing binding is in `guards-binding.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ASSUMES,
  CODE,
  FAULT_CAUGHT,
  FAULT_FILE,
  GETS,
  GUARD,
  NEXT,
  PROOFS_OK,
  PROVED,
  REPRODUCED,
  SPEC,
  SPEC_FILE,
  SRC,
  WAITS,
  lineOf,
  swap,
  under,
  useFixture,
  verified,
} from "./guards-fixture.test.js";
import { recordOf } from "./guards-record-fixture.test.js";

useFixture();

/** The code's line that queues a refused taker, once. */
const QUEUES = "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n";

/** The guard item with its forbidden case listed first. */
const FORBIDDEN_FIRST = swap(
  swap(SPEC, `- forbidden — ${GETS}: the same two takes, ending with the lock granted;\n`, ""),
  `- permitted — ${WAITS}:`,
  `- forbidden — ${GETS}: ann takes the free lock and bob takes it, the lock granted to bob;\n- permitted — ${WAITS}:`,
);

describe("spex verify: the tests on a copy of the code", { concurrency: 3 }, () => {
  it("code that gives an effect the rule forbids is Violated on the code, with the sequence and both effects", async () => {
    const ran = await verified({ [SRC]: swap(CODE, `${QUEUES}  return false;`, `${QUEUES}  return true;`) });
    assert.deepEqual(
      [lineOf(ran.lines, "  On the code:"), ...under(ran.lines, "  On the code:")],
      [
        "  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 10 gave the model's effect, 6 an effect the rule forbids, 0 another effect, 36 not reached",
        "    1 of 2 permitted cases went as their steps state",
        "    156 records in 55 sequences: 61 matched, 45 gave an effect the rule forbids, 0 not the model's, 50 not judged; the rule applied at 45; they reached 10 of the model's 52 steps",
        `    Violated on the code — found at step 2 of the permitted case "${WAITS}"`,
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=bob",
        "         the model gives granted=false holder=ann waiting={bob}",
        "         the code gave   granted=true holder=ann waiting={bob}",
        "         forbidden by the rule",
        `    Case failed — case "${WAITS}", step 2, field granted: stated false, observed true`,
      ],
      ran.stdout,
    );
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code");
    // guards-17 — the code or the model is to change, so the proofs wait.
    assert.equal(lineOf(ran.lines, "  Proofs:"), "  Proofs: not checked — the rule is violated on the code");
    assert.equal(recordOf(ran.dir)?.model, undefined, "no model part for proofs not checked (guards-79)");
    // guards-23, guards-26 — every result states what it assumes, not only the passing one.
    assert.deepEqual(
      ran.lines.filter((line) => ASSUMES.includes(line)),
      ASSUMES,
      "every result states what it assumes",
    );
    assert.equal(lineOf(ran.lines, "  Kept fault"), "  Kept fault grants-twice: not caught — the patch does not apply: the change at line 10 of src/lock.mjs matches nowhere in the file");
    assert.deepEqual([lineOf(ran.lines, "  Forbidden case"), ...under(ran.lines, "  Forbidden case")], [
      `  Forbidden case "${GETS}": the code as it stands does this`,
      `    the module, the forbidden case "${GETS}"`,
    ]);
    assert.equal(ran.lines.at(-1), "  Does not pass — the result is Violated on the code; kept fault grants-twice not caught");
    assert.equal(ran.code, 1);
  });

  it("with --full, the proofs are checked whatever the code did", async () => {
    const granted = { [SRC]: swap(CODE, `${QUEUES}  return false;`, `${QUEUES}  return true;`) };
    const differs = { [SRC]: swap(CODE, "lock.waiting.shift()", "lock.waiting.pop()") };
    for (const [change, result] of [[granted, "Violated on the code"], [differs, "Code differs from the model"]] as const) {
      const ran = await verified(change, { args: ["--full"] });
      assert.equal(lineOf(ran.lines, "  Proofs:"), PROOFS_OK, ran.stdout);
      assert.equal(lineOf(ran.lines, "  Result:"), `  Result: ${result}`, "accepted proofs leave the result as it was");
      if (PROVED) assert.ok(recordOf(ran.dir)?.model !== undefined, "the model part is recorded (guards-76)");
      assert.equal(ran.code, 1);
    }
  });

  it("the module catches only the fault that also transfers the held lock to cy", async () => {
    const code = swap(CODE, `${QUEUES}  return false;`, `${QUEUES}  return true;`);
    const patch = (version: string) => `diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -1,4 +1,4 @@
-export const version = "original";
+export const version = "${version}";
 const ORDER = ["ann", "bob", "cy"];

 export function create() {
`;
    const ran = await verified({
      [SRC]: `export const version = "original";
${swap(code, QUEUES, `${QUEUES}  if (version === "cy" && who === "cy") lock.holder = who;\n`)}`,
      [FAULT_FILE]: null,
      [`guards/${GUARD}/faults/same.patch`]: patch("same"),
      [`guards/${GUARD}/faults/cy.patch`]: patch("cy"),
    });
    assert.equal(lineOf(ran.lines, "  Kept fault same:"), "  Kept fault same: not caught — every violation on this copy was also found on the code as it stands");
    assert.deepEqual(under(ran.lines, "  Kept fault same:"), []);
    assert.equal(lineOf(ran.lines, "  Kept fault cy:"), `  Kept fault cy: caught at step 2 of the permitted case "${NEXT}"`);
    assert.deepEqual(under(ran.lines, "  Kept fault cy:"), [
      "    1. take who=ann -> granted=true holder=ann waiting={}",
      "    2. take who=cy",
      "       the model gives granted=false holder=ann waiting={cy}",
      "       the code gave   granted=true holder=cy waiting={cy}",
      "       forbidden by the rule",
    ]);
    assert.deepEqual([lineOf(ran.lines, "  Forbidden case"), ...under(ran.lines, "  Forbidden case")], [
      `  Forbidden case "${GETS}": the code as it stands does this`,
      `    the module, the forbidden case "${GETS}"`,
    ]);
    assert.equal(ran.lines.at(-1), "  Does not pass — the result is Violated on the code; kept fault same not caught");
    assert.equal(ran.code, 1);
  });

  it("code that gives another effect the rule does not forbid is Code differs from the model", async () => {
    const ran = await verified({ [SRC]: swap(CODE, "lock.waiting.shift()", "lock.waiting.pop()") });
    assert.deepEqual(
      [lineOf(ran.lines, "  On the code:"), ...under(ran.lines, "  On the code:")],
      [
        "  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 49 gave the model's effect, 0 an effect the rule forbids, 3 another effect, 0 not reached",
        "    1 of 2 permitted cases went as their steps state",
        // The three steps that give another effect, and the case's fourth step: a failed
        // case, still not the model's.
        "    156 records in 55 sequences: 152 matched, 0 gave an effect the rule forbids, 4 not the model's, 0 not judged; the rule applied at 76; they reached 49 of the model's 52 steps",
        "    Code differs from the model — found at step 4 of this sequence",
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=bob -> granted=false holder=ann waiting={bob}",
        "      3. take who=cy -> granted=false holder=ann waiting={bob, cy}",
        "      4. leave who=ann",
        "         the model gives holder=bob queue=1",
        "         the code gave   holder=cy queue=1",
        "         not forbidden by the rule",
        `    Case failed — case "${NEXT}", step 4, field holder: stated bob, observed cy`,
      ],
      ran.stdout,
    );
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Code differs from the model");
    assert.equal(lineOf(ran.lines, "  Proofs:"), "  Proofs: not checked — the code differs from the model");
    assert.equal(recordOf(ran.dir)?.model, undefined, "no model part for proofs not checked (guards-79)");
    assert.deepEqual(under(ran.lines, "  Kept fault"), FAULT_CAUGHT.slice(1), "the kept fault is tried all the same");
    assert.deepEqual([lineOf(ran.lines, "  Forbidden case"), ...under(ran.lines, "  Forbidden case")], REPRODUCED);
    assert.equal(ran.lines.at(-1), "  Does not pass — the result is Code differs from the model");
  });

  it("a permitted case that does not go as stated, on a path no shortest sequence takes, is Case failed", async () => {
    // The code passes the lock to whoever waited first, so only the order
    // of the takes tells it from the model. TLC's order is fixed by its
    // inputs, one worker going breadth first: its shortest sequence to a
    // held lock with two users waiting takes them in the declared order,
    // and only the case, where cy takes before bob, shows the difference.
    const queue = swap(CODE, "  lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));\n", "");
    const ran = await verified({ [SRC]: queue });
    assert.deepEqual(
      [lineOf(ran.lines, "  On the code:"), ...under(ran.lines, "  On the code:")],
      [
        "  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect",
        "    1 of 2 permitted cases went as their steps state",
        // The case's fourth record is not the model's: a failed case, and no difference.
        "    156 records in 55 sequences: 155 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps",
        `    Case failed — case "${NEXT}", step 4, field holder: stated bob, observed cy`,
      ],
      ran.stdout,
    );
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Case failed");
    assert.equal(lineOf(ran.lines, "  Proofs:"), "  Proofs: not checked — a case failed on the code");
    assert.equal(recordOf(ran.dir)?.model, undefined, "no model part for proofs not checked (guards-79)");
    assert.deepEqual(under(ran.lines, "  Kept fault"), FAULT_CAUGHT.slice(1), "the kept fault is tried all the same");
    assert.equal(ran.lines.at(-1), "  Does not pass — the result is Case failed");
    assert.equal(ran.code, 1);
  });

  it("with the forbidden case first, code that grants a take where its earlier steps lead is Violated at its last step", async () => {
    // The lock is granted to a taker while it is held and no one waits:
    // the state the forbidden case's first step reaches.
    const grants = swap(CODE, QUEUES, `  if (lock.waiting.length === 0) return true;\n${QUEUES}`);
    const ran = await verified({ [SPEC_FILE]: FORBIDDEN_FIRST, [SRC]: grants });
    const found = under(ran.lines, "  On the code:");
    const at = found.indexOf(`    Violated on the code — found at step 2 of the forbidden case "${GETS}"`);
    assert.ok(at >= 0, ran.stdout);
    assert.deepEqual(found.slice(at + 1, at + 6), [
      "      1. take who=ann -> granted=true holder=ann waiting={}",
      "      2. take who=bob",
      "         the model gives granted=false holder=ann waiting={bob}",
      "         the code gave   granted=true holder=ann waiting={}",
      "         forbidden by the rule",
    ]);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code");
    assert.equal(ran.code, 1);
  });

  it("with the forbidden case first, code that reports another user waiting beside its refused taker differs from the model", async () => {
    // When bob is refused with no one waiting, cy is reported waiting too:
    // neither the model's effect nor one the rule forbids.
    const beside = swap(CODE, QUEUES, `${QUEUES}  if (lock.waiting.length === 1 && who === "bob") lock.waiting.push("cy");\n`);
    const ran = await verified({ [SPEC_FILE]: FORBIDDEN_FIRST, [SRC]: beside });
    const found = under(ran.lines, "  On the code:");
    const at = found.indexOf(`    Code differs from the model — found at step 2 of the forbidden case "${GETS}"`);
    assert.ok(at >= 0, ran.stdout);
    assert.deepEqual(found.slice(at + 1, at + 6), [
      "      1. take who=ann -> granted=true holder=ann waiting={}",
      "      2. take who=bob",
      "         the model gives granted=false holder=ann waiting={bob}",
      "         the code gave   granted=false holder=ann waiting={bob, cy}",
      "         not forbidden by the rule",
    ]);
    assert.ok(!found.some((line) => line.startsWith(`    Case failed — case "${GETS}"`)), "the last step of a forbidden case is compared with no stated field");
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Code differs from the model");
    assert.equal(ran.code, 1);
  });
});
