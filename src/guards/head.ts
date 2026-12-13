// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-3, guards-65), DR-258: the working folder
 * against the commit `HEAD` names, as the settling of an agent's
 * command reads it, and which paths are files of the code the rule of
 * a guard depends on.
 *
 * Git is asked with optional locks off, so that nothing is written
 * into `.git` (guards-28). A file is compared by its bytes and mode as
 * the working folder holds it, whatever Git ignores or tracks;
 * whatever cannot be shown to hold `HEAD`'s bytes counts as changed.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { isCode, isProbeOf, type GuardCore as Guard } from "./files.js";
import { byText } from "./types.js";

/** One entry of a commit's tree. */
type Entry = { mode: string; type: string; oid: string };

/** Run Git at the root with optional locks off, so that nothing is
 * written into `.git`, every path the name of a file and never a
 * pattern. */
function git(root: string, args: readonly string[]): Buffer {
  return execFileSync("git", ["--no-optional-locks", "--literal-pathspecs", "-C", root, ...args], {
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 1 << 30,
  });
}

/** NUL-separated names, written with `/`. */
function names(output: Buffer): string[] {
  return output
    .toString("utf8")
    .split("\0")
    .filter((name) => name !== "");
}

/** Every entry of the tree of the commit `base` names, by its path
 * from the root. */
function treeOf(root: string, base: string): Map<string, Entry> {
  const tree = new Map<string, Entry>();
  for (const line of names(git(root, ["ls-tree", "-r", "-z", "--full-tree", base]))) {
    const tab = line.indexOf("\t");
    const [mode, type, oid] = line.slice(0, tab).split(" ");
    tree.set(line.slice(tab + 1), { mode, type, oid });
  }
  return tree;
}

/** The hash Git gives a blob of these bytes, in the repository's own
 * object format. */
function blobHash(format: string, bytes: Buffer): string {
  return createHash(format === "sha256" ? "sha256" : "sha1")
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest("hex");
}

function abs(root: string, path: string): string {
  return join(root, ...path.split("/"));
}

/** Whether `path` is `folder` or under it, by its words. */
function under(folder: string, path: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/**
 * The tracked files the working folder changes, adds or removes against
 * the commit `base`, a renamed file as its old path and its new, and
 * the untracked files Git does not ignore (guards-65).
 *
 * `git diff <commit>` refreshes the index, writing `.git/index`
 * wherever a file's stat data is out of date, optional locks off or
 * not; `git diff-index` never does (guards-28). It names a file whose
 * stat data alone is out of date, so such a path is dropped where its
 * bytes and mode are shown to be the commit's: never one the commit does
 * not hold as a plain file, so that what cannot be shown so still
 * counts.
 */
function changeOf(root: string, base: string, tree: Map<string, Entry>, format: string, same = sameAsCommit): Set<string> {
  const change = new Set<string>();
  for (const path of names(git(root, ["diff-index", "--name-only", "-z", "--no-renames", base, "--"]))) {
    if (!same(root, tree, format, path)) change.add(path);
  }
  for (const path of names(git(root, ["ls-files", "--others", "--exclude-standard", "-z"]))) change.add(path);
  return change;
}

/** Whether the working folder holds at `path` a plain file, no link,
 * with the bytes and the mode of the commit's plain file there. */
function sameAsCommit(root: string, tree: Map<string, Entry>, format: string, path: string): boolean {
  const entry = tree.get(path);
  if (entry === undefined || entry.type !== "blob" || (entry.mode !== "100644" && entry.mode !== "100755")) return false;
  try {
    const from = abs(root, path);
    const stat = lstatSync(from);
    if (!stat.isFile()) return false;
    // Where the file system keeps no executable bit, Git does not
    // compare it either.
    if (process.platform !== "win32" && ((stat.mode & 0o100) !== 0) !== (entry.mode === "100755")) return false;
    return blobHash(format, readFileSync(from)) === entry.oid;
  } catch {
    return false;
  }
}

/** Whether `path`, of a commit's tree or the change, is gone from the
 * working folder: neither a file nor a link stands there. */
function gone(root: string, path: string): boolean {
  try {
    lstatSync(abs(root, path));
    return false;
  } catch {
    return true;
  }
}

/**
 * Whether `path` is a file of the code the rule of the guard with this
 * declaration depends on (guards-3): as `isCode` finds it, by real
 * path, or by its words, a path under an entry of `files`, and of
 * `code` where it names one, and no probe. The second takes in a path
 * that is no longer there, which an agent's command may have removed
 * (guards-65), and one that cannot be resolved counts.
 */
export function ofCodePath(root: string, binding: Guard["binding"], path: string): boolean {
  try {
    if (isCode(root, binding, path)) return true;
    const parts = path.split("/");
    if (parts.includes("node_modules") || parts.includes(".git")) return false;
    if (!binding.files.some((entry) => under(entry, path))) return false;
    if (binding.code.length > 0 && !binding.code.some((entry) => under(entry, path))) return false;
    // The fallback by name must still exclude a link to a probe.
    return binding.probes.length === 0 || !isProbeOf(root, binding, path);
  } catch {
    return true;
  }
}

/** Each entry of the tree of the commit `HEAD` names, by its path from
 * the root, as its mode and object; empty where `HEAD` names none or
 * Git cannot give it. */
export function headTree(root: string): Map<string, string> {
  const found = new Map<string, string>();
  try {
    for (const [path, entry] of treeOf(root, "HEAD")) found.set(path, `${entry.mode} ${entry.oid}`);
  } catch {
    // No commit yet, or no Git: nothing is committed.
  }
  return found;
}

/** Whether the working folder holds `path` as `tree` holds it: a file
 * as `sameAsCommit` compares it, and a link by where it leads, the text
 * Git keeps for a link (guards-65). */
function sameAsHead(root: string, tree: Map<string, Entry>, format: string, path: string): boolean {
  const entry = tree.get(path);
  if (entry?.mode !== "120000") return sameAsCommit(root, tree, format, path);
  try {
    const from = abs(root, path);
    if (!lstatSync(from).isSymbolicLink()) return false;
    return blobHash(format, readlinkSync(from, { encoding: "buffer" })) === entry.oid;
  } catch {
    return false;
  }
}

/** What the working folder holds against the commit `HEAD` names, as
 * the end of a run in which an agent revised files reads it
 * (guards-65). */
export type HeadState = {
  /** Whether the working folder holds `path` as `HEAD` names it, its
   * bytes and its mode, whatever Git ignores: a file `HEAD` holds and
   * the working folder does not, or the other way round, is not. */
  committed: (path: string) => boolean;
  /** The files Git does not ignore that the working folder holds
   * otherwise than `HEAD` names them, sorted. */
  uncommitted: string[];
};

/** The working folder against `HEAD`; nothing is committed where Git
 * cannot give `HEAD` at all. It writes nothing in `.git`. */
export function headState(root: string): HeadState {
  try {
    let format = "sha1";
    try {
      format = git(root, ["rev-parse", "--show-object-format"]).toString("utf8").trim() || "sha1";
    } catch {
      // An older Git knows only SHA-1.
    }
    const tree = treeOf(root, "HEAD");
    const uncommitted = [...changeOf(root, "HEAD", tree, format, sameAsHead)].sort(byText);
    return {
      committed: (path) => (tree.has(path) ? sameAsHead(root, tree, format, path) : gone(root, path)),
      uncommitted,
    };
  } catch {
    return { committed: () => false, uncommitted: [] };
  }
}
