// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import {
  B, GUARD, GUARD_FILE, PASSED, PROOF_B, PROOF_B_FILE, PROVED, SPEC, SPEC_FILE, SRC,
  block, filesOf, lineOf, project, read, spex, swap, useFixture, write,
} from "./guards-fixture.test.js";
import { COMMENTED_B, OTHER, SECOND, commentedJs } from "./guards-agent-fixture.test.js";
import {
  NO_AGENT, asUnchanged, codeMap, fourLines, mapDigest, modelMap,
  recordOf, recordStat, recorded, rerun, saysThenFour,
} from "./guards-record-fixture.test.js";

useFixture();

const incomplete = swap(PROOF_B, "THEOREM AgreementProved == Agrees", "THEOREM AgreementShown == Agrees");
const refused = `  Proofs: not accepted — ${PROOF_B_FILE}: it holds no theorem AgreementProved, which proves Agrees`;
const changed = swap(SPEC, "who comes first", "who stands first");

// Change a file just after a real read, independent of how fast TLC runs.
// For the restore case put the good proof in place when the loader
// inspects the proof folder, then restore the bad one after the read.
async function editAfterRead(dir: string, path: string, replacement: string, args: string[], { restore = false, trigger = PROOF_B_FILE } = {}) {
  const preload = join(dir, "edit.cjs");
  write(dir, "edit.cjs", `
const fs = require("node:fs");
const trigger = ${JSON.stringify(join(dir, trigger))};
let ready = ${!restore};
const stat = fs.statSync;
fs.statSync = function (file, ...args) {
  if (!ready && file === trigger) {
    fs.writeFileSync(file, ${JSON.stringify(PROOF_B)});
    ready = true;
  }
  return stat(file, ...args);
};
const original = fs.readFileSync;
fs.readFileSync = function (file, ...args) {
  const contents = original(file, ...args);
  if (ready && file === trigger) {
    fs.readFileSync = original;
    require("node:module").syncBuiltinESMExports();
    fs.writeFileSync(${JSON.stringify(join(dir, path))}, ${JSON.stringify(replacement)});
  }
  return contents;
};
require("node:module").syncBuiltinESMExports();
`);
  const before = filesOf(dir, { records: false });
  const ran = await spex(dir, ["verify", ...args], { node: ["--require", preload], env: { SPEX_AGENT: null } });
  assert.equal(ran.stderr, "", ran.stdout);
  assert.equal(read(dir, path), replacement, "the edit ran");
  const after = filesOf(dir, { records: false });
  assert.deepEqual(after, { ...before, [path]: after[path] }, "only the timed edit and check record can differ");
  return { ...ran, lines: block(ran.stdout) };
}

for (const [path, replacement] of [[PROOF_B_FILE, incomplete], [SPEC_FILE, changed]]) {
  it(`a full run gives no credit for a change to ${path} during loading (guards-77)`, { skip: !PROVED }, async () => {
    const dir = await project();
    const ran = await editAfterRead(dir, path, replacement, ["--full"]);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.equal(ran.code, 0, ran.stdout);
    assert.ok(recordOf(dir)?.code);
    assert.equal(recordOf(dir)?.model, undefined);
    const next = await rerun(dir);
    fourLines(next.lines, false);
    assert.equal(next.code, 1, next.stdout);
    if (path === PROOF_B_FILE) assert.equal(lineOf(next.lines, "  Proofs:"), refused);
    else assert.equal(lineOf(next.lines, "  Approval:"), "  Approval: not approved — changed: item lock-4");
  });
}

it("restoring the file after loading preserves only the earlier record (guards-77)", { skip: !PROVED }, async () => {
  const dir = await recorded({ [PROOF_B_FILE]: PROOF_B + "\n" });
  const prior = recordStat(dir);
  assert.ok(prior);
  write(dir, PROOF_B_FILE, incomplete);
  const ran = await editAfterRead(dir, PROOF_B_FILE, incomplete, ["--full"], { restore: true });
  fourLines(ran.lines);
  assert.equal(ran.code, 0, ran.stdout);
  assert.deepEqual(recordStat(dir)?.bytes, prior.bytes);
});

it("a malformed guard at the closing read earns no new model part (guards-77)", { skip: !PROVED }, async () => {
  const dir = await project();
  const ran = await editAfterRead(dir, GUARD_FILE, "format: [", ["--full"]);
  assert.equal(ran.code, 0, ran.stdout);
  assert.ok(recordOf(dir)?.code);
  assert.equal(recordOf(dir)?.model, undefined);
});

// In a full run the first read loads the guard. The next one is the
// closing comparison. Exercise both the core load and the digest walk.
for (const [path, missing] of [[GUARD_FILE, true], [GUARD_FILE, false], [PROOF_B_FILE, false]] as const) {
  it(`closing read of ${path}: ${missing ? "missing file" : "unexpected error"} (guards-77)`, { skip: !PROVED }, async () => {
    const dir = await project();
    write(dir, "fail-read.cjs", `
const fs = require("node:fs");
const read = fs.readFileSync;
let reads = 0;
fs.readFileSync = function (file, ...args) {
  if (file === ${JSON.stringify(join(dir, path))} && ++reads === 2) {
    if (${missing}) return read(file + ".absent", ...args);
    throw new TypeError("unexpected closing read");
  }
  return read(file, ...args);
};
require("node:module").syncBuiltinESMExports();
`);
    const ran = await spex(dir, ["verify", "--full"], { node: ["--require", join(dir, "fail-read.cjs")] });
    const lines = block(ran.stdout);
    if (missing) {
      assert.equal(ran.code, 0, ran.stdout);
      assert.ok(recordOf(dir)?.code);
      assert.equal(recordOf(dir)?.model, undefined);
    } else {
      assert.equal(ran.code, 1, ran.stdout);
      assert.deepEqual(lines, [GUARD, "  Cannot be checked — an error Spex did not expect: unexpected closing read"]);
      assert.equal(recordOf(dir), null);
    }
  });
}

it("a later model edit cancels reuse but leaves the no-agent decision intact (guards-66)", async () => {
  const dir = await recorded();
  const prior = recordOf(dir);
  assert.ok(prior?.model && prior.code);
  write(dir, SRC, commentedJs(read(dir, SRC)));
  const ran = await editAfterRead(dir, B, COMMENTED_B, []);
  saysThenFour(ran.lines, NO_AGENT, PROVED);
  const after = recordOf(dir);
  if (PROVED) {
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
    assert.equal(after?.model?.sha256, mapDigest(modelMap(dir)));
    assert.notEqual(after?.model?.sha256, prior.model.sha256);
    assert.equal(after?.code?.sha256, mapDigest(codeMap(dir)));
  } else {
    assert.equal(ran.code, 1, ran.stdout);
    assert.deepEqual(after, { code: prior.code, format: 1 });
  }
});

it("a proof changed between comparison and loading cancels reuse (guards-66)", async () => {
  const dir = await recorded();
  const code = recordOf(dir)?.code;
  assert.ok(code);
  const ran = await editAfterRead(dir, PROOF_B_FILE, incomplete, []);
  fourLines(ran.lines, false);
  const proofs = lineOf(ran.lines, "  Proofs:");
  assert.ok(proofs.startsWith("  Proofs: not accepted"), ran.stdout);
  if (PROVED) assert.equal(proofs, refused);
  assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
  assert.equal(ran.code, 1, ran.stdout);
  assert.deepEqual(recordOf(dir), { code, format: 1 });
});

const earlier = `guards/${OTHER}/translations/a.tla`;
for (const [when, trigger] of [["during the preceding guard", earlier], ["between comparison and loading", PROOF_B_FILE]]) {
  it(`reads a cited item changed ${when} (guards-66)`, async () => {
    const dir = await recorded(trigger === earlier ? SECOND : {});
    const args = trigger === earlier ? [OTHER, GUARD] : [GUARD];
    const ran = await editAfterRead(dir, SPEC_FILE, changed, args, { trigger });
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
