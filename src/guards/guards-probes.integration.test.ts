// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244 and DR-252: `spex verify` on the
 * second guard of `guards-probes-fixture.test.ts`, whose binding has
 * probes alone, as it is, with the first binding's module too, under
 * `--keep`, and after an edit to its approved probe. The fixture's
 * guard, a module alone, is in `guards-pass.integration.test.ts`: its
 * block with the line of counts, and `--keep` leaving `records` in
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
  CODE_OK,
  PROOFS_CAUSE,
  PROVED,
  RECORDS_OK,
  read,
  scratch,
  spex,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import {
  BOTH,
  CASES_LINES,
  PGUARD,
  PROBE,
  PROBES_ASSUME,
  PROBES_CASES,
  PROBE_MJS,
  TEST_ENV,
  caughtAt,
  causes,
  keptFault,
  leave,
  onCode,
  pblock,
  probesProject,
  probesVerified,
  replay,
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
        "    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 40 steps",
      ],
      ran.stdout,
    );
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Model proved, code tested"));
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE);
    // guards-23 — the assumptions of probes, that of the order among them.
    assert.deepEqual(
      ran.lines.filter((line) => line.startsWith("    assumes:") || line.startsWith("             ")),
      [...ASSUMES.slice(0, 5), ...PROBES_ASSUME],
    );
    assert.deepEqual(keptFault(ran.lines), caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")'), "the kept fault is caught at a record of a named sequence");
    assert.equal(ran.lines.at(-1), verdict("Model proved, code tested"));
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
        // The module's 112 records in 42 sequences, and the tests' 9 in 3; the rule applied
        // at 45 and at 3.
        "    121 records in 45 sequences: 121 matched, 0 not judged; the rule applied at 48; they reached 40 of the model's 40 steps",
      ],
      ran.stdout,
    );
    assert.ok(RECORDS_OK.startsWith("    112 records in 42 sequences"), "the module alone makes 112 records in 42 sequences");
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
    assert.equal(ran.lines.at(-1), verdict("Model proved, code tested"));
  });

  it("--keep leaves each file of lines byte for byte, a line for each sequence, and runs TLC can make again", async () => {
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

  it("a probe changed after approval is named among the changed inputs", async () => {
    const dir = await probesProject({}, { approve: false });
    const approved = await spex(dir, ["approve", PGUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    const also = approved.stdout.split("\n");
    const at = also.indexOf("Also recorded, not printed here:");
    assert.ok(at >= 0 && also.slice(at).includes(`  file ${PROBE}`), `approve lists the probe among the inputs: ${approved.stdout}`);
    write(dir, PROBE, `${PROBE_MJS}// A comment.\n`);
    const ran = await spex(dir, ["verify", PGUARD], { env: TEST_ENV });
    const lines = pblock(ran.stdout);
    assert.equal(lines.find((line) => line.startsWith("  Approval:")), `  Approval: not approved — changed: file ${PROBE}`, ran.stdout);
    assert.equal(lines.at(-1), `  Does not pass — not approved${PROVED ? "" : "; the result is Inconclusive"}`);
    assert.equal(ran.code, 1);
  });
});
