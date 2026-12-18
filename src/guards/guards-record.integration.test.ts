// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66), DR-260, DR-265: `spex verify`, without
 * `--revise` and with `SPEX_AGENT` unset, on the fixture committed to a
 * Git repository with the check record a first run wrote, where what
 * was done since touches the lock's code, the binding's module, or
 * nothing the guard depends on. The rows on
 * the guard's model, its items, the record itself and the option the
 * command no longer takes are in `guards-record-model.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rmSync, symlinkSync } from "node:fs";
import { BINDING_YAML, CODE, MODULE, BINDING_MJS, DECLARATION, B, RECORD_WRITTEN, TRANSLATION_B, SRC, commitAll, read, swap, useFixture, write } from "./guards-fixture.test.js";
import {
  AGAIN,
  NO_AGENT,
  NOT_RUN_AGAIN,
  asUnchanged,
  codeMap,
  faultTried,
  faultsOf,
  mapDigest,
  recordOf,
  recordStat,
  recorded,
  rerun,
  saysThenFour,
  saysThenNotRun,
} from "./guards-record-fixture.test.js";

useFixture();

/** A comment added to a file's text. */
const COMMENTED_CODE = `${CODE}// A comment.\n`;

describe("spex verify: what a change to the code since the check record touches (guards-66)", { concurrency: 2 }, () => {
  it("with nothing done, the checks without the code are not run again and the record is left as it was", async () => {
    const dir = await recorded();
    const before = recordStat(dir);
    // A file of the code given another time, its bytes unchanged, is
    // no change, and the run writes no refreshed index (guards-28).
    const ran = await rerun(dir, [], { stale: SRC });
    asUnchanged(ran.lines);
    assert.equal(ran.code, 0, ran.stdout);
    const after = recordStat(dir);
    assert.ok(before !== null && after !== null && after.bytes.equals(before.bytes), "the record's bytes as the first run left them");
  });

  it("a comment added to a file of the lock's code calls no agent without --revise, takes the model from the record, tries the kept fault and records the code", async () => {
    const dir = await recorded();
    const model = recordOf(dir)?.model;
    write(dir, SRC, COMMENTED_CODE);
    const ran = await rerun(dir);
    saysThenNotRun(ran.lines, NO_AGENT);
    faultTried(ran.lines);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    const record = recordOf(dir);
    assert.equal(record?.code?.sha256, mapDigest(codeMap(dir)), "the code digest is that of the changed code");
    assert.equal(record?.faults?.sha256, faultsOf(dir), "the faults digest taken anew");
    assert.deepEqual(record?.model, model, "the model part as it was");
    // A run after it is as with nothing done.
    asUnchanged((await rerun(dir)).lines);
  });

  it("the same change committed is the same", async () => {
    const dir = await recorded();
    write(dir, SRC, COMMENTED_CODE);
    commitAll(dir, "a comment");
    saysThenNotRun((await rerun(dir)).lines, NO_AGENT);
  });

  it("a new file in the folder of the lock's code touches the code", async () => {
    const dir = await recorded();
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    saysThenNotRun((await rerun(dir)).lines, NO_AGENT);
  });

  it("that file named in a committed .gitignore touches the code all the same", async () => {
    const dir = await recorded({ ".gitignore": "src/extra.mjs\n" });
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    saysThenNotRun((await rerun(dir)).lines, NO_AGENT);
  });

  it("a file of the code made a link to a file of the same bytes is no change, and a comment added to that file is one", { skip: process.platform === "win32" }, async () => {
    // The declaration names the link itself, so the kept fault's path,
    // compared through links (guards-11), is among the binding's files
    // while the file it leads to, lib/lock.mjs, is named by none.
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src/lock.mjs\n");
    const dir = await recorded({ [DECLARATION]: declaration, "lib/lock.mjs": CODE });
    rmSync(`${dir}/${SRC}`);
    symlinkSync("../lib/lock.mjs", `${dir}/${SRC}`);
    commitAll(dir, "the code through a link");
    asUnchanged((await rerun(dir)).lines);
    write(dir, "lib/lock.mjs", COMMENTED_CODE);
    saysThenNotRun((await rerun(dir)).lines, NO_AGENT);
  });

  it("with code naming one file of the lock's code, a comment added to another copied file is no change", async () => {
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src\ncode:\n  - src/lock.mjs\n");
    const dir = await recorded({ [DECLARATION]: declaration, "src/other.mjs": "export const other = 1;\n" });
    write(dir, "src/other.mjs", "export const other = 1;\n// A comment.\n");
    asUnchanged((await rerun(dir)).lines);
  });

  it("with code: [], a comment added to a file of the lock's code touches the code", async () => {
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src\ncode: []\n");
    const dir = await recorded({ [DECLARATION]: declaration });
    write(dir, SRC, COMMENTED_CODE);
    saysThenNotRun((await rerun(dir)).lines, NO_AGENT);
  });

  it("a comment added to the binding's binding.mjs takes the model and proofs from the record and tries the kept fault again", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, MODULE, `${BINDING_MJS}// A comment.\n`);
    const ran = await rerun(dir);
    // The module is neither a model file nor code the rule depends on.
    assert.ok(!ran.lines.some((line) => line.startsWith("  Not brought")), ran.stdout);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    faultTried(ran.lines);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    const record = recordOf(dir);
    assert.equal(record?.faults?.sha256, faultsOf(dir), "the faults digest taken anew");
    assert.notEqual(record?.faults?.sha256, before?.faults?.sha256);
    assert.deepEqual([record?.model, record?.code], [before?.model, before?.code], "the model and code parts as they were");
  });

  it("a comment added to a file of the code and one to translation b: the change already revises the guard", async () => {
    const dir = await recorded();
    write(dir, SRC, COMMENTED_CODE);
    write(dir, B, swap(TRANSLATION_B, "EXTENDS Declaration\n", "EXTENDS Declaration\n\\* A comment.\n"));
    saysThenFour((await rerun(dir)).lines, AGAIN);
    assert.equal(read(dir, SRC), COMMENTED_CODE);
  });
});
