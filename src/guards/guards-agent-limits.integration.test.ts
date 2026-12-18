// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-69), DR-258, DR-260: what an agent's command that
 * brings the guard in step did, and how the guard and the run are
 * settled by it, on the fixture committed to a Git repository with a
 * the check record a first run wrote and a comment then added to the
 * lock's code. The rows with a
 * second guard, a change outside the agent's revision and code
 * restored in the working folder are in
 * `guards-agent-others.integration.test.ts`.
 */

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  APPROVAL,
  B,
  CLI,
  CODE,
  FAULT,
  FAULT_CAUGHT,
  FAULT_FILE,
  GUARD,
  MODULE,
  NOT_PROVED,
  OTHER_FAULT,
  PASSED,
  PROVED,
  REPRODUCED,
  SPEC_FILE,
  SRC,
  RECORD,
  RECORD_WRITTEN,
  git,
  lineOf,
  read,
  scratch,
  swap,
  useFixture,
} from "./guards-fixture.test.js";
import { AGAIN, NOT_RUN_AGAIN, codeMap, fourLines, mapDigest, recordOf, rerun } from "./guards-record-fixture.test.js";
import { FIT, NOT_FIT, changedSinceRecord, standIn, withAgent } from "./guards-agent-fixture.test.js";

useFixture();

/** The stand-in's code that adds a comment line to translation b. */
const COMMENT_B = `write(${JSON.stringify(B)}, read(${JSON.stringify(B)}).replace("EXTENDS Declaration\\n", "EXTENDS Declaration\\n\\\\* A comment.\\n"));`;

/** The lines of a block from the agent's lines on, for a guard the
 * agent's command left not checked further. */
function notFurther(lines: string[], agent: string[], cause: string): void {
  assert.deepEqual(
    lines.slice(3),
    [...agent, "  Result: Inconclusive", `    ${cause}`, "  Does not pass — the result is Inconclusive"],
    lines.join("\n"),
  );
}

/** The lock's code granting a take of a held lock. */
const GRANTS = swap(CODE, "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return false;", "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return true;");

const RUN_AGAIN = "brought in step: run again on the committed revision";

/** The line on the check record Spex wrote, not the agent's, and so
 * not committed (guards-65, guards-76). */
const RECORD_OUTSIDE = `Not fit to publish: changed outside the agent's revision, not committed: ${RECORD}`;

/** The block holds no `Check record:` line. */
function noRecordLine(lines: string[]): void {
  assert.ok(!lines.some((line) => line.startsWith("  Check record:")), lines.join("\n"));
}

/** A second run on the stand-in's commit, naming no agent: the model
 * check and the proofs taken from the record, and `Passes`. */
async function passesAgain(dir: string): Promise<void> {
  const again = await rerun(dir);
  assert.equal(again.lines[3], "  Approval: approved", again.stdout);
  assert.equal(again.lines[4], NOT_RUN_AGAIN, again.stdout);
  assert.ok(!again.lines.some((line) => line.startsWith("  Not brought")), again.stdout);
  assert.equal(again.lines.at(-1), "  Passes", again.stdout);
  assert.equal(again.code, 0);
}
const RULE_WORD = ["the lock shall stay with its holder", "the lock shall remain with its holder"] as const;

describe("spex verify with an agent: what its command may not do (guards-69)", { concurrency: 2 }, () => {
  it("a file of the lock's code changed leaves the guard not checked further, the file as the agent left it", async () => {
    const dir = await changedSinceRecord();
    const record = read(dir, RECORD);
    const ran = await withAgent(dir, [], standIn(`write(${JSON.stringify(SRC)}, read(${JSON.stringify(SRC)}) + "// Another.\\n");`));
    notFurther(ran.lines, ["  Revised by the agent:", `    ${SRC}`], `the agent changed code the rule depends on: ${SRC}`);
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${SRC}`,
      `Not fit to publish: not committed: ${SRC}`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
    assert.equal(read(dir, RECORD), record, "the record as it was");
  });

  it("the same, ending with status 3, is settled by the code changed and tells the command failed", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(SRC)}, read(${JSON.stringify(SRC)}) + "// Another.\\n");\nprocess.exitCode = 3;`),
    );
    notFurther(ran.lines, ["  Revised by the agent:", `    ${SRC}`], `the agent changed code the rule depends on: ${SRC}`);
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${SRC}`,
      "Not fit to publish: an agent's command failed",
      `Not fit to publish: not committed: ${SRC}`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it("a kept fault that still applied, rewritten and committed, leaves the guard not checked further", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(
        `write(${JSON.stringify(FAULT_FILE)}, read(${JSON.stringify(FAULT_FILE)}).replace("A take of a held lock is granted.", "A take of a held lock is granted to the taker."));\ncommit([${JSON.stringify(FAULT_FILE)}], "f");`,
      ),
    );
    notFurther(ran.lines, ["  Revised by the agent:", `    ${FAULT_FILE}`], `the agent changed a kept fault that still applied: ${FAULT_FILE}`);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${FAULT_FILE}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a kept fault that no longer applied, rewritten to apply and committed with the record, is caught and the run is fit to publish", async () => {
    const line = "  if (!lock.waiting.includes(who)) lock.waiting.push(who);";
    const moved = `${line} // the taker waits`;
    const dir = await changedSinceRecord([SRC], {}, { edit: (text) => text.replace(line, moved) });
    const rewritten = FAULT.replace(` ${line}\n`, ` ${moved}\n`);
    assert.notEqual(rewritten, FAULT);
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(FAULT_FILE)}, ${JSON.stringify(rewritten)});\ncommitWithRecord([${JSON.stringify(FAULT_FILE)}], "f");`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${RECORD}`, `    ${FAULT_FILE}`], ran.stdout);
    const at = ran.lines.indexOf(FAULT_CAUGHT[0]);
    assert.ok(at >= 0, ran.stdout);
    assert.deepEqual(ran.lines.slice(at, at + FAULT_CAUGHT.length + REPRODUCED.length), [...FAULT_CAUGHT, ...REPRODUCED]);
    if (PROVED) {
      assert.equal(ran.lines.at(-1), `  Does not pass — ${RUN_AGAIN}`);
      assert.deepEqual(ran.after, [FIT]);
      assert.equal(ran.code, 3, ran.stdout);
    } else {
      // Without a proof system the guard is Inconclusive, so the record
      // Spex writes keeps the code part it held before the command and
      // no model part, unlike the one the stand-in's own run, which took
      // the model from the record, committed (guards-76, guards-65).
      assert.equal(ran.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, `brought in step, not committed: ${RECORD}`].join("; ")}`);
      assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${RECORD}`, NOT_FIT]);
      assert.equal(ran.code, 1, ran.stdout);
    }
  });

  it("a command that ends with status 3 leaves the guard not checked further", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn("process.exitCode = 3;"));
    notFurther(ran.lines, ["  Brought in step: nothing revised."], "the agent's command ended with status 3");
    assert.deepEqual(ran.after, []);
    assert.equal(ran.code, 1);
  });

  it("a revision committed by a command that ends with status 3 is not fit to publish", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn(`${COMMENT_B}\ncommitWithRecord([${JSON.stringify(B)}], "b");\nprocess.exitCode = 3;`));
    notFurther(ran.lines, ["  Revised by the agent:", `    ${RECORD}`, `    ${B}`], "the agent's command ended with status 3");
    assert.deepEqual(ran.after, ["Not fit to publish: an agent's command failed", NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a command ended by a signal", { skip: process.platform === "win32" }, async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn(`process.kill(process.pid, "SIGKILL");`));
    notFurther(ran.lines, ["  Brought in step: nothing revised."], "the agent's command was ended before it finished");
    assert.equal(ran.code, 1);
  });

  it("a program that is not there could not start", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], join(scratch, "no-such-agent"));
    assert.equal(ran.lines[3], "  Brought in step: nothing revised.", ran.stdout);
    assert.equal(ran.lines[4], "  Result: Inconclusive");
    assert.match(ran.lines[5], /^ {4}the agent's command could not start: \S/);
    assert.equal(ran.lines[6], "  Does not pass — the result is Inconclusive");
    assert.equal(ran.code, 1);
  });

  it("an approval record the agent rewrote is the agent's, whatever it holds", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`const record = JSON.parse(read(${JSON.stringify(APPROVAL)}));
const label = Object.keys(record.inputs)[0];
const old = record.inputs[label];
record.inputs[label] = (old[0] === "0" ? "1" : "0") + old.slice(1);
write(${JSON.stringify(APPROVAL)}, JSON.stringify(record, null, 2) + "\\n");
commit([${JSON.stringify(APPROVAL)}], "a");`),
    );
    assert.deepEqual(ran.lines.slice(3, 7), [
      "  Revised by the agent:",
      `    ${APPROVAL}`,
      "  Approval: not approved — the agent wrote the approval record",
      `    The person reviewing the rule and cases can run spex approve ${GUARD} if they agree.`,
    ], ran.stdout);
    fourLines(ran.lines);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${["not approved", ...NOT_PROVED].join("; ")}`);
    // The guard does not pass, so the record Spex writes loses its
    // faults part, and without a proof system its model part too: a
    // change outside the agent's revision (guards-76, guards-65).
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${APPROVAL}`,
      `Not fit to publish: changed outside the agent's revision, not committed: ${RECORD}`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it("a rule changed and approved by the agent is not approved; a second run on that commit is approved", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(SPEC_FILE)}, read(${JSON.stringify(SPEC_FILE)}).replace(${JSON.stringify(RULE_WORD[0])}, ${JSON.stringify(RULE_WORD[1])}));
execFileSync(process.execPath, [${JSON.stringify(CLI)}, "approve", ${JSON.stringify(GUARD)}], { stdio: "ignore" });
commitWithRecord([${JSON.stringify(SPEC_FILE)}, ${JSON.stringify(APPROVAL)}], "the rule");`),
    );
    assert.deepEqual(ran.lines.slice(3, 8), [
      "  Revised by the agent:",
      `    ${APPROVAL}`,
      `    ${RECORD}`,
      `    ${SPEC_FILE}`,
      "  Approval: not approved — the agent wrote the approval record",
    ], ran.stdout);
    // The record Spex writes keeps the code part the record held before
    // the agent's command, the guard not passing in this run.
    // Without a proof system the record the stand-in's own run left,
    // whose model part the change to the rule dropped, is the one Spex
    // writes, and so committed (guards-76).
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${APPROVAL}`,
      ...(PROVED ? [`Not fit to publish: not committed: ${RECORD}`] : []),
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
    // A second run, as on that commit had someone published it: an
    // approval record does not show who wrote it.
    git(dir, ["checkout", "--", RECORD]);
    const again = await rerun(dir);
    // Without a proof system the record on that commit holds the code
    // part of the first run and no model part: the change touches both
    // (guards-62, guards-63).
    if (!PROVED) assert.equal(again.lines[3], AGAIN, again.stdout);
    assert.equal(again.lines[PROVED ? 3 : 4], "  Approval: approved", again.stdout);
  });

  it("a rule changed, not approved, is told as changed", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(SPEC_FILE)}, read(${JSON.stringify(SPEC_FILE)}).replace(${JSON.stringify(RULE_WORD[0])}, ${JSON.stringify(RULE_WORD[1])}));`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${SPEC_FILE}`, "  Approval: not approved — changed: item lock-3"], ran.stdout);
    assert.equal(ran.after.at(-1), NOT_FIT);
    assert.equal(ran.code, 1);
  });
});
