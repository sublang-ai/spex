// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Guards-17, guards-81. A second mention of a guard cannot check an
// agent's revision as if it were a new run.

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import {
  APPROVAL, B, FAULT_FILE, GUARD, GUARD_FILE, NOT_PROVED, SPEC, SPEC_FILE, SRC, project, read, scratch, spex, swap, useFixture, write,
} from "./guards-fixture.test.js";
import {
  COMMENTED_B, FIT, NOT_FIT, OTHER, OTHER_APPROVAL, OTHER_FAULT_FILE, OTHER_GUARD_FILE, OTHER_SPEC, OTHER_SPEC_FILE, SECOND,
  changedSinceRecord, notes, standIn, withAgent,
} from "./guards-agent-fixture.test.js";

useFixture();

it("the first mention decides the order even with --full and --output (guards-34)", async () => {
  const dir = await project({ ...SECOND, [GUARD_FILE]: "cases: [", [OTHER_GUARD_FILE]: "cases: [" }, { approve: false });
  const ran = await spex(dir, ["verify", "--full", "--output", join(scratch, "kept"), GUARD, OTHER, OTHER, GUARD]);
  assert.equal(ran.stderr, "", ran.stdout);
  assert.deepEqual(ran.stdout.split("\n").filter((line) => line === GUARD || line === OTHER), [GUARD, OTHER], ran.stdout);
  assert.ok(ran.stdout.endsWith("0 of 2 guards pass.\n"), ran.stdout);
  assert.equal(ran.code, 1, ran.stdout);
});

it("a guard named twice has one agent call and one failing block for the committed revision (guards-69)", async () => {
  const dir = await changedSinceRecord();
  const agent = standIn(`write(${JSON.stringify(B)}, ${JSON.stringify(COMMENTED_B)});
commitWithRecord([${JSON.stringify(B)}], "a comment");`);
  const ran = await withAgent(dir, [GUARD, GUARD], agent);
  assert.equal(ran.stderr, "", ran.stdout);
  assert.equal(notes(agent).given.length, 1);
  const headings = ran.stdout.split("\n").filter((line) => line === GUARD || line.startsWith(`${GUARD} — `));
  assert.deepEqual(headings, [`${GUARD} — checks the rule lock-3:`], ran.stdout);
  const reasons = [...NOT_PROVED, "brought in step: run again on the committed revision"];
  assert.equal(ran.lines.at(-1), `  Does not pass — ${reasons.join("; ")}`, ran.stdout);
  assert.ok(ran.stdout.includes("\n0 of 1 guards pass.\n"), ran.stdout);
  assert.deepEqual(ran.after, [FIT]);
  assert.equal(ran.code, 3, ran.stdout);
});

// Each change the agent may not make, committed at its first call
// alone. Without a proof system no block passes whatever the run
// remembers, so these tell a second block that passes only where the
// suite names one.
const REWORDED = swap(SPEC, "stay with its holder", "remain with its holder");
const barred: [what: string, path: string, text: (dir: string) => string][] = [
  ["the code", SRC, (dir) => `${read(dir, SRC)}// Another.\n`],
  ["its kept fault that applied", FAULT_FILE, (dir) => `A comment.\n${read(dir, FAULT_FILE)}`],
  ["another guard's kept fault", OTHER_FAULT_FILE, (dir) => `A comment.\n${read(dir, OTHER_FAULT_FILE)}`],
  ["its rule in the commit alone", SPEC_FILE, () => SPEC],
  ["another guard's rule", OTHER_SPEC_FILE, () => swap(OTHER_SPEC, "granted to that user", "given to that user")],
  ["its approval record, the digests unchanged", APPROVAL, (dir) => `${read(dir, APPROVAL)}\n`],
  ["another guard's approval record", OTHER_APPROVAL, (dir) => `${read(dir, OTHER_APPROVAL)}\n`],
];
for (const [what, path, text] of barred) {
  it(`no block of a guard named twice passes where its agent changed ${what} (guards-69)`, async () => {
    const inCommit = path === SPEC_FILE;
    const dir = await changedSinceRecord([SRC], SECOND, inCommit ? { base: (at) => write(at, SPEC_FILE, REWORDED) } : {});
    if (inCommit) write(dir, SPEC_FILE, SPEC);
    const agent = standIn(`write(${JSON.stringify(path)}, ${JSON.stringify(text(dir))});
if (git(["status", "--porcelain", "--", ${JSON.stringify(path)}])) commit([${JSON.stringify(path)}], "barred");`);
    const ran = await spex(dir, ["verify", "--revise", GUARD, GUARD], { env: { SPEX_AGENT: agent.command } });
    assert.equal(ran.stderr, "", ran.stdout);
    const lines = ran.stdout.trimEnd().split("\n");
    assert.ok(!lines.includes("  Passes"), ran.stdout);
    assert.ok(lines.some((line) => /^0 of \d+ guards pass\.$/.test(line)), ran.stdout);
    assert.ok(lines.includes(`Not fit to publish: an agent changed what it may not: ${path}`), ran.stdout);
    assert.equal(lines.at(-1), NOT_FIT);
    assert.equal(ran.code, 1, ran.stdout);
  });
}
