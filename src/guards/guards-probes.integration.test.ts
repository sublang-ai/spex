// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244 and DR-252: `spex verify` on the
 * second guard of `guards-probes-fixture.test.ts`, whose binding has
 * probes alone, as it is, with the first binding's module too, under
 * `--output`, and after an edit to its approved probe; and where the
 * tests, not the module, reproduce its forbidden case on the kept
 * fault's copy, or nothing does (guards-71). The fixture's
 * guard, a module alone, is in `guards-pass.integration.test.ts`: its
 * block with the line of counts, and `--output` leaving `records` in
 * `guards-commands.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  ASSUMES,
  CASES_ON_CODE,
  CODE,
  CODE_OK,
  FAULT,
  GETS,
  GUARD_YAML,
  NOT_REPRODUCED,
  NOT_REPRODUCED_REASON,
  PROOFS_CAUSE,
  PROVED,
  RECORDS_OK,
  SPEC_FILE,
  SRC,
  read,
  scratch,
  spex,
  swap,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import {
  BOTH,
  CASES_LINES,
  HELPER,
  PFAULT_FILE,
  PGUARD,
  PGUARD_FILE,
  PROBED,
  PSPEC,
  PROBE,
  PROBES_ASSUME,
  PROBES_CASES,
  PROBE_MJS,
  TESTS,
  TESTS_MJS,
  TEST_ENV,
  caughtAt,
  causes,
  forbiddenCase,
  keptFault,
  leave,
  onCode,
  pblock,
  probesProject,
  probesVerified,
  replay,
  reproducedBy,
  resultLine,
  sequence,
  take,
  verdict,
} from "./guards-probes-fixture.test.js";

useFixture();

describe("spex verify: a binding with probes", { concurrency: 3 }, () => {
  it("probes alone, a test for each permitted case: the tests' records judged, and the guard passes", async () => {
    const ran = await probesVerified();
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole",
        PROBES_CASES,
        // The three tests' 2, 4 and 3 records, each the model's. The rule applies at a
        // take of a held lock: bob's in the first, cy's and bob's in the second. The
        // steps they reach: the free lock's takes of ann and bob and cy, ann's lock taken
        // by bob and by cy, cy waiting and bob taking, ann leaving with two waiting, and
        // bob leaving his lock: 8.
        "    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE);
    // guards-23 — the assumptions of probes, that of the order among them.
    assert.deepEqual(
      ran.lines.filter((line) => line.startsWith("    assumes:") || line.startsWith("             ")),
      [...ASSUMES.slice(0, 5), ...PROBES_ASSUME],
    );
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), "the kept fault is caught at a record of a named sequence");
    // guards-71 — the test that opens the permitted case of the same two takes opens the
    // forbidden case too: on the kept fault's copy it reaches the forbidden effect.
    assert.deepEqual(forbiddenCase(ran.lines), reproducedBy('"a second taker waits" (<pid>.jsonl, seq "1")'));
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated"));
    assert.equal(ran.code, PROVED ? 0 : 1);
  });

  it("a module and probes: the module's line, the cases', the tests', and one count over every record", async () => {
    const ran = await probesVerified(BOTH);
    assert.deepEqual(
      onCode(ran.lines),
      [
        CODE_OK,
        CASES_ON_CODE,
        "    the project's tests ran with the probes on: 3 sequences of records, each whole",
        // The module's 156 records in 55 sequences, and the tests' 9 in 3; the rule applied
        // at 76 and at 3.
        "    165 records in 58 sequences: 165 matched, 0 not judged; the rule applied at 79; they reached 52 of the model's 52 steps",
      ],
      ran.stdout,
    );
    assert.ok(RECORDS_OK.startsWith("    156 records in 55 sequences"), "the module alone makes 156 records in 55 sequences");
    assert.deepEqual(
      ran.lines.filter((line) => line.startsWith("    assumes:") || line.startsWith("             ")),
      [
        ...ASSUMES.slice(0, 5),
        PROBES_ASSUME[0],
        "             the module and the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole",
        ASSUMES[6],
      ],
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Kept fault")), '  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"');
    // The module's sequence of the forbidden case comes first in the copy's order.
    assert.deepEqual(forbiddenCase(ran.lines), reproducedBy(`the module, the forbidden case "${GETS}"`));
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated"));
  });

  it("--output leaves each file of lines byte for byte, a line for each sequence, and runs TLC can make again", async () => {
    const second = sequence("1", "a lock left free", [take("bob", true, "bob", []), leave("bob", null, 0), take("cy", true, "cy", [])]);
    const keep = join(scratch, "keep-probes");
    mkdirSync(keep);
    const ran = await probesVerified(replay({ "4711.jsonl": CASES_LINES, "4712.jsonl": second }), { keep });
    assert.equal(onCode(ran.lines)[0], "  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole", ran.stdout);
    const kept = join(keep, PGUARD);
    for (const lines of ["lines", "lines-grants-twice"]) {
      assert.deepEqual(readdirSync(join(kept, lines)), ["4711.jsonl", "4712.jsonl"], `${lines} holds each file the tests wrote`);
      assert.equal(readFileSync(join(kept, lines, "4711.jsonl"), "utf8"), CASES_LINES, "byte for byte");
      assert.equal(readFileSync(join(kept, lines, "4712.jsonl"), "utf8"), second, "byte for byte");
    }
    const sequences = readFileSync(join(kept, "sequences.txt"), "utf8").split("\n");
    assert.deepEqual(sequences.slice(0, 3), [
      'records 1: "a second taker waits" (4711.jsonl, seq "1"): whole; 2 records, 2 handed to TLC',
      'records 2: "the first waiting user is next" (4711.jsonl, seq "2"): whole; 4 records, 4 handed to TLC',
      'records 3: "a lock left free" (4712.jsonl, seq "1"): whole; 3 records, 3 handed to TLC',
    ]);
    assert.match(sequences[3], /^test command: node test\/replay\.mjs: status 0, \d+\.\d seconds$/);
    assert.deepEqual(sequences.slice(4), [""]);
    assert.ok(existsSync(join(kept, "sequences-grants-twice.txt")));
    assert.ok(!existsSync(join(kept, "judge")), "no folder judge");
    // The last line of command.txt, run in a copy of the run's folder, gives the same lines.
    const records = join(kept, "records");
    assert.ok(existsSync(join(records, "SpexRecords.tla")) && !existsSync(join(kept, "records~2")), "one run of records");
    const again = join(scratch, "records-again");
    cpSync(records, again, { recursive: true });
    rmSync(join(again, "SpexRecords.user"));
    const command = read(again, "command.txt").trimEnd().split("\n").at(-1) as string;
    execFileSync("sh", ["-c", command], { cwd: again, stdio: "ignore", env: { ...process.env, JAVA_TOOL_OPTIONS: "", _JAVA_OPTIONS: "", JDK_JAVA_OPTIONS: "" } });
    assert.equal(read(again, "SpexRecords.user"), read(records, "SpexRecords.user"), "TLC run again from command.txt prints the same lines");
    assert.deepEqual(read(records, "SpexRecords.user").trimEnd().split("\n"), [
      '<<"sequence", 1, <<2, 1, "matched", Missing>>>>',
      '<<"sequence", 2, <<4, 2, "matched", Missing>>>>',
      '<<"sequence", 3, <<3, 0, "matched", Missing>>>>',
    ]);
  });

  it("a probe changed after approval leaves the guard approved, being no input", async () => {
    const dir = await probesProject({}, { approve: false });
    const approved = await spex(dir, ["approve", PGUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    assert.ok(!approved.stdout.includes("  file "), `[guards-14] approve records no file: ${approved.stdout}`);
    assert.ok(!read(dir, `guards/${PGUARD}/approval.json`).includes('"file '), "[guards-14] the record holds no file label");
    write(dir, PROBE, `${PROBE_MJS}// A comment.\n`);
    const ran = await spex(dir, ["verify", PGUARD], { env: TEST_ENV });
    const lines = pblock(ran.stdout);
    assert.equal(lines.find((line) => line.startsWith("  Approval:")), "  Approval: approved", ran.stdout);
    assert.equal(lines.at(-1), PROVED ? "  Passes" : "  Does not pass — the result is Inconclusive", ran.stdout);
    assert.equal(ran.code, PROVED ? 0 : 1);
  });
});

/** A take the tests call and the module does not: the fixture's take
 * under another name. */
const GRAB = `
/** A take the tests call and the module does not. */
export function grab(lock, who) {
  if (lock.holder === null) {
    lock.holder = who;
    return true;
  }
  if (!lock.waiting.includes(who)) lock.waiting.push(who);
  return false;
}
`;

/** The kept fault in that take alone. */
const GRAB_FAULT = `A take of a held lock is granted, where the tests take it.

diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -25,5 +25,5 @@
     return true;
   }
   if (!lock.waiting.includes(who)) lock.waiting.push(who);
-  return false;
+  return true;
 }
`;

/** A request for the lock for several users at once, which takes it
 * for each in turn or, where one would be refused, for none: on the
 * project's code it records no event where a second user asks. */
const CLAIM = `
/** Takes the lock for each user in turn, or for none where a take would be refused. */
export function claim(lock, users) {
  const trial = { holder: lock.holder, waiting: [...lock.waiting] };
  if (!users.every((who) => take(trial, who))) return [];
  return users.map((who) => [who, take(lock, who), { holder: lock.holder, waiting: [...lock.waiting] }]);
}
`;

/** The test the second binding's tests lack where none opens the
 * forbidden case. */
const WAITS_TEST = `test("a second taker waits", (t) => {
  const lock = probed(t);
  assert.equal(lock.take("ann"), true);
  assert.equal(lock.take("bob"), false);
});

`;

describe("spex verify: a forbidden case reproduced through the probes (guards-71)", { concurrency: 3 }, () => {
  it("a second take that the tests call and the module does not, the fault in it alone: the test's sequence reproduces the forbidden case", async () => {
    const ran = await probesVerified({
      ...BOTH,
      [SRC]: `${CODE}${GRAB}`,
      [HELPER]: swap(swap(PROBED, "import { create, leave, take } from", "import { create, grab, leave } from"), "const granted = take(lock, who);", "const granted = grab(lock, who);"),
      [PFAULT_FILE]: GRAB_FAULT,
    });
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), ran.stdout);
    // The module's sequence of the forbidden case comes first, but on this copy it goes as the
    // model does: the test's sequence reproduces the case.
    assert.deepEqual(forbiddenCase(ran.lines), reproducedBy('"a second taker waits" (<pid>.jsonl, seq "1")'));
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated"));
  });

  it("no test that opens the forbidden case, so none that opens the permitted case of the same two takes: no kept fault reproduces it", async () => {
    const ran = await probesVerified({ [TESTS]: swap(TESTS_MJS, WAITS_TEST, "") });
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive", ran.stdout);
    // On the project's code only the permitted cases are looked for.
    assert.deepEqual(causes(ran.lines), [`    a permitted case was not seen on the code: "a second taker waits"`, ...PROOFS_CAUSE]);
    assert.deepEqual(forbiddenCase(ran.lines), [NOT_REPRODUCED]);
    assert.equal(ran.lines.at(-1), verdict("Inconclusive", [NOT_REPRODUCED_REASON]));
    assert.equal(ran.code, 1);
  });

  it("a forbidden case whose opening steps only the kept fault's path records: reproduced there, and nothing said of it on the project's code", async () => {
    // cy takes the free lock and bob takes it: no test opens with cy's take. A test asks for
    // the lock for both at once, which the project's code refuses whole and records nothing;
    // on the kept fault's copy both takes are granted, and recorded.
    const forbidden = "- forbidden — a second taker gets the lock: cy takes the free lock and bob takes it, the lock granted to bob;";
    const ran = await probesVerified({
      [SPEC_FILE]: swap(PSPEC, "- forbidden — a second taker gets the lock: the same two takes, ending with the lock granted;", forbidden),
      [PGUARD_FILE]: swap(swap(GUARD_YAML, "binding: lock\n", "binding: lock-tests\n"), "      - { event: take, params: { who: ann } }\n      - { event: take, params: { who: bob }, effect: { granted: true } }", "      - { event: take, params: { who: cy } }\n      - { event: take, params: { who: bob }, effect: { granted: true } }"),
      [SRC]: `${CODE}${CLAIM}`,
      [HELPER]: swap(
        swap(PROBED, "import { create, leave, take } from", "import { claim, create, leave, take } from"),
        "    leave(who) {",
        '    claim(users) {\n      for (const [who, granted, after] of claim(lock, users)) record(sequence, "take", { who }, { granted, ...after });\n    },\n    leave(who) {',
      ),
      [TESTS]: `${TESTS_MJS}\ntest("a claim for two", (t) => {\n  const lock = probed(t);\n  lock.claim(["cy", "bob"]);\n});\n`,
      [PFAULT_FILE]: FAULT,
    });
    assert.deepEqual(
      onCode(ran.lines),
      [
        "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
        PROBES_CASES,
        // The claim's sequence holds no record on the project's code.
        "    9 records in 4 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps",
      ],
      ran.stdout,
    );
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE, "no cause says anything of the forbidden case on the project's code");
    assert.deepEqual(ran.lines.filter((line) => line.startsWith("    assumes:") || line.startsWith("             ")), [...ASSUMES.slice(0, 5), ...PROBES_ASSUME]);
    assert.ok(PROBES_ASSUME[2].endsWith(", and not that the code met a forbidden case's steps"));
    assert.deepEqual(forbiddenCase(ran.lines), reproducedBy('"a claim for two" (<pid>.jsonl, seq "4")'), "the claim's sequence on the kept fault's copy opens with the case and reaches its forbidden effect");
    assert.equal(ran.lines.at(-1), verdict("Rule proved, code validated"));
  });
});
