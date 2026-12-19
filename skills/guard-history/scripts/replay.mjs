#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Check a guard as it stands today against the project's code as a
 * past commit held it.
 *
 * The tree of the commit is written, as a checkout writes it, into a
 * fresh folder outside the project. The specs, the guard, its binding
 * and its probes are laid over it from the working folder, and
 * `spex verify <guard>` runs there, cut off from every repository
 * above it and from any agent. The guard's check record goes with it,
 * so a model the record already holds checked and proved is not
 * checked or proved again: the run only validates the past code
 * against the model. The kept faults are left behind, since they are
 * patches of today's code; a fault given with --fault is tried afresh.
 *
 * Nothing is written in the project, its index among the rest, no
 * branch or worktree is made and nothing is fetched. Nothing is written
 * or removed outside the folder the replay owns. Needs Node 22 or
 * newer, Git and what `spex verify` needs.
 */

import { spawnSync } from "node:child_process";
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";

const USAGE = `Usage: node replay.mjs --guard <guard> --at <commit> [options]

Check a guard as it stands today against the code of a past commit.

Options
  --guard <guard>        The guard to check, by name (required)
  --at <commit>          The commit whose tree is checked (required)
  --map <then>=<now>     Move a folder or file of that tree to the path it has today,
                         which the tree must not hold (repeatable)
  --carry <path>         Lay this path of the working folder over the tree as well (repeatable)
  --with <folder>        Lay the files of this folder over the tree, at the same paths
  --absent <path>        Write an empty placeholder at this path, which the tree must not hold
                         (repeatable; a .ts, .mts, .js or .mjs placeholder holds "export {};")
  --fault <patch>        Keep this patch as the guard's one kept fault and try it afresh
  --modules <folder>     Link this folder as the tree's node_modules
                         (default: the project's node_modules, where the tree has none)
  --keep <folder>        A new or empty folder outside the project where to leave the tree,
                         the report, replay.json and what spex verify keeps
                         (default: a fresh folder under the system's temp folder)
  --spex <command>       The spex command (default: spex; e.g. "npx @sublang/spex")
  --full                 Give spex verify --full
  --json                 Print the summary as JSON
  -h, --help             Show this help

A valued option takes the next word as its value, which may not start with
"-", or the text after "=", as --map=src/old=src/new. A value may hold
spaces; a word that holds " --" before an option's name is refused as
several options in one word, as a shell variable left unsplit gives.

A path of the tree, as --map, --carry and --absent name and binding.yaml
lists, is written with "/" from the project's root, with no "..", ".git",
backslash or drive.

The tree is the commit's as a checkout writes it, read from the objects
the repository holds, fetching nothing; a submodule is left out and
reported. Over it are laid, in this order: today's specs, the guard's
folder without its faults/ and without a check record that is a link,
the binding's folder and its probes, each --carry, the files of --with,
the --fault patch as the one file of faults/, the placeholders and the
node_modules link. A path whose folder leads out of the tree through a
link is refused, and a link at a path laid over is replaced, never
followed.

The code is every file under the binding's files, and under its code
where that names any, except its probes. A file of --with or --carry may
not replace a file the tree holds there: the past code is what is
checked; one added there is reported. A path of the binding's apart the
tree lacks gets a placeholder as --absent writes. A binding.yaml whose
files, code, probes or apart this script cannot read is refused: it
reads a block list or a one-line [a, b] list of plain or quoted paths.

The check record goes with the guard, so a model it holds is taken from
it; with --fault its faults part is dropped, so the fault is tried afresh.
spex verify runs in the tree with no GIT_ variable but
GIT_CEILING_DIRECTORIES, which keeps it from any repository above, and
without SPEX_AGENT, so no agent is called.

Exit status: 0 where spex verify gave the guard a result or a kept fault
an outcome, 1 where the guard could not be checked, 2 for a usage error
or a tree that could not be prepared.`;

/** A usage or preparation error: printed, exit 2. */
class Refusal extends Error {}

const VALUED = ["guard", "at", "with", "fault", "keep", "spex", "modules", "map", "carry", "absent"];
const MANY = new Set(["map", "carry", "absent"]);
const FLAGS = new Set(["full", "json"]);
const OPTION_NAMES = [...VALUED, ...FLAGS, "help"];

/** Whether a word holds several options run together, as a shell
 * variable left unquoted in one place and quoted in another gives. */
function unsplit(word) {
  if (/^--[^=\s]*\s/.test(word)) return true;
  return new RegExp(` --(?:${OPTION_NAMES.join("|")})(?:[=\\s]|$)`).test(word);
}

function parseArgs(argv) {
  const opts = { map: [], carry: [], absent: [], spex: "spex", full: false, json: false };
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
    if (equals >= 0) {
      value = arg.slice(equals + 1);
    } else {
      // The next word, unless it is an option: `--absent --json`
      // names no path.
      value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) throw new Refusal(`--${name} needs a value`);
      if (unsplit(value)) throw several(value);
      i += 1;
    }
    if (value === "") throw new Refusal(`--${name} needs a value`);
    if (MANY.has(name)) opts[name].push(value);
    else if (opts[name] !== undefined && name !== "spex") throw new Refusal(`--${name} is given twice`);
    else opts[name] = value;
  }
  if (!opts.guard) throw new Refusal("--guard is required");
  if (!opts.at) throw new Refusal("--at is required");
  if (!FOLDER_NAME.test(opts.guard) || opts.guard === "bindings") throw new Refusal(`no guard name: ${opts.guard}`);
  if (opts.at.startsWith("-")) throw new Refusal(`no commit: ${opts.at}`);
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

/** A path with links followed, as far as it exists: `/var/x/new`
 * reads `/private/var/x/new` where `/var` leads there. */
function real(path) {
  const rest = [];
  let at = path;
  while (!stands(at) && dirname(at) !== at) {
    rest.unshift(basename(at));
    at = dirname(at);
  }
  return join(realpathSync(at), ...rest);
}

/** Whether `path` is `base` or under it. */
function within(base, path) {
  return path === base || path.startsWith(base.endsWith(sep) ? base : base + sep);
}

/** Whether something stands at `path`, a link to nothing among them. */
function stands(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Whether a path of the tree is one of the paths named, or under one. */
function under(path, entries) {
  return entries.some((entry) => path === entry || path.startsWith(`${entry}/`));
}

/** Git, reading only what the repository holds: no prompt, no lazy
 * fetch of a partial clone's missing objects (a Git too old to take
 * `--no-lazy-fetch` fails, so nothing is fetched), no optional lock,
 * no file system monitor, no Git LFS download. */
function git(root, args, env = {}) {
  return spawnSync("git", ["--no-lazy-fetch", "--no-optional-locks", "-c", "core.fsmonitor=false", ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 30,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_NO_LAZY_FETCH: "1",
      GIT_OPTIONAL_LOCKS: "0",
      GIT_LFS_SKIP_SMUDGE: "1",
      ...env,
    },
  });
}

/** What Git said where it failed, on one line. */
const gitSaid = (ran) => (ran.error?.message ?? ran.stderr ?? "").trim().split(/\r?\n/).pop() || `exit ${ran.status}`;

/** The value of a top-level key of guard.yaml where it is one plain or
 * quoted word, as `binding: installs`. */
function plainKey(text, key) {
  const match = new RegExp(`^${key}:[ \\t]*(["']?)([^"'#\\s]+)\\1[ \\t]*(?:#.*)?$`, "m").exec(text);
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

/** A line with a trailing comment taken away, where the comment holds
 * no quote; a comment with one is left, for `scalar` to refuse. */
const uncommented = (line) => line.replace(/\s+#[^"']*$/, "");

/**
 * The paths a top-level key of binding.yaml lists, written as a block
 * list or as a list between brackets on one line, of plain or quoted
 * paths; none where the key is not there or holds nothing. Any other
 * form of the key, a quoted key, a list over several lines between
 * brackets, an anchor or an alias, a document written as a mapping
 * between braces, is refused naming the key, so that no list is ever
 * read as empty that Spex reads as holding paths.
 */
function pathList(text, key, file) {
  const unread = (why) =>
    new Refusal(`${file}: ${key}: ${why}; this script reads a block list or a one-line [a, b] list of plain or quoted paths`);
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (/^(?:[{?]|<<\s*:)/.test(line)) throw unread("the document is written in a form this script cannot read");
    if (new RegExp(`^(["'])${key}\\1\\s*:`).test(line)) throw unread("the key is quoted");
  }
  const starts = lines.flatMap((line, at) => (new RegExp(`^${key}\\s*:`).test(line) ? [at] : []));
  if (starts.length === 0) return [];
  if (starts.length > 1) throw unread("the key is given twice");
  const start = starts[0];
  const head = lines[start];
  const inline = uncommented(head.slice(head.indexOf(":") + 1)).trim();
  const each = (words) =>
    words.map((word) => {
      const path = scalar(word);
      if (path === null) throw unread(`'${word.trim()}' is not a path this script can read`);
      return inTree(path, `${file}: ${key}`);
    });
  if (inline === "~" || inline === "null") return [];
  if (inline.startsWith("[")) {
    if (!inline.endsWith("]")) throw unread("a list between brackets over several lines");
    const inner = inline.slice(1, -1).trim();
    return inner === "" ? [] : each(inner.split(","));
  }
  if (inline !== "") throw unread(`'${inline}' is not a list this script can read`);
  const found = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    const item = /^\s*-(?:\s+(.*))?$/.exec(line);
    if (item) {
      if (item[1] === undefined) throw unread("an entry with nothing on its line");
      found.push(...each([uncommented(item[1])]));
      continue;
    }
    // The next top-level key ends the list; anything else in it, such
    // as a path continued on the next line, is a form not read here.
    if (/^\S/.test(line)) break;
    throw unread(`'${line.trim()}' is not an entry this script can read`);
  }
  return found;
}

const LEFT_OUT = ["node_modules", ".git", ".DS_Store"];

/** The files under `folder`, as paths written with `/` relative to it,
 * leaving out the entries a copy never holds. */
function filesOf(folder, prefix = "") {
  const found = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (LEFT_OUT.includes(entry.name)) continue;
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(folder, entry.name);
    if (entry.isDirectory() || (entry.isSymbolicLink() && statSync(full, { throwIfNoEntry: false })?.isDirectory())) {
      found.push(...filesOf(full, path));
    } else found.push(path);
  }
  return found;
}

/** The files a path of `root` holds: the path itself for a file, or
 * each file under it for a folder. */
function filesAt(root, path) {
  const full = join(root, ...path.split("/"));
  if (!stands(full)) return [];
  if (!statSync(full, { throwIfNoEntry: false })?.isDirectory()) return [path];
  return filesOf(full, path);
}

/**
 * The writes to the tree, each held inside it: before any is made, the
 * folder the entry stands in is resolved, links followed, from the
 * deepest part of it that exists, and must be the tree or under it.
 * The entry itself, where it is a link, is removed and never followed.
 */
function treeWriter(tree) {
  const top = realpathSync(tree);
  const full = (path) => join(tree, ...path.split("/"));
  const contain = (path) => {
    let at = dirname(full(path));
    while (!stands(at) && dirname(at) !== at) at = dirname(at);
    let found;
    try {
      found = realpathSync(at);
    } catch {
      throw new Refusal(`${path}: a folder of it in the tree is a link that leads nowhere; nothing is written there`);
    }
    if (!within(top, found)) throw new Refusal(`${path}: a folder of it in the tree leads out of the tree through a link; nothing is written there`);
    return full(path);
  };
  const remove = (path) => rmSync(contain(path), { recursive: true, force: true });
  const write = {
    full,
    holds: (path) => stands(full(path)),
    remove,
    /** Copy `from` over `path`, replacing what stands there. */
    lay(from, path, filter = () => true) {
      remove(path);
      mkdirSync(dirname(contain(path)), { recursive: true });
      cpSync(from, full(path), {
        recursive: true,
        dereference: true,
        filter: (source) => !LEFT_OUT.includes(basename(source)) && filter(source),
      });
    },
    /** Copy the files of `from` into the tree at the same paths,
     * replacing only the files it holds. */
    layOver(from, prefix = "") {
      for (const entry of readdirSync(from, { withFileTypes: true })) {
        if (LEFT_OUT.includes(entry.name)) continue;
        const source = join(from, entry.name);
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (statSync(source).isDirectory()) {
          const target = contain(path);
          if (stands(target) && (lstatSync(target).isSymbolicLink() || !lstatSync(target).isDirectory())) remove(path);
          mkdirSync(target, { recursive: true });
          write.layOver(source, path);
        } else write.lay(source, path);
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
    link(target, path) {
      symlinkSync(target, contain(path), "dir");
    },
  };
  return write;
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

/** The lines that show the model was checked in this run. */
const MODEL_LINES = ["Cases, without the code:", "Translations against each other:", "On the model:", "Proofs:"];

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

  // The model is taken from the check record, checked here, with what
  // the proofs' own line says, or not reached at all.
  const has = (prefix) => block.some((line) => line.trim().startsWith(prefix));
  let model = "not reached";
  let proofs = null;
  if (has("Not run again: the model check and the proofs")) model = "taken from the check record";
  else if (MODEL_LINES.some(has)) {
    model = "checked here";
    proofs = after("  Proofs: ")[0] ?? null;
  }

  return {
    result,
    reasons,
    cannotBeChecked: cannot,
    onTheCode,
    findings,
    forbiddenCasesDone: done,
    faults,
    model,
    proofs,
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
  list("Submodules left out", summary.submodules);
  list("Placeholders written", summary.placeholders);
  list("Added under code", summary.addedUnderCode);
  if (summary.uncommitted === "unknown") out.push(`Uncommitted in the working folder: unknown — ${summary.uncommittedCause}`);
  else list("Uncommitted in the working folder", summary.uncommitted);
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
  const proofs = summary.model === "checked here" ? `; Proofs: ${summary.proofs ?? "no line"}` : "";
  out.push(`Model check and proofs: ${summary.model}${proofs}`);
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
 * project by its real path, checked before anything is made. */
function keepFolder(given, root) {
  const inProject = (path) => within(real(root), real(path));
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

/** The paths `git status` names in its -z form: a rename or a copy
 * names its source after it, which is left out. */
function statusPaths(output) {
  const tokens = output.split("\0");
  const paths = [];
  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at];
    if (token.length < 4) continue;
    paths.push(token.slice(3));
    if (/^[RC]/.test(token)) at += 1;
  }
  return paths;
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
  const here = (path) => join(root, ...path.split("/"));

  const guardFolder = `guards/${opts.guard}`;
  const guardFile = `${guardFolder}/guard.yaml`;
  if (!stands(here(guardFile))) throw new Refusal(`${guardFile}: no such guard`);
  const binding = plainKey(readFileSync(here(guardFile), "utf8"), "binding");
  if (!binding) throw new Refusal(`${guardFile}: names no binding this script can read`);
  if (!FOLDER_NAME.test(binding)) throw new Refusal(`${guardFile}: '${binding}' cannot be a binding's name`);
  const bindingFolder = `guards/bindings/${binding}`;
  const declarationFile = `${bindingFolder}/binding.yaml`;
  if (!stands(here(declarationFile))) throw new Refusal(`${declarationFile}: no such binding`);
  const declaration = readFileSync(here(declarationFile), "utf8");
  const [files, code, probes, apart] = PATH_KEYS.map((key) => pathList(declaration, key, declarationFile));
  // The code the rule depends on, as Spex takes it: under `files`, and
  // under `code` where it names any, and no probe, which an adapter may
  // replace wherever it stands.
  const isCode = (path) => under(path, files) && !under(path, probes) && (code.length === 0 || under(path, code));

  const named = git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${opts.at}^{commit}`]);
  if (named.status !== 0) throw new Refusal(`no commit: ${opts.at}`);
  const commit = named.stdout.trim();
  const subject = git(root, ["log", "-1", "--no-show-signature", "--format=%s", commit]).stdout.trim();

  const withFolder = opts.with === undefined ? null : resolve(opts.with);
  if (withFolder && !statSync(withFolder, { throwIfNoEntry: false })?.isDirectory()) throw new Refusal(`--with: no folder: ${opts.with}`);
  const modulesFolder = opts.modules === undefined ? null : resolve(opts.modules);
  if (modulesFolder && !statSync(modulesFolder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Refusal(`--modules: no folder: ${opts.modules}`);
  }
  const faultPatch = opts.fault === undefined ? null : resolve(opts.fault);
  if (faultPatch && !statSync(faultPatch, { throwIfNoEntry: false })?.isFile()) throw new Refusal(`--fault: no file: ${opts.fault}`);
  if (faultPatch && !faultPatch.endsWith(".patch")) throw new Refusal("--fault: a kept fault is a .patch file");
  for (const path of opts.carry) if (!stands(here(path))) throw new Refusal(`${path}: not in the working folder`);
  const carried = ["specs", guardFolder, bindingFolder, ...probes, ...opts.carry];
  for (const path of carried) if (!stands(here(path))) throw new Refusal(`${path}: not in the working folder`);

  const keep = keepFolder(opts.keep, root);
  const tree = join(keep, "tree");
  const kept = join(keep, "verify");
  mkdirSync(tree);

  // The commit's tree as a checkout writes it, through an index of the
  // replay's own, so the project's index and working folder are not
  // touched. A submodule is no file of the commit: it is left out.
  const index = { GIT_INDEX_FILE: join(keep, "index") };
  const listed = git(root, ["ls-tree", "-r", "-z", "--full-tree", commit]);
  if (listed.status !== 0) throw new Refusal(`git ls-tree failed: ${gitSaid(listed)}`);
  const submodules = listed.stdout.split("\0").filter((entry) => entry.startsWith("160000 ")).map((entry) => entry.slice(entry.indexOf("\t") + 1));
  const read = git(root, ["read-tree", commit], index);
  if (read.status !== 0) throw new Refusal(`git read-tree failed: ${gitSaid(read)}`);
  if (submodules.length > 0) {
    const dropped = spawnSync("git", ["--no-optional-locks", "update-index", "--force-remove", "-z", "--stdin"], {
      cwd: root,
      input: submodules.map((path) => `${path}\0`).join(""),
      encoding: "utf8",
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", ...index },
    });
    if (dropped.status !== 0) throw new Refusal(`git update-index failed: ${gitSaid(dropped)}`);
  }
  const out = git(root, ["checkout-index", "--all", `--prefix=${tree}${sep}`], index);
  if (out.status !== 0) throw new Refusal(`git checkout-index failed: ${gitSaid(out)}`);
  rmSync(index.GIT_INDEX_FILE, { force: true });
  const write = treeWriter(tree);

  for (const { then, now } of opts.map) {
    if (!write.holds(then)) throw new Refusal(`--map: ${then} is not in the tree of ${commit.slice(0, 12)}`);
    if (write.holds(now)) throw new Refusal(`--map: the tree of ${commit.slice(0, 12)} already holds ${now}`);
    write.move(then, now);
  }

  // The past code stays as the commit held it: nothing carried or laid
  // from --with replaces or removes a file the tree holds under code.
  // A file under code the tree lacks may be added, and is reported.
  const addedUnderCode = [];
  const refuseCode = (path) => {
    throw new Refusal(`${path}: is code the rule depends on; a replay checks the past code as it was`);
  };
  for (const path of opts.carry) {
    const replaced = filesAt(tree, path).find(isCode);
    if (replaced) refuseCode(replaced);
    for (const file of filesAt(root, path)) if (isCode(file) && !addedUnderCode.includes(file)) addedUnderCode.push(file);
  }
  for (const file of withFolder ? filesOf(withFolder) : []) {
    if (!isCode(file)) continue;
    if (write.holds(file)) refuseCode(file);
    if (!addedUnderCode.includes(file)) addedUnderCode.push(file);
  }

  // The guard's check record: carried as the file it is; a link is not
  // read through, as Spex does not read one.
  const recordPath = `${guardFolder}/checked.json`;
  const recordStat = lstatSync(here(recordPath), { throwIfNoEntry: false });
  let checkRecord = "none";
  if (recordStat?.isSymbolicLink()) checkRecord = "linked, not carried";
  else if (recordStat?.isFile()) checkRecord = "carried";
  else if (recordStat) checkRecord = "not a file, carried as it stands";
  const skipped = [here(`${guardFolder}/faults`), ...(recordStat?.isSymbolicLink() ? [here(recordPath)] : [])];

  // Today's specs, guard, binding and probes, then what was asked for.
  for (const path of carried) {
    write.lay(here(path), path, path === guardFolder ? (source) => !skipped.includes(source) : undefined);
  }
  if (withFolder) write.layOver(withFolder);

  // The kept faults: none, or the --fault patch alone.
  const faults = `${guardFolder}/faults`;
  write.remove(faults);
  if (faultPatch) write.lay(faultPatch, `${faults}/${basename(faultPatch)}`);

  // With --fault, the record's `faults` part is dropped, so the fault
  // is tried on this code whatever the record holds; its `model` part
  // still spares the model check and the proofs.
  if (faultPatch && write.holds(recordPath) && lstatSync(write.full(recordPath)).isFile()) {
    let record = null;
    try {
      record = JSON.parse(readFileSync(write.full(recordPath), "utf8"));
    } catch {
      // Spex reads it as no record and checks everything.
    }
    if (record && typeof record === "object" && !Array.isArray(record) && Object.hasOwn(record, "faults")) {
      delete record.faults;
      const sorted = Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
      write.remove(recordPath);
      write.place(recordPath, `${JSON.stringify(sorted, null, 2)}\n`);
      checkRecord = "carried without its faults part";
    }
  }

  // Placeholders where a path must stand and the past tree has none.
  const placeholders = [];
  for (const path of opts.absent) {
    if (write.holds(path)) throw new Refusal(`--absent: the tree holds ${path}`);
    write.place(path, placeholderText(path));
    placeholders.push(path);
  }
  for (const path of apart) {
    if (write.holds(path)) continue;
    write.place(path, placeholderText(path));
    placeholders.push(path);
  }

  const modules = modulesFolder ?? here("node_modules");
  if (statSync(modules, { throwIfNoEntry: false })?.isDirectory() && !write.holds("node_modules")) write.link(modules, "node_modules");

  // What was laid from the working folder that is not yet committed.
  const status = git(root, [
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
    "--",
    ...carried.map((path) => `:(literal)${path}`),
  ]);
  const uncommitted = status.status === 0 ? statusPaths(status.stdout) : "unknown";
  const uncommittedCause = status.status === 0 ? null : `git status failed: ${gitSaid(status)}`;

  // spex verify judges the tree alone: no Git variable leads it to the
  // project's repository, none above the folder is found, and no agent
  // is named.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name) && name.toUpperCase() !== "SPEX_AGENT"));
  env.GIT_CEILING_DIRECTORIES = [...new Set([real(keep), keep])].join(delimiter);
  const [command, ...first] = words(opts.spex);
  if (!command) throw new Refusal("--spex: no command");
  const spawn = (args, extra = {}) =>
    spawnSync(command, [...first, ...args], { cwd: tree, env, encoding: "utf8", maxBuffer: 1 << 30, shell: process.platform === "win32", ...extra });
  const asked = spawn(["--version"], { timeout: 60_000 });
  const verifier = (asked.status === 0 && asked.stdout.trim().split(/\r?\n/)[0]) || "unknown";

  const args = ["verify", ...(opts.full ? ["--full"] : []), "--keep", kept, opts.guard];
  const started = Date.now();
  const run = spawn(args);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (run.error) throw new Refusal(`${opts.spex}: ${run.error.message}`);
  const report = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const reportFile = join(keep, "report.txt");
  writeFileSync(reportFile, report);

  const summary = {
    guard: opts.guard,
    commit,
    subject,
    verifier,
    checkRecord,
    ...summarize(report, opts.guard),
    fault: faultPatch ? basename(faultPatch, ".patch") : null,
    spexExit: run.status,
    seconds,
    options: {
      at: opts.at,
      map: opts.map,
      carry: opts.carry,
      with: withFolder,
      fault: faultPatch,
      absent: opts.absent,
      modules: modulesFolder,
      full: opts.full,
      spex: opts.spex,
    },
    submodules,
    placeholders,
    addedUnderCode,
    uncommitted,
    uncommittedCause,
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
