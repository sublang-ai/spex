// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The guard checks of a pull request with standard checks (release-34,
// DR-265): `spex verify --full` on each guard whose check record the pull
// request adds, changes or removes, or on every guard where that comparison
// is uncertain, and plain `spex verify` on the others. Each full run starts
// without the committed record, and the check fails where the pull request
// commits a record that the run's own differs from in a part or a digest.
// The guards and their committed records are read from the tested merge, a
// committed guard missing from the working folder fails the check, and each
// guard runs in its own `spex verify`: a plain guard's record is compared
// with the committed one again just before its run, and a full guard's
// record just after its run. The records' form is checked here against guards-75 rather
// than by the built CLI, so that the check depends on no build output but
// the CLI it runs.
import { spawnSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const PARTS = ["model", "code", "faults"];

// The guards that a raw, NUL-separated `git diff --raw -z --no-renames`
// shows a check record added, changed or removed for. Anything unexpected
// throws, so that the comparison counts as uncertain.
export function changedRecords(fields) {
  if (fields.length % 2) throw new Error("Incomplete Git output");
  const guards = new Set();
  for (let i = 0; i < fields.length; i += 2) {
    if (!/^:[0-7]{6} [0-7]{6} [a-f0-9]+ [a-f0-9]+ [ADMT]$/.test(fields[i])) throw new Error("Unexpected change");
    const match = /^guards\/([^/]+)\/checked\.json$/.exec(fields[i + 1]);
    if (match && match[1] !== "bindings") guards.add(match[1]);
  }
  return guards;
}

// Split the guards that stand in the working folder into those run in
// full and those run plain. `changed` is null where the comparison is
// uncertain. A changed record of a guard whose folder is gone selects
// nothing.
export function selectChecks(guards, changed) {
  const sorted = [...guards].sort();
  const full = changed ? sorted.filter(guard => changed.has(guard)) : sorted;
  return { full, plain: sorted.filter(guard => !full.includes(guard)) };
}

// The arguments of one `spex verify`, or null for an empty group: a run
// that names no guard would check them all.
export function verifyArgs(names, full) {
  if (!names.length) return null;
  return ["verify", ...(full ? ["--full"] : []), ...names];
}

// A guard's name as guards-1 allows it: letters, digits, `.`, `_` and
// `-`, starting with a letter or digit. Any other folder is no name a
// command line could pass as a guard, `--help` among them.
export const GUARD_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const DIGEST = /^[0-9a-f]{64}$/;

// Why a record's text cannot be read as guards-75 defines a check record,
// or null where it can. The form is checked here, in the script, so that
// the check needs no build of the CLI.
export function unreadable(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return "not readable as JSON";
  }
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const keys = (value, allowed) => {
    if (!object(value)) return "not a JSON object";
    const extra = Object.keys(value).find(key => !allowed.includes(key));
    return extra === undefined ? null : `the key \`${extra}\` is not one a check record holds`;
  };
  const digest = (part, name) => typeof part.sha256 === "string" && DIGEST.test(part.sha256) ? null : `the part \`${name}\` holds no SHA-256 digest in lowercase hex`;
  let why = keys(data, ["code", "faults", "format", "model"]);
  if (why) return why;
  if (data.format !== 2) return "its format is not 2";
  for (const part of PARTS) {
    if (data[part] === undefined) continue;
    why = keys(data[part], part === "model" ? ["proofs", "sha256", "spex", "tlc"] : ["sha256"]);
    if (why) return `the part \`${part}\`: ${why}`;
    why = digest(data[part], part);
    if (why) return why;
    if (part === "model") {
      const bad = ["proofs", "spex", "tlc"].find(key => typeof data.model[key] !== "string" || data.model[key] === "");
      if (bad) return `the part \`model\` holds no version as \`${bad}\``;
    }
  }
  return null;
}

// Why the record a full run wrote does not stand for the committed one, or
// null where it does. `committed` is undefined where the pull request
// commits no record (as where it removes one), which is compared with
// nothing; `written` is undefined where the run wrote none. A record is
// given as its text, or as `{ why }` where what stands is no file. Each
// record present must be readable as guards-75 defines it, and then only
// the parts and their digests are compared, not the versions the `model`
// part holds.
export function recordMismatch(committed, written) {
  if (committed === undefined) return null;
  if (written === undefined) return "the full run wrote no check record";
  const why = (record, whose) => {
    const cause = typeof record === "string" ? unreadable(record) : record.why;
    return cause && `${whose} cannot be read: ${cause}`;
  };
  const cause = why(committed, "the committed check record") ?? why(written, "the check record the full run wrote");
  if (cause) return cause;
  const theirs = JSON.parse(committed);
  const ours = JSON.parse(written);
  for (const part of PARTS) {
    const a = theirs[part];
    const b = ours[part];
    if (a === undefined && b === undefined) continue;
    if (a === undefined) return `the committed check record lacks the part \`${part}\` the full run wrote`;
    if (b === undefined) return `the full run wrote no part \`${part}\``;
    if (a.sha256 !== b.sha256) return `the part \`${part}\` differs in its digest`;
  }
  return null;
}

function git(...args) {
  const { error, status, stdout, stderr } = spawnSync("git", args, { encoding: "utf8" });
  // Git can warn about inaccessible directories yet still exit successfully.
  if (error || status !== 0 || stderr) throw new Error("Incomplete Git comparison");
  return stdout;
}

// The guards whose check record the tested merge `head` adds, changes or
// removes against `base`, compared as release-63 compares a pull request,
// or null where that comparison is uncertain.
export function recordChanges(base, head) {
  try {
    if (git("rev-parse", "--show-prefix") !== "\n") return null;
    const [merge, first, topic, ...extra] = git("rev-list", "--parents", "-1", "HEAD").trim().split(" ");
    if (!base || merge !== head || first !== base || !topic || extra.length) return null;
    const fields = git("-c", "core.fileMode=true", "diff", "--raw", "-z", "--no-renames", "--ignore-submodules=none", base, head, "--").split("\0");
    if (fields.pop() !== "") return null;
    return changedRecords(fields);
  } catch {
    return null;
  }
}

// Every folder directly under `guards/` other than `bindings`, links
// followed as the CLI lists guards (guards-1), each with whether it is
// reached through a link.
export function standingGuards(dir = "guards") {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const guards = [];
  for (const entry of entries) {
    if (entry.name === "bindings") continue;
    if (entry.isDirectory()) guards.push({ name: entry.name, linked: false });
    else if (entry.isSymbolicLink()) {
      let stat;
      try {
        stat = statSync(join(dir, entry.name));
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }
      if (stat.isDirectory()) guards.push({ name: entry.name, linked: true });
    }
  }
  return guards.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// The guards the tested tree `head` commits: every tree directly under
// `guards/` other than `bindings`. A setup step that removed one from the
// working folder must not drop it from the check.
export function committedGuards(head) {
  const names = [];
  for (const entry of git("ls-tree", "-z", head, "--", "guards/").split("\0")) {
    if (entry === "") continue;
    const match = /^(\d{6}) (\w+) ([0-9a-f]+)\t(.*)$/s.exec(entry);
    if (!match || !match[4].startsWith("guards/")) throw new Error("Unexpected Git output for guards/");
    const name = match[4].slice("guards/".length);
    if (match[2] === "tree" && name !== "bindings") names.push(name);
  }
  return names.sort();
}

// The committed guards with no folder standing in the working folder,
// each a line: a guard the tested tree commits is checked or the check
// fails, never passed over.
export function missingGuards(committed, guards) {
  const standing = new Set(guards.map(guard => guard.name));
  return committed.filter(name => !standing.has(name)).map(name => `guards/${name}: committed by the tested tree, but the working folder holds no folder for it`);
}

// Why these guards cannot be checked by name with their records compared
// through Git, each problem a line; empty where they can. A name outside
// guards-1 would be read by the command line as something else, `--help`
// among them; a guard reached through a link keeps its record where Git's
// tree holds no `guards/<guard>/checked.json`, so the committed record
// could not be told.
export function guardProblems(guards) {
  const problems = [];
  for (const { name, linked } of guards) {
    if (!GUARD_NAME.test(name)) problems.push(`guards/${name}: not a guard's name, which is made of letters, digits, \`.\`, \`_\` and \`-\` and starts with a letter or digit`);
    else if (linked) problems.push(`guards/${name}: a link to a folder, whose check record cannot be compared with the one the pull request commits`);
  }
  return problems;
}

// What stands at a record's path in the working folder: undefined where
// nothing does, else its kind (`file`, `link` or `other`) and, for a file
// or a link, its text or target.
export function workingEntry(path) {
  let stat;
  try {
    stat = lstatSync(path);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
  if (stat.isSymbolicLink()) return { kind: "link", content: readlinkSync(path) };
  if (stat.isFile()) return { kind: "file", content: readFileSync(path, "utf8") };
  return { kind: "other", content: "" };
}

// What the tested tree commits at a record's path, in the form of
// `workingEntry`: the committed record, whatever installation, the build
// or any other step left in the working folder.
export function treeEntry(path, tree = "HEAD") {
  const out = git("ls-tree", "-z", tree, "--", path);
  if (out === "") return undefined;
  const match = /^(\d{6}) (\w+) ([0-9a-f]+)\t([^\0]*)\0$/.exec(out);
  if (!match || match[4] !== path) throw new Error(`Unexpected Git output for ${path}`);
  const [, mode, , object] = match;
  if (mode === "100644" || mode === "100755") return { kind: "file", content: git("cat-file", "blob", object) };
  if (mode === "120000") return { kind: "link", content: git("cat-file", "blob", object) };
  return { kind: "other", content: "" };
}

// An entry as `recordMismatch` takes it.
export function asRecord(entry) {
  if (entry === undefined || entry.kind === "file") return entry?.content;
  return { why: entry.kind === "link" ? "a link, not a file" : "not a file" };
}

const sameEntry = (a, b) => (a === undefined ? b === undefined : b !== undefined && a.kind === b.kind && a.content === b.content);

function verify(cli, args) {
  if (!args) return true;
  console.log(`$ spex ${args.join(" ")}`);
  const { error, status } = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
  if (error) throw error;
  return status === 0;
}

export function main(base, head, cli = "dist/cli.js") {
  const guards = standingGuards();
  let committedNames;
  try {
    committedNames = committedGuards(head);
  } catch {
    console.error("The committed guards cannot be read from the tested tree.");
    return false;
  }
  const problems = [...guardProblems(guards), ...missingGuards(committedNames, guards)];
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    return false;
  }
  const changed = recordChanges(base, head);
  const { full, plain } = selectChecks(guards.map(guard => guard.name), changed);
  console.log(changed ? "Compared the check records with the base." : "The comparison with the base is uncertain: every guard runs in full.");
  console.log(`In full: ${full.join(", ") || "none"}`);
  console.log(`Plain: ${plain.join(", ") || "none"}`);
  const record = guard => `guards/${guard}/checked.json`;
  // The committed records come from the tested tree `head`, never from the
  // working folder that earlier steps may have changed.
  const committed = new Map();
  try {
    for (const guard of [...full, ...plain]) committed.set(guard, treeEntry(record(guard), head));
  } catch {
    console.error("The committed check records cannot be read from the tested tree.");
    return false;
  }
  // A plain run reads the record it reuses from the working folder, so it
  // must start with the one the pull request commits: compared before any
  // run, and again just before that guard's own run, after earlier runs'
  // commands may have written to it.
  const altered = guards => {
    const found = guards.filter(guard => !sameEntry(committed.get(guard), workingEntry(record(guard))));
    for (const guard of found) console.error(`${record(guard)}: the working folder does not hold the committed check record`);
    return found.length > 0;
  };
  if (altered(plain)) return false;
  // Each guard runs in its own `spex verify`, so that no later guard's
  // commands can change a record between its comparison and its use.
  let pass = true;
  for (const guard of full) {
    rmSync(record(guard), { recursive: true, force: true });
    if (!verify(cli, verifyArgs([guard], true))) pass = false;
    // Compared at once, before a later run can overwrite what this one wrote.
    const why = recordMismatch(asRecord(committed.get(guard)), asRecord(workingEntry(record(guard))));
    if (why) {
      console.error(`${record(guard)}: ${why}`);
      pass = false;
    }
  }
  for (const guard of plain) {
    if (altered([guard])) {
      pass = false;
      continue;
    }
    if (!verify(cli, verifyArgs([guard], false))) pass = false;
  }
  return pass;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [base, head, ...extra] = process.argv.slice(2);
  if (!head || extra.length) {
    console.error("usage: node scripts/guard-records.mjs <base> <merge>");
    process.exit(2);
  }
  process.exit(main(base, head) ? 0 : 1);
}
