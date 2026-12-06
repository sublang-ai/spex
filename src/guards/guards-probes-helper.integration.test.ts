// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-252: the helper of the second guard
 * of `guards-probes-fixture.test.ts`, `test/probed.mjs`, which the
 * tests call to cause each event and record it. It works out what a
 * line holds, so it is a probe (guards-50): a kept fault that changes
 * it alone, by its own path or by a link to it, would have the tests
 * report an effect the code never gave, and is refused when the guard
 * loads (guards-11); and as a probe it is an input of the approval
 * (guards-14).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { PROVED, spex, useFixture, write } from "./guards-fixture.test.js";
import { HELPER, PFAULT_FILE, PGUARD, PROBED, TEST_ENV, pblock, probesCannot, probesProject } from "./guards-probes-fixture.test.js";

useFixture();

/** A kept fault, named by `path`, that changes the helper alone: a
 * refused take is recorded as granted, which the rule forbids, while
 * the lock does as it did. */
function onHelper(path: string): string {
  const lines = PROBED.split("\n");
  const at = lines.findIndex((line) => line.includes('record(sequence, "take"'));
  assert.ok(at > 0 && lines[at].includes("{ granted, "), "the helper records each take's effect");
  return `Record a refused take as granted.

diff --git a/${path} b/${path}
--- a/${path}
+++ b/${path}
@@ -${at},3 +${at},3 @@
${[lines[at - 1], `-${lines[at]}`, `+${lines[at].replace("{ granted, ", "{ granted: true, ")}`, lines[at + 1]].map((line, i) => (i === 0 || i === 3 ? ` ${line}` : line)).join("\n")}
`;
}

const refused = (path: string): string =>
  `  Cannot be checked — ${PFAULT_FILE}: ${path} is a probe of the binding; a kept fault changes the code, never the binding`;

describe("spex verify: the helper the tests call is a probe", { concurrency: 3 }, () => {
  it("a kept fault that changes the helper alone: refused, the guard cannot be checked", async () => {
    assert.deepEqual(await probesCannot({ [PFAULT_FILE]: onHelper(HELPER) }), [refused(HELPER)]);
  });

  it("a kept fault that changes the helper by a path that is a link to it: refused alike", { skip: process.platform === "win32" }, async () => {
    const alias = "test/alias.mjs";
    const dir = await probesProject({ [PFAULT_FILE]: onHelper(alias) }, { approve: false });
    symlinkSync("probed.mjs", join(dir, "test", "alias.mjs"));
    const ran = await spex(dir, ["verify", PGUARD], { env: TEST_ENV });
    const lines = pblock(ran.stdout);
    assert.deepEqual(lines, [PGUARD, refused(alias)], ran.stdout);
    assert.equal(ran.code, 1);
  });

  it("the helper changed after approval is named among the changed inputs", async () => {
    const dir = await probesProject({}, { approve: false });
    const approved = await spex(dir, ["approve", PGUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    const also = approved.stdout.split("\n");
    const at = also.indexOf("Also recorded, not printed here:");
    assert.ok(at >= 0 && also.slice(at).includes(`  file ${HELPER}`), `approve lists the helper among the inputs: ${approved.stdout}`);
    write(dir, HELPER, `${PROBED}// A comment.\n`);
    const ran = await spex(dir, ["verify", PGUARD], { env: TEST_ENV });
    const lines = pblock(ran.stdout);
    assert.equal(lines.find((line) => line.startsWith("  Approval:")), `  Approval: not approved — changed: file ${HELPER}`, ran.stdout);
    assert.equal(lines.at(-1), `  Does not pass — not approved${PROVED ? "" : "; the result is Inconclusive"}`);
    assert.equal(ran.code, 1);
  });
});
