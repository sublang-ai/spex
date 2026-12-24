// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The primitives every Spex-owned file shares: closed
// encodings checked field by field, atomic same-directory replacement —
// plain, or under the version the writer read (DR-111) — the one
// storage fault a reader reports, and which of a clone's paths may leave
// the device. Their words are the host's (words.ts).

import { createHash, randomUUID } from "node:crypto";
import { closeSync, fchmodSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync, type Stats } from "node:fs";
import { hostname, uptime } from "node:os";
import { readOwnerAndDacl } from "@openclaw/fs-safe/permissions";
import { createDirectorySync, createFileSync, assertNoSymlinkParentsSync } from "@openclaw/fs-safe/advanced";
import { acquireFileLockSync, type FileLockSyncHandle } from "@openclaw/fs-safe/file-lock";
import { dirname, isAbsolute, join, parse, posix, resolve, win32 } from "node:path";
import { words } from "./words.js";

/** A canonical lowercase UUID. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A list a language punctuates its own way. */
export const listed = (names: readonly string[]): string => names.join(words().listSeparator());

export class StorageFormatError extends Error {
  constructor(readonly file: string, readonly reason: string) {
    super(words().storageFault(file, reason));
    this.name = "StorageFormatError";
  }
}

// Windows access rights that let a principal change an entry, by their
// Win32 names. File and directory rights share these bits: adding a file
// or subdirectory is writing or appending data.
const FILE_WRITE_DATA = 0x0000_0002;
const FILE_APPEND_DATA = 0x0000_0004;
const FILE_WRITE_EA = 0x0000_0010;
const FILE_DELETE_CHILD = 0x0000_0040;
const FILE_WRITE_ATTRIBUTES = 0x0000_0100;
const DELETE = 0x0001_0000;
const WRITE_DAC = 0x0004_0000;
const WRITE_OWNER = 0x0008_0000;
const MAXIMUM_ALLOWED = 0x0200_0000;
const GENERIC_ALL = 0x1000_0000;
const GENERIC_WRITE = 0x4000_0000;

/** Rights a grant may not give another principal over a private entry
 * (storage-57). Read, execute and synchronize grants hold none of them. */
const CHANGE_RIGHTS = FILE_WRITE_DATA | FILE_APPEND_DATA | FILE_WRITE_EA | FILE_DELETE_CHILD |
  FILE_WRITE_ATTRIBUTES | DELETE | WRITE_DAC | WRITE_OWNER | MAXIMUM_ALLOWED | GENERIC_ALL | GENERIC_WRITE;

/** Spex's private-storage check (storage-57) over facts inspected by
 * fs-safe, applied only where an entry's integrity is relied on — the
 * root lease, a clone's lease before a move, and upload staging. POSIX admits the current user's entry with no group or
 * other bit. Windows admits an entry the current user, LocalSystem or
 * built-in Administrators own, as root is on POSIX, whose descriptor
 * grants no other principal a right to change it; a read grant another
 * tool added, such as the Codex sandbox's, is admitted (DR-223). */
export function hasPrivatePermissions(file: string, stat: Pick<Stats, "mode" | "uid">): boolean {
  if (process.platform !== "win32") return (stat.mode & 0o077) === 0 &&
    (typeof process.getuid !== "function" || stat.uid === process.getuid());
  const facts = readOwnerAndDacl(file);
  if (facts.status !== "supported" || !facts.complete || !facts.daclPresent || facts.unsupportedAceTypes.length) return false;
  const trusted = new Set([facts.currentUserSid, "s-1-5-18", "s-1-5-32-544"]);
  return trusted.has(facts.ownerSid) && facts.aces.every(ace =>
    ace.aceType === "deny" || (ace.mask & CHANGE_RIGHTS) === 0 || trusted.has(ace.sid));
}

/** Create a Windows state root privately from its first appearance; an
 * existing root is admitted whatever its permissions, as on POSIX
 * (storage-57, DR-223). */
export async function prepareWindowsStorageDirectory(directory: string): Promise<void> {
  if (process.platform === "win32") makePrivateDirectory(directory);
}

/** Make a folder owner-only where none stands — on Windows through
 * fs-safe's protected creator, each missing parent the same way — and
 * admit one that stands whatever its permissions, refusing only a link or
 * a non-directory (storage-57). */
export function makePrivateDirectory(directory: string): void {
  if (process.platform !== "win32") { mkdirSync(directory, { recursive: true, mode: 0o700 }); return; }
  assertNoSymlinkParentsSync({ rootDir: parse(directory).root, targetPath: directory, requireDirectories: true });
  const info = lstatSync(directory, { throwIfNoEntry: false });
  if (!info) {
    const parent = dirname(directory);
    if (!lstatSync(parent, { throwIfNoEntry: false })) makePrivateDirectory(parent);
    try { createDirectorySync(directory, { private: true }); }
    catch (error) { if (!["EEXIST", "already-exists"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error; }
  }
  const current = lstatSync(directory);
  if (current.isSymbolicLink() || !current.isDirectory()) throw new StorageFormatError(directory, "not a directory, or a link");
}

/** A directory reader never follows a linked root. Missing roots are
 * empty; a present non-directory is a storage diagnostic. */
export function assertPlainDirectory(file: string): void {
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (info && (info.isSymbolicLink() || !info.isDirectory())) {
    throw new StorageFormatError(file, "unsafe destination parent");
  }
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;
export const isTimestamp = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
/** A normalized absolute path on this device. */
export const isLocalPath = (value: unknown): value is string =>
  isText(value) && !value.includes("\0") && isAbsolute(value) && resolve(value) === value;
/** A recorded path keeps its source device's syntax; it never authorizes
 * execution. */
export const isRecordedPath = (value: unknown): value is string => isText(value) && !value.includes("\0") && (
  posix.isAbsolute(value) && posix.resolve(value) === value ||
  (/^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\")) && win32.isAbsolute(value) && win32.resolve(value) === value
);

export function need(condition: unknown, file: string, reason: string): asserts condition {
  if (!condition) throw new StorageFormatError(file, reason);
}

/** A closed object: the required fields present, nothing undeclared. */
export function closed(value: unknown, required: string[], optional: string[], file: string): asserts value is Record<string, unknown> {
  need(isObject(value), file, words().expectedObject());
  need(required.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => required.includes(key) || optional.includes(key)), file,
    words().expectedFields(listed(required), optional.length ? words().optionalFields(listed(optional)) : ""));
}

/** A reader refuses a layout version it does not know: one
 * format, or any of a list a reader reads. */
export function knownFormat(value: Record<string, unknown>, file: string, format: number | readonly number[] = 1): void {
  const formats: readonly unknown[] = typeof format === "number" ? [format] : format;
  need(formats.includes(value.format), file, words().unsupportedFormat(String(value.format)));
}

export function readJsonFile(file: string): unknown {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (error) { throw new StorageFormatError(file, (error as Error).message); }
}

// -- writes -------------------------------------------------------------------
//
// Every write is an atomic same-directory replacement through `publish`,
// a versioned one under the file's lock (storage-69).
// Its caller chooses two things, never inferred from a mode:
//
//   |                     | under a version (DR-111)   | under none            |
//   | ------------------- | -------------------------- | --------------------- |
//   | Spex-owned, private | writePrivateVersionedBytes | writeApplicationBytes |
//   | ordinary file       | writeVersionedBytes        | writeWorkingBytes     |
//
// A private file is created owner-only (storage-57); an ordinary one takes
// its folder's inherited permissions and keeps its mode (environments-49).
// No write checks the permissions of its folder or its file.

/** Atomic same-directory replacement of a Spex-owned file, created
 * owner-only and synced before and after the rename (storage-57). */
export function writeApplicationBytes(file: string, bytes: Buffer | string): void {
  publish(file, bytes, { privately: true });
}

export function writeApplicationFile(file: string, value: unknown): void { writeApplicationBytes(file, JSON.stringify(value)); }

export const sha256 = (bytes: Buffer | string): string => createHash("sha256").update(bytes).digest("hex");

// -- versioned writes (DR-111) ------------------------------------------------

/** A file's version: the SHA-256 of its exact bytes, or null where no
 * file stands. */
export type FileVersion = string | null;

/** A versioned write found its file changed since it was read: the
 * caller reads again and retries (DR-111). */
export class VersionConflictError extends Error {
  constructor(readonly file: string) {
    super(words().changedMeanwhile(file));
    this.name = "VersionConflictError";
  }
}

/** Another writer held a file's lock for longer than a writer waits, or
 * took it from this one (storage-69): nothing was changed. */
export class FileBusyError extends Error {
  readonly code = "file_busy";
  constructor(readonly file: string) {
    super(`Another Spex process is changing ${file} — nothing was changed; retry`);
    this.name = "FileBusyError";
  }
}

/** What stands at a path, for a WrongEntryError. */
export type EntryKind = "a file" | "a folder" | "a link" | "a link to a folder" | "a link to itself" | "neither a file nor a folder";

/** Something else stands where Spex keeps a file or a folder
 * (storage-73, environments-99). */
export class WrongEntryError extends Error {
  readonly code = "wrong_entry";
  constructor(readonly path: string, readonly kind: EntryKind, readonly needs: "file" | "folder", cause?: unknown) {
    super(`${path} is ${kind} where Spex needs a ${needs}: move it aside`, { cause });
    this.name = "WrongEntryError";
  }
}

/** A failed step's error as a WrongEntryError, where something other
 * than what Spex `needs` stands at `path`; else the error as it is. */
export function wrongEntry(path: string, needs: "file" | "folder", error?: unknown): unknown {
  let entry: Stats | undefined;
  try { entry = lstatSync(path, { throwIfNoEntry: false }); } catch { return error; }
  if (!entry || (needs === "file" ? entry.isFile() : entry.isDirectory())) return error;
  const kind = entry.isDirectory() ? "a folder" : entry.isFile() ? "a file" : entry.isSymbolicLink() ? "a link" : "neither a file nor a folder";
  return new WrongEntryError(path, kind, needs, error);
}

/** `wrongEntry` for a failed replacement or removal of a file: only a
 * folder there stops either. */
function folderInstead(file: string, error: unknown): unknown {
  const named = wrongEntry(file, "file", error);
  return named instanceof WrongEntryError && named.kind === "a folder" ? named : error;
}

/** Refuse what stands at a path Spex replaces, unless it is a file or a
 * link, which a replacement takes the place of. */
export function assertReplaceable(path: string): void {
  const other = wrongEntry(path, "file");
  if (other instanceof WrongEntryError && other.kind !== "a link") throw other;
}

/** Refuse, before a read, what stands at a path and is neither a file
 * nor a link leading to one or to nothing: some fail a read with text of
 * the system's, and a pipe would keep it waiting. */
export function assertReadable(path: string): void {
  assertReplaceable(path);
  let kind: EntryKind = "a link";
  try {
    const target = statSync(path);
    if (target.isFile()) return;
    if (target.isDirectory()) kind = "a link to a folder";
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ELOOP") kind = "a link to itself";
    else if (code !== "ENOTDIR") return;
  }
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw new WrongEntryError(path, kind, "file");
}

/** How long a writer waits for a file's lock (storage-69). */
const LOCK_WAIT_MS = 1000;
/** How long a lock stands where this machine cannot tell whether its
 * holder still runs (storage-69). */
const UNKNOWN_HOLDER_MS = 10 * 60_000;

/** Whether a file lock's holder has ended (storage-69): a process of this
 * machine that no longer runs or that took the lock before the machine
 * started, and any other holder after ten minutes. A running process of
 * this machine keeps its lock however long it holds it, since once
 * resumed it writes from what it read before. */
function lockEnded({ lockPath, payload }: { lockPath: string; payload: unknown }): boolean {
  const holder = isObject(payload) ? payload : {};
  const created = typeof holder.createdAt === "string" ? Date.parse(holder.createdAt) : Number.NaN;
  const made = Number.isFinite(created) ? created : lstatSync(lockPath, { throwIfNoEntry: false })?.mtimeMs;
  if (made === undefined) return false;
  const { host, pid } = holder;
  if (host !== hostname() || !Number.isSafeInteger(pid) || (pid as number) <= 0) return Date.now() - made > UNKNOWN_HOLDER_MS;
  if (made < Date.now() - uptime() * 1000) return true;
  // This process's own ID on a lock made before it started was an earlier
  // process's.
  if (pid === process.pid) return made < Date.now() - process.uptime() * 1000;
  try { process.kill(pid as number, 0); }
  catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH"; }
  return false;
}

/** Run one synchronous step under a file's lock, `<file>.lock` beside it
 * (storage-69), waiting for up to a second. The file's folder must stand.
 * The step calls `assertHeld` immediately before it replaces or removes
 * the file: a lock lost meanwhile ends it with nothing changed. A step
 * takes no lock on the same file again. */
export function withFileLock<T>(file: string, step: (assertHeld: () => void) => T): T {
  const deadline = performance.now() + LOCK_WAIT_MS;
  let lock: FileLockSyncHandle | undefined;
  while (!lock) {
    try {
      lock = acquireFileLockSync(file, {
        payload: () => ({ pid: process.pid, host: hostname(), createdAt: new Date().toISOString() }),
        timeoutMs: Math.max(0, deadline - performance.now()),
        // The step is brief: ask often enough to get a turn among many.
        retry: { minTimeout: 5, maxTimeout: 50, factor: 1.2, randomize: true },
        staleRecovery: "remove-if-unchanged",
        shouldReclaim: lockEnded,
        shouldRemoveStaleLock: lockEnded,
      });
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === "not-file") throw wrongEntry(`${file}.lock`, "file", error);
      if (code !== "file_lock_timeout" && code !== "file_lock_stale") throw error;
      // Another writer took over the same ended lock first: wait for it.
      if (code === "file_lock_timeout" || performance.now() >= deadline) throw new FileBusyError(file);
    }
  }
  const held = lock;
  try {
    return step(() => { if (!held.verifyStillHeld()) throw new FileBusyError(file); });
  } finally {
    held.release();
  }
}

/** A file's bytes with their version; null bytes where it is absent. An
 * entry that is neither a file nor a folder is refused before the read:
 * a pipe would keep it waiting. */
export function readVersioned(file: string): { bytes: Buffer | null; version: FileVersion } {
  const entry = statSync(file, { throwIfNoEntry: false });
  if (entry && !entry.isFile() && !entry.isDirectory()) {
    throw wrongEntry(file, "file") ?? new VersionConflictError(file);
  }
  let bytes: Buffer;
  try { bytes = readFileSync(file); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { bytes: null, version: null };
    throw error;
  }
  return { bytes, version: sha256(bytes) };
}

export const fileVersion = (file: string): FileVersion => readVersioned(file).version;

/** Atomic same-directory replacement under a version: the file is
 * checked at the instant before the rename, both under its lock
 * (storage-69), and the write refused as a conflict where it no longer
 * stands at `expected`, or as a FileBusyError where another writer keeps
 * the lock. No folder is made: a write whose folder is gone is refused as
 * a conflict. The temporary
 * file never outlives a refusal or a failure.
 *
 * This is an ordinary file of its folder (environments-49): it takes the
 * folder's inherited permissions, none of them checked, and is published
 * with `mode` exactly, else the mode the file holds, else `0644`, the
 * umask applying to none of it. A Spex-owned file the home keeps private
 * is written with `writePrivateVersionedBytes`. */
export function writeVersionedBytes(file: string, bytes: Buffer | string, expected: FileVersion, mode?: number): void {
  publish(file, bytes, { privately: false, expected, ...(mode !== undefined ? { mode } : {}) });
}

/** `writeVersionedBytes` for a Spex-owned file, created owner-only
 * (storage-57). */
export function writePrivateVersionedBytes(file: string, bytes: Buffer | string, expected: FileVersion): void {
  publish(file, bytes, { privately: true, expected });
}

/** Remove the file standing at `expected`, checked at the instant before
 * under its lock (storage-69), and refused as a conflict where it changed
 * or is gone. */
export function removeVersioned(file: string, expected: string): void {
  try {
    withFileLock(file, (assertHeld) => {
      if (fileVersion(file) !== expected) throw new VersionConflictError(file);
      assertHeld();
      unlinkSync(file);
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new VersionConflictError(file);
    throw folderInstead(file, error);
  }
}

/** Atomic replacement of a Spex-owned file, created owner-only, within a
 * step that holds the file's lock (`withFileLock`) and read the file
 * there; under `expected` too where given, which finds a change by an
 * editor taking no lock. */
export function writePrivateLockedBytes(file: string, bytes: Buffer | string, assertHeld: () => void, expected?: FileVersion): void {
  publish(file, bytes, { privately: true, assertHeld, ...(expected !== undefined ? { expected } : {}) });
}

/** Atomic same-directory replacement of an ordinary file of its folder,
 * under no version (environments-49): the mode as `writeVersionedBytes`
 * keeps it. No folder is made. */
export function writeWorkingBytes(file: string, bytes: Buffer | string): void {
  publish(file, bytes, { privately: false });
}

/** The mode of the regular file at `file`, or undefined where none stands. */
function heldMode(file: string): number | undefined {
  const info = lstatSync(file, { throwIfNoEntry: false });
  return info?.isFile() ? info.mode & 0o777 : undefined;
}

/** How `publish` writes a file. */
interface PublishOptions {
  /** Owner-only (storage-57), else an ordinary file of its folder. */
  privately: boolean;
  /** The version the writer read — `null` where it found no file — for
   * a versioned write; absent for a write under no version. */
  expected?: FileVersion;
  /** The lock's check, where the caller holds the file's lock already. */
  assertHeld?: () => void;
  /** An ordinary file's mode, else the mode it holds, else `0644`. */
  mode?: number;
}

/** The one replacement every write above makes: written beside the file,
 * synced, checked against `expected` where a version is given, renamed
 * into place and the folder synced where the platform can. The check and
 * the rename of a versioned write hold the file's lock (storage-69). */
function publish(file: string, bytes: Buffer | string, { privately, expected, assertHeld, mode }: PublishOptions): void {
  const versioned = expected !== undefined;
  const target = privately ? 0o600 : mode ?? heldMode(file) ?? 0o644;
  const temporary = `${file}.${randomUUID()}.tmp`;
  let fd: number;
  let owned: ReturnType<typeof createFileSync> | undefined;
  try {
    if (privately && process.platform === "win32") owned = createFileSync(temporary, { private: true });
    fd = owned?.fd ?? openSync(temporary, "wx", target);
  }
  catch (error) {
    if (versioned && (error as NodeJS.ErrnoException).code === "ENOENT") throw new VersionConflictError(file);
    throw error;
  }
  try {
    try { writeFileSync(fd, bytes); fchmodSync(fd, target); fsyncSync(fd); } finally { if (owned) owned.close(); else closeSync(fd); }
    const replace = (held?: () => void): void => {
      if (versioned && fileVersion(file) !== expected) throw new VersionConflictError(file);
      held?.();
      renameSync(temporary, file);
    };
    if (versioned && !assertHeld) withFileLock(file, replace);
    else replace(assertHeld);
  } catch (error) {
    rmSync(temporary, { force: true });
    if (versioned && (error as NodeJS.ErrnoException).code === "ENOENT") throw new VersionConflictError(file);
    throw folderInstead(file, error);
  }
  // Directory handles are not supported by Windows; the file is still synced.
  if (process.platform !== "win32") {
    const dir = openSync(dirname(file), "r"); try { fsyncSync(dir); } finally { closeSync(dir); }
  }
}

/** Whether a path of a clone may leave the device: not one of the
 * catalog's ignored families. */
export const portable = (file: string): boolean =>
  !/^(\.spex\/|packages\/|skills\/|local\/|\.spex-uploads\/|\.spex-apply\.json$|\.lock|\.legacy-sessions\/)/.test(file) &&
  !/\.(hints|spex)\.json$|(?<!^spex)\.lock(?:\.|\/|$)|\.tmp$|\.bak(?:\.|$)|\.backup(?:\.|$)/.test(file);

/** Remove a file or a tree as `rmSync` with `recursive` and `force`
 * does, read-only files included, following no link: a link or Windows
 * junction goes itself, its target untouched (environments-7). On
 * Windows the Node the app's Electron ships refuses read-only files in
 * `rmSync` and empties a junction's target, so the tree is walked here
 * with `unlinkSync`, which clears a read-only mark, and `rmdirSync`. */
export function removeTree(path: string): void {
  if (process.platform !== "win32") rmSync(path, { recursive: true, force: true });
  else removeEntry(path);
}

/** A folder's rename refused because something holds a file or folder
 * beneath it open: Windows refuses to rename a folder while any handle
 * inside it stands — a watch, an open file, a process's working folder —
 * a rule no other platform has (moveFolder). */
export class FolderInUseError extends Error {
  readonly code: string | undefined;
  constructor(readonly path: string, cause: NodeJS.ErrnoException) {
    super(cause.message, { cause });
    this.name = "FolderInUseError";
    this.code = cause.code;
  }
}

/** Rename a folder as `renameSync` does; where Windows refuses it with
 * `EPERM` or `EBUSY`, which it answers while something holds a file or
 * folder beneath it open, the refusal is a FolderInUseError, which
 * holds on no other platform. */
export function moveFolder(from: string, to: string): void {
  try { renameSync(from, to); }
  catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (process.platform === "win32" && (code === "EPERM" || code === "EBUSY")) throw new FolderInUseError(from, error as NodeJS.ErrnoException);
    throw error;
  }
}

/** How often, and how far apart, a step a held folder refuses is tried
 * again (retryWhileInUse): counted in tries, not time, so an event loop
 * busy meanwhile spends none of them. */
export const IN_USE_RETRIES = 20;
export const IN_USE_RETRY_WAIT_MS = 50;

/** Run `attempt` — one step at its instant, which undoes what it did
 * before it throws — and run it again, whole, while a folder it renames
 * is held (FolderInUseError) or `again` takes its refusal for one worth
 * the same, up to IN_USE_RETRIES more times IN_USE_RETRY_WAIT_MS apart,
 * so what holds it briefly — a process finishing, a file being closed —
 * lets go; the last refusal then stands. The first try runs at once,
 * within its caller's step. */
export async function retryWhileInUse<T>(attempt: () => T | Promise<T>, again: (error: unknown) => boolean = () => false): Promise<T> {
  for (let retries = 0; ; retries += 1) {
    try { return await attempt(); }
    catch (error) {
      if (!(error instanceof FolderInUseError || again(error)) || retries >= IN_USE_RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, IN_USE_RETRY_WAIT_MS));
    }
  }
}

/** `removeTree` for garbage — a stage, or what a removal set aside —
 * whose failure is said on the console, never in place of the outcome
 * of the work that made it. */
export function discardTree(path: string, what: string): void {
  try { removeTree(path); }
  catch (error) { console.error(`spex: ${what} could not be removed at ${path}: ${error instanceof Error ? error.message : String(error)}`); }
}

/** Remove one entry beneath a Windows tree. An entry gone meanwhile
 * counts as removed. */
function removeEntry(path: string): void {
  const stat = gone(() => lstatSync(path));
  if (!stat) return;
  // A link or junction reads as a link, never as a folder.
  if (stat.isDirectory()) {
    for (const name of readdirSync(path)) removeEntry(join(path, name));
    gone(() => rmdirSync(path));
    return;
  }
  gone(() => unlinkSync(path));
}

/** Run a step on an entry, undefined where the entry is gone. */
function gone<T>(step: () => T): T | undefined {
  try { return step(); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; return undefined; }
}
