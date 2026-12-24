// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// An environment's layout at its root (environments-26, DR-165):
// `spex.yaml` and `spex.lock` at the root, and under `.spex/` what Spex
// installs and generates — the installed spec packages with their
// install record, and the skills an export mirrors — beside a
// `.gitignore` of `*`, so the reader commits the two files and Git never
// sees the installed tree.

import { existsSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { assertReplaceable, VersionConflictError, writeWorkingBytes, wrongEntry } from "../files.js";

/** The folder at an environment's root holding what Spex installs and
 * generates for it (environments-26). */
export const SPEX_DIR = ".spex";

/** `<root>/.spex/`. */
export function spexDir(root: string): string {
  return join(root, SPEX_DIR);
}

/** `<root>/.spex/packages/`: the installed spec packages and the install
 * record (environments-7). */
export function installedDir(root: string): string {
  return join(root, SPEX_DIR, "packages");
}

/** `<root>/.spex/skills/`: the generated and copied skills an export
 * mirrors into agent folders (environments-8). */
export function skillsDir(root: string): string {
  return join(root, SPEX_DIR, "skills");
}

const SPEX_GITIGNORE = "*\n";

/** `<root>/.spex` is a link, as a clone can carry one: what an install
 * replaces there would be another folder's (environments-99). */
export class LinkedSpexDirError extends Error {
  constructor(readonly path: string) {
    super(`${path} is a link, and Spex writes only in a folder of its own there \u2014 replace the link with a folder, or remove it, then retry`);
    this.name = "LinkedSpexDirError";
  }
}

/** Refuse a `<root>/.spex` that is a link, or is no folder, before
 * anything is written or removed in it (environments-99). */
export function assertOwnSpexDir(root: string): void {
  const dir = spexDir(root);
  if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) throw new LinkedSpexDirError(dir);
  const other = wrongEntry(dir, "folder");
  if (other) throw other;
}

/** Make `<root>/.spex/` with its `.gitignore` of one line, `*`, so Git
 * ignores everything in it (environments-26). The root itself is never
 * made: one gone meanwhile fails here. */
export function ensureSpexDir(root: string, report?: { changed: boolean }): string {
  const dir = spexDir(root);
  if (!existsSync(root)) throw new VersionConflictError(root);
  assertOwnSpexDir(root);
  mkdirSync(dir, { recursive: true });
  const ignore = join(dir, ".gitignore");
  assertReplaceable(ignore);
  let current: string | null = null;
  try { if (lstatSync(ignore).isFile()) current = readFileSync(ignore, "utf8"); } catch { current = null; }
  if (current !== SPEX_GITIGNORE) {
    // A replacement, never a write through a link a clone carries there
    // (environments-99).
    writeWorkingBytes(ignore, SPEX_GITIGNORE);
    if (report) report.changed = true;
  }
  return dir;
}
