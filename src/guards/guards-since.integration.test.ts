// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66), DR-258: `spex verify --since <revision>`
 * with `SPEX_AGENT` unset, on the fixture committed to a Git
 * repository, where the change since the base touches the lock's code,
 * or touches nothing the guard depends on. The rows on the guard's
 * model, the base's items and the refusals are in
 * `guards-since-model.integration.test.ts`.
 */

import { describe, it } from "node:test";
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { BINDING_YAML, CODE, MODULE, BINDING_MJS, DECLARATION, B, TRANSLATION_B, SRC, commitAll, project, repository, swap, useFixture, write } from "./guards-fixture.test.js";
import { AGAIN, NO_AGENT, asUnchanged, based, saysThenFour, since } from "./guards-since-fixture.test.js";

useFixture();

/** A comment added to a file's text. */
const COMMENTED_CODE = `${CODE}// A comment.\n`;

describe("spex verify --since: what a change to the code touches (guards-66)", { concurrency: 2 }, () => {
  it("with no change since HEAD, the checks without the code are not run again", async () => {
    const dir = await based();
    const ran = await since(dir, ["--since", "HEAD"]);
    asUnchanged(ran.lines, "HEAD");
    for (const opening of ["  Approved since", "  Case steps changed since"]) {
      if (ran.lines.some((line) => line.startsWith(opening))) throw new Error(`no ${opening} line:\n${ran.stdout}`);
    }
  });

  it("a comment added to a file of the lock's code, not committed, names no agent and runs the four lines", async () => {
    const dir = await based();
    write(dir, SRC, COMMENTED_CODE);
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
  });

  it("the same change committed, from HEAD~1, is the same", async () => {
    const dir = await based();
    write(dir, SRC, COMMENTED_CODE);
    commitAll(dir, "a comment");
    saysThenFour((await since(dir, ["--since=HEAD~1"])).lines, NO_AGENT);
  });

  it("a new untracked file in the folder of the lock's code touches the code", async () => {
    const dir = await based();
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
  });

  it("that file named in a committed .gitignore touches the code all the same", async () => {
    const dir = await based({ ".gitignore": "src/extra.mjs\n" });
    write(dir, "src/extra.mjs", "export const extra = 1;\n");
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
  });

  it("a file of the code committed as a link is read by the file it leads to", { skip: process.platform === "win32" }, async () => {
    // The declaration names the link itself, so the kept fault's path,
    // compared through links (guards-11), is among the binding's files
    // while the file it leads to, lib/lock.mjs, is named by none.
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src/lock.mjs\n");
    const dir = await based({ [DECLARATION]: declaration, "lib/lock.mjs": CODE });
    rmSync(`${dir}/${SRC}`);
    symlinkSync("../lib/lock.mjs", `${dir}/${SRC}`);
    commitAll(dir, "the code through a link");
    write(dir, "lib/lock.mjs", COMMENTED_CODE);
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
  });

  it("a folder of the code committed as a link, emptied or replaced by an empty folder, touches the code", { skip: process.platform === "win32" }, async () => {
    // What lay through the link at the base has no path in the base's
    // tree, so it cannot be shown to hold the base's bytes (guards-62).
    for (const change of ["emptied", "replaced"] as const) {
      const dir = await project({ "lib/x.mjs": "export const x = 1;\n" });
      symlinkSync("../lib", `${dir}/src/impl`);
      repository(dir);
      if (change === "emptied") rmSync(`${dir}/lib/x.mjs`);
      else {
        rmSync(`${dir}/src/impl`);
        mkdirSync(`${dir}/src/impl`);
      }
      saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
    }
  });

  it("with code naming one file of the lock's code, a comment added to another copied file is no change", async () => {
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src\ncode:\n  - src/lock.mjs\n");
    const dir = await based({ [DECLARATION]: declaration, "src/other.mjs": "export const other = 1;\n" });
    write(dir, "src/other.mjs", "export const other = 1;\n// A comment.\n");
    asUnchanged((await since(dir, ["--since", "HEAD"])).lines, "HEAD");
  });

  it("with code: [], a comment added to a file of the lock's code touches the code", async () => {
    const declaration = swap(BINDING_YAML, "files:\n  - src\n", "files:\n  - src\ncode: []\n");
    const dir = await based({ [DECLARATION]: declaration });
    write(dir, SRC, COMMENTED_CODE);
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, NO_AGENT);
  });

  it("a comment added to the binding's binding.mjs is no change: the module is no code the rule depends on", async () => {
    const dir = await based();
    write(dir, MODULE, `${BINDING_MJS}// A comment.\n`);
    asUnchanged((await since(dir, ["--since", "HEAD"])).lines, "HEAD");
  });

  it("a comment added to a file of the code and one to translation b: the change already revises the guard", async () => {
    const dir = await based();
    write(dir, SRC, COMMENTED_CODE);
    write(dir, B, swap(TRANSLATION_B, "EXTENDS Declaration\n", "EXTENDS Declaration\n\\* A comment.\n"));
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, AGAIN);
  });
});
