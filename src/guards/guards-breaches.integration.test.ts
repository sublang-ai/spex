// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CODE, GETS, SPEC_FILE, SRC, TRANSLATION_A, TRANSLATION_B, swap, under, useFixture } from "./guards-fixture.test.js";
import {
  PFAULT_FILE,
  PFILES,
  PGUARD,
  PGUARD_FILE,
  PSPEC,
  TESTS,
  forbiddenCase,
  keptFault,
  nopid,
  onCode,
  probesVerified,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

// Bob already gets a held lock. Every other version changes the order of
// the waiting set, the tests' names and what follows Bob's grant.
const lock = `export const version = "original";
${swap(CODE, "  return false;", `  if (version !== "original") lock.waiting.reverse();
  if (version === "transfer" && who === "bob") lock.holder = who;
  return who === "bob" || (version === "grant" && lock.holder === "bob");`)}`;

function patch(version: string): string {
  return `diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -1,4 +1,4 @@
-export const version = "original";
+export const version = "${version}";
 const ORDER = ["ann", "bob", "cy"];

 export function create() {
`;
}

const tests = `import { test } from "node:test";
import { version } from "../src/lock.mjs";
import { probed } from "./probed.mjs";

function takes(name, users) {
  test(version + " " + name, (t) => {
    const lock = probed(t);
    for (const user of users) lock.take(user);
    if (version !== "original") lock.leave(users[0]);
  });
}

takes("pair", ["ann", "bob"]);
takes("queue", ["ann", "cy", "bob"]);
`;

const pair = [`  Forbidden case "${GETS}": the code as it stands does this`, '    "original pair" (<pid>.jsonl, seq "1")'];

describe("spex verify: violations the code already gives (guards-58)", { concurrency: 2 }, () => {
  it("names both breaches in item order and catches the fault only at the third violation", async () => {
    const ran = await probesVerified({
      [SRC]: lock,
      [PFAULT_FILE]: patch("grant"),
      [TESTS]: `${tests}
takes("reverse", ["bob", "cy"]);
takes("pair again", ["ann", "bob"]);
`,
      [SPEC_FILE]: `${PSPEC.trimEnd()}
- forbidden — bob skips the queue: ann takes, cy waits, then bob takes and gets it.
- forbidden — cy gets bob's lock: bob takes, then cy takes and gets it.
`,
      [PGUARD_FILE]: `${PFILES[PGUARD_FILE]}  - case: cy gets bob's lock
    steps:
      - { event: take, params: { who: bob } }
      - { event: take, params: { who: cy }, effect: { granted: true } }
  - case: bob skips the queue
    steps:
      - { event: take, params: { who: ann } }
      - { event: take, params: { who: cy }, effect: { granted: false } }
      - { event: take, params: { who: bob }, effect: { granted: true } }
`,
    });
    assert.equal(ran.code, 1);
    assert.ok(onCode(ran.lines).includes('    Violated on the code — found at record 2 of the sequence "original pair" (<pid>.jsonl, seq "1")'), ran.stdout);
    assert.deepEqual(keptFault(ran.lines), [
      '  Kept fault grants-twice: caught at record 2 of the sequence "grant reverse" (<pid>.jsonl, seq "3")',
      "    1. take who=bob -> granted=true holder=bob waiting={}",
      "    2. take who=cy",
      "       the model gives granted=false holder=bob waiting={cy}",
      "       the code gave   granted=true holder=bob waiting={cy}",
      "       forbidden by the rule",
    ], ran.stdout);
    const lines = nopid(ran.lines);
    assert.deepEqual(lines.slice(lines.indexOf(pair[0]), -1), [
      ...pair,
      '  Forbidden case "bob skips the queue": the code as it stands does this',
      '    "original queue" (<pid>.jsonl, seq "2")',
      '  Forbidden case "cy gets bob\'s lock": reproduced by kept fault grants-twice',
      '    grants-twice: "grant reverse" (<pid>.jsonl, seq "3")',
    ]);
    assert.equal(lines.at(-1), verdict("Violated on the code"));
  });

  it("compares the full history and the entire forbidden effect, even for a case stating only granted", async () => {
    const ran = await probesVerified({
      [SRC]: lock,
      [PFAULT_FILE]: null,
      [`guards/${PGUARD}/faults/reorder.patch`]: patch("reorder"),
      [`guards/${PGUARD}/faults/earlier.patch`]: patch("earlier"),
      [`guards/${PGUARD}/faults/transfer.patch`]: patch("transfer"),
      [TESTS]: `${tests}
test(version + " reuse", (t) => {
  const lock = probed(t);
  for (let i = 0; i < 11; i++) {
    const who = i === 0 && version === "earlier" ? "cy" : "ann";
    lock.take(who);
    lock.leave(who);
  }
  lock.take("ann");
  lock.take("bob");
});
`,
    });
    const lines = nopid(ran.lines);
    const reorder = "  Kept fault reorder: not caught — every violation on this copy was also found on the code as it stands";
    assert.ok(lines.includes(reorder), ran.stdout);
    assert.deepEqual(under(lines, reorder), []);
    const earlier = '  Kept fault earlier: caught at record 24 of the sequence "earlier reuse" (<pid>.jsonl, seq "3")';
    assert.equal(under(lines, earlier)[0], "    (3 earlier records, each matched)");
    const transfer = '  Kept fault transfer: caught at record 2 of the sequence "transfer pair" (<pid>.jsonl, seq "1")';
    assert.ok(under(lines, transfer).includes("       the code gave   granted=true holder=bob waiting={bob}"));
    assert.deepEqual(forbiddenCase(lines), pair);
    assert.equal(lines.at(-1), verdict("Violated on the code", ["kept fault reorder not caught"]));
    assert.equal(ran.code, 1);
  });

  it("a rule broken on the model alone stays the result where no test goes where the model breaks it", async () => {
    // Both models grant cy the lock bob holds, and no test has cy take it.
    const ran = await probesVerified({
      [`guards/${PGUARD}/translations/a.tla`]: swap(TRANSLATION_A, "granted |-> s.holder = Missing,", 'granted |-> s.holder = Missing \\/ (e.who = "cy" /\\ s.holder = "bob"),'),
      [`guards/${PGUARD}/translations/b.tla`]: swap(TRANSLATION_B, "[granted |-> Holder(s) = Missing,", '[granted |-> Holder(s) = Missing \\/ (e.who = "cy" /\\ Holder(s) = "bob"),'),
    });
    assert.ok(onCode(ran.lines).some((line) => /^    \d+ records in 3 sequences: (\d+) matched, 0 not judged; /.test(line)), ran.stdout);
    assert.ok(ran.lines.includes("  Result: Rule broken on the model"), ran.stdout);
    assert.equal(ran.lines.at(-1), verdict("Rule broken on the model"));
    assert.equal(ran.code, 1);
  });
});
