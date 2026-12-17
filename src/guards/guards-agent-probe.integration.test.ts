// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { DECLARATION, GUARD, PROVED, RECORD_FORMAT, SRC, useFixture, write } from "./guards-fixture.test.js";
import { NAMES, OTHER, SECOND, changedSinceRecord, notes, standIn, withAgent } from "./guards-agent-fixture.test.js";
import { HELPER, PBINDING_YAML, PROBE, PROBED, PROBE_MJS, TEST_ENV, TESTS, TESTS_MJS } from "./guards-probes-fixture.test.js";
import { fourLines, mapDigest, modelMap, recordOf, recordText } from "./guards-record-fixture.test.js";

useFixture();

const REPLACE_WITH_PROBE = `remove("${NAMES}"); (await import("node:fs")).symlinkSync("../${PROBE}", "${NAMES}");`;

function linkedProbe(shared = false) {
  return changedSinceRecord([SRC], { ...(shared ? SECOND : {}), [PROBE]: PROBE_MJS, [HELPER]: PROBED, [TESTS]: TESTS_MJS }, {
    model: { [DECLARATION]: `${PBINDING_YAML}code: [src]\n` },
    base: (dir) => {
      symlinkSync(`../${PROBE}`, join(dir, "src/probe.mjs"));
      if (shared) {
        const model = recordOf(dir)?.model;
        assert.ok(model);
        write(dir, `guards/${OTHER}/checked.json`, recordText({
          format: RECORD_FORMAT, code: { sha256: "0".repeat(64) }, model: { ...model, sha256: mapDigest(modelMap(dir, OTHER)) },
        }));
      }
    },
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
  const agent = standIn(REPLACE_WITH_PROBE);
  const ran = await withAgent(dir, [], agent, TEST_ENV);
  assert.ok(ran.lines.includes(`    the agent changed code the rule depends on: ${NAMES}`), ran.stdout);
  assert.equal(ran.code, 1);
});

it("a later guard remembers code an agent replaced with a probe link (guards-69)", { skip: process.platform === "win32" }, async () => {
  const dir = await linkedProbe(true);
  const agent = standIn(REPLACE_WITH_PROBE);
  const ran = await withAgent(dir, [OTHER, GUARD], agent, TEST_ENV);
  const given = notes(agent).given;
  assert.equal(given.length, 1, ran.stdout);
  assert.ok(given[0].input.startsWith(`Bring the guard ${OTHER} in step`), given[0].input);
  fourLines(ran.lines, PROVED);
  assert.ok(!ran.lines.some((line) => line.startsWith("  Not brought in step")), ran.stdout);
});
