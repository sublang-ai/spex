// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66), DR-258: `spex verify --since <revision>`
 * with `SPEX_AGENT` unset, on the fixture committed to a Git
 * repository, where the change since the base touches the guard's
 * model: its files, its items, or the approval record and the cases'
 * steps the base holds; and the refusals of `--since`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import {
  A,
  B,
  BINDING_YAML,
  DECLARATION,
  GETS,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  NOT_PROVED,
  PROOF_B,
  PROOF_B_FILE,
  PROOFS,
  PROVED,
  SPEC,
  SPEC_FILE,
  TRANSLATION_A,
  TRANSLATION_B,
  WAITS,
  commitAll,
  project,
  repository,
  spex,
  swap,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { asUnchanged, based, saysThenFour, since } from "./guards-since-fixture.test.js";

useFixture();

const USAGE = "Usage: spex verify [--since <revision>] [--keep <folder>] [<guard>…]";

/** A comment line added after a TLA+ file's `EXTENDS` line. */
function commented(text: string, extends_: string): string {
  return swap(text, `${extends_}\n`, `${extends_}\n\\* A comment.\n`);
}

describe("spex verify --since: what a change to the model touches (guards-66)", { concurrency: 2 }, () => {
  it("a third translation, untracked and named in a committed .gitignore, touches the model", async () => {
    const dir = await based({ ".gitignore": "guards/lock-9/translations/c.tla\n" });
    write(dir, "guards/lock-9/translations/c.tla", TRANSLATION_B.replace("---- MODULE b ----", "---- MODULE c ----"));
    saysThenFour((await since(dir, ["--since", "HEAD"])).lines, null, false);
  });

  it("a comment added to a translation, a proof file, the guard file or binding.yaml touches the model, one in each run", async () => {
    const changes = [
      { [A]: commented(TRANSLATION_A, "EXTENDS Declaration, Naturals, FiniteSets") },
      { [PROOF_B_FILE]: commented(PROOF_B, "EXTENDS SpexStatements_b, TLAPS") },
      { [GUARD_FILE]: `${GUARD_YAML}# A comment.\n` },
      { [DECLARATION]: `${BINDING_YAML}# A comment.\n` },
    ];
    for (const change of changes) {
      const dir = await based();
      for (const [path, text] of Object.entries(change)) write(dir, path, text);
      saysThenFour((await since(dir, ["--since", "HEAD"])).lines, null);
    }
  });

  it("a proofs folder committed as a link, emptied or replaced by an empty folder, touches the model", { skip: process.platform === "win32" }, async () => {
    // What lay through the link at the base has no path in the base's
    // tree, so it cannot be shown to hold the base's bytes (guards-62).
    for (const change of ["emptied", "replaced"] as const) {
      const dir = await project();
      mkdirSync(`${dir}/shared`);
      renameSync(`${dir}/${PROOFS}`, `${dir}/shared/proofs`);
      symlinkSync("../../shared/proofs", `${dir}/${PROOFS}`);
      repository(dir);
      if (change === "emptied") for (const name of readdirSync(`${dir}/shared/proofs`)) rmSync(`${dir}/shared/proofs/${name}`);
      else {
        rmSync(`${dir}/${PROOFS}`);
        mkdirSync(`${dir}/${PROOFS}`);
      }
      const ran = await since(dir, ["--since", "HEAD"]);
      saysThenFour(ran.lines, null, false);
      assert.ok(!ran.lines.includes("  Passes"), ran.stdout);
    }
  });

  it("a word of the item the rule cites changed touches the model and is not approved", async () => {
    const dir = await based();
    write(dir, SPEC_FILE, swap(SPEC, "who comes first", "who stands first"));
    const ran = await since(dir, ["--since", "HEAD"]);
    saysThenFour(ran.lines, null);
    assert.equal(ran.lines[3], "  Approval: not approved — changed: item lock-4", ran.stdout);
  });

  it("a word changed of another item of the package file that neither item cites is no change", async () => {
    const other = swap(SPEC, "## Verification\n", "### lock-5\n\nWhen the lock is reset, the lock shall be free.\n\n## Verification\n");
    const dir = await based({ [SPEC_FILE]: other });
    write(dir, SPEC_FILE, swap(other, "shall be free", "shall be open"));
    asUnchanged((await since(dir, ["--since", "HEAD"])).lines, "HEAD");
  });

  it("a word of the rule changed and approved again, committed: approved since the base", async () => {
    const dir = await based();
    write(dir, SPEC_FILE, swap(SPEC, "refuse the taker", "deny the taker"));
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    commitAll(dir, "the rule reworded");
    const ran = await since(dir, ["--since", "HEAD~1"]);
    saysThenFour(ran.lines, null);
    assert.deepEqual(ran.lines.slice(3, 5), ["  Approval: approved", "  Approved since HEAD~1: lock-3"], ran.stdout);
    assert.equal(ran.lines.at(-1), PROVED ? "  Passes" : `  Does not pass — ${NOT_PROVED.join("; ")}`);
  });

  it("a field added to the forbidden case's last step and a permitted step's keys reordered: only the forbidden case's steps changed", async () => {
    const dir = await based();
    let file = swap(GUARD_YAML, "{ event: take, params: { who: bob }, effect: { granted: true } }", "{ event: take, params: { who: bob }, effect: { granted: true, holder: ann } }");
    file = swap(file, "      - { event: take, params: { who: ann }, effect: { granted: true } }", "      - { params: { who: ann }, effect: { granted: true }, event: take }");
    write(dir, GUARD_FILE, file);
    commitAll(dir, "the steps of the cases");
    const ran = await since(dir, ["--since", "HEAD~1"]);
    saysThenFour(ran.lines, null);
    assert.deepEqual(ran.lines.slice(3, 5), ["  Approval: approved", `  Case steps changed since HEAD~1: "${GETS}"`], ran.stdout);
    assert.ok(!ran.lines.some((line) => line.includes(WAITS) && line.startsWith("  Case steps")), ran.stdout);
  });

  it("a guard file that is not YAML: the guard's name and its Cannot be checked line alone", async () => {
    const dir = await based();
    write(dir, GUARD_FILE, "format: [\n");
    const ran = await since(dir, ["--since", "HEAD"]);
    assert.equal(ran.lines[0], GUARD, ran.stdout);
    assert.ok(ran.lines.length >= 2 && ran.lines.slice(1).every((line) => line.startsWith("  Cannot be checked — ") || line.startsWith("    ")), ran.stdout);
    assert.ok(ran.lines[1].startsWith("  Cannot be checked — "), ran.stdout);
    assert.equal(ran.code, 1);
  });
});

describe("spex verify --since: refused before any guard (guards-66)", { concurrency: 2 }, () => {
  it("--since with no revision after it", async () => {
    const dir = await based();
    for (const args of [["--since"], ["--since="]]) {
      const ran = await since(dir, args);
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.equal(ran.stderr, `spex verify: --since needs a revision\n${USAGE}\n`);
    }
  });

  it("--since no-such-branch", async () => {
    const dir = await based();
    const ran = await since(dir, ["--since", "no-such-branch"]);
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, "spex verify: --since no-such-branch: Git does not resolve it to a commit\n");
  });

  it("the fixture outside any Git repository, --since HEAD", async () => {
    const dir = await project();
    const ran = await since(dir, ["--since", "HEAD"], { git: false });
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, "spex verify: --since HEAD: the project is in no Git work tree\n");
  });
});
