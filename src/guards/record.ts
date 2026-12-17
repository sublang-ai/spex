// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-62, guards-75, guards-76), DR-260: the check
 * record. `guards/<guard>/checked.json` holds what the tools last
 * established of a guard, by the content they read: the digest of its
 * model files with the versions of Spex, TLC and the proof system that
 * checked and proved them, and the digest of the code its rule depends
 * on. It holds no time, machine, revision or path, so two runs that
 * find the same write the same bytes. A run reads it to find what a
 * change since it touches, and writes the record that is true of the
 * guard as it stands, only where its bytes change.
 */

import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inside, leftOut } from "./copy.js";
import type { Binding } from "./files.js";
import { ofCodePath } from "./head.js";
import { GuardError, byText, mapping, showData } from "./types.js";

// Bump when earlier model checks or proofs no longer establish what
// this verifier requires, even if the fields are unchanged (DR-260).
const CHECK_RECORD_FORMAT = 1;

/** The record's `model` part (guards-75). */
export type ModelPart = { proofs: string; sha256: string; spex: string; tlc: string };

/** The record's `code` part (guards-75). */
export type CodePart = { sha256: string };

/** A check record: either part may be absent. */
export type CheckRecord = { model?: ModelPart; code?: CodePart };

/** A guard's check record as a run read it: the record, null where
 * there is none or it cannot be read, and why it cannot be read. */
export type RecordRead = { record: CheckRecord | null; unreadable: string | null };

/** What a run did to a guard's check record (guards-76): wrote it,
 * removed it, could not write or remove it, or left it as it was. */
export type RecordWrite = { kind: "written" } | { kind: "removed" } | { kind: "not written"; cause: string } | null;

/** Where a guard's check record is, relative to the root. */
export function recordPath(guard: string): string {
  return `guards/${guard}/checked.json`;
}

function abs(root: string, path: string): string {
  return join(root, ...path.split("/"));
}

/** The SHA-256, in lowercase hex, of `bytes`. */
function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** A map's JSON with its keys sorted and no white space. */
function canonical(map: ReadonlyMap<string, string>): string {
  const sorted: Record<string, string> = {};
  for (const key of [...map.keys()].sort(byText)) sorted[key] = map.get(key) as string;
  return JSON.stringify(sorted);
}

/** The digest of a map from label to digest: the SHA-256 of the UTF-8
 * bytes of its JSON, keys sorted and no white space (guards-75). */
export function mapDigest(map: ReadonlyMap<string, string>): string {
  return sha256(Buffer.from(canonical(map), "utf8"));
}

/** The record's text: keys sorted, an indent of two spaces, a newline
 * at its end (guards-75). */
export function recordText(record: CheckRecord): string {
  const data: Record<string, unknown> = {};
  if (record.code !== undefined) data.code = { sha256: record.code.sha256 };
  data.format = CHECK_RECORD_FORMAT;
  if (record.model !== undefined) {
    const { proofs, sha256: digest, spex, tlc } = record.model;
    data.model = { proofs, sha256: digest, spex, tlc };
  }
  return `${JSON.stringify(data, null, 2)}\n`;
}

const DIGEST = /^[0-9a-f]{64}$/;

function digestOf(part: Record<string, unknown>, key: string): string {
  const value = part[key];
  if (typeof value !== "string" || !DIGEST.test(value)) {
    throw new GuardError(`'${key}' holds ${showData(value)}, not a SHA-256 digest in lowercase hex`);
  }
  return value;
}

function versionOf(part: Record<string, unknown>, key: string): string {
  const value = part[key];
  if (typeof value !== "string" || value === "") throw new GuardError(`'${key}' holds ${showData(value)}, not a version`);
  return value;
}

/** Read a record's text (guards-75). Throws a GuardError saying why
 * it cannot be read. */
export function parseRecord(text: string): CheckRecord {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new GuardError("not readable as JSON");
  }
  const top = mapping(data, ["code", "format", "model"]);
  if (top.format !== CHECK_RECORD_FORMAT) throw new GuardError(`format must be ${CHECK_RECORD_FORMAT}`);
  const record: CheckRecord = {};
  if (top.code !== undefined) {
    const code = mapping(top.code, ["sha256"]);
    record.code = { sha256: digestOf(code, "sha256") };
  }
  if (top.model !== undefined) {
    const model = mapping(top.model, ["proofs", "sha256", "spex", "tlc"]);
    record.model = { proofs: versionOf(model, "proofs"), sha256: digestOf(model, "sha256"), spex: versionOf(model, "spex"), tlc: versionOf(model, "tlc") };
  }
  return record;
}

/** Whether something stands at `path`, a link to nothing among them. */
function stands(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Why what stands at `path` is not a file to read or write in place:
 * a link, or anything but a regular file; null for a regular file. */
function notAFile(path: string): string | null {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) return "a link, not a file";
  return stat.isFile() ? null : "not a file";
}

/**
 * Read a guard's check record (guards-62): none where no file stands
 * there; one that cannot be read, a folder among them, counts as none,
 * with why. Writes nothing.
 */
export function readRecord(root: string, guard: string): RecordRead {
  const file = abs(root, recordPath(guard));
  if (!stands(file)) return { record: null, unreadable: null };
  // A link is not read through: a record is the file at its path.
  const unfit = notAFile(file);
  if (unfit !== null) return { record: null, unreadable: unfit };
  try {
    return { record: parseRecord(readFileSync(file, "utf8")), unreadable: null };
  } catch (error) {
    return { record: null, unreadable: error instanceof Error ? error.message : String(error) };
  }
}

/** A failed file operation during a model read, as distinct from a
 * programming error such as an invalid argument to a Node API. */
export function isFileError(error: unknown): boolean {
  const failure = error as NodeJS.ErrnoException | null;
  return typeof failure?.syscall === "string" && typeof failure.code === "string";
}

/**
 * The digest of a guard's model files (guards-75): its inputs, each
 * under `item <id>` as the approval record takes it, its guard file,
 * its binding's declaration, and each file of its `translations/` and
 * `proofs/` folders, each by its bytes. Null where one of them cannot
 * be read: the part compared with it then does not hold.
 */
export function modelDigest(root: string, guard: { folder: string; binding: { folder: string }; inputs: Readonly<Record<string, string>> }): string | null {
  try {
    const map = new Map<string, string>(Object.entries(guard.inputs));
    map.set("guard.yaml", sha256(readFileSync(abs(root, `${guard.folder}/guard.yaml`))));
    map.set("binding.yaml", sha256(readFileSync(abs(root, `${guard.binding.folder}/binding.yaml`))));
    for (const folder of ["translations", "proofs"]) {
      const at = abs(root, `${guard.folder}/${folder}`);
      if (lstatSync(at, { throwIfNoEntry: false }) === undefined) continue;
      for (const name of readdirSync(at).sort(byText)) {
        if (leftOut(name)) continue;
        map.set(`${folder}/${name}`, sha256(readFileSync(join(at, name))));
      }
    }
    return mapDigest(map);
  } catch (error) {
    if (!isFileError(error)) throw error;
    return null;
  }
}

/** Every file under `path` as a copy reads it (guards-12): links
 * followed, `node_modules`, `.git` and `.DS_Store` left out; an entry
 * that leads out of the project or links back into a folder that
 * holds it throws. An entry a link leads to under `guards/` is no code
 * (guards-3) and is left out, so that no check record, which a run
 * writes after taking the digest, is ever part of it. */
function walk(root: string, base: string, guards: string, path: string, found: Set<string>, held: readonly string[] = []): void {
  const from = abs(root, path);
  const stat = statSync(from);
  const real = realpathSync.native(from);
  if (!inside(base, real)) throw new Error(`${path} leads out of the project`);
  if (inside(guards, real)) return;
  if (stat.isDirectory()) {
    if (held.includes(real)) throw new Error(`${path} links back to a folder that holds it`);
    for (const name of readdirSync(from).sort(byText)) {
      if (!leftOut(name)) walk(root, base, guards, `${path}/${name}`, found, [...held, real]);
    }
  } else if (stat.isFile()) found.add(path);
}

/** Collect the same paths for the project and its validation copy.
 * Classify them in the project, before links become ordinary files
 * in the copy. A path under a code folder can itself link to a probe. */
export function codeInputs(root: string, binding: Binding) {
  const map = new Map<string, string>();
  return {
    exclude: realpathSync.native(abs(root, "guards")),
    add(path: string, bytes?: Buffer): void {
      // The binding's separate copy adds no path to the code digest,
      // even when its folder is a link into a declared source tree.
      if (path.startsWith(`${binding.folder}/`)) return;
      if (!ofCodePath(root, binding, path)) return;
      map.set(path, sha256(bytes ?? readFileSync(abs(root, path))));
    },
    digest: () => mapDigest(map),
  };
}

/**
 * The digest of the code the rule depends on (guards-75): each file of
 * it, among the files a run copies, by its path from the root, by the
 * bytes of the file it is read as, through links. Null where it cannot
 * be read.
 */
export function codeDigest(root: string, binding: Binding): string | null {
  try {
    const base = realpathSync.native(root);
    const code = codeInputs(root, binding);
    const files = new Set<string>();
    for (const path of binding.files) walk(root, base, code.exclude, path, files);
    for (const path of [...files].sort(byText)) code.add(path);
    return code.digest();
  } catch {
    return null;
  }
}

/**
 * Write a guard's check record as `record` says (guards-76): the file
 * written only where its bytes then change; with neither part, no file
 * is written and one that `read` could read and that held a part is
 * removed. What the system says where it cannot be written or removed
 * is told, and changes nothing else.
 */
export function writeRecord(root: string, guard: string, record: CheckRecord, read: RecordRead): RecordWrite {
  const path = recordPath(guard);
  const file = abs(root, path);
  const said = (error: unknown): RecordWrite => ({
    kind: "not written",
    cause: `${path}: ${error instanceof Error ? error.message : String(error)}`,
  });
  if (record.model === undefined && record.code === undefined) {
    const held = read.record !== null && (read.record.model !== undefined || read.record.code !== undefined);
    if (!held || !stands(file)) return null;
    try {
      rmSync(file);
      return { kind: "removed" };
    } catch (error) {
      return said(error);
    }
  }
  const text = recordText(record);
  try {
    if (stands(file) && notAFile(file) === null && readFileSync(file, "utf8") === text) return null;
  } catch {
    // Not there, or not a file: written below, or told why not.
  }
  try {
    // Nothing is written through a link: the link is removed and the
    // record written as a file in its place (guards-28).
    if (stands(file) && lstatSync(file).isSymbolicLink()) rmSync(file);
    writeFileSync(file, text);
    return { kind: "written" };
  } catch (error) {
    return said(error);
  }
}
