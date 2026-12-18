// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Guards package (guards-65, guards-69): changes between the end of the
// agent's command and the end of the run.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";
import {
  APPROVAL, B, BINDING_YAML, DECLARATION, FAULT_FILE, GUARD, OTHER_FAULT, OTHER_FAULT_FILE,
  PROVED, RECORD, RESULT_OK, SPEC_FILE, SRC, TRANSLATION_A, block, git, lineOf, spex, swap, useFixture,
} from "./guards-fixture.test.js";
import { COMMENTED_B, FIT, NOT_FIT, OTHER, SECOND, changedSinceRecord, standIn } from "./guards-agent-fixture.test.js";

useFixture();

// The second fixture normally reuses the first rule's translation.
// Give it its own rule so its cases reach validation after an early stop.
const gate = swap(
  TRANSLATION_A,
  "While(s, e) == s.holder # Missing /\\ s.holder # e.who\nShall(s, e, f) == ~f.granted /\\ f.holder = s.holder /\\ e.who \\in f.waiting",
  "While(s, e) == s.holder = Missing\nShall(s, e, f) == f.granted",
);

// Trigger a second writer from the kept fault's copy, after the agent
// has recorded how it left the project. Neither the first verify nor
// one run by the agent itself can trigger it. No timing assumptions.
async function afterReturn(command: string, late: string, options: { second?: "checked" | "unselected"; ignored?: string } = {}) {
  const { second, ignored } = options;
  const agent = standIn(command);
  const writer = standIn(late);
  const js = `const fs = require("node:fs");
const notes = ${JSON.stringify(agent.notes)};
const text = fs.existsSync(notes) ? fs.readFileSync(notes, "utf8") : "";
if (text.includes('"left":') && !fs.existsSync(${JSON.stringify(writer.notes)})) {
  if (fs.existsSync(notes + ".armed")) {
    require("node:child_process").execFileSync(process.execPath, [${JSON.stringify(writer.program)}], {
      cwd: JSON.parse(text.split("\\n")[0]).given.cwd, input: ""
    });
  } else fs.writeFileSync(notes + ".armed", "");
}`;
  const dir = await changedSinceRecord([SRC], {
    ...(second ? { ...SECOND, [`guards/${OTHER}/translations/a.tla`]: gate } : {}),
    ...(ignored ? { ".gitignore": `/${ignored}\n` } : {}),
    [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`,
  });
  if (ignored) {
    assert.equal(git(dir, ["ls-files", "--", ignored]), "");
    assert.equal(git(dir, ["check-ignore", "--", ignored]).trim(), ignored);
  }
  const names = second === "checked" ? [GUARD, OTHER] : [GUARD];
  const ran = await spex(dir, ["verify", "--revise", ...names], { env: { SPEX_AGENT: agent.command } });
  assert.ok(existsSync(writer.notes), ran.stdout + ran.stderr);
  assert.equal(ran.stderr, "", ran.stdout);
  return { ...ran, dir, lines: block(ran.stdout), all: ran.stdout.trimEnd().split("\n") };
}

const changeItem = `write("${SPEC_FILE}", read("${SPEC_FILE}").replace("who comes first", "who stands first"));`;
const changeApproval = `write("${APPROVAL}", read("${APPROVAL}") + "\\n");`;
const commitCode = `write("${SRC}", read("${SRC}") + "// Late.\\n"); commit(["${SRC}"], "late");`;

describe("spex verify with an agent: late revisions (guards-65)", { concurrency: 2 }, () => {
  for (const [path, edit] of [[APPROVAL, changeApproval], [SRC, commitCode]]) {
    it(`a late revision to ${path} counts against the otherwise unchanged guard (guards-69)`, async () => {
      const ran = await afterReturn("", edit);
      assert.deepEqual(ran.lines.slice(3, 5), ["  Revised by the agent:", `    ${path}`], ran.stdout);
      assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
      const reason = path === SRC ? "brought in step: run again on the committed revision" : `brought in step, not committed: ${path}`;
      assert.ok(ran.lines.at(-1)?.endsWith(reason), ran.stdout);
      assert.ok(ran.all.includes("0 of 1 guards pass."), ran.stdout);
      assert.ok(ran.all.includes(`Not fit to publish: an agent changed what it may not: ${path}`), ran.stdout);
      if (path === APPROVAL) assert.ok(ran.all.includes(`Not fit to publish: not committed: ${path}`), ran.stdout);
      assert.equal(ran.all.at(-1), NOT_FIT);
      assert.equal(ran.code, 1);
    });
  }

  for (const [what, path, edit] of [
    ["a cited item", SPEC_FILE, changeItem],
    ["an approval record", APPROVAL, changeApproval],
    ["the package intent", SPEC_FILE, `write("${SPEC_FILE}", read("${SPEC_FILE}").replace("This package defines", "This package also defines"));`],
  ]) {
    it(`a late change to ${what} counts even in an ignored file (guards-69)`, async () => {
      const ran = await afterReturn("", edit, { ignored: path });
      assert.deepEqual(ran.lines.slice(3, 5), ["  Revised by the agent:", `    ${path}`], ran.stdout);
      assert.ok(ran.lines.at(-1)?.endsWith(`brought in step, not committed: ${path}`), ran.stdout);
      assert.ok(ran.all.includes("0 of 1 guards pass."), ran.stdout);
      const prohibited = ran.all.filter((line) => line.startsWith("Not fit to publish: an agent changed"));
      assert.deepEqual(prohibited, what === "the package intent" ? [] : [`Not fit to publish: an agent changed what it may not: ${path}`]);
      assert.ok(ran.all.includes(`Not fit to publish: not committed: ${path}`), ran.stdout);
      assert.equal(ran.all.at(-1), NOT_FIT);
      assert.equal(ran.code, 1);
    });
  }

  it("a late path joins the block even when the command failed (guards-69)", async () => {
    const ran = await afterReturn("process.exitCode = 3;", changeApproval, { second: "checked" });
    assert.deepEqual(ran.lines.slice(3, 7), [
      "  Revised by the agent:", `    ${APPROVAL}`, "  Result: Inconclusive", "    the agent's command ended with status 3",
    ], ran.stdout);
    assert.ok(ran.all.includes(`Not fit to publish: an agent changed what it may not: ${APPROVAL}`), ran.stdout);
    assert.equal(ran.code, 1);
  });

  const revision = `write("${B}", ${JSON.stringify(COMMENTED_B)}); commitWithRecord(["${B}"], "b");`;

  it("a late commit of another guard's check record prevents publication (guards-69)", async () => {
    const record = `guards/${OTHER}/checked.json`;
    const ran = await afterReturn(revision, `write("${record}", read("${RECORD}")); commit(["${record}"], "other");`, { second: "unselected" });
    assert.equal(git(ran.dir, ["status", "--porcelain"]), "");
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${record}`, `    ${RECORD}`, `    ${B}`], ran.stdout);
    assert.deepEqual(ran.all.slice(-2), [`Not fit to publish: an agent changed what it may not: ${record}`, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a new fault of the agent's own guard is allowed even when committed late (guards-69)", async () => {
    const fault = OTHER_FAULT_FILE;
    const ran = await afterReturn(revision, `write("${fault}", ${JSON.stringify(OTHER_FAULT)}); commit(["${fault}"], "fault");`);
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    ${RECORD}`, `    ${fault}`, `    ${B}`], ran.stdout);
    assert.ok(!ran.all.some((line) => line.startsWith("Not fit to publish: an agent changed")), ran.stdout);
    if (PROVED) {
      // The record the agent committed holds a faults part earned
      // without the late fault, so the run writes another and the
      // commit is not the one to publish (guards-76).
      assert.deepEqual(ran.all.filter((line) => line.startsWith("Not fit to publish:")), [
        `Not fit to publish: not committed: ${RECORD}`,
      ], ran.stdout);
      assert.ok(ran.lines.includes(`  Check record: written, commit ${RECORD}`), ran.stdout);
      assert.equal(ran.code, 1);
    } else {
      // Without a proof system the record the agent committed holds the
      // code part alone, which the late fault leaves true: the run writes
      // no other (guards-76).
      assert.ok(!ran.lines.some((line) => line.startsWith("  Check record:")), ran.stdout);
      assert.deepEqual(ran.all.filter((line) => line.startsWith("Not fit to publish:")), [], ran.stdout);
      assert.equal(ran.code, 3, ran.stdout);
    }
  });

  // The approval path sorts first in both runs. It wins only when the
  // earlier command's change is in the same row (guards-26).
  for (const { path, command, winner } of [
    { path: SPEC_FILE, command: `${changeItem} commit(["${SPEC_FILE}"], "item");`, winner: APPROVAL },
    { path: SRC, command: commitCode, winner: SRC },
  ]) {
    it(`a late approval edit after changing ${path} names only ${winner} as prohibited (guards-69)`, async () => {
      const ran = await afterReturn(command, changeApproval, path === SRC ? { second: "checked" } : {});
      assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${APPROVAL}`, `    ${path}`], ran.stdout);
      assert.deepEqual(ran.all.filter((line) => line.startsWith("Not fit to publish: an agent changed")), [
        `Not fit to publish: an agent changed what it may not: ${winner}`,
      ], ran.stdout);
      assert.equal(ran.code, 1);
    });
  }

  it("a late code change takes priority for publication alone (guards-69)", async () => {
    const immediate = `write("${FAULT_FILE}", "Changed.\\n" + read("${FAULT_FILE}"));
commit(["${FAULT_FILE}"], "changed"); process.exitCode = 3;`;
    const ran = await afterReturn(immediate, commitCode, { second: "checked" });
    assert.deepEqual(ran.lines.slice(3, 8), [
      "  Revised by the agent:", `    ${FAULT_FILE}`, `    ${SRC}`, "  Result: Inconclusive",
      `    the agent changed a kept fault that still applied: ${FAULT_FILE}`,
    ], ran.stdout);
    assert.deepEqual(ran.all.filter((line) => line.startsWith("Not fit to publish:")), [
      `Not fit to publish: an agent changed what it may not: ${SRC}`,
      "Not fit to publish: an agent's command failed",
    ], ran.stdout);
    assert.equal(ran.code, 1);
  });
});
