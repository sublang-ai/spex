// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-77), DR-260, DR-265: the check record `spex
 * verify` writes in the fixture project with no check record: its form,
 * its digests worked out by the suite, a `faults` part that cannot be
 * read, a run that finds the same writing
 * nothing, a record removed where neither part holds, a record that
 * is a folder or a link, a link from the code to the guard's folder,
 * and files changed while the guard is checked.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { B, BINDING_YAML, CODE, DECLARATION, GUARD, PROVED, RECORD, RECORD_FORMAT, RECORD_WRITTEN, SPEX_VERSION, SRC, block, filesOf, lineOf, project, scratch, spex, swap, useFixture, write } from "./guards-fixture.test.js";
import {
  DIFFERING_B,
  NOT_RUN_AGAIN,
  RECORD_REMOVED,
  codeMap,
  faultTried,
  faultsMap,
  fourLines,
  mapDigest,
  modelMap,
  recheckProofs,
  recordOf,
  recordStat,
  recordText,
  recorded,
  rerun,
  triedLine,
} from "./guards-record-fixture.test.js";

useFixture();

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("spex verify: the check record it writes (guards-77)", { concurrency: 2 }, () => {
  it("the record's form, its versions those of the block, and its digests those the suite works out", { skip: !PROVED && "the record's model part needs a proof system" }, async () => {
    const dir = await project();
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    const text = readFileSync(join(dir, ...RECORD.split("/")), "utf8");
    const record = recordOf(dir);
    assert.ok(record?.model !== undefined && record.code !== undefined && record.faults !== undefined, text);
    assert.equal(text, recordText(record), "sorted keys, an indent of two spaces and a newline at its end");
    assert.deepEqual(Object.keys(JSON.parse(text) as object), ["code", "faults", "format", "model"]);
    assert.deepEqual(Object.keys(record.model), ["proofs", "sha256", "spex", "tlc"]);
    assert.equal(record.format, 2);
    const versions = lineOf(ran.lines, "    Spex ");
    assert.equal(record.model.spex, SPEX_VERSION);
    assert.ok(versions.includes(`TLC ${record.model.tlc} (`), versions);
    assert.ok(versions.includes(`the proof system ${record.model.proofs} (SPEX_TLAPM)`), versions);
    const model = modelMap(dir);
    assert.deepEqual(
      Object.keys(model).sort(),
      ["binding.yaml", "guard.yaml", "item lock-3", "item lock-4", "item lock-9", "proofs/a_proofs.tla", "proofs/b_proofs.tla", "translations/a.tla", "translations/b.tla"],
    );
    assert.equal(record.model.sha256, mapDigest(model));
    assert.equal(record.code.sha256, mapDigest(codeMap(dir)));
    assert.deepEqual(Object.keys(codeMap(dir)), ["src/lock.mjs"]);
    // The kept faults' inputs: the model and code digests as they are,
    // each file of the binding's folder and the kept fault.
    const faults = faultsMap(dir, record.model.sha256, record.code.sha256);
    assert.deepEqual(Object.keys(faults).sort(), [
      "code",
      "file guards/bindings/lock/binding.mjs",
      "file guards/bindings/lock/binding.yaml",
      `file guards/${GUARD}/faults/grants-twice.patch`,
      "model",
    ]);
    assert.equal(record.faults.sha256, mapDigest(faults));

    // Run again, it writes nothing: the bytes and the time as they were.
    const first = recordStat(dir);
    const again = await rerun(dir);
    assert.ok(!again.lines.some((line) => line.startsWith("  Check record:")), again.stdout);
    const second = recordStat(dir);
    assert.ok(first !== null && second !== null && second.bytes.equals(first.bytes));
    assert.equal(second.mtime, first.mtime);
  });

  it("a key beside sha256 in the record's faults part: the record cannot be read and every step runs", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    assert.ok(record?.faults);
    const data = JSON.parse(recordText(record)) as Record<string, unknown>;
    data.faults = { sha256: record.faults.sha256, when: "now" };
    write(dir, RECORD, `${JSON.stringify(data, null, 2)}\n`);
    const ran = await rerun(dir);
    assert.ok(ran.lines.some((line) => line.startsWith(`  Check record: cannot be read — ${RECORD}: `) && line.includes("when")), ran.stdout);
    fourLines(ran.lines, PROVED);
    assert.ok(ran.lines.some(triedLine), ran.stdout);
  });

  it("a record holding another model digest alone, with the translations differing, is removed", async () => {
    const dir = await project();
    write(dir, RECORD, recordText({ format: RECORD_FORMAT, model: { proofs: "1.0.0", sha256: "0".repeat(64), spex: SPEX_VERSION, tlc: "2.19" } }));
    write(dir, B, DIFFERING_B);
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(RECORD_REMOVED), ran.stdout);
    assert.equal(recordOf(dir), null);
  });

  for (const prior of ["same model alone", "same model and code", "different model alone"]) {
    it(`no proof system named with the ${prior} recorded (guards-77)`, async () => {
      const dir = await project();
      const same = prior !== "different model alone";
      const sha256 = same ? mapDigest(modelMap(dir)) : "0".repeat(64);
      const model = { proofs: "1.0.0", sha256, spex: SPEX_VERSION, tlc: "2.19" };
      const code = prior === "same model and code" ? { sha256: mapDigest(codeMap(dir)) } : undefined;
      write(dir, RECORD, recordText({ format: RECORD_FORMAT, model, code }));
      const ran = await rerun(dir, ["--full", GUARD], { env: { SPEX_TLAPM: null } });
      const expected = same ? recheckProofs(code ? "written" : "removed") : RECORD_REMOVED;
      assert.deepEqual(ran.lines.filter((line) => line.startsWith("  Check record:")), [expected], ran.stdout);
      assert.equal(lineOf(ran.lines, "  Proofs:"), "  Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable");
      assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
      assert.equal(ran.code, 1);
      assert.deepEqual(recordOf(dir), code ? { format: RECORD_FORMAT, code } : null);
    });
  }

  it("a record that is a folder cannot be read and cannot be written, and changes no result", async () => {
    const plain = await project();
    const without = await spex(plain, ["verify"]);
    const dir = await project();
    mkdirSync(join(dir, ...RECORD.split("/")));
    const files = filesOf(dir);
    const ran = await spex(dir, ["verify"]);
    assert.deepEqual(filesOf(dir), files, "the project as it was");
    assert.ok(statSync(join(dir, ...RECORD.split("/"))).isDirectory());
    const lines = block(ran.stdout);
    const at = lines.findIndex((line) => line.startsWith(`  Check record: cannot be read — ${RECORD}: `));
    assert.ok(at >= 0, ran.stdout);
    const writes = PROVED ? 1 : 0;
    if (writes === 1) assert.ok(lines[at + 1].startsWith(`  Check record: not written — ${RECORD}: `), ran.stdout);
    const plainLines = block(without.stdout);
    assert.equal(lineOf(lines, "  Result:"), lineOf(plainLines, "  Result:"));
    assert.equal(lines.at(-1), plainLines.at(-1));
    assert.equal(ran.code, without.code);
    assert.equal(lines[0], `${GUARD} — checks the rule lock-3:`);
  });

  it("a record that is a link is not read or written through", { skip: process.platform === "win32" }, async () => {
    const dir = await project();
    const outside = join(scratch, `record-outside-${Date.now()}.txt`);
    writeFileSync(outside, "Outside the project.\n");
    symlinkSync(outside, join(dir, ...RECORD.split("/")));
    const ran = await spex(dir, ["verify"]);
    const lines = block(ran.stdout);
    assert.ok(lines.includes(`  Check record: cannot be read — ${RECORD}: a link, not a file`), ran.stdout);
    assert.ok(lstatSync(join(dir, ...RECORD.split("/"))).isFile() || !PROVED, "a file in the link's place");
    assert.equal(readFileSync(outside, "utf8"), "Outside the project.\n", "the file the link led to as it was");
  });

  it("a link from the lock's code to the guard's folder leaves the record out of the code", { skip: (process.platform === "win32" || !PROVED) && "links on macOS and Linux, and a record's model part with a proof system" }, async () => {
    const dir = await project();
    symlinkSync(`../guards/${GUARD}`, join(dir, "src", "g"));
    const first = await spex(dir, ["verify"]);
    assert.equal(first.stderr, "", first.stdout);
    const again = await rerun(dir);
    assert.ok(!again.lines.some((line) => line.startsWith("  Check record:")), again.stdout);
    assert.ok(again.lines.includes(NOT_RUN_AGAIN), again.stdout);
  });

  it("a file named __proto__ among the code counts toward the code digest", { skip: !PROVED && "a record's model part needs a proof system" }, async () => {
    const dir = await project({ [DECLARATION]: `${BINDING_YAML}  - __proto__\n`, ["__proto__"]: "// One.\n" });
    const digest = (): string => mapDigest({ ...codeMap(dir), ["__proto__"]: sha256(readFileSync(join(dir, "__proto__"))) });
    const first = await rerun(dir);
    assert.ok(first.lines.includes(RECORD_WRITTEN), first.stdout);
    const before = recordOf(dir);
    assert.equal(before?.code?.sha256, digest());
    write(dir, "__proto__", "// Two.\n");
    const again = await rerun(dir);
    // A change to it is a change to the code: the kept fault is tried
    // and both digests are taken anew.
    faultTried(again.lines);
    const after = recordOf(dir);
    assert.equal(after?.code?.sha256, digest());
    assert.notEqual(after?.code?.sha256, before?.code?.sha256);
    assert.notEqual(after?.faults?.sha256, before?.faults?.sha256);
  });

  it("a file a link under guards/ leads out to again counts toward the code digest", { skip: (process.platform === "win32" || !PROVED) && "links on macOS and Linux, and a record's model part with a proof system" }, async () => {
    // src/shared is the binding's folder, in which extra.mjs leads back
    // out to lib/extra.mjs: of the files under src/shared, only that one
    // is code (guards-75).
    const dir = await project({ "lib/extra.mjs": "// One.\n" });
    symlinkSync("../../../lib/extra.mjs", join(dir, "guards", "bindings", "lock", "extra.mjs"));
    symlinkSync("../guards/bindings/lock", join(dir, "src", "shared"));
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    const own = Object.fromEntries(Object.entries(codeMap(dir)).filter(([path]) => !path.startsWith("src/shared/")));
    assert.equal(recordOf(dir)?.code?.sha256, mapDigest({ ...own, "src/shared/extra.mjs": sha256(readFileSync(join(dir, "lib", "extra.mjs"))) }));
  });

  it("a record written over while the guard is checked: the part kept is the one it held when the guard's turn came (guards-76)", async () => {
    // A command that puts another code digest in the project's record,
    // on code that grants a take of a held lock.
    const dir = await project();
    const other = recordText({ code: { sha256: "1".repeat(64) }, format: RECORD_FORMAT });
    const js = `require("node:fs").writeFileSync(${JSON.stringify(join(dir, ...RECORD.split("/")))}, ${JSON.stringify(other)});`;
    write(dir, DECLARATION, `${BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`);
    write(dir, SRC, swap(CODE, "  return false;", "  return true;"));
    const held = { code: { sha256: "0".repeat(64) }, format: RECORD_FORMAT, model: { proofs: "1.0.0", sha256: mapDigest(modelMap(dir)), spex: SPEX_VERSION, tlc: "2.19" } };
    write(dir, RECORD, recordText(held));
    const ran = await rerun(dir);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code", ran.stdout);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.deepEqual(recordOf(dir), held);
  });

  it("files changed while the guard is checked leave no record", async () => {
    const dir = await project();
    // A command that, the second time it runs, in the kept fault's
    // copy, adds a comment to translation b and to the lock's code in
    // the project.
    const marker = join(scratch, `marker-${Date.now()}`);
    const js = `const fs = require("node:fs");
if (fs.existsSync(${JSON.stringify(marker)})) {
  fs.appendFileSync(${JSON.stringify(join(dir, ...B.split("/")))}, "\\\\* A comment.\\n");
  fs.appendFileSync(${JSON.stringify(join(dir, ...SRC.split("/")))}, "// A comment.\\n");
} else fs.writeFileSync(${JSON.stringify(marker)}, "");`;
    write(dir, DECLARATION, `${BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`);
    const ran = await spex(dir, ["verify"]);
    assert.ok(readFileSync(join(dir, ...SRC.split("/")), "utf8").endsWith("// A comment.\n"), "the command ran twice");
    assert.ok(!block(ran.stdout).some((line) => line.startsWith("  Check record:")), ran.stdout);
    assert.equal(recordOf(dir), null);
  });
});
