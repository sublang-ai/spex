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
  PROOFS_OK,
  PROVED,
  RESULT_OK,
  REPRODUCED,
  SPEC_FILE,
  SRC,
  RECORD,
  RECORD_WRITTEN,
  commitAll,
  git,
  lineOf,
  read,
  scratch,
  swap,
  useFixture,
} from "./guards-fixture.test.js";
import { AGAIN, FAULTS_NOT_RUN_AGAIN, NOT_RUN_AGAIN, codeMap, fourLines, mapDigest, recheckProofs, recordOf, rerun, saysThenFour } from "./guards-record-fixture.test.js";
import { FIT, NOT_FIT, changedSinceRecord, notes, standIn, withAgent } from "./guards-agent-fixture.test.js";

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

/** A second run on the stand-in's commit, without `--revise`: the
 * model check, the proofs and the kept faults taken from the record,
 * and `Passes`. */
async function passesAgain(dir: string): Promise<void> {
  const again = await rerun(dir);
  assert.equal(again.lines[3], "  Approval: approved", again.stdout);
  assert.equal(again.lines[4], NOT_RUN_AGAIN, again.stdout);
  assert.ok(!again.lines.some((line) => line.startsWith("  Not brought")), again.stdout);
  assert.deepEqual(again.lines.slice(-2), [FAULTS_NOT_RUN_AGAIN, "  Passes"], again.stdout);
  assert.equal(again.code, 0);
}

/** The same second run without a proof system, where the record on the
 * stand-in's commit holds the code part of the first run and no model
 * part: the change touches the code and the model, every step runs, and
 * the guard is Inconclusive (guards-62, guards-63, guards-76). */
async function inconclusiveAgain(dir: string): Promise<void> {
  const again = await rerun(dir);
  saysThenFour(again.lines, AGAIN);
  assert.equal(again.lines[4], "  Approval: approved", again.stdout);
  assert.equal(again.lines.at(-1), `  Does not pass — ${NOT_PROVED.join("; ")}`, again.stdout);
  assert.equal(again.code, 1);
}

/** The last line of a block whose reasons are `reasons`, after the
 * result's own where the run has no proof system. */
function doesNotPass(...reasons: string[]): string {
  return `  Does not pass — ${[...NOT_PROVED, ...reasons].join("; ")}`;
}
const RULE_WORD = ["the lock shall stay with its holder", "the lock shall remain with its holder"] as const;

describe("spex verify with an agent: what its command did (guards-69)", { concurrency: 2 }, () => {
  it("a revision committed with the record is checked, does not pass, and the run is fit to publish; a second run passes", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn(`${COMMENT_B}\ncommitWithRecord([${JSON.stringify(B)}], "b");`));
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${RECORD}`, `    ${B}`, "  Approval: approved"], ran.stdout);
    noRecordLine(ran.lines);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
    assert.equal(ran.lines.at(-1), doesNotPass(RUN_AGAIN));
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
    if (PROVED) await passesAgain(dir);
    else await inconclusiveAgain(dir);
  });

  it("a revision committed without the record: the record Spex writes is not committed, and the run is not fit to publish", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn(`${COMMENT_B}\ncommit([${JSON.stringify(B)}], "b");`));
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${B}`, "  Approval: approved", RECORD_WRITTEN], ran.stdout);
    fourLines(ran.lines);
    assert.equal(ran.lines.at(-1), doesNotPass(RUN_AGAIN));
    assert.deepEqual(ran.after, [RECORD_OUTSIDE, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a code digest the agent forged for code that does not pass is not kept", async () => {
    const dir = await changedSinceRecord([SRC], {}, { edit: () => GRANTS });
    const first = recordOf(dir);
    const forged = mapDigest(codeMap(dir));
    const ran = await withAgent(
      dir,
      [],
      standIn(`const record = JSON.parse(read(${JSON.stringify(RECORD)}));
record.code.sha256 = ${JSON.stringify(forged)};
write(${JSON.stringify(RECORD)}, JSON.stringify(record, null, 2) + "\\n");
commit([${JSON.stringify(RECORD)}], "r");`),
    );
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${RECORD}`, "  Approval: approved", PROVED ? RECORD_WRITTEN : recheckProofs("written")], ran.stdout);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code");
    assert.equal(recordOf(dir)?.code?.sha256, first?.code?.sha256, "the code part of the first run");
    assert.deepEqual(recordOf(dir)?.model, PROVED ? first?.model : undefined, "and its model part, the proofs checked again (guards-17)");
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${RECORD}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("over code that differs from a model the record holds, the model part is kept and a later run calls the agent again", { skip: !PROVED }, async () => {
    const dir = await changedSinceRecord([SRC], {}, { edit: () => swap(CODE, "lock.waiting.shift()", "lock.waiting.pop()") });
    const first = recordOf(dir);
    for (const time of ["first", "second"]) {
      const agent = standIn("");
      const ran = await withAgent(dir, [], agent);
      assert.equal(notes(agent).given.length, 1, `the agent is called once in the ${time} run`);
      assert.equal(ran.lines[3], "  Brought in step: nothing revised.", ran.stdout);
      assert.equal(lineOf(ran.lines, "  Proofs:"), PROOFS_OK, ran.stdout);
      assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Code differs from the model");
      assert.deepEqual(recordOf(dir)?.model, first?.model, "the model part still holds");
      if (time === "first") commitAll(dir, "the record the run left");
    }
  });

  it("a record the agent wrote with one digest changed is the agent's revision, and Spex's own is not committed", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`const record = JSON.parse(read(${JSON.stringify(RECORD)}));
const old = record.model.sha256;
record.model.sha256 = (old[0] === "0" ? "1" : "0") + old.slice(1);
write(${JSON.stringify(RECORD)}, JSON.stringify(record, null, 2) + "\\n");
commit([${JSON.stringify(RECORD)}], "r");`),
    );
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${RECORD}`, "  Approval: approved", PROVED ? RECORD_WRITTEN : recheckProofs("written")], ran.stdout);
    fourLines(ran.lines);
    assert.equal(ran.lines.at(-1), doesNotPass(`brought in step, not committed: ${RECORD}`));
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${RECORD}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a comment committed to binding.mjs with the record is fit to publish; a second run passes", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(MODULE)}, read(${JSON.stringify(MODULE)}) + "// A comment.\\n");\ncommitWithRecord([${JSON.stringify(MODULE)}], "m");`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${MODULE}`, `    ${RECORD}`], ran.stdout);
    fourLines(ran.lines);
    if (PROVED) {
      assert.equal(ran.lines.at(-1), `  Does not pass — ${RUN_AGAIN}`);
      assert.deepEqual(ran.after, [FIT]);
      assert.equal(ran.code, 3, ran.stdout);
    } else {
      // Without a proof system the guard is Inconclusive, so the record
      // Spex writes keeps the code part it held before the command and
      // no model part, unlike the one the stand-in's own run, which took
      // the model from the record, committed (guards-76, guards-65).
      assert.equal(ran.lines.at(-1), doesNotPass(`brought in step, not committed: ${RECORD}`));
      assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${RECORD}`, NOT_FIT]);
      assert.equal(ran.code, 1, ran.stdout);
      // The second run is on the stand-in's commit.
      git(dir, ["checkout", "--", RECORD]);
    }
    await passesAgain(dir);
  });

  it("a revision not committed is not fit to publish", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(dir, [], standIn(COMMENT_B));
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${B}`, "  Approval: approved"], ran.stdout);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
    assert.equal(ran.lines.at(-1), doesNotPass(`brought in step, not committed: ${B}`));
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${B}`, RECORD_OUTSIDE, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a file Git ignores written into the binding's folder is compared all the same", async () => {
    const notes = "guards/bindings/lock/notes.txt";
    const dir = await changedSinceRecord([SRC], { ".gitignore": `${notes}\n` });
    const ran = await withAgent(
      dir,
      [],
      // The file is written before the stand-in's own run, whose record
      // holds it among the kept faults' inputs (guards-75).
      standIn(`${COMMENT_B}\nwrite(${JSON.stringify(notes)}, "notes\\n");\ncommitWithRecord([${JSON.stringify(B)}], "b");`),
    );
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${notes}`, `    ${RECORD}`, `    ${B}`], ran.stdout);
    assert.equal(ran.lines.at(-1), doesNotPass(`brought in step, not committed: ${notes}`));
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${notes}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a comment to binding.mjs and a kept fault added, neither committed, each give a reason", async () => {
    const added = `guards/${GUARD}/faults/last-waiting.patch`;
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(
        `write(${JSON.stringify(MODULE)}, read(${JSON.stringify(MODULE)}) + "// A comment.\\n");\nwrite(${JSON.stringify(added)}, ${JSON.stringify(OTHER_FAULT)});`,
      ),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${MODULE}`, `    ${added}`], ran.stdout);
    assert.ok(ran.lines.some((line) => line.startsWith("  Kept fault grants-twice:")), ran.stdout);
    assert.ok(ran.lines.some((line) => line.startsWith("  Kept fault last-waiting:")), ran.stdout);
    assert.ok(
      (ran.lines.at(-1) as string).endsWith(`; brought in step, not committed: ${MODULE}; brought in step, not committed: ${added}`),
      ran.stdout,
    );
    // The guard does not pass, so the record Spex writes loses its
    // faults part, and without a proof system its model part too: a
    // change outside the agent's revision (guards-76, guards-65).
    assert.deepEqual(ran.after, [
      `Not fit to publish: not committed: ${MODULE}`,
      `Not fit to publish: not committed: ${added}`,
      RECORD_OUTSIDE,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

});
