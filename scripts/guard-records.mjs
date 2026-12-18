// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The guard checks of a pull request with standard checks (release-34,
// DR-265): `spex verify --full` on each guard whose check record the pull
// request adds, changes or removes, or on every guard where that comparison
// is uncertain, and plain `spex verify` on the others. Each full run starts
// without the committed record, and the check fails where the pull request
// commits a record that the run's own differs from in a part or a digest.
import { spawnSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync, rmSync } from "node:fs";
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

// Why the record a full run wrote does not stand for the committed one, or
// null where it does. `committed` is undefined where the pull request
// commits no record (as where it removes one), which is compared with
// nothing; `written` is undefined where the run wrote none. Records are
// given as their text. Only the parts and their digests are compared, not
// the versions the `model` part holds.
export function recordMismatch(committed, written) {
  if (committed === undefined) return null;
  if (written === undefined) return "the full run wrote no check record";
  let ours, theirs;
  try {
    theirs = JSON.parse(committed);
  } catch {
    return "the committed check record is not JSON";
  }
  try {
    ours = JSON.parse(written);
  } catch {
    return "the check record the full run wrote is not JSON";
  }
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(theirs)) return "the committed check record is not a JSON object";
  if (!object(ours)) return "the check record the full run wrote is not a JSON object";
  for (const part of PARTS) {
    const a = theirs[part];
    const b = ours[part];
    if (a === undefined && b === undefined) continue;
    if (a === undefined) return `the committed check record lacks the part \`${part}\` the full run wrote`;
    if (b === undefined) return `the full run wrote no part \`${part}\``;
    if (!object(a) || typeof a.sha256 !== "string" || !object(b) || a.sha256 !== b.sha256) {
      return `the part \`${part}\` differs in its digest`;
    }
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

// Every folder directly under `guards/` other than `bindings` (guards-1).
export function standingGuards(dir = "guards") {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== "bindings")
      .map(entry => entry.name);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

// A record's text, or undefined where none stands. A record that is no
// regular file reads as text no comparison accepts.
function readRecord(path) {
  let stat;
  try {
    stat = lstatSync(path);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
  return stat.isFile() ? readFileSync(path, "utf8") : "";
}

function verify(cli, args) {
  if (!args) return true;
  console.log(`$ spex ${args.join(" ")}`);
  const { error, status } = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
  if (error) throw error;
  return status === 0;
}

export function main(base, head, cli = "dist/cli.js") {
  const changed = recordChanges(base, head);
  const { full, plain } = selectChecks(standingGuards(), changed);
  console.log(changed ? "Compared the check records with the base." : "The comparison with the base is uncertain: every guard runs in full.");
  console.log(`In full: ${full.join(", ") || "none"}`);
  console.log(`Plain: ${plain.join(", ") || "none"}`);
  const record = guard => `guards/${guard}/checked.json`;
  const committed = new Map(full.map(guard => [guard, readRecord(record(guard))]));
  for (const guard of full) rmSync(record(guard), { force: true });
  let pass = verify(cli, verifyArgs(full, true));
  for (const guard of full) {
    const why = recordMismatch(committed.get(guard), readRecord(record(guard)));
    if (why) {
      console.error(`${record(guard)}: ${why}`);
      pass = false;
    }
  }
  if (!verify(cli, verifyArgs(plain, false))) pass = false;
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
