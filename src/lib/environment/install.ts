// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Installing a locked environment (environments-7, DR-104, DR-165,
// DR-251): the lock's selected files, verified by digest into the store,
// are copied out of it, checked again, as ordinary writable files
// under `<root>/.spex/packages/<org>/<pkg>/` at their release paths, the
// environment's root holding `.spex/` with a `.gitignore` of `*`, so Git
// ignores the installed tree (environments-26). A registry
// package is fetched from the first of the registries asked that serves
// its release at the locked version and checksum (DR-168); the built-in
// spec package is served first from this device's seed where its files
// carry the lock's digests, whatever archive checksum the lock records. Where no seed and no registry serves the built-in,
// a host shipping no seed, as the command line, may leave it out as not
// installed, absent from the tree and its record, for the app's next use
// to install from its seed, while the rest installs; any other spec
// package nothing serves fails the install naming it. The new tree
// is complete before it replaces the old one; a failure leaves the last
// files in place. The swap happens only while the lock it installs still
// stands on disk at the version read and still matches `spex.yaml` and
// its path sources: an install overtaken meanwhile publishes nothing
// (DR-111). A path source copies nothing and is reported missing where
// the folder its path resolves to lacks it; the global environment's path source
// must hold only what its clone's sync carries, checked before anything
// is installed or linked; a stale lock installs
// nothing new.
// No code runs: what an install adds to the release files is the host's
// engine preparation where the host supplies an engine — the app's core
// gives each playbook artifact folder its engine links, a path source's
// in the working folder too, and bundles again a registry module bundled
// carrying its own engine, so every playbook runs on the app's engine. With no engine, as from the command line,
// nothing is prepared and nothing is linked (DR-165).

import { randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

import { seedServes } from "./builtins.js";
import { fileVersion, removeTree, VersionConflictError, writeApplicationFile, type FileVersion } from "../files.js";
import { canonicalOrigin, instanceFolder, parseOrigin } from "../instance.js";
import { BUILTIN_PACKAGE_NAME, excludeLiteral, writeExcludeBlock } from "./exports.js";
import { portablePathIssues, sha256Hex, type ReleaseManifest } from "./format.js";
import { checkRequestFolders, parseRequests } from "./requests.js";
import { checkRequirements, localManifest } from "./requirements.js";
import { captureFolder } from "./capture.js";
import { requireCurrentPackages } from "./current.js";
import type { GitCredential, GitSource } from "./git-source.js";
import { INSTALL_RECORD, InstalledTreeBusyError, installRecord, missingPathSources, treeMatches, withInstalledTree } from "./install-record.js";
import { isGitSource, isPathSource, isRegistrySource, lockStaleness, parseLockValue, type Lock, type LockedFile, type RegistrySourceLock, type Resolution } from "./lock.js";
import { ownFolderIssue, ownPathIssue, ownPathMessage, type OwnPathIssue } from "./own-paths.js";
import { readVersionResource, RegistryError, registryHost, type RegistrySource, type VersionResource } from "./registry.js";
import { readReleaseManifestSync, validateRelease } from "./release.js";
import { isVersion } from "./semver.js";
import { DigestError, type ContentStore } from "./store.js";
import { unpackRelease } from "./archive.js";
import { assertOwnSpexDir, installedDir } from "./layout.js";

export { INSTALL_RECORD, installedPackages, missingPathSources, recordedPackages } from "./install-record.js";

/** Where a working folder's Git is told to ignore every playbook
 * artifact folder's engine links: a release-layout
 * `playbooks/<id>/` folder anywhere in it. */
export const ENGINE_LINKS_EXCLUDE = "**/playbooks/*/node_modules/";
/** The Git exclude entries for the compiler's build history and
 * verifier support, at any depth under the playbook roots of the path
 * source at `source` — its `/`-separated path below the working folder,
 * empty for the folder itself (environments-104): exactly what that
 * source's release omits of them (environments-1), so none of its files
 * is ignored. One block holds every source's entries, so a caller
 * writing it passes them all. */
export function compilerHistoryExcludes(source: string): string[] {
  const root = source.split("/").filter((segment) => segment !== "" && segment !== ".").map(excludeLiteral).join("/");
  const playbooks = `${root === "" ? "" : `/${root}`}/playbooks/*/**`;
  return [`${playbooks}/.slc/`, `${playbooks}/.slc-verify/`];
}

/** A host's engine (DR-165): how an installed playbook artifact's folder
 * is prepared to run on it. */
export interface InstallEngine {
  /** Prepare an installed playbook artifact's folder, its id given:
   * why a module was kept as it is, or null. */
  prepare(folder: string, id: string): Promise<string | null>;
  /** Give a path source's playbook folder the engine links, its files
   * left as they are. */
  link(folder: string): void;
}

export interface InstallOptions {
  /** The environment's root (environments-26): its `.spex/` holds the
   * installed files. */
  root: string;
  lock: Lock;
  /** The version of `spex.lock` this lock was read as or written as —
   * null where none stands: a lock on disk at any other version by the
   * swap refuses it (DR-111). */
  lockVersion: FileVersion;
  store: ContentStore;
  /** The home's `cache/` folder. */
  cache: string;
  /** The default client: asked, where `registries` is omitted, only for
   * a package the lock records from its own origin (environments-70). */
  registry: RegistrySource;
  /** The registries asked for a registry source's files, in order: the
   * one the lock records and those the host explicitly trusts in its
   * place (environments-70). The first serving its release at the
   * locked version and checksum serves them. */
  registries?: (source: RegistrySourceLock) => readonly RegistrySource[];
  /** This device's seed of the built-in spec package,
   * asked first for its locked release: it serves where it holds the
   * locked version with each locked file at the lock's digest, whatever
   * archive checksum the lock records (environments-7). */
  seed?: RegistrySource;
  git: GitSource;
  gitCredential?: (repo: string) => Promise<GitCredential | undefined>;
  /** The folder a path source's path is relative to (environments-2):
   * the paired working folder's root, or the global records repository's; null
   * where this device has none. */
  pathRoot: string | null;
  /** Whether `pathRoot` is the global records repository, whose path sources
   * hold only what its sync carries. */
  confined?: boolean;
  /** `spex.yaml`'s text; read from the root when omitted. */
  requestsText?: string | null;
  /** The host's engine; with none, nothing is prepared or linked. */
  engine?: InstallEngine;
  /** Observe the prior installation after every file is staged, before
   * the new tree replaces the old. */
  beforeReplace?: () => void | Promise<void>;
}

export interface InstallReport {
  /** The spec packages whose files this install placed. */
  installed: string[];
  /** Path sources this device lacks where their paths resolve. */
  missingPaths: string[];
  /** Why the lock is stale, where it is: nothing new was installed. */
  stale?: string[];
  /** True when the installed files already matched the lock. */
  unchanged: boolean;
  /** Registry modules left carrying the engine they were bundled with,
   * each with why. */
  engineKept: { module: string; reason: string }[];
  /** The built-in spec package, where this install left it out as not
   * installed, no seed and no registry serving it (environments-7);
   * absent where nothing was left out. */
  left?: string[];
}

export class InstallError extends Error {
  constructor(
    readonly packageName: string | undefined,
    message: string,
    readonly cause?: unknown,
    /** The folder the global records repository refuses, with its reason, for a
     * host to phrase. */
    readonly confined?: { path: string; issue: OwnPathIssue },
  ) {
    super(message);
    this.name = "InstallError";
  }
}

/** Repeating the install cannot resolve a disagreement with the lock. */
export class LockMismatchError extends InstallError {}

function readPathManifest(dir: string): ReleaseManifest | null {
  const file = join(dir, "meta.yaml");
  if (!existsSync(file)) return null;
  return readReleaseManifestSync(dir);
}

/** A lock without the spec packages named: what an install leaving them
 * out places and records. */
function lockWithout(lock: Lock, names: readonly string[]): Lock {
  return { ...lock, packages: Object.fromEntries(Object.entries(lock.packages).filter(([name]) => !names.includes(name))) };
}

/** Refuse a swap the files changed under (DR-111): the root gone, its
 * lock no longer at the version installed,
 * or the lock no longer matching `spex.yaml` or a path source's
 * manifest. */
function assertCurrent(options: InstallOptions): void {
  const { root, lock, pathRoot } = options;
  const lockFile = join(root, "spex.lock");
  if (!existsSync(root)) throw new VersionConflictError(root);
  if (fileVersion(lockFile) !== options.lockVersion) throw new VersionConflictError(lockFile);
  const requestsFile = join(root, "spex.yaml");
  const requestsText = existsSync(requestsFile) ? readFileSync(requestsFile, "utf8") : null;
  let stale = false;
  try {
    stale = lockStaleness(lock, requestsText, (path) => (pathRoot === null ? null : readPathManifest(join(pathRoot, ...path.split("/"))))).stale;
  } catch {
    stale = true;
  }
  if (stale) throw new VersionConflictError(requestsFile);
}

const isChecksum = (value: string): boolean => /^[0-9a-f]{64}$/.test(value);

/** A registry's folder under `cache/registry/`: its scheme's, holding
 * its instance's folder, where its URL is an instance's origin — so two
 * origins at one loopback host and port, apart by scheme alone, never
 * share one — else one from its URL's digest, which no scheme's name
 * begins as. */
function registryFolder(url: string): string {
  try { return join(parseOrigin(url).scheme, instanceFolder(url)); } catch { return `_${sha256Hex(url).slice(0, 32)}`; }
}

/** Where a registry's version resource is cached: per registry, since
 * each answers for its own releases; none for a version no release may
 * hold. */
function resourceFile(cache: string, origin: string, name: string, version: string): string | null {
  return isVersion(version) ? join(cache, "registry", registryFolder(origin), ...name.split("/"), `${version}.json`) : null;
}

/** Where a release archive is cached: by the checksum it was verified
 * at, whichever registry served it. */
function archiveFile(cache: string, name: string, source: RegistrySourceLock): string | null {
  return isVersion(source.version) && isChecksum(source.checksum) ? join(cache, "archives", ...name.split("/"), source.version, `${source.checksum}.tgz`) : null;
}

async function readCachedVersion(file: string | null, name: string, source: RegistrySourceLock): Promise<VersionResource | undefined> {
  if (file !== null && existsSync(file)) {
    try {
      const cached = readVersionResource(name, source.version, JSON.parse(await readFile(file, "utf8")));
      if (cached.checksum === source.checksum) return cached;
    } catch { /* No usable record. */ }
  }
  return undefined;
}

/** Only the recorded registry's matching release describes stored files. */
export function cachedLockedVersion(cache: string, name: string, source: RegistrySourceLock) {
  return readCachedVersion(resourceFile(cache, source.registry, name, source.version), name, source);
}

/** The last known yank for a locked release, without a network request.
 * Refresh only the mutable fields. If the store has outlived the cache,
 * remember a new yank only for the exact locked inventory. */
export async function lockedYank(cache: string, name: string, resolution: Resolution, fresh?: VersionResource): Promise<VersionResource | undefined> {
  const { source } = resolution;
  if (!isRegistrySource(source)) return undefined;
  const file = resourceFile(cache, source.registry, name, source.version);
  const cached = await readCachedVersion(file, name, source);
  if (!fresh || fresh.checksum !== source.checksum || fresh.version !== source.version || `${fresh.org}/${fresh.name}` !== name) {
    return cached?.yanked && !cached.suppressed ? cached : undefined;
  }
  if (fresh.suppressed) return undefined;
  try {
    if (file && cached && !cached.suppressed && (cached.yanked !== fresh.yanked || cached.yank_reason !== fresh.yank_reason)) {
      writeApplicationFile(file, { ...cached, yanked: fresh.yanked, yank_reason: fresh.yank_reason });
    } else if (file && !existsSync(file) && fresh.yanked && !inventoryDifference(fresh.files ?? [], resolution.files)) {
      await mkdir(dirname(file), { recursive: true });
      writeApplicationFile(file, fresh);
    }
  } catch { /* A notice must not prevent listing or using the release. */ }
  return fresh.yanked ? fresh : undefined;
}

/** A registry's version resource, from the cache where the answer kept
 * there carries the locked checksum, else asked of the registry. */
async function cachedResource(cache: string, registry: RegistrySource, name: string, source: RegistrySourceLock): Promise<VersionResource> {
  const file = resourceFile(cache, registry.url, name, source.version);
  const cached = await readCachedVersion(file, name, source);
  if (cached) return cached;
  const resource = await registry.version(name, source.version);
  if (file !== null) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(resource));
  }
  return resource;
}

/** The release archive at the locked checksum, from the cache or the
 * registry; null where the registry's archive is not that release, so
 * its raw files serve instead. Only an archive at its checksum is kept. */
async function cachedArchive(cache: string, registry: RegistrySource, name: string, source: RegistrySourceLock): Promise<Uint8Array | null> {
  const file = archiveFile(cache, name, source);
  if (file !== null && existsSync(file)) {
    const bytes = new Uint8Array(await readFile(file));
    if (sha256Hex(bytes) === source.checksum) return bytes;
    rmSync(file, { force: true });
  }
  const bytes = await registry.archive(name, source.version);
  if (sha256Hex(bytes) !== source.checksum) return null;
  if (file !== null) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  return bytes;
}

/** Store a file's fetched bytes only where they match the lock's
 * digest; any other bytes fail the install naming the file
 * (environments-72). */
function putVerified(store: ContentStore, name: string, file: LockedFile, bytes: Uint8Array, version?: string): void {
  try {
    store.put(bytes, file.sha256, `${name} ${file.path}`);
  } catch (error) {
    if (error instanceof DigestError) {
      const release = version ? `${name} ${version}` : name;
      const message = version
        ? `${release}: bytes served for ${file.path} differ from the registry's record (SHA-256 in record: ${error.expected}, received: ${error.actual}); nothing was installed — retry`
        : `${release}: ${file.path} does not match spex.lock (SHA-256 in spex.lock: ${error.expected}, source: ${error.actual}); nothing was installed`;
      throw version ? new InstallError(name, message, error) : new LockMismatchError(name, message, error);
    }
    throw error;
  }
}

/** Fetch every selected file the store lacks, verified by digest: false
 * where the install leaves the built-in spec package out, no seed and
 * no registry serving it (environments-7). */
async function fetchMissing(options: InstallOptions, name: string, resolution: Resolution): Promise<boolean> {
  const { store } = options;
  // A former copy apart serves where the store lacks the file, in
  // either mode, so a former tree is replaced with nothing fetched.
  const missing: LockedFile[] = resolution.files.filter((file) => !store.adoptFormer(file.sha256));
  const source = resolution.source;
  if (missing.length === 0) {
    // An omitted file or a changed mode can leave every requested byte
    // in the store. Check the known inventory without a registry call.
    if (isRegistrySource(source) && name !== BUILTIN_PACKAGE_NAME) {
      const cached = await cachedLockedVersion(options.cache, name, source);
      const mismatch = cached && registryInventoryMismatch(name, resolution, cached);
      if (mismatch) throw mismatch;
    }
    return true;
  }
  if (isRegistrySource(source)) {
    // The built-in from this device's seed, by its files' digests: the
    // archive each device packs differs, its files do not.
    if (name === BUILTIN_PACKAGE_NAME && options.seed && await fetchSeeded(options.seed, store, name, source, resolution)) return true;
    // The first registry serving the release at the locked checksum
    // serves what is still missing; any other answer moves on.
    const reasons: string[] = [];
    // The first registry's refusal, for a host to phrase by its kind.
    let refusal: RegistryError | undefined;
    const registries = registriesFor(options, source);
    if (registries.length === 0) reasons.push(`spex.lock records it from ${JSON.stringify(source.registry)}, and this install has no registry for that origin, so none is asked`);
    for (const registry of registries) {
      const left = missing.filter((file) => !store.has(file.sha256));
      if (left.length === 0) return true;
      try {
        const mismatch = await fetchFrom(options, registry, name, source, resolution, left);
        if (!mismatch) return true;
        reasons.push(`${registryHost(registry.url)} has it, but its format or archive checksum differs from spex.lock (${mismatch})`);
      } catch (error) {
        if (!(error instanceof RegistryError) || error.kind === "unreadable" || error.kind === "format" || error.code === "token_expired" || error.code === "suppressed") throw error;
        refusal ??= error;
        reasons.push(error.message.startsWith(`${name}: `) ? error.message.slice(name.length + 2) : error.message);
      }
    }
    // The built-in nothing serves is the app's to install from its seed.
    if (name === BUILTIN_PACKAGE_NAME) return false;
    throw new LockMismatchError(name, `${name} ${source.version}: no registry has it as spex.lock records it${reasons.length > 0 ? `: ${reasons.join("; ")}` : ""}`, refusal);
  }
  if (isGitSource(source)) {
    const credential = options.gitCredential ? await options.gitCredential(source.git) : undefined;
    const { dir, commit } = await options.git.fetch(source.git, source.commit, credential);
    if (commit !== source.commit) throw new InstallError(name, `${name}: Git returned ${commit} instead of ${source.commit}`);
    const root = source.path ? join(dir, ...source.path.split("/")) : dir;
    const subdir = relative(realpathSync(dir), realpathSync(root));
    if (subdir === ".." || subdir.startsWith(`..${sep}`) || isAbsolute(subdir)) {
      throw new InstallError(name, `${name}: ${source.path} leads out of the repository`);
    }
    const release = await captureFolder(root, 3, true, resolution.files);
    const issue = release.issues[0];
    if (issue) throw new InstallError(name, `${name}: ${issue.path} ${issue.message} at ${commit}`);
    const difference = inventoryDifference(release.files, resolution.files, "Git");
    if (difference) throw new InstallError(name, `${name}: Git inventory differs from spex.lock: ${difference}`);
    for (const file of missing) putVerified(store, name, file, release.data.get(file.path)!);
  }
  return true;
}

/** Serve the built-in spec package's missing files from this device's
 * seed, each verified by digest: false where the seed lacks the locked
 * version, holds a locked file at another digest, or cannot read one, so
 * the registries are asked instead. */
async function fetchSeeded(seed: RegistrySource, store: ContentStore, name: string, source: RegistrySourceLock, resolution: Resolution): Promise<boolean> {
  if (!(await seedServes(seed, source.version, resolution.files))) return false;
  for (const file of resolution.files) {
    if (store.has(file.sha256)) continue;
    let bytes: Uint8Array;
    try {
      bytes = await seed.file(name, source.version, file.path);
    } catch (error) {
      if (error instanceof RegistryError) return false;
      throw error;
    }
    putVerified(store, name, file, bytes);
  }
  return true;
}

/** Only a source-specific mapping can authorize another origin.
 * A default client cannot fill in a missing or invalid address. */
function registriesFor(options: InstallOptions, source: RegistrySourceLock): readonly RegistrySource[] {
  if (options.registries) return options.registries(source);
  try {
    return canonicalOrigin(source.registry) === canonicalOrigin(options.registry.url) ? [options.registry] : [];
  } catch {
    return [];
  }
}

/** The first immutable-file disagreement, with the path and cause. */
function inventoryDifference(actual: readonly LockedFile[], expected: readonly LockedFile[], from = "registry", expectedFrom = "spex.lock"): string | null {
  const entries = new Map<string, LockedFile>();
  for (const file of actual) {
    if (entries.has(file.path)) return `${file.path} appears more than once`;
    entries.set(file.path, file);
  }
  for (const file of expected) {
    const other = entries.get(file.path);
    if (!other) return `${expectedFrom} lists ${file.path}, missing from the ${from} inventory`;
    if (other.sha256 !== file.sha256) return `${file.path} SHA-256 in ${expectedFrom}: ${file.sha256}, ${from}: ${other.sha256}`;
    if (other.executable !== file.executable) return `${file.path} executable in ${expectedFrom}: ${file.executable}, ${from}: ${other.executable}`;
    entries.delete(file.path);
  }
  const extra = entries.keys().next().value as string | undefined;
  return extra === undefined ? null : `${extra} is absent from ${expectedFrom}`;
}

/** List and install compare the same version record with the lock. */
export function registryInventoryMismatch(name: string, resolution: Resolution, resource: VersionResource): LockMismatchError | undefined {
  const { source } = resolution;
  if (!isRegistrySource(source) || resource.suppressed) return undefined;
  if (resource.checksum !== source.checksum) {
    return new LockMismatchError(name, `${name} ${source.version}: archive SHA-256 in spex.lock: ${source.checksum}, registry: ${resource.checksum}`);
  }
  const difference = inventoryDifference(resource.files ?? [], resolution.files);
  if (difference) return new LockMismatchError(name, `${name} ${source.version}: registry file inventory differs from spex.lock: ${difference}`);
}

function manifestMismatch(name: string, resolution: Resolution, manifest: ReleaseManifest): LockMismatchError | undefined {
  if (isRegistrySource(resolution.source) && manifest.version !== resolution.source.version) {
    return new LockMismatchError(name, `${name} ${resolution.source.version}: the version in spex.lock differs from ${manifest.version} in meta.yaml`);
  }
  if (JSON.stringify(manifest.main) !== JSON.stringify(resolution.main)) {
    return new LockMismatchError(name, `${name} ${manifest.version}: meta.yaml main differs from spex.lock`);
  }
}

/** Inspection can explain an edited version even offline. It must not
 * adopt or remove any stored file, or trust bytes at the wrong digest. */
export function storedManifestMismatch(store: ContentStore, name: string, resolution: Resolution): LockMismatchError | undefined {
  const manifest = localManifest(resolution, undefined, store);
  if (manifest) return manifestMismatch(name, resolution, manifest);
}

/** Validate bytes copied from every source, including a fully warm store. */
function validateStaged(root: string, name: string, resolution: Resolution): ReleaseManifest {
  const data = new Map(resolution.files.map((file) => [file.path, readFileSync(join(root, ...file.path.split("/")))]));
  if (data.size !== resolution.files.length) throw new InstallError(name, `${name}: repeated locked file; nothing was installed`);
  const manifest = validateRelease(data, name);
  const mismatch = manifestMismatch(name, resolution, manifest);
  if (mismatch) throw mismatch;
  return manifest;
}

/** Fetch a registry package's missing files from one registry, each
 * verified by digest. Return the disagreement if another trusted
 * registry may serve the locked release instead. */
async function fetchFrom(options: InstallOptions, registry: RegistrySource, name: string, source: RegistrySourceLock, resolution: Resolution, missing: LockedFile[]): Promise<string | null> {
  const { store } = options;
  const resource = await cachedResource(options.cache, registry, name, source);
  if (resource.suppressed) throw new RegistryError("unavailable", name, `${name} ${source.version}: the registry has suppressed this release; nothing was installed`,
    "suppressed", undefined, { version: source.version, status: 200, registry: registry.url });
  if (resource.format !== 3) return `registry format ${resource.format}`;
  if (resource.checksum !== source.checksum) return `SHA-256 in spex.lock: ${source.checksum}, registry: ${resource.checksum}`;
  if (`${resource.org}/${resource.name}` !== name || resource.version !== source.version) {
    throw new LockMismatchError(name, `${name} ${source.version}: registry package identity or version differs from spex.lock; nothing was installed`);
  }
  const mismatch = registryInventoryMismatch(name, resolution, resource);
  if (mismatch) throw mismatch;
  const total = resource.files?.length ?? resolution.files.length;
  let remaining = missing;
  if (missing.length > total / 2) {
    // The archive holds the release whole: cheaper than many files.
    const archive = await cachedArchive(options.cache, registry, name, source);
    const pkg = name.split("/")[1]!;
    const entries = new Map<string, Uint8Array>();
    if (archive !== null) {
      const release = unpackRelease(archive, pkg);
      const difference = inventoryDifference(release.files, resource.files ?? [], "archive", "registry record");
      if (!release.manifest || release.issues.length || difference) {
        const file = archiveFile(options.cache, name, source);
        if (file !== null) rmSync(file, { force: true });
        throw new InstallError(name, `${name} ${source.version}: archive content differs from the registry's record: ${[difference, ...release.issues.map((issue) => `${issue.path ?? ""} ${issue.message}`)].filter(Boolean).join("; ")} — retry`);
      }
      for (const [path, bytes] of release.data) entries.set(path, bytes);
    }
    remaining = [];
    for (const file of missing) {
      const bytes = entries.get(file.path);
      if (bytes) putVerified(store, name, file, bytes, source.version);
      else remaining.push(file);
    }
  }
  for (const file of remaining) putVerified(store, name, file, await registry.file(name, source.version, file.path), source.version);
  return null;
}

/** Every native playbook, including the release's support entries. */
function playbookFolders(root: string): { id: string; folder: string }[] {
  const dir = join(root, "playbooks");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort().filter((id) => lstatSync(join(dir, id)).isDirectory())
    .map((id) => ({ id, folder: join(dir, id) }));
}

/** Prepare every playbook artifact folder under `target` to run on the
 * app's engine, collecting the modules kept as
 * they are; each is named at `named`'s spelling of its folder. A tree
 * standing installed already is `tolerant`: a folder it cannot prepare
 * is logged and left, since the install itself places nothing. */
async function prepareInstalled(target: string, names: readonly string[], engine: InstallEngine | undefined, named: (folder: string) => string, tolerant = false): Promise<InstallReport["engineKept"]> {
  const kept: InstallReport["engineKept"] = [];
  if (engine === undefined) return kept;
  for (const name of names) {
    for (const { id, folder } of playbookFolders(join(target, ...name.split("/")))) {
      let reason: string | null;
      try {
        reason = await engine.prepare(folder, id);
      } catch (error) {
        if (!tolerant) throw error;
        console.error(`spex: ${named(folder)} was not prepared for the app's engine: ${String(error)}`);
        continue;
      }
      if (reason !== null) kept.push({ module: join(named(folder), `${id}.registry.mjs`), reason });
    }
  }
  return kept;
}

/** Every playbook artifact folder of a lock's path sources where their
 * paths resolve. */
function pathSourcePlaybooks(lock: Lock, pathRoot: string | null): string[] {
  if (pathRoot === null) return [];
  const folders: string[] = [];
  for (const name of Object.keys(lock.packages).sort()) {
    const resolution = lock.packages[name]!;
    if (!isPathSource(resolution.source)) continue;
    for (const { folder } of playbookFolders(join(pathRoot, ...resolution.source.path.split("/")))) folders.push(folder);
  }
  return folders;
}

/** The engine links of a path source's playbook folders are ignored by
 * the Git of the working folder or of the global records repository holding
 * them before any is made, so a sync never carries one: the global records repository failing to list
 * them fails the install, which makes none; a working folder's failure
 * is logged and its folders are linked anyway, its Git being the
 * reader's alone. The compiler's history under those sources is listed
 * with them, in a block of its own; that one failing is logged in
 * either Git, since a sync carrying history breaks nothing. */
function excludeEngineLinks(pathRoot: string | null, folders: readonly string[], confined: boolean): void {
  if (pathRoot === null || folders.length === 0) return;
  try { writeExcludeBlock(pathRoot, [ENGINE_LINKS_EXCLUDE], "engine links"); }
  catch (error) {
    if (confined) throw new InstallError(undefined, `${pathRoot}'s .git/info/exclude cannot list the engine links, so none is made: ${(error as Error).message}`, error);
    console.error(`spex: ${pathRoot}'s engine links are not excluded: ${String(error)}`);
  }
  // Each folder is `<source>/playbooks/<id>`.
  const sources = new Set(folders.map((folder) => relative(pathRoot, dirname(dirname(folder))).split(sep).join("/")));
  try { writeExcludeBlock(pathRoot, [...sources].sort().flatMap(compilerHistoryExcludes), "compiler history"); }
  catch (error) { console.error(`spex: ${pathRoot}'s compiler history is not excluded: ${String(error)}`); }
}

/** A path source's playbook folders get the engine links a compile
 * provisions, their files left as they are; a folder that takes no link
 * is logged, never failing the install. */
function linkPathSources(folders: readonly string[], engine: InstallEngine): void {
  for (const folder of folders) {
    try { engine.link(folder); }
    catch (error) { console.error(`spex: ${folder} takes no engine links: ${String(error)}`); }
  }
}

/** Refuse the global environment's path source holding what its clone's sync
 * drops or refuses, before anything is installed or
 * linked: a folder this device lacks is reported missing instead. */
async function assertConfined(lock: Lock, pathRoot: string): Promise<void> {
  for (const name of Object.keys(lock.packages).sort()) {
    const source = lock.packages[name]!.source;
    if (!isPathSource(source)) continue;
    const folder = join(pathRoot, ...source.path.split("/"));
    if (!existsSync(join(folder, "meta.yaml"))) continue;
    const issue = ownPathIssue(pathRoot, source.path)
      ?? ownFolderIssue(pathRoot, source.path, (await captureFolder(folder, 3, false)).files.map((file) => file.path));
    if (issue) throw new InstallError(name, ownPathMessage(name, source.path, issue), undefined, { path: source.path, issue });
  }
}

/** Install a lock's selected files (environments-7). */
export async function install(options: InstallOptions): Promise<InstallReport> {
  const { root, lock, store, pathRoot } = options;
  if (lock.format !== 2) parseLockValue(lock);
  const missingPaths = missingPathSources(lock, pathRoot);
  const requestsText = options.requestsText !== undefined
    ? options.requestsText
    : existsSync(join(root, "spex.yaml")) ? readFileSync(join(root, "spex.yaml"), "utf8") : null;
  const requests = requestsText === null ? null : parseRequests(requestsText);
  if (requests && pathRoot !== null && !options.confined) checkRequestFolders(requests, pathRoot);
  const staleness = lockStaleness(lock, requestsText, (path) => (pathRoot === null ? null : readPathManifest(join(pathRoot, ...path.split("/")))));
  if (staleness.stale) return { installed: [], missingPaths, stale: staleness.reasons, unchanged: true, engineKept: [] };

  const names = Object.keys(lock.packages).sort().filter((name) => !isPathSource(lock.packages[name]!.source));
  for (const name of names) {
    const issues = portablePathIssues(lock.packages[name]!.files.map((file) => file.path));
    if (issues.length > 0) throw new InstallError(name, `${name}: ${issues.map((issue) => `${issue.path} ${issue.message}`).join("; ")}`);
  }

  const confined = options.confined === true;
  const { engine } = options;
  const playbooks = engine === undefined ? [] : pathSourcePlaybooks(lock, pathRoot);
  // The exclude first, so the check reads the engine links standing
  // from an earlier install as Git ignores them.
  excludeEngineLinks(pathRoot, playbooks, confined);
  if (confined && pathRoot !== null) await assertConfined(lock, pathRoot);
  // Whatever a link there leads to, nothing is looked up through it,
  // nor under a file there.
  try { assertOwnSpexDir(root); }
  catch (error) { throw new InstallError(undefined, `installing failed; the last files stay: ${(error as Error).message}`, error); }
  const target = installedDir(root);
  const tree = () => lstatSync(target, { bigint: true, throwIfNoEntry: false })?.ino;
  const prior = tree();
  let record = installRecord(lock);
  function checkBeforeUse(manifests: ReadonlyMap<string, ReleaseManifest>): void {
    // A missing request file already made the lock stale above.
    const { problems } = checkRequirements(lock, requests!, manifests);
    for (const [name, message] of problems) throw new LockMismatchError(name, message);
    if (engine !== undefined) linkPathSources(playbooks, engine);
  }
  // The install record binds the files, not the requests or required-by.
  // Even a matching tree needs the same check as a new one.
  function reusable(snapshot: Lock): boolean {
    if (!treeMatches(target, snapshot, record)) return false;
    const manifests = new Map<string, ReleaseManifest>();
    for (const [name, entry] of Object.entries(snapshot.packages)) {
      if (isPathSource(entry.source)) continue;
      const manifest = localManifest(entry, join(target, name));
      if (!manifest) return false;
      manifests.set(name, manifest);
    }
    checkBeforeUse(manifests);
    return true;
  }
  if (reusable(lock)) {
    // Installed already, by this app or an earlier one: each playbook is
    // prepared in place, where an earlier app left a module carrying the
    // engine it was bundled with.
    const engineKept = await prepareInstalled(target, names, engine, (folder) => folder, true);
    return { installed: [], missingPaths, unchanged: true, engineKept };
  }

  const left: string[] = [];
  for (const name of names) {
    try {
      if (!(await fetchMissing(options, name, lock.packages[name]!))) left.push(name);
    } catch (error) {
      if (error instanceof InstallError) throw error;
      throw new InstallError(name, `${name}: ${(error as Error).message}`, error);
    }
  }
  // The built-in left out stands neither in the tree nor in its record,
  // so every host reads it not installed; a tree holding the rest as the
  // lock locks it already is installed as it stands (environments-7).
  const placed = left.length === 0 ? names : names.filter((name) => !left.includes(name));
  if (left.length > 0) {
    const kept = lockWithout(lock, left);
    record = installRecord(kept);
    if (reusable(kept)) {
      const engineKept = await prepareInstalled(target, placed, engine, (folder) => folder, true);
      return { installed: [], missingPaths, unchanged: true, engineKept, left };
    }
  }

  const id = randomUUID();
  const staging = join(options.cache, "staging", id);
  let engineKept: InstallReport["engineKept"];
  try {
    mkdirSync(staging, { recursive: true });
    const manifests = new Map<string, ReleaseManifest>();
    for (const name of placed) {
      const resolution = lock.packages[name]!;
      const root = join(staging, ...name.split("/"));
      for (const file of resolution.files) {
        const to = join(root, ...file.path.split("/"));
        mkdirSync(dirname(to), { recursive: true });
        try {
          store.copy(file.sha256, file.executable, to, `${name} ${file.path}`);
        } catch (error) {
          if (error instanceof DigestError) throw new InstallError(name, `${name}: the stored copy of ${file.path} no longer matched spex.lock and was removed; nothing was installed — install again to fetch it`, error);
          throw error;
        }
      }
      manifests.set(name, validateStaged(root, name, resolution));
    }
    checkBeforeUse(manifests);
    engineKept = await prepareInstalled(staging, placed, engine, (folder) => join(target, relative(staging, folder)));
    writeFileSync(join(staging, INSTALL_RECORD), JSON.stringify(record));
    await options.beforeReplace?.();
    withInstalledTree(root, () => assertCurrent(options), () => {
      // Another installer can publish the very same lock while we fetch.
      if (tree() !== prior) throw new VersionConflictError(target);
      replaceTree(staging, target, join(options.cache, "trash", id));
    });
  } catch (error) {
    // The failure's own cause is reported, never a cleanup's.
    try { removeTree(staging); }
    catch (cleanup) { console.error(`spex: the staged tree ${staging} could not be removed: ${String(cleanup)}`); }
    if (error instanceof InstallError || error instanceof VersionConflictError || error instanceof InstalledTreeBusyError) throw error;
    throw new InstallError(undefined, `installing failed; the last files stay: ${(error as Error).message}`, error);
  }
  return { installed: placed, missingPaths, unchanged: false, engineKept, ...(left.length > 0 ? { left } : {}) };
}

/** Swap a complete staged tree in for the installed one. */
function replaceTree(staging: string, target: string, trash: string): void {
  // A link that leads nowhere is moved aside as any old tree is.
  const hadOld = lstatSync(target, { throwIfNoEntry: false }) !== undefined;
  if (hadOld) {
    mkdirSync(dirname(trash), { recursive: true });
    try {
      renameSync(target, trash);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
      // The cache is on another file system: move the old tree aside
      // next to itself instead.
      trash = `${target}.old-${randomUUID()}`;
      renameSync(target, trash);
    }
  }
  try {
    try {
      renameSync(staging, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
      const near = `${target}.new-${randomUUID()}`;
      try {
        cpSync(staging, near, { recursive: true, verbatimSymlinks: true });
        removeTree(staging);
        renameSync(near, target);
      } catch (failure) {
        // The copy beside the tree is a staged tree too: none stays.
        try { removeTree(near); }
        catch (cleanup) { console.error(`spex: the staged tree ${near} could not be removed: ${String(cleanup)}`); }
        throw failure;
      }
    }
  } catch (error) {
    if (hadOld) renameSync(trash, target);
    throw error;
  }
  // The complete new tree now stands at target: the install committed.
  // Garbage collection cannot turn that success into a failed install,
  // which would skip exports and falsely claim the old files still stand.
  if (hadOld) {
    try { removeTree(trash); }
    catch (error) { console.error(`spex: installed files stand; obsolete tree ${trash} could not be removed: ${String(error)}`); }
  }
}

export interface PrepareOptions {
  root: string;
  lock: Lock;
  /** The folder a path source's path is relative to (environments-2). */
  pathRoot: string | null;
  /** Whether `pathRoot` is the global records repository. */
  confined?: boolean;
  engine: InstallEngine;
}

/**
 * Prepare an environment's playbook artifact folders to run on the
 * host's engine at a use that hands the launcher module locations
 * (environments-7, environments-8): each installed
 * as the lock locks it, and each path source's where its path resolves,
 * so a playbook another host installed — the command line prepares
 * none — runs. Check the same inputs as module lookup before calling
 * the engine. A current folder that cannot be
 * prepared is logged and left; a path source's links are made only once
 * its Git lists them, the global records repository otherwise taking none.
 * Returns the registry modules kept carrying their own engine.
 */
export async function prepareEnvironment(options: PrepareOptions): Promise<InstallReport["engineKept"]> {
  const { root, lock, pathRoot, engine } = options;
  const { releases } = requireCurrentPackages(root, lock, pathRoot);
  const names: string[] = [];
  const playbooks: string[] = [];
  for (const [name, { dir }] of releases) {
    if (isPathSource(lock.packages[name]!.source)) {
      for (const { folder } of playbookFolders(dir)) playbooks.push(folder);
    } else names.push(name);
  }
  const kept = await prepareInstalled(installedDir(root), names, engine, (folder) => folder, true);
  try {
    // The global environment's path sources are confined as an install confines
    // them: one refused takes no link, nothing linked
    // outside what the clone syncs.
    if (options.confined === true && pathRoot !== null) await assertConfined(lock, pathRoot);
    excludeEngineLinks(pathRoot, playbooks, options.confined === true);
    linkPathSources(playbooks, engine);
  } catch (error) {
    console.error(`spex: ${String((error as Error).message ?? error)}`);
  }
  return kept;
}
