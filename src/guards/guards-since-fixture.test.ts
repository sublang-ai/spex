// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66, guards-67), DR-258: what the suites of
 * `spex verify --since` share. The fixture project of
 * `guards-fixture.test.ts` is committed to a Git repository the suite
 * makes, changed since that base, and verified with `SPEX_AGENT` unset;
 * every run leaves the project's files, `git status --porcelain` and
 * `HEAD` as they were. This file holds no test: it is named as one so
 * that it stays out of the published package.
 */

import assert from "node:assert/strict";
import { readFileSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { CASES_OK, AGREE, GUARD, PROOFS_OK, block, filesOf, git, project, repository, spex, type Change, type Ran } from "./guards-fixture.test.js";

/** The line in place of the four lines on the checks without the code. */
export function notRunAgain(revision: string): string {
  return `  Not run again: the model check and the proofs, unchanged since ${revision}.`;
}

export const NO_AGENT = "  Not brought in step: SPEX_AGENT names no agent.";
export const AGAIN = "  Not brought in step again: the change already revises the guard.";

/** The fixture with `change` made, approved, and committed to a Git
 * repository of its own: the base. */
export async function based(change: Change = {}, options: { approve?: boolean } = {}): Promise<string> {
  const dir = await project(change, options);
  repository(dir);
  return dir;
}

/** Run `spex verify` with `args` in `dir`, `SPEX_AGENT` unset, and
 * check that the run left the project's files, and in a Git repository
 * `git status --porcelain` and `HEAD`, as they were (guards-28). */
export async function since(
  dir: string,
  args: string[],
  options: { git?: boolean; env?: Record<string, string | null>; stale?: string } = {},
): Promise<Ran & { lines: string[] }> {
  const inGit = options.git !== false;
  const status = inGit ? git(dir, ["status", "--porcelain"]) : "";
  const head = inGit ? git(dir, ["rev-parse", "HEAD"]) : "";
  // `git status` refreshes the index; a tracked file then given another
  // time, its bytes unchanged, leaves the index out of date, which a
  // Git command that refreshes it would write (guards-28).
  if (options.stale !== undefined) {
    const past = new Date(Date.now() - 3_600_000);
    utimesSync(join(dir, options.stale), past, past);
  }
  const index = join(dir, ".git", "index");
  const indexBefore = inGit ? { bytes: readFileSync(index), mtime: statSync(index).mtimeMs } : null;
  const files = filesOf(dir);
  const ran = await spex(dir, ["verify", ...args], { env: { SPEX_AGENT: null, ...options.env } });
  if (indexBefore !== null) {
    assert.ok(readFileSync(index).equals(indexBefore.bytes), "the run leaves .git/index as it was");
    assert.equal(statSync(index).mtimeMs, indexBefore.mtime, "and its time");
  }
  assert.deepEqual(filesOf(dir), files, "the run leaves the project's files as they were");
  if (inGit) {
    assert.equal(git(dir, ["status", "--porcelain"]), status, "and git status --porcelain");
    assert.equal(git(dir, ["rev-parse", "HEAD"]), head, "and HEAD");
  }
  const lines = ran.stdout.includes(GUARD) ? block(ran.stdout) : [];
  return { ...ran, lines };
}

/** The block holds the four lines from `Cases, without the code:` to
 * `Proofs:`, in order, and no line on what was not run again. */
export function fourLines(lines: string[], exact = true): void {
  const at = (opening: string): number => {
    const found = lines.findIndex((line) => line.startsWith(opening));
    assert.ok(found >= 0, `the block holds ${JSON.stringify(opening)}:\n${lines.join("\n")}`);
    return found;
  };
  const cases = at("  Cases, without the code:");
  const compared = at("  Translations against each other:");
  const model = at("  On the model:");
  const proofs = at("  Proofs:");
  assert.ok(cases < compared && compared < model && model < proofs, lines.join("\n"));
  if (exact) {
    assert.equal(lines[cases], CASES_OK);
    assert.equal(lines[compared], AGREE);
    assert.equal(lines[proofs], PROOFS_OK);
  }
  assert.ok(!lines.some((line) => line.startsWith("  Not run again")), lines.join("\n"));
}

/** The block is as with no change: no line on the agent, `Approval:
 * approved`, then the line in place of the four. */
export function asUnchanged(lines: string[], revision: string): void {
  assert.equal(lines[0], `${GUARD} — checks the rule lock-3:`, lines.join("\n"));
  assert.deepEqual(lines.slice(3, 5), ["  Approval: approved", notRunAgain(revision)], lines.join("\n"));
  for (const opening of ["  Cases, without the code:", "  Translations against each other:", "  On the model:", "  Proofs:", "  Not brought"]) {
    assert.ok(!lines.some((line) => line.startsWith(opening)), `no ${JSON.stringify(opening)} line:\n${lines.join("\n")}`);
  }
}

/** The block says `line` after the sentence, then holds the four lines. */
export function saysThenFour(lines: string[], line: string | null, exact = true): void {
  if (line === null) assert.ok(!lines.some((one) => one.startsWith("  Not brought")), `no line on the agent:\n${lines.join("\n")}`);
  else assert.equal(lines[3], line, lines.join("\n"));
  fourLines(lines, exact);
}
