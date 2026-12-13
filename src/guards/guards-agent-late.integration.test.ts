// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Guards package (guards-65, guards-69): changes between the end of the
// agent's command and the end of the run.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { it } from "node:test";
import { APPROVAL, BINDING_YAML, DECLARATION, GUARD, RESULT_OK, SPEC_FILE, SRC, TRANSLATION_A, block, git, lineOf, spex, swap, useFixture } from "./guards-fixture.test.js";
import { NOT_FIT, OTHER, SECOND, changedSinceRecord, standIn } from "./guards-agent-fixture.test.js";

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
async function afterReturn(command: string, late: string, { nextGuard = false, ignored = "" } = {}) {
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
    ...(nextGuard ? { ...SECOND, [`guards/${OTHER}/translations/a.tla`]: gate } : {}),
    ...(ignored ? { ".gitignore": `/${ignored}\n` } : {}),
    [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`,
  });
  if (ignored) {
    assert.equal(git(dir, ["ls-files", "--", ignored]), "");
    assert.equal(git(dir, ["check-ignore", "--", ignored]).trim(), ignored);
  }
  const names = nextGuard ? [GUARD, OTHER] : [GUARD];
  const ran = await spex(dir, ["verify", ...names], { env: { SPEX_AGENT: agent.command } });
  assert.ok(existsSync(writer.notes), ran.stdout + ran.stderr);
  assert.equal(ran.stderr, "", ran.stdout);
  return { ...ran, lines: block(ran.stdout), all: ran.stdout.trimEnd().split("\n") };
}

const changeApproval = `write("${APPROVAL}", read("${APPROVAL}") + "\\n");`;
const commitCode = `write("${SRC}", read("${SRC}") + "// Late.\\n"); commit(["${SRC}"], "late");`;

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
  ["a cited item", SPEC_FILE, `write("${SPEC_FILE}", read("${SPEC_FILE}").replace("who comes first", "who stands first"));`],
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
  const ran = await afterReturn("process.exitCode = 3;", changeApproval, { nextGuard: true });
  assert.deepEqual(ran.lines.slice(3, 7), [
    "  Revised by the agent:", `    ${APPROVAL}`, "  Result: Inconclusive", "    the agent's command ended with status 3",
  ], ran.stdout);
  assert.ok(ran.all.includes(`Not fit to publish: an agent changed what it may not: ${APPROVAL}`), ran.stdout);
  assert.equal(ran.code, 1);
});
