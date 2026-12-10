// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-27, guards-28, guards-62, guards-72),
 * DR-258: a change since a base. `spex verify --since <revision>`
 * takes as the base the commit Git resolves the revision to and, once
 * for the run and before any guard is checked, finds what differs
 * between it and the working folder, and for each guard whether that
 * touches its code or its model. It also reads, from the base, each
 * guard's approval record and the steps of its cases, so that a report
 * can say what of them differs. What it finds decides only which steps
 * run, never a finding.
 *
 * Git is asked with optional locks off, so that nothing is written
 * into `.git`, and every file of the base is read by its object, so
 * that nothing is written in the project either (guards-28). A file is
 * compared by its bytes, as the working folder holds them, links
 * followed, whatever Git ignores or tracks; whatever cannot be shown to
 * hold the base's bytes counts as touched.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { approvalPath, parseApproval, type Inputs } from "./approval.js";
import { inside, leftOut, makeHome, removeFolder } from "./copy.js";
import { isCode, loadGuardCore, parseBinding, parseGuardFile, type GuardCore as Guard, type GuardFile } from "./files.js";
import { readItems, type Item, type ItemIndex } from "./items.js";
import { byText, type Case, type Value } from "./types.js";

/** Why `--since` is refused before any guard is checked (guards-27). */
export class SinceRefused extends Error {}

/** What a change since the base touches of one guard (guards-62). */
export type Touched = {
  code: boolean;
  model: boolean;
  /** The files of its code that differ from the base, sorted: what the
   * command that brings it in step is told (guards-64). */
  codePaths: string[];
};

/** What the base holds of one guard, for the lines on what differs
 * since it (guards-72): its approval record and the steps of its
 * cases, each null where the base holds none or it cannot be read. */
export type AtBase = { approval: Inputs | null; entries: GuardFile["entries"] | null };

/** A run's change since its base, found once before any guard. */
export type Since = {
  /** The revision as the command line gives it. */
  revision: string;
  /** The commit it resolves to. */
  base: string;
  /** What the change touches, by guard. */
  touched: Map<string, Touched>;
  /** What the base holds, by guard. */
  atBase: Map<string, AtBase>;
};

/** One entry of the base's tree. */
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

/**
 * The base: the commit `git rev-parse --verify <revision>^{commit}`
 * prints at the root. A root in no Git work tree, or a revision Git
 * does not resolve so, is refused (guards-27, guards-62).
 */
export function resolveSince(root: string, revision: string): string {
  let inTree = false;
  try {
    inTree = git(root, ["rev-parse", "--is-inside-work-tree"]).toString("utf8").trim() === "true";
  } catch {
    inTree = false;
  }
  if (!inTree) throw new SinceRefused(`--since ${revision}: the project is in no Git work tree`);
  try {
    const base = git(root, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]).toString("utf8").trim();
    if (base !== "") return base;
  } catch {
    // Refused below.
  }
  throw new SinceRefused(`--since ${revision}: Git does not resolve it to a commit`);
}

/** Every entry of the base's tree, by its path from the root. */
function baseTree(root: string, base: string): Map<string, Entry> {
  const tree = new Map<string, Entry>();
  for (const line of names(git(root, ["ls-tree", "-r", "-z", "--full-tree", base]))) {
    const tab = line.indexOf("\t");
    const [mode, type, oid] = line.slice(0, tab).split(" ");
    tree.set(line.slice(tab + 1), { mode, type, oid });
  }
  return tree;
}

/** The objects named, read in one run of Git: absent where Git has
 * none. */
function readObjects(root: string, oids: readonly string[]): Map<string, Buffer> {
  const found = new Map<string, Buffer>();
  const wanted = [...new Set(oids)];
  if (wanted.length === 0) return found;
  const ran = spawnSync("git", ["--no-optional-locks", "-C", root, "cat-file", "--batch"], {
    input: `${wanted.join("\n")}\n`,
    maxBuffer: 1 << 30,
    stdio: ["pipe", "pipe", "ignore"],
  });
  if (ran.error !== undefined || ran.status !== 0) throw new Error("Git could not read the base's files");
  const out = ran.stdout;
  let at = 0;
  for (const oid of wanted) {
    const end = out.indexOf(10, at);
    if (end < 0) break;
    const header = out.subarray(at, end).toString("utf8").split(" ");
    at = end + 1;
    if (header[1] === "missing" || header.length < 3) continue;
    const size = Number(header[2]);
    found.set(oid, out.subarray(at, at + size));
    at += size + 1;
  }
  return found;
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

/** What one walk of the working folder found: each file by its path
 * from the root, and whether an entry could not be read or led out of
 * the project. */
type Walked = { files: { path: string }[]; unsure: boolean };

/**
 * Every file under `path` in the working folder, read as a copy reads
 * it (guards-12): links followed, `node_modules`, `.git` and
 * `.DS_Store` left out, whatever Git ignores. An entry that leads out
 * of the project, links back into a folder that holds it, or cannot be
 * read leaves the walk unsure, which counts as touched.
 */
function walk(root: string, base: string, path: string, found: Walked, held: readonly string[] = []): void {
  const from = abs(root, path);
  let real: string;
  let isDir: boolean;
  let isFile: boolean;
  try {
    const stat = statSync(from);
    real = realpathSync.native(from);
    isDir = stat.isDirectory();
    isFile = stat.isFile();
  } catch {
    // A path that is not there is told by the base's tree; one that
    // cannot be read cannot be shown to hold the base's bytes.
    try {
      lstatSync(from);
      found.unsure = true;
    } catch {
      // Not there.
    }
    return;
  }
  if (!inside(base, real)) {
    found.unsure = true;
    return;
  }
  if (isDir) {
    if (held.includes(real)) {
      found.unsure = true;
      return;
    }
    let entries: string[];
    try {
      entries = readdirSync(from).sort(byText);
    } catch {
      found.unsure = true;
      return;
    }
    for (const name of entries) {
      if (leftOut(name)) continue;
      walk(root, base, `${path}/${name}`, found, [...held, real]);
    }
  } else if (isFile) {
    found.files.push({ path });
  }
}

/**
 * The tracked files the working folder changes, adds or removes against
 * the base, a renamed file as its old path and its new, and the
 * untracked files Git does not ignore (guards-62).
 *
 * `git diff <commit>` refreshes the index, writing `.git/index`
 * wherever a file's stat data is out of date, optional locks off or
 * not; `git diff-index` never does (guards-28). It names a file whose
 * stat data alone is out of date, so such a path is dropped where its
 * bytes and mode are shown to be the base's: never one the base does
 * not hold as a plain file, so that what cannot be shown so still
 * counts.
 */
function changeOf(root: string, base: string, tree: Map<string, Entry>, format: string, same = sameAsBase): Set<string> {
  const change = new Set<string>();
  for (const path of names(git(root, ["diff-index", "--name-only", "-z", "--no-renames", base, "--"]))) {
    if (!same(root, tree, format, path)) change.add(path);
  }
  for (const path of names(git(root, ["ls-files", "--others", "--exclude-standard", "-z"]))) change.add(path);
  return change;
}

/** Whether the working folder holds at `path` a plain file, no link,
 * with the bytes and the mode of the base's plain file there. */
function sameAsBase(root: string, tree: Map<string, Entry>, format: string, path: string): boolean {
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

/** What the run reads of the base and of the working folder, shared by
 * every guard. */
type Reader = {
  root: string;
  base: string;
  tree: Map<string, Entry>;
  change: Set<string>;
  format: string;
  /** The project's real path. */
  real: string;
};

/**
 * Whether the working folder's file at `path` differs from the base:
 * its path is one of the change, or its bytes, read through any link
 * to the file it leads to, are not those of the base's file at that
 * path, a file the base does not hold, or holds as a link, counting
 * (guards-62).
 */
function differs(reader: Reader, path: string): boolean {
  if (reader.change.has(path)) return true;
  const entry = reader.tree.get(path);
  // A base entry that is a link, a folder or a submodule cannot be
  // compared with the bytes of a file.
  if (entry === undefined || entry.type !== "blob" || entry.mode === "120000") return true;
  let bytes: Buffer;
  try {
    bytes = readFileSync(abs(reader.root, path));
  } catch {
    return true;
  }
  return blobHash(reader.format, bytes) !== entry.oid;
}

/** The working files under `paths`, each by its path from the root,
 * with whether the walk was unsure. */
function walked(reader: Reader, paths: readonly string[]): Walked {
  const found: Walked = { files: [], unsure: false };
  for (const path of paths) walk(reader.root, reader.real, path, found);
  return found;
}

/** Whether `path`, of the base's tree or the change, is gone from the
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
 * Whether `path` is a file of the code the rule depends on (guards-3,
 * guards-62): as `isCode` finds it, by real path, or by its words, a
 * path under an entry of `files`, and of `code` where it names one,
 * and no probe. The second takes in a file a link leads to from under
 * those paths, which a copy reads at that path, wherever it lies; a
 * file counted so that is no code only counts the code as touched
 * where it differs, which takes nothing from the base that may have
 * changed.
 */
function ofCode(root: string, guard: Guard, path: string): boolean {
  return ofCodePath(root, guard.binding, path);
}

/** Whether `path` is a file of the code the rule of the guard with
 * this declaration depends on, as `ofCode` reads it: the one
 * predicate the change (guards-62) and what an agent's command did
 * (guards-65) are both read by. */
export function ofCodePath(root: string, binding: Guard["binding"], path: string): boolean {
  try {
    if (isCode(root, binding, path)) return true;
  } catch {
    return true;
  }
  const parts = path.split("/");
  if (parts.includes("node_modules") || parts.includes(".git") || binding.probes.includes(path)) return false;
  if (!binding.files.some((entry) => under(entry, path))) return false;
  return binding.code.length === 0 || binding.code.some((entry) => under(entry, path));
}

/** The files of the guard's code that differ from the base, and
 * whether the code is touched: a file of it differs, a file of it the
 * base holds is gone, or a part of it cannot be read. */
function codeTouched(reader: Reader, guard: Guard): { touched: boolean; paths: string[] } {
  const { binding } = guard;
  const paths = new Set<string>();
  const found = walked(reader, binding.files);
  let touched = found.unsure;
  for (const file of found.files) {
    if (!ofCode(reader.root, guard, file.path)) continue;
    if (differs(reader, file.path)) paths.add(file.path);
  }
  // A path of the change differs from the base, whether or not the
  // working folder still holds it; and a file of the code the base
  // holds and the working folder does not, a removed path, touches the
  // code where it lies under the code the guard names.
  for (const path of reader.change) if (!paths.has(path) && ofCode(reader.root, guard, path)) paths.add(path);
  for (const path of reader.tree.keys()) {
    if (paths.has(path) || !gone(reader.root, path)) continue;
    if (ofCode(reader.root, guard, path)) paths.add(path);
  }
  // A link or a submodule of the base at, under or above the code
  // cannot be compared: what lay through it at the base has no path
  // there (guards-62).
  const roots = binding.code.length > 0 ? binding.code : binding.files;
  for (const [path, entry] of reader.tree) {
    if (!uncomparable(entry) || binding.probes.includes(path)) continue;
    if (roots.some((one) => under(one, path) || under(path, one))) paths.add(path);
  }
  if (paths.size > 0) touched = true;
  return { touched, paths: [...paths].sort(byText) };
}

/** A base entry whose bytes are no file's: a link or a submodule. */
function uncomparable(entry: Entry): boolean {
  return entry.mode === "120000" || entry.type !== "blob";
}

/** Whether the change touches the guard's model through its files: its
 * guard file, a file under its translations or proofs folder, or the
 * declaration of its binding. */
function modelFilesTouched(reader: Reader, guard: Guard): boolean {
  const folders = [`${guard.folder}/translations`, `${guard.folder}/proofs`];
  const single = [`${guard.folder}/guard.yaml`, `${guard.binding.folder}/binding.yaml`];
  const found = walked(reader, [...single, ...folders]);
  if (found.unsure) return true;
  for (const path of single) if (!found.files.some((file) => file.path === path)) return true;
  for (const file of found.files) if (differs(reader, file.path)) return true;
  const model = [...single, ...folders];
  // A path of the change differs from the base whether or not the
  // working folder still holds it; one the base holds and the working
  // folder does not is removed.
  for (const path of reader.change) if (model.some((one) => under(one, path))) return true;
  for (const path of reader.tree.keys()) {
    if (folders.some((folder) => under(folder, path)) && gone(reader.root, path)) return true;
  }
  // A link or a submodule of the base at, under or above a part of the
  // model cannot be compared: what lay through it at the base has no
  // path there (guards-62).
  for (const [path, entry] of reader.tree) {
    if (uncomparable(entry) && model.some((one) => under(one, path) || under(path, one))) return true;
  }
  return false;
}

/** Whether an item's text differs from the base's item of its ID, an
 * item the base does not hold, or holds twice, counting as changed. */
function itemChanged(atBase: ItemIndex, item: Item): boolean {
  const there = atBase.byId.get(item.id) ?? [];
  return there.length !== 1 || there[0].text !== item.text;
}

/** The base's items, read the same way as the working folder's: its
 * `specs/` written to a fresh folder outside the project and read
 * there. */
function baseItems(reader: Reader): ItemIndex {
  const files = [...reader.tree.entries()].filter(
    ([path, entry]) => path.startsWith("specs/") && entry.type === "blob" && entry.mode !== "120000",
  );
  const objects = readObjects(reader.root, files.map(([, entry]) => entry.oid));
  const home = makeHome();
  try {
    for (const [path, entry] of files) {
      const bytes = objects.get(entry.oid);
      if (bytes === undefined) continue;
      const to = join(home, ...path.split("/"));
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, bytes);
    }
    return readItems(home);
  } finally {
    removeFolder(home);
  }
}

/** The base's file at `path` as text, or null where it holds none. */
function baseText(reader: Reader, objects: Map<string, Buffer>, path: string): string | null {
  const entry = reader.tree.get(path);
  if (entry === undefined || entry.type !== "blob" || entry.mode === "120000") return null;
  return objects.get(entry.oid)?.toString("utf8") ?? null;
}

/** The base's approval record and the steps of its cases, for one
 * guard; each null where the base holds none, or one that cannot be
 * read as the package writes it. The base's guard file is read with
 * the declaration of the binding it names at the base. */
function readAtBase(reader: Reader, objects: Map<string, Buffer>, name: string): AtBase {
  let approval: Inputs | null = null;
  const record = baseText(reader, objects, approvalPath(name));
  if (record !== null) {
    try {
      approval = parseApproval(record);
    } catch {
      approval = null;
    }
  }
  let entries: GuardFile["entries"] | null = null;
  const file = baseText(reader, objects, `guards/${name}/guard.yaml`);
  if (file !== null) {
    try {
      entries = parseGuardFile(file, (binding) => {
        const text = baseText(reader, objects, `guards/bindings/${binding}/binding.yaml`);
        if (text === null) throw new Error("no binding at the base");
        return parseBinding(text);
      }).entries;
    } catch {
      entries = null;
    }
  }
  return { approval, entries };
}

/**
 * Find the change since the base and what it touches of each of the
 * guards named (guards-62): once for the run, before any guard is
 * checked, the guards' files read as they stand in the working folder.
 * A guard whose guard file, binding declaration or items do not load
 * is taken as one whose model the change touches, so that its first
 * step finds the error. It never throws: where Git or the files cannot
 * be read, what they would have shown cannot be shown to hold the
 * base's bytes, and counts as touched.
 */
export function findChange(root: string, revision: string, base: string, guards: readonly string[], index: () => ItemIndex): Since {
  const touched = new Map<string, Touched>();
  const atBase = new Map<string, AtBase>();
  let reader: Reader;
  try {
    let format = "sha1";
    try {
      format = git(root, ["rev-parse", "--show-object-format"]).toString("utf8").trim() || "sha1";
    } catch {
      // An older Git knows only SHA-1.
    }
    const tree = baseTree(root, base);
    reader = { root, base, tree, change: changeOf(root, base, tree, format), format, real: realpathSync.native(root) };
  } catch {
    for (const name of guards) {
      touched.set(name, { code: true, model: true, codePaths: [] });
      atBase.set(name, { approval: null, entries: null });
    }
    return { revision, base, touched, atBase };
  }
  // The base's items, read once and only where a guard needs them;
  // null where they cannot be read.
  let items: ItemIndex | null | undefined;
  const atBaseItems = (): ItemIndex | null => {
    if (items === undefined) {
      try {
        items = baseItems(reader);
      } catch {
        items = null;
      }
    }
    return items;
  };
  const wanted: string[] = [];
  for (const name of guards) {
    for (const path of [approvalPath(name), `guards/${name}/guard.yaml`]) {
      const entry = reader.tree.get(path);
      if (entry !== undefined) wanted.push(entry.oid);
    }
  }
  for (const [path, entry] of reader.tree) if (/^guards\/bindings\/[^/]+\/binding\.yaml$/.test(path)) wanted.push(entry.oid);
  let objects: Map<string, Buffer>;
  try {
    objects = readObjects(root, wanted);
  } catch {
    // The base's records and guard files read as none (guards-72).
    objects = new Map();
  }

  for (const name of guards) {
    atBase.set(name, readAtBase(reader, objects, name));
    let guard: Guard;
    try {
      // The declaration, the guard file and the items: a guard whose
      // translations, proofs, kept faults or other files do not load
      // is still read for what the change touches, and step 1 finds
      // the error (guards-62, guards-17).
      guard = loadGuardCore(root, name, index());
    } catch {
      touched.set(name, { code: false, model: true, codePaths: [] });
      continue;
    }
    let code: { touched: boolean; paths: string[] };
    try {
      code = codeTouched(reader, guard);
    } catch {
      code = { touched: true, paths: [] };
    }
    let model: boolean;
    try {
      const { items: own } = guard;
      const itemsChanged = (): boolean => {
        const there = atBaseItems();
        return there === null || [own.guard, own.behavior, ...own.cited].some((item) => itemChanged(there, item));
      };
      model = modelFilesTouched(reader, guard) || itemsChanged();
    } catch {
      model = true;
    }
    touched.set(name, { code: code.touched, model, codePaths: code.paths });
  }
  return { revision, base, touched, atBase };
}

/** A value with the members of every set in one order, so that two
 * values compare alike whatever order their members were written in. */
function canonical(value: Value): string {
  if (Array.isArray(value)) return `[${value.map(canonical).sort(byText).join(",")}]`;
  return JSON.stringify(value);
}

/** Named values compared as values, the order of keys aside. */
function sameNamed(a: Record<string, Value>, b: Record<string, Value>): boolean {
  const keys = Object.keys(a).sort(byText);
  const other = Object.keys(b).sort(byText);
  return keys.length === other.length && keys.every((key, at) => key === other[at] && canonical(a[key]) === canonical(b[key]));
}

/**
 * What of a guard's approval record and of its cases' steps differs
 * from the base (guards-72): the IDs of the items whose digest in the
 * working folder's record is not the base's under its label, in the
 * record's order, none where the working record is not there or cannot
 * be read; and the labels of the cases whose steps differ from the
 * base's entry for that label, in the item's order.
 */
export function sinceBase(atBase: AtBase, record: Inputs | null, cases: readonly Case[]): { approved: string[]; cases: string[] } {
  const approved =
    record === null
      ? []
      : Object.keys(record)
          .filter((label) => atBase.approval === null || atBase.approval[label] !== record[label])
          .map((label) => label.replace(/^item /, ""));
  const changed = cases
    .filter((entry) => {
      const there = atBase.entries?.find((one) => one.label === entry.label);
      if (there === undefined || there.steps.length !== entry.steps.length) return true;
      return entry.steps.some(
        (step, at) =>
          step.event !== there.steps[at].event ||
          !sameNamed(step.params, there.steps[at].params) ||
          !sameNamed(step.effect, there.steps[at].effect),
      );
    })
    .map((entry) => entry.label);
  return { approved, cases: changed };
}

/** Each entry of the tree of the commit `HEAD` names, by its path from
 * the root, as its mode and object; empty where `HEAD` names none or
 * Git cannot give it. */
export function headTree(root: string): Map<string, string> {
  const found = new Map<string, string>();
  try {
    for (const [path, entry] of baseTree(root, "HEAD")) found.set(path, `${entry.mode} ${entry.oid}`);
  } catch {
    // No commit yet, or no Git: nothing is committed.
  }
  return found;
}

/** Whether the working folder holds `path` as `tree` holds it: a file
 * as `sameAsBase` compares it, and a link by where it leads, the text
 * Git keeps for a link (guards-65). */
function sameAsHead(root: string, tree: Map<string, Entry>, format: string, path: string): boolean {
  const entry = tree.get(path);
  if (entry?.mode !== "120000") return sameAsBase(root, tree, format, path);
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
    const tree = baseTree(root, "HEAD");
    const uncommitted = [...changeOf(root, "HEAD", tree, format, sameAsHead)].sort(byText);
    return {
      committed: (path) => (tree.has(path) ? sameAsHead(root, tree, format, path) : gone(root, path)),
      uncommitted,
    };
  } catch {
    return { committed: () => false, uncommitted: [] };
  }
}
