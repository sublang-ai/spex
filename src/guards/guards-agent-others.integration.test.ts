// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-69), DR-258, DR-260: what an agent's command that
 * brings the guard in step did to what lies beyond its guard: a second
 * guard's rule, approval record and kept fault, a second guard that
 * cannot be read, a second guard whose agent revised the first one's
 * translation, a change outside the agent's revision, and code the
 * agent committed and restored in the working folder alone.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { B, CLI, GUARD, NOT_PROVED, PROVED, RECORD, RECORD_FORMAT, RESULT_OK, SRC, lineOf, useFixture, write } from "./guards-fixture.test.js";
import { fourLines, mapDigest, modelMap, recordOf, recordText } from "./guards-record-fixture.test.js";
import {
  NOT_FIT,
  OTHER,
  OTHER_APPROVAL,
  OTHER_FAULT_FILE,
  OTHER_GUARD_FILE,
  OTHER_SPEC_FILE,
  SECOND,
  changedSinceRecord,
  notes,
  standIn,
  withAgent,
} from "./guards-agent-fixture.test.js";

useFixture();

/** The stand-in's code that adds a comment line to translation b and
 * commits it. */
const COMMIT_B = `write(${JSON.stringify(B)}, read(${JSON.stringify(B)}).replace("EXTENDS Declaration\\n", "EXTENDS Declaration\\n\\\\* A comment.\\n"));
commit([${JSON.stringify(B)}], "b");`;

/** The same, committed with the check record a `spex verify` the
 * stand-in runs leaves. */
const COMMIT_B_RECORD = COMMIT_B.replace(`commit([${JSON.stringify(B)}], "b");`, `commitWithRecord([${JSON.stringify(B)}], "b");`);

describe("spex verify with an agent: what lies beyond the guard (guards-69)", { concurrency: 2 }, () => {
  it("another guard's rule changed and approved by the agent keeps this guard from passing", async () => {
    const dir = await changedSinceRecord([SRC], SECOND);
    const ran = await withAgent(
      dir,
      [GUARD],
      standIn(`write(${JSON.stringify(OTHER_SPEC_FILE)}, read(${JSON.stringify(OTHER_SPEC_FILE)}).replace("granted to that user", "given to that user"));
execFileSync(process.execPath, [${JSON.stringify(CLI)}, "approve", ${JSON.stringify(OTHER)}], { stdio: "ignore" });
commit([${JSON.stringify(OTHER_SPEC_FILE)}, ${JSON.stringify(OTHER_APPROVAL)}], "the other rule");`),
    );
    assert.deepEqual(
      ran.lines.slice(3, 7),
      ["  Revised by the agent:", `    ${OTHER_APPROVAL}`, `    ${OTHER_SPEC_FILE}`, "  Approval: approved"],
      ran.stdout,
    );
    assert.equal(ran.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, `the agent changed what a person approves: ${OTHER_APPROVAL}`].join("; ")}`);
    // Without a proof system the record Spex writes loses its model part,
    // a change outside the agent's revision (guards-76, guards-65).
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${OTHER_APPROVAL}`,
      // This guard does not pass: the record Spex writes loses its
      // faults part (guards-76).
      `Not fit to publish: changed outside the agent's revision, not committed: ${RECORD}`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it("a second guard that cannot be read makes the run not fit to publish", async () => {
    const dir = await changedSinceRecord([SRC], SECOND, {
      base: (folder) => write(folder, OTHER_GUARD_FILE, "format: 1\ncases: [\n"),
    });
    const ran = await withAgent(dir, [GUARD], standIn(COMMIT_B_RECORD));
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${RECORD}`, `    ${B}`], ran.stdout);
    fourLines(ran.lines);
    assert.deepEqual(ran.after, [`Not fit to publish: guard ${OTHER} could not be read`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a comment added to another guard's kept fault leaves the guard not checked further", async () => {
    const dir = await changedSinceRecord([SRC], SECOND);
    const ran = await withAgent(
      dir,
      [GUARD],
      standIn(`write(${JSON.stringify(OTHER_FAULT_FILE)}, "A comment.\\n" + read(${JSON.stringify(OTHER_FAULT_FILE)}));
commit([${JSON.stringify(OTHER_FAULT_FILE)}], "f");`),
    );
    assert.deepEqual(ran.lines.slice(3), [
      "  Revised by the agent:",
      `    ${OTHER_FAULT_FILE}`,
      "  Result: Inconclusive",
      `    the agent changed another guard's kept fault: ${OTHER_FAULT_FILE}`,
      "  Does not pass — the result is Inconclusive",
    ], ran.stdout);
    assert.equal(ran.after.at(-1), NOT_FIT);
    assert.equal(ran.code, 1);
  });

  it("another guard's check record changed by the agent leaves the guard not checked further", async () => {
    const other = `guards/${OTHER}/checked.json`;
    const dir = await changedSinceRecord([SRC], SECOND, {
      base: (folder) => write(folder, other, `${JSON.stringify({ code: { sha256: "0".repeat(64) }, format: RECORD_FORMAT }, null, 2)}\n`),
    });
    const ran = await withAgent(
      dir,
      [GUARD],
      standIn(`write(${JSON.stringify(other)}, read(${JSON.stringify(other)}).replace("0000", "1111"));
commit([${JSON.stringify(other)}], "r");`),
    );
    assert.deepEqual(ran.lines.slice(3), [
      "  Revised by the agent:",
      `    ${other}`,
      "  Result: Inconclusive",
      `    the agent changed another guard's check record: ${other}`,
      "  Does not pass — the result is Inconclusive",
    ], ran.stdout);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${other}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a guard whose translation an earlier guard's agent revised takes nothing from its record and calls no agent", async () => {
    // The second guard's record holds the digest of its model files and
    // another code digest, so that its agent is called first.
    const dir = await changedSinceRecord([SRC], SECOND, {
      base: (folder) => {
        const model = recordOf(folder)?.model;
        assert.ok(model !== undefined, "the first run recorded the lock's model");
        write(folder, `guards/${OTHER}/checked.json`, recordText({ code: { sha256: "0".repeat(64) }, format: RECORD_FORMAT, model: { ...model, sha256: mapDigest(modelMap(folder, OTHER)) } }));
      },
    });
    const agent = standIn(COMMIT_B);
    const ran = await withAgent(dir, [], agent);
    const given = notes(agent).given;
    assert.equal(given.length, 1, "the stand-in called once");
    assert.ok(given[0].input.startsWith(`Bring the guard ${OTHER} in step`), given[0].input);
    fourLines(ran.lines);
    assert.ok(!ran.lines.some((line) => line.startsWith("  Not brought in step") || line.startsWith("  Not run again:")), ran.stdout);
  });

  it("a tracked file changed before the run and not committed makes the run not fit to publish", async () => {
    const outside = "notes.md";
    const dir = await changedSinceRecord([SRC], { [outside]: "Notes.\n" });
    write(dir, outside, "Notes, changed.\n");
    const ran = await withAgent(dir, [], standIn(COMMIT_B_RECORD));
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, "brought in step: run again on the committed revision"].join("; ")}`);
    assert.deepEqual(ran.after, [`Not fit to publish: changed outside the agent's revision, not committed: ${outside}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("code committed and restored in the working folder alone counts as changed", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`const old = read(${JSON.stringify(SRC)});
${COMMIT_B.replace(`commit([${JSON.stringify(B)}], "b");`, "")}
write(${JSON.stringify(SRC)}, old + "// Another.\\n");
commit([${JSON.stringify(B)}, ${JSON.stringify(SRC)}], "both");
write(${JSON.stringify(SRC)}, old);`),
    );
    assert.deepEqual(ran.lines.slice(3), [
      "  Revised by the agent:",
      `    ${B}`,
      `    ${SRC}`,
      "  Result: Inconclusive",
      `    the agent changed code the rule depends on: ${SRC}`,
      "  Does not pass — the result is Inconclusive",
    ], ran.stdout);
    assert.equal(ran.after.at(-1), NOT_FIT);
    assert.equal(ran.code, 1);
  });
});
