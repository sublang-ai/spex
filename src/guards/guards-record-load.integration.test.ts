// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { it } from "node:test";
import {
  PASSED, PROOF_B, PROOF_B_FILE, PROVED, SPEC_FILE, lineOf, project, useFixture, write,
} from "./guards-fixture.test.js";
import {
  CHANGED_ITEM, INCOMPLETE_B, REFUSED_B, editAfterRead, fourLines, recordOf, recorded, rerun,
} from "./guards-record-fixture.test.js";

useFixture();

for (const [path, replacement] of [[PROOF_B_FILE, INCOMPLETE_B], [SPEC_FILE, CHANGED_ITEM]]) {
  it(`a full run gives no credit for a change to ${path} during loading (guards-77)`, { skip: !PROVED }, async () => {
    const dir = await project();
    const ran = await editAfterRead(dir, path, replacement, ["--full"]);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.equal(ran.code, 0, ran.stdout);
    assert.ok(recordOf(dir)?.code);
    assert.equal(recordOf(dir)?.model, undefined);
    assert.equal(recordOf(dir)?.faults, undefined, "the record holds only code");
    const next = await rerun(dir);
    fourLines(next.lines, false);
    assert.equal(next.code, 1, next.stdout);
    if (path === PROOF_B_FILE) assert.equal(lineOf(next.lines, "  Proofs:"), REFUSED_B);
    else assert.equal(lineOf(next.lines, "  Approval:"), "  Approval: not approved — changed: item lock-4");
  });
}

it("restoring the file after loading keeps the earlier model and code parts and no faults part (guards-77)", { skip: !PROVED }, async () => {
  const dir = await recorded({ [PROOF_B_FILE]: PROOF_B + "\n" });
  const prior = recordOf(dir);
  assert.ok(prior?.model && prior.code && prior.faults);
  write(dir, PROOF_B_FILE, INCOMPLETE_B);
  const ran = await editAfterRead(dir, PROOF_B_FILE, INCOMPLETE_B, ["--full"], { restore: true });
  fourLines(ran.lines);
  assert.equal(ran.code, 0, ran.stdout);
  assert.deepEqual(recordOf(dir), { code: prior.code, format: prior.format, model: prior.model });
});
