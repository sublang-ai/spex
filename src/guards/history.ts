// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-86), DR-258: an item's earlier wording, found
 * in the history the project's Git repository already holds by the
 * digest the last approval record holds for it. A commit reachable
 * from HEAD through every parent holds it where its specs tree holds
 * the item once, read by its ID wherever its file then stood, with
 * that digest. The search reads objects alone: it fetches nothing,
 * asks nothing and writes nothing, and where Git cannot be run or
 * cannot read the history it finds nothing, never failing the command.
 *
 * One `git log` lists the commits that touched the specs, newest first;
 * `git cat-file --batch` reads their trees and files a few dozen
 * commits at a time, each tree and file once, and the walk ends once
 * every item asked for is found. A file is read by the linter's parser
 * only where a quick reading of its headings finds the item with the
 * digest asked for, so a long history of a large spec file is not
 * parsed version by version.
 */

import { spawnSync } from "node:child_process";
import { readFileItems } from "../lint.js";
import { digest } from "./approval.js";
import { itemText } from "./items.js";

/** How many commits one round of `git cat-file` reads. */
const CHUNK = 48;

/** The most bytes one Git command may print here. */
const MAX_BUFFER = 1024 * 1024 * 1024;

/** One object `git cat-file --batch` printed, or null where it has
 * none by that name. */
type GitObject = { type: string; data: Buffer } | null;

/** A tree's entries: mode, name and object ID in hex. */
type Entry = { mode: string; name: string; oid: string };

/** Run Git in `root` reading only what the repository holds: no
 * prompt, no lazy fetch of a partial clone's missing objects, no
 * optional lock, no configuration that changes what `git log` prints.
 * Returns its standard output, or throws where it did not succeed. */
function git(root: string, args: readonly string[], input?: string): Buffer {
  const ran = spawnSync(
    "git",
    ["-c", "log.follow=false", "-c", "log.showSignature=false", "-c", "core.fsmonitor=false", ...args],
    {
      cwd: root,
      input: input ?? "",
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_ASKPASS: "",
        SSH_ASKPASS: "",
        GIT_NO_LAZY_FETCH: "1",
        GIT_OPTIONAL_LOCKS: "0",
        GIT_PAGER: "cat",
        PAGER: "cat",
      },
    },
  );
  if (ran.error !== undefined) throw ran.error;
  if (ran.status !== 0) throw new Error(`git ${args[0]} exited ${ran.status}`);
  return ran.stdout;
}

/** The objects named, in order, read by one `git cat-file --batch`. */
function catFile(root: string, names: readonly string[]): GitObject[] {
  if (names.length === 0) return [];
  const out = git(root, ["cat-file", "--batch"], `${names.join("\n")}\n`);
  const found: GitObject[] = [];
  let at = 0;
  for (let index = 0; index < names.length; index += 1) {
    const end = out.indexOf(0x0a, at);
    if (end < 0) throw new Error("git cat-file printed less than asked");
    const header = out.subarray(at, end).toString("utf8");
    at = end + 1;
    const parts = header.split(" ");
    const size = Number(parts.at(-1));
    if (parts.length !== 3 || !Number.isInteger(size)) {
      // `<name> missing` or `<name> ambiguous`.
      found.push(null);
      continue;
    }
    found.push({ type: parts[1], data: out.subarray(at, at + size) });
    at += size + 1;
  }
  return found;
}

/** A tree object's entries. */
function treeEntries(data: Buffer, hashLength: number): Entry[] {
  const entries: Entry[] = [];
  let at = 0;
  while (at < data.length) {
    const space = data.indexOf(0x20, at);
    const nul = data.indexOf(0, space);
    if (space < 0 || nul < 0) throw new Error("a tree that cannot be read");
    entries.push({
      mode: data.subarray(at, space).toString("latin1"),
      name: data.subarray(space + 1, nul).toString("utf8"),
      oid: data.subarray(nul + 1, nul + 1 + hashLength).toString("hex"),
    });
    at = nul + 1 + hashLength;
  }
  return entries;
}

/** A line that is an ATX heading, outside a code block: its depth and
 * its words. */
const ATX_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * A quick reading of a file's items with the ID `id`: each ATX heading
 * outside a fenced code block whose words are the ID alone, with the
 * lines to the next such heading of its depth or a shallower one. It
 * stands in for the linter's parser only to choose the files the parser
 * reads; what it finds is confirmed by the parser.
 */
function quickTexts(text: string, id: string): string[] {
  if (!text.includes(id)) return [];
  const lines = text.split("\n");
  const headings: { at: number; depth: number; words: string }[] = [];
  let fence: string | null = null;
  lines.forEach((line, at) => {
    const opened = FENCE_RE.exec(line);
    if (fence !== null) {
      if (opened !== null && opened[1][0] === fence[0] && opened[1].length >= fence.length && line.trim() === opened[1]) fence = null;
      return;
    }
    if (opened !== null) {
      fence = opened[1];
      return;
    }
    const heading = ATX_RE.exec(line.replace(/\r$/, ""));
    if (heading !== null) headings.push({ at, depth: heading[1].length, words: (heading[2] ?? "").trim() });
  });
  const texts: string[] = [];
  headings.forEach((heading, index) => {
    if (heading.words !== id) return;
    const next = headings.slice(index + 1).find((later) => later.depth <= heading.depth);
    texts.push(itemText(lines.slice(heading.at, next === undefined ? lines.length : next.at)));
  });
  return texts;
}

/** The files of a commit's specs tree that hold items, by their path
 * from the project's root, each with its blob's ID. */
type SpecFiles = { path: string; oid: string }[];

/**
 * Each wanted item's earlier text, by its ID: the text, read as an item
 * is read, whose digest is the one asked for, in the newest commit
 * reachable from `HEAD` that holds it once in its specs tree. An item
 * not found has no entry. Nothing here fails: where Git cannot be run
 * or cannot read the history, nothing is found.
 */
export function earlierTexts(root: string, wanted: ReadonlyMap<string, string>): Map<string, string> {
  const found = new Map<string, string>();
  if (wanted.size === 0) return found;
  try {
    search(root, wanted, found);
  } catch {
    // What was found before Git failed stands; the rest is not found.
  }
  return found;
}

function search(root: string, wanted: ReadonlyMap<string, string>, found: Map<string, string>): void {
  const [format, prefix] = git(root, ["rev-parse", "--show-object-format", "--show-prefix", "--verify", "HEAD"])
    .toString("utf8")
    .split("\n");
  const hashLength = format === "sha256" ? 32 : 20;
  // Every commit reachable from HEAD, through every parent, that
  // changed the specs, the first among them: a commit that holds an
  // item's text either changed the specs from a parent or holds what a
  // listed commit does.
  const commits = git(root, ["log", "--full-history", "--no-show-signature", "--format=%H", "HEAD", "--", "specs"])
    .toString("utf8")
    .split("\n")
    .filter((line) => line !== "");
  const trees = new Map<string, Entry[] | null>();
  const blobs = new Map<string, string | null>();
  // Each file's items by the parser, for the IDs wanted: only files the
  // quick reading picks out are parsed.
  const parsed = new Map<string, Map<string, string[]> | null>();

  // The digests of each file's quick reading of an ID, by the file's
  // object and the ID: a file most commits share is read once.
  const quick = new Map<string, string[]>();
  const quickDigests = (oid: string, id: string): string[] => {
    const key = `${oid} ${id}`;
    let digests = quick.get(key);
    if (digests === undefined) {
      digests = quickTexts(blobs.get(oid) as string, id).map((text) => digest(text));
      quick.set(key, digests);
    }
    return digests;
  };

  /** Read the trees and files named that are not read yet. */
  const readTrees = (oids: readonly string[]): void => {
    const names = [...new Set(oids.filter((oid) => !trees.has(oid)))];
    catFile(root, names).forEach((object, at) => {
      trees.set(names[at], object?.type === "tree" ? treeEntries(object.data, hashLength) : null);
    });
  };
  const readBlobs = (oids: readonly string[]): void => {
    const names = [...new Set(oids.filter((oid) => !blobs.has(oid)))];
    catFile(root, names).forEach((object, at) => {
      blobs.set(names[at], object?.type === "blob" ? object.data.toString("utf8") : null);
    });
  };

  for (let start = 0; start < commits.length && found.size < wanted.size; start += CHUNK) {
    const chunk = commits.slice(start, start + CHUNK);
    // Each commit's specs tree, then every folder under packages/.
    const tops = catFile(root, chunk.map((commit) => `${commit}:${prefix}specs`));
    const specs = new Map<string, Entry[] | null>();
    tops.forEach((object, at) => {
      specs.set(chunk[at], object?.type === "tree" ? treeEntries(object.data, hashLength) : null);
    });
    const files = new Map<string, SpecFiles | null>();
    // Folders by their level under specs/, read one level at a time.
    let pending: { commit: string; path: string; oid: string }[] = [];
    for (const [commit, entries] of specs) {
      if (entries === null) {
        files.set(commit, null);
        continue;
      }
      const list: SpecFiles = [];
      files.set(commit, list);
      for (const entry of entries) {
        if (entry.name === "meta.md" && entry.mode.startsWith("100")) list.push({ path: "specs/meta.md", oid: entry.oid });
        if (entry.name === "packages" && entry.mode === "40000") pending.push({ commit, path: "specs/packages", oid: entry.oid });
      }
    }
    while (pending.length > 0) {
      readTrees(pending.map((folder) => folder.oid));
      const deeper: typeof pending = [];
      for (const folder of pending) {
        const entries = trees.get(folder.oid);
        const list = files.get(folder.commit);
        if (list === null || list === undefined) continue;
        if (entries === null || entries === undefined) {
          files.set(folder.commit, null);
          continue;
        }
        for (const entry of entries) {
          const path = `${folder.path}/${entry.name}`;
          if (entry.mode === "40000") deeper.push({ commit: folder.commit, path, oid: entry.oid });
          else if (entry.mode.startsWith("100") && entry.name.endsWith(".md") && entry.name !== ".DS_Store") list.push({ path, oid: entry.oid });
        }
      }
      pending = deeper;
    }
    readBlobs([...files.values()].flatMap((list) => (list ?? []).map((file) => file.oid)));

    for (const commit of chunk) {
      const list = files.get(commit);
      // A commit whose specs cannot be read is passed over.
      if (list === null || list === undefined || list.some((file) => blobs.get(file.oid) == null)) continue;
      for (const [id, sought] of wanted) {
        if (found.has(id)) continue;
        // A quick reading of the headings picks out a commit that may
        // hold the text sought.
        if (!list.some((file) => quickDigests(file.oid, id).includes(sought))) continue;
        // The parser confirms it: the item stands once in the tree, with
        // that digest. Every file that names the ID is parsed, so that
        // a heading the quick reading does not take for one counts.
        let texts: string[] = [];
        let unreadable = false;
        for (const file of list) {
          const text = blobs.get(file.oid) as string;
          if (!text.includes(id)) continue;
          const items = parsedItems(parsed, file, text, wanted);
          if (items === null) {
            unreadable = true;
            break;
          }
          texts = texts.concat(items.get(id) ?? []);
        }
        if (unreadable) break;
        if (texts.length === 1 && digest(texts[0]) === sought) found.set(id, texts[0]);
      }
      if (found.size === wanted.size) return;
    }
  }
}

/** A file's items with the IDs wanted, by the parser, or null where it
 * cannot be read. Each file is parsed once. */
function parsedItems(
  parsed: Map<string, Map<string, string[]> | null>,
  file: { path: string; oid: string },
  text: string,
  wanted: ReadonlyMap<string, string>,
): Map<string, string[]> | null {
  const key = `${file.oid} ${file.path}`;
  if (parsed.has(key)) return parsed.get(key) ?? null;
  let items: Map<string, string[]> | null;
  try {
    items = new Map();
    for (const item of readFileItems(file.path, text)) {
      if (!wanted.has(item.id)) continue;
      const same = items.get(item.id);
      const itemTextOf = itemText(item.lines);
      if (same === undefined) items.set(item.id, [itemTextOf]);
      else same.push(itemTextOf);
    }
  } catch {
    items = null;
  }
  parsed.set(key, items);
  return items;
}
