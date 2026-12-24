// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-105), DR-270: `spex guard read` prints what the
 * built package's `readGuards` returns for the current folder, as
 * JSON, whatever the entries hold, in the fixture project of
 * `guards-fixture.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { readGuards, type GuardEntry } from "@sublang/spex/guards";
import { GUARD, GUARD_FILE, GUARD_YAML, SPEC, SPEC_FILE, filesOf, project, repository, scratch, spex, swap, useFixture, write } from "./guards-fixture.test.js";

useFixture();

const USAGE = "Usage: spex guard read";

/** No tool is there to run: reading needs none (guards-104). The path
 * names one folder, which holds nothing. */
function noTools(): Record<string, string | null> {
  const empty = join(scratch, "read-no-tools");
  mkdirSync(empty, { recursive: true });
  return { PATH: empty, JAVA_HOME: null, SPEX_TLAPM: null, SPEX_TLC_JAR: join("no", "such.jar") };
}

/** Git and no tool of a run: the path names one folder, which holds
 * nothing but a stand-in that hands each command to the machine's Git. */
function gitAlone(): Record<string, string | null> {
  const bin = join(scratch, "read-git-alone");
  mkdirSync(bin, { recursive: true });
  const windows = process.platform === "win32";
  const real = (process.env.PATH ?? "")
    .split(delimiter)
    .filter((folder) => folder !== "")
    .map((folder) => join(folder, windows ? "git.exe" : "git"))
    .find((file) => existsSync(file));
  assert.ok(real, "the suite needs Git on PATH");
  if (windows) writeFileSync(join(bin, "git.cmd"), `@"${real}" %*\r\n`);
  else writeFileSync(join(bin, "git"), `#!/bin/sh\nexec "${real}" "$@"\n`, { mode: 0o755 });
  return { ...noTools(), PATH: bin };
}

/** What the command prints for the entries the library returns. */
function printed(entries: GuardEntry[]): string {
  return `${JSON.stringify(entries, null, 2)}\n`;
}

/** Run the command in `dir`: it exits 0, says nothing on standard
 * error, leaves the project's files as they were and prints the
 * library's entries, which are returned. */
async function reads(dir: string): Promise<{ stdout: string; entries: GuardEntry[] }> {
  const before = filesOf(dir);
  const ran = await spex(dir, ["guard", "read"], { env: noTools() });
  assert.equal(ran.stderr, "");
  assert.equal(ran.code, 0, ran.stdout);
  assert.deepEqual(filesOf(dir), before, "the project's files are as they were");
  const entries = readGuards(dir);
  assert.equal(ran.stdout, printed(entries), "the command prints the library's entries, indented by two spaces, with a line feed at the end");
  return { stdout: ran.stdout, entries };
}

describe("spex guard read", { concurrency: 3 }, () => {
  it("prints what readGuards returns as JSON, the same bytes on a second run, with nothing changed in the project", async () => {
    const dir = await project();
    const first = await reads(dir);
    assert.equal(first.entries.length, 1);
    assert.equal(first.entries[0]!.name, GUARD);
    assert.equal(first.entries[0]!.approval.state, "approved");
    assert.deepEqual(first.entries[0]!.problems, []);
    assert.ok(first.stdout.startsWith(`[\n  {\n    "name": "${GUARD}",\n`), first.stdout.slice(0, 80));
    const second = await reads(dir);
    assert.equal(second.stdout, first.stdout, "the same files give the same bytes");
  });

  it("exits 0 whatever the entries hold: an approval that changed, a guard that cannot be read", async () => {
    const edited = await project();
    write(edited, SPEC_FILE, swap(SPEC, "comes first among", "comes first of all among"));
    const changed = await reads(edited);
    assert.equal(changed.entries[0]!.approval.state, "changed");
    assert.deepEqual(changed.entries[0]!.approval.changed, ["item lock-4"]);
    assert.deepEqual(changed.entries[0]!.problems, []);

    const broken = await project({ [GUARD_FILE]: swap(GUARD_YAML, "binding: lock", "binding: gone") }, { approve: false });
    const unread = await reads(broken);
    assert.equal(unread.entries[0]!.approval.state, "unknown");
    assert.equal(unread.entries[0]!.binding, null);
    assert.ok(unread.entries[0]!.problems.length > 0, "the entry holds the problem");
  });

  it("prints an empty list in a folder with no guards/", async () => {
    const dir = join(scratch, "read-no-guards");
    mkdirSync(dir, { recursive: true });
    const read = await reads(dir);
    assert.equal(read.stdout, "[]\n");
  });

  it("prints the root's guards in a folder below it, with Git there to tell the root", async () => {
    const dir = await project();
    repository(dir);
    const below = join(dir, "src");
    const ran = await spex(below, ["guard", "read"], { env: gitAlone() });
    assert.equal(ran.stderr, "");
    assert.equal(ran.code, 0, ran.stdout);
    const entries = readGuards(dir);
    assert.deepEqual(entries.map((entry) => entry.name), [GUARD]);
    assert.equal(ran.stdout, printed(entries));
    assert.deepEqual(readGuards(below), [], "the library reads the folder it is given");
  });

  it("refuses a word after the command and an unknown option with the usage line", async () => {
    const dir = await project({}, { approve: false });
    const before = filesOf(dir);
    for (const [word, cause] of [
      [GUARD, `unexpected argument ${GUARD}`],
      ["--json", "unknown option --json"],
    ] as const) {
      const ran = await spex(dir, ["guard", "read", word], { env: noTools() });
      assert.equal(ran.code, 1, word);
      assert.equal(ran.stdout, "", word);
      assert.equal(ran.stderr, `spex guard read: ${cause}\n${USAGE}\n`);
    }
    assert.deepEqual(filesOf(dir), before);
  });

  // A folder's mode keeps no one out on Windows, nor a superuser anywhere.
  const kept = process.platform === "win32" || process.getuid?.() === 0;
  it("says what the system said where guards/ cannot be listed", { skip: kept }, async () => {
    const dir = join(scratch, "read-unlisted");
    const guards = join(dir, "guards");
    mkdirSync(join(guards, GUARD), { recursive: true });
    chmodSync(guards, 0o000);
    try {
      const ran = await spex(dir, ["guard", "read"], { env: noTools() });
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.match(ran.stderr, /^spex guard read: EACCES\b[^\n]*\n$/);
    } finally {
      chmodSync(guards, 0o755);
    }
  });
});
