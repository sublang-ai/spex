// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { DECLARATION, PROVED, SRC, useFixture } from "./guards-fixture.test.js";
import { NAMES, changedSinceRecord, standIn, withAgent } from "./guards-agent-fixture.test.js";
import { HELPER, PBINDING_YAML, PROBE, PROBED, PROBE_MJS, TEST_ENV, TESTS, TESTS_MJS } from "./guards-probes-fixture.test.js";
import { fourLines } from "./guards-record-fixture.test.js";

useFixture();

function linkedProbe() {
  return changedSinceRecord([SRC], { [PROBE]: PROBE_MJS, [HELPER]: PROBED, [TESTS]: TESTS_MJS }, {
    model: { [DECLARATION]: `${PBINDING_YAML}code: [src]\n` },
    base: (dir) => symlinkSync(`../${PROBE}`, join(dir, "src/probe.mjs")),
  });
}

it("an agent can edit a probe reached through a link under src (guards-69)", { skip: process.platform === "win32" }, async () => {
  const dir = await linkedProbe();
  const agent = standIn(`write("${PROBE}", read("${PROBE}") + "// A comment.\\n");`);
  const ran = await withAgent(dir, [], agent, TEST_ENV);
  assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", "    src/probe.mjs", `    ${PROBE}`], ran.stdout);
  fourLines(ran.lines, PROVED);
});

it("an agent cannot replace code with a link to a probe (guards-69)", { skip: process.platform === "win32" }, async () => {
  const dir = await linkedProbe();
  const agent = standIn(`remove("${NAMES}"); (await import("node:fs")).symlinkSync("../${PROBE}", "${NAMES}");`);
  const ran = await withAgent(dir, [], agent, TEST_ENV);
  assert.ok(ran.lines.includes(`    the agent changed code the rule depends on: ${NAMES}`), ran.stdout);
  assert.equal(ran.code, 1);
});
