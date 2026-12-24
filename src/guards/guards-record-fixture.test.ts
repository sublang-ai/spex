// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66, guards-67, guards-77, guards-84), DR-260,
 * DR-265: what the suites of a guard's check record share. The fixture project of
 * `guards-fixture.test.ts` is committed to a Git repository the suite
 * makes, with the check record a first run wrote, and verified again;
 * every run leaves the project's files but the check record,
 * `git status --porcelain` but that record, `HEAD` and the index as they
 * were. The suite works out the record's digests itself, as guards-75
 * says. This file holds no test: it is named as one so that it stays out
 * of the published package.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import {
  AGREE,
  APPROVAL,
  BINDING,
  CASES_OK,
  DECLARATION,
  GUARD,
  PROOFS_OK,
  PROOF_B,
  PROOF_B_FILE,
  PROVED,
  RECORD,
  RECORD_FORMAT,
  RECORD_WRITTEN,
  SPEC,
  SPEX_VERSION,
  TRANSLATION_B,
  block,
  filesOf,
  git,
  project,
  read,
  repository,
  spex,
  swap,
  write,
  type Change,
  type Ran,
} from "./guards-fixture.test.js";

/** The line in place of the four lines on the checks without the
 * code, where the check record holds them (guards-63). */
export const NOT_RUN_AGAIN = "  Not run again: the model check and the proofs, as the check record holds them.";

/** The eighth assumption, where steps 4, 5 and 9 were not run (guards-23). */
export const RECORD_ASSUMED = "             the check record is true of this model: not checked";

/** The line in place of the lines on the kept faults, where they are
 * taken from the check record (guards-63). */
export const FAULTS_NOT_RUN_AGAIN = "  Not run again: the kept faults, as the check record holds them.";

/** The ninth assumption, where the kept faults were taken from the
 * check record (guards-23). */
export const FAULTS_ASSUMED = "             the check record is true of these kept faults: not checked";

/** The line before the last of a guard whose code changed and model did
 * not, where the checks fell short for it (guards-70). */
export const CODE_CHANGED =
  "  The code changed since this guard last passed: if the change is meant, ask your agent to bring this guard in step with the guard skill.";

/** The line of a run that removed the guard's check record. */
export const RECORD_REMOVED = `  Check record: removed, commit the removal of ${RECORD}`;

/** The proofs were not accepted for a model the previous record held. */
export function recheckProofs(action: "written" | "removed"): string {
  return `  Check record: ${action} — ${RECORD}. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full ${GUARD} before committing.`;
}

/** The check record as JSON. */
export type Recorded = {
  code?: { sha256: string };
  faults?: { sha256: string };
  format: number;
  model?: { proofs: string; sha256: string; spex: string; tlc: string };
};

function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The digest of a map from label to digest, as guards-75 takes it:
 * the SHA-256 of the UTF-8 bytes of its JSON, keys sorted, no white
 * space. */
export function mapDigest(map: Record<string, string>): string {
  // No prototype, so that a label `__proto__` is a key like any other.
  const sorted = Object.create(null) as Record<string, string>;
  for (const key of Object.keys(map).sort()) sorted[key] = map[key];
  return sha256(Buffer.from(JSON.stringify(sorted), "utf8"));
}

/** The map of a guard's model files, built by the suite: the
 * approval record's digests under their `item <id>` labels, the guard
 * file, the declaration, and each translation and proof file. The
 * guard and binding are the lock's unless others are named. */
export function modelMap(dir: string, guard: string = GUARD, binding: string = BINDING): Record<string, string> {
  const approval = JSON.parse(read(dir, guard === GUARD ? APPROVAL : `guards/${guard}/approval.json`)) as { inputs: Record<string, string> };
  const map: Record<string, string> = { ...approval.inputs };
  map["guard.yaml"] = sha256(readFileSync(join(dir, "guards", guard, "guard.yaml")));
  map["binding.yaml"] = sha256(readFileSync(join(dir, ...binding.split("/"), "binding.yaml")));
  for (const folder of ["translations", "proofs"]) {
    if (!existsSync(join(dir, "guards", guard, folder))) continue;
    for (const name of readdirSync(join(dir, "guards", guard, folder)).sort()) {
      map[`${folder}/${name}`] = sha256(readFileSync(join(dir, "guards", guard, folder, name)));
    }
  }
  return map;
}

/** The map of the lock's code, built by the suite: each file under
 * `src`, by its path from the root, by the bytes it is read as; where
 * `code` names paths, only the files under one of them (guards-75). */
export function codeMap(dir: string, code: readonly string[] = []): Record<string, string> {
  const map: Record<string, string> = {};
  const named = (path: string): boolean => code.length === 0 || code.some((entry) => path === entry || path.startsWith(`${entry}/`));
  const walk = (folder: string, prefix: string): void => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`);
      else if (named(`${prefix}${name}`)) map[`${prefix}${name}`] = sha256(readFileSync(path));
    }
  };
  walk(join(dir, "src"), "src/");
  return map;
}

/** The map of the kept faults' inputs, built by the suite: `model` and
 * `code` holding those two digests, and `file <path>` for each file of
 * the binding's folder, each of `probes` and each kept fault of the
 * guard, by its path from the root (guards-75). */
export function faultsMap(
  dir: string,
  model: string,
  code: string,
  probes: readonly string[] = [],
  guard: string = GUARD,
  binding: string = BINDING,
): Record<string, string> {
  const map: Record<string, string> = { model, code };
  const walk = (path: string): void => {
    const at = join(dir, ...path.split("/"));
    if (!existsSync(at)) return;
    if (statSync(at).isDirectory()) {
      for (const name of readdirSync(at).sort()) if (name !== ".DS_Store") walk(`${path}/${name}`);
    } else map[`file ${path}`] = sha256(readFileSync(at));
  };
  walk(binding);
  for (const probe of probes) map[`file ${probe}`] = sha256(readFileSync(join(dir, ...probe.split("/"))));
  walk(`guards/${guard}/faults`);
  return map;
}

/** The `faults` digest of the lock's guard as its files stand, by the
 * suite's own maps. */
export function faultsOf(dir: string): string {
  return mapDigest(faultsMap(dir, mapDigest(modelMap(dir)), mapDigest(codeMap(dir, declaredCode(dir)))));
}

/** The paths the binding's declaration names under `code`, none where
 * it names none. */
export function declaredCode(dir: string): string[] {
  const declaration = parse(read(dir, DECLARATION)) as { code?: unknown };
  return Array.isArray(declaration.code) ? declaration.code.map(String) : [];
}

/** The guard's check record as it stands, or null where there is none. */
export function recordOf(dir: string): Recorded | null {
  const file = join(dir, ...RECORD.split("/"));
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as Recorded;
}

/** The text of a record, as guards-75 writes it. */
export function recordText(record: Recorded): string {
  const data: Record<string, unknown> = {};
  if (record.code !== undefined) data.code = { sha256: record.code.sha256 };
  if (record.faults !== undefined) data.faults = { sha256: record.faults.sha256 };
  data.format = record.format;
  if (record.model !== undefined) {
    const { proofs, sha256: digest, spex: version, tlc } = record.model;
    data.model = { proofs, sha256: digest, spex: version, tlc };
  }
  return `${JSON.stringify(data, null, 2)}\n`;
}

/**
 * The fixture with `change` made, approved, verified once, and with the
 * check record that run wrote committed to a Git repository of its own. Where the run of the
 * suite has no proof system, the first run writes no record, and the
 * suite writes the one a run with one would, by its own digests, with
 * versions it makes up: the versions of TLC and the proof system are
 * read and not compared (guards-62).
 */
export async function recorded(
  change: Change = {},
  options: { approve?: boolean; git?: boolean; before?: (dir: string) => void } = {},
): Promise<string> {
  const dir = await project(change, options);
  options.before?.(dir);
  const first = await spex(dir, ["verify"]);
  assert.equal(first.stderr, "", first.stdout);
  if (PROVED) assert.ok(block(first.stdout).includes(RECORD_WRITTEN), `the first run writes the check record:\n${first.stdout}`);
  else {
    write(
      dir,
      RECORD,
      recordText({
        code: { sha256: mapDigest(codeMap(dir, declaredCode(dir))) },
        faults: { sha256: faultsOf(dir) },
        format: RECORD_FORMAT,
        model: { proofs: "1.0.0", sha256: mapDigest(modelMap(dir)), spex: SPEX_VERSION, tlc: "2.19" },
      }),
    );
  }
  if (options.git !== false) repository(dir);
  return dir;
}

/** The record's bytes, where there is one, and the time it was last
 * written. */
export function recordStat(dir: string): { bytes: Buffer; mtime: number } | null {
  const file = join(dir, ...RECORD.split("/"));
  try {
    lstatSync(file);
  } catch {
    return null;
  }
  return statSync(file).isFile() ? { bytes: readFileSync(file), mtime: statSync(file).mtimeMs } : null;
}

/** Run `spex verify` with `args` in `dir`, and check that the run left the project's files but the check record,
 * and in a Git repository `HEAD` and the index, as they were
 * (guards-28). */
export async function rerun(
  dir: string,
  args: string[] = [],
  options: { git?: boolean; env?: Record<string, string | null>; stale?: string } = {},
): Promise<Ran & { lines: string[] }> {
  const inGit = options.git !== false && existsSync(join(dir, ".git"));
  const head = inGit ? git(dir, ["rev-parse", "HEAD"]) : "";
  // A tracked file given another time, its bytes unchanged, leaves the
  // index out of date, which a Git command that refreshes it would
  // write (guards-28).
  if (inGit) git(dir, ["status", "--porcelain"]);
  if (options.stale !== undefined) {
    const past = new Date(Date.now() - 3_600_000);
    utimesSync(join(dir, options.stale), past, past);
  }
  const index = join(dir, ".git", "index");
  const indexBefore = inGit ? { bytes: readFileSync(index), mtime: statSync(index).mtimeMs } : null;
  const files = filesOf(dir, { records: false });
  const ran = await spex(dir, ["verify", ...args], { env: options.env });
  if (indexBefore !== null) {
    assert.ok(readFileSync(index).equals(indexBefore.bytes), "the run leaves .git/index as it was");
    assert.equal(statSync(index).mtimeMs, indexBefore.mtime, "and its time");
  }
  assert.deepEqual(filesOf(dir, { records: false }), files, "the run leaves the project's files as they were but the check record");
  if (inGit) assert.equal(git(dir, ["rev-parse", "HEAD"]), head, "and HEAD");
  const lines = ran.stdout.includes(GUARD) ? block(ran.stdout) : [];
  return { ...ran, lines };
}

/** The block does not say that the code changed (guards-70). */
export function noCodeChanged(lines: string[]): void {
  assert.ok(!lines.some((line) => line.startsWith("  The code changed")), `no line that the code changed:\n${lines.join("\n")}`);
}

/** The block holds the four lines from `Cases, without the code:` to
 * `Proofs:`, in order, no line on what was not run again and none that
 * the code changed. */
export function fourLines(lines: string[], exact = true): void {
  const at = (opening: string): number => {
    const found = lines.findIndex((line) => line.startsWith(opening));
    assert.ok(found >= 0, `the block holds ${JSON.stringify(opening)}:\n${lines.join("\n")}`);
    return found;
  };
  const cases = at("  Cases, without the code:");
  const compared = at("  Translations against each other:");
  const model = at("  On the model:");
  const proofs = at("  Proofs:");
  assert.ok(cases < compared && compared < model && model < proofs, lines.join("\n"));
  if (exact) {
    assert.equal(lines[cases], CASES_OK);
    assert.equal(lines[compared], AGREE);
    assert.equal(lines[proofs], PROOFS_OK);
  }
  assert.ok(!lines.some((line) => line.startsWith("  Not run again")), lines.join("\n"));
  noCodeChanged(lines);
}

/** The block is as with nothing done: `Approval: approved`, then the line in place of the four, no `Check record:`
 * line, the line in place of the kept faults' and no kept fault tried,
 * and `Passes`. */
export function asUnchanged(lines: string[]): void {
  assert.equal(lines[0], `${GUARD} — checks the rule lock-3:`, lines.join("\n"));
  assert.deepEqual(lines.slice(3, 5), ["  Approval: approved", NOT_RUN_AGAIN], lines.join("\n"));
  for (const opening of [
    "  Cases, without the code:",
    "  Translations against each other:",
    "  On the model:",
    "  Proofs:",
    "  Check record:",
    "  Kept fault",
    "  Forbidden case",
  ]) {
    assert.ok(!lines.some((line) => line.startsWith(opening)), `no ${JSON.stringify(opening)} line:\n${lines.join("\n")}`);
  }
  noCodeChanged(lines);
  assert.deepEqual(lines.slice(-2), [FAULTS_NOT_RUN_AGAIN, "  Passes"], lines.join("\n"));
}

/** Whether `line` tells the kept fault `grants-twice` tried: caught,
 * or not caught, and not `not tried`. */
export function triedLine(line: string): boolean {
  return line.startsWith("  Kept fault grants-twice: caught ") || line.startsWith("  Kept fault grants-twice: not caught — ");
}

/** The block tries the kept fault: a `Kept fault` line that says it
 * was caught or not caught, and no line in place of the kept faults'
 * (guards-63). */
export function faultTried(lines: string[]): void {
  assert.ok(lines.some(triedLine), `the kept fault is tried:\n${lines.join("\n")}`);
  assert.ok(!lines.includes(FAULTS_NOT_RUN_AGAIN), lines.join("\n"));
}

/** The block is that of a guard whose code changed and still passes:
 * the line in place of the four, the kept fault tried and no line that
 * the code changed. The record holds the digests of the code and of the
 * kept faults' inputs as they then stand, the code's another than
 * `before`. */
export function passesOnNewCode(dir: string, lines: string[], before: Recorded | null): void {
  assert.deepEqual(lines.slice(3, 6), ["  Approval: approved", RECORD_WRITTEN, NOT_RUN_AGAIN], lines.join("\n"));
  assert.ok(!lines.some((one) => one.startsWith("  Cases, without the code:")), lines.join("\n"));
  faultTried(lines);
  noCodeChanged(lines);
  assert.equal(lines.at(-1), "  Passes", lines.join("\n"));
  const after = recordOf(dir);
  assert.equal(after?.code?.sha256, mapDigest(codeMap(dir, declaredCode(dir))), "the code digest is that of the changed code");
  assert.notEqual(after?.code?.sha256, before?.code?.sha256, "taken anew");
  assert.equal(after?.faults?.sha256, faultsOf(dir), "the faults digest taken anew");
  assert.deepEqual(after?.model, before?.model, "the model part as it was");
}

/** A comment added to a JavaScript file's text. */
export function commentedJs(text: string): string {
  return `${text}// A comment.\n`;
}

/** Translation b with a comment line added. */
export const COMMENTED_B = swap(TRANSLATION_B, "EXTENDS Declaration\n", "EXTENDS Declaration\n\\* A comment.\n");

/** Translation b refusing a take by a user who waits, as the code and
 * translation a do not: the translations differ. */
export const DIFFERING_B = TRANSLATION_B.replace("e.who # Holder(s)", "e.who # Holder(s) /\\ e.who \\notin Waiting(s)");

export const INCOMPLETE_B = swap(PROOF_B, "THEOREM AgreementProved == Agrees", "THEOREM AgreementShown == Agrees");
export const REFUSED_B = `  Proofs: not accepted — ${PROOF_B_FILE}: it holds no theorem AgreementProved, which proves Agrees`;
export const CHANGED_ITEM = swap(SPEC, "who comes first", "who stands first");

// Change a file just after a real read, independent of how fast TLC runs.
// For the restore case put the good proof in place when the loader
// inspects the proof folder, then restore the bad one after the read.
export async function editAfterRead(dir: string, path: string, replacement: string, args: string[], { restore = false, trigger = PROOF_B_FILE } = {}) {
  const preload = join(dir, "edit.cjs");
  write(dir, "edit.cjs", `
const fs = require("node:fs");
// On Windows Git can spell the project root differently from Node's
// temp folder. Match the same file during both inspection and reading.
const trigger = fs.realpathSync.native(${JSON.stringify(join(dir, trigger))});
const isTrigger = file => {
  try { return typeof file === "string" && fs.realpathSync.native(file) === trigger; }
  catch { return false; } // Leave missing paths to the original stat.
};
let ready = ${!restore};
const stat = fs.statSync;
fs.statSync = function (file, ...args) {
  if (!ready && isTrigger(file)) {
    fs.writeFileSync(file, ${JSON.stringify(PROOF_B)});
    ready = true;
  }
  return stat(file, ...args);
};
const original = fs.readFileSync;
fs.readFileSync = function (file, ...args) {
  const contents = original(file, ...args);
  if (ready && isTrigger(file)) {
    fs.readFileSync = original;
    require("node:module").syncBuiltinESMExports();
    fs.writeFileSync(${JSON.stringify(join(dir, path))}, ${JSON.stringify(replacement)});
  }
  return contents;
};
require("node:module").syncBuiltinESMExports();
`);
  const before = filesOf(dir, { records: false });
  const ran = await spex(dir, ["verify", ...args], { node: ["--require", preload] });
  assert.equal(ran.stderr, "", ran.stdout);
  assert.equal(read(dir, path), replacement, "the edit ran");
  const after = filesOf(dir, { records: false });
  assert.deepEqual(after, { ...before, [path]: after[path] }, "only the timed edit and check record can differ");
  return { ...ran, lines: block(ran.stdout) };
}
