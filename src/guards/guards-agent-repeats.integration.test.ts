// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Guards-17. A second mention of a guard cannot check an agent's
// revision as if it were a new run.

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { B, GUARD, GUARD_FILE, NOT_PROVED, project, scratch, spex, useFixture } from "./guards-fixture.test.js";
import {
  COMMENTED_B, FIT, OTHER, OTHER_GUARD_FILE, SECOND, changedSinceRecord, notes, standIn, withAgent,
} from "./guards-agent-fixture.test.js";

useFixture();

it("the first mention decides the order even with --full and --keep (guards-34)", async () => {
  const dir = await project({ ...SECOND, [GUARD_FILE]: "cases: [", [OTHER_GUARD_FILE]: "cases: [" }, { approve: false });
  const ran = await spex(dir, ["verify", "--full", "--keep", join(scratch, "kept"), GUARD, OTHER, OTHER, GUARD]);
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
