// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-85), DR-265: `sinks` and `apart` in a
 * binding's declaration. On variants of the fixture whose binding names
 * the lock's code under `code` and the call that takes the lock under
 * `sinks`, `spex verify` checks the guard as without `sinks` while the
 * sink stands only in what is held apart, and leaves it one that cannot
 * be checked once a copied file outside the code holds it; `spex
 * approve` searches no file.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import {
  APPROVAL,
  BINDING_MJS,
  BINDING_YAML,
  DECLARATION,
  FAULT,
  FAULT_FILE,
  RESULT_OK,
  SRC,
  cannot,
  lineOf,
  project,
  spex,
  swap,
  useFixture,
  verified,
  write,
  type Change,
} from "./guards-fixture.test.js";
import { recordOf, recorded } from "./guards-record-fixture.test.js";
import { BOTH, HELPER, PDECLARATION, PBINDING_YAML, PFAULT_FILE, PROBED, TESTS, TESTS_MJS, probesVerified } from "./guards-probes-fixture.test.js";

useFixture();

/** The call that takes the lock. */
const SINK = "take(";

/** What a binding adds to name the lock's code and the sink. */
const SINKS = `code: [${SRC}]\nsinks: ['${SINK}']\n`;

/** The fixture's binding naming the lock's code and the sink, with
 * `more` after it. */
const declared = (more = ""): Change => ({ [DECLARATION]: `${BINDING_YAML}${SINKS}${more}` });

/** The kept fault with the sink in its description. */
const FAULT_SINK = swap(FAULT, "A take of a held lock is granted.", `A ${SINK}) of a held lock is granted.`);

/** The cause a file holding a sink is told by. */
const held = (path: string, sink: string): string =>
  `  Cannot be checked — ${DECLARATION}: sinks: ${path} holds '${sink}' outside the code the rule depends on — list it under code, or under apart`;

/** A run that checks the guard: no cause, and the result of the
 * fixture as it is. */
function checked(ran: Awaited<ReturnType<typeof verified>>): void {
  assert.ok(!ran.lines.some((line) => line.includes("Cannot be checked")), ran.stdout);
  assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK, ran.stdout);
}

describe("spex verify: sinks outside the code the rule depends on", { concurrency: 3 }, () => {
  it("checks the guard as without sinks where the sink stands only in the code, a probe, the module and the kept fault", async () => {
    // The probes' fixture with the module too: the sink stands in the
    // code, each probe, the module and the kept fault, and the tests
    // call the helper's own method by another name.
    const tests = TESTS_MJS.replaceAll(".take(", ".grab(");
    const helper = swap(PROBED, "    take(who) {", "    grab(who) {");
    const base: Change = { ...BOTH, [TESTS]: tests, [HELPER]: helper, [PFAULT_FILE]: FAULT_SINK };
    assert.ok(BINDING_MJS.includes(SINK) && helper.includes(SINK) && !tests.includes(SINK), "the fixture holds the sink where the scenario says");
    const without = await probesVerified(base);
    const withSinks = await probesVerified({ ...base, [PDECLARATION]: `${PBINDING_YAML}${SINKS}` });
    assert.ok(!withSinks.lines.some((line) => line.includes("Cannot be checked")), withSinks.stdout);
    assert.equal(withSinks.code, without.code, withSinks.stdout);
    assert.equal(lineOf(withSinks.lines, "  Result:"), lineOf(without.lines, "  Result:"));
    assert.equal(lineOf(withSinks.lines, "  On the code:"), lineOf(without.lines, "  On the code:"));
    assert.equal(withSinks.lines.at(-1), without.lines.at(-1));
  });

  it("checks the guard as without sinks with a link in the lock's folder to a file under guards/ that holds the sink", { skip: process.platform === "win32" }, async () => {
    const dir = await project({ ...declared(), [FAULT_FILE]: FAULT_SINK });
    symlinkSync(join(dir, "guards", "bindings", "lock", "binding.mjs"), join(dir, "src", "module.mjs"));
    const ran = await spex(dir, ["verify"]);
    assert.ok(!ran.stdout.includes("Cannot be checked"), ran.stdout);
    assert.ok(ran.stdout.includes(`\n${RESULT_OK}\n`), ran.stdout);
  });

  it("searches a file a link under guards/ leads out to again, by where it leads", { skip: process.platform === "win32" }, async () => {
    // src/shared is the binding's folder, in which extra.mjs leads back
    // out to lib/extra.mjs: a copy holds that file under src, so the
    // search does too, and the exemption of guards/ does not cover it.
    const dir = await project({ ...declared(), [FAULT_FILE]: FAULT_SINK, "lib/extra.mjs": "// take(\n" });
    symlinkSync("../../../lib/extra.mjs", join(dir, "guards", "bindings", "lock", "extra.mjs"));
    symlinkSync("../guards/bindings/lock", join(dir, "src", "shared"));
    const ran = await spex(dir, ["verify"]);
    assert.ok(ran.stdout.includes(`\n${held("src/shared/extra.mjs", SINK)}\n`), ran.stdout);
    assert.equal(ran.code, 1);
  });

  it("holds apart a file of src that links out to lib, as the code digest counts it, with code left out or naming src", { skip: process.platform === "win32" }, async () => {
    for (const code of ["", `code: [src]\n`]) {
      const dir = await project({ [DECLARATION]: `${BINDING_YAML}${code}sinks: ['${SINK}']\n`, [FAULT_FILE]: FAULT_SINK, "lib/extra.mjs": "// take(\n" });
      symlinkSync("../lib/extra.mjs", join(dir, "src", "extra.mjs"));
      const ran = await spex(dir, ["verify"]);
      assert.ok(!ran.stdout.includes("Cannot be checked"), ran.stdout);
      assert.ok(ran.stdout.includes(`\n${RESULT_OK}\n`), ran.stdout);
    }
  });

  it("leaves the guard one that cannot be checked where a new file of the lock's folder holds the sink, in code, a comment or bytes that are no text", async () => {
    for (const text of [`import { take } from "./lock.mjs";\nexport const again = (lock) => take(lock, "ann");\n`, `// take(lock, "ann") grants the lock\n`, `\u0000\u00ff\u0001take(\u0000\u00fe`]) {
      assert.deepEqual(await cannot({ ...declared(), "src/more.mjs": text }), [held("src/more.mjs", SINK)], JSON.stringify(text));
    }
  });

  it("names the first such file in sorted order and, of its sinks, the one sinks lists first", async () => {
    const change: Change = {
      [DECLARATION]: `${BINDING_YAML}code: [${SRC}]\nsinks: ['${SINK}', 'leave(']\n`,
      "src/b.mjs": `// take(\n`,
      "src/a.mjs": `// leave(lock), then take(lock, "ann")\n`,
    };
    assert.deepEqual(await cannot(change), [held("src/a.mjs", SINK)]);
  });

  it("checks the guard again with that file under apart, and with it under code", async () => {
    const more = { "src/more.mjs": `// take(lock, "ann")\n` };
    checked(await verified({ ...declared("apart: [src/more.mjs]\n"), ...more }));
    checked(await verified({ [DECLARATION]: `${BINDING_YAML}code: [${SRC}, src/more.mjs]\nsinks: ['${SINK}']\n`, ...more }));
  });

  it("searches on a run that takes the model and the code from the check record", async () => {
    // A record of the model and the code, with a proof system or not.
    const dir = await recorded(declared());
    assert.ok(recordOf(dir)?.model && recordOf(dir)?.code, "the record holds the model and the code");
    write(dir, "src/more.mjs", "// take(\n");
    const again = await spex(dir, ["verify"], { env: { SPEX_AGENT: null } });
    assert.ok(again.stdout.includes(`\n${held("src/more.mjs", SINK)}\n`), again.stdout);
    assert.equal(again.code, 1);
  });

  it("spex approve records the approval of a guard the sink leaves one that cannot be checked", async () => {
    const dir = await project({ ...declared(), "src/more.mjs": "// take(\n" }, { approve: false });
    const ran = await spex(dir, ["approve", "lock-9"]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(existsSync(join(dir, ...APPROVAL.split("/"))), "the approval is recorded");
  });

  it("refuses apart without sinks", async () => {
    assert.deepEqual(await cannot({ [DECLARATION]: `${BINDING_YAML}apart: [${SRC}]\n` }), [
      `  Cannot be checked — ${DECLARATION}: apart: a binding holds files apart only from the search for its sinks, as sinks: [<text>, \u2026]`,
    ]);
  });
});
