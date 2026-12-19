// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import {
  GUARD, GUARD_FILE, PROOF_B_FILE, PROVED, block, project, spex, useFixture, write,
} from "./guards-fixture.test.js";
import { editAfterRead, recordOf } from "./guards-record-fixture.test.js";

useFixture();

it("a malformed guard at the closing read earns no new model part (guards-77)", { skip: !PROVED }, async () => {
  const dir = await project();
  const ran = await editAfterRead(dir, GUARD_FILE, "format: [", ["--full"]);
  assert.equal(ran.code, 0, ran.stdout);
  assert.ok(recordOf(dir)?.code);
  // Nor a faults part, which the same closing read decides.
  assert.deepEqual(Object.keys(recordOf(dir) ?? {}), ["code", "format"]);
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
      // The closing read failed once: neither the model part nor the
      // faults part reads the guard again and is written.
      assert.deepEqual(Object.keys(recordOf(dir) ?? {}), ["code", "format"]);
    } else {
      assert.equal(ran.code, 1, ran.stdout);
      assert.deepEqual(lines, [GUARD, "  Cannot be checked — an error Spex did not expect: unexpected closing read"]);
      assert.equal(recordOf(dir), null);
    }
  });
}
