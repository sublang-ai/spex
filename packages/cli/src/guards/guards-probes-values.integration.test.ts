// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts`, whose binding has probes
 * alone, with tests and code that record values outside the declared
 * ones, and code that grants a held lock only at a test's third take.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CODE, PROOFS_CAUSE, SRC, swap, useFixture } from "./guards-fixture.test.js";
import {
  PBINDING_YAML,
  PDECLARATION,
  PROBES_CASES,
  TESTS,
  TESTS_MJS,
  caughtAt,
  causes,
  keptFault,
  onCode,
  probesVerified,
  resultLine,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

const SORT = "lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));";

/** A test whose users the declaration does not name, the waiting ones
 * holding a `/`. */
const SLASHED = `
test("slashed users", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("x-b/k");
  lock.take("x/k");
  lock.leave("ann");
  lock.take("ann");
});
`;

/** The order `{ parts: "/" }`: by the parts between the `/`, each by text. */
const PARTS = 'lock.waiting.sort((a, b) => { const x = a.split("/"), y = b.split("/"); for (let i = 0; i < Math.min(x.length, y.length); i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return x.length - y.length; });';

const BY_PARTS = { [PDECLARATION]: swap(PBINDING_YAML, "order: text", 'order: { parts: "/" }') };

describe("spex verify: records of values outside the declared ones", { concurrency: 3 }, () => {
  it("users outside the declared three are matched, the lock passing to the first by text", async () => {
    const ran = await probesVerified({
      [SRC]: swap(CODE, SORT, "lock.waiting.sort();"),
      [TESTS]: `${TESTS_MJS}
test("new users", (t) => {
  const lock = probed(t);
  lock.take("zed");
  lock.take("bob");
  lock.take("Al");
  assert.equal(lock.leave("zed"), "Al");
});
`,
    });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        // The new test's 4 records, each the model's: the model's steps are at the declared
        // values alone, so they are matched beyond them. The rule applies at bob's and Al's takes.
        "    13 records in 4 sequences: 13 matched, 0 not judged; the rule applied at 5; they reached 8 of the model's 40 steps; 4 matched beyond the declared values",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Model proved, code tested"));
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE);
  });

  it("the declared order { parts: \"/\" }: the model's first is the first by parts", async () => {
    const ran = await probesVerified({ ...BY_PARTS, [SRC]: swap(CODE, SORT, PARTS), [TESTS]: TESTS_MJS + SLASHED });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        // x/k comes before x-b/k by parts and gets the lock: each of the 5 records matched,
        // the 4 after ann's first take beyond the declared values.
        "    14 records in 4 sequences: 14 matched, 0 not judged; the rule applied at 6; they reached 8 of the model's 40 steps; 4 matched beyond the declared values",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Model proved, code tested"));
  });

  it("the same order, and code that orders the waiting users by text, is Code differs at that record", async () => {
    const ran = await probesVerified({ ...BY_PARTS, [SRC]: swap(CODE, SORT, "lock.waiting.sort();"), [TESTS]: TESTS_MJS + SLASHED });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        // Text puts x-b/k first, parts x/k: record 4 is not the model's, and record 5 is not judged.
        "    14 records in 4 sequences: 12 matched, 0 gave an effect the rule forbids, 1 not the model's, 1 not judged; the rule applied at 5; they reached 8 of the model's 40 steps; 2 matched beyond the declared values",
        '    Code differs from the model — found at record 4 of the sequence "slashed users" (<pid>.jsonl, seq "4")',
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=x-b/k -> granted=false holder=ann waiting={x-b/k}",
        "      3. take who=x/k -> granted=false holder=ann waiting={x/k, x-b/k}",
        "      4. leave who=ann",
        "         the model gives holder=x/k queue=1",
        "         the code gave   holder=x-b/k queue=1",
        "         not forbidden by the rule",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Code differs from the model");
    assert.equal(ran.lines.at(-1), verdict("Code differs from the model"));
    assert.equal(ran.code, 1);
  });

  it("code that grants a held lock, seen only at a test's third record, is Violated on the code there", async () => {
    const ran = await probesVerified({
      [SRC]: swap(CODE, "export function take(lock, who) {\n", "export function take(lock, who) {\n  if (lock.waiting.length === 1) {\n    lock.waiting.push(who);\n    return true;\n  }\n"),
    });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole",
        PROBES_CASES,
        // The second test's bob takes with cy waiting and gets the held lock; its fourth
        // record is not judged.
        "    9 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 3; they reached 6 of the model's 40 steps",
        '    Violated on the code — found at record 3 of the sequence "the first waiting user is next" (<pid>.jsonl, seq "2")',
        "      1. take who=ann -> granted=true holder=ann waiting={}",
        "      2. take who=cy -> granted=false holder=ann waiting={cy}",
        "      3. take who=bob",
        "         the model gives granted=false holder=ann waiting={bob, cy}",
        "         the code gave   granted=true holder=ann waiting={bob, cy}",
        "         forbidden by the rule",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE);
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), "the kept fault still applies and is caught");
    assert.equal(ran.lines.at(-1), verdict("Violated on the code"));
    assert.equal(ran.code, 1);
  });
});
