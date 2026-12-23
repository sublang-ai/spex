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
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CODE, NO_PROOF_SYSTEM, PROOFS_CAUSE, PROVED, SRC, TRANSLATION_A, TRANSLATION_B, scratch, swap, useFixture } from "./guards-fixture.test.js";
import {
  BOTH,
  CASES_LINES,
  PBINDING_YAML,
  PDECLARATION,
  PGUARD,
  PROBES_CASES,
  TESTS,
  TESTS_MJS,
  caughtAt,
  causes,
  keptFault,
  onCode,
  plimit,
  probesVerified,
  probesWithinLimit,
  replay,
  resultLine,
  sequence,
  take,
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
        "    13 records in 4 sequences: 13 matched, 0 not judged; the rule applied at 5; they reached 8 of the model's 52 steps; 4 matched beyond the declared values",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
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
        "    14 records in 4 sequences: 14 matched, 0 not judged; the rule applied at 6; they reached 8 of the model's 52 steps; 4 matched beyond the declared values",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
  });

  it("the same order, and code that orders the waiting users by text, is Code differs at that record", async () => {
    const ran = await probesVerified({ ...BY_PARTS, [SRC]: swap(CODE, SORT, "lock.waiting.sort();"), [TESTS]: TESTS_MJS + SLASHED });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        // Text puts x-b/k first, parts x/k: record 4 is not the model's, and record 5 is not judged.
        "    14 records in 4 sequences: 12 matched, 0 gave an effect the rule forbids, 1 not the model's, 1 not judged; the rule applied at 5; they reached 8 of the model's 52 steps; 2 matched beyond the declared values",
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

  it("translations that agree at the declared users and judge a fourth user's record differently: no finding stands", async () => {
    // b applies the rule to no take by zed. TLC compares the two at ann, bob and cy alone, and
    // the run takes no proofs from a check record, so both judge the records (guards-61).
    const other = swap(TRANSLATION_B, "While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who", 'While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who /\\ e.who # "zed"');
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", true, "ann", ["zed"])]);
    const keep = join(scratch, "kept-judged-differently");
    const again = sequence("4", "TestFourthAgain", [take("ann", true, "ann", []), take("zed", true, "ann", ["zed"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + fourth + again }, { [`guards/${PGUARD}/translations/b.tla`]: other }), { keep });
    // The first such sequence is told, with the count of the others.
    const differently = 'the translations judge a sequence of records differently: "TestFourth" (4711.jsonl, seq "3"): a: record 2 forbidden by the rule; b: record 2 not the model\'s, and 1 more';
    assert.ok(!ran.stdout.includes("Violated on the code"), ran.stdout);
    assert.ok(!ran.stdout.includes("Code differs from the model"), "nor a difference: the first translation alone found the record forbidden");
    assert.deepEqual(onCode(ran.lines).slice(0, 2), ["  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole", PROBES_CASES]);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    // The counts are the first translation's, and say so: no record is found forbidden by all.
    assert.ok(onCode(ran.lines)[2].startsWith("    10 records in 4 sequences, as translation a judges them: 8 matched, 2 gave an effect the rule forbids, "), ran.stdout);
    // Under the cause, the sequence to the record at which they part, with each translation's answer.
    const parted = [
      "1. take who=ann -> granted=true holder=ann waiting={}",
      "2. take who=zed",
      "   the code gave   granted=true holder=ann waiting={zed}",
      "   a: forbidden by the rule, its model giving granted=false holder=ann waiting={zed}",
      "   b: not the model's, its model giving granted=false holder=ann waiting={zed}",
    ];
    const found = causes(ran.lines);
    const at = found.indexOf(`    ${differently}`);
    assert.ok(at >= 0, ran.stdout);
    assert.deepEqual(found.slice(at + 1, at + 1 + parted.length), parted.map((line) => `      ${line}`));
    assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — ${differently}`, ...parted.map((line) => `    ${line}`)]);
    assert.ok(existsSync(join(keep, PGUARD, "records@b", "SpexRecords.tla")), "the other translation's run is kept in a folder of its own");
    assert.equal(ran.code, 1);
  });

  it("the same translations, on the binding with a module too: the line on the steps tested says whose counts it holds", async () => {
    const other = swap(TRANSLATION_B, "While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who", 'While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who /\\ e.who # "zed"');
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", true, "ann", ["zed"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + fourth }, { ...BOTH, [`guards/${PGUARD}/translations/b.tla`]: other }));
    // The module's sequences and the tests' are judged together, the steps counted from the
    // first translation's answers as the records are (guards-61).
    const first = ran.lines.find((line) => line.startsWith("  On the code:")) ?? "";
    assert.ok(first.startsWith("  On the code: 52 steps tested, each after a shortest sequence from a fresh start, as translation a judges them: "), ran.stdout);
    assert.ok(onCode(ran.lines).some((line) => / records in \d+ sequences, as translation a judges them: /.test(line)), ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    assert.equal(ran.code, 1);
  });

  it("the same translations, and code that rightly makes the fourth user wait: every record matched, the count of where the rule applied told as the first's", async () => {
    // b's rule applies to no take by zed, a's to this one: no sequence is judged differently,
    // and yet the rule applied at one record more under a than under b (guards-61).
    const other = swap(TRANSLATION_B, "While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who", 'While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who /\\ e.who # "zed"');
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", false, "ann", ["zed"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + fourth }, { [`guards/${PGUARD}/translations/b.tla`]: other }));
    assert.equal(
      onCode(ran.lines)[2],
      "    8 records in 3 sequences, as translation a judges them: 8 matched, 0 not judged; the rule applied at 4; they reached 5 of the model's 52 steps; 1 matched beyond the declared values",
      ran.stdout,
    );
    assert.ok(!ran.stdout.includes("judge a sequence of records differently"), ran.stdout);
    // With or without a proof system the proofs are not accepted: b's proof states that b
    // applies the rule where a does, which is false of zed, so a proof system refuses it.
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    const found = causes(ran.lines);
    assert.equal(found.length, 1, ran.stdout);
    assert.ok(found[0].startsWith("    the proofs were not accepted: "), ran.stdout);
    const unavailable = found[0] === `    the proofs were not accepted: ${NO_PROOF_SYSTEM}`;
    assert.equal(unavailable, !PROVED, "a proof refused is told apart from a proof system that is not there");
    if (PROVED) {
      // The proof system got as far as b's proofs and did not prove them: a's proofs, or a
      // tool stopped before b's, would name another file or another tool.
      assert.match(found[0], /^ {4}the proofs were not accepted: guards\/lock-10\/proofs\/b_proofs\.tla(:\d+:\d+)?: the proof system (could not prove|was stopped after) /);
    }
  });

  it("translations that find a fourth user's record forbidden, their models giving different effects there: the finding names the first's model", async () => {
    // b's model leaves a waiting zed out. Both find the granted take forbidden at record 2,
    // so the finding stands, and the model's effect it prints is a's alone (guards-61).
    const other = swap(TRANSLATION_B, "ELSE <<Holder(s), Waiting(s) \\cup {e.who}>>)", 'ELSE <<Holder(s), IF e.who = "zed" THEN Waiting(s) ELSE Waiting(s) \\cup {e.who}>>)');
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", true, "ann", ["zed"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + fourth }, { [`guards/${PGUARD}/translations/b.tla`]: other }));
    const shown = [
      "1. take who=ann -> granted=true holder=ann waiting={}",
      "2. take who=zed",
      "   the model of translation a gives granted=false holder=ann waiting={zed}",
      "   the code gave   granted=true holder=ann waiting={zed}",
      "   forbidden by the rule",
    ];
    assert.deepEqual(onCode(ran.lines).slice(2), [
      // No translation says otherwise of a sequence: the counts are every translation's.
      "    8 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 0 not judged; the rule applied at 4; they reached 5 of the model's 52 steps",
      '    Violated on the code — found at record 2 of the sequence "TestFourth" (4711.jsonl, seq "3")',
      ...shown.map((line) => `      ${line}`),
    ], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
    assert.ok(!ran.stdout.includes("judge a sequence of records differently"), ran.stdout);
    // The kept fault's copy replays the same violation. It supplies no
    // evidence that the tests can catch the fault.
    assert.deepEqual(keptFault(ran.lines), [
      "  Kept fault grants-twice: not caught — every violation on this copy was also found on the code as it stands",
    ]);
    assert.equal(ran.code, 1);
  });

  it("translations whose models give a fourth user's take a field the declaration lacks: the model's value is shown whole", async () => {
    // Both translations add a field `extra` to the effect of a take by zed, alike, so neither
    // finds the code's record the model's: the finding stands, and the model's value it prints
    // keeps the field the declared ones would leave out.
    const extraA = swap(
      TRANSLATION_A,
      "  CASE e.event = \"take\" ->\n         [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting]",
      "  CASE e.event = \"take\" ->\n         IF e.who = \"zed\"\n         THEN [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting, extra |-> TRUE]\n         ELSE [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting]",
    );
    const extraB = swap(
      TRANSLATION_B,
      "IF e.event = \"take\" THEN [granted |-> Holder(s) = Missing, holder |-> n[1], waiting |-> n[2]]",
      "IF e.event = \"take\" THEN (IF e.who = \"zed\" THEN [granted |-> Holder(s) = Missing, holder |-> n[1], waiting |-> n[2], extra |-> TRUE] ELSE [granted |-> Holder(s) = Missing, holder |-> n[1], waiting |-> n[2]])",
    );
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", false, "ann", ["zed"])]);
    const ran = await probesVerified(
      replay({ "4711.jsonl": CASES_LINES + fourth }, { [`guards/${PGUARD}/translations/a.tla`]: extraA, [`guards/${PGUARD}/translations/b.tla`]: extraB }),
    );
    // The two models give the same value, so the line names no translation.
    const shown = [
      "1. take who=ann -> granted=true holder=ann waiting={}",
      "2. take who=zed",
      "   the model gives {extra: true, granted: false, holder: ann, waiting: {zed}}",
      "   the code gave   granted=false holder=ann waiting={zed}",
      "   not forbidden by the rule",
    ];
    assert.deepEqual(onCode(ran.lines).slice(2), [
      "    8 records in 3 sequences: 7 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 4; they reached 5 of the model's 52 steps",
      '    Code differs from the model — found at record 2 of the sequence "TestFourth" (4711.jsonl, seq "3")',
      ...shown.map((line) => `      ${line}`),
    ], ran.stdout);
    // Whatever the proofs, a difference on the code is the result.
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Code differs from the model");
    assert.ok(!ran.stdout.includes("judge a sequence of records differently"), ran.stdout);
    assert.equal(ran.code, 1);
  });

  it("another translation's run stopped at the time limit: the first's finding does not stand, and the counts are told as the first's", async () => {
    // b takes without end to say whether a take by zed is forbidden: its run of the records is
    // stopped, so it judged no sequence, and what a found alone is not told as found (guards-61).
    const slow = swap(
      TRANSLATION_B,
      "Shall(s, e, f) == ~f.granted /\\ f.holder = Holder(s) /\\ e.who \\in f.waiting",
      'Shall(s, e, f) ==\n  IF e.who = "zed"\n  THEN \\A x \\in SUBSET (1..40) : x # {41}\n  ELSE ~f.granted /\\ f.holder = Holder(s) /\\ e.who \\in f.waiting',
    );
    const fourth = sequence("3", "TestFourth", [take("ann", true, "ann", []), take("zed", true, "ann", ["zed"])]);
    const { ran, seconds } = await probesWithinLimit(
      (limit) => replay({ "4711.jsonl": CASES_LINES + fourth }, { [`guards/${PGUARD}/translations/b.tla`]: slow, ...plimit(limit) }),
      // Any other run of TLC that reaches the limit, the comparison of the two translations among them.
      /TLC was stopped after \d+ seconds? while it (read the file|evaluated the cases|judged the records$)|not (checked|compared) — TLC was stopped|a timeout: not done after/,
    );
    const stopped = `a timeout: TLC was stopped after ${seconds} seconds while it judged the records under translation b`;
    assert.ok(!ran.stdout.includes("Violated on the code"), ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
    assert.ok(onCode(ran.lines)[2].startsWith("    8 records in 3 sequences, as translation a judges them: 7 matched, 1 gave an effect the rule forbids, "), ran.stdout);
    assert.ok(causes(ran.lines).includes(`    ${stopped}`), ran.stdout);
    assert.deepEqual(keptFault(ran.lines), [`  Kept fault grants-twice: not caught — ${stopped.slice("a timeout: ".length)}`]);
    assert.equal(ran.code, 1);
  });

  it("a user whose name holds a comma and a space is printed in quotes, so that one user never reads as two", async () => {
    const quoted = sequence("3", "TestQuoted", [take("ann", true, "ann", []), take("bo, cy", false, "ann", ["bo, cy"]), take("zed", true, "ann", ["bo, cy", "zed"])]);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES + quoted }));
    // guards-26 — the set of the one user "bo, cy" is not the set of the users bo and cy.
    assert.deepEqual(onCode(ran.lines).slice(3), [
      '    Violated on the code — found at record 3 of the sequence "TestQuoted" (4711.jsonl, seq "3")',
      "      1. take who=ann -> granted=true holder=ann waiting={}",
      '      2. take who="bo, cy" -> granted=false holder=ann waiting={"bo, cy"}',
      "      3. take who=zed",
      '         the model gives granted=false holder=ann waiting={"bo, cy", zed}',
      '         the code gave   granted=true holder=ann waiting={"bo, cy", zed}',
      "         forbidden by the rule",
    ], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Violated on the code");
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
        "    9 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 3; they reached 6 of the model's 52 steps",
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
    assert.deepEqual(causes(ran.lines), [], "the proofs are not checked after a violation (guards-17)");
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), "the kept fault still applies and is caught");
    assert.equal(ran.lines.at(-1), verdict("Violated on the code"));
    assert.equal(ran.code, 1);
  });
});
