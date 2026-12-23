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
 * folder the replay owns. With --read, a finished replay's folder is
 * read again and nothing is run or written. Needs Node 22 or newer, and
 * for a replay Git and what `spex verify` needs.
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
import { basename, delimiter, dirname, extname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

const USAGE = `Usage: node replay.mjs --guard <guard> --at <commit> [options]
       node replay.mjs --read <folder> [--sequence <sequence>]... [--json]

Check a guard as it stands today against the code of a past commit, or
read a finished replay again.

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
  --modules <folder>     The folder the tree's node_modules is made from
                         (default: the project's node_modules, where the tree has none)
  --keep <folder>        A new or empty folder outside the project where to leave the tree,
                         the report, replay.json and what spex verify keeps
                         (default: a fresh folder under the system's temp folder)
  --spex <command>       The spex command (default: spex; e.g. "npx @sublang/spex@<version>";
                         an installed command is faster, since npx installs into the
                         kept folder's own npm cache)
  --sequence <sequence>  Print this sequence of the kept records, by its number in
                         sequences.txt or its name, or the label of a case: the
                         sequence the report names for it, then any named after it,
                         each record with its params, the code's effect and how it
                         was judged (repeatable)
  --full                 Give spex verify --full
  --json                 Print the summary as JSON
  --read <folder>        Print again what a finished replay found, from the folder it kept,
                         running and writing nothing; only --sequence, in place of those
                         the replay was given, and --json go with it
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
placeholders and the node_modules. A link among what is laid, from
the working folder or from --with, is laid as the file or folder it
leads to, and reported, where it leads to one inside the folder it is
taken from; one that leads outside it or nowhere is refused. A path
whose folder leads out of the tree through a link is refused, and a link
at a path laid over is replaced, never followed.

The code is every file under the binding's code, or under its files
where code names none, except its probes, by its path or by where it
leads in the tree; with --redeclare, the code of today's declaration and
of the replacing one alike. For each path of the code, the chain it
resolves through in the tree after the --map entries is protected: each
link on it, a folder's or the file's, the file it reaches, and what the
tree lacks of it, each by the file system's identity of its place. No
overlay, whatever lays it, writes, replaces or removes a place of a
chain, nor replaces or removes a folder that holds one, though it may
lay files inside that folder; as src/policy may lead through the link
config/shared to defaults/policy, a link itself, and on to
data/policy. A --carry, a file of --with, the --fault patch or an
--absent placeholder that would is refused before anything is laid: the
past code is what is checked. The one exception is --absent at a path
the declaration names as code and the tree lacks. The specs, the guard's and the binding's
folders, the probes, the removal of the kept faults and of a check
record not carried and the placeholders of apart leave such a place as
the commit had it, and it is reported.
A folder of the code is the code's, with everything under it, by the
file system's identity of its place: each entry of the declaration's
code (or files), and each folder a path of the code passes through
under it, wherever it leads, as src/schemas may lead to specs/schemas.
The specs, the guard's and the binding's folders and the probes add
nothing there, and the folder is reported as kept as the commit had
it; a --carry or a file of --with may add a file there, and an apart
placeholder is written there, but never on a chain.
A file added under code is reported. A path of the binding's apart the
tree lacks gets a placeholder as --absent writes. A binding.yaml whose
files, code, probes or apart this script cannot read for certain is
refused: it reads a mapping of plain keys at the line's start, with each
of the four a block list or a one-line [a, b] list of plain or quoted
paths.

The check record goes with the guard as the file it is. One that would
be laid from a link, or through a folder that is one, whichever option
names it and however its path is spelled, judged by the identity of its
place in the tree, is not laid, and what the tree holds there is removed; one
the tree holds at the end that is a link or no file is removed too;
either is reported. With --fault the patch is kept under a name no check
record was taken of, so the record's outcome of the kept faults cannot
stand for it and it is tried afresh; the record itself is not changed.
Everything read from the working folder is told against HEAD, each
entry by its own mode and bytes or a link's text, with no filter of the
project's Git run: each root (the specs, the guard's folder without
faults/, the binding's folder, each probe, each --carry, and the
--fault patch and the --with folder where they lie in the project),
walked whole, and every place a link met on the way leads, hop by hop,
until it leaves the project or ends. Each entry there that is not as
HEAD holds it is reported as modified, type changed, deleted, untracked,
ignored or a submodule (a rename is a deletion and an addition), or
that this could not be told; the links met and the places they lead
outside those roots are listed apart, for a later commit that changes
one changes what the replay read.

spex verify runs in the tree with no GIT_ variable but
GIT_CEILING_DIRECTORIES, which keeps it from any repository above,
without SPEX_AGENT, so no agent is called, SPEX_RECORDS or SPEX_REPORT,
so the whole report is printed, with TMPDIR, TMP, TEMP and SPEX_HOME
naming folders under the kept folder, and with npm's cache and logs
there too, so that an npx verifier writes nothing outside it. The past code loads only from the tree: the verifier and the
rerun run without NODE_PATH, NODE_OPTIONS, NODE_COMPILE_CACHE,
NODE_REPL_EXTERNAL_MODULE, NODE_V8_COVERAGE, INIT_CWD and every npm_
variable, with npm reading an empty user config under the kept folder in
place of ~/.npmrc, with each PATH entry inside the project left out,
and without any other variable whose value is, or lists, a path inside
the project, as an inherited PWD or OLDPWD, each part read as written
and with its URL escapes decoded, and each file: URL in it read with
its host as a place and as the path's first name; PWD names each child's own
working folder; the summary names what was left out. PATH's other entries, HOME and the
tools' variables, as JAVA_HOME, SPEX_TLAPM and SPEX_TLC_JAR, are kept:
they name today's tools, not the project's code. The pinned TLC the
user's Spex home (SPEX_HOME, default ~/.spex) holds in tools/ is copied
into that Spex home where it is there and outside the project, and
reported; one that is missing or not the pinned bytes is downloaded by
spex verify into the kept folder. A node_modules holding, at any depth,
a link into the project outside every node_modules folder is refused;
the walk reads folders only, following no link. The tree gets a
node_modules of its own, cloned from it where the file system clones
cheaply (cp -c on macOS, cp --reflink=always on Linux), so that a build
writing into it, as into node_modules/.cache, in the verifier's copies
or the rerun's, changes only the clone; a link of the clone into the
folder it was cloned from is pointed at its counterpart in the clone.
Where it cannot clone, the folder is linked, and the summary says that
such a build changes it. Once the tree is complete, it is walked without
following any link: a link that leads out of it, or to nothing outside
it, is refused with exit 2, naming it, since a build could write
through it, whether the commit holds it, as a tracked src/node_modules
leading elsewhere, or the clone does; the node_modules link of that
fallback is the one let stand.

The summary gives the verifier's version as --version says it and as the
run reports it, and flags a difference; each forbidden case of the
guard, as the report tells it and as the kept records judge the
sequences that cause it: the one the report names for the case, a
probe's being named after its test, then a module's named after the
case; where the records of a case not carried out are judged forbidden,
the record at which another effect the rule forbids came, with that
effect; the cases not carried out of which nothing else is to be said in
one list; after them each other kept sequence of the code judged
forbidden, unless its events, params and effects up to that record are
those of a case's sequence, with its number, its name and that record,
the first ten as text and all with --json; each sequence with its
records recorded and handed to TLC, those not handed told as not judged,
and a verdict only from a run of TLC that Spex itself took. Spex judges
in the runs sequences.txt lists, one after another, makes none after a
run stopped at the time limit or out of memory, which it discards whole,
whatever it printed, and takes no run where it meets what it cannot
judge. So, by what the report says of the copy: none where it cannot be
checked or the kept fault was not tried; where it says TLC was stopped
or ran out of memory while it judged the records, none from the last run
made, the last listed whose folder is kept, or after it; where it says
neither, yet a listed run is missing, none; else each run made where TLC
said it completed and printed a line for each of its sequences, till the
first where it did not.
Where a command of the binding or the tests failed, their output, from
a rerun of only the failing stage, the commands up to the failing one
or the commands and the tests, in a copy of the tree's declared files,
kept under rerun/ (spex verify keeps only their status), which takes no
part in any result: the commands run without SPEX_RECORDS, as Spex runs
them, the tests with a records folder under rerun/, and the summary says
where the rerun does not fail as the run did. A command that could not
start, a command or the tests ended early by a signal and a timeout
are not rerun, and the summary says so.

A kept fault not caught, of whose steps or records the report says that
some did not give the model's effect, is printed with the first such
sequence of its copy: each record with its params, the model's and the
code's effect at the record that differs and that the rule does not
forbid it. The kept files cannot tell whether Spex stopped the last run
it made of a kept fault's copy at the time limit: that is noted beside a
verdict from it where the report gives no verdict on the fault.

--read takes the folder of a replay that ended, with its replay.json,
report.txt and verify/, from any working folder. It exports, builds and
verifies nothing, and prints the summary and exits as that replay did,
with the sequences asked for. A folder that is no finished replay is
refused, naming what it lacks.

Exit status: 0 where spex verify gave the guard a result or a kept fault
an outcome, 1 where the guard could not be checked, 2 for a usage error,
a verifier whose version cannot be read or a tree that could not be
prepared.`;

/** A usage or preparation error: printed, exit 2. */
class Refusal extends Error {}

const VALUED = ["guard", "at", "with", "fault", "keep", "spex", "modules", "map", "carry", "absent", "sequence", "read"];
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
  const given = new Set();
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
      given.add(name);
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
    given.add(name);
    if (MANY.has(name)) opts[name].push(value);
    else if (opts[name] !== undefined && name !== "spex") throw new Refusal(`--${name} is given twice`);
    else opts[name] = value;
  }
  if (opts.read !== undefined) {
    const others = [...given].filter((name) => !["read", "sequence", "json"].includes(name));
    if (others.length > 0) throw new Refusal(`--read reads a finished replay, with --sequence and --json alone: not ${others.map((name) => `--${name}`).join(", ")}`);
    return opts;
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

/** A link's text as the file system reads it: its names in turn, an
 * empty name or `.` read as nothing, and whether it ends in a separator
 * (or `.`), so that what it reaches must be a folder. */
function linkParts(target) {
  const names = target.split(/[\\/]/);
  const dirOnly = names.length > 1 && (names.at(-1) === "" || names.at(-1) === ".");
  return { parts: names.filter((name) => name !== "" && name !== "."), dirOnly };
}

/**
 * Where an absolute link target leads, read as the file system reads it,
 * hop by hop: from the root of the file system each name in turn, each
 * link met outside `base` followed by its own text, `..` taken from the
 * folder reached, until the walk enters `base` (a real path). Then the
 * names left, relative to `base`, for the caller to walk on, so that a
 * link inside `base` that the target passes through is met as an entry
 * of its own. Null where the walk never enters `base`.
 */
function enterFrom(base, target) {
  let { root } = parse(target);
  let at = root;
  let parts = linkParts(target.slice(root.length)).parts;
  let hops = 0;
  for (;;) {
    const inside = relative(base, at);
    if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) return [...inside.split(sep).filter(Boolean), ...parts];
    if (parts.length === 0) return null;
    const name = parts.shift();
    if (name === "..") {
      at = dirname(at);
      continue;
    }
    const next = join(at, name);
    const stat = lstatSync(next, { throwIfNoEntry: false });
    if (stat === undefined) return null;
    if (stat.isSymbolicLink()) {
      hops += 1;
      if (hops > 40) return null;
      const text = readlinkSync(next);
      if (isAbsolute(text)) {
        ({ root } = parse(text));
        at = root;
        parts = [...linkParts(text.slice(root.length)).parts, ...parts];
      } else parts = [...linkParts(text).parts, ...parts];
      continue;
    }
    if (!stat.isDirectory()) return null;
    // A real folder: its name in the case the file system keeps.
    at = realpathSync.native(next);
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

/** The settings by which Git may fetch an object the repository lacks
 * (a partial clone), as Git reads them from every configuration file it
 * reads: whichever is set, whatever its value, is taken for one. */
const PARTIAL_CLONE = "^(extensions\\.partialclone|remote\\.(.*\\.)?(promisor|partialclonefilter))$";

/** Whether this Git knows `--no-lazy-fetch`, as Git 2.45 and later do;
 * asked of it once, by a command that reads no repository. */
let knowsNoLazyFetch;

/** Git, reading only what the repository holds: no prompt, no lazy
 * fetch of a partial clone's missing objects (`refuseLazyFetch` refuses
 * one where this Git cannot be told so), no optional lock, no file
 * system monitor, no hooks, no Git LFS download. `GIT_CONFIG` names a
 * file `git config` alone would read in place of Git's own. */
function git(root, args, { input, buffer = false } = {}) {
  knowsNoLazyFetch ??= spawnSync("git", ["--no-lazy-fetch", "--version"], { windowsHide: true }).status === 0;
  const settings = ["-c", "core.fsmonitor=false", "-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`];
  return spawnSync("git", [...(knowsNoLazyFetch ? ["--no-lazy-fetch"] : []), "--no-optional-locks", ...settings, ...args], {
    cwd: root,
    input: input === undefined ? undefined : Buffer.from(input),
    encoding: buffer ? "buffer" : "utf8",
    maxBuffer: Infinity,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_CONFIG: undefined,
      GIT_TERMINAL_PROMPT: "0",
      GIT_NO_LAZY_FETCH: "1",
      GIT_OPTIONAL_LOCKS: "0",
      GIT_LFS_SKIP_SMUDGE: "1",
    },
  });
}

/** What Git said where it failed, on one line. */
const gitSaid = (ran) => (ran.error?.message ?? ran.stderr?.toString() ?? "").trim().split(/\r?\n/).pop() || `exit ${ran.status}`;

/** Refuse a partial clone where this Git could fetch the objects it
 * lacks. `git config` reads no object, so asking fetches nothing. */
function refuseLazyFetch(root) {
  if (knowsNoLazyFetch) return;
  const partial = git(root, ["config", "--get-regexp", PARTIAL_CLONE]);
  if (partial.status === 0) {
    throw new Refusal("this Git is too old for a partial clone, as it could fetch objects the repository lacks: use Git 2.45 or later");
  }
  // It exits 1 where no setting matches.
  if (partial.status !== 1) throw new Refusal(`git config failed: ${gitSaid(partial)}`);
}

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
 * Where `protect` is given, the code is kept by identity: no write or
 * removal touches a place of the chain a path of the code resolves
 * through (`protect.chains`, from `protection`), nor replaces a folder
 * that holds one. Under `refuse` such a write refuses the replay;
 * otherwise what stands there is left as the commit had it and noted
 * in `kept`. Each file added as
 * code is noted in `added`. The check record is laid only from a file
 * reached without a link (`record`).
 */
function treeWriter(tree, record, insensitive) {
  const top = real(tree);
  const full = (path) => join(tree, ...path.split("/"));
  const fold = (text) => (insensitive ? text.normalize("NFC").toLowerCase() : text);
  /** The identity of the place `path` names in the tree: the links of
   * its folders followed, the entry itself not, letter case as the file
   * system keeps it. Two paths that name one place have one identity. */
  const place = (path) => fold(join(real(dirname(full(path))), basename(full(path))));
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

  /**
   * The chain a path resolves through in the tree, as the file system
   * walks it: each name in turn, a link's target spliced in where the
   * link stands, `..` taken from the folder reached. Each entry met that
   * is a link, the final entry, and each entry the tree lacks from the
   * first one missing on, with whether it is the last. The real folders
   * passed through are not entries: they hold the chain. A chain that
   * leaves the tree stops there; such a link is refused once the tree is
   * complete.
   */
  const chainOf = (path) => {
    const found = [];
    let done = []; // the real folders reached, from the tree's root
    let parts = linkParts(path).parts;
    let hops = 0;
    while (parts.length > 0) {
      const name = parts.shift();
      if (name === "" || name === ".") continue;
      if (name === "..") {
        if (done.length === 0) return found;
        done.pop();
        continue;
      }
      const at = [...done, name].join("/");
      const stat = lstatSync(full(at), { throwIfNoEntry: false });
      const last = parts.length === 0;
      if (stat === undefined) {
        found.push({ path: at, last });
        done = [...done, name];
        continue;
      }
      if (stat.isSymbolicLink()) {
        found.push({ path: at, last: false });
        hops += 1;
        if (hops > 40) return found;
        const target = readlinkSync(full(at));
        if (isAbsolute(target)) {
          // Read from the file system's root, hop by hop, into the tree,
          // whose own links are still to walk.
          const inside = enterFrom(top, target);
          if (inside === null) return found;
          done = [];
          parts = [...inside, ...parts];
        } else parts = [...linkParts(target).parts, ...parts];
        continue;
      }
      if (last || !stat.isDirectory()) {
        found.push({ path: at, last: true });
        return found;
      }
      done = [...done, name];
    }
    if (found.length > 0) found[found.length - 1].last = true;
    return found;
  };

  /** The first place of the protection that `path` names, holds or lies
   * under where that place is one the tree lacked, in words: each judged
   * by the file system's identity of its place. A place the tree lacked
   * is neither made nor filled, so a chain broken there stays broken. */
  const guarded = (path, protect, asFolder = false) => {
    if (!protect) return null;
    const at = place(path);
    // An --absent placeholder stands where a declared entry of the code
    // would resolve and the tree lacks it: inert, empty and told.
    if (protect.placeholder && protect.chains.placeholders?.has(at)) return null;
    // The places only a declared entry the tree lacks puts on the chains
    // (`named`). No automatic overlay writes at or under one, but a
    // probe, which may be laid wherever it stands. An option is refused
    // a file at one, or the replacement of a folder holding one; a
    // folder it makes there is taken as the code's folder, and what it
    // adds under it is added under code and reported, as under a folder
    // of the code the tree holds.
    const named = protect.chains.named;
    const probe = protect.isProbe?.(path);
    const counts = (one, how) => !named?.has(one) || (!probe && (!protect.refuse || how === "replaced" || (how === "exact" && !asFolder)));
    const exact = protect.chains.get(at);
    if (exact !== undefined && counts(at, "exact")) return exact;
    const holder = at.endsWith(sep) ? at : at + sep;
    for (const [one, said] of protect.chains) if (one.startsWith(holder) && counts(one, "replaced")) return said;
    for (let up = dirname(at); up !== dirname(up); up = dirname(up)) {
      if (protect.chains.lacking?.has(up) && counts(up, "under")) return protect.chains.get(up);
    }
    // Today's files add nothing to the code: under a keeping protection,
    // nothing is laid at a path of the code, whatever folder it reaches
    // the code through; an inert placeholder the declaration names is
    // the one thing let in.
    if (!protect.refuse && !protect.inert && protect.isCode(path)) {
      const folder = territoryOf(path, protect.chains);
      return folder === null ? `${path}: is code the rule depends on` : protect.chains.get(folder);
    }
    return null;
  };
  /** The folder of the code that holds `path`'s place, or is it, by
   * its identity in the tree; null where none does. */
  const territoryOf = (path, chains) => {
    if (!chains?.territory) return null;
    for (let at = place(path); ; at = dirname(at)) {
      if (chains.territory.has(at)) return at;
      if (dirname(at) === at || !within(fold(top), at)) return null;
    }
  };
  const refusal = (said) => new Refusal(`${said}; a replay checks the past code as it was`);

  const write = {
    full,
    holds: (path) => stands(full(path)),
    /**
     * The places no overlay may write, replace or remove, each with the
     * words that name it: for each path of the code, every entry of
     * the chain it resolves through, each link, the file it reaches, and
     * what the tree lacks of it. A folder that holds one may be
     * descended into, never replaced; nothing is made at or under a
     * place the tree lacks (`lacking`), a folder no more than a file.
     */
    protection(codePaths, folders = [], declared = []) {
      const chains = new Map();
      chains.lacking = new Set();
      chains.territory = new Set();
      // The place each declared entry the tree lacks would resolve to,
      // where an --absent placeholder may stand.
      chains.placeholders = new Set();
      // The places only a declared entry the tree lacks puts here: a
      // probe, which an adapter may lay wherever it stands, is let in.
      chains.named = new Set();
      const named = new Set(declared);
      for (const code of [...[...codePaths].sort(), ...[...named].sort()]) {
        const chain = chainOf(code);
        const end = chain.at(-1)?.path ?? code;
        for (const { path, last } of chain) {
          const at = place(path);
          const there = stands(full(path));
          if (!there && last && named.has(code)) chains.placeholders.add(at);
          if (chains.has(at)) continue;
          if (named.has(code)) chains.named.add(at);
          if (!there) chains.lacking.add(at);
          let said;
          if (path === code) said = `${path}: is code the rule depends on`;
          else if (last) said = `${path}: is code the rule depends on, the file ${code} leads to`;
          else if (there) said = `${path}: is a link on the way from ${code} to the code it leads to, ${end}`;
          else said = `${path}: is on the way from ${code} to the code it leads to, ${end}, which the tree lacks`;
          chains.set(at, said);
        }
      }
      // Each folder of the code, by where it leads: everything under it
      // is the code's, however it is reached, so a folder a link of the
      // code leads to (src/schemas to specs/schemas) is the code's too.
      for (const folder of [...new Set(folders)].sort()) {
        let reached;
        try {
          reached = realpathSync.native(full(folder));
        } catch {
          continue;
        }
        if (!within(top, reached) || !statSync(reached).isDirectory()) continue;
        const at = fold(reached);
        chains.territory.add(at);
        if (chains.has(at)) continue;
        const name = relative(top, reached).split(sep).join("/");
        chains.set(at, name === folder ? `${folder}: is a folder of the code` : `${name}: is a folder of the code, which ${folder} leads to`);
      }
      return chains;
    },
    territoryOf,
    remove: (path) => rmSync(contain(path), { recursive: true, force: true }),
    /** Remove what stands at `path`: under a refusing protection,
     * refused where code would go; under a keeping one, the code stays
     * and is noted. */
    drop(path, protect) {
      if (!protect || protect.refuse) {
        write.keepCode(path, protect);
        write.remove(path);
      } else write.prune(path, protect);
    },
    /** Nothing at `path` that the tree holds as code may go; `asFolder`
     * where what is made there is a folder. */
    keepCode(path, protect, asFolder = false) {
      const hit = guarded(path, protect, asFolder);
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
      const existed = stands(target);
      if (existed) rmSync(target, { recursive: true, force: true });
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { mode });
      chmodSync(target, mode);
      // Whether a new file is code is decided once it is laid, by the
      // identity of where it landed: a folder made on the way may be one
      // a declared entry of the code, lacking until now, resolves to.
      if (!existed && protect?.isCode(path) && !protect.added.includes(path)) protect.added.push(path);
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
      write.drop(path, protect);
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
          write.drop(path, protect);
          continue;
        }
        const stat = source.read(at, path);
        if (stat.isDirectory()) {
          const target = contain(path);
          const there = lstatSync(target, { throwIfNoEntry: false });
          if (there && (there.isSymbolicLink() || !there.isDirectory())) write.drop(path, protect);
          else if (!there) write.keepCode(path, protect, true);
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
        write.drop(path, protect);
        return;
      }
      const stat = source.read(from, path);
      if (stat.isDirectory()) {
        const reached = realpathSync.native(from);
        if (held.includes(reached)) throw new Refusal(`${source.what}: ${path} leads back to a folder that holds it`);
        const target = contain(path);
        // What stands there is read, never followed: a link is replaced,
        // or kept with all it leads to where it is on the code's way.
        const there = lstatSync(target, { throwIfNoEntry: false });
        if (there === undefined) {
          // A folder made where the tree lacks one on the code's way would
          // mend the chain there: it is not made, nor anything under it.
          const hit = guarded(path, protect, true);
          if (hit !== null) {
            if (protect.refuse) throw refusal(hit);
            protect.kept.add(hit.slice(0, hit.indexOf(": ")));
            return;
          }
        } else if (!there.isDirectory()) {
          // A file or link of the code where the source has a folder stays.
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
    /** Whether the files `from` holds, laid over the tree at the same
     * paths, would write, replace or remove a place of the protection;
     * refused where one would, before anything is laid. */
    checkOver(source, from, prefix, protect) {
      for (const name of readdirSync(from).sort()) {
        if (LEFT_OUT.includes(name)) continue;
        const path = prefix ? `${prefix}/${name}` : name;
        const at = join(from, name);
        if (record.leavesOut(source, at, path)) {
          write.keepCode(path, protect);
          continue;
        }
        const stat = source.read(at, path);
        if (stat.isDirectory()) {
          const there = lstatSync(full(path), { throwIfNoEntry: false });
          // A link or file there is replaced by a new folder, all the
          // files of which lie under its place; a folder made where the
          // tree has none may not be one the code's chain lacks.
          if (there && (there.isSymbolicLink() || !there.isDirectory())) write.keepCode(path, protect);
          else {
            if (!there) write.keepCode(path, protect, true);
            write.checkOver(source, at, path, protect);
          }
        } else if (stat.isFile()) write.keepCode(path, protect);
      }
    },
    /** Write a new file at `path`; under a refusing protection, refused
     * where it is a place of the code's chains, under a keeping one not
     * written and noted. Whether it was written. */
    place(path, text, protect = null) {
      const hit = guarded(path, protect);
      if (hit !== null) {
        if (protect.refuse) throw refusal(hit);
        protect.kept.add(hit.slice(0, hit.indexOf(": ")));
        return false;
      }
      const target = contain(path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text, { flag: "wx" });
      return true;
    },
    link(target, path, kind) {
      const at = contain(path);
      mkdirSync(dirname(at), { recursive: true });
      symlinkSync(target, at, kind);
    },
  };
  return write;
}

/** Whether the file system that holds `folder` ignores letter case: a
 * name made there is found under another case. Nothing is left. */
function ignoresCase(folder) {
  const name = `case-probe-${randomBytes(4).toString("hex")}`;
  writeFileSync(join(folder, name), "");
  try {
    return stands(join(folder, name.toUpperCase()));
  } finally {
    rmSync(join(folder, name), { force: true });
  }
}

/**
 * The check record's path and how it was laid: a record that would be
 * laid from a link, or through a folder that is one, in whichever
 * folder it is taken from, is left out, and the writer removes what
 * the tree holds there, so no record laid before stands for it. Where a
 * path laid is the record's is judged by the identity of the place in
 * the tree, its folders' links followed and letter case as the file
 * system keeps it, never by how the path is spelled.
 */
function recordKeeper(path, tree, insensitive) {
  const full = (one) => join(tree, ...one.split("/"));
  const fold = (text) => (insensitive ? text.normalize("NFC").toLowerCase() : text);
  const place = (one) => fold(join(real(dirname(full(one))), basename(full(one))));
  const keeper = {
    path,
    linked: false,
    /** Whether `laidAt` is the record's place in the tree. */
    isRecord: (laidAt) => place(laidAt) === place(path),
    /** Whether the entry `at` of `source`, laid at `laidAt`, is the
     * record reached through a link: then it is left out. */
    leavesOut(source, at, laidAt) {
      if (!keeper.isRecord(laidAt)) return false;
      // Each part of its path in the source, from the source's folder,
      // read without following it.
      const parts = relative(source.root, at).split(sep);
      const linked = parts.some((_, k) => {
        const stat = lstatSync(join(source.root, ...parts.slice(0, k + 1)), { throwIfNoEntry: false });
        return stat === undefined || stat.isSymbolicLink();
      });
      if (!linked && !parts.includes("..")) return false;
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
 * followed is noted.
 */
function sourceFolder(folder, what, skip = () => false) {
  const base = real(folder);
  const source = {
    root: resolve(folder),
    base,
    what,
    skip,
    links: [],
    /** Each file read, by its resolved path. */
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
      if (stat.isFile()) source.files.push(reached);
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

/** The first sequence of a kept fault's copy without the model's effect,
 * in the form of a finding, up to the record that differs. */
function differingLines(sequence) {
  const by = sequence.translation ? `, judged by translation ${sequence.translation}` : "";
  const out = [`the first, kept sequence ${sequence.number} of ${sequence.copy}${by}, ${sequence.name}:`];
  const last = sequence.records.findIndex((step) => step.judged !== "matched");
  sequence.records.slice(0, last + 1).forEach((step, at) => {
    out.push(`${at + 1}. ${step.call}${at === last || step.effect === null ? "" : ` -> ${step.effect}`}`);
  });
  const { effect, judged, model } = sequence.records[last];
  if (judged === "not legal") out.push("   the model does not find the event legal here", `   the code gave   ${effect ?? "{}"}`);
  else out.push(`   the model gives ${model ?? "{}"}`, `   the code gave   ${effect ?? "{}"}`, "   not forbidden by the rule");
  return out;
}

/** What the report says of a forbidden case nothing took to its effect. */
const NO_FAULT = "reproduced by no kept fault";

/** How many of the code's other forbidden sequences the text gives. */
const MOST_OTHERS = 10;

/** Whether a forbidden case not carried out leaves nothing else to be
 * said: no kept fault reproduced it, and it has no kept sequence, or the
 * model's effect at every record of each. */
function nothingElse({ carriedOut, report, sequences }) {
  return !carriedOut && report === NO_FAULT && sequences.every((sequence) =>
    sequence.whole === "whole" && sequence.recorded === sequence.handed && sequence.records.length > 0 && sequence.records.every(({ judged }) => judged === "matched"));
}

/** A record judged forbidden, by its place, with the code's effect. */
function forbiddenLine({ record, of, call, effect }, whose = "") {
  return `forbidden at record ${record} of ${of}${whose}: ${call} -> ${effect ?? "{}"}`;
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
  if (summary.options.carry.length > 0) out.push(`Carried from the working folder: ${summary.options.carry.join(", ")}`);
  const how = summary.modulesHow;
  if (summary.modules === null) out.push("Modules: none");
  else if (how.how === "cloned") {
    const pointed = how.repointed > 0 ? `; ${how.repointed === 1 ? "1 link" : `${how.repointed} links`} into it pointed at the clone` : "";
    out.push(`Modules: ${summary.modules}, cloned into the tree in ${how.seconds} s${pointed}; a build writing into node_modules changes only the clone`);
  }
  else {
    out.push(`Modules: ${summary.modules}, linked, not copied`);
    out.push("  A build that writes into node_modules, such as node_modules/.cache, writes into that folder and changes it");
  }
  out.push(`Spex home: ${summary.spexHome}`);
  const jar = summary.tlcJar;
  if (jar === null) out.push("TLC: none in the user's Spex home to copy; spex verify downloads it into the replay's home unless SPEX_TLC_JAR names one");
  else out.push(`TLC: copied from ${jar.from}, ${jar.pinned ? "the pinned bytes" : "not the pinned bytes, so spex verify downloads TLC into the replay's home"}`);
  out.push(`npm cache: ${summary.npmCache}`);
  if (summary.environmentLeftOut.length > 0) out.push(`Left out of the environment: ${summary.environmentLeftOut.join(", ")}`);
  list("Left out of PATH, inside the project", summary.pathLeftOut);
  list("Submodules left out", summary.submodules);
  list("Placeholders written", summary.placeholders);
  list("Added under code", summary.addedUnderCode);
  list("Kept as the commit had it, the code the specs, guard, binding or probes laid over", summary.keptAsTheCommitHadIt);
  list("Links laid as what they lead to", summary.linksFollowed);
  if (summary.uncommitted === "unknown") out.push(`Uncommitted in the working folder: unknown — ${summary.uncommittedCause}`);
  else list("Uncommitted in the working folder", summary.uncommitted.map(({ path, state }) => `${path} (${state})`));
  if (summary.alsoReadThroughLinks !== "unknown") list("Also read through links, outside the specs, the guard's and the binding's folders, the probes and what was carried", summary.alsoReadThroughLinks);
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
    if (fault.differing === null) out.push("  the kept records hold no such sequence");
    else if (fault.differing) out.push(...differingLines(fault.differing).map((line) => `  ${line}`));
  }
  if (summary.forbiddenCases.length > 0) {
    out.push("Each forbidden case on this code:");
    const quiet = summary.forbiddenCases.filter(nothingElse);
    for (const one of summary.forbiddenCases) {
      if (quiet.includes(one)) continue;
      out.push(`  "${one.label}": ${one.carriedOut ? "carried out" : "not carried out"}, the report says: ${one.report}`);
      if (one.sequences.length === 0) out.push("    the report names no kept sequence for it, and no sequence of a module is named after it");
      for (const sequence of one.sequences) {
        const of = sequence.copy === "the code" ? "" : ` of ${sequence.copy}`;
        const other = sequence.anotherEffect;
        const verdict = other ? forbiddenLine(other, " for another effect, not this case's") : sequence.verdict;
        out.push(`    kept sequence ${sequence.number}${of}, ${sequence.name}: ${verdict}`);
      }
    }
    // Those of which nothing else is to be said, one line each.
    const seen = quiet.filter(({ sequences }) => sequences.length > 0);
    if (seen.length > 0) out.push(`  Not carried out, the report says: ${NO_FAULT}; the model's effect at every record:`);
    for (const { label, sequences } of seen) out.push(`    "${label}": kept sequence ${sequences.map(({ number }) => number).join(", ")}`);
    const unseen = quiet.filter(({ sequences }) => sequences.length === 0);
    if (unseen.length > 0) out.push(`  Not carried out, the report says: ${NO_FAULT}; the report names no kept sequence for it, and no sequence of a module is named after it:`);
    for (const { label } of unseen) out.push(`    "${label}"`);
  }
  if (summary.otherForbidden.length > 0) {
    out.push(`Other forbidden sequences of this code, none repeating a forbidden case's (judged by translation ${summary.otherForbidden[0].translation}):`);
    for (const one of summary.otherForbidden.slice(0, MOST_OTHERS)) out.push(`  kept sequence ${one.number}, ${one.name}: ${forbiddenLine(one)}`);
    const rest = summary.otherForbidden.length - MOST_OTHERS;
    if (rest > 0) out.push(`  and ${rest} more, which --json gives`);
  }
  for (const { wanted, found, cause } of summary.sequences) {
    if (cause !== null) out.push(`Sequence ${JSON.stringify(wanted)}: ${cause}`);
    for (const sequence of found) {
      const by = sequence.translation ? `, judged by translation ${sequence.translation}` : "";
      const counts = `${sequence.recorded} recorded, ${sequence.handed} handed to TLC`;
      out.push(`Sequence ${sequence.number} of ${sequence.copy}: ${sequence.name} (${sequence.whole}; ${counts}; ${sequence.folder ?? "no run"} ${sequence.place ?? ""}${by})`.replace(" )", ")"));
      sequence.records.forEach((step, at) => {
        out.push(`  ${at + 1}. ${step.call}${step.effect === null ? "" : ` -> ${step.effect}`}`);
        out.push(`     ${step.judged}${step.model === null ? "" : `; the model gives ${step.model}`}`);
      });
      const rest = sequence.recorded - sequence.handed;
      if (rest > 0) out.push(`  ${rest === 1 ? "1 more record" : `${rest} more records`}, not handed to TLC: not judged`);
      out.push(`  ${sequence.verdict}`);
    }
  }
  if (summary.rerun !== null) {
    const { because, cause, folder, steps, note } = summary.rerun;
    out.push(`Failed: ${because}`);
    if (cause) out.push(`  ${cause}`);
    else {
      out.push(`  Rerun of the failing stage for its output, no part of the result, in ${folder}:`);
      for (const step of steps) {
        out.push(`  ${step.what} (${step.words.join(" ")}): ${step.ended}; output in ${step.output}`);
        for (const line of step.excerpt ?? []) out.push(`    ${line}`);
      }
      if (note) out.push(`  ${note}`);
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
 * How everything a replay reads from the working folder stands against
 * HEAD, by each entry's own content (its mode, and its bytes or a
 * link's text), reading the files and HEAD's tree directly, so that no
 * filter of the project's Git runs. What is read is each root (a path
 * as the replay names it), walked whole where it is a folder, and every
 * place a link met on the way leads, hop by hop: each link passed is an
 * entry of its own, and where it leads is walked in turn, until a path
 * leaves the project or ends. Every entry there that differs from HEAD
 * is told: `modified` where HEAD holds it with other content, `type
 * changed` where HEAD holds a file where a link stands or the reverse,
 * or an entry where a folder stands, `deleted` where HEAD holds an
 * entry that is not there, `ignored` or `untracked` where HEAD lacks it,
 * by Git's ignore rules, and `submodule` where HEAD holds a submodule
 * whose files were read. A rename is a deletion and an addition. The
 * entries met through links outside every root are returned apart
 * (`through`): a later commit that changes one changes what the replay
 * read. `skip` is the one path, as the replay names it, that is not
 * read. Apart from the walk, and whatever it reached, each file the
 * copy read (`readFiles`, by its resolved path) is compared too, where
 * it lies in the project, and told among the entries met through links
 * where it lies outside every root. A cause where Git could not say.
 */
function readThrough(root, rootReal, roots, skip, readFiles = []) {
  const head = git(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
  const entries = head.status === 0 ? treeEntries(root, head.stdout.trim()) : [];
  if (entries === null) return { cause: "git ls-tree HEAD failed" };
  const held = new Map(entries.map((entry) => [entry.path, entry]));
  // The names HEAD holds in each of its folders.
  const names = new Map();
  for (const { path } of entries) {
    const parts = path.split("/");
    for (let k = 0; k < parts.length; k += 1) {
      const folder = parts.slice(0, k).join("/");
      if (!names.has(folder)) names.set(folder, new Set());
      names.get(folder).add(parts[k]);
    }
  }
  const format = git(root, ["rev-parse", "--show-object-format"]).stdout?.trim() || "sha1";
  const at = (path) => join(rootReal, ...path.split("/").filter(Boolean));
  const underRoot = (path) => roots.some((one) => path === one || path.startsWith(`${one}/`));

  const states = new Map();
  const fresh = new Set();
  const through = new Set();
  const told = new Set();
  /** A link met, or a place one leads, outside every root. */
  const note = (path) => {
    if (!underRoot(path)) through.add(path);
  };
  /** Every entry HEAD holds at `path` or under it is deleted. */
  const gone = (path) => {
    if (held.has(path)) states.set(path, "deleted");
    const prefix = `${path}/`;
    for (const one of held.keys()) if (one.startsWith(prefix)) states.set(one, "deleted");
  };
  /** One entry that stands, a file or a link, against HEAD. */
  const compare = (path, stat) => {
    if (told.has(path)) return;
    told.add(path);
    const link = stat.isSymbolicLink();
    const entry = held.get(path);
    // HEAD's entries under a path that is no folder now are gone.
    const prefix = `${path}/`;
    for (const one of held.keys()) if (one.startsWith(prefix)) states.set(one, "deleted");
    if (entry === undefined) {
      fresh.add(path);
      return;
    }
    if (entry.mode === "160000") {
      states.set(path, "type changed");
      return;
    }
    if ((entry.mode === "120000") !== link) {
      states.set(path, "type changed");
      return;
    }
    const bytes = link ? Buffer.from(readlinkSync(at(path))) : readFileSync(at(path));
    const mode = link ? "120000" : process.platform !== "win32" && (stat.mode & 0o100) !== 0 ? "100755" : "100644";
    if (entry.id !== blobId(bytes, format) || (process.platform !== "win32" && entry.mode !== mode)) states.set(path, "modified");
  };

  const walked = new Set();
  const queue = roots.map((path) => ({ path, spelled: path }));
  /** Walk a real folder of the project, `spelled` as the replay names it. */
  const walk = (path, spelled) => {
    const key = `${path}\0${skip.startsWith(`${spelled}/`) || skip === spelled}`;
    if (walked.has(key)) return;
    walked.add(key);
    const entry = held.get(path);
    if (entry !== undefined) states.set(path, entry.mode === "160000" ? "submodule" : "type changed");
    const here = new Set();
    for (const name of readdirSync(at(path)).sort()) {
      if (LEFT_OUT.includes(name)) continue;
      const child = path ? `${path}/${name}` : name;
      const childSpelled = spelled ? `${spelled}/${name}` : name;
      if (childSpelled === skip) {
        here.add(name);
        continue;
      }
      here.add(name);
      const stat = lstatSync(at(child));
      if (stat.isSymbolicLink()) queue.push({ path: child, spelled: childSpelled });
      else if (stat.isDirectory()) walk(child, childSpelled);
      else if (stat.isFile()) compare(child, stat);
    }
    for (const name of names.get(path) ?? []) {
      if (LEFT_OUT.includes(name) || here.has(name)) continue;
      gone(path ? `${path}/${name}` : name);
    }
  };
  /** Resolve a path as the file system walks it, from the project's
   * root: each link met is an entry of its own, its text spliced in. */
  const resolveOne = ({ path, spelled }) => {
    let done = [];
    let parts = linkParts(path).parts;
    let linked = false;
    let hops = 0;
    // Whether what the path ends at must be a folder: a link's text that
    // ends in a separator, with nothing after it.
    let dirOnly = false;
    while (parts.length > 0) {
      const name = parts.shift();
      if (name === "" || name === ".") continue;
      if (name === "..") {
        if (done.length === 0) return; // it leaves the project
        done.pop();
        continue;
      }
      const here = [...done, name].join("/");
      const stat = lstatSync(at(here), { throwIfNoEntry: false });
      if (stat === undefined) {
        const missing = [here, ...parts].join("/").split("/").reduce((kept, part) => {
          if (part === "..") kept.pop();
          else if (part !== "" && part !== ".") kept.push(part);
          return kept;
        }, []).join("/");
        gone(missing);
        if (linked) note(missing);
        return;
      }
      if (stat.isSymbolicLink()) {
        compare(here, stat);
        note(here);
        linked = true;
        hops += 1;
        if (hops > 40) return;
        const target = readlinkSync(at(here));
        const text = linkParts(target);
        if (parts.length === 0) dirOnly ||= text.dirOnly;
        if (isAbsolute(target)) {
          // Read from the file system's root, hop by hop, so that each
          // link of the project the target passes through is met too.
          const inside = enterFrom(rootReal, target);
          if (inside === null) return;
          done = [];
          parts = [...inside, ...parts];
        } else parts = [...text.parts, ...parts];
        continue;
      }
      if (parts.length > 0 && stat.isDirectory()) {
        done.push(name);
        continue;
      }
      // A file where a folder must be is not read: the path fails there.
      if (dirOnly && !stat.isDirectory()) return;
      if (linked) note(here);
      if (stat.isDirectory()) walk(here, spelled);
      else if (stat.isFile()) compare(here, stat);
      if (parts.length > 0) gone([here, ...parts].join("/"));
      return;
    }
  };
  while (queue.length > 0) resolveOne(queue.shift());
  // A second, independent account: each file the copy read, where it
  // resolved to, whether or not the walk reached it.
  for (const file of [...new Set(readFiles)].sort()) {
    if (!within(rootReal, file) || file === rootReal) continue;
    const path = relative(rootReal, file).split(sep).join("/");
    if (path.split("/").some((part) => LEFT_OUT.includes(part))) continue;
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat === undefined) {
      gone(path);
      continue;
    }
    // Listed apart unless a folder listed already holds it.
    if (![...through].some((one) => path === one || path.startsWith(`${one}/`))) note(path);
    if (stat.isFile()) compare(path, stat);
  }

  if (fresh.size > 0) {
    const listed = [...fresh].sort();
    const checked = git(root, ["check-ignore", "-z", "--stdin", "--no-index"], { input: listed.map((path) => `${path}\0`).join("") });
    if (checked.status !== 0 && checked.status !== 1) return { cause: `git check-ignore failed: ${gitSaid(checked)}` };
    const ignored = new Set(checked.stdout.split("\0").filter(Boolean));
    for (const path of listed) states.set(path, ignored.has(path) ? "ignored" : "untracked");
  }
  const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return {
    states: [...states].map(([path, state]) => ({ path, state })).sort(byPath),
    through: [...through].sort(),
  };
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

/** A reader that reads each file once: what `spex verify` kept no longer
 * changes, and a run's module holds all of the run's sequences. */
function once(read) {
  const had = new Map();
  return (file) => {
    if (!had.has(file)) had.set(file, read(file));
    return had.get(file);
  };
}
const recordsModuleOf = once(readRecordsModule);
const judgedOf = once(readJudged);

/** The lines of one `sequences*.txt`: each sequence with its run
 * folder, its number there, its name, whether it is whole, how many
 * records it has and how many of them were handed to TLC. */
function readSequenceList(file) {
  const found = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const one = /^(?:(\S+) (\d+)|no run): (.*?): (whole|not whole: .*); (\d+) records?, (\d+) handed to TLC$/.exec(line);
    if (one) {
      found.push({
        number: found.length + 1,
        folder: one[1] ?? null,
        place: one[2] ? Number(one[2]) : null,
        name: one[3],
        whole: one[4],
        recorded: Number(one[5]),
        handed: Number(one[6]),
      });
    }
  }
  return found;
}

/**
 * Whether a run of TLC that judged records completed as Spex requires
 * before it takes any of its lines: TLC said it completed (message
 * 2193), did not run out of memory (message 1001 or
 * `java.lang.OutOfMemoryError`), and printed one line for each of the
 * run's sequences, numbered from 1 in order. Spex discards a run that
 * was stopped at the time limit or ran out of memory whole, so a line it
 * printed before is no verdict. Null where it completed, else why not.
 */
function runIncomplete(folder) {
  const out = join(folder, "SpexRecords.out");
  if (!existsSync(out)) return "TLC's output, SpexRecords.out, is not kept";
  const err = join(folder, "SpexRecords.err");
  const said = readFileSync(out, "utf8") + (existsSync(err) ? readFileSync(err, "utf8") : "");
  if (/java\.lang\.OutOfMemoryError/.test(said) || /@!@!@STARTMSG 1001:/.test(said)) return "TLC ran out of memory";
  if (!/@!@!@STARTMSG 2193:/.test(said)) return "TLC did not say it completed, as where it was stopped at the time limit";
  const module = join(folder, "SpexRecords.tla");
  const count = existsSync(module) ? readRecordsModule(module).sequences.length : 0;
  const user = join(folder, "SpexRecords.user");
  const numbers = existsSync(user)
    ? readFileSync(user, "utf8").split(/\r?\n/).filter((line) => line.trim() !== "").map((line) => parseTla(line.trim())?.tuple?.[1])
    : [];
  if (numbers.length !== count || numbers.some((number, at) => number !== at + 1)) {
    return `TLC printed ${numbers.length} lines for the run's ${count} sequences, not one for each in order`;
  }
  return null;
}

/**
 * Each run folder of a copy's sequences, in order, with why no verdict
 * can be read from it, or null where Spex took its lines. Spex judges a
 * copy's records in the runs `sequences*.txt` lists, one after another,
 * and makes no run after one that was stopped at the time limit or ran
 * out of memory, which it discards whole, whatever that run printed;
 * where it meets what it cannot judge, it takes no run's lines. So, by
 * what the report says of the copy (`said`):
 *
 * - it cannot be checked, or the kept fault was not tried: no run;
 * - the first translation's judging halted: the last run made, the
 *   last listed whose folder is kept, is the one stopped, and no run
 *   after it was made;
 * - no halt, yet a listed run was not made: Spex ended its judging
 *   early, and took no run;
 * - else each run made, where TLC completed it (`runIncomplete`), till
 *   the first it did not.
 *
 * `unsure` names the last run made of a kept fault's copy where the
 * report gives no verdict on the fault, so that Spex may have stopped it.
 */
function runsTaken(kept, list, said, fault = false) {
  const planned = [...new Set(list.map((entry) => entry.folder).filter((folder) => folder !== null))];
  const unmade = planned.findIndex((folder) => !existsSync(join(kept, folder)));
  const made = unmade < 0 ? planned.length : unmade;
  const taken = new Map();
  // Where a kept fault's report line gives another reason than a verdict,
  // as a failing binding, it tells no halt behind it, and Spex keeps no
  // word of a run it stopped: the last run made of its copy, complete by
  // its files, may be one Spex stopped after TLC printed all of it.
  taken.unsure = fault && !said.verdict && said.none === null && !said.halted && made === planned.length && made > 0 ? planned[made - 1] : null;
  let before = null;
  planned.forEach((folder, at) => {
    if (said.none !== null) taken.set(folder, said.none);
    else if (at >= made) taken.set(folder, `Spex made no run in ${folder}: its judging of these records ended before it`);
    else if (said.halted && at === made - 1) {
      taken.set(folder, `the report says TLC was stopped or ran out of memory while it judged these records, and ${folder} is the last run Spex made, so the one stopped, which Spex discards whole`);
    } else if (!said.halted && made < planned.length) {
      taken.set(folder, `Spex made no run in ${planned[made]}, which it listed, though the report says no run was stopped: its judging of these records ended early, and it took no run's lines`);
    } else if (before !== null) taken.set(folder, `a run before it, ${before}, was not completed, and Spex judged nothing after it`);
    else {
      const cause = runIncomplete(join(kept, folder));
      if (cause !== null) before = folder;
      taken.set(folder, cause === null ? null : `the run of TLC in ${folder} was not completed (${cause}), and Spex takes no line of such a run`);
    }
  });
  return taken;
}

/**
 * One sequence as the kept files give it: each record handed to TLC
 * with the code's effect and how the walk of the first translation
 * judged it, where Spex took the run that judged it. The walk stops at
 * the first record not matched, so the records after it are not
 * judged, and a record not handed to TLC is never judged.
 */
function sequenceOf(kept, entry, taken = new Map()) {
  const shown = {
    number: entry.number,
    name: entry.name,
    whole: entry.whole,
    recorded: entry.recorded,
    handed: entry.handed,
    folder: entry.folder,
    place: entry.place,
    translation: null,
    completed: null,
    records: [],
    verdict: null,
  };
  const rest = entry.recorded - entry.handed;
  const unhanded = rest > 0 ? `; ${rest} of its ${entry.recorded} records not handed to TLC, not judged` : "";
  if (entry.folder === null) {
    shown.verdict = `not judged: no run of TLC holds it${unhanded}`;
    return shown;
  }
  const folder = join(kept, entry.folder);
  const module = join(folder, "SpexRecords.tla");
  const incomplete = taken.has(entry.folder) ? taken.get(entry.folder) : "Spex's runs of these records were not read";
  shown.completed = incomplete === null;
  if (!existsSync(module)) {
    shown.verdict = incomplete === null ? `not told: ${entry.folder}/SpexRecords.tla is not kept` : `no verdict: ${incomplete}`;
    return shown;
  }
  const { translation, records, sequences } = recordsModuleOf(module);
  shown.translation = translation;
  const places = sequences[entry.place - 1] ?? [];
  const judged = incomplete === null ? judgedOf(join(folder, "SpexRecords.user")).get(entry.place) : undefined;
  places.forEach((place, at) => {
    const step = recordStep(records[place - 1] ?? "?");
    let judgedAs = incomplete === null ? "not told" : "not judged";
    if (judged !== undefined) {
      if (at < judged.matched) judgedAs = "matched";
      else if (at === judged.matched && judged.said !== "matched") judgedAs = judged.said;
      else judgedAs = "not judged";
    }
    shown.records.push({ ...step, judged: judgedAs, model: judged !== undefined && at === judged.matched && judged.said !== "matched" ? judged.model : null });
  });
  if (incomplete !== null) shown.verdict = `no verdict: ${incomplete}`;
  else if (judged === undefined) shown.verdict = `not told: ${entry.folder}/SpexRecords.user holds no line of it`;
  else if (judged.said === "matched") shown.verdict = places.length === 1 ? "the model's effect at its one record" : `the model's effect at each of its ${places.length} records`;
  else shown.verdict = `${judged.said} at record ${judged.matched + 1} of ${places.length}`;
  if (incomplete === null) shown.verdict += unhanded;
  if (incomplete === null && taken.unsure === entry.folder) {
    shown.mayBeStopped = true;
    shown.verdict += `; as the kept files show: ${entry.folder} is the last run Spex made of this kept fault's copy, and Spex keeps nothing that tells whether it stopped that run at the time limit, which would make this no verdict`;
  }
  return shown;
}

/** The copies whose sequences the kept folder lists: the project's
 * code first, then each kept fault's, with the runs Spex took of each;
 * `said` gives what the report says of each copy's judging, by copy. */
function keptCopies(kept, said = new Map()) {
  if (!existsSync(kept)) return [];
  return readdirSync(kept)
    .filter((name) => /^sequences(-.+)?\.txt$/.test(name))
    .sort((a, b) => (a === "sequences.txt" ? -1 : b === "sequences.txt" ? 1 : a < b ? -1 : 1))
    .map((name) => {
      const copy = name === "sequences.txt" ? "the code" : `kept fault ${name.slice("sequences-".length, -".txt".length)}`;
      const list = readSequenceList(join(kept, name));
      return { copy, list, taken: runsTaken(kept, list, said.get(copy) ?? { none: null, halted: false }, copy !== "the code") };
    });
}

/** The first translation's judging halted: a halt the report names
 * without "under translation", which marks another's. */
const HALTED = /while it judged the records(?! under translation)/;

/** A kept fault's outcome that is a verdict: Spex gives the second only
 * where it met nothing that cut the judging short. */
const FAULT_VERDICT = /^(caught\b|not caught — (the code gave no effect the rule forbids|every violation on this copy was also found on the code)\b)/;

/** The count, in the outcome of a kept fault not caught, of the module's
 * steps or the tests' records without the model's effect. */
const NOT_THE_MODELS = /^the code gave no effect the rule forbids in .*?; \d+ (did not give the model's effect|not matched)(;|$)/;

/** What the first translation said of a sequence's first record not
 * matched, or `matched`; undefined where Spex took no run of it. */
function saidOf(kept, { folder, place }, taken) {
  if (folder === null || taken.get(folder) !== null) return undefined;
  return judgedOf(join(kept, folder, "SpexRecords.user")).get(place)?.said;
}

/** The first sequence of one copy, in its list's order, that a run Spex
 * took judged to leave the model's effect without breaking the rule;
 * null where the kept files hold none. */
function firstDiffering(kept, { copy, list, taken }) {
  const entry = list.find((one) => ["differs", "not legal"].includes(saidOf(kept, one, taken)));
  if (entry === undefined) return null;
  const sequence = { copy, ...sequenceOf(kept, entry, taken) };
  // Its records are told only where the module that holds them is kept.
  return sequence.records.some((step) => step.judged === "differs" || step.judged === "not legal") ? sequence : null;
}

/**
 * What the report says of each copy's judging of its records, by copy:
 * `none`, why Spex took no run of it, where the report says the code
 * cannot be checked or the kept fault was not tried; `halted`, where it
 * says TLC was stopped or ran out of memory while the first translation
 * judged them; `verdict`, of a kept fault, whether the report gives one:
 * caught, or not caught by what its judged records gave. The lines of the code are the block's without those of
 * the kept faults; a kept fault's are its line and those under it.
 */
function judgingSaid(block, projectLines) {
  const said = new Map();
  const cannot = projectLines.find((line) => line.startsWith("  Cannot be checked — "));
  said.set("the code", {
    none: cannot === undefined ? null : `the report says the guard cannot be checked (${cannot.slice("  Cannot be checked — ".length)}), so Spex took no run's lines`,
    halted: projectLines.some((line) => HALTED.test(line)),
  });
  let fault = null;
  for (const line of block) {
    const one = /^  Kept fault (\S+): (.*)$/.exec(line);
    if (one) {
      fault = `kept fault ${one[1]}`;
      said.set(fault, { none: one[2].startsWith("not tried") ? `the report says ${fault} was not tried, so Spex took no run's lines` : null, halted: false, verdict: FAULT_VERDICT.test(one[2]) });
    } else if (/^ {2}\S/.test(line)) fault = null;
    if (fault !== null && HALTED.test(line)) said.get(fault).halted = true;
  }
  return said;
}

/**
 * The sequences the report names for each forbidden case, by copy: on
 * the code, the one under `the code as it stands does this`; on a kept
 * fault's copy, the one under its name where the case is reproduced.
 * Probe sequences are named after their tests, not the cases, so these
 * names are the only link from a case to the sequence that caused it.
 */
function namedByReport(block) {
  const named = new Map();
  const add = (copy, label, name) => {
    if (!named.has(copy)) named.set(copy, new Map());
    const cases = named.get(copy);
    cases.set(label, [...(cases.get(label) ?? []), name]);
  };
  block.forEach((line, at) => {
    const one = /^  Forbidden case "(.*)": (.*)$/.exec(line);
    if (!one) return;
    const under = linesUnder(block, at).filter((text) => !/^\s/.test(text));
    if (one[2] === "the code as it stands does this") {
      for (const name of under) add("the code", one[1], name);
    } else if (one[2].startsWith("reproduced by kept fault")) {
      for (const text of under) {
        const fault = /^(\S+): (.*)$/.exec(text);
        if (fault) add(`kept fault ${fault[1]}`, one[1], fault[2]);
      }
    }
  });
  return named;
}

/** The sequences `--sequence` names: by number, by name, or by the
 * label of a case: the sequences the report names for that case on
 * this copy, then those named after it, as a module's are. */
function chosenSequences(list, wanted, named = []) {
  if (/^\d+$/.test(wanted)) return list.filter((entry) => entry.number === Number(wanted));
  const exact = list.filter((entry) => entry.name === wanted);
  if (exact.length > 0) return exact;
  const byReport = list.filter((entry) => named.includes(entry.name));
  const quoted = list.filter((entry) => entry.name.includes(`"${wanted}"`) && !byReport.includes(entry));
  if (byReport.length + quoted.length > 0) return [...byReport, ...quoted];
  return list.filter((entry) => entry.name.includes(wanted));
}

/**
 * Each forbidden case of the guard, from the report's own lines, with
 * how this code stood against it: carried out where the report says
 * the code as it stands does it; and the verdict of each sequence that
 * causes it, on the code and on a kept fault's copy: the one the report
 * names for it, then each of the module's named after it.
 *
 * Where the report does not say the code does the case, a record of its
 * sequence judged forbidden gave another effect the rule forbids, or gave
 * one at another record: `anotherEffect` tells it. The one other reason
 * would be a translation that judged a sequence otherwise than the first,
 * which the report's counts of the code then say, `as translation <t>
 * judges them`: nothing is told there.
 */
function forbiddenCases(block, projectLines, kept, copies) {
  const named = namedByReport(block);
  const parted = projectLines.some((line) => /, as translation \S+ judges them: /.test(line));
  const cases = [];
  for (const line of block) {
    const one = /^  Forbidden case "(.*)": (.*)$/.exec(line);
    if (!one) continue;
    const sequences = [];
    for (const { copy, list, taken } of copies) {
      const byReport = named.get(copy)?.get(one[1]) ?? [];
      const chosen = list.filter((entry) => byReport.includes(entry.name));
      if (copy === "the code") chosen.push(...list.filter((entry) => entry.name.includes(`the forbidden case "${one[1]}"`) && !chosen.includes(entry)));
      for (const entry of chosen) sequences.push({ copy, namedByReport: byReport.includes(entry.name), ...sequenceOf(kept, entry, taken) });
    }
    const carriedOut = one[2] === "the code as it stands does this";
    for (const sequence of sequences) {
      sequence.anotherEffect = carriedOut || parted || sequence.copy !== "the code" ? null : forbiddenRecord(sequence);
    }
    cases.push({ label: one[1], report: one[2], carriedOut, sequences });
  }
  return cases;
}

/** The record of a sequence judged forbidden, by its place among those
 * handed to TLC; null where none was. */
function forbiddenRecord({ records }) {
  const at = records.findIndex(({ judged }) => judged === "forbidden");
  if (at < 0) return null;
  const { call, effect, model } = records[at];
  return { record: at + 1, of: records.length, call, effect, model };
}

/**
 * Each other kept sequence of the code judged forbidden, in its list's
 * order, with that record: every one but those of `cases` and those that
 * give the same violation as one of them, which Spex takes to be the same
 * events, params and effects from the start through the forbidden record.
 */
function otherForbidden(kept, copies, cases) {
  const code = copies.find(({ copy }) => copy === "the code");
  if (code === undefined) return [];
  const violation = ({ records }) => JSON.stringify(records.slice(0, forbiddenRecord({ records })?.record ?? 0).map(({ call, effect }) => [call, effect]));
  const told = new Set(cases.flatMap(({ sequences }) => sequences.filter(({ copy }) => copy === "the code")).map(violation));
  return code.list
    .filter((entry) => saidOf(kept, entry, code.taken) === "forbidden")
    .map((entry) => sequenceOf(kept, entry, code.taken))
    .filter((sequence) => !told.has(violation(sequence)))
    .map((sequence) => ({ number: sequence.number, name: sequence.name, translation: sequence.translation, ...forbiddenRecord(sequence) }));
}

/**
 * What a replay's folder tells once `spex verify` has ended, from its
 * report and the records it kept: what the report says of the guard,
 * each forbidden case, the code's other forbidden sequences and each
 * sequence of `wanted`; and the report's lines on the code's own run.
 * `fault` is the kept fault's name as it was given and `faultFile` the
 * path it was kept at, null where none.
 */
function readKept({ folder, guard, fault, faultFile, wanted }) {
  const report = readFileSync(join(folder, "report.txt"), "utf8");
  const block = blockOf(report, guard);
  const told = summarize(report, guard);
  // The lines of the code's own run, without the kept faults'.
  let inFault = false;
  const projectLines = block.filter((line) => {
    if (/^ {2}\S/.test(line)) inFault = line.startsWith("  Kept fault ");
    return !inFault;
  });
  const kept = join(folder, "verify", guard);
  const said = judgingSaid(block, projectLines);
  const copies = keptCopies(kept, said);
  // The kept fault by the name it was given, with the name it was kept under.
  const laidName = faultFile && basename(faultFile, ".patch");
  for (const one of told.faults) {
    if (one.outcome === "not caught" && NOT_THE_MODELS.test(one.detail)) {
      const copy = copies.find(({ copy }) => copy === `kept fault ${one.name}`);
      one.differing = copy === undefined ? null : firstDiffering(kept, copy);
    }
    if (one.name === laidName) Object.assign(one, { name: fault, keptAs: laidName });
  }
  const byReport = namedByReport(block);
  const sequences = wanted.map((one) => {
    const found = copies.flatMap(({ copy, list, taken }) =>
      chosenSequences(list, one, byReport.get(copy)?.get(one) ?? []).map((entry) => ({ copy, ...sequenceOf(kept, entry, taken) })),
    );
    return { wanted: one, found, cause: copies.length === 0 ? `${kept} holds no sequences.txt` : found.length === 0 ? "no kept sequence has this number or name, and the report names none for a case of this label" : null };
  });
  const cases = forbiddenCases(block, projectLines, kept, copies);
  return { block, projectLines, told, cases, others: otherForbidden(kept, copies, cases), sequences };
}

/** What the summary a replay writes holds that only the run could tell. */
const RUN_FACTS = [
  "commit", "subject", "verifier", "verifierReported", "verifierDiffers", "checkRecord", "redeclared", "rerun", "fault", "faultFile",
  "seconds", "options", "modules", "modulesHow", "spexHome", "tlcJar", "npmCache", "environmentLeftOut", "pathLeftOut", "submodules",
  "placeholders", "addedUnderCode", "keptAsTheCommitHadIt", "linksFollowed", "uncommitted", "uncommittedCause", "alsoReadThroughLinks", "report",
];

/**
 * The summary of a finished replay, read again from the folder it kept:
 * what only the run could tell from its replay.json, a path under the
 * folder named where the folder is now, and the rest from its report and
 * its kept records. `wanted` names the sequences, those the run was asked
 * for where empty. Nothing is run or written.
 */
function readFinished(given, wanted) {
  const folder = resolve(given);
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Refusal(`--read: no folder: ${given}`);
  const no = (why) => new Refusal(`--read: ${given} is no finished replay: ${why}`);
  const holds = (name) => statSync(join(folder, name), { throwIfNoEntry: false })?.isFile() === true;
  if (!holds("replay.json")) throw no("it holds no replay.json, which a replay writes last");
  if (!holds("report.txt")) throw no("it holds no report.txt");
  const text = readFileSync(join(folder, "replay.json"), "utf8");
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    throw no("its replay.json is not JSON");
  }
  const notOurs = (lacks) => no(`its replay.json is not the summary a replay writes: it has no ${lacks}`);
  if (typeof saved?.guard !== "string" || !FOLDER_NAME.test(saved.guard)) throw notOurs("guard's name");
  const lacks = RUN_FACTS.find((name) => !Object.hasOwn(saved, name));
  if (lacks !== undefined) throw notOurs(lacks);
  const { guard } = saved;
  if (saved.forbiddenCases?.some(({ sequences }) => sequences.length > 0) && !existsSync(join(folder, "verify", guard))) {
    throw no(`it no longer holds verify/${guard}, whose sequences its replay.json tells`);
  }
  const was = dirname(saved.report);
  const summary = JSON.parse(text, (_, value) => (typeof value === "string" && within(was, value) ? folder + value.slice(was.length) : value));
  const sequence = wanted.length > 0 ? wanted : summary.options.sequence;
  const { told, cases, others, sequences } = readKept({ folder, guard, fault: summary.fault, faultFile: summary.faultFile, wanted: sequence });
  return { ...summary, ...told, forbiddenCases: cases, otherForbidden: others, sequences, options: { ...summary.options, sequence } };
}

/** Exit 0 where the guard got a result or a kept fault an outcome. */
const exitOf = (summary) => (summary.result === null && summary.faults.length === 0 ? 1 : 0);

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
 * How the code's run failed at a command of the binding or at the
 * tests, from the report's lines: the stage a rerun can show the output
 * of, the commands up to the failing one or the commands and the tests,
 * or why a rerun does not apply. Null where neither failed.
 */
function failureOf(lines) {
  const forms = [
    [/command (\d+) \((.*)\) ended with status \d+.*/, (m) => ({ stage: "command", index: Number(m[1]) })],
    [/command \d+ \(.*\) ended early.*/, () => ({ cause: "the command ended early, by a signal, which a rerun would not repeat" })],
    [/command \d+ \(.*\) could not start.*/, () => ({ cause: "the command could not start, so it printed nothing a rerun would show" })],
    [/the tests ended with status \d+.*/, () => ({ stage: "tests" })],
    [/the test command \(.*\) could not start.*/, () => ({ cause: "the test command could not start, so it printed nothing a rerun would show" })],
    [/the tests were ended before they finished.*/, () => ({ cause: "the tests were ended by a signal, which a rerun would not repeat" })],
    [/a timeout: the tests were not done after.*/, () => ({ cause: "the tests were stopped at the time limit, which a rerun would only wait out again" })],
    [/a timeout: not done after.*/, () => ({ cause: "a command, the module or the tests were stopped at the time limit, and the report does not say which" })],
  ];
  for (const line of lines) {
    for (const [form, read] of forms) {
      const found = form.exec(line);
      if (found) return { because: found[0].trim(), ...read(found) };
    }
  }
  return null;
}

/**
 * Rerun the stage of the binding that failed, for its output: the
 * commands up to and including the failing one, or the commands and
 * then the tests where the tests failed, stopping at the first that
 * fails, in a copy of the tree's declared files and the binding's
 * folder as Spex makes one, with the tree's node_modules linked in. The
 * commands run without SPEX_RECORDS, as Spex runs them; the tests are
 * given a records folder under the rerun's. Each output is kept under
 * `<keep>/rerun/`. It takes no part in any result: Spex keeps only the
 * statuses, and the rerun gives the words, where it fails as the run
 * did.
 */
function rerun({ keep, tree, lists, bindingFolder, runnable, failure, env, seconds }) {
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
  const base = { ...env, PWD: copy, TMPDIR: temp, TMP: temp, TEMP: temp };
  delete base.SPEX_RECORDS;
  const steps = [];
  const run = (what, words, file, extra = {}) => {
    const out = join(folder, file);
    const fd = openSync(out, "w");
    let ran;
    try {
      const program = words[0] === "node" ? process.execPath : words[0];
      ran = spawnSync(program, words.slice(1), {
        cwd: copy,
        env: { ...base, ...extra },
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
  const last = failure.stage === "command" ? Math.min(failure.index, runnable.commands.length) : runnable.commands.length;
  let ok = true;
  for (const [index, words] of runnable.commands.slice(0, last).entries()) {
    ok = run(`command ${index + 1}`, words, `command-${index + 1}.txt`);
    if (!ok) break;
  }
  if (ok && failure.stage === "tests" && runnable.tests !== null) run("tests", runnable.tests, "tests.txt", { SPEX_RECORDS: records });
  // Whether the rerun failed where the run did.
  const failed = steps.find((step) => !step.ok);
  const where = failure.stage === "command" ? `command ${failure.index}` : "tests";
  let reproduced = failed !== undefined && failed.what === where;
  let note = null;
  if (failed === undefined) note = `The rerun does not reproduce the failure: ${where === "tests" ? "the tests" : where} passed this time, so the output above is not the failing run's`;
  else if (!reproduced) note = `The rerun failed elsewhere than the run did: at ${failed.what}, not ${where}, so its output is not the failing run's`;
  if (failure.stage === "command" && failure.index > runnable.commands.length) {
    reproduced = false;
    note = `The report's command ${failure.index} is not among the ${runnable.commands.length} the declaration lists`;
  }
  return { folder, steps, reproduced, note };
}

/**
 * Clone a node_modules folder to `to` where the file system can clone
 * cheaply, sharing the bytes until one side writes: `cp -c` on macOS,
 * `cp --reflink=always` on Linux, each keeping links as links. Where
 * that fails, or on another system, nothing stands at `to` and the
 * folder is to be linked.
 */
function cloneModules(from, to) {
  const ways = {
    darwin: ["cp", ["-c", "-p", "-R", from, to]],
    linux: ["cp", ["-R", "--preserve=mode,timestamps", "--reflink=always", from, to]],
  };
  const way = ways[process.platform];
  if (way === undefined) return { how: "linked", seconds: null, cause: `no cheap clone on ${process.platform}` };
  const started = Date.now();
  const ran = spawnSync(way[0], way[1], { encoding: "utf8", windowsHide: true });
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (ran.status === 0 && !ran.error) return { how: "cloned", seconds, cause: null };
  rmSync(to, { recursive: true, force: true });
  const said = (ran.error?.message ?? ran.stderr ?? "").trim().split(/\r?\n/).pop() || `exit ${ran.status}`;
  return { how: "linked", seconds: null, cause: `${way[0]} ${way[1].slice(0, -2).join(" ")} failed: ${said}` };
}

/**
 * Each symbolic link of the finished tree that leads out of it, read
 * without following any: where it would land, its folders' links and
 * its own followed, from the folder it stands in, whether that exists
 * or not, so that a link to nothing outside, which a write would
 * create, counts too. In a cloned node_modules, a link into the folder
 * it was cloned from is first pointed at its counterpart in the clone.
 * The node_modules link of the warned fallback is the one link let
 * lead out. Each that remains is returned, as `path -> target`.
 */
function linksOut(tree, modules) {
  const top = real(tree);
  const from = modules?.how === "cloned" ? modules.from : null;
  const clone = join(tree, "node_modules");
  const repointed = [];
  const look = (repoint) => {
    const found = [];
    const walk = (folder, prefix) => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = `${prefix}${entry.name}`;
        const at = join(folder, entry.name);
        if (entry.isSymbolicLink()) {
          if (path === "node_modules" && modules?.how === "linked") continue;
          const text = readlinkSync(at);
          const lands = real(resolve(folder, text));
          if (within(top, lands)) continue;
          if (repoint && from !== null && path.startsWith("node_modules/") && within(from, lands)) {
            const counterpart = join(clone, relative(from, lands));
            rmSync(at);
            symlinkSync(relative(folder, counterpart) || ".", at);
            repointed.push(path);
            continue;
          }
          found.push(`${path} -> ${text}`);
        } else if (entry.isDirectory()) walk(at, `${path}/`);
      }
    };
    walk(tree, "");
    return found;
  };
  const found = look(true);
  // A link pointed at the clone through another not yet pointed there
  // is read again, now that every one is.
  return { found: found.length > 0 ? found : look(false), repointed };
}

/** Text with each run of URL escapes decoded where it decodes as
 * UTF-8, and left as written where it does not. */
function unescaped(text) {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

/**
 * Every way a variable's value may name a path: the whole value and
 * each part of it split as a path list is, each as written and with
 * its URL escapes decoded; and each `file:` URL anywhere in it, before
 * any split, its query and fragment dropped and its escapes decoded,
 * read with its host as a place (`file://localhost/x`, `file://host/x`
 * as `\\host\x` on Windows) and with its host as the path's first name
 * (`file://Users/me` as `/Users/me`). A drive after the URL's slash
 * (`/C:/x`) is read as the drive.
 */
function pathReadings(value) {
  const readings = new Set();
  const add = (text) => {
    const trimmed = text.trim();
    if (trimmed === "") return;
    readings.add(trimmed);
    readings.add(unescaped(trimmed));
  };
  add(value);
  for (const part of value.split(delimiter)) add(part);
  const drive = (path) => (/^\/[A-Za-z]:/.test(path) ? path.slice(1) : path);
  for (const [url] of value.matchAll(/file:[^\s"'<>]*/gi)) {
    const rest = url.slice("file:".length).replace(/[?#].*$/, "");
    if (!rest.startsWith("//")) {
      add(drive(rest));
      continue;
    }
    const afterSlashes = rest.slice(2);
    const slash = afterSlashes.indexOf("/");
    const host = slash < 0 ? afterSlashes : afterSlashes.slice(0, slash);
    const path = slash < 0 ? "/" : afterSlashes.slice(slash);
    add(drive(path.replace(/^\/+/, "/")));
    if (host !== "" && host.toLowerCase() !== "localhost") {
      add(`/${afterSlashes}`);
      if (process.platform === "win32") add(`\\\\${host}${path.split("/").join("\\")}`);
    }
  }
  return [...readings];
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
  /** Whether `path` lies under the code, by its words or by where it
   * leads, whatever it is: a folder as well as a file, a probe too. */
  const lies = (path) => {
    const parts = path.split("/");
    if (parts.includes("node_modules") || parts.includes(".git")) return false;
    const byWords = under(path, lists.files) && (lists.code.length === 0 || under(path, lists.code));
    const byIdentity = lists.files.some((entry) => reaches(entry, path)) && (lists.code.length === 0 || lists.code.some((entry) => reaches(entry, path)));
    // Where it lands under an entry of the code, the entry being of the
    // files by its words, however that entry is reached: through a link
    // to a folder beside the files, one an overlay may have just made.
    const byEntry = lists.code.some((entry) => under(entry, lists.files) && reaches(entry, path));
    return byWords || byIdentity || byEntry;
  };
  const isProbe = (path) => {
    const reached = real(full(path));
    return lists.probes.includes(path) || lists.probes.some((probe) => stands(full(probe)) && real(full(probe)) === reached);
  };
  const test = (path) => lies(path) && !isProbe(path);
  test.lies = lies;
  test.isProbe = isProbe;
  /** The declaration's own entries of the code: its code, or its files
   * where code names none. */
  test.entries = lists.code.length === 0 ? lists.files : lists.code;
  return test;
}

/** Each path of the code the tree holds: each file reached from the
 * declarations' files, folders' links followed inside the tree, and
 * each link among them that leads to no folder of the tree (to a file,
 * to nothing or out of it), that is code. */
function codePaths(tree, entries, isCode) {
  const top = real(tree);
  const found = new Set();
  const walk = (path, held) => {
    const at = join(tree, ...path.split("/"));
    if (!stands(at)) return;
    let reached = null;
    try {
      reached = realpathSync.native(at);
    } catch {
      // A link to nothing.
    }
    const stat = reached !== null && within(top, reached) ? statSync(at) : null;
    if (stat?.isDirectory()) {
      if (held.includes(reached)) return;
      for (const name of readdirSync(at).sort()) if (!LEFT_OUT.includes(name)) walk(`${path}/${name}`, [...held, reached]);
    } else if (isCode(path)) found.add(path);
  };
  for (const entry of entries) walk(entry, []);
  return found;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  if (opts.read !== undefined) {
    const summary = readFinished(opts.read, opts.sequence);
    console.log(opts.json ? JSON.stringify(summary, null, 2) : asText(summary));
    return exitOf(summary);
  }
  const top = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
  if (top.status !== 0) throw new Refusal("not inside a Git repository: run from the project's root");
  const root = top.stdout.trim();
  // Before any command that reads an object.
  refuseLazyFetch(root);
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

  // The verifier's environment, and the rerun's: no Git variable leads
  // it to the project's repository, none above the folder is found, no
  // agent is named, no records folder and no wish for the short report
  // is inherited, and nothing through
  // which Node or npm loads code or settings from elsewhere is passed
  // on: Node's module path, options, compile cache and REPL module, its
  // coverage folder, every npm variable (settings, among them
  // node-options, and the context of an npm run, which names today's
  // project) and INIT_CWD; npm reads an empty user config of the
  // replay's own in place of ~/.npmrc, and PATH loses each entry inside
  // the project, as its node_modules/.bin. Its temp folder, Spex home and
  // npm cache and logs are the replay's own, so an npx verifier writes
  // nothing outside it.
  const leftOut = (name) =>
    /^GIT_/i.test(name) ||
    /^(SPEX_AGENT|SPEX_RECORDS|SPEX_REPORT|INIT_CWD|PWD|OLDPWD)$/i.test(name) ||
    /^NODE_(PATH|OPTIONS|COMPILE_CACHE|REPL_EXTERNAL_MODULE|V8_COVERAGE)$/i.test(name) ||
    /^npm_/i.test(name);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !leftOut(name)));
  const removed = Object.keys(process.env).filter((name) => leftOut(name) && !/^GIT_/i.test(name)).sort();
  const pathsLeftOut = [];
  for (const name of Object.keys(env).filter((one) => one.toUpperCase() === "PATH")) {
    const entries = env[name].split(delimiter);
    pathsLeftOut.push(...entries.filter((entry) => within(rootReal, real(entry))));
    env[name] = entries.filter((entry) => !within(rootReal, real(entry))).join(delimiter);
  }
  // Any other variable that is, or lists, a path inside the project
  // would lead a build to today's files: it is left out, whatever its
  // name. Every reading of its value as a path is judged by its
  // identity where it is spelled from a root (`pathReadings`); a
  // relative word names no place of its own.
  const inside = (value) => pathReadings(value).some((spelled) => isAbsolute(spelled) && within(rootReal, real(spelled)));
  for (const name of Object.keys(env)) {
    if (name.toUpperCase() === "PATH" || !inside(env[name])) continue;
    delete env[name];
    removed.push(name);
  }
  removed.sort();
  env.GIT_CEILING_DIRECTORIES = [...new Set([real(keep), keep])].join(delimiter);
  mkdirSync(npm);
  writeFileSync(join(npm, "npmrc"), "");
  Object.assign(env, {
    // The shell's word for the working folder: the verifier's own.
    PWD: tree,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    SPEX_HOME: home,
    npm_config_cache: join(npm, "cache"),
    npm_config_logs_dir: join(npm, "logs"),
    npm_config_update_notifier: "false",
    npm_config_userconfig: join(npm, "npmrc"),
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
  const insensitive = ignoresCase(keep);
  const record = recordKeeper(recordPath, tree, insensitive);
  const write = treeWriter(tree, record, insensitive);
  const submodules = exportTree(root, commit, write);

  for (const { then, now } of opts.map) {
    if (!write.holds(then)) throw new Refusal(`--map: ${then} is not in the tree of ${commit.slice(0, 12)}`);
    if (write.holds(now)) throw new Refusal(`--map: the tree of ${commit.slice(0, 12)} already holds ${now}`);
    write.move(then, now);
  }

  // The code the rule depends on, as Spex takes it, by the declaration
  // in force and, with --redeclare, today's as well; and the places of
  // the chain each of its paths resolves through in the tree, its links,
  // the file it reaches and what the tree lacks of it, which nothing laid
  // may write, replace or remove. The maps are applied before: they move
  // only the commit's own files, and a chain they leave broken is
  // protected where it is broken, so nothing laid can mend it.
  const full = (path) => join(tree, ...path.split("/"));
  const tests = [codeTest(lists, full), ...(todayLists === lists ? [] : [codeTest(todayLists, full)])];
  const byDeclaration = (path) => tests.some((test) => test(path));
  const found = codePaths(tree, [...new Set([...lists.files, ...todayLists.files])], byDeclaration);
  // The folders of the code: each entry of a declaration's code, and
  // each folder a path of the code passes through that lies under it,
  // by its words or by where it leads.
  const folders = tests.flatMap((test) => test.entries);
  for (const path of found) {
    const parts = path.split("/");
    for (let k = 1; k < parts.length; k += 1) {
      const folder = parts.slice(0, k).join("/");
      if (tests.some((test) => test.lies(folder))) folders.push(folder);
    }
  }
  // Each entry a declaration names as code, file or folder, is the
  // code's whether or not the tree holds it: one it holds is protected
  // above, as a path of the code or a folder of it; where the tree lacks
  // it, the place it would resolve to, through the tree's links, is
  // protected as lacking, so nothing laid makes it.
  const namedCode = [...new Set(tests.flatMap((test) => test.entries))].filter(
    (path) => !write.holds(path) && !tests.some((test) => test.isProbe(path)),
  );
  const chains = write.protection(found, folders, namedCode);
  // A path is code by the declaration, or where it lies in a folder of
  // the code, by its identity in the tree; never a probe.
  const isCode = (path) =>
    byDeclaration(path) ||
    (!path.split("/").some((part) => part === "node_modules" || part === ".git") &&
      !tests.some((test) => test.isProbe(path)) &&
      write.territoryOf(path, chains) !== null);
  const isProbe = (path) => tests.some((test) => test.isProbe(path));
  const refusing = { isCode, isProbe, chains, refuse: true, added: [], kept: new Set() };
  const keeping = { isCode, isProbe, chains, refuse: false, added: refusing.added, kept: refusing.kept };
  // --absent alone may stand at a declared entry of the code the tree
  // lacks: an empty placeholder, which Spex needs where the past had none.
  const placing = { ...refusing, placeholder: true };

  // What was asked for may not touch the code: each --carry, each file
  // of --with, the --fault patch and each --absent placeholder is
  // checked before anything is laid.
  const faults = `${guardFolder}/faults`;
  const faultFile = faultPatch ? `${faults}/${basename(faultPatch, ".patch")}-replayed-${randomBytes(4).toString("hex")}.patch` : null;
  for (const path of opts.carry) write.keepCode(path, refusing);
  if (withFolder) write.checkOver(sourceFolder(withFolder, "--with"), withFolder, "", refusing);
  if (faultFile) write.keepCode(faultFile, refusing);
  for (const path of opts.absent) write.keepCode(path, placing);

  // Today's specs, guard, binding and probes, which leave the code as
  // the commit had it, then what was asked for, which may not touch it.
  // The kept faults are not read, nor a check record from a link.
  const faultsFolder = here(faults);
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
  write.prune(faults, keeping);
  if (faultFile) write.place(faultFile, readFileSync(faultPatch), refusing);

  // The check record as the tree holds it now, after every overlay: one
  // laid from a link was left out; one that is a link or no file is not
  // carried.
  const recordStat = lstatSync(write.full(recordPath), { throwIfNoEntry: false });
  let checkRecord = record.linked ? "linked, not carried" : "none";
  if (recordStat?.isSymbolicLink()) checkRecord = "linked, not carried";
  else if (recordStat?.isFile()) checkRecord = "carried";
  else if (recordStat) checkRecord = "not a file, not carried";
  if (recordStat && !recordStat.isFile()) write.prune(recordPath, keeping);

  // Placeholders where a path must stand and the past tree has none.
  const placeholders = [];
  for (const path of opts.absent) {
    if (write.holds(path)) throw new Refusal(`--absent: the tree holds ${path}`);
    write.place(path, placeholderText(path), placing);
    placeholders.push(path);
  }
  // An apart placeholder is inert and Spex needs the path to stand: it
  // is let into a folder of the code, though never onto its chains.
  const inert = { ...keeping, inert: true };
  for (const path of lists.apart) {
    if (write.holds(path)) continue;
    if (write.place(path, placeholderText(path), inert)) placeholders.push(path);
  }

  // The tree's own node_modules, cloned where the file system can do
  // it cheaply, so that a build writing into it, in the verifier's
  // copies or the rerun's, changes only the replay's; linked where not.
  let linkedModules = null;
  let modulesHow = null;
  if (modules && !write.holds("node_modules")) {
    linkedModules = real(modules);
    modulesHow = cloneModules(linkedModules, write.full("node_modules"));
    if (modulesHow.how === "linked") write.link(modules, "node_modules", "junction");
  }

  // Nothing in the finished tree leads out of it, so no build in it,
  // in the verifier's copies or the rerun's, writes outside the folder
  // the replay owns, and the past code loads nothing from elsewhere.
  const leading = linksOut(tree, modulesHow && { how: modulesHow.how, from: linkedModules });
  if (leading.found.length > 0) {
    const shown = leading.found.slice(0, 5).join(", ") + (leading.found.length > 5 ? ` and ${leading.found.length - 5} more` : "");
    throw new Refusal(`the tree holds a link that leads out of it: ${shown}; a build could write through it, and the past code load through it what is not its own`);
  }
  if (modulesHow?.how === "cloned") modulesHow.repointed = leading.repointed.length;

  // How everything read from the working folder stands against HEAD:
  // the specs, the guard's folder, the binding's folder, each probe,
  // each --carry, and the --fault patch and --with's folder where they
  // lie in the project, each walked whole, and every place a link met
  // on the way leads, hop by hop.
  const projectPath = (given) => {
    const place = join(real(dirname(given)), basename(given));
    const found = within(rootReal, place) ? place : within(rootReal, real(given)) ? real(given) : null;
    if (found === null || found === rootReal) return null;
    return relative(rootReal, found).split(sep).join("/");
  };
  const roots = [...carried, ...opts.carry, ...[faultPatch, withFolder].filter(Boolean).map(projectPath).filter((path) => path !== null)];
  // Each file the copy read from the working folder, and the --fault
  // patch and --with's files, by where each resolved, is compared too.
  const readFiles = [...working.files, ...(over?.files ?? []), ...(faultPatch ? [real(faultPatch)] : [])];
  const standing = readThrough(root, rootReal, [...new Set(roots)], faults, readFiles);

  const args = ["verify", ...(opts.full ? ["--full"] : []), "--keep", kept, opts.guard];
  const started = Date.now();
  const run = spawn(args);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (run.error) throw new Refusal(`${opts.spex}: ${run.error.message}`);
  const report = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const reportFile = join(keep, "report.txt");
  writeFileSync(reportFile, report);

  // What the report and the kept records tell of the guard, each
  // forbidden case and each sequence asked for.
  const fault = faultPatch ? basename(faultPatch, ".patch") : null;
  const { block, projectLines, told, cases, others, sequences } = readKept({ folder: keep, guard: opts.guard, fault, faultFile, wanted: opts.sequence });

  // The version the run itself reports, against --version's.
  const reportedLine = block.find((line) => /^ {4}Spex \S+, Node /.test(line));
  const verifierReported = reportedLine ? versionIn(reportedLine) : null;
  const verifierDiffers = verifierReported !== null && versionIn(verifier) !== verifierReported;

  // Where the project's run failed at a command of the binding or at
  // the tests, their output, which Spex does not keep.
  const failure = failureOf(projectLines);
  let rerunOf = null;
  if (failure !== null) {
    if (failure.cause) rerunOf = { because: failure.because, cause: `the rerun does not apply: ${failure.cause}` };
    else if ("cause" in runnable) rerunOf = { because: failure.because, cause: `not rerun: ${runnable.cause}` };
    else rerunOf = { because: failure.because, ...rerun({ keep, tree, lists, bindingFolder, runnable, failure, env, seconds: limit }) };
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
    otherForbidden: others,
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
    modulesHow,
    spexHome: home,
    tlcJar,
    npmCache: env.npm_config_cache,
    environmentLeftOut: removed,
    pathLeftOut: pathsLeftOut,
    temp,
    submodules,
    placeholders,
    addedUnderCode: refusing.added,
    keptAsTheCommitHadIt: [...refusing.kept].sort(),
    linksFollowed: [...working.links, ...(over?.links ?? [])],
    uncommitted: standing.states ?? "unknown",
    uncommittedCause: standing.cause ?? null,
    alsoReadThroughLinks: standing.through ?? "unknown",
    report: reportFile,
    tree,
  };
  const json = JSON.stringify(summary, null, 2);
  writeFileSync(join(keep, "replay.json"), `${json}\n`);
  console.log(opts.json ? json : asText(summary));
  return exitOf(summary);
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
