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
 * One `git log` lists the commits that touched the specs; `git cat-file`
 * reads their trees and files a few dozen commits at a time, each tree
 * and file once, and the walk ends once every item asked for is found.
 * A link the specs tree holds, or `specs` itself where it is a link, is
 * followed through Git's objects, as the linter follows it on disk, and
 * where a commit holds one, every other commit is walked too, since a
 * change behind a link need not touch the specs. No file is kept once read: each is summed up, for all the
 * items asked for together, by what a cheap reading shows the parser
 * could find in it. That reading only ever says too much: a file it
 * clears of an item is one in which the linter's parser would find no
 * item of that ID with the digest asked for. Only files it cannot
 * clear, in a commit that may hold the wording, are read again and
 * parsed, so that the parser alone finds the text and counts the item.
 */

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileItems } from "../lint.js";
import { digest } from "./approval.js";
import { itemText } from "./items.js";

/** How many commits one round of `git cat-file` reads. */
const CHUNK = 48;

/** How many files one `git cat-file` reads at most, so that few are
 * held at once. */
const BLOBS = 256;

/** The most bytes one Git command may print here. */
const MAX_BUFFER = 1024 * 1024 * 1024;

/** One object `git cat-file --batch` printed, or null where it has
 * none by that name or the name leads through a link it cannot follow. */
type GitObject = { type: string; data: Buffer } | null;

/** Where a name led: an object, or why it led to none. */
type Resolved = { type: string; oid: string } | "missing" | "symlink" | "dangling" | "loop" | "notdir";

/** A tree's entries: mode, name and object ID in hex. */
type Entry = { mode: string; name: string; oid: string };

/** The words Git prints in place of an object where it cannot follow
 * a link, each followed by a line it says more on. */
const UNFOLLOWED = new Set(["symlink", "dangling", "loop", "notdir"]);

/** The settings by which Git may fetch an object the repository lacks
 * (a partial clone), as Git reads them from every configuration file it
 * reads: whichever is set, whatever its value, is taken for one. */
const PARTIAL_CLONE = "^(extensions\\.partialclone|remote\\.(.*\\.)?(promisor|partialclonefilter))$";

/** Whether this Git knows `--no-lazy-fetch`, as Git 2.45 and later do;
 * asked of it once, by a command that reads no repository. */
let knowsNoLazyFetch: boolean | undefined;

/** Run Git in `root` with no prompt and no optional lock, and with the
 * configuration it reads for itself: `GIT_CONFIG` names a file that
 * `git config` alone would read in its place. */
function run(root: string, args: readonly string[], input = ""): SpawnSyncReturns<Buffer> {
  const ran = spawnSync("git", args, {
    cwd: root,
    input,
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_CONFIG: undefined,
      GIT_TERMINAL_PROMPT: "0",
      GIT_ASKPASS: "",
      SSH_ASKPASS: "",
      GIT_NO_LAZY_FETCH: "1",
      GIT_OPTIONAL_LOCKS: "0",
      GIT_PAGER: "cat",
      PAGER: "cat",
    },
  });
  if (ran.error !== undefined) throw ran.error;
  return ran;
}

/** Throw where Git could fetch an object that `root`'s repository
 * lacks: in a partial clone, with a Git too old for `--no-lazy-fetch`.
 * `git config` reads no object, so asking fetches nothing. */
function refuseLazyFetch(root: string): void {
  knowsNoLazyFetch ??= run(root, ["--no-lazy-fetch", "--version"]).status === 0;
  if (knowsNoLazyFetch) return;
  // It exits 1 where no setting matches.
  if (run(root, ["config", "--get-regexp", PARTIAL_CLONE]).status !== 1) throw new Error("Git could fetch what the repository lacks");
}

/** Run Git in `root`, once `refuseLazyFetch` has passed it, reading only
 * what the repository holds, with no configuration that changes what
 * `git log` prints. Returns its standard output, or throws where it did
 * not succeed. */
function git(root: string, args: readonly string[], input?: string): Buffer {
  const settings = ["-c", "log.follow=false", "-c", "log.showSignature=false", "-c", "core.fsmonitor=false"];
  const ran = run(root, [...(knowsNoLazyFetch ? ["--no-lazy-fetch"] : []), ...settings, ...args], input);
  if (ran.status !== 0) throw new Error(`git ${args[0]} exited ${ran.status}`);
  return ran.stdout;
}

/** The objects named, in order, read by one `git cat-file --batch`,
 * following links within the repository where `follow` is set. */
function catFile(root: string, names: readonly string[], follow = false): GitObject[] {
  if (names.length === 0) return [];
  const out = git(root, ["cat-file", "--batch", ...(follow ? ["--follow-symlinks"] : [])], `${names.join("\n")}\n`);
  const found: GitObject[] = [];
  let at = 0;
  for (let index = 0; index < names.length; index += 1) {
    const end = out.indexOf(0x0a, at);
    if (end < 0) throw new Error("git cat-file printed less than asked");
    const parts = out.subarray(at, end).toString("utf8").split(" ");
    at = end + 1;
    const size = Number(parts.at(-1));
    if (parts.length === 2 && UNFOLLOWED.has(parts[0]) && Number.isInteger(size)) {
      // A link not followed, and a line on it.
      at += size + 1;
      found.push(null);
    } else if (parts.length === 3 && Number.isInteger(size)) {
      found.push({ type: parts[1], data: out.subarray(at, at + size) });
      at += size + 1;
    } else {
      // `<name> missing` or `<name> ambiguous`.
      found.push(null);
    }
  }
  return found;
}

/** Where each name leads, following links within the repository where
 * `follow` is set, by one `git cat-file --batch-check`. */
function resolve(root: string, names: readonly string[], follow = true): Resolved[] {
  if (names.length === 0) return [];
  const lines = git(root, ["cat-file", "--batch-check", ...(follow ? ["--follow-symlinks"] : [])], `${names.join("\n")}\n`)
    .toString("utf8")
    .split("\n");
  const found: Resolved[] = [];
  for (let at = 0; found.length < names.length; at += 1) {
    if (at >= lines.length) throw new Error("git cat-file printed less than asked");
    const parts = lines[at].split(" ");
    if (parts.length === 2 && UNFOLLOWED.has(parts[0])) {
      // The line that says more on it follows.
      at += 1;
      found.push(parts[0] as Resolved & string);
    } else if (parts.length === 3 && /^[0-9a-f]+$/.test(parts[0])) found.push({ type: parts[1], oid: parts[0] });
    else found.push("missing");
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

// ---------------------------------------------------------------
// The cheap reading
// ---------------------------------------------------------------

/** An ID the cheap reading can clear files of: no character of it can
 * come from a named character reference, and none is markup. */
const PLAIN_ID = /^[a-z0-9-]+$/;

/** The most places one file may hold that could start the item, or
 * lines a heading of underlined text may span, before the file is left
 * for the parser. */
const MOST = 32;

/** A line that could open an ATX heading, at any indent. */
const ATX_RE = /^[ \t]*#/;

/** A line that could underline a setext heading, at any indent. */
const UNDERLINE_RE = /^[ \t]*(?:=+|-+)[ \t]*$/;

/** A blank line, as Markdown has it: spaces and tabs alone. */
const BLANK_RE = /^[ \t]*$/;

/** What a heading's words may hold beyond the characters of its plain
 * text, where it holds no `<`, `[` or `&`: white space, the marks of an
 * ATX heading, of emphasis, strikethrough and code, and escapes. */
const MARKUP_RE = /[\s#*_~`\\]/g;

/** Whether `id` can be the plain text of a heading whose words stand on
 * `region`, the lines it may span. Without `<`, `[` or `&`, nothing but
 * markup stands between the words' characters and the plain text, so
 * the two agree once the markup is taken out of both; with them, a
 * link, a tag or a character reference may hide characters, so the
 * ID need only stand in order among the characters the region holds or
 * its numeric references stand for. */
function couldBe(region: string, id: string): boolean {
  if (!/[<[&]/.test(region)) return region.replace(MARKUP_RE, "") === id;
  const spelled = region.replace(/&#(?:([0-9]{1,7})|[xX]([0-9a-fA-F]{1,6}));/g, (whole, decimal?: string, hex?: string) => {
    const code = decimal !== undefined ? Number(decimal) : Number.parseInt(hex as string, 16);
    return code <= 0x10ffff ? `${whole}${String.fromCodePoint(code)}` : whole;
  });
  let at = 0;
  for (const char of spelled) if (char === id[at]) at += 1;
  return at === id.length;
}

/** The places a file's headings may stand at: each line that could be
 * an ATX heading, and each run of lines that could be the words of a
 * setext heading, by its first line; null where they are too many. */
function headingRegions(lines: readonly string[]): { start: number; region: string }[] | null {
  const regions: { start: number; region: string }[] = [];
  const at = (index: number): string => (index === 0 ? lines[0].replace(/^\uFEFF/, "") : lines[index]).replace(/\r$/, "");
  for (let index = 0; index < lines.length; index += 1) {
    const line = at(index);
    if (ATX_RE.test(line)) regions.push({ start: index, region: line });
    if (!UNDERLINE_RE.test(line)) continue;
    // The heading's words run from some line after a blank one to the
    // line before the underline.
    let region = "";
    for (let first = index - 1; first >= 0 && !BLANK_RE.test(at(first)); first -= 1) {
      if (index - first > MOST) return null;
      region = region === "" ? at(first) : `${at(first)}\n${region}`;
      regions.push({ start: first, region });
    }
  }
  return regions;
}

/** Whether a text read as the parser reads an item, its heading on line
 * `start` and its body running to any line after, can have the digest
 * `sought`: each such text, an item's lines with line endings as LF and
 * trailing blank lines dropped, is hashed as one more line is taken. */
function textCouldBe(lines: readonly string[], start: number, sought: string): boolean {
  const hash = createHash("sha256");
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index].replace(/\r$/, "");
    if (index === start || line.trim() !== "") {
      if (hash.copy().update(line, "utf8").digest("hex") === sought) return true;
    }
    // Joined to the next line, a CR that ends this one goes with the LF.
    hash.update(`${line.replace(/\r$/, "")}\n`, "utf8");
  }
  return false;
}

/** What a file holds for the items sought, by their IDs: for each item
 * the parser could find in it, whether it could have the digest sought.
 * An item the file has no entry for is one the parser would not find in
 * it with that digest, nor at all where the entry is absent. */
type Summary = ReadonlyMap<string, boolean>;

function summarize(text: string, wanted: ReadonlyMap<string, string>): Summary {
  const summary = new Map<string, boolean>();
  // A lone CR ends a line for the parser but not for the linter's split
  // lines: such a file is left to the parser.
  const lines = /\r(?!\n)/.test(text) ? null : text.split("\n");
  const regions = lines === null ? null : headingRegions(lines);
  for (const [id, sought] of wanted) {
    if (lines === null || regions === null || !PLAIN_ID.test(id)) {
      summary.set(id, true);
      continue;
    }
    const starts = [...new Set(regions.filter(({ region }) => couldBe(region, id)).map(({ start }) => start))];
    if (starts.length === 0) continue;
    summary.set(id, starts.length > MOST || starts.some((start) => textCouldBe(lines, start, sought)));
  }
  return summary;
}

/** What the parser found in a file for the items sought, by their IDs:
 * how many items of the ID, and their texts with the digest sought. */
type Parsed = ReadonlyMap<string, { count: number; texts: string[] }>;

function parse(path: string, text: string, wanted: ReadonlyMap<string, string>): Parsed {
  const parsed = new Map<string, { count: number; texts: string[] }>();
  for (const item of readFileItems(path, text)) {
    const sought = wanted.get(item.id);
    if (sought === undefined) continue;
    const entry = parsed.get(item.id) ?? { count: 0, texts: [] };
    parsed.set(item.id, entry);
    entry.count += 1;
    const said = itemText(item.lines);
    if (digest(said) === sought) entry.texts.push(said);
  }
  return parsed;
}

// ---------------------------------------------------------------
// The walk
// ---------------------------------------------------------------

/** The files of a commit's specs tree that hold items, by their path
 * from the project's root, each with its blob's ID; null where the
 * specs cannot be read. */
type SpecFiles = { path: string; oid: string }[] | null;

/**
 * Each wanted item's earlier text, by its ID: the text, read as an item
 * is read, whose digest is the one asked for, in a commit reachable
 * from `HEAD` that holds it once in its specs tree. An item not found
 * has no entry. Nothing here fails: where Git cannot be run or cannot
 * read the history, nothing is found.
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
  refuseLazyFetch(root);
  const [format, prefix] = git(root, ["rev-parse", "--show-object-format", "--show-prefix", "--verify", "HEAD"])
    .toString("utf8")
    .split("\n");
  const hashLength = format === "sha256" ? 32 : 20;
  const log = (paths: readonly string[]): string[] =>
    git(root, ["log", "--full-history", "--no-show-signature", "--format=%H", "HEAD", "--", ...paths])
      .toString("utf8")
      .split("\n")
      .filter((line) => line !== "");
  const trees = new Map<string, Entry[] | null>();
  const summaries = new Map<string, Summary | null>();
  const parsed = new Map<string, Parsed | null>();
  let linked = false;

  /** Read the trees named that are not read yet. */
  const readTrees = (oids: readonly string[]): void => {
    const names = [...new Set(oids.filter((oid) => !trees.has(oid)))];
    catFile(root, names).forEach((object, at) => {
      trees.set(names[at], object?.type === "tree" ? treeEntries(object.data, hashLength) : null);
    });
  };

  /** Each file named, read a few at a time and each let go once `use`
   * has taken what it needs. */
  const eachBlob = (oids: readonly string[], use: (oid: string, text: string | null) => void): void => {
    const names = [...new Set(oids)];
    for (let start = 0; start < names.length; start += BLOBS) {
      const batch = names.slice(start, start + BLOBS);
      catFile(root, batch).forEach((object, at) => {
        use(batch[at], object?.type === "blob" ? object.data.toString("utf8") : null);
      });
    }
  };

  /** Each commit's files that hold items, as the linter lists them,
   * every link followed through the commit's objects. */
  const specFiles = (chunk: readonly string[]): Map<string, SpecFiles> => {
    const files = new Map<string, SpecFiles>();
    const tops = catFile(root, chunk.map((commit) => `${commit}:${prefix}specs`), true);
    // Where `specs` is itself a link, read without following it as the
    // blob a link is, a change behind it need not touch it either.
    const unfollowed = resolve(root, chunk.map((commit) => `${commit}:${prefix}specs`), false);
    type Folder = { commit: string; path: string; oid: string; above: ReadonlySet<string> };
    type Link = { commit: string; path: string; place: "meta" | "packages" | "within"; above: ReadonlySet<string> };
    let folders: Folder[] = [];
    let links: Link[] = [];
    const add = (commit: string, path: string, oid: string): void => {
      files.get(commit)?.push({ path, oid });
    };
    tops.forEach((object, at) => {
      const commit = chunk[at];
      // A link noted even where what it leads to is not yet a folder, as
      // where the folder is empty and so not in the commit at all.
      const own = unfollowed[at];
      if (typeof own !== "string" && own.type === "blob") linked = true;
      if (object?.type !== "tree") {
        files.set(commit, null);
        return;
      }
      files.set(commit, []);
      for (const entry of treeEntries(object.data, hashLength)) {
        if (entry.name === "meta.md") {
          if (entry.mode.startsWith("100")) add(commit, "specs/meta.md", entry.oid);
          else if (entry.mode === "120000") links.push({ commit, path: "specs/meta.md", place: "meta", above: new Set() });
        } else if (entry.name === "packages") {
          if (entry.mode === "40000") folders.push({ commit, path: "specs/packages", oid: entry.oid, above: new Set([entry.oid]) });
          else if (entry.mode === "120000") links.push({ commit, path: "specs/packages", place: "packages", above: new Set() });
        }
      }
    });
    while (folders.length > 0 || links.length > 0) {
      const next: Folder[] = [];
      const open = links.filter((link) => files.get(link.commit) !== null);
      if (open.length > 0) linked = true;
      // A path Git's batch cannot be asked for is one the commit cannot be read by.
      for (const link of open) if (link.path.includes("\n")) files.set(link.commit, null);
      const asked = open.filter((link) => files.get(link.commit) !== null);
      resolve(root, asked.map((link) => `${link.commit}:${prefix}${link.path}`)).forEach((led, at) => {
        const link = asked[at];
        if (files.get(link.commit) === null) return;
        const fails = (): void => void files.set(link.commit, null);
        if (typeof led === "string") {
          // Where the linter tests for `meta.md` and `packages` before
          // reading them, a link that leads nowhere is no file; within
          // the packages, it fails the linter. A link out of the
          // repository cannot be followed here.
          if (link.place !== "within" && (led === "dangling" || led === "loop" || led === "notdir")) return;
          return fails();
        }
        if (led.type === "blob") {
          if (link.place === "meta" || (link.place === "within" && link.path.endsWith(".md"))) add(link.commit, link.path, led.oid);
        } else if (led.type === "tree") {
          if (link.place === "meta" || link.above.has(led.oid)) return fails();
          next.push({ commit: link.commit, path: link.path, oid: led.oid, above: new Set([...link.above, led.oid]) });
        } else fails();
      });
      links = [];
      const reading = folders.filter((folder) => files.get(folder.commit) !== null);
      readTrees(reading.map((folder) => folder.oid));
      for (const folder of reading) {
        const entries = trees.get(folder.oid);
        if (files.get(folder.commit) === null) continue;
        if (entries === null || entries === undefined) {
          files.set(folder.commit, null);
          continue;
        }
        for (const entry of entries) {
          const path = `${folder.path}/${entry.name}`;
          if (entry.mode === "40000") {
            if (folder.above.has(entry.oid)) files.set(folder.commit, null);
            else next.push({ commit: folder.commit, path, oid: entry.oid, above: new Set([...folder.above, entry.oid]) });
          } else if (entry.mode === "120000") links.push({ commit: folder.commit, path, place: "within", above: folder.above });
          else if (entry.mode.startsWith("100") && entry.name.endsWith(".md")) add(folder.commit, path, entry.oid);
        }
      }
      folders = next;
    }
    return files;
  };

  /** Walk the commits named, in order, in chunks. */
  const walk = (commits: readonly string[]): void => {
    for (let start = 0; start < commits.length && found.size < wanted.size; start += CHUNK) {
      const chunk = commits.slice(start, start + CHUNK);
      const files = specFiles(chunk);
      const fresh = [...files.values()].flatMap((list) => (list ?? []).map((file) => file.oid)).filter((oid) => !summaries.has(oid));
      eachBlob(fresh, (oid, text) => summaries.set(oid, text === null ? null : summarize(text, wanted)));
      for (const commit of chunk) {
        const list = files.get(commit);
        // A commit whose specs cannot be read is passed over.
        if (list === null || list === undefined || list.some((file) => summaries.get(file.oid) == null)) continue;
        for (const [id] of wanted) {
          if (found.has(id)) continue;
          // Only a commit with a file that may hold the text sought is
          // read by the parser, each file that may hold the ID with it,
          // so that the item is counted across the tree.
          if (!list.some((file) => summaries.get(file.oid)?.get(id) === true)) continue;
          const holding = list.filter((file) => summaries.get(file.oid)?.has(id));
          const unread = holding.filter((file) => !parsed.has(file.oid));
          const paths = new Map(unread.map((file) => [file.oid, file.path]));
          eachBlob(unread.map((file) => file.oid), (oid, text) => {
            let read: Parsed | null = null;
            try {
              if (text !== null) read = parse(paths.get(oid) as string, text, wanted);
            } catch {
              read = null;
            }
            parsed.set(oid, read);
          });
          if (holding.some((file) => parsed.get(file.oid) == null)) break;
          const counts = holding.map((file) => (parsed.get(file.oid) as Parsed).get(id));
          const count = counts.reduce((sum, entry) => sum + (entry?.count ?? 0), 0);
          const texts = counts.flatMap((entry) => entry?.texts ?? []);
          if (count === 1 && texts.length === 1) found.set(id, texts[0]);
        }
        if (found.size === wanted.size) return;
      }
    }
  };

  // Every commit reachable from HEAD, through every parent, that changed
  // the specs, the first among them: a commit that holds an item's text
  // either changed the specs from a parent or holds what a listed commit
  // does. Where the specs hold a link, a change to what it leads to need
  // not touch the specs, and every other commit is walked as well.
  const listed = log(["specs"]);
  walk(listed);
  if (linked && found.size < wanted.size) {
    const seen = new Set(listed);
    walk(log([]).filter((commit) => !seen.has(commit)));
  }
}
