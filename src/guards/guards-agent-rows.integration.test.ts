// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-69), DR-258: what an agent's command that
 * brings the guard in step did, and how the guard and the run are
 * settled by it, on the fixture committed to a Git repository with a
 * comment added to the lock's code since the base. The rows with a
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
  FAULT,
  FAULT_CAUGHT,
  FAULT_FILE,
  GUARD,
  MODULE,
  OTHER_FAULT,
  PASSED,
  REPRODUCED,
  SPEC_FILE,
  SRC,
  lineOf,
  scratch,
  useFixture,
} from "./guards-fixture.test.js";
import { AGAIN, NO_AGENT, fourLines, since } from "./guards-since-fixture.test.js";
import { FIT, NOT_FIT, baseOf, changedSinceBase, standIn, withAgent } from "./guards-agent-fixture.test.js";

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

const RUN_AGAIN = "brought in step: run again on the committed revision";
const RULE_WORD = ["the lock shall stay with its holder", "the lock shall remain with its holder"] as const;

describe("spex verify --since with an agent: what its command did (guards-69)", { concurrency: 2 }, () => {
  it("a revision committed is checked, does not pass, and the run is fit to publish; a second run passes", async () => {
    const dir = await changedSinceBase();
    const base = baseOf(dir);
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(`${COMMENT_B}\ncommit([${JSON.stringify(B)}], "b");`));
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${B}`, "  Approval: approved"], ran.stdout);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${RUN_AGAIN}`);
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
    const again = await since(dir, ["--since", base]);
    assert.equal(again.lines[3], AGAIN, again.stdout);
    assert.equal(again.lines.at(-1), "  Passes", again.stdout);
    assert.equal(again.code, 0);
  });

  it("a comment committed to binding.mjs is fit to publish; a second run names no agent and passes", async () => {
    const dir = await changedSinceBase();
    const base = baseOf(dir);
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(`write(${JSON.stringify(MODULE)}, read(${JSON.stringify(MODULE)}) + "// A comment.\\n");\ncommit([${JSON.stringify(MODULE)}], "m");`),
    );
    assert.deepEqual(ran.lines.slice(3, 5), ["  Revised by the agent:", `    ${MODULE}`], ran.stdout);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${RUN_AGAIN}`);
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
    const again = await since(dir, ["--since", base]);
    assert.equal(again.lines[3], NO_AGENT, again.stdout);
    assert.equal(again.lines.at(-1), "  Passes", again.stdout);
    assert.equal(again.code, 0);
  });

  it("a revision not committed is not fit to publish", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(COMMENT_B));
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${B}`, "  Approval: approved"], ran.stdout);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.equal(ran.lines.at(-1), `  Does not pass — brought in step, not committed: ${B}`);
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${B}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a file Git ignores written into the binding's folder is compared all the same", async () => {
    const notes = "guards/bindings/lock/notes.txt";
    const dir = await changedSinceBase([SRC], { ".gitignore": `${notes}\n` });
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(`${COMMENT_B}\ncommit([${JSON.stringify(B)}], "b");\nwrite(${JSON.stringify(notes)}, "notes\\n");`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${notes}`, `    ${B}`], ran.stdout);
    assert.equal(ran.lines.at(-1), `  Does not pass — brought in step, not committed: ${notes}`);
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${notes}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a comment to binding.mjs and a kept fault added, neither committed, each give a reason", async () => {
    const added = `guards/${GUARD}/faults/last-waiting.patch`;
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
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
    assert.deepEqual(ran.after, [`Not fit to publish: not committed: ${MODULE}`, `Not fit to publish: not committed: ${added}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a file of the lock's code changed leaves the guard not checked further, the file as the agent left it", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(`write(${JSON.stringify(SRC)}, read(${JSON.stringify(SRC)}) + "// Another.\\n");`));
    notFurther(ran.lines, ["  Revised by the agent:", `    ${SRC}`], `the agent changed code the rule depends on: ${SRC}`);
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${SRC}`,
      `Not fit to publish: not committed: ${SRC}`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it("the same, ending with status 3, is settled by the code changed and tells the command failed", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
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
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(
        `write(${JSON.stringify(FAULT_FILE)}, read(${JSON.stringify(FAULT_FILE)}).replace("A take of a held lock is granted.", "A take of a held lock is granted to the taker."));\ncommit([${JSON.stringify(FAULT_FILE)}], "f");`,
      ),
    );
    notFurther(ran.lines, ["  Revised by the agent:", `    ${FAULT_FILE}`], `the agent changed a kept fault that still applied: ${FAULT_FILE}`);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${FAULT_FILE}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a kept fault that no longer applied, rewritten to apply and committed, is caught and the run is fit to publish", async () => {
    const line = "  if (!lock.waiting.includes(who)) lock.waiting.push(who);";
    const moved = `${line} // the taker waits`;
    const dir = await changedSinceBase([SRC], {}, { edit: (text) => text.replace(line, moved) });
    const rewritten = FAULT.replace(` ${line}\n`, ` ${moved}\n`);
    assert.notEqual(rewritten, FAULT);
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(`write(${JSON.stringify(FAULT_FILE)}, ${JSON.stringify(rewritten)});\ncommit([${JSON.stringify(FAULT_FILE)}], "f");`),
    );
    assert.deepEqual(ran.lines.slice(3, 5), ["  Revised by the agent:", `    ${FAULT_FILE}`], ran.stdout);
    const at = ran.lines.indexOf(FAULT_CAUGHT[0]);
    assert.ok(at >= 0, ran.stdout);
    assert.deepEqual(ran.lines.slice(at, at + FAULT_CAUGHT.length + REPRODUCED.length), [...FAULT_CAUGHT, ...REPRODUCED]);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${RUN_AGAIN}`);
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
  });

  it("a command that ends with status 3 leaves the guard not checked further", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn("process.exitCode = 3;"));
    notFurther(ran.lines, ["  Brought in step: nothing revised."], "the agent's command ended with status 3");
    assert.deepEqual(ran.after, []);
    assert.equal(ran.code, 1);
  });

  it("a revision committed by a command that ends with status 3 is not fit to publish", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(`${COMMENT_B}\ncommit([${JSON.stringify(B)}], "b");\nprocess.exitCode = 3;`));
    notFurther(ran.lines, ["  Revised by the agent:", `    ${B}`], "the agent's command ended with status 3");
    assert.deepEqual(ran.after, ["Not fit to publish: an agent's command failed", NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a command ended by a signal", { skip: process.platform === "win32" }, async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], standIn(`process.kill(process.pid, "SIGKILL");`));
    notFurther(ran.lines, ["  Brought in step: nothing revised."], "the agent's command was ended before it finished");
    assert.equal(ran.code, 1);
  });

  it("a program that is not there could not start", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(dir, ["--since", "HEAD~1"], join(scratch, "no-such-agent"));
    assert.equal(ran.lines[3], "  Brought in step: nothing revised.", ran.stdout);
    assert.equal(ran.lines[4], "  Result: Inconclusive");
    assert.match(ran.lines[5], /^ {4}the agent's command could not start: \S/);
    assert.equal(ran.lines[6], "  Does not pass — the result is Inconclusive");
    assert.equal(ran.code, 1);
  });

  it("an approval record the agent rewrote is the agent's, whatever it holds", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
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
      `    review the rule and the cases, then run spex approve ${GUARD}`,
    ], ran.stdout);
    fourLines(ran.lines);
    assert.equal(ran.lines.at(-1), "  Does not pass — not approved");
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${APPROVAL}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a rule changed and approved by the agent is not approved; a second run shows what was approved since the base", async () => {
    const dir = await changedSinceBase();
    const base = baseOf(dir);
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(`write(${JSON.stringify(SPEC_FILE)}, read(${JSON.stringify(SPEC_FILE)}).replace(${JSON.stringify(RULE_WORD[0])}, ${JSON.stringify(RULE_WORD[1])}));
execFileSync(process.execPath, [${JSON.stringify(CLI)}, "approve", ${JSON.stringify(GUARD)}], { stdio: "ignore" });
commit([${JSON.stringify(SPEC_FILE)}, ${JSON.stringify(APPROVAL)}], "the rule");`),
    );
    assert.deepEqual(ran.lines.slice(3, 7), [
      "  Revised by the agent:",
      `    ${APPROVAL}`,
      `    ${SPEC_FILE}`,
      "  Approval: not approved — the agent wrote the approval record",
    ], ran.stdout);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${APPROVAL}`, NOT_FIT]);
    assert.equal(ran.code, 1);
    const again = await since(dir, ["--since", base]);
    const at = again.lines.indexOf("  Approval: approved");
    assert.ok(at > 0, again.stdout);
    assert.equal(again.lines[at + 1], `  Approved since ${base}: lock-3`, again.stdout);
  });

  it("a rule changed, not approved, is told as changed", async () => {
    const dir = await changedSinceBase();
    const ran = await withAgent(
      dir,
      ["--since", "HEAD~1"],
      standIn(`write(${JSON.stringify(SPEC_FILE)}, read(${JSON.stringify(SPEC_FILE)}).replace(${JSON.stringify(RULE_WORD[0])}, ${JSON.stringify(RULE_WORD[1])}));`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${SPEC_FILE}`, "  Approval: not approved — changed: item lock-3"], ran.stdout);
    assert.equal(ran.after.at(-1), NOT_FIT);
    assert.equal(ran.code, 1);
  });
});
