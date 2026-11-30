// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-12, guards-28), DR-252: the copy a run
 * checks. It is made in a fresh folder under the OS temp folder: the
 * binding's `files` and the binding's own folder at the paths they
 * have in the project, links followed, every `node_modules` and
 * `.git` folder left out, and the project's `node_modules` folders
 * linked in so the copy uses the installed dependencies. Beside the
 * copy, outside it, stand its temp folder and the empty folder of
 * records a probe writes into.
 *
 * Nothing is written in the project. Every folder made here is
 * removed when its checks end, and whatever is left is removed when
 * the process exits, however it exits.
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { byText } from "./types.js";

/** One copy and the folders made beside it. */
export type Copy = {
  /** The fresh folder that holds everything below. */
  home: string;
  /** The copied files: the working folder of every check. */
  folder: string;
  /** An empty folder given to the copy's processes as their temp
   * folder, so what they leave there goes with the copy. */
  scratch: string;
  /** An empty folder beside the copy, outside it, that SPEX_RECORDS
   * names to the project's tests: a probe writes its lines there. */
  records: string;
  /** One SHA-256 over the sorted relative paths and the bytes of
   * everything copied, before any patch. */
  digest: string;
  /** Every file copied, by its path from the root, in order. */
  files: readonly string[];
};

/** Entries that never go into a copy, whatever they are: the
 * project's installed dependencies and its Git folder, which a copy
 * links or leaves, and the file a Mac leaves in a folder it showed. */
const LEFT_OUT: ReadonlySet<string> = new Set(["node_modules", ".git", ".DS_Store"]);

/** Whether an entry of this name is left out of every copy. A guard's
 * inputs leave out the same entries of a binding's folder, so that a
 * copy holds exactly the files the inputs name (guards-12, guards-14). */
export function leftOut(name: string): boolean {
  return LEFT_OUT.has(name);
}

/** Whether the real path `real` is `base` or under it. Both are given
 * as `realpathSync.native` gives them, which on Windows is the long
 * name on either side. */
export function inside(base: string, real: string): boolean {
  return real === base || real.startsWith(base.endsWith(sep) ? base : base + sep);
}

const live = new Set<string>();
let hooked = false;

/** Remove every copy still standing. Safe to call at any time. */
export function removeCopies(): void {
  for (const home of [...live]) removeHome(home);
}

function removeHome(home: string): void {
  live.delete(home);
  try {
    // A linked node_modules is unlinked, never followed.
    rmSync(home, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Nothing more can be done for a temp folder that will not go.
  }
}

/** Remove one copy. */
export function removeCopy(copy: Copy): void {
  removeHome(copy.home);
}

/**
 * A fresh folder under the OS temp folder for what a run writes
 * beside its copies: the TLA+ files it generates and what TLC leaves.
 * It is removed with the copies, however the process exits.
 */
export function makeHome(): string {
  const home = realpathSync.native(mkdtempSync(join(tmpdir(), "spex-verify-")));
  live.add(home);
  if (!hooked) {
    hooked = true;
    process.on("exit", removeCopies);
  }
  return home;
}

/** Remove a folder `makeHome` made. */
export function removeFolder(home: string): void {
  removeHome(home);
}

/**
 * `text` with every path into a copy told relative to the copy's
 * folder, as a path or as a `file:` URL: `src/lock.mjs` for a copied
 * file, `.` for the folder itself and `../tmp/…` for what lies in the
 * copy's temp folder. `home` is the copy's fresh folder, whose name is
 * new in every run, so a cause told this way is the same in every run
 * (guards-36).
 */
export function relativeToCopy(text: string, home: string): string {
  const folder = join(home, "copy");
  const swap = (told: string, prefix: string, slash: string, inside: string, alone: string): string =>
    told.split(prefix + slash).join(inside).split(prefix).join(alone);
  let told = text;
  told = swap(told, pathToFileURL(folder).href, "/", "", ".");
  told = swap(told, folder, sep, "", ".");
  told = swap(told, pathToFileURL(home).href, "/", "../", "..");
  told = swap(told, home, sep, `..${sep}`, "..");
  return told;
}

function abs(base: string, path: string): string {
  return path === "" ? base : join(base, ...path.split("/"));
}

function isDir(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/** The folders above `path`, the root (`""`) first. */
function above(path: string): string[] {
  const parts = path.split("/");
  return parts.map((_, index) => parts.slice(0, index).join("/"));
}

/**
 * Copy `path` (a file or a folder, relative to the root) from the
 * project into the copy. `files` gathers every file copied and
 * `folders` every folder walked; `held` is the chain of real folders
 * being walked, so a link back into it is refused and not followed
 * for ever. `base` is the project's real path: a link is followed
 * only where it leads, so an entry that leads out of the project is
 * refused, and a copy holds nothing a fresh checkout would lack.
 */
function copyEntry(
  root: string,
  base: string,
  folder: string,
  path: string,
  files: Set<string>,
  folders: Set<string>,
  held: readonly string[],
): void {
  const from = abs(root, path);
  const to = abs(folder, path);
  const stat = statSync(from);
  const real = realpathSync.native(from);
  if (!inside(base, real)) throw new Error(`${path} leads out of the project`);
  if (stat.isDirectory()) {
    if (held.includes(real)) throw new Error(`${path} links back to a folder that holds it`);
    folders.add(path);
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from).sort(byText)) {
      if (leftOut(name)) continue;
      copyEntry(root, base, folder, `${path}/${name}`, files, folders, [...held, real]);
    }
  } else if (stat.isFile()) {
    mkdirSync(dirname(to), { recursive: true });
    // The file's mode, and its owner may write it: a kept fault's
    // patch changes the copy of a file the project keeps read-only.
    writeFileSync(to, readFileSync(from), { mode: (stat.mode & 0o777) | 0o200 });
    files.add(path);
  }
}

/** One SHA-256 over each path and its bytes, paths in order. */
function digestOf(folder: string, files: readonly string[]): string {
  const hash = createHash("sha256");
  for (const path of files) {
    const bytes = readFileSync(abs(folder, path));
    hash.update(`${path}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest("hex");
}

/**
 * Make a copy of `paths` (files and folders relative to `root`) in a
 * fresh folder under the OS temp folder (guards-12, steps 1 to 3).
 * Every folder of the copy whose project counterpart holds a
 * `node_modules` gets a link to it, as does the root and each folder
 * above a copied path. An error leaves no folder behind.
 */
export function makeCopy(root: string, paths: readonly string[]): Copy {
  const home = realpathSync.native(mkdtempSync(join(tmpdir(), "spex-guard-")));
  live.add(home);
  if (!hooked) {
    hooked = true;
    process.on("exit", removeCopies);
  }
  try {
    const folder = join(home, "copy");
    const scratch = join(home, "tmp");
    const records = join(home, "records");
    mkdirSync(folder);
    mkdirSync(scratch);
    mkdirSync(records);
    const files = new Set<string>();
    const folders = new Set<string>();
    const base = realpathSync.native(root);
    for (const path of paths) {
      for (const parent of above(path)) folders.add(parent);
      copyEntry(root, base, folder, path, files, folders, []);
    }
    for (const path of folders) {
      const modules = join(abs(root, path), "node_modules");
      if (!isDir(modules)) continue;
      mkdirSync(abs(folder, path), { recursive: true });
      // A junction on Windows, which needs no special right.
      symlinkSync(modules, join(abs(folder, path), "node_modules"), "junction");
    }
    const copied = [...files].sort(byText);
    return { home, folder, scratch, records, digest: digestOf(folder, copied), files: copied };
  } catch (error) {
    removeHome(home);
    throw new Error(relativeToCopy(error instanceof Error ? error.message : String(error), home));
  }
}
