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
  lstatSync,
  mkdirSync,
  mkdtempSync,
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
                         which the tree must not hold (repeatable)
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
  --spex <command>       The spex command (default: spex; e.g. "npx @sublang/spex@<version>")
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
running no hook or filter; a submodule is left out and reported. Over it
are laid, in this order: today's specs, the guard's folder without its
faults/ and without a check record that is a link, the binding's folder
and its probes, each --carry, the files of --with, the --fault patch as
the one file of faults/, the placeholders and the node_modules link. A
link among what is laid, from the working folder or from --with, is laid
as the file or folder it leads to, and reported, where it leads to one
inside the folder it is taken from; one that leads outside it or nowhere
is refused. A path whose folder leads out of the tree through a link is
refused, and a link at a path laid over is replaced, never followed.

The code is every file under the binding's files, and under its code
where that names any, except its probes, by its path or by where it
leads in the tree. A --carry or a file of --with may not replace or
remove a file the tree holds there: the past code is what is checked;
one added there is reported. A path of the binding's apart the tree
lacks gets a placeholder as --absent writes. A binding.yaml whose files,
code, probes or apart this script cannot read for certain is refused:
it reads a mapping of plain keys at the line's start, with each of the
four a block list or a one-line [a, b] list of plain or quoted paths.

The check record goes with the guard as the file it is; one the tree
holds at the end that is a link or no file is removed and reported. With
--fault the patch is kept under a name no check record was taken of, so
the record's outcome of the kept faults cannot stand for it and it is
tried afresh; the record itself is not changed.

spex verify runs in the tree with no GIT_ variable but
GIT_CEILING_DIRECTORIES, which keeps it from any repository above,
without SPEX_AGENT, so no agent is called, and with TMPDIR, TMP, TEMP and
SPEX_HOME naming folders under the kept folder; that Spex home's tools/
links to the one of SPEX_HOME (default ~/.spex) where that is outside the
project, so a TLC kept there is used and not downloaded again. A
node_modules holding a link back into the project's own files is refused.

Exit status: 0 where spex verify gave the guard a result or a kept fault
an outcome, 1 where the guard could not be checked, 2 for a usage error,
a verifier whose version cannot be read or a tree that could not be
prepared.`;

/** A usage or preparation error: printed, exit 2. */
class Refusal extends Error {}

const VALUED = ["guard", "at", "with", "fault", "keep", "spex", "modules", "map", "carry", "absent"];
const MANY = new Set(["map", "carry", "absent"]);
const FLAGS = new Set(["full", "json", "redeclare"]);
const OPTION_NAMES = [...VALUED, ...FLAGS, "help"];

/** Whether a word holds several options run together, as a shell
 * variable left unquoted in one place and quoted in another gives. */
function unsplit(word) {
  if (/^--[^=\s]*\s/.test(word)) return true;
  return new RegExp(` --(?:${OPTION_NAMES.join("|")})(?:[=\\s]|$)`).test(word);
}

function parseArgs(argv) {
  const opts = { map: [], carry: [], absent: [], spex: "spex", full: false, json: false, redeclare: false };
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
 * Where `protect` is given, nothing the tree holds as code is replaced
 * or removed, and each file added as code is noted in `added`.
 */
function treeWriter(tree) {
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

  const write = {
    full,
    holds: (path) => stands(full(path)),
    remove: (path) => rmSync(contain(path), { recursive: true, force: true }),
    /** Nothing at `path` that the tree holds as code may go. */
    keepCode(path, protect) {
      if (!protect) return;
      const replaced = entriesAt(path).find(protect.isCode);
      if (replaced !== undefined) throw new Refusal(`${replaced}: is code the rule depends on; a replay checks the past code as it was`);
    },
    /** Write a file's bytes at `path`, with its mode. */
    file(path, bytes, mode, protect) {
      const target = contain(path);
      if (stands(target)) {
        write.keepCode(path, protect);
        rmSync(target, { recursive: true, force: true });
      } else if (protect?.isCode(path) && !protect.added.includes(path)) protect.added.push(path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { mode });
      chmodSync(target, mode);
    },
    /** Lay what `from` holds over `path`, replacing what stands there. */
    lay(source, from, path, protect = null) {
      write.keepCode(path, protect);
      write.remove(path);
      write.copy(source, from, path, protect, []);
    },
    /** Lay the files `from` holds at the same paths, replacing only
     * the files it holds. */
    layOver(source, from, prefix, protect) {
      for (const name of readdirSync(from).sort()) {
        if (LEFT_OUT.includes(name)) continue;
        const path = prefix ? `${prefix}/${name}` : name;
        const at = join(from, name);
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
      const stat = source.read(from, path);
      if (stat.isDirectory()) {
        const reached = realpathSync.native(from);
        if (held.includes(reached)) throw new Refusal(`${source.what}: ${path} leads back to a folder that holds it`);
        mkdirSync(contain(path), { recursive: true });
        for (const name of readdirSync(from).sort()) {
          if (LEFT_OUT.includes(name) || source.skip(join(from, name))) continue;
          write.copy(source, join(from, name), `${path}/${name}`, protect, [...held, reached]);
        }
      } else if (stat.isFile()) write.file(path, readFileSync(from), stat.mode & 0o777, protect);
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
 * A folder files are laid from: the working folder or --with's. Each
 * entry read from it is checked to lead to a file or folder inside it,
 * links followed; one that leads outside it or nowhere is refused, as
 * Spex refuses a probe that leads out of the project. Each link
 * followed is noted, and each file read by its path inside the folder.
 */
function sourceFolder(folder, what, skip = () => false) {
  const base = real(folder);
  const source = {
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
  out.push(`Verifier: ${summary.verifier}`);
  out.push(`Check record: ${summary.checkRecord}`);
  if (summary.redeclared) out.push("Declaration: replaced by --with, so the model check and the proofs run again");
  out.push(`Modules: ${summary.modules ?? "none linked"}`);
  out.push(`Spex home: ${summary.spexHome}${summary.tools ? `, its tools/ linked to ${summary.tools}` : ""}`);
  list("Submodules left out", summary.submodules);
  list("Placeholders written", summary.placeholders);
  list("Added under code", summary.addedUnderCode);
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

/** Each link of a node_modules folder, at its top, under a scope and
 * under .bin, that leads into the project outside every node_modules
 * folder: an installed package that is the project's own files. */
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
      } else if (entry.isDirectory() && prefix === "" && (entry.name.startsWith("@") || entry.name === ".bin")) look(at, `${path}/`);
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
  const redeclared = guardDeclared.replaced || declaration.replaced;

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
  for (const folder of [tree, temp, home]) mkdirSync(folder);

  // The verifier's environment: no Git variable leads it to the
  // project's repository, none above the folder is found, no agent is
  // named, and its temp folder and Spex home are the replay's own. The
  // home's tools/ is the user's, where that lies outside the project,
  // so a TLC kept there is read and not downloaded again.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name) && name.toUpperCase() !== "SPEX_AGENT"));
  env.GIT_CEILING_DIRECTORIES = [...new Set([real(keep), keep])].join(delimiter);
  Object.assign(env, { TMPDIR: temp, TMP: temp, TEMP: temp, SPEX_HOME: home });
  const userTools = join(process.env.SPEX_HOME?.trim() ? resolve(process.env.SPEX_HOME.trim()) : join(homedir(), ".spex"), "tools");
  let tools = null;
  if (statSync(userTools, { throwIfNoEntry: false })?.isDirectory() && !within(rootReal, real(userTools))) {
    symlinkSync(real(userTools), join(home, "tools"), "junction");
    tools = real(userTools);
  }
  const [command, ...first] = words(opts.spex);
  if (!command) throw new Refusal("--spex: no command");
  const spawn = (args, extra = {}) =>
    spawnSync(command, [...first, ...args], { cwd: tree, env, encoding: "utf8", maxBuffer: 1 << 30, shell: process.platform === "win32", ...extra });

  // A comparison needs the verifier it ran: one that cannot say its
  // version is not run.
  const asked = spawn(["--version"], { timeout: 60_000 });
  const verifier = asked.status === 0 ? asked.stdout.trim().split(/\r?\n/)[0] : "";
  if (!verifier) throw new Refusal(`${opts.spex} --version said no version: a replay needs an identified verifier`);

  const write = treeWriter(tree);
  const submodules = exportTree(root, commit, write);

  for (const { then, now } of opts.map) {
    if (!write.holds(then)) throw new Refusal(`--map: ${then} is not in the tree of ${commit.slice(0, 12)}`);
    if (write.holds(now)) throw new Refusal(`--map: the tree of ${commit.slice(0, 12)} already holds ${now}`);
    write.move(then, now);
  }

  // The code the rule depends on, as Spex takes it: under `files`, and
  // under `code` where it names any, by its path or by where it leads in
  // the tree, and no probe, which an adapter may replace wherever it
  // stands.
  const full = (path) => join(tree, ...path.split("/"));
  const reaches = (entry, path) => {
    if (!stands(full(entry))) return false;
    try {
      return within(realpathSync.native(full(entry)), real(full(path)));
    } catch {
      return false;
    }
  };
  const isCode = (path) => {
    const parts = path.split("/");
    if (parts.includes("node_modules") || parts.includes(".git")) return false;
    const reached = real(full(path));
    if (lists.probes.includes(path) || lists.probes.some((probe) => stands(full(probe)) && real(full(probe)) === reached)) return false;
    const byWords = under(path, lists.files) && (lists.code.length === 0 || under(path, lists.code));
    const byIdentity = lists.files.some((entry) => reaches(entry, path)) && (lists.code.length === 0 || lists.code.some((entry) => reaches(entry, path)));
    return byWords || byIdentity;
  };
  // The past code stays as the commit held it: nothing carried or laid
  // from --with replaces or removes a file the tree holds under code.
  // A file under code the tree lacks may be added, and is reported.
  const protect = { isCode, added: [] };

  // Today's specs, guard, binding and probes, then what was asked for.
  // The kept faults and a check record that is a link are not read.
  const recordPath = `${guardFolder}/checked.json`;
  const todayRecordLinked = lstatSync(here(recordPath), { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
  const notRead = [here(`${guardFolder}/faults`), here(recordPath)];
  const working = sourceFolder(root, "the working folder", (at) => notRead.includes(at) && (at !== here(recordPath) || todayRecordLinked));
  for (const path of carried) write.lay(working, here(path), path);
  for (const path of opts.carry) write.lay(working, here(path), path, protect);
  // A check record --with gives as a link takes the place of the one
  // laid, and is not read either.
  const withRecord = withFolder && join(withFolder, ...recordPath.split("/"));
  const withRecordLinked = withRecord !== null && (lstatSync(withRecord, { throwIfNoEntry: false })?.isSymbolicLink() ?? false);
  let over = null;
  if (withFolder) {
    over = sourceFolder(withFolder, "--with", (at) => withRecordLinked && at === withRecord);
    write.layOver(over, withFolder, "", protect);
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
  // that is a link or no file is not carried.
  const recordStat = lstatSync(write.full(recordPath), { throwIfNoEntry: false });
  let checkRecord = todayRecordLinked ? "linked, not carried" : "none";
  if (withRecordLinked || recordStat?.isSymbolicLink()) checkRecord = "linked, not carried";
  else if (recordStat?.isFile()) checkRecord = "carried";
  else if (recordStat) checkRecord = "not a file, not carried";
  if (recordStat && (withRecordLinked || !recordStat.isFile())) write.remove(recordPath);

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

  // How what was read from the working folder stands against HEAD.
  const standing = provenance(root, working.files);

  const args = ["verify", ...(opts.full ? ["--full"] : []), "--keep", kept, opts.guard];
  const started = Date.now();
  const run = spawn(args);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (run.error) throw new Refusal(`${opts.spex}: ${run.error.message}`);
  const report = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const reportFile = join(keep, "report.txt");
  writeFileSync(reportFile, report);

  const told = summarize(report, opts.guard);
  // The kept fault by the name it was given, with the name it was kept under.
  const laidName = faultFile && basename(faultFile, ".patch");
  const fault = faultPatch ? basename(faultPatch, ".patch") : null;
  for (const one of told.faults) if (one.name === laidName) Object.assign(one, { name: fault, keptAs: laidName });

  const summary = {
    guard: opts.guard,
    commit,
    subject,
    verifier,
    checkRecord,
    redeclared,
    ...told,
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
      full: opts.full,
      spex: opts.spex,
    },
    modules: linkedModules,
    spexHome: home,
    tools,
    temp,
    submodules,
    placeholders,
    addedUnderCode: protect.added,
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
