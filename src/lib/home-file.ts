// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The home file's encoding and its instances (storage-2, DR-127,
// DR-165): `home.yaml` names this device, the origin the home was
// created with, the instances earlier versions signed in to with their
// accounts, the personal records folder's name, and each working folder
// paired with its spex repository's key. This module reads and checks
// the file; it adds, changes and removes no instance (DR-272), and the
// pairings are the app's, which checks them where it reads them. A
// caller changes the file in one step — read, changed and written under
// the file's lock — so what one wrote another sees at its next read.

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import {
  closed, isObject, isText, isUuid, knownFormat, need, readVersioned, StorageFormatError, withFileLock, writePrivateLockedBytes,
} from "./files.js";
import { CLIENT_ID } from "./git-host.js";
import { canonicalOrigin, hostUrlFor, instanceFolder, instanceSegmentOf, OriginRefused } from "./instance.js";
import { words } from "./words.js";

export { CLIENT_ID };

export const HOME_FILE = "home.yaml";
const GROUP_NAME = /^[a-z0-9][a-z0-9-]*$/;

export interface HomeAccount { id: string; login: string; displayName: string | null }
/** An instance an earlier version signed in to (DR-127, DR-272), by its
 * canonical origin: its client, the account it signed in as, whether it was
 * signed out since, and the display name and Git address last reported. */
export interface HomeInstance { origin: string; clientId: typeof CLIENT_ID; account?: HomeAccount; signedOut?: boolean; displayName?: string; gitOrigin?: string }
export interface HomeFolder { path: string; repository: string; aliases?: string[] }
export interface HomeFile {
  format: 2 | 3;
  device: string;
  /** The origin the home was created with: the default instance while
   * no instance is listed. */
  origin: string;
  /** The instances earlier versions signed in to, kept as read; the
   * first is the default instance. */
  instances: HomeInstance[];
  own: string;
  folders: HomeFolder[];
}

/** Lowercase kebab-case: runs of anything else become one hyphen. */
export function kebab(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** This device's user name as a personal records folder name (storage-2). */
export function defaultOwnName(env: NodeJS.ProcessEnv = process.env): string {
  let name = "";
  try { name = userInfo().username; } catch { name = env.USER ?? env.USERNAME ?? ""; }
  return kebab(name) || "me";
}

/** Whether a name may stand as the personal records folder under `workspace/`. */
export function isGroupName(value: string): boolean {
  return GROUP_NAME.test(value);
}

export const invalidHome = (): string => words().invalidHome();

/** A URL shown in a diagnostic: any user info it carries, which may hold
 * a secret, stands as `…`. */
function shownUrl(url: string): string {
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/?#]*@/i, "$1…@");
}

/** The reason a URL stands as no instance's canonical origin (DR-127). */
export function notAnOrigin(url: string): string {
  return words().notAnOrigin(shownUrl(url));
}

/** Whether a value is an instance's origin as it is recorded: canonical. */
function isOrigin(value: unknown): value is string {
  if (!isText(value)) return false;
  try { return canonicalOrigin(value) === value; } catch { return false; }
}

/** The reported Git endpoint can include a path but never credentials. */
function isGitAddress(value: unknown): value is string {
  if (typeof value !== "string" || !/^https?:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(value) || /[\s\x00-\x1f\x7f?#]/.test(value)) return false;
  const url = URL.parse(value);
  return url !== null && !url.username && !url.password;
}

/** Format 3 adds the saved Git address. Format 1 still requires the
 * instances migration (storage-2). */
function homeFormat(value: Record<string, unknown>, file: string): void {
  need(value.format !== 1, file, words().homeBeforeInstances());
  knownFormat(value, file, [2, 3]);
}

function parseAccount(value: unknown, file: string): void {
  closed(value, ["id", "login", "displayName"], [], file);
  need(isText(value.id) && isText(value.login) && (value.displayName === null || typeof value.displayName === "string"), file, invalidHome());
}

/** A check of the pairings a host reads, after every other field. */
export type FoldersCheck = (folders: readonly unknown[], file: string) => void;

/**
 * `home.yaml`'s value checked field by field (storage-2): its format,
 * device, origin, the personal records folder's name and every instance's entry —
 * one per origin, and no two origins at one folder — and the pairings a
 * list, each entry checked by `checkFolders` where the host supplies it.
 * A malformed or unknown file is refused, never guessed at.
 */
export function parseHomeFile(value: unknown, file: string, checkFolders?: FoldersCheck): HomeFile {
  need(isObject(value), file, invalidHome());
  homeFormat(value, file);
  closed(value, ["format", "device", "origin", "instances", "own", "folders"], [], file);
  need(isUuid(value.device) && typeof value.own === "string" && GROUP_NAME.test(value.own) &&
    Array.isArray(value.instances) && Array.isArray(value.folders) && isText(value.origin), file, invalidHome());
  need(isOrigin(value.origin), file, notAnOrigin(value.origin));
  const folders = new Map<string, string>();
  for (const instance of value.instances) {
    closed(instance, ["origin", "clientId", "account"],
      value.format === 3 ? ["signedOut", "displayName", "gitOrigin"] : ["signedOut", "displayName"], file);
    need(isText(instance.origin) && instance.clientId === CLIENT_ID &&
      (instance.gitOrigin === undefined || isGitAddress(instance.gitOrigin)) &&
      (instance.signedOut === undefined || typeof instance.signedOut === "boolean") &&
      (instance.displayName === undefined || typeof instance.displayName === "string"), file, invalidHome());
    need(isOrigin(instance.origin), file, notAnOrigin(instance.origin));
    parseAccount(instance.account, file);
    // One entry per origin, and no two origins at one folder (DR-127).
    const folder = instanceFolder(instance.origin);
    const first = folders.get(folder);
    need(first === undefined, file, words().instancesShareFolder(first ?? "", instance.origin, folder));
    folders.set(folder, instance.origin);
  }
  checkFolders?.(value.folders, file);
  return value as unknown as HomeFile;
}

/** `home.yaml`'s value from its text; text that will not read is
 * refused as a storage diagnostic of the file. */
export function parseHomeText(text: string, file: string, checkFolders?: FoldersCheck): HomeFile {
  let value: unknown;
  try { value = parseYaml(text); }
  catch (error) { throw new StorageFormatError(file, (error as Error).message); }
  return parseHomeFile(value, file, checkFolders);
}

/** A new home, not yet written: a fresh device id unless one is
 * supplied, the origin the environment names, no instance signed in
 * to, and this device's user name for its personal records folder. A URL the
 * environment names that is no instance's origin is refused as a
 * storage diagnostic of `file`. */
export function newHomeFile(file: string, options: { own?: string; env?: NodeJS.ProcessEnv; device?: string } = {}): HomeFile {
  const own = options.own ?? defaultOwnName(options.env);
  let origin: string;
  try { origin = hostUrlFor(options.env); }
  catch (error) {
    if (!(error instanceof OriginRefused)) throw error;
    throw new StorageFormatError(file, notAnOrigin((options.env ?? process.env).SPEX_HOST_URL?.trim() ?? ""));
  }
  return { format: 2, device: options.device ?? randomUUID(), origin, instances: [], own, folders: [] };
}

// -- instances (DR-127) ------------------------------------------------------

/** The listed entry at an origin in any spelling; -1 where none, or
 * where the value is no origin. */
function indexOf(home: HomeFile, origin: string): number {
  let canonical: string;
  try { canonical = canonicalOrigin(origin); } catch { return -1; }
  return home.instances.findIndex((entry) => entry.origin === canonical);
}

/** The default instance: the first listed, else the origin the home
 * was created with. */
export function defaultInstanceOf(home: HomeFile): HomeInstance {
  const first = home.instances[0];
  return first ? structuredClone(first) : { origin: home.origin, clientId: CLIENT_ID };
}

/** The listed instance at an origin, in any spelling of it. */
export function instanceAt(home: HomeFile, origin: string): HomeInstance | undefined {
  const index = indexOf(home, origin);
  return index < 0 ? undefined : structuredClone(home.instances[index]);
}

/** The instance whose folder under `workspace/` is `folder`: a listed
 * one, else the origin the home was created with. */
export function instanceByFolder(home: HomeFile, folder: string): HomeInstance | undefined {
  const listed = home.instances.find((entry) => instanceFolder(entry.origin) === folder);
  if (listed) return structuredClone(listed);
  return instanceFolder(home.origin) === folder ? { origin: home.origin, clientId: CLIENT_ID } : undefined;
}

/** The instance whose folder a key lies in; none for a key outside
 * every instance's folder. */
export function instanceOfKey(home: HomeFile, key: string): HomeInstance | undefined {
  const folder = instanceSegmentOf(key);
  return folder === null ? undefined : instanceByFolder(home, folder);
}

/** The account at an instance while it is signed in there; the
 * default instance where no origin is named. */
export function accountAt(home: HomeFile, origin?: string): HomeAccount | null {
  const index = indexOf(home, origin ?? defaultInstanceOf(home).origin);
  const entry = index < 0 ? undefined : home.instances[index];
  return entry?.account && entry.signedOut !== true ? structuredClone(entry.account) : null;
}

// -- one step ----------------------------------------------------------------

/** The path of a home's file. */
export function homeFilePath(root: string): string {
  return join(root, HOME_FILE);
}

/** A home's file as it stands, checked; null where none stands. */
export function readHomeFile(root: string, checkFolders?: FoldersCheck): HomeFile | null {
  const file = homeFilePath(root);
  const { bytes } = readVersioned(file);
  return bytes === null ? null : parseHomeText(bytes.toString("utf8"), file, checkFolders);
}

/**
 * Change a home's file in one step (storage-2, DR-111): under the file's
 * lock (storage-69), read as it stands — a new home where none does —
 * changed, checked whole and written, so changes of several processes all
 * land. An editor takes no lock: a file it changed meanwhile makes the
 * write a `VersionConflictError`. A lock another process keeps makes it a
 * `FileBusyError`. Nothing is written either way, nor where the change
 * returns null. Returns the file as it then stands.
 */
export function updateHomeFile(
  root: string,
  change: (home: HomeFile) => HomeFile | null,
  options: { env?: NodeJS.ProcessEnv; checkFolders?: FoldersCheck } = {},
): HomeFile {
  const file = homeFilePath(root);
  // The lock stands beside the file, in the home's folder. A setting that
  // names no origin makes no folder.
  if (!existsSync(root)) newHomeFile(file, { env: options.env });
  mkdirSync(root, { recursive: true, mode: 0o700 });
  return withFileLock(file, (assertHeld) => {
    const { bytes, version } = readVersioned(file);
    const current = bytes === null ? newHomeFile(file, { env: options.env }) : parseHomeText(bytes.toString("utf8"), file, options.checkFolders);
    const next = change(structuredClone(current));
    if (next === null) return current;
    parseHomeFile(next, file, options.checkFolders);
    writePrivateLockedBytes(file, stringifyYaml(next), assertHeld, version);
    return next;
  });
}
