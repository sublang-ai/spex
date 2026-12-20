// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Exact whole-package resolutions (environments-3, DR-266).
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { Document, isMap, isSeq } from "yaml";
import { writeVersionedBytes, writeWorkingBytes, type FileVersion } from "../files.js";
import { canonicalOrigin } from "../instance.js";
import { FormatError, isPackageName, isSkillName, portablePathIssues, sha256Hex, type Issue, type ReleaseManifest } from "./format.js";
import { inventoryIssues } from "./release.js";
import { isInsidePath, requestsDigest } from "./requests.js";
import { isRequirement, isVersion } from "./semver.js";
import { readPackageYaml } from "./yaml.js";

export interface LockedFile { path: string; sha256: string; executable: boolean }
export type RegistrySourceLock = { registry: string; version: string; checksum: string };
export type PathSourceLock = { path: string; version: string; dependencies: Record<string, string> };
export type GitSourceLock = { git: string; commit: string; path?: string };
export type SourceLock = RegistrySourceLock | PathSourceLock | GitSourceLock;
export interface Resolution {
  source: SourceLock;
  requiredBy: string[];
  main: string[];
  files: LockedFile[];
}
export interface Lock { format: 2; requests: string; packages: Record<string, Resolution> }

export class LockError extends Error {
  readonly newerFormat?: number;
  constructor(readonly issues: Issue[], readonly incompatibleFormat?: unknown) {
    super(`spex.lock cannot be read: ${issues.map((issue) => issue.message).join("; ")}`);
    this.name = "LockError";
    if (typeof incompatibleFormat === "number" && incompatibleFormat > 2) this.newerFormat = incompatibleFormat;
  }
}
/** Only explicit update from reviewed format 2 requests may replace this lock. */
export class LegacyLockError extends LockError {
  readonly format = 1;
  constructor() {
    super([{ rule: "format", message: "spex.lock format 1 requires reviewed format 2 requests and an explicit update (through the IDE for its global environment); preserve this lock until resolution succeeds" }], 1);
    this.name = "LegacyLockError";
  }
}
export function isRegistrySource(source: SourceLock): source is RegistrySourceLock { return "registry" in source; }
export function isPathSource(source: SourceLock): source is PathSourceLock { return "path" in source && !("git" in source) && !("registry" in source); }
export function isGitSource(source: SourceLock): source is GitSourceLock { return "git" in source; }
export function resolutionVersion(resolution: Resolution): string | undefined { return isGitSource(resolution.source) ? undefined : resolution.source.version; }
const byteOrder = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));
const sortedKeys = (record: Record<string, unknown>): string[] => Object.keys(record).sort(byteOrder);
export function sourceValue(source: SourceLock): Record<string, unknown> {
  const issues: Issue[] = [];
  parseSource(source, "source", issues);
  if (issues.length > 0) throw new LockError(issues);
  if (isRegistrySource(source)) return { registry: source.registry, version: source.version, checksum: source.checksum };
  if (isGitSource(source)) return { git: source.git, commit: source.commit, ...(source.path !== undefined ? { path: source.path } : {}) };
  const dependencies: Record<string, string> = {};
  for (const name of sortedKeys(source.dependencies)) dependencies[name] = source.dependencies[name]!;
  return { path: source.path, version: source.version, dependencies };
}
/** Fixed field order and UTF-8 byte ordering; main retains manifest order. */
export function serializeLock(lock: Lock): string {
  if (lock.format !== 2) parseLockValue(lock);
  const packages: Record<string, unknown> = {};
  for (const name of sortedKeys(lock.packages)) {
    const resolution = lock.packages[name]!;
    packages[name] = {
      source: sourceValue(resolution.source),
      "required-by": [...resolution.requiredBy].sort(byteOrder),
      main: [...resolution.main],
      files: [...resolution.files].sort((a, b) => byteOrder(a.path, b.path)).map((file) => ({ path: file.path, sha256: file.sha256, executable: file.executable })),
    };
  }
  const value = { format: 2, requests: lock.requests, packages };
  parseLockValue(value);
  const doc = new Document(value);
  const node = doc.get("packages", true);
  if (isMap(node)) for (const item of node.items) {
    if (!isMap(item.value)) continue;
    const files = item.value.get("files", true);
    if (isSeq(files)) for (const file of files.items) if (isMap(file)) file.flow = true;
    for (const key of ["required-by", "main"]) {
      const list = item.value.get(key, true);
      if (isSeq(list)) list.flow = true;
    }
  }
  return doc.toString({ lineWidth: 0 });
}
function isPlainObject(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function closed(value: Record<string, unknown>, keys: string[], at: string, issues: Issue[]): void {
  for (const key of Object.keys(value)) if (!keys.includes(key)) issues.push({ path: at, rule: "field", message: `${at} has unknown field "${key}"` });
  for (const key of keys) if (!(key in value)) issues.push({ path: at, rule: "field", message: `${at} is missing ${key}` });
}
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isHex64 = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
function parseSource(raw: unknown, at: string, issues: Issue[]): SourceLock | undefined {
  const fail = (message: string, rule = "source"): undefined => { issues.push({ path: at, rule, message: `${at} ${message}` }); return undefined; };
  if (!isPlainObject(raw)) return fail("is not a source");
  if ("registry" in raw) {
    closed(raw, ["registry", "version", "checksum"], at, issues);
    if (typeof raw.registry !== "string" || !isVersion(raw.version) || !isHex64(raw.checksum)) return fail("is not {registry, version, checksum}");
    try { if (canonicalOrigin(raw.registry) !== raw.registry) return fail("registry is not a canonical origin", "registry"); }
    catch { return fail("registry is not a canonical origin", "registry"); }
    return { registry: raw.registry, version: raw.version, checksum: raw.checksum };
  }
  if ("git" in raw) {
    closed(raw, ["git", "commit", ...(raw.path !== undefined ? ["path"] : [])], at, issues);
    if (typeof raw.git !== "string" || raw.git.trim() === "" || typeof raw.commit !== "string" || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(raw.commit)
      || (raw.path !== undefined && (typeof raw.path !== "string" || !isInsidePath(raw.path)))) return fail("is not {git, exact commit, path?}");
    return { git: raw.git, commit: raw.commit, ...(typeof raw.path === "string" ? { path: raw.path } : {}) };
  }
  closed(raw, ["path", "version", "dependencies"], at, issues);
  if (typeof raw.path !== "string" || !isInsidePath(raw.path) || !isVersion(raw.version) || !isPlainObject(raw.dependencies)
    || !Object.entries(raw.dependencies).every(([name, requirement]) => isPackageName(name) && isRequirement(requirement))) return fail("is not {relative path, version, dependencies}");
  return { path: raw.path, version: raw.version, dependencies: { ...raw.dependencies } as Record<string, string> };
}
function isMainPath(path: string): boolean {
  if (path === "spec") return true;
  const [kind, id, extra] = path.split("/");
  return extra === undefined && typeof id === "string" && (kind === "applets"
    ? id !== "." && id !== ".." && portablePathIssues([`${id}/index.html`]).length === 0
    : (kind === "skills" || kind === "playbooks") && isSkillName(id));
}
/** Read only the format 2 wire schema, with no partial resolutions. */
export function parseLockValue(raw: unknown): Lock {
  const issues: Issue[] = [];
  if (!isPlainObject(raw)) throw new LockError([{ rule: "lock", message: "it is not a mapping" }]);
  if (raw.format === 1) throw new LegacyLockError();
  if (raw.format !== 2) throw new LockError([{ rule: "format", message: `spex.lock format ${JSON.stringify(raw.format ?? null)} is unsupported; require format 2` }], raw.format);
  closed(raw, ["format", "requests", "packages"], "spex.lock", issues);
  if (!isHex64(raw.requests)) issues.push({ rule: "requests", message: "requests is not a lowercase SHA-256 digest" });
  const packages: Record<string, Resolution> = {};
  if (!isPlainObject(raw.packages)) issues.push({ rule: "packages", message: "packages is not a mapping" });
  else for (const [name, value] of Object.entries(raw.packages)) {
    const at = `packages.${name}`;
    if (!isPackageName(name)) { issues.push({ path: at, rule: "name", message: `${at} is not a <org>/<pkg> name` }); continue; }
    if (!isPlainObject(value)) { issues.push({ path: at, rule: "resolution", message: `${at} is not a resolution` }); continue; }
    closed(value, ["source", "required-by", "main", "files"], at, issues);
    const source = parseSource(value.source, `${at}.source`, issues);
    const requiredBy = value["required-by"];
    if (!isStringArray(requiredBy) || requiredBy.some((parent) => !isPackageName(parent)) || new Set(requiredBy).size !== requiredBy.length
      || requiredBy.some((parent, index) => index > 0 && byteOrder(requiredBy[index - 1]!, parent) >= 0)) issues.push({ path: at, rule: "required-by", message: `${at}.required-by must be sorted distinct package names` });
    const main = value.main;
    if (!isStringArray(main) || main.length === 0 || main.some((path) => !isMainPath(path)) || new Set(main).size !== main.length) issues.push({ path: at, rule: "main", message: `${at}.main must be a nonempty list of distinct public paths` });
    const files: LockedFile[] = [];
    if (!Array.isArray(value.files)) issues.push({ path: at, rule: "files", message: `${at}.files is not a list` });
    else for (const file of value.files) {
      if (!isPlainObject(file)) { issues.push({ path: at, rule: "files", message: `${at}.files holds a non-file` }); continue; }
      closed(file, ["path", "sha256", "executable"], `${at}.files`, issues);
      if (typeof file.path !== "string" || !isHex64(file.sha256) || typeof file.executable !== "boolean") { issues.push({ path: at, rule: "files", message: `${at}.files holds an invalid {path, sha256, executable}` }); continue; }
      files.push({ path: file.path, sha256: file.sha256, executable: file.executable });
    }
    if (source && !isPathSource(source) && isStringArray(main)) {
      const problems = inventoryIssues(name.split("/")[1], main, files.map((file) => file.path));
      for (const problem of problems) issues.push({ ...problem, message: `${at}.files: ${problem.path}: ${problem.message}` });
    }
    if (source && isPathSource(source) && files.length !== 0) issues.push({ path: at, rule: "files", message: `${at}.files must be empty for a live path source` });
    if (source && !isPathSource(source) && !files.some((file) => file.path === "meta.yaml")) issues.push({ path: at, rule: "files", message: `${at}.files lacks meta.yaml` });
    if (source && isStringArray(requiredBy) && isStringArray(main)) packages[name] = { source, requiredBy: [...requiredBy], main: [...main], files };
  }
  for (const [name, resolution] of Object.entries(packages)) for (const parent of resolution.requiredBy) {
    if (!(parent in packages)) issues.push({ rule: "required-by", message: `${name}.required-by names absent package ${parent}` });
  }
  if (issues.length > 0) throw new LockError(issues);
  return { format: 2, requests: raw.requests as string, packages };
}
export function parseLock(text: string): Lock {
  const parsed = readPackageYaml(text);
  if (parsed.issue) throw new LockError([parsed.issue]);
  return parseLockValue(parsed.value);
}
export async function readLock(file: string): Promise<Lock | null> { return existsSync(file) ? parseLock(await readFile(file, "utf8")) : null; }
export async function writeLock(file: string, lock: Lock, expected?: FileVersion): Promise<string> {
  const text = serializeLock(lock);
  if (expected === undefined) writeWorkingBytes(file, text);
  else writeVersionedBytes(file, text, expected);
  return text;
}
const canonical = (value: unknown): string => JSON.stringify(value, (_key, inner: unknown) => isPlainObject(inner) ? Object.fromEntries(Object.keys(inner).sort().map((key) => [key, inner[key]])) : inner);
type FolderIssues = Record<number, { name: string; path: string; issues: Issue[] }>;
export type Staleness = { stale: false } | {
  stale: true;
  reasons: string[];
  legacyFolders?: string[];
  /** Invalid folders keyed by their position in reasons. */
  folderIssues?: FolderIssues;
};

/** A host must resolve again before using the locked entries. */
export class StaleLockError extends Error {
  constructor(readonly reasons: string[]) {
    super(`${reasons.join("; ")}; resolve again before using this environment`);
    this.name = "StaleLockError";
  }
}

/** Missing live folders are unavailable; changed declarations require resolution. */
export function lockStaleness(lock: Lock, requestsText: string | null, pathSources: (path: string) => ReleaseManifest | null): Staleness {
  const reasons: string[] = [];
  const legacyFolders: string[] = [];
  const folderIssues: FolderIssues = {};
  if (requestsText === null) reasons.push("spex.yaml is missing");
  else if (requestsDigest(requestsText) !== lock.requests) reasons.push("spex.yaml changed");
  for (const name of sortedKeys(lock.packages)) {
    const resolution = lock.packages[name]!;
    const source = resolution.source;
    if (!isPathSource(source)) continue;
    let manifest: ReleaseManifest | null;
    try { manifest = pathSources(source.path); }
    catch (error) {
      if (error instanceof FormatError && error.legacyRelease) legacyFolders.push(source.path);
      const issues = error instanceof FormatError ? error.issues : [{ rule: "read", message: (error as Error).message }];
      folderIssues[reasons.length] = { name, path: source.path, issues };
      const cause = issues.map(({ message }) => message).join("; ");
      reasons.push(`${name} changed in ${source.path}: its meta.yaml cannot be read: ${cause}`);
      continue;
    }
    if (manifest === null) continue;
    if (`${manifest.org}/${manifest.name}` !== name) reasons.push(`${name} changed in ${source.path}: it is now ${manifest.org}/${manifest.name}`);
    if (manifest.version !== source.version) reasons.push(`${name} changed in ${source.path}: version ${source.version} is now ${manifest.version}`);
    if (canonical(manifest.dependencies) !== canonical(source.dependencies)) reasons.push(`${name} changed in ${source.path}: the packages it needs`);
    if (canonical(manifest.main) !== canonical(resolution.main)) reasons.push(`${name} changed in ${source.path}: its main public paths`);
  }
  return reasons.length > 0 ? {
    stale: true, reasons,
    ...(legacyFolders.length ? { legacyFolders } : {}),
    ...(Object.keys(folderIssues).length ? { folderIssues } : {}),
  } : { stale: false };
}
export function lockDigest(lock: Lock): string { return sha256Hex(serializeLock(lock)); }
