// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66), DR-260, DR-265: `spex verify` on the
 * fixture committed to a Git repository with the check record a first
 * run wrote, where what was done since touches the lock's code, the
 * binding's module, or nothing the guard depends on. The rows on the
 * guard's model, its items, the record itself and the options the
 * command does not take are in `guards-record-model.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rmSync, symlinkSync } from "node:fs";
import { BINDING_YAML, CODE, MODULE, BINDING_MJS, DECLARATION, B, PROVED, RECORD_WRITTEN, SRC, commitAll, read, swap, useFixture, write } from "./guards-fixture.test.js";
import {
  COMMENTED_B,
  NOT_RUN_AGAIN,
  asUnchanged,
  commentedJs,
  faultTried,
  faultsOf,
  fourLines,
  noCodeChanged,
  passesOnNewCode,
  recordOf,
  recordStat,
  recorded,
  rerun,
} from "./guards-record-fixture.test.js";

useFixture();

const COMMENTED_CODE = commentedJs(CODE);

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

  it("a comment added to a file of the lock's code takes the model from the record, tries the kept fault, passes with no line that the code changed and records the code", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, SRC, COMMENTED_CODE);
    const ran = await rerun(dir);
    passesOnNewCode(dir, ran.lines, before);
    assert.equal(ran.code, 0, ran.stdout);
    // A run after it is as with nothing done.
    asUnchanged((await rerun(dir)).lines);
  });

  it("the same change committed is the same", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, SRC, COMMENTED_CODE);
    commitAll(dir, "a comment");
    passesOnNewCode(dir, (await rerun(dir)).lines, before);
  });

  it("a new file in the folder of the lock's code touches the code", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    passesOnNewCode(dir, (await rerun(dir)).lines, before);
  });

  it("that file named in a committed .gitignore touches the code all the same", async () => {
    const dir = await recorded({ ".gitignore": "src/extra.mjs\n" });
    const before = recordOf(dir);
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    passesOnNewCode(dir, (await rerun(dir)).lines, before);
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
    const before = recordOf(dir);
    write(dir, "lib/lock.mjs", COMMENTED_CODE);
    passesOnNewCode(dir, (await rerun(dir)).lines, before);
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
    const before = recordOf(dir);
    write(dir, SRC, COMMENTED_CODE);
    passesOnNewCode(dir, (await rerun(dir)).lines, before);
  });

  it("a comment added to the binding's binding.mjs takes the model and proofs from the record and tries the kept fault again", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, MODULE, `${BINDING_MJS}// A comment.\n`);
    const ran = await rerun(dir);
    // The module is neither a model file nor code the rule depends on.
    noCodeChanged(ran.lines);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    faultTried(ran.lines);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    const record = recordOf(dir);
    assert.equal(record?.faults?.sha256, faultsOf(dir), "the faults digest taken anew");
    assert.notEqual(record?.faults?.sha256, before?.faults?.sha256);
    assert.deepEqual([record?.model, record?.code], [before?.model, before?.code], "the model and code parts as they were");
  });

  it("a comment added to a file of the code and one to translation b: every step runs, with no line that the code changed", async () => {
    const dir = await recorded();
    write(dir, SRC, COMMENTED_CODE);
    write(dir, B, COMMENTED_B);
    fourLines((await rerun(dir)).lines, PROVED);
    assert.equal(read(dir, SRC), COMMENTED_CODE);
  });
});
