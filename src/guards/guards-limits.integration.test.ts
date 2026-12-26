// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-32, guards-33), DR-244 and DR-252: `spex
 * verify` on variants of the fixture project of
 * `guards-fixture.test.ts` in which one thing reaches the time limit:
 * the model's check, the run of TLC that judges the code's records,
 * a binding command and the copy’s process. Each waits for the limit, so
 * they are kept in a file of their own, apart from the suites whose
 * runs would slow the others they wait beside.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  A,
  B,
  PROOF_B_FILE,
  BINDING_YAML,
  CASES_ON_CODE,
  CODE,
  CODE_OK,
  DECLARATION,
  GUARD_FILE,
  GUARD_YAML,
  MODULE,
  NOT_REPRODUCED_REASON,
  RECORDS_OK,
  SLOW_EXIT,
  SRC,
  TRANSLATION_A,
  lineOf,
  swap,
  under,
  useFixture,
  withinLimit,
} from "./guards-fixture.test.js";

useFixture();

describe("spex verify: what reaches the time limit", { concurrency: 3 }, () => {
  /** What every run prints where the code is not validated. */
  function untested(ran: { lines: string[]; code: number | null; stdout: string }, why: string, result = "Inconclusive"): void {
    assert.equal(lineOf(ran.lines, "  On the code:"), `  On the code: not validated — ${why}`, ran.stdout);
    assert.equal(lineOf(ran.lines, "  Result:"), `  Result: ${result}`);
    assert.equal(lineOf(ran.lines, "  Kept fault"), `  Kept fault grants-twice: not tried — ${why}`);
    assert.ok(ran.lines.includes("    no Git revision, no files copied"), ran.stdout);
    assert.equal(ran.code, 1);
  }

  // The model counts every reset: it reaches states without end. Each count is made slow
  // to work out, so TLC's table stays small however long the limit is.
  const ENDLESS = swap(
    swap(TRANSLATION_A, "Start == [holder |-> Missing, waiting |-> {}]", "Start == [holder |-> Missing, waiting |-> {}, resets |-> 0]"),
    '[] e.event = "reset" -> Start',
    '[] e.event = "reset" -> [holder |-> Missing, waiting |-> {}, resets |-> s.resets + Cardinality({x \\in SUBSET (1..14) : TRUE}) - 16383]',
  )
    .replace("THEN [holder |-> e.who, waiting |-> {}]", "THEN [holder |-> e.who, waiting |-> {}, resets |-> s.resets]")
    .replace("ELSE [holder |-> s.holder, waiting |-> s.waiting \\cup {e.who}]", "ELSE [holder |-> s.holder, waiting |-> s.waiting \\cup {e.who}, resets |-> s.resets]")
    .replace("THEN [holder |-> Missing, waiting |-> {}]", "THEN [holder |-> Missing, waiting |-> {}, resets |-> s.resets]")
    .replace(
      "ELSE [holder |-> UserFirst(s.waiting), waiting |-> s.waiting \\ {UserFirst(s.waiting)}]",
      "ELSE [holder |-> UserFirst(s.waiting), waiting |-> s.waiting \\ {UserFirst(s.waiting)}, resets |-> s.resets]",
    );
  it("a model TLC cannot finish in the time limit leaves the guard Inconclusive", async () => {
    // Only the model's run is to reach the limit, not the runs that read the file and evaluate the cases.
    const { ran, seconds } = await withinLimit(
      (limit) => ({ [A]: ENDLESS, [B]: null, [PROOF_B_FILE]: null, [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limit}`) }),
      /TLC was stopped after \d+ seconds? while it (read the file|evaluated the cases)/,
    );
    assert.equal(lineOf(ran.lines, "  On the model:"), `  On the model: not checked — TLC was stopped after ${seconds} seconds`);
    untested(ran, "the model was not checked");
    assert.deepEqual(under(ran.lines, "  Result:")[0], `    a timeout: TLC was stopped after ${seconds} seconds while it checked the model`);
    assert.equal(lineOf(ran.lines, "    limits:"), `    limits: ${seconds} seconds for each run of a tool and each command`);
  });

  it("a rule broken on a model whose steps TLC cannot list in the time limit stays the result, and the code is not validated", async () => {
    const broken = swap(ENDLESS, "granted |-> s.holder = Missing,", 'granted |-> s.holder = Missing \\/ (e.who = "cy" /\\ s.holder = "bob"),');
    // Where a permitted case fails too, the proofs name that case, and the code and the kept fault still the stopped listing.
    const variants = [
      { stated: "holder: bob", proofs: "the rule is broken on the model" },
      { stated: "holder: cy", proofs: "the check of cases without the code failed" },
    ];
    for (const { stated, proofs } of variants) {
      const { ran, seconds } = await withinLimit(
        (limit) => ({
          [A]: broken, [B]: null, [PROOF_B_FILE]: null,
          [GUARD_FILE]: swap(swap(GUARD_YAML, "effect: { holder: bob, queue: 1 }", `effect: { ${stated}, queue: 1 }`), "seconds: 60", `seconds: ${limit}`),
        }),
        /TLC was stopped after \d+ seconds? while it (read the file|evaluated the cases)|not checked — TLC was stopped/,
      );
      const why = `TLC was stopped after ${seconds} seconds while it listed the model's steps`;
      assert.match(lineOf(ran.lines, "  On the model:"), /^  On the model: Rule broken on the model — /);
      untested(ran, why, "Rule broken on the model");
      assert.ok(under(ran.lines, "  Result:").includes(`    a timeout: ${why}`), ran.stdout);
      assert.equal(lineOf(ran.lines, "  Proofs:"), `  Proofs: not checked — ${proofs}`);
    }
  });

  it("where the run of TLC that judges the code's records is stopped, every record of that run is counted as not judged", async () => {
    // The rule takes without end to say whether a refused take that moves the lock is
    // forbidden. No case and no step of the model asks that; the code does, where cy
    // takes the lock bob holds, which no case reaches.
    const slow = swap(
      TRANSLATION_A,
      "Shall(s, e, f) == ~f.granted /\\ f.holder = s.holder /\\ e.who \\in f.waiting",
      "Shall(s, e, f) ==\n  IF ~f.granted /\\ f.holder # s.holder\n  THEN \\A x \\in SUBSET (1..40) : x # {41}\n  ELSE ~f.granted /\\ f.holder = s.holder /\\ e.who \\in f.waiting",
    );
    const moves = swap(
      CODE,
      "  if (lock.holder === null) {",
      '  if (lock.holder === "bob" && who === "cy") {\n    lock.waiting.push(who);\n    lock.holder = who;\n    return false;\n  }\n  if (lock.holder === null) {',
    );
    // Only the judging runs are to reach the limit: the one for the project's code, and
    // the one for the kept fault's copy.
    const { ran, seconds } = await withinLimit(
      (limit) => ({ [A]: slow, [B]: null, [PROOF_B_FILE]: null, [SRC]: moves, [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limit}`) }),
      /TLC was stopped after \d+ seconds? while it (read the file|evaluated the cases)|not checked — TLC was stopped|a timeout: not done after/,
    );
    // One run of TLC walks every sequence: stopped there, no record of it is judged. The
    // cases' stated fields are Spex's to compare, and went as stated.
    assert.deepEqual(
      [lineOf(ran.lines, "  On the code:"), ...under(ran.lines, "  On the code:")],
      [
        "  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 0 gave the model's effect, 0 an effect the rule forbids, 0 another effect, 0 not reached, 52 not judged",
        "    the 2 permitted cases went as their steps state",
        "    156 records in 55 sequences: 0 matched, 156 not judged; the rule applied at 0; they reached 0 of the model's 52 steps",
      ],
      ran.stdout,
    );
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive", "no higher row was found without them");
    assert.deepEqual(under(ran.lines, "  Result:")[0], `    a timeout: TLC was stopped after ${seconds} seconds while it judged the records`);
    assert.equal(
      lineOf(ran.lines, "  Kept fault"),
      `  Kept fault grants-twice: not caught — TLC was stopped after ${seconds} seconds while it judged the records`,
    );
    assert.equal(ran.lines.at(-1), `  Does not pass — only one translation; the result is Inconclusive; kept fault grants-twice not caught; ${NOT_REPRODUCED_REASON}`);
    assert.equal(ran.code, 1);
  });

  it("a timeout after the module finished leaves all its sequences standing", async () => {
    const { ran, seconds } = await withinLimit(
      (limit) => ({ [MODULE]: SLOW_EXIT, [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limit}`) }),
      /TLC was stopped after/,
    );
    assert.equal(lineOf(ran.lines, "  On the code:"), CODE_OK, ran.stdout);
    assert.deepEqual(under(ran.lines, "  On the code:"), [CASES_ON_CODE, RECORDS_OK]);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
    assert.equal(under(ran.lines, "  Result:")[0], `    a timeout: not done after ${seconds} seconds`);
    assert.equal(ran.lines.at(-1), "  Does not pass — the result is Inconclusive");
    assert.equal(ran.code, 1);
  });

  it("a command that does not end in the time limit is a timeout", async () => {
    // Only the command is to reach the limit, no run of TLC; the command
    // is run again for the kept fault's copy.
    const { ran: slow, seconds } = await withinLimit(
      (limit) => ({
        [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, -e, "setTimeout(() => {}, 600000)"]\n`,
        [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limit}`),
      }),
      /TLC was stopped after/,
    );
    assert.equal(lineOf(slow.lines, "  On the code:"), "  On the code: not validated");
    assert.deepEqual(under(slow.lines, "  Result:")[0], `    a timeout: not done after ${seconds} seconds`);
    assert.equal(lineOf(slow.lines, "  Kept fault"), `  Kept fault grants-twice: not caught — a timeout: not done after ${seconds} seconds`);
  });
});
