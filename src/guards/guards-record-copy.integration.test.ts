// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Guards-77. Use a matching model record so these validation runs need
// real TLC but no proof system.

import assert from "node:assert/strict";
import { renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import {
  BINDING, BINDING_YAML, CODE, DECLARATION, GUARD, RECORD, RECORD_FORMAT, SPEX_VERSION, SRC, block, filesOf, project, read, spex, useFixture, write,
} from "./guards-fixture.test.js";
import { HELPER, PBINDING_YAML, PROBE, PROBED, PROBE_MJS, TEST_ENV, TESTS, TESTS_MJS } from "./guards-probes-fixture.test.js";
import { codeMap, mapDigest, modelMap, recordOf, recordText } from "./guards-record-fixture.test.js";

useFixture();

function modelOf(dir: string) {
  return { sha256: mapDigest(modelMap(dir)), spex: SPEX_VERSION, tlc: "2.19", proofs: "1.0.0" };
}

for (const prior of [false, true]) {
  it(`a code change confined to the validation copies leaves ${prior ? "the previous code digest" : "no code digest"} (guards-77)`, async () => {
    const check = `require("node:assert")(require("node:fs").readFileSync("${SRC}", "utf8").includes("// Only in the copies."))`;
    const dir = await project({ [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(check)}]\n` });
    const record = recordText({ format: RECORD_FORMAT, model: modelOf(dir), code: prior ? { sha256: "0".repeat(64) } : undefined });
    write(dir, RECORD, record);
    // Count the spex-guard- folders (guards-12): one clean copy and
    // one for the fixture's only kept fault. The commands run too late
    // to change which bytes get copied.
    // Change the project as the first copy starts. Restore the source
    // once the second copy has read it. Each copy's command above must
    // see the change, while both project digest reads see the original.
    write(dir, "change.cjs", `
const fs = require("node:fs");
const src = ${JSON.stringify(join(dir, SRC))};
const make = fs.mkdtempSync;
const read = fs.readFileSync;
const original = read(src);
let copies = 0;
fs.mkdtempSync = (prefix, ...args) => {
  if (require("node:path").basename(prefix) === "spex-guard-" && ++copies === 1) {
    fs.appendFileSync(src, "// Only in the copies.\\n");
  }
  return make(prefix, ...args);
};
fs.readFileSync = (path, ...args) => {
  const bytes = read(path, ...args);
  if (path === src && copies === 2) {
    fs.writeFileSync(src, original);
    fs.readFileSync = read;
    require("node:module").syncBuiltinESMExports();
  }
  return bytes;
};
require("node:module").syncBuiltinESMExports();
`);
    const ran = await spex(dir, ["verify"], { node: ["--require", join(dir, "change.cjs")], env: { SPEX_AGENT: null } });
    assert.equal(ran.stderr, "", ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
    assert.equal(read(dir, SRC), CODE);
    assert.equal(read(dir, RECORD), record);
    assert.ok(!block(ran.stdout).some((line) => line.startsWith("  Check record:")), ran.stdout);
  });
}

for (const explicit of [true, false]) {
  it(`with code ${explicit ? "naming src" : "omitted"}, the copy excludes links to a probe and a guard (guards-77)`, { skip: process.platform === "win32" }, async () => {
    const dir = await project({
      [DECLARATION]: explicit ? `${PBINDING_YAML}code: [src]\n` : PBINDING_YAML,
      [PROBE]: PROBE_MJS,
      [HELPER]: PROBED,
      [TESTS]: TESTS_MJS,
      "lib/extra.mjs": "export const extra = 1;\n",
    });
    const files = filesOf(dir);
    symlinkSync("../lib/extra.mjs", join(dir, "src/extra.mjs"));
    symlinkSync(`../${PROBE}`, join(dir, "src/probe.mjs"));
    symlinkSync(`../guards/${GUARD}`, join(dir, "src/guard"));
    write(dir, RECORD, recordText({ format: RECORD_FORMAT, model: modelOf(dir) }));
    const ran = await spex(dir, ["verify"], { env: { ...TEST_ENV, SPEX_AGENT: null } });
    assert.equal(ran.stderr, "", ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
    const code: Record<string, string> = { [SRC]: files[SRC], "src/extra.mjs": files["lib/extra.mjs"] };
    if (!explicit) code[TESTS] = files[TESTS];
    assert.equal(recordOf(dir)?.code?.sha256, mapDigest(code));
  });
}

it("a binding linked into src contributes only its paths under src (guards-77)", { skip: process.platform === "win32" }, async () => {
  const dir = await project();
  renameSync(join(dir, BINDING), join(dir, "src/binding"));
  symlinkSync("../../src/binding", join(dir, BINDING));
  write(dir, RECORD, recordText({ format: RECORD_FORMAT, model: modelOf(dir) }));
  const ran = await spex(dir, ["verify"], { env: { SPEX_AGENT: null } });
  assert.equal(ran.stderr, "", ran.stdout);
  assert.equal(ran.code, 0, ran.stdout);
  assert.equal(recordOf(dir)?.code?.sha256, mapDigest(codeMap(dir)));
});
