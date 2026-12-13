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
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, parse, relative, sep } from "node:path";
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
   * everything copied, with whether its owner may execute each file,
   * before any patch. */
  digest: string;
  /** One SHA-256 over that digest and the mode of every file and
   * folder copied: what a kept fault's copy is held to, so that a
   * mode changed since the copy of the code was made is a change, as
   * changed bytes are. It is told nowhere: all of a mode but the
   * owner's right to execute differs from one checkout to the next. */
  state: string;
  /** Every file copied, by its path from the root, in order. */
  files: readonly string[];
  /** Where a link led and each link met on the way to a copied entry,
   * by its path from the root, in order: these decide what was copied
   * and may be no part of the declared paths, so Git is asked about
   * them too (guards-26). */
  linked: readonly string[];
};

/** Entries that never go into a copy, whatever they are: the
 * project's installed dependencies and its Git folder, which a copy
 * links or leaves, and the file a Mac leaves in a folder it showed. */
const LEFT_OUT: ReadonlySet<string> = new Set(["node_modules", ".git", ".DS_Store"]);

/** Whether an entry of this name is left out of every copy. A loaded
 * binding leaves out the same entries of its folder, so that a copy
 * holds exactly the files the binding held when it was loaded
 * (guards-12). */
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
  // A linked node_modules is unlinked, never followed.
  const remove = (): void => rmSync(home, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  try {
    remove();
  } catch {
    try {
      // A copied folder keeps the project's mode, and one its owner
      // may not write cannot be emptied until he may.
      unlock(home);
      remove();
    } catch {
      // Nothing more can be done for a temp folder that will not go.
    }
  }
}

/** Give the owner every right in `dir` and in each folder under it,
 * links not followed. */
function unlock(dir: string): void {
  chmodSync(dir, 0o700);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) unlock(join(dir, entry.name));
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
 * Add to `linked` every link met on the way from the project's real
 * path `base` to `path`, one above it and one that a link's own text
 * passes through among them, each by its real place in the project:
 * each decides what is copied, and may be no part of a declared path.
 */
function linksOn(base: string, path: string, linked: Set<string>): void {
  // `at` holds no link: each one met is replaced by where it leads.
  let at = base;
  let rest = path.split("/");
  // No more links than a system follows before it calls them a loop.
  for (let hops = 0; rest.length > 0 && hops <= 40; ) {
    const part = rest.shift() as string;
    if (part === "" || part === ".") continue;
    if (part === "..") {
      at = dirname(at);
      continue;
    }
    const next = join(at, part);
    let target: string;
    try {
      if (!lstatSync(next).isSymbolicLink()) {
        at = next;
        continue;
      }
      target = readlinkSync(next);
    } catch {
      // Not there, or not to be read: the copy itself says so.
      return;
    }
    hops += 1;
    if (inside(base, next)) linked.add(relative(base, next).split(sep).join("/"));
    const start = parse(target).root;
    rest = [...target.slice(start.length).split(sep === "/" ? "/" : /[\\/]/), ...rest];
    if (start !== "") at = start;
  }
}

/** The code digest uses the bytes we copy, except under a real
 * folder (guards/) whose files never count, even through a link. */
type CodeInputs = { exclude: string; add(path: string, bytes: Buffer): void };

/**
 * Copy `path` (a file or a folder, relative to the root) from the
 * project into the copy. `files` gathers every file copied and
 * `folders` every folder walked; `held` is the chain of real folders
 * being walked, so a link back into it is refused and not followed
 * for ever. `base` is the project's real path: a link is followed
 * only where it leads, so an entry that leads out of the project is
 * refused, and a copy holds nothing a fresh checkout would lack.
 * `expected` is the real path the entry has where no link is met on
 * the way to it; where it has another, a link led there, and `linked`
 * gathers the place and every link met on the way. `modes` gathers
 * the mode of each folder copied, given to it once the copy is whole.
 */
function copyEntry(
  root: string,
  base: string,
  folder: string,
  path: string,
  expected: string,
  files: Set<string>,
  folders: Set<string>,
  linked: Set<string>,
  held: readonly string[],
  modes: Map<string, number>,
  code?: CodeInputs,
): void {
  const from = abs(root, path);
  const to = abs(folder, path);
  const stat = statSync(from);
  const real = realpathSync.native(from);
  if (!inside(base, real)) throw new Error(`${path} leads out of the project`);
  if (code && inside(code.exclude, real)) code = undefined;
  if (real !== expected) {
    linksOn(base, path, linked);
    linked.add(relative(base, real).split(sep).join("/"));
  }
  if (stat.isDirectory()) {
    if (held.includes(real)) throw new Error(`${path} links back to a folder that holds it`);
    folders.add(path);
    modes.set(path, stat.mode & 0o777);
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from).sort(byText)) {
      if (leftOut(name)) continue;
      copyEntry(root, base, folder, `${path}/${name}`, join(real, name), files, folders, linked, [...held, real], modes, code);
    }
  } else if (stat.isFile()) {
    // A file an earlier declared path already brought is copied once.
    if (files.has(path)) return;
    mkdirSync(dirname(to), { recursive: true });
    // The file's own mode, whatever the mask of this process: the code
    // in a copy meets its files as the project keeps them, a read-only
    // one read-only.
    const bytes = readFileSync(from);
    code?.add(path, bytes);
    writeFileSync(to, bytes, { mode: stat.mode & 0o777 });
    chmodSync(to, stat.mode & 0o777);
    files.add(path);
  }
}

/** One SHA-256 over each path and its bytes, paths in order, with a
 * mark for a file its owner may execute: the one thing of a file's
 * mode that changes what running the code does and that Git keeps. */
function digestOf(folder: string, files: readonly string[]): string {
  const hash = createHash("sha256");
  for (const path of files) {
    const file = abs(folder, path);
    const bytes = readFileSync(file);
    hash.update(`${path}\0${bytes.length}\0`);
    if ((statSync(file).mode & 0o100) !== 0) hash.update("x\0");
    hash.update(bytes);
  }
  return hash.digest("hex");
}

/** One SHA-256 over the digest of the copied files and the mode of
 * each file and each folder copied. */
function stateOf(folder: string, digest: string, files: readonly string[], folders: readonly (readonly [string, number])[]): string {
  const hash = createHash("sha256");
  hash.update(`${digest}\0`);
  for (const path of files) hash.update(`${path}\0${statSync(abs(folder, path)).mode & 0o777}\0`);
  for (const [path, mode] of folders) hash.update(`${path}/\0${mode}\0`);
  return hash.digest("hex");
}

/**
 * Make a copy of `paths` (files and folders relative to `root`) in a
 * fresh folder under the OS temp folder (guards-12, steps 1 to 3).
 * Every folder of the copy whose project counterpart holds a
 * `node_modules` gets a link to it, as does the root and each folder
 * above a copied path. An error leaves no folder behind.
 */
export function makeCopy(root: string, paths: readonly string[], code?: CodeInputs): Copy {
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
    const linked = new Set<string>();
    const modes = new Map<string, number>();
    const base = realpathSync.native(root);
    for (const path of paths) {
      for (const parent of above(path)) {
        folders.add(parent);
        // The root and each folder above a declared path stand for a
        // folder of the project too, and take its mode as a copied
        // folder does: code may write beside a declared file only
        // where the project lets it.
        if (!modes.has(parent)) modes.set(parent, statSync(abs(root, parent)).mode & 0o777);
        // It stands in the copy whatever the declared path is: one
        // that is neither a file nor a folder is left out below it.
        mkdirSync(abs(folder, parent), { recursive: true });
      }
      copyEntry(root, base, folder, path, join(base, ...path.split("/")), files, folders, linked, [], modes, code);
    }
    for (const path of folders) {
      const modules = join(abs(root, path), "node_modules");
      if (!isDir(modules)) continue;
      mkdirSync(abs(folder, path), { recursive: true });
      // A junction on Windows, which needs no special right.
      symlinkSync(modules, join(abs(folder, path), "node_modules"), "junction");
    }
    const copied = [...files].sort(byText);
    const digest = digestOf(folder, copied);
    // The mode of each folder of the copy that stands for one of the
    // project, a folder after those it holds and the root last:
    // nothing more is written into one its owner may not write.
    const depth = (path: string): number => (path === "" ? 0 : path.split("/").length);
    const within = [...modes].sort(([a], [b]) => depth(b) - depth(a) || byText(a, b));
    for (const [path, mode] of within) chmodSync(abs(folder, path), mode);
    return { home, folder, scratch, records, digest, state: stateOf(folder, digest, copied, within), files: copied, linked: [...linked].sort(byText) };
  } catch (error) {
    removeHome(home);
    throw new Error(relativeToCopy(error instanceof Error ? error.message : String(error), home));
  }
}
