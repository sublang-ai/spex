// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { it } from "node:test";
import {
  B, GUARD, PROOF_B_FILE, PROVED, RECORD_FORMAT, SPEC, SPEC_FILE, SRC, lineOf, read, swap, useFixture, write,
} from "./guards-fixture.test.js";
import { COMMENTED_B, OTHER, SECOND, commentedJs } from "./guards-agent-fixture.test.js";
import {
  CHANGED_ITEM, INCOMPLETE_B, NO_AGENT, REFUSED_B, asUnchanged, codeMap,
  editAfterRead, faultTried, faultsOf, fourLines, mapDigest, modelMap, recordOf, recorded, saysThenFour,
} from "./guards-record-fixture.test.js";

useFixture();

it("a later model edit cancels reuse but leaves the no-agent decision intact (guards-66)", async () => {
  const dir = await recorded();
  const prior = recordOf(dir);
  assert.ok(prior?.model && prior.code);
  write(dir, SRC, commentedJs(read(dir, SRC)));
  const ran = await editAfterRead(dir, B, COMMENTED_B, []);
  saysThenFour(ran.lines, NO_AGENT, PROVED);
  // The code changed: the kept fault is tried, not taken from the record.
  faultTried(ran.lines);
  const after = recordOf(dir);
  if (PROVED) {
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
    assert.equal(after?.model?.sha256, mapDigest(modelMap(dir)));
    assert.notEqual(after?.model?.sha256, prior.model.sha256);
    assert.equal(after?.code?.sha256, mapDigest(codeMap(dir)));
    assert.equal(after?.faults?.sha256, faultsOf(dir), "the faults digest of the files as they stand, the edited model among them");
  } else {
    assert.equal(ran.code, 1, ran.stdout);
    assert.deepEqual(after, { code: prior.code, format: RECORD_FORMAT });
  }
});

it("a proof changed between comparison and loading cancels reuse (guards-66)", async () => {
  const dir = await recorded();
  const code = recordOf(dir)?.code;
  assert.ok(code);
  const ran = await editAfterRead(dir, PROOF_B_FILE, INCOMPLETE_B, []);
  fourLines(ran.lines, false);
  const proofs = lineOf(ran.lines, "  Proofs:");
  assert.ok(proofs.startsWith("  Proofs: not accepted"), ran.stdout);
  if (PROVED) assert.equal(proofs, REFUSED_B);
  assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
  assert.equal(ran.code, 1, ran.stdout);
  assert.deepEqual(recordOf(dir), { code, format: RECORD_FORMAT });
});

const earlier = `guards/${OTHER}/translations/a.tla`;
for (const [when, trigger] of [["during the preceding guard", earlier], ["between comparison and loading", PROOF_B_FILE]]) {
  it(`reads a cited item changed ${when} (guards-66)`, async () => {
    const dir = await recorded(trigger === earlier ? SECOND : {});
    const args = trigger === earlier ? [OTHER, GUARD] : [GUARD];
    const ran = await editAfterRead(dir, SPEC_FILE, CHANGED_ITEM, args, { trigger });
    assert.equal(lineOf(ran.lines, "  Approval:"), "  Approval: not approved — changed: item lock-4", ran.stdout);
    fourLines(ran.lines, PROVED);
    assert.equal(ran.code, 1, ran.stdout);
  });
}

it("an edit outside the items during the preceding guard leaves reuse intact (guards-66)", async () => {
  const dir = await recorded(SECOND);
  const intent = swap(SPEC, "This package defines", "This package also defines");
  const ran = await editAfterRead(dir, SPEC_FILE, intent, [OTHER, GUARD], { trigger: earlier });
  asUnchanged(ran.lines);
});
