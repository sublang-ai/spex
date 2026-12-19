#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Check a guard as it stands today against the project's code as a
 * past commit held it.
 *
 * The tree of the commit is written, blob by blob from the objects the
 * repository holds, into a fresh folder outside the project. The specs,
 * the guard, its binding and its probes are laid over it from the
 * working folder, and `spex verify <guard>` runs there, cut off from
 * every repository above it, from any agent, and with a temp folder and
 * a Spex home of its own. The guard's check record goes with it, so a
 * model the record already holds checked and proved is not checked or
 * proved again: the run only validates the past code against the
 * model. The kept faults are left behind, since they are patches of
 * today's code; a fault given with --fault is tried afresh.
 *
 * Nothing is written in the project, its index among the rest, no
 * branch or worktree is made, no hook or filter of the project's Git
 * runs and nothing is fetched. Nothing is written or removed outside the
 * folder the replay owns. Needs Node 22 or newer, Git and what
 * `spex verify` needs.
 */

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";

const USAGE = `Usage: node replay.mjs --guard <guard> --at <commit> [options]

Check a guard as it stands today against the code of a past commit.

Options
  --guard <guard>        The guard to check, by name (required)
  --at <commit>          The commit whose tree is checked (required)
  --map <then>=<now>     Move a folder or file of that tree to the path it has today,
                         which the tree must not hold at that moment (repeatable)
  --carry <path>         Lay this path of the working folder over the tree as well (repeatable)
  --with <folder>        Lay the files of this folder over the tree, at the same paths
  --redeclare            Let --with replace the guard's guard.yaml or its binding's
                         binding.yaml; the lists are then read from the replacing file,
                         and the model check and the proofs run again
  --absent <path>        Write an empty placeholder at this path, which the tree must not hold
                         (repeatable; a .ts, .mts, .js or .mjs placeholder holds "export {};")
  --fault <patch>        Keep this patch as the guard's one kept fault and try it afresh
  --modules <folder>     Link this folder as the tree's node_modules
                         (default: the project's node_modules, where the tree has none)
  --keep <folder>        A new or empty folder outside the project where to leave the tree,
                         the report, replay.json and what spex verify keeps
                         (default: a fresh folder under the system's temp folder)
  --spex <command>       The spex command (default: spex; e.g. "npx @sublang/spex@<version>";
                         an installed command is faster, since npx installs into the
                         kept folder's own npm cache)
  --sequence <sequence>  Print this sequence of the kept records, by its number in
                         sequences.txt or its name, or the label of a case it causes,
                         each record with its params, the code's effect and how it
                         was judged (repeatable)
  --full                 Give spex verify --full
  --json                 Print the summary as JSON
  -h, --help             Show this help

A valued option takes the next word as its value, or the text after "=",
as --map=src/old=src/new; either way a value may not start with "-". A
value may hold spaces; a word that holds " --" before an option's name is
refused as several options in one word, as a shell variable left
unsplit gives.

A path of the tree, as --map, --carry and --absent name and binding.yaml
lists, is written with "/" from the project's root, with no "..", ".git",
backslash or drive. Whether a path is inside the project, the tree or
the kept folder is judged by the file system's own identity of the
folders that exist, links followed and letter case as the file system
keeps it.

The tree is the commit's: each file written from the blob the repository
holds, with its mode, and each link as a link, fetching nothing and
running no hook or filter; a submodule is left out and reported. The
--map entries then apply one after another in the order given, so a
file of the old layout may be moved aside first to free its path, as
--map package.json=old/package.json --map packages/cli/package.json=package.json.
Over the tree are laid, in this order: today's specs, the guard's folder
without its faults/, the binding's folder and its probes, each --carry,
the files of --with, the --fault patch as the one file of faults/, the
placeholders and the node_modules link. A link among what is laid, from
the working folder or from --with, is laid as the file or folder it
leads to, and reported, where it leads to one inside the folder it is
taken from; one that leads outside it or nowhere is refused. A path
whose folder leads out of the tree through a link is refused, and a link
at a path laid over is replaced, never followed.

The code is every file under the binding's code, or under its files
where code names none, except its probes, by its path or by where it
leads in the tree; with --redeclare, the code of today's declaration and
of the replacing one alike. The code is protected by the identity of
each file it holds: no file is written whose path is code or leads to a
file of the code, and no link is removed that leads to one. A --carry
or a file of --with that would replace or remove such a file or link is
refused before anything is laid: the past code is what is checked. The
specs, the guard's and the binding's folders and the probes laid by
themselves leave such a file as the commit had it, and it is reported.
A file added under code is reported. A path of the binding's apart the
tree lacks gets a placeholder as --absent writes. A binding.yaml whose
files, code, probes or apart this script cannot read for certain is
refused: it reads a mapping of plain keys at the line's start, with each
of the four a block list or a one-line [a, b] list of plain or quoted
paths.

The check record goes with the guard as the file it is. One that would
be laid from a link, or through a folder that is one, whichever option
names it, is not laid, and what the tree holds there is removed; one
the tree holds at the end that is a link or no file is removed too;
either is reported. With --fault the patch is kept under a name no check
record was taken of, so the record's outcome of the kept faults cannot
stand for it and it is tried afresh; the record itself is not changed.
What was laid from the working folder, the --fault patch among it, and
differs from HEAD is reported as modified, untracked or ignored.

spex verify runs in the tree with no GIT_ variable but
GIT_CEILING_DIRECTORIES, which keeps it from any repository above,
without SPEX_AGENT, so no agent is called, with TMPDIR, TMP, TEMP and
SPEX_HOME naming folders under the kept folder, and with npm's cache and
logs there too, so that an npx verifier writes nothing outside it. The
pinned TLC the user's Spex home (SPEX_HOME, default ~/.spex) holds in
tools/ is copied into that Spex home where it is there and outside the
project, and reported; one that is missing or not the pinned bytes is
downloaded by spex verify into the kept folder. A node_modules holding,
at any depth, a link into the project outside every node_modules folder
is refused; the walk reads folders only, following no link.

The summary gives the verifier's version as --version says it and as
the run reports it, and flags a difference; each forbidden case of the
guard, as the report tells it and as the kept records judge the
sequences that cause it; and, where a command of the binding or the
tests failed, their output, from a rerun of the binding's commands and
tests in a copy of the tree's declared files, kept under rerun/ (spex
verify keeps only their status), which takes no part in any result.

Exit status: 0 where spex verify gave the guard a result or a kept fault
an outcome, 1 where the guard could not be checked, 2 for a usage error,
a verifier whose version cannot be read or a tree that could not be
prepared.`;

/** A usage or preparation error: printed, exit 2. */
class Refusal extends Error {}

const VALUED = ["guard", "at", "with", "fault", "keep", "spex", "modules", "map", "carry", "absent", "sequence"];
const MANY = new Set(["map", "carry", "absent", "sequence"]);
const FLAGS = new Set(["full", "json", "redeclare"]);
const OPTION_NAMES = [...VALUED, ...FLAGS, "help"];

/** Whether a word holds several options run together, as a shell
 * variable left unquoted in one place and quoted in another gives. */
function unsplit(word) {
  if (/^--[^=\s]*\s/.test(word)) return true;
  return new RegExp(` --(?:${OPTION_NAMES.join("|")})(?:[=\\s]|$)`).test(word);
}

function parseArgs(argv) {
  const opts = { map: [], carry: [], absent: [], sequence: [], spex: "spex", full: false, json: false, redeclare: false };
  const several = (arg) =>
    new Refusal(`one argument holds several options: pass each option as its own word (a shell variable may have gone unsplit): ${arg}`);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") return { help: true };
    if (unsplit(arg)) throw several(arg);
    if (!arg.startsWith("--")) throw new Refusal(`unknown argument: ${arg}`);
    const equals = arg.indexOf("=");
    const name = arg.slice(2, equals < 0 ? undefined : equals);
    if (FLAGS.has(name)) {
      if (equals >= 0) throw new Refusal(`--${name} takes no value`);
      opts[name] = true;
      continue;
    }
    if (!VALUED.includes(name)) throw new Refusal(`unknown argument: ${arg}`);
    let value;
    if (equals >= 0) value = arg.slice(equals + 1);
    else {
      value = argv[i + 1];
      if (value === undefined) throw new Refusal(`--${name} needs a value`);
      if (unsplit(value)) throw several(value);
      i += 1;
    }
    // The same checks for either form: `--absent --json` and
    // `--absent=--json` both name no path.
    if (value === "" || value.startsWith("-")) throw new Refusal(`--${name} needs a value`);
    if (MANY.has(name)) opts[name].push(value);
    else if (opts[name] !== undefined && name !== "spex") throw new Refusal(`--${name} is given twice`);
    else opts[name] = value;
  }
  if (!opts.guard) throw new Refusal("--guard is required");
  if (!opts.at) throw new Refusal("--at is required");
  if (!FOLDER_NAME.test(opts.guard) || opts.guard === "bindings") throw new Refusal(`no guard name: ${opts.guard}`);
  opts.map = opts.map.map((pair) => {
    const at = pair.indexOf("=");
    if (at < 1 || at === pair.length - 1) throw new Refusal(`--map needs <then>=<now>: ${pair}`);
    return { then: inTree(pair.slice(0, at), "--map"), now: inTree(pair.slice(at + 1), "--map") };
  });
  opts.carry = opts.carry.map((path) => inTree(path, "--carry"));
  opts.absent = opts.absent.map((path) => inTree(path, "--absent"));
  return opts;
}

/** A guard's or a binding's name, as Spex takes it: one path
 * component of letters, digits, `.`, `_` and `-`, starting with a
 * letter or a digit. */
const FOLDER_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** A path of the tree, written with `/`, that stays inside it: no
 * absolute path, drive, backslash, `..` or `.git`. A leading `./` and
 * a trailing `/` are dropped, as Spex drops them. */
function inTree(path, what) {
  const parts = path.split("/").filter((part) => part !== "" && part !== ".");
  const outside =
    isAbsolute(path) || path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.includes("\\") ||
    parts.length === 0 || parts.includes("..") || parts.includes(".git");
  if (outside) throw new Refusal(`${what}: not a path inside the project, written with '/': ${path}`);
  return parts.join("/");
}

/** The file system's identity of a path, as far as it exists: links
 * followed and each name in the case the file system keeps, so that
 * `/var/x` reads `/private/var/x`, and `SPEX` reads `spex` where case
 * is ignored. The part that does not exist is joined as written. */
function real(path) {
  const rest = [];
  let at = resolve(path);
  for (;;) {
    try {
      return join(realpathSync.native(at), ...rest);
    } catch {
      if (dirname(at) === at) return join(at, ...rest);
      rest.unshift(basename(at));
      at = dirname(at);
    }
  }
}

/** Whether `path` is `base` or under it, both identities as `real`
 * gives them. */
function within(base, path) {
  return path === base || path.startsWith(base.endsWith(sep) ? base : base + sep);
}

/** Whether something stands at `path`, a link to nothing among them. */
function stands(path) {
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

/** Whether a path of the tree is one of the paths named, or under one. */
function under(path, entries) {
  return entries.some((entry) => path === entry || path.startsWith(`${entry}/`));
}

/** Git, reading only what the repository holds: no prompt, no lazy
 * fetch of a partial clone's missing objects (a Git too old to take
 * `--no-lazy-fetch` fails, so nothing is fetched), no optional lock,
 * no file system monitor, no hooks, no Git LFS download. */
function git(root, args, { input, buffer = false } = {}) {
  const settings = ["-c", "core.fsmonitor=false", "-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`];
  return spawnSync("git", ["--no-lazy-fetch", "--no-optional-locks", ...settings, ...args], {
    cwd: root,
    input: input === undefined ? undefined : Buffer.from(input),
    encoding: buffer ? "buffer" : "utf8",
    maxBuffer: Infinity,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_NO_LAZY_FETCH: "1",
      GIT_OPTIONAL_LOCKS: "0",
      GIT_LFS_SKIP_SMUDGE: "1",
    },
  });
}

/** What Git said where it failed, on one line. */
const gitSaid = (ran) => (ran.error?.message ?? ran.stderr?.toString() ?? "").trim().split(/\r?\n/).pop() || `exit ${ran.status}`;

/** Each entry `git ls-tree -r -z --full-tree` lists of a commit. */
function treeEntries(root, commit) {
  const listed = git(root, ["ls-tree", "-r", "-z", "--full-tree", commit]);
  if (listed.status !== 0) return null;
  return listed.stdout.split("\0").filter(Boolean).map((record) => {
    const tab = record.indexOf("\t");
    const [mode, type, id] = record.slice(0, tab).split(" ");
    return { mode, type, id, path: record.slice(tab + 1) };
  });
}

/** The value of a top-level key of guard.yaml where it is one plain or
 * quoted word, as `binding: installs`. */
function plainKey(text, key) {
  const match = new RegExp(`^${key}:[ \\t]*(["']?)([^"'#\\s]+)\\1[ \\t]*(?:#.*)?$`, "m").exec(text.replace(/^\uFEFF/, ""));
  return match ? match[2] : null;
}

const PATH_KEYS = ["files", "code", "probes", "apart"];

/** One path of a list as YAML reads it, plain, in single quotes or in
 * double quotes with no escape; null for any other form. */
function scalar(word) {
  const text = word.trim();
  const quoted = /^"([^"\\]*)"$/.exec(text) ?? /^'([^']*)'$/.exec(text);
  if (quoted) return quoted[1];
  if (!/^[^\s#'"&*!|>%@`{}[\],?:-][^#]*$/.test(text) || text.includes(": ") || text.endsWith(":")) return null;
  return text;
}

/** The text of a line before its comment, quotes respected; null where
 * a quote is left open on the line. */
function beforeComment(text) {
  let quote = null;
  for (let at = 0; at < text.length; at += 1) {
    const c = text[at];
    if (quote !== null) {
      if (c === "\\" && quote === '"') at += 1;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "#" && (at === 0 || /\s/.test(text[at - 1]))) return text.slice(0, at);
  }
  return quote === null ? text : null;
}

/** The words between commas of a one-line flow list's inside, quotes
 * respected. */
function flowWords(inner) {
  const found = [];
  let quote = null;
  let start = 0;
  for (let at = 0; at < inner.length; at += 1) {
    const c = inner[at];
    if (quote !== null) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ",") {
      found.push(inner.slice(start, at));
      start = at + 1;
    }
  }
  const last = inner.slice(start);
  if (last.trim() !== "" || found.length === 0) found.push(last);
  return found;
}

/** Whether a flow collection on one line closes on it, quotes
 * respected. */
function closesOnItsLine(text) {
  let depth = 0;
  let quote = null;
  for (const c of text) {
    if (quote !== null) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "[" || c === "{") depth += 1;
    else if (c === "]" || c === "}") depth -= 1;
  }
  return depth === 0 && quote === null;
}

/**
 * The paths binding.yaml's `files`, `code`, `probes` and `apart` list,
 * read only where they can be read for certain: the document is a
 * mapping of plain keys at the start of their lines, after at most one
 * `---` with nothing beside it, and each of the four keys is a block
 * list or a list between brackets on one line, of plain or quoted
 * paths. A key that is not there is no path. Anything else, a document
 * whose keys are indented, written between braces, holding a directive
 * or several documents, a quoted key, a merge, a value over several
 * lines this script cannot follow, an anchor or an alias in a list, is
 * refused, so that no list is ever read as empty that Spex reads as
 * holding paths.
 */
function readDeclaration(raw, file) {
  const unread = (key, why) =>
    new Refusal(
      `${file}: ${key === null ? "" : `${key}: `}${why}; this script reads a mapping of plain keys at the line's start, with files, code, probes and apart each a block list or a one-line [a, b] list of plain or quoted paths`,
    );
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const found = Object.fromEntries(PATH_KEYS.map((key) => [key, []]));
  const seen = new Set();
  let started = false;
  let key = null; // the top-level key whose value the lines below belong to
  let block = false; // whether that value is written on the lines below
  let list = null; // the path list being read, where that key is one of the four
  let item = null; // the indent of that list's entries
  const each = (name, words) =>
    words.map((word) => {
      const path = scalar(word);
      if (path === null) throw unread(name, `'${word.trim()}' is not a path this script can read`);
      return inTree(path, `${file}: ${name}`);
    });
  for (const line of lines) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    if (/^\t/.test(line) || /^ *\t/.test(line)) throw unread(null, "a line indented with a tab");
    if (/^%/.test(line)) throw unread(null, "a directive");
    if (/^(---|\.\.\.)(\s|$)/.test(line)) {
      const after = beforeComment(line.slice(3));
      if (started || line.startsWith("...") || after === null || after.trim() !== "") {
        throw unread(null, "the document is written in a form this script cannot read");
      }
      started = true;
      continue;
    }
    started = true;
    const indent = line.length - line.trimStart().length;
    if (indent === 0 && !line.startsWith("-")) {
      // A top-level key: a plain name, a colon and its value.
      const head = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(?:[ \t]+(.*)|)$/.exec(line);
      if (head === null) throw unread(null, `'${line.trim()}' is not a top-level key this script can read`);
      key = head[1];
      if (seen.has(key)) throw unread(key, "the key is given twice");
      seen.add(key);
      const value = beforeComment(head[2] ?? "");
      if (value === null) throw unread(key, "a quoted value over several lines");
      const inline = value.trim();
      if (/^[[{]/.test(inline) && !closesOnItsLine(inline)) throw unread(key, "a list or mapping between brackets over several lines");
      block = inline === "" || /^[&!]\S*$/.test(inline);
      list = null;
      item = null;
      if (!PATH_KEYS.includes(key)) continue;
      if (inline === "" || inline === "~" || inline === "null") {
        list = key;
        block = inline === "";
        continue;
      }
      if (!inline.startsWith("[") || !inline.endsWith("]")) throw unread(key, `'${inline}' is not a list this script can read`);
      const inner = inline.slice(1, -1).trim();
      found[key] = inner === "" ? [] : each(key, flowWords(inner));
      continue;
    }
    // A line under a key: its value's, or an entry of a path list.
    if (key === null) throw unread(null, "the top-level keys are indented");
    if (list === null) {
      if (!block && PATH_KEYS.includes(key)) throw unread(key, `'${line.trim()}' is not an entry this script can read`);
      if (indent === 0 && !block) throw unread(key, `'${line.trim()}' is not an entry this script can read`);
      continue;
    }
    if (!block) throw unread(list, `'${line.trim()}' is not an entry this script can read`);
    const entry = /^(\s*)-(?:[ \t]+(.*))?$/.exec(line);
    if (entry === null || (item !== null && entry[1].length !== item)) {
      throw unread(list, `'${line.trim()}' is not an entry this script can read`);
    }
    item = entry[1].length;
    const word = entry[2] === undefined ? null : beforeComment(entry[2]);
    if (word === null || word.trim() === "") throw unread(list, "an entry with nothing on its line, or a quote left open");
    found[list].push(...each(list, [word]));
  }
  return found;
}

const LEFT_OUT = ["node_modules", ".git", ".DS_Store"];

/**
 * The writes to the tree, each held inside it: before any is made, the
 * folder the entry stands in is resolved, links followed, from the
 * deepest part of it that exists, and must be the tree or under it.
 * The entry itself, where it is a link, is removed and never followed.
 *
 * Where `protect` is given, the code is kept by identity: no file is
 * written or removed whose path is code or leads to a file of the code
 * (`protect.ids`), and no link is removed that leads to one. Under
 * `refuse` such a write refuses the replay; otherwise the file or link
 * is left as the commit had it and noted in `kept`. Each file added as
 * code is noted in `added`. The check record is laid only from a file
 * reached without a link (`record`).
 */
function treeWriter(tree, record) {
  const top = real(tree);
  const full = (path) => join(tree, ...path.split("/"));
  const contain = (path) => {
    let at = dirname(full(path));
    while (!stands(at) && dirname(at) !== at) at = dirname(at);
    let found;
    try {
      found = realpathSync.native(at);
    } catch {
      throw new Refusal(`${path}: a folder of it in the tree is a link that leads nowhere; nothing is written there`);
    }
    if (!within(top, found)) throw new Refusal(`${path}: a folder of it in the tree leads out of the tree through a link; nothing is written there`);
    return full(path);
  };

  /** The files and links the tree holds at `path`, links not followed. */
  const entriesAt = (path) => {
    const stat = lstatSync(full(path), { throwIfNoEntry: false });
    if (stat === undefined) return [];
    if (!stat.isDirectory()) return [path];
    return readdirSync(full(path)).sort().flatMap((name) => entriesAt(`${path}/${name}`));
  };

  /** The first entry at `path` that is code or leads to it, in words. */
  const guarded = (path, protect) => {
    if (!protect) return null;
    const there = full(path);
    if (stands(there) && protect.ids.has(real(there))) return `${path}: is code the rule depends on`;
    for (const entry of entriesAt(path)) {
      if (protect.isCode(entry)) return `${entry}: is code the rule depends on`;
      if (!lstatSync(full(entry)).isSymbolicLink()) continue;
      const leads = real(full(entry));
      const reached = [...protect.ids].sort().find((id) => within(leads, id));
      if (reached !== undefined) return `${entry}: is a link to code the rule depends on (${relative(top, reached).split(sep).join("/")})`;
    }
    return null;
  };
  const refusal = (said) => new Refusal(`${said}; a replay checks the past code as it was`);

  const write = {
    full,
    holds: (path) => stands(full(path)),
    remove: (path) => rmSync(contain(path), { recursive: true, force: true }),
    /** Nothing at `path` that the tree holds as code may go. */
    keepCode(path, protect) {
      const hit = guarded(path, protect);
      if (hit !== null) throw refusal(hit);
    },
    /** Write a file's bytes at `path`, with its mode; under a keeping
     * protection, a file or link of the code there stays. */
    file(path, bytes, mode, protect) {
      const target = contain(path);
      const hit = guarded(path, protect);
      if (hit !== null) {
        if (protect.refuse) throw refusal(hit);
        protect.kept.add(hit.slice(0, hit.indexOf(": ")));
        return;
      }
      if (stands(target)) rmSync(target, { recursive: true, force: true });
      else if (protect?.isCode(path) && !protect.added.includes(path)) protect.added.push(path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { mode });
      chmodSync(target, mode);
    },
    /** Remove what stands at `path` but the code, which stays and is
     * noted. */
    prune(path, protect) {
      const stat = lstatSync(full(path), { throwIfNoEntry: false });
      if (stat === undefined) return;
      const hit = guarded(path, protect);
      if (hit === null) {
        write.remove(path);
        return;
      }
      if (stat.isDirectory()) {
        for (const name of readdirSync(full(path)).sort()) write.prune(`${path}/${name}`, protect);
        return;
      }
      protect.kept.add(hit.slice(0, hit.indexOf(": ")));
    },
    /** Lay what `from` holds over `path`, replacing what stands there:
     * under a refusing protection, refused where code would go; under
     * a keeping one, the code stays. */
    lay(source, from, path, protect = null) {
      if (protect === null || protect.refuse) {
        write.keepCode(path, protect);
        write.remove(path);
      } else write.prune(path, protect);
      write.copy(source, from, path, protect, []);
    },
    /** Lay the files `from` holds at the same paths, replacing only
     * the files it holds. */
    layOver(source, from, prefix, protect) {
      for (const name of readdirSync(from).sort()) {
        if (LEFT_OUT.includes(name)) continue;
        const path = prefix ? `${prefix}/${name}` : name;
        const at = join(from, name);
        if (record.leavesOut(source, at, path)) {
          write.remove(path);
          continue;
        }
        const stat = source.read(at, path);
        if (stat.isDirectory()) {
          const target = contain(path);
          const there = lstatSync(target, { throwIfNoEntry: false });
          if (there && (there.isSymbolicLink() || !there.isDirectory())) {
            write.keepCode(path, protect);
            write.remove(path);
          }
          mkdirSync(target, { recursive: true });
          write.layOver(source, at, path, protect);
        } else if (stat.isFile()) {
          write.file(path, readFileSync(at), stat.mode & 0o777, protect);
        }
      }
    },
    /** Copy `from`, links inside the source followed, to `path`. */
    copy(source, from, path, protect, held) {
      if (source.skip(from)) return;
      if (record.leavesOut(source, from, path)) {
        write.remove(path);
        return;
      }
      const stat = source.read(from, path);
      if (stat.isDirectory()) {
        const reached = realpathSync.native(from);
        if (held.includes(reached)) throw new Refusal(`${source.what}: ${path} leads back to a folder that holds it`);
        const target = contain(path);
        const there = statSync(target, { throwIfNoEntry: false });
        if (there !== undefined && !there.isDirectory()) {
          // A file of the code where the source has a folder stays.
          const hit = guarded(path, protect);
          if (hit !== null && !protect.refuse) {
            protect.kept.add(hit.slice(0, hit.indexOf(": ")));
            return;
          }
          write.keepCode(path, protect);
          write.remove(path);
        }
        mkdirSync(target, { recursive: true });
        for (const name of readdirSync(from).sort()) {
          if (LEFT_OUT.includes(name)) continue;
          write.copy(source, join(from, name), `${path}/${name}`, protect, [...held, reached]);
        }
      } else if (stat.isFile()) {
        write.file(path, readFileSync(from), stat.mode & 0o777, protect);
      }
    },
    move(then, now) {
      const from = contain(then);
      const to = contain(now);
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
    },
    place(path, text) {
      const target = contain(path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text, { flag: "wx" });
    },
    link(target, path, kind) {
      const at = contain(path);
      mkdirSync(dirname(at), { recursive: true });
      symlinkSync(target, at, kind);
    },
  };
  return write;
}

/**
 * The check record's path and how it was laid: a record that would be
 * laid from a link, or through a folder that is one, in whichever
 * folder it is taken from, is left out, and the writer removes what
 * the tree holds there, so no record laid before stands for it.
 */
function recordKeeper(path) {
  const keeper = {
    path,
    linked: false,
    /** Whether the entry `at` of `source`, laid at `laidAt`, is the
     * record reached through a link: then it is left out. */
    leavesOut(source, at, laidAt) {
      if (laidAt !== path) return false;
      let reached = null;
      try {
        reached = realpathSync.native(at);
      } catch {
        // A link to nothing.
      }
      if (reached === join(source.base, ...path.split("/"))) return false;
      keeper.linked = true;
      return true;
    },
  };
  return keeper;
}

/**
 * A folder files are laid from: the working folder or --with's. Each
 * entry read from it is checked to lead to a file or folder inside it,
 * links followed; one that leads outside it or nowhere is refused, as
 * Spex refuses a probe that leads out of the project. Each link
 * followed is noted, and each file read by its path inside the folder.
 */
function sourceFolder(folder, what, skip = () => false) {
  const base = real(folder);
  const source = {
    base,
    what,
    skip,
    links: [],
    files: [],
    read(at, path) {
      let reached;
      try {
        reached = realpathSync.native(at);
      } catch {
        throw new Refusal(`${what}: ${path} is a link that leads nowhere`);
      }
      if (!within(base, reached)) throw new Refusal(`${what}: ${path} leads out of ${what} through a link; it is not followed`);
      if (lstatSync(at).isSymbolicLink()) source.links.push(path);
      const stat = statSync(at);
      if (stat.isFile()) source.files.push(relative(base, reached).split(sep).join("/"));
      return stat;
    },
  };
  return source;
}

/** The text of an empty placeholder: a module that exports nothing
 * where the path is a script, nothing otherwise. */
const placeholderText = (path) => ([".ts", ".mts", ".js", ".mjs"].includes(extname(path)) ? "export {};\n" : "");

/** Split a command line into words, keeping quoted words whole. */
function words(command) {
  const found = command.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  return found.map((word) => word.replace(/^["']|["']$/g, ""));
}

/** The guard's block of a report: from its heading line to the blank
 * line that ends it. */
function blockOf(report, guard) {
  const lines = report.split(/\r?\n/);
  const start = lines.findIndex((line) => line === guard || line.startsWith(`${guard} — `));
  if (start < 0) return [];
  const rest = lines.slice(start);
  const end = rest.findIndex((line, index) => index > 0 && line.trim() === "");
  return end < 0 ? rest : rest.slice(0, end);
}

const indentOf = (line) => line.length - line.trimStart().length;

/** The lines after `block[at]` indented more deeply than it: a sequence
 * printed under its heading, each line keeping its indent beyond the
 * first line's, so the effects stay under their step. */
function linesUnder(block, at) {
  const found = [];
  for (const line of block.slice(at + 1)) {
    if (line.trim() === "" || indentOf(line) <= indentOf(block[at])) break;
    found.push(line.trimEnd());
  }
  const base = Math.min(...found.map(indentOf));
  return found.map((line) => line.slice(base));
}

/** The headings of a finding on the code, under its `On the code:`
 * line. */
const FINDINGS = ["Violated on the code — ", "Code differs from the model — ", "Case failed — "];

/** The lines of a finding without the code: the model breaking the
 * rule, the translations differing, cases failing. */
const MODEL_FINDINGS = [
  /^  On the model: Rule broken on the model — /,
  /^  Translations against each other: .*, they differ at step /,
  /^  Cases, without the code: \d+ cases?, \d+ translations?, [1-9]\d* failures?$/,
];

/**
 * How the model stood in the run, from the lines Spex prints for it:
 * taken from the check record; checked here, where TLC's line says it
 * checked every state; rule broken on the model; not checked, with the
 * cause the model's line or the cases' line gives; or not reached,
 * where no such line is printed.
 */
function modelOf(block) {
  const line = (prefix) => {
    const found = block.find((one) => one.startsWith(prefix));
    return found === undefined ? null : found.slice(prefix.length).trim();
  };
  const withoutCode = {
    cases: line("  Cases, without the code:"),
    translations: line("  Translations against each other:"),
    model: line("  On the model:"),
    proofs: line("  Proofs:"),
  };
  if (block.some((one) => one.startsWith("  Not run again: the model check and the proofs"))) {
    return { model: "taken from the check record", modelCause: null, withoutCode };
  }
  const { model, cases } = withoutCode;
  const notChecked = /^not checked — (.*)$/;
  if (model !== null) {
    if (notChecked.test(model)) return { model: "not checked", modelCause: notChecked.exec(model)[1], withoutCode };
    if (model.startsWith("Rule broken on the model — ")) return { model: "rule broken on the model", modelCause: null, withoutCode };
    if (/^TLC \S+ checked every state /.test(model)) return { model: "checked here", modelCause: null, withoutCode };
    return { model: "not checked", modelCause: `a line this script does not know: ${model}`, withoutCode };
  }
  if (cases !== null && notChecked.test(cases)) return { model: "not checked", modelCause: notChecked.exec(cases)[1], withoutCode };
  if (cases !== null || withoutCode.translations !== null) return { model: "not checked", modelCause: "no line on the model", withoutCode };
  return { model: "not reached", modelCause: null, withoutCode };
}

/** What the report says of the guard. */
function summarize(report, guard) {
  const block = blockOf(report, guard);
  const after = (prefix) => block.filter((line) => line.startsWith(prefix)).map((line) => line.slice(prefix.length).trim());
  const result = after("  Result: ")[0] ?? null;
  const cannot = after("  Cannot be checked — ");

  // The causes printed under the result, up to what every result rests on.
  const reasons = [];
  const resultAt = block.findIndex((line) => line.startsWith("  Result: "));
  if (resultAt >= 0) {
    for (const line of block.slice(resultAt + 1)) {
      if (line.startsWith("    assumes:") || indentOf(line) <= 2) break;
      reasons.push(line.trim());
    }
  }

  // The line of the code's validation with its counts, up to the first
  // finding, which is given apart.
  const onTheCode = [];
  const codeAt = block.findIndex((line) => line.startsWith("  On the code:"));
  if (codeAt >= 0) {
    onTheCode.push(block[codeAt].trim());
    for (const line of block.slice(codeAt + 1)) {
      if (indentOf(line) <= 2 || FINDINGS.some((heading) => line.trim().startsWith(heading))) break;
      onTheCode.push(line.trim());
    }
  }

  const findings = [];
  const done = [];
  const faults = [];
  block.forEach((line, at) => {
    if (MODEL_FINDINGS.some((heading) => heading.test(line)) || FINDINGS.some((heading) => line.trim().startsWith(heading))) {
      findings.push([line.trim(), ...linesUnder(block, at)].join("\n"));
    }
    const did = /^  Forbidden case "(.*)": the code as it stands does this$/.exec(line);
    if (did) done.push({ label: did[1], sequence: linesUnder(block, at) });
    const fault = /^  Kept fault (\S+): (caught|not caught|not tried)\b(.*)$/.exec(line);
    if (fault) {
      faults.push({
        name: fault[1],
        outcome: fault[2],
        detail: fault[3].replace(/^[\s—-]+/, "").trim(),
        sequence: linesUnder(block, at),
      });
    }
  });

  const { model, modelCause, withoutCode } = modelOf(block);
  return {
    result,
    reasons,
    cannotBeChecked: cannot,
    onTheCode,
    findings,
    forbiddenCasesDone: done,
    faults,
    model,
    modelCause,
    proofs: model === "taken from the check record" ? null : withoutCode.proofs,
    withoutCode,
  };
}

/** The summary as lines of text. */
function asText(summary) {
  const out = [];
  const list = (title, paths) => {
    if (paths.length === 0) return;
    out.push(`${title}:`);
    for (const path of paths) out.push(`  ${path}`);
  };
  out.push(`Guard: ${summary.guard}`);
  out.push(`Code of: ${summary.commit.slice(0, 12)} ${summary.subject}`);
  if (summary.verifierDiffers) {
    out.push(`Verifier: ${summary.verifier}, but the run reports Spex ${summary.verifierReported}: they differ, and the run's is the one that checked`);
  } else if (summary.verifierReported === null) out.push(`Verifier: ${summary.verifier}; the run reports no version`);
  else out.push(`Verifier: ${summary.verifier} (the run reports Spex ${summary.verifierReported})`);
  out.push(`Check record: ${summary.checkRecord}`);
  if (summary.redeclared) out.push("Declaration: replaced by --with, so the model check and the proofs run again");
  out.push(`Modules: ${summary.modules ?? "none linked"}`);
  out.push(`Spex home: ${summary.spexHome}`);
  const jar = summary.tlcJar;
  if (jar === null) out.push("TLC: none in the user's Spex home to copy; spex verify downloads it into the replay's home unless SPEX_TLC_JAR names one");
  else out.push(`TLC: copied from ${jar.from}, ${jar.pinned ? "the pinned bytes" : "not the pinned bytes, so spex verify downloads TLC into the replay's home"}`);
  out.push(`npm cache: ${summary.npmCache}`);
  list("Submodules left out", summary.submodules);
  list("Placeholders written", summary.placeholders);
  list("Added under code", summary.addedUnderCode);
  list("Kept as the commit had it, the code the specs, guard, binding or probes laid over", summary.keptAsTheCommitHadIt);
  list("Links laid as what they lead to", summary.linksFollowed);
  if (summary.uncommitted === "unknown") out.push(`Uncommitted in the working folder: unknown — ${summary.uncommittedCause}`);
  else list("Uncommitted in the working folder", summary.uncommitted.map(({ path, state }) => `${path} (${state})`));
  for (const cause of summary.cannotBeChecked) out.push(`Cannot be checked — ${cause}`);
  if (summary.result) {
    out.push(`Result: ${summary.result}`);
    for (const reason of summary.reasons) out.push(`  ${reason}`);
  }
  summary.onTheCode.forEach((line, index) => out.push(index === 0 ? line : `  ${line}`));
  for (const finding of summary.findings) {
    finding.split("\n").forEach((line, index) => out.push(index === 0 ? line : `  ${line}`));
  }
  for (const { label, sequence } of summary.forbiddenCasesDone) {
    out.push(`Forbidden case "${label}": this code does this`);
    for (const line of sequence) out.push(`  ${line}`);
  }
  for (const fault of summary.faults) {
    // `caught at step <k> of …`, `not caught — <reason>`, `not tried — <reason>`
    const detail = !fault.detail ? "" : fault.outcome === "caught" ? ` ${fault.detail}` : ` — ${fault.detail}`;
    out.push(`Kept fault ${fault.name}: ${fault.outcome}${detail}`);
    for (const line of fault.sequence) out.push(`  ${line}`);
  }
  if (summary.forbiddenCases.length > 0) {
    out.push("Each forbidden case on this code:");
    for (const one of summary.forbiddenCases) {
      out.push(`  "${one.label}": ${one.carriedOut ? "carried out" : "not carried out"}, the report says: ${one.report}`);
      if (one.sequences.length === 0) out.push("    no sequence of the kept records causes it");
      for (const sequence of one.sequences) out.push(`    kept sequence ${sequence.number}, ${sequence.name}: ${sequence.verdict}`);
    }
  }
  for (const { wanted, found, cause } of summary.sequences) {
    if (cause !== null) out.push(`Sequence ${JSON.stringify(wanted)}: ${cause}`);
    for (const sequence of found) {
      const by = sequence.translation ? `, judged by translation ${sequence.translation}` : "";
      out.push(`Sequence ${sequence.number} of ${sequence.copy}: ${sequence.name} (${sequence.whole}; ${sequence.folder ?? "no run"} ${sequence.place ?? ""}${by})`.replace(" )", ")"));
      sequence.records.forEach((step, at) => {
        out.push(`  ${at + 1}. ${step.call}${step.effect === null ? "" : ` -> ${step.effect}`}`);
        out.push(`     ${step.judged}${step.model === null ? "" : `; the model gives ${step.model}`}`);
      });
      out.push(`  ${sequence.verdict}`);
    }
  }
  if (summary.rerun !== null) {
    const { because, cause, folder, steps } = summary.rerun;
    out.push(`Failed: ${because}`);
    if (cause) out.push(`  ${cause}`);
    else {
      out.push(`  Rerun for its output, no part of the result, in ${folder}:`);
      for (const step of steps) {
        out.push(`  ${step.what} (${step.words.join(" ")}): ${step.ended}; output in ${step.output}`);
        for (const line of step.excerpt ?? []) out.push(`    ${line}`);
      }
    }
  }
  if (summary.fault !== null) out.push(`Fault ${summary.fault} kept as ${summary.faultFile}, a name no check record was taken of`);
  const cause = summary.modelCause ? ` — ${summary.modelCause}` : "";
  const proofs = ["taken from the check record", "not reached"].includes(summary.model) ? "" : `; Proofs: ${summary.proofs ?? "no line"}`;
  out.push(`Model check and proofs: ${summary.model}${cause}${proofs}`);
  out.push(`Time: ${summary.seconds} s`);
  out.push(`Report: ${summary.report}`);
  if (summary.fault === null) {
    out.push(
      'The kept faults were left behind, so the report\'s "Does not pass" and "reproduced by no kept fault" lines are expected: only the result counts.',
    );
  }
  return out.join("\n");
}

/** The folder the replay owns: the one --keep names, new or empty, or
 * a fresh one under the system's temp folder, either outside the
 * project by its identity, checked before anything is made. */
function keepFolder(given, rootReal) {
  const inProject = (path) => within(rootReal, real(path));
  if (given === undefined) {
    const temp = tmpdir();
    if (inProject(temp)) throw new Refusal(`the system's temp folder ${temp} is inside the project: name a folder outside it with --keep`);
    return mkdtempSync(join(temp, "spex-replay-"));
  }
  const keep = resolve(given);
  if (inProject(keep)) throw new Refusal("--keep: name a folder outside the project");
  if (stands(keep)) {
    if (!statSync(keep).isDirectory()) throw new Refusal(`--keep: ${given} is not a folder`);
    if (readdirSync(keep).length > 0) throw new Refusal(`--keep: ${given} is not empty: name a new or empty folder`);
  }
  mkdirSync(keep, { recursive: true });
  return keep;
}

/** Each link inside a node_modules folder, at any depth, that leads
 * into the project outside every node_modules folder: an installed
 * package that is the project's own files. The walk reads folders
 * only, follows no link and reads no file. */
function selfLinks(modules, rootReal) {
  const found = [];
  const look = (folder, prefix) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = `${prefix}${entry.name}`;
      const at = join(folder, entry.name);
      if (entry.isSymbolicLink()) {
        let reached;
        try {
          reached = realpathSync.native(at);
        } catch {
          continue;
        }
        if (within(rootReal, reached) && !relative(rootReal, reached).split(sep).includes("node_modules")) found.push(path);
      } else if (entry.isDirectory()) look(at, `${path}/`);
    }
  };
  look(modules, "");
  return found;
}

/** The ID Git gives a blob of these bytes. */
function blobId(bytes, format) {
  return createHash(format === "sha256" ? "sha256" : "sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * How each file laid from the working folder stands against HEAD,
 * reading the files' bytes and HEAD's tree directly, so no filter of
 * the project's Git runs: `modified` where HEAD holds it otherwise,
 * `ignored` where HEAD lacks it and Git's ignore rules match it,
 * `untracked` where HEAD lacks it otherwise. A file as HEAD holds it is
 * not listed. "unknown" where Git could not say.
 */
function provenance(root, paths) {
  const head = git(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
  const entries = head.status === 0 ? treeEntries(root, head.stdout.trim()) : [];
  if (entries === null) return { cause: "git ls-tree HEAD failed" };
  const held = new Map(entries.map((entry) => [entry.path, entry]));
  const format = git(root, ["rev-parse", "--show-object-format"]).stdout?.trim() || "sha1";
  const states = [];
  const fresh = [];
  for (const path of [...new Set(paths)].sort()) {
    const at = join(root, ...path.split("/"));
    const stat = lstatSync(at);
    const link = stat.isSymbolicLink();
    const bytes = link ? Buffer.from(readlinkSync(at)) : readFileSync(at);
    const mode = link ? "120000" : process.platform !== "win32" && (stat.mode & 0o100) !== 0 ? "100755" : "100644";
    const entry = held.get(path);
    if (entry === undefined) fresh.push(path);
    else if (entry.id !== blobId(bytes, format) || (process.platform !== "win32" && entry.mode !== mode)) states.push({ path, state: "modified" });
  }
  if (fresh.length > 0) {
    const checked = git(root, ["check-ignore", "-z", "--stdin", "--no-index"], { input: fresh.map((path) => `${path}\0`).join("") });
    if (checked.status !== 0 && checked.status !== 1) return { cause: `git check-ignore failed: ${gitSaid(checked)}` };
    const ignored = new Set(checked.stdout.split("\0").filter(Boolean));
    for (const path of fresh) states.push({ path, state: ignored.has(path) ? "ignored" : "untracked" });
  }
  return { states: states.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) };
}

/**
 * The commit's tree, written blob by blob: `git ls-tree` lists it and
 * `git cat-file --batch` gives each blob's bytes as the repository
 * holds them, so no hook, filter or attribute of the project runs. A
 * file keeps its executable mode and a link stays a link. A submodule
 * is no file of the commit: it is left out and returned.
 */
function exportTree(root, commit, write) {
  const entries = treeEntries(root, commit);
  if (entries === null) throw new Refusal(`git ls-tree failed for ${commit.slice(0, 12)}`);
  const submodules = [];
  const blobs = [];
  for (const entry of entries) {
    if (entry.mode === "160000") submodules.push(entry.path);
    else if (entry.type === "blob" && ["100644", "100755", "120000"].includes(entry.mode)) blobs.push(entry);
    else throw new Refusal(`${entry.path}: a ${entry.type} of mode ${entry.mode}, which this script does not write`);
  }
  if (blobs.length === 0) return submodules;
  const read = git(root, ["cat-file", "--batch"], { input: blobs.map((entry) => `${entry.id}\n`).join(""), buffer: true });
  if (read.status !== 0) throw new Refusal(`git cat-file failed: ${gitSaid(read)}`);
  const out = read.stdout;
  let at = 0;
  for (const entry of blobs) {
    const end = out.indexOf(0x0a, at);
    const [id, type, size] = out.toString("utf8", at, end).split(" ");
    if (type !== "blob") throw new Refusal(`${entry.path}: the repository does not hold blob ${id}, and nothing is fetched`);
    const bytes = out.subarray(end + 1, end + 1 + Number(size));
    at = end + 1 + Number(size) + 1;
    if (entry.mode === "120000") write.link(bytes.toString("utf8"), entry.path, "file");
    else write.file(entry.path, bytes, entry.mode === "100755" ? 0o755 : 0o644);
  }
  return submodules;
}

// ---------------------------------------------------------------
// The kept records: what `spex verify --keep` leaves of each sequence
// ---------------------------------------------------------------

/** One TLA+ value as TLC prints it and Spex writes it: a string, a
 * number, TRUE, FALSE, Missing, a set, a tuple or a record. Null where
 * the text is none of these. */
function parseTla(text) {
  let at = 0;
  const space = () => {
    while (at < text.length && /\s/.test(text[at])) at += 1;
  };
  const value = () => {
    space();
    if (text.startsWith("<<", at)) {
      at += 2;
      return { tuple: items(">>") };
    }
    if (text[at] === "{") {
      at += 1;
      return { set: items("}") };
    }
    if (text[at] === "[") {
      at += 1;
      const fields = [];
      space();
      if (text[at] === "]") {
        at += 1;
        return { record: fields };
      }
      for (;;) {
        space();
        const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(at));
        if (!name) throw new Error("a field");
        at += name[0].length;
        space();
        if (!text.startsWith("|->", at)) throw new Error("|->");
        at += 3;
        fields.push([name[0], value()]);
        space();
        if (text[at] === ",") at += 1;
        else if (text[at] === "]") {
          at += 1;
          return { record: fields };
        } else throw new Error("a record");
      }
    }
    if (text[at] === '"') {
      let out = "";
      at += 1;
      while (at < text.length && text[at] !== '"') {
        if (text[at] === "\\") at += 1;
        out += text[at];
        at += 1;
      }
      at += 1;
      return out;
    }
    const word = /^(-?\d+|TRUE|FALSE|Missing)/.exec(text.slice(at));
    if (!word) throw new Error("a value");
    at += word[0].length;
    if (word[0] === "TRUE" || word[0] === "FALSE") return word[0] === "TRUE";
    if (word[0] === "Missing") return { missing: true };
    return Number(word[0]);
  };
  const items = (close) => {
    const found = [];
    space();
    if (text.startsWith(close, at)) {
      at += close.length;
      return found;
    }
    for (;;) {
      found.push(value());
      space();
      if (text[at] === ",") at += 1;
      else if (text.startsWith(close, at)) {
        at += close.length;
        return found;
      } else throw new Error("a list");
    }
  };
  try {
    const read = value();
    space();
    return at === text.length ? read : null;
  } catch {
    return null;
  }
}

/** A TLA+ value in a report's words: a string as itself where it can
 * be read as nothing else, a set between braces, nothing as `none`. */
function shownTla(value) {
  if (typeof value === "string") return value !== "" && !/[\s,{}=":]/.test(value) && !/^(none|true|false|-?\d+)$/.test(value) ? value : JSON.stringify(value);
  if (typeof value !== "object" || value === null) return String(value);
  if (value.missing) return "none";
  if (value.set) return `{${value.set.map(shownTla).join(", ")}}`;
  if (value.record) return value.record.map(([name, one]) => `${name}=${shownTla(one)}`).join(" ");
  return `<<${value.tuple.map(shownTla).join(", ")}>>`;
}

/** One record of `SpexRecord` as a step: the event with its params,
 * and the effect the code gave, or null where it gave none. */
function recordStep(text) {
  const read = parseTla(text);
  const [call, effect] = read?.tuple ?? [];
  if (!call?.record) return { call: text, effect: null };
  const event = call.record.find(([name]) => name === "event");
  const params = call.record.filter(([name]) => name !== "event");
  const shown = [event ? shownTla(event[1]) : "?", ...params.map(([name, one]) => `${name}=${shownTla(one)}`)].join(" ");
  const gave = effect?.record && effect.record.length > 0 ? shownTla(effect) : null;
  return { call: shown, effect: gave };
}

/** A run folder's `SpexRecords.tla`: its records, its sequences by
 * their places, and the translation that judged them. */
function readRecordsModule(file) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const translation = /walked through the model of translation (\S+?)\.?$/.exec(lines.find((line) => line.includes("walked through the model of translation")) ?? "")?.[1] ?? null;
  const records = [];
  const sequences = [];
  let part = null;
  let current = null;
  for (const line of lines) {
    if (line === "SpexRecord == <<") part = "records";
    else if (line === "SpexSequence == <<") part = "sequences";
    else if (line === ">>") part = null;
    else if (part === "records") records.push(line.trim().replace(/\s*\\\* \d+$/, "").replace(/,$/, ""));
    else if (part === "sequences") {
      if (/^\s*\\\* \d+: /.test(line)) {
        current = [];
        sequences.push(current);
      } else if (current !== null) current.push(...(line.match(/\d+/g) ?? []).map(Number));
    }
  }
  return { translation, records, sequences };
}

/** What TLC printed of each sequence in a run folder's
 * `SpexRecords.user`: by its number there, the records matched, what
 * the model says of the first not matched and the model's effect. */
function readJudged(file) {
  const judged = new Map();
  if (!existsSync(file)) return judged;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const read = parseTla(line.trim());
    const [what, k, tuple] = read?.tuple ?? [];
    const [matched, , said, model] = tuple?.tuple ?? [];
    if (what !== "sequence" || typeof k !== "number" || typeof matched !== "number" || typeof said !== "string") continue;
    judged.set(k, { matched, said, model: model?.record ? shownTla(model) : null });
  }
  return judged;
}

/** The lines of one `sequences*.txt`: each sequence with its run
 * folder, its number there, its name and whether it is whole. */
function readSequenceList(file) {
  const found = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const one = /^(?:(\S+) (\d+)|no run): (.*?): (whole|not whole: .*); (\d+) records?, (\d+) handed to TLC$/.exec(line);
    if (one) {
      found.push({ number: found.length + 1, folder: one[1] ?? null, place: one[2] ? Number(one[2]) : null, name: one[3], whole: one[4], records: Number(one[5]) });
    }
  }
  return found;
}

/**
 * One sequence as the kept files give it: each record handed to TLC
 * with the code's effect and how the walk of the first translation
 * judged it. The walk stops at the first record not matched, so the
 * records after it are not judged.
 */
function sequenceOf(kept, entry) {
  const shown = { number: entry.number, name: entry.name, whole: entry.whole, folder: entry.folder, place: entry.place, translation: null, records: [], verdict: null };
  if (entry.folder === null) {
    shown.verdict = "not judged: no run of TLC holds it";
    return shown;
  }
  const folder = join(kept, entry.folder);
  const module = join(folder, "SpexRecords.tla");
  if (!existsSync(module)) {
    shown.verdict = `not told: ${entry.folder}/SpexRecords.tla is not kept`;
    return shown;
  }
  const { translation, records, sequences } = readRecordsModule(module);
  shown.translation = translation;
  const places = sequences[entry.place - 1] ?? [];
  const judged = readJudged(join(folder, "SpexRecords.user")).get(entry.place);
  places.forEach((place, at) => {
    const step = recordStep(records[place - 1] ?? "?");
    let judgedAs = "not told";
    if (judged !== undefined) {
      if (at < judged.matched) judgedAs = "matched";
      else if (at === judged.matched && judged.said !== "matched") judgedAs = judged.said;
      else judgedAs = "not judged";
    }
    shown.records.push({ ...step, judged: judgedAs, model: judged !== undefined && at === judged.matched && judged.said !== "matched" ? judged.model : null });
  });
  if (judged === undefined) shown.verdict = `not told: ${entry.folder}/SpexRecords.user holds no line of it`;
  else if (judged.said === "matched") shown.verdict = places.length === 1 ? "the model's effect at its one record" : `the model's effect at each of its ${places.length} records`;
  else shown.verdict = `${judged.said} at record ${judged.matched + 1} of ${places.length}`;
  return shown;
}

/** The copies whose sequences the kept folder lists: the project's
 * code first, then each kept fault's. */
function keptCopies(kept) {
  if (!existsSync(kept)) return [];
  return readdirSync(kept)
    .filter((name) => /^sequences(-.+)?\.txt$/.test(name))
    .sort((a, b) => (a === "sequences.txt" ? -1 : b === "sequences.txt" ? 1 : a < b ? -1 : 1))
    .map((name) => ({ copy: name === "sequences.txt" ? "the code" : `kept fault ${name.slice("sequences-".length, -".txt".length)}`, list: readSequenceList(join(kept, name)) }));
}

/** The sequences `--sequence` names: by number, by name, or by the
 * label of a case it causes. */
function chosenSequences(list, wanted) {
  if (/^\d+$/.test(wanted)) return list.filter((entry) => entry.number === Number(wanted));
  const exact = list.filter((entry) => entry.name === wanted);
  if (exact.length > 0) return exact;
  const quoted = list.filter((entry) => entry.name.includes(`"${wanted}"`));
  return quoted.length > 0 ? quoted : list.filter((entry) => entry.name.includes(wanted));
}

/**
 * Each forbidden case of the guard, from the report's own lines, with
 * how this code stood against it: carried out where the report says
 * the code as it stands does it; and the verdict of each sequence of
 * the kept records that causes it.
 */
function forbiddenCases(block, kept) {
  const project = keptCopies(kept).find((one) => one.copy === "the code")?.list ?? [];
  const cases = [];
  for (const line of block) {
    const one = /^  Forbidden case "(.*)": (.*)$/.exec(line);
    if (!one) continue;
    const sequences = project.filter((entry) => entry.name.includes(`the forbidden case "${one[1]}"`)).map((entry) => sequenceOf(kept, entry));
    cases.push({ label: one[1], report: one[2], carriedOut: one[2] === "the code as it stands does this", sequences });
  }
  return cases;
}

// ---------------------------------------------------------------
// A rerun of the binding's commands and tests, for their output
// ---------------------------------------------------------------

/** The words of a one-line flow list, plain or quoted; null where one
 * is in another form. */
function flowList(inner) {
  const found = [];
  for (const word of inner.trim() === "" ? [] : flowWords(inner)) {
    const text = word.trim();
    const quoted = /^"([^"\\]*)"$/.exec(text) ?? /^'([^']*)'$/.exec(text);
    if (quoted) found.push(quoted[1]);
    else if (text !== "" && !/^[\s#'"&*!|>%@`{}[\],]/.test(text) && !text.includes(": ")) found.push(text);
    else return null;
  }
  return found;
}

/** binding.yaml's `commands` and `tests` where they are written as
 * block lists of one-line lists and a one-line list; a cause where
 * not, since they are read only to rerun them. */
function readRunnable(raw) {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const commands = [];
  let tests = null;
  let key = null;
  for (const line of lines) {
    if (/^\s*(#.*)?$/.test(line) || /^---\s*$/.test(line)) continue;
    const head = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(.*)$/.exec(line);
    if (head) {
      key = head[1];
      const value = (beforeComment(head[2]) ?? "").trim();
      if (key === "commands" && value !== "") return { cause: "commands are not written as a block list of one-line lists" };
      if (key === "tests" && value !== "" && value !== "~" && value !== "null") {
        tests = value.startsWith("[") && value.endsWith("]") ? flowList(value.slice(1, -1)) : null;
        if (tests === null) return { cause: "tests are not written as a one-line list" };
      }
      continue;
    }
    if (key === "commands") {
      const entry = /^\s+-[ \t]+\[(.*)\]$/.exec((beforeComment(line) ?? "").trimEnd());
      const words = entry ? flowList(entry[1]) : null;
      if (words === null || words.length === 0) return { cause: "commands are not written as a block list of one-line lists" };
      commands.push(words);
    } else if (key === "tests") return { cause: "tests are not written as a one-line list" };
  }
  return { commands, tests };
}

/** Copy `from`, links followed, to `to`, leaving out node_modules and
 * .git; each folder copied is listed in `folders`. */
function copyFollowing(from, to, rel, folders, held = []) {
  const stat = statSync(from, { throwIfNoEntry: false });
  if (stat === undefined) return;
  if (stat.isDirectory()) {
    const reached = realpathSync.native(from);
    if (held.includes(reached)) return;
    mkdirSync(to, { recursive: true });
    folders.add(rel);
    for (const name of readdirSync(from).sort()) {
      if (LEFT_OUT.includes(name)) continue;
      copyFollowing(join(from, name), join(to, name), rel === "" ? name : `${rel}/${name}`, folders, [...held, reached]);
    }
  } else if (stat.isFile()) {
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(from), { mode: stat.mode & 0o777 });
  }
}

/** The last `count` lines of a text that are not blank. */
function lastLines(text, count) {
  return text.split(/\r?\n/).filter((line) => line.trim() !== "").slice(-count);
}

/** The first failing test a test runner printed, with the lines that
 * tell its failure: node --test's `not ok` or `✖` line, or another
 * runner's `FAIL` line, and what follows it; null where none is found. */
function firstFailing(text) {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => /^\s*not ok \d+ /.test(line) || /^\s*✖ /.test(line) || /^\s*(FAIL|×) /.test(line));
  if (at < 0) return null;
  const found = [lines[at]];
  for (const line of lines.slice(at + 1, at + 40)) {
    if (/^\s*(ok|not ok) \d+ /.test(line) || /^\s*[✔✖] /.test(line)) break;
    found.push(line);
  }
  return found.filter((line) => line.trim() !== "").slice(0, 25);
}

/**
 * Rerun the binding's commands, then its tests, in a copy of the
 * tree's declared files and the binding's folder as Spex makes one,
 * with the project's node_modules linked in, each command's output and
 * the tests' kept under `<keep>/rerun/`. It takes no part in any
 * result: Spex keeps only their status, and the rerun gives their words.
 */
function rerun({ keep, tree, lists, bindingFolder, runnable, env, seconds }) {
  const folder = join(keep, "rerun");
  const copy = join(folder, "copy");
  const temp = join(folder, "temp");
  const records = join(folder, "records");
  for (const one of [copy, temp, records]) mkdirSync(one, { recursive: true });
  const folders = new Set([""]);
  for (const path of [...lists.files, bindingFolder]) {
    const parts = path.split("/");
    for (let k = 1; k < parts.length; k += 1) folders.add(parts.slice(0, k).join("/"));
    copyFollowing(join(tree, ...parts), join(copy, ...parts), path, folders);
  }
  for (const path of folders) {
    const modules = join(tree, ...path.split("/").filter(Boolean), "node_modules");
    if (!statSync(modules, { throwIfNoEntry: false })?.isDirectory()) continue;
    const at = join(copy, ...path.split("/").filter(Boolean), "node_modules");
    if (stands(at)) continue;
    mkdirSync(dirname(at), { recursive: true });
    symlinkSync(realpathSync.native(modules), at, "junction");
  }
  const steps = [];
  const run = (what, words, file, extra = {}) => {
    const out = join(folder, file);
    const fd = openSync(out, "w");
    let ran;
    try {
      const program = words[0] === "node" ? process.execPath : words[0];
      ran = spawnSync(program, words.slice(1), {
        cwd: copy,
        env: { ...env, TMPDIR: temp, TMP: temp, TEMP: temp, ...extra },
        stdio: ["ignore", fd, fd],
        timeout: seconds * 1000,
        windowsHide: true,
      });
    } finally {
      closeSync(fd);
    }
    const text = readFileSync(out, "utf8");
    const ended = ran.error ? `could not start: ${ran.error.message}` : ran.signal ? `ended by ${ran.signal}` : `status ${ran.status}`;
    const step = { what, words, ended, ok: !ran.error && ran.status === 0, output: out };
    if (!step.ok) step.excerpt = (what === "tests" && firstFailing(text)) || lastLines(text, 20);
    steps.push(step);
    return step.ok;
  };
  let ok = true;
  for (const [index, words] of runnable.commands.entries()) {
    ok = run(`command ${index + 1}`, words, `command-${index + 1}.txt`);
    if (!ok) break;
  }
  if (ok && runnable.tests !== null) run("tests", runnable.tests, "tests.txt", { SPEX_RECORDS: records });
  return { folder, steps };
}

/** The pinned TLC jar, as src/guards/tlc.ts names and checks it. */
const TLC_JAR = "tla2tools-1.7.4.jar";
const TLC_SHA256 = "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88";

/** The version in a line such as `spex 5.0.0` or `Spex 5.0.0`. */
const versionIn = (line) => /\d+\.\d+\.\d+[^\s,]*/.exec(line ?? "")?.[0] ?? null;

/** The code test of one declaration: a path is code where it is under
 * the declaration's code, or under its files where code names none,
 * by its words or by where it leads in the tree, and no probe, which an
 * adapter may replace wherever it stands. */
function codeTest(lists, full) {
  const reaches = (entry, path) => {
    if (!stands(full(entry))) return false;
    try {
      return within(realpathSync.native(full(entry)), real(full(path)));
    } catch {
      return false;
    }
  };
  return (path) => {
    const parts = path.split("/");
    if (parts.includes("node_modules") || parts.includes(".git")) return false;
    const reached = real(full(path));
    if (lists.probes.includes(path) || lists.probes.some((probe) => stands(full(probe)) && real(full(probe)) === reached)) return false;
    const byWords = under(path, lists.files) && (lists.code.length === 0 || under(path, lists.code));
    const byIdentity = lists.files.some((entry) => reaches(entry, path)) && (lists.code.length === 0 || lists.code.some((entry) => reaches(entry, path)));
    return byWords || byIdentity;
  };
}

/** The identity of each file of the code: each file reached from the
 * declarations' files, links followed inside the tree, that is code. */
function codeIdentities(tree, entries, isCode) {
  const top = real(tree);
  const ids = new Set();
  const walk = (path, held) => {
    const at = join(tree, ...path.split("/"));
    let reached;
    try {
      reached = realpathSync.native(at);
    } catch {
      return;
    }
    if (!within(top, reached)) return;
    const stat = statSync(at);
    if (stat.isDirectory()) {
      if (held.includes(reached)) return;
      for (const name of readdirSync(at).sort()) if (!LEFT_OUT.includes(name)) walk(`${path}/${name}`, [...held, reached]);
    } else if (stat.isFile() && isCode(path)) ids.add(reached);
  };
  for (const entry of entries) walk(entry, []);
  return ids;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  const top = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
  if (top.status !== 0) throw new Refusal("not inside a Git repository: run from the project's root");
  const root = top.stdout.trim();
  const rootReal = real(root);
  const here = (path) => join(root, ...path.split("/"));

  // Today's guard and binding, by their declarations as they will stand
  // in the tree: today's, or --with's where --redeclare lets it replace
  // them.
  const withFolder = opts.with === undefined ? null : resolve(opts.with);
  if (withFolder && !statSync(withFolder, { throwIfNoEntry: false })?.isDirectory()) throw new Refusal(`--with: no folder: ${opts.with}`);
  const declared = (path) => {
    const over = withFolder && join(withFolder, ...path.split("/"));
    if (over && stands(over)) {
      if (!opts.redeclare) {
        throw new Refusal(`--with: replaces ${path}, which makes the model check and the proofs run again: give --redeclare to allow it`);
      }
      if (!lstatSync(over).isFile()) throw new Refusal(`--with: ${path} is not a file`);
      return { text: readFileSync(over, "utf8"), replaced: true };
    }
    return stands(here(path)) ? { text: readFileSync(here(path), "utf8"), replaced: false } : null;
  };
  const guardFolder = `guards/${opts.guard}`;
  const guardFile = `${guardFolder}/guard.yaml`;
  if (!stands(here(guardFile))) throw new Refusal(`${guardFile}: no such guard`);
  const binding = plainKey(readFileSync(here(guardFile), "utf8"), "binding");
  if (!binding) throw new Refusal(`${guardFile}: names no binding this script can read`);
  if (!FOLDER_NAME.test(binding)) throw new Refusal(`${guardFile}: '${binding}' cannot be a binding's name`);
  const guardDeclared = declared(guardFile);
  if (guardDeclared.replaced && plainKey(guardDeclared.text, "binding") !== binding) {
    throw new Refusal(`--with: ${guardFile} names another binding than today's ${binding}`);
  }
  const bindingFolder = `guards/bindings/${binding}`;
  const declarationFile = `${bindingFolder}/binding.yaml`;
  if (!stands(here(declarationFile))) throw new Refusal(`${declarationFile}: no such binding`);
  const declaration = declared(declarationFile);
  const lists = readDeclaration(declaration.text, declarationFile);
  // With --redeclare, today's declaration's code is protected beside
  // the replacing one's.
  const todayLists = declaration.replaced ? readDeclaration(readFileSync(here(declarationFile), "utf8"), declarationFile) : lists;
  const redeclared = guardDeclared.replaced || declaration.replaced;
  const runnable = readRunnable(declaration.text);
  const limit = Number(/^limits:.*\bseconds:\s*(\d+)/m.exec(guardDeclared.text)?.[1] ?? 300);

  const named = git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${opts.at}^{commit}`]);
  if (named.status !== 0) throw new Refusal(`no commit: ${opts.at}`);
  const commit = named.stdout.trim();
  const subject = git(root, ["log", "-1", "--no-show-signature", "--format=%s", commit]).stdout.trim();

  const modulesFolder = opts.modules === undefined ? null : resolve(opts.modules);
  if (modulesFolder && !statSync(modulesFolder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Refusal(`--modules: no folder: ${opts.modules}`);
  }
  const modules = modulesFolder ?? (statSync(here("node_modules"), { throwIfNoEntry: false })?.isDirectory() ? here("node_modules") : null);
  if (modules) {
    const linked = selfLinks(modules, rootReal);
    if (linked.length > 0) {
      throw new Refusal(
        `${modules} holds ${linked.join(", ")}, which leads back into the project: the past code would load today's; name a node_modules folder without it with --modules`,
      );
    }
  }
  const faultPatch = opts.fault === undefined ? null : resolve(opts.fault);
  if (faultPatch && !statSync(faultPatch, { throwIfNoEntry: false })?.isFile()) throw new Refusal(`--fault: no file: ${opts.fault}`);
  if (faultPatch && !faultPatch.endsWith(".patch")) throw new Refusal("--fault: a kept fault is a .patch file");
  if (faultPatch && !FOLDER_NAME.test(basename(faultPatch, ".patch"))) throw new Refusal(`--fault: '${basename(faultPatch)}' cannot be a kept fault's name`);
  for (const path of opts.carry) if (!stands(here(path))) throw new Refusal(`${path}: not in the working folder`);
  // A probe the replacing declaration names may come with --with alone.
  const probes = lists.probes.filter((path) => stands(here(path)) || !withFolder || !stands(join(withFolder, ...path.split("/"))));
  const carried = ["specs", guardFolder, bindingFolder, ...probes];
  for (const path of carried) if (!stands(here(path))) throw new Refusal(`${path}: not in the working folder`);

  const keep = keepFolder(opts.keep, rootReal);
  const tree = join(keep, "tree");
  const kept = join(keep, "verify");
  const temp = join(keep, "temp");
  const home = join(keep, "home");
  const npm = join(keep, "npm");
  for (const folder of [tree, temp, home]) mkdirSync(folder);

  // The verifier's environment: no Git variable leads it to the
  // project's repository, none above the folder is found, no agent is
  // named, and its temp folder, Spex home and npm cache and logs are the
  // replay's own, so an npx verifier writes nothing outside it.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^GIT_/i.test(name) && name.toUpperCase() !== "SPEX_AGENT" && !/^npm_config_(cache|logs_dir|logs_max|update_notifier)$/i.test(name),
    ),
  );
  env.GIT_CEILING_DIRECTORIES = [...new Set([real(keep), keep])].join(delimiter);
  Object.assign(env, {
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    SPEX_HOME: home,
    npm_config_cache: join(npm, "cache"),
    npm_config_logs_dir: join(npm, "logs"),
    npm_config_update_notifier: "false",
  });

  // The pinned TLC of the user's Spex home, copied, never linked: a
  // missing or stale one is downloaded into the replay's home.
  const userJar = join(process.env.SPEX_HOME?.trim() ? resolve(process.env.SPEX_HOME.trim()) : join(homedir(), ".spex"), "tools", TLC_JAR);
  let tlcJar = null;
  if (statSync(userJar, { throwIfNoEntry: false })?.isFile() && !within(rootReal, real(userJar))) {
    mkdirSync(join(home, "tools"));
    copyFileSync(userJar, join(home, "tools", TLC_JAR));
    const pinned = createHash("sha256").update(readFileSync(join(home, "tools", TLC_JAR))).digest("hex") === TLC_SHA256;
    tlcJar = { from: real(userJar), pinned };
  }

  const [command, ...first] = words(opts.spex);
  if (!command) throw new Refusal("--spex: no command");
  const spawn = (args, extra = {}) =>
    spawnSync(command, [...first, ...args], { cwd: tree, env, encoding: "utf8", maxBuffer: 1 << 30, shell: process.platform === "win32", ...extra });

  // A comparison needs the verifier it ran: one that cannot say its
  // version is not run.
  const asked = spawn(["--version"], { timeout: 600_000 });
  const verifier = asked.status === 0 ? asked.stdout.trim().split(/\r?\n/)[0] : "";
  if (!verifier) throw new Refusal(`${opts.spex} --version said no version: a replay needs an identified verifier`);

  const recordPath = `${guardFolder}/checked.json`;
  const record = recordKeeper(recordPath);
  const write = treeWriter(tree, record);
  const submodules = exportTree(root, commit, write);

  for (const { then, now } of opts.map) {
    if (!write.holds(then)) throw new Refusal(`--map: ${then} is not in the tree of ${commit.slice(0, 12)}`);
    if (write.holds(now)) throw new Refusal(`--map: the tree of ${commit.slice(0, 12)} already holds ${now}`);
    write.move(then, now);
  }

  // The code the rule depends on, as Spex takes it, by the declaration
  // in force and, with --redeclare, today's as well; and the identity
  // of each of its files in the tree, which nothing laid may replace.
  const full = (path) => join(tree, ...path.split("/"));
  const tests = [codeTest(lists, full), ...(todayLists === lists ? [] : [codeTest(todayLists, full)])];
  const isCode = (path) => tests.some((test) => test(path));
  const ids = codeIdentities(tree, [...new Set([...lists.files, ...todayLists.files])], isCode);
  const refusing = { isCode, ids, refuse: true, added: [], kept: new Set() };
  const keeping = { isCode, ids, refuse: false, added: refusing.added, kept: refusing.kept };

  // Today's specs, guard, binding and probes, which leave the code as
  // the commit had it, then what was asked for, which may not touch it.
  // The kept faults are not read, nor a check record from a link.
  const faultsFolder = here(`${guardFolder}/faults`);
  const working = sourceFolder(root, "the working folder", (at) => at === faultsFolder);
  for (const path of carried) write.lay(working, here(path), path, keeping);
  for (const path of opts.carry) write.lay(working, here(path), path, refusing);
  let over = null;
  if (withFolder) {
    over = sourceFolder(withFolder, "--with");
    write.layOver(over, withFolder, "", refusing);
  }

  // The kept faults: none, or the --fault patch alone, under a name no
  // check record's digest of the kept faults was taken of, so that no
  // recorded outcome stands for its trial.
  const faults = `${guardFolder}/faults`;
  write.remove(faults);
  let faultFile = null;
  if (faultPatch) {
    faultFile = `${faults}/${basename(faultPatch, ".patch")}-replayed-${randomBytes(4).toString("hex")}.patch`;
    write.place(faultFile, readFileSync(faultPatch));
  }

  // The check record as the tree holds it now, after every overlay: one
  // laid from a link was left out; one that is a link or no file is not
  // carried.
  const recordStat = lstatSync(write.full(recordPath), { throwIfNoEntry: false });
  let checkRecord = record.linked ? "linked, not carried" : "none";
  if (recordStat?.isSymbolicLink()) checkRecord = "linked, not carried";
  else if (recordStat?.isFile()) checkRecord = "carried";
  else if (recordStat) checkRecord = "not a file, not carried";
  if (recordStat && !recordStat.isFile()) write.remove(recordPath);

  // Placeholders where a path must stand and the past tree has none.
  const placeholders = [];
  for (const path of opts.absent) {
    if (write.holds(path)) throw new Refusal(`--absent: the tree holds ${path}`);
    write.place(path, placeholderText(path));
    placeholders.push(path);
  }
  for (const path of lists.apart) {
    if (write.holds(path)) continue;
    write.place(path, placeholderText(path));
    placeholders.push(path);
  }

  let linkedModules = null;
  if (modules && !write.holds("node_modules")) {
    write.link(modules, "node_modules", "junction");
    linkedModules = real(modules);
  }

  // How what was read from the working folder, the --fault patch and
  // --with's files where they lie in the project, stands against HEAD.
  const inProject = (path) => (within(rootReal, path) ? relative(rootReal, path).split(sep).join("/") : null);
  const fromProject = [
    ...working.files,
    ...(faultPatch ? [inProject(real(faultPatch))] : []),
    ...(over ? over.files.map((path) => inProject(join(over.base, ...path.split("/")))) : []),
  ].filter((path) => path !== null && path !== "" && !path.startsWith(".."));
  const standing = provenance(root, fromProject);

  const args = ["verify", ...(opts.full ? ["--full"] : []), "--keep", kept, opts.guard];
  const started = Date.now();
  const run = spawn(args);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (run.error) throw new Refusal(`${opts.spex}: ${run.error.message}`);
  const report = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const reportFile = join(keep, "report.txt");
  writeFileSync(reportFile, report);

  const block = blockOf(report, opts.guard);
  const told = summarize(report, opts.guard);
  // The kept fault by the name it was given, with the name it was kept under.
  const laidName = faultFile && basename(faultFile, ".patch");
  const fault = faultPatch ? basename(faultPatch, ".patch") : null;
  for (const one of told.faults) if (one.name === laidName) Object.assign(one, { name: fault, keptAs: laidName });

  // The version the run itself reports, against --version's.
  const reportedLine = block.find((line) => /^ {4}Spex \S+, Node /.test(line));
  const verifierReported = reportedLine ? versionIn(reportedLine) : null;
  const verifierDiffers = verifierReported !== null && versionIn(verifier) !== verifierReported;

  // What the kept records tell of each forbidden case and of each
  // sequence asked for.
  const keptGuard = join(kept, opts.guard);
  const cases = forbiddenCases(block, keptGuard);
  const sequences = [];
  for (const wanted of opts.sequence) {
    const copies = keptCopies(keptGuard);
    const found = copies.flatMap(({ copy, list }) => chosenSequences(list, wanted).map((entry) => ({ copy, ...sequenceOf(keptGuard, entry) })));
    sequences.push({ wanted, found, cause: copies.length === 0 ? `${keptGuard} holds no sequences.txt` : found.length === 0 ? "no kept sequence has this number or name" : null });
  }

  // Where the project's run failed at a command of the binding or at
  // the tests, their output, which Spex does not keep.
  let inFault = false;
  const projectLines = block.filter((line) => {
    if (/^ {2}\S/.test(line)) inFault = line.startsWith("  Kept fault ");
    return !inFault;
  });
  const failing = /(?:a failing binding: )?command \d+ \(.*\) (?:ended with status|ended early|could not start).*|the tests ended with status.*/;
  const failedAt = projectLines.map((line) => failing.exec(line)?.[0]).find((found) => found !== undefined) ?? null;
  let rerunOf = null;
  if (failedAt !== null) {
    rerunOf =
      "cause" in runnable
        ? { because: failedAt.trim(), cause: `not rerun: ${runnable.cause}` }
        : { because: failedAt.trim(), ...rerun({ keep, tree, lists, bindingFolder, runnable, env, seconds: limit }) };
  }

  const summary = {
    guard: opts.guard,
    commit,
    subject,
    verifier,
    verifierReported,
    verifierDiffers,
    checkRecord,
    redeclared,
    ...told,
    forbiddenCases: cases,
    sequences,
    rerun: rerunOf,
    fault,
    faultFile,
    spexExit: run.status,
    seconds,
    options: {
      at: opts.at,
      map: opts.map,
      carry: opts.carry,
      with: withFolder,
      redeclare: opts.redeclare,
      fault: faultPatch,
      absent: opts.absent,
      modules: modulesFolder,
      sequence: opts.sequence,
      full: opts.full,
      spex: opts.spex,
    },
    modules: linkedModules,
    spexHome: home,
    tlcJar,
    npmCache: env.npm_config_cache,
    temp,
    submodules,
    placeholders,
    addedUnderCode: refusing.added,
    keptAsTheCommitHadIt: [...refusing.kept].sort(),
    linksFollowed: [...working.links, ...(over?.links ?? [])],
    uncommitted: standing.states ?? "unknown",
    uncommittedCause: standing.cause ?? null,
    report: reportFile,
    tree,
  };
  const json = JSON.stringify(summary, null, 2);
  writeFileSync(join(keep, "replay.json"), `${json}\n`);
  console.log(opts.json ? json : asText(summary));
  return summary.result === null && summary.faults.length === 0 ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (error) {
  // A refusal, or what the file system said where the tree could not
  // be prepared: one line, never a stack.
  const fileError = typeof error?.code === "string" && typeof error?.syscall === "string";
  if (!(error instanceof Refusal) && !fileError) throw error;
  console.error(`replay: ${error.message}`);
  if (error instanceof Refusal) console.error("Run with --help for the usage.");
  process.exitCode = 2;
}
