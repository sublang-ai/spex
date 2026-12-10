// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-69), DR-258: what an agent's command that
 * brings the guard in step did to what lies beyond its guard: a second
 * guard's rule, approval record and kept fault, a second guard that
 * cannot be read, a change outside the agent's revision, and code the
 * agent committed and restored in the working folder alone.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { B, CLI, GUARD, PASSED, SRC, lineOf, useFixture, write } from "./guards-fixture.test.js";
import { fourLines } from "./guards-since-fixture.test.js";
import {
  NOT_FIT,
  OTHER,
  OTHER_APPROVAL,
  OTHER_FAULT_FILE,
  OTHER_GUARD_FILE,
  OTHER_SPEC_FILE,
  SECOND,
  changedSinceBase,
  standIn,
  withAgent,
} from "./guards-agent-fixture.test.js";

useFixture();

/** The stand-in's code that adds a comment line to translation b and
 * commits it. */
const COMMIT_B = `write(${JSON.stringify(B)}, read(${JSON.stringify(B)}).replace("EXTENDS Declaration\\n", "EXTENDS Declaration\\n\\\\* A comment.\\n"));
commit([${JSON.stringify(B)}], "b");`;

describe("spex verify --since with an agent: what lies beyond the guard (guards-69)", { concurrency: 2 }, () => {
  it("another guard's rule changed and approved by the agent keeps this guard from passing", async () => {
    const dir = await changedSinceBase([SRC], SECOND);
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1", GUARD],
      standIn(`write(${JSON.stringify(OTHER_SPEC_FILE)}, read(${JSON.stringify(OTHER_SPEC_FILE)}).replace("granted to that user", "given to that user"));
execFileSync(process.execPath, [${JSON.stringify(CLI)}, "approve", ${JSON.stringify(OTHER)}], { stdio: "ignore" });
commit([${JSON.stringify(OTHER_SPEC_FILE)}, ${JSON.stringify(OTHER_APPROVAL)}], "the other rule");`),
    );
    assert.deepEqual(
      ran.lines.slice(3, 7),
      ["  Revised by the agent:", `    ${OTHER_APPROVAL}`, `    ${OTHER_SPEC_FILE}`, "  Approval: approved"],
      ran.stdout,
    );
    assert.equal(ran.lines.at(-1), `  Does not pass — the agent changed what a person approves: ${OTHER_APPROVAL}`);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${OTHER_APPROVAL}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a second guard that cannot be read makes the run not fit to publish", async () => {
    const dir = await changedSinceBase([SRC], SECOND, {
      base: (folder) => write(folder, OTHER_GUARD_FILE, "format: 1\ncases: [\n"),
    });
    const ran = await withAgent(dir, ["--since", "HEAD~1", GUARD], standIn(COMMIT_B));
    assert.deepEqual(ran.lines.slice(3, 5), ["  Revised by the agent:", `    ${B}`], ran.stdout);
    fourLines(ran.lines);
    assert.deepEqual(ran.after, [`Not fit to publish: guard ${OTHER} could not be read`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a comment added to another guard's kept fault leaves the guard not checked further", async () => {
    const dir = await changedSinceBase([SRC], SECOND);
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1", GUARD],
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

  it("a tracked file changed before the run and not committed makes the run not fit to publish", async () => {
    const outside = "notes.md";
    const dir = await changedSinceBase([SRC], { [outside]: "Notes.\n" });
    write(dir, outside, "Notes, changed.\n");
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(COMMIT_B));
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.equal(ran.lines.at(-1), "  Does not pass — brought in step: run again on the committed revision");
    assert.deepEqual(ran.after, [`Not fit to publish: changed outside the agent's revision, not committed: ${outside}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("code committed and restored in the working folder alone counts as changed", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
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
