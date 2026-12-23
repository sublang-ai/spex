// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The built-in spec package (DR-104): the playbooks
// Playbook ships, staged at build as `sublang/playbooks` at Playbook's
// version under `assets/builtins/<version>/`, seeded into the store at
// start with a release index under `cache/builtins/`, and served as a
// registry source that needs no network. Several seeded versions stand
// side by side, so a lock pinning an older one keeps installing it.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Document, isMap, parseDocument } from "yaml";

import { FileBusyError, readVersioned, VersionConflictError, writeApplicationBytes, writeVersionedBytes } from "../files.js";
import { captureFolderSync } from "./capture.js";
import { packFiles } from "./archive.js";
import { BUILTIN_PACKAGE_NAME } from "./exports.js";
import { FormatError, parseReleaseManifest, sha256Hex, type ReleaseManifest, type ReleaseFile } from "./format.js";
import { readReleaseFolder, readReleaseManifestSync, validateRelease } from "./release.js";
import { isRegistrySource, parseLock, serializeLock, type Lock, type LockedFile } from "./lock.js";
import { RegistryError, type RegistrySource, type SearchResult, type VersionIndex, type VersionIndexEntry, type VersionResource } from "./registry.js";
import { parseRequests, PUBLIC_REGISTRY_ORIGIN, setRegistryIn, requestsDigest, setSpaceIn } from "./requests.js";
import { publicNameConflicts } from "./resolve.js";
import { compareVersions, isVersion, parseRequirement, satisfies } from "./semver.js";
import type { ContentStore } from "./store.js";

export { BUILTIN_PACKAGE_NAME };

export interface BuiltinPackage {
  name: typeof BUILTIN_PACKAGE_NAME;
  version: string;
  /** The staged release folder. */
  dir: string;
}

/** A seeded release, as `cache/builtins/<version>.json` records it. */
export interface BuiltinRelease {
  format: 1;
  name: typeof BUILTIN_PACKAGE_NAME;
  version: string;
  manifest: ReleaseManifest;
  files: ReleaseFile[];
  /** SHA-256 of the release archive this source serves. */
  checksum: string;
  size: number;
}

/** The built-in spec package staged under `root`, where the app's build
 * stages it: the highest version staged. */
export function stagedBuiltinPackage(root: string): BuiltinPackage {
  const versions = existsSync(root) ? readdirSync(root).filter((name) => isVersion(name) && existsSync(join(root, name, "meta.yaml"))) : [];
  if (versions.length === 0) throw new Error(`no built-in spec package is staged under ${root}: run the core's build`);
  const version = versions.sort(compareVersions).at(-1)!;
  return { name: BUILTIN_PACKAGE_NAME, version, dir: join(root, version) };
}

function recordFile(cacheDir: string, version: string): string {
  return join(cacheDir, "builtins", `${version}.json`);
}

/** Seed a built-in release into the store and record its index. Idempotent; an older seeded release stays. */
export async function seedBuiltinPackage(store: ContentStore, cacheDir: string, pkg: BuiltinPackage): Promise<BuiltinRelease> {
  // Validate the supplied folder even when this version was seeded before.
  // An incompatible direct seed must fail before any store or cache write.
  let release: BuiltinRelease;
  try { release = await shippedRecord(pkg); }
  catch (error) { throw new Error(`${pkg.dir}: a valid format 3 built-in seed is required; ${(error as Error).message}`); }
  const seeded = readRecord(recordFile(cacheDir, pkg.version));
  if (seeded && seeded.checksum === release.checksum && release.files.every((file) => store.has(file.sha256))) return release;
  for (const file of release.files) {
    if (store.has(file.sha256)) continue;
    const bytes = await readFile(join(pkg.dir, ...file.path.split("/")));
    store.put(bytes, file.sha256, `${BUILTIN_PACKAGE_NAME} ${file.path}`);
  }
  const file = recordFile(cacheDir, pkg.version);
  await mkdir(dirname(file), { recursive: true });
  writeApplicationBytes(file, JSON.stringify(release));
  return release;
}

/** Read and validate the complete supplied seed before serving or writing it. */
async function shippedRecord(pkg: BuiltinPackage): Promise<BuiltinRelease> {
  const { manifest, files } = await readReleaseFolder(pkg.dir, BUILTIN_PACKAGE_NAME);
  if (manifest.version !== pkg.version) throw new Error(`${pkg.dir}: expected version ${pkg.version}, found ${manifest.version}`);
  const archive = packFiles(manifest.name, files.map((file) => ({ path: file.path, executable: file.executable, data: readFileSync(join(pkg.dir, ...file.path.split("/"))) })));
  return { format: 1, name: BUILTIN_PACKAGE_NAME, version: pkg.version, manifest, files, checksum: sha256Hex(archive), size: archive.length };
}

function readRecord(file: string): BuiltinRelease | null {
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as BuiltinRelease;
    return value.format === 1 && value.name === BUILTIN_PACKAGE_NAME && isVersion(value.version) && Array.isArray(value.files)
      && parseReleaseManifest(value.manifest).manifest !== null ? value : null;
  } catch {
    return null;
  }
}

export interface BuiltinSourceOptions {
  store: ContentStore;
  cacheDir: string;
  /** The registry the lock names for the built-in spec package. */
  url?: string;
  /** The staged release this app ships, served even before seeding;
   * none where omitted. */
  shipped?: BuiltinPackage | null;
}

const PUBLISHED_AT = "1970-01-01T00:00:00.000Z";

/** The seeded built-in releases as a registry source:
 * no network, `sublang/playbooks` only. */
export function builtinRegistrySource(options: BuiltinSourceOptions): RegistrySource {
  const { store, cacheDir } = options;
  let shippedCache: { pkg: BuiltinPackage; release: Promise<BuiltinRelease> } | undefined;

  function shippedRelease(): Promise<BuiltinRelease> | undefined {
    const pkg = options.shipped ?? null;
    if (!pkg) return undefined;
    if (shippedCache?.pkg.dir !== pkg.dir) shippedCache = { pkg, release: shippedRecord(pkg) };
    return shippedCache.release;
  }

  async function releases(): Promise<BuiltinRelease[]> {
    const out = new Map<string, BuiltinRelease>();
    const dir = join(cacheDir, "builtins");
    if (existsSync(dir)) {
      for (const name of readdirSync(dir)) {
        if (!name.endsWith(".json")) continue;
        const record = readRecord(join(dir, name));
        // A seeded release serves only while the store holds its files.
        if (record && record.files.every((file) => store.has(file.sha256))) {
          try {
            const data = new Map(record.files.map((file) => [file.path, readFileSync(store.pathOf(file.sha256))]));
            if (!record.files.every((file) => data.get(file.path)!.length === file.size && sha256Hex(data.get(file.path)!) === file.sha256)) continue;
            const manifest = validateRelease(data, BUILTIN_PACKAGE_NAME);
            if (manifest.version !== record.version || JSON.stringify(manifest) !== JSON.stringify(record.manifest)) continue;
            out.set(record.version, record);
          } catch { /* An incompatible or damaged cached seed is unavailable. */ }
        }
      }
    }
    const shipped = shippedRelease();
    if (shipped) {
      try {
        const release = await shipped;
        out.set(release.version, release);
      } catch (error) {
        if (!(error instanceof FormatError)) throw error;
      }
    }
    return [...out.values()].sort((a, b) => compareVersions(a.version, b.version));
  }

  async function releaseOf(name: string, version: string): Promise<BuiltinRelease> {
    if (name !== BUILTIN_PACKAGE_NAME) throw new RegistryError("not_found", name, `${name} is not the built-in spec package`);
    const release = (await releases()).find((item) => item.version === version);
    if (!release) throw new RegistryError("not_found", name, `${name} ${version} is not on this computer yet`);
    return release;
  }

  async function bytesOf(release: BuiltinRelease, path: string): Promise<Uint8Array> {
    const file = release.files.find((item) => item.path === path);
    if (!file) throw new RegistryError("not_found", BUILTIN_PACKAGE_NAME, `${BUILTIN_PACKAGE_NAME} ${release.version} has no file ${path}`);
    if (store.has(file.sha256)) return new Uint8Array(await readFile(store.pathOf(file.sha256)));
    const shipped = options.shipped ?? null;
    if (shipped && shipped.version === release.version) return new Uint8Array(await readFile(join(shipped.dir, ...path.split("/"))));
    throw new RegistryError("not_found", BUILTIN_PACKAGE_NAME, `${BUILTIN_PACKAGE_NAME} ${release.version}: ${path} is not in the store`);
  }

  return {
    url: options.url ?? "builtin:",
    async index(name: string): Promise<VersionIndex> {
      if (name !== BUILTIN_PACKAGE_NAME) throw new RegistryError("not_found", name, `${name} is not the built-in spec package`);
      const versions = (await releases()).map((release): VersionIndexEntry => ({
        version: release.version,
        format: 3,
        published_at: PUBLISHED_AT,
        checksum: release.checksum,
        yanked: false,
        suppressed: false,
        dependencies: { ...release.manifest.dependencies },
      }));
      return { org: "sublang", name: "playbooks", latest: versions.at(-1)?.version ?? null, versions };
    },
    async version(name: string, version: string): Promise<VersionResource> {
      const release = await releaseOf(name, version);
      return {
        org: "sublang",
        name: "playbooks",
        version,
        format: 3,
        ...(release.manifest.description ? { description: release.manifest.description } : {}),
        ...(release.manifest.license ? { license: release.manifest.license } : {}),
        ...(release.manifest.repository ? { repository: release.manifest.repository } : {}),
        dependencies: { ...release.manifest.dependencies },
        checksum: release.checksum,
        size: release.size,
        published_at: PUBLISHED_AT,
        yanked: false,
        suppressed: false,
        files: release.files.map((file) => ({ ...file })),
        dist: { tarball: `/api/v1/packages/sublang/playbooks/${encodeURIComponent(version)}/download`, sha256: release.checksum },
      };
    },
    async file(name: string, version: string, path: string): Promise<Uint8Array> {
      return bytesOf(await releaseOf(name, version), path);
    },
    async archive(name: string, version: string): Promise<Uint8Array> {
      const release = await releaseOf(name, version);
      const data = [];
      for (const file of release.files) data.push({ path: file.path, executable: file.executable, data: await bytesOf(release, file.path) });
      return packFiles(release.manifest.name, data);
    },
    async publish(name: string): Promise<void> {
      throw new RegistryError("forbidden", name, `${name} comes with Spex and is not published from here`);
    },
    async search(query: string): Promise<SearchResult[]> {
      const all = await releases();
      const latest = all.at(-1);
      if (!latest) return [];
      const description = latest.manifest.description ?? "";
      const q = query.toLowerCase();
      if (!BUILTIN_PACKAGE_NAME.includes(q) && !description.toLowerCase().includes(q)) return [];
      return [{ name: BUILTIN_PACKAGE_NAME, description, versions: all.map((release) => release.version) }];
    },
  };
}

/**
 * Whether this device's seed serves a lock's release of the built-in spec
 * package (environments-7): it holds the locked version
 * and each locked file at the digest the lock records for it. The
 * archive's checksum is not compared: each device packs its own archive
 * from its seed, so another device's lock of the same files may record
 * another.
 */
export async function seedServes(seed: RegistrySource, version: string, files: readonly LockedFile[]): Promise<boolean> {
  let resource: VersionResource;
  try {
    resource = await seed.version(BUILTIN_PACKAGE_NAME, version);
  } catch (error) {
    if (error instanceof RegistryError) return false;
    throw error;
  }
  if (resource.format !== 3 || resource.suppressed || resource.version !== version
    || `${resource.org}/${resource.name}` !== BUILTIN_PACKAGE_NAME || resource.files?.length !== files.length) return false;
  const inventory = new Map(resource.files.map((file) => [file.path, file]));
  return inventory.size === files.length && files.every((file) => {
    const entry = inventory.get(file.path);
    return entry?.sha256 === file.sha256 && entry.executable === file.executable;
  });
}

/** A whole compatible built-in release, without source or network access. */
export function builtinLock(pkg: BuiltinPackage, registryUrl: string, requestsText: string): Lock {
  const { files, data, directories, issues } = captureFolderSync(pkg.dir, 3);
  const manifest = validateRelease(data, BUILTIN_PACKAGE_NAME, directories, issues);
  if (manifest.version !== pkg.version) throw new Error(`${pkg.dir}: expected version ${pkg.version}, found ${manifest.version}`);
  const archive = packFiles(manifest.name, files.map((file) => ({ path: file.path, executable: file.executable, data: data.get(file.path)! })));
  const packages = { [BUILTIN_PACKAGE_NAME]: {
    source: { registry: registryUrl.replace(/\/+$/, ""), version: manifest.version, checksum: sha256Hex(archive) },
    requiredBy: [], main: [...manifest.main],
    files: files.map((file) => ({ path: file.path, sha256: file.sha256, executable: file.executable })),
  } };
  const conflicts = publicNameConflicts(packages, parseRequests(requestsText), true);
  if (conflicts.length) throw new FormatError(conflicts.map(({ name, requirements }) => ({
    path: name, rule: "alias", message: (requirements.length > 1 ? "name collision between " : "")
      + requirements.map(({ by, requirement }) => `${by}: ${requirement}`).join(", "),
  })), "spex.yaml");
  return { format: 2, requests: requestsDigest(requestsText), packages };
}

/**
 * A host uses this for the initial global environment (DR-165).
 * Add the built-in request if missing, including the supplied Space
 * where the manifest names none. If this is the only request and no
 * lock exists, write the lock so both files can be committed together.
 * Return whether `spex.yaml` was written.
 */
export function prepareBuiltinEnvironment(root: string, pkg: BuiltinPackage, registryUrl: string, space: string | null = null): boolean {
  // Startup never edits inputs or creates requests from an incompatible seed.
  const manifest = readReleaseManifestSync(pkg.dir, BUILTIN_PACKAGE_NAME);
  if (manifest.version !== pkg.version) throw new Error(`${pkg.dir}: expected version ${pkg.version}, found ${manifest.version}`);
  const pending = builtinRequest(root, pkg.version, space);
  if (!pending) return false;
  const lockFile = join(root, "spex.lock");
  if (existsSync(lockFile)) return pending.write();
  const { text } = pending;
  const parsed = parseRequests(text);
  const request = parsed.packages[BUILTIN_PACKAGE_NAME];
  if (!request || !("version" in request) || !satisfies(pkg.version, parseRequirement(request.version))
    || Object.keys(parsed.packages).length !== 1 || Object.keys(manifest.dependencies).length !== 0) return pending.write();
  const lock = builtinLock(pkg, parsed.registry ?? PUBLIC_REGISTRY_ORIGIN, text);
  const wrote = pending.write();
  try {
    // Written only where no lock stands yet (DR-111).
    writeVersionedBytes(lockFile, serializeLock(lock), null);
  } catch (error) {
    // The first resolve writes it instead.
    console.error(`spex: ${root} holds no lock yet: ${error instanceof Error ? error.message : String(error)}`);
  }
  return wrote;
}

/** Whether another writer changed a file first or is changing it now
 * (storage-69): its file stands as that writer leaves it. */
const overtaken = (error: unknown): boolean => error instanceof VersionConflictError || error instanceof FileBusyError;

/**
 * Move an environment's built-in lock to `registryUrl` where it is
 * still the one a pairing prepared (DR-127): `spex.yaml`
 * requesting the built-in spec package alone, and `spex.lock` exactly
 * the built-in lock at the registry it records — another than
 * `registryUrl`, or that one while `spex.yaml` does not name `space`.
 * A lock holding anything else — another release, another package, a
 * resolution of the reader's — is left as it is. Where `space` is given
 * — the instance placed at — `spex.yaml` names it first, and the lock
 * follows its bytes (DR-165).
 * Written under the versions read, a file changed meanwhile left
 * standing (DR-111). Returns whether it wrote.
 */
export function rehomeBuiltinLock(root: string, pkg: BuiltinPackage, registryUrl: string, space: string | null = null): boolean {
  const target = registryUrl.replace(/\/+$/, "");
  const lockFile = join(root, "spex.lock");
  const requests = readVersioned(join(root, "spex.yaml"));
  const locked = readVersioned(lockFile);
  if (requests.bytes === null || locked.bytes === null) return false;
  const text = requests.bytes.toString("utf8");
  const current = locked.bytes.toString("utf8");
  const parsed = parseRequests(text);
  const lock = parseLock(current);
  if (parsed.registry !== undefined) return false;
  const requested = Object.keys(parsed.packages);
  if (requested.length !== 1 || requested[0] !== BUILTIN_PACKAGE_NAME) return false;
  const source = lock.packages[BUILTIN_PACKAGE_NAME]?.source;
  if (Object.keys(lock.packages).length !== 1 || !source || !isRegistrySource(source)) return false;
  // Nothing to move where the lock records the target already and
  // `spex.yaml` names the instance placed at, or none is given.
  const naming = space !== null && parseRequests(text).space !== space;
  if (source.registry === target && !naming) return false;
  if (current !== serializeLock(builtinLock(pkg, source.registry, text))) return false;
  let next = text;
  if (naming) {
    const doc = parseDocument(text);
    setSpaceIn(doc, space);
    next = doc.toString({ lineWidth: 0 });
    parseRequests(next);
    try { writeVersionedBytes(join(root, "spex.yaml"), next, requests.version); }
    catch (error) {
      if (overtaken(error)) return false;
      throw error;
    }
  }
  try {
    writeVersionedBytes(lockFile, serializeLock(builtinLock(pkg, target, next)), locked.version);
  } catch (error) {
    if (overtaken(error)) return false;
    throw error;
  }
  return true;
}

/**
 * Request the built-in spec package at a caret requirement in an
 * environment's `spex.yaml` at its root where it is not requested: written synchronously, so a clone's
 * first commit already holds it; comments and key order of an existing
 * file are kept, and the file is written under the version read, so a
 * file changed meanwhile is refused as a conflict (DR-111). Where `space` is given and the file
 * names none, the request names it as the environment's instance
 * (environments-2, DR-165). Report incompatible inputs before writing
 * and leave a missing root alone. Returns whether it wrote.
 */
export function ensureBuiltinRequest(root: string, version: string, space: string | null = null): boolean {
  return builtinRequest(root, version, space)?.write() ?? false;
}

/** Keep a new request in memory until startup has checked the names
 * of the release it is about to lock (environments-6). */
function builtinRequest(root: string, version: string, space: string | null) {
  if (!existsSync(root)) return null;
  const file = join(root, "spex.yaml");
  const lock = readVersioned(join(root, "spex.lock"));
  if (lock.bytes !== null) parseLock(lock.bytes.toString("utf8"));
  const read = readVersioned(file);
  const text = read.bytes === null ? "" : read.bytes.toString("utf8");
  if (read.bytes !== null && parseRequests(text).packages[BUILTIN_PACKAGE_NAME]) return { text, write: () => false };
  const doc = text.trim() === "" ? new Document({ format: 2, packages: {} }) : parseDocument(text);
  if (read.bytes === null) setRegistryIn(doc, PUBLIC_REGISTRY_ORIGIN);
  if (space !== null && !doc.has("space")) setSpaceIn(doc, space);
  if (!isMap(doc.get("packages", true))) doc.set("packages", doc.createNode({}));
  doc.setIn(["packages", BUILTIN_PACKAGE_NAME], doc.createNode({ version: `^${version}` }));
  const next = doc.toString({ lineWidth: 0 });
  parseRequests(next);
  return {
    text: next,
    write() {
      writeVersionedBytes(file, next, read.version);
      return true;
    },
  };
}

/**
 * Prepare a new project's environment at pairing (DR-165). Start with
 * the public registry (environments-38) and no requests. The global
 * environment supplies the built-in playbooks. Name the project's
 * Space where it has one.
 * Leave a missing root or an existing `spex.yaml` alone. Exclusive
 * creation preserves a concurrent write. Return whether we wrote it.
 */
export function prepareProjectEnvironment(root: string, space: string | null = null): boolean {
  if (!existsSync(root)) return false;
  const lock = readVersioned(join(root, "spex.lock"));
  if (lock.bytes !== null) parseLock(lock.bytes.toString("utf8"));
  const existing = readVersioned(join(root, "spex.yaml"));
  if (existing.bytes !== null) {
    parseRequests(existing.bytes.toString("utf8"));
    return false;
  }
  const doc = new Document({ format: 2, ...(space !== null ? { space } : {}), registry: PUBLIC_REGISTRY_ORIGIN, packages: {} });
  const text = doc.toString({ lineWidth: 0 });
  parseRequests(text);
  try {
    writeVersionedBytes(join(root, "spex.yaml"), text, null);
  } catch (error) {
    if (overtaken(error)) return false;
    throw error;
  }
  return true;
}

/** A registry that answers `sublang/playbooks` from the built-in source
 * first — offline, from what this device seeded — and everything else
 * from the remote registry, whose URL the lock records. */
export function compositeRegistry(builtin: RegistrySource, remote: RegistrySource): RegistrySource {
  async function builtinHas(name: string, version: string): Promise<boolean> {
    if (name !== BUILTIN_PACKAGE_NAME) return false;
    try {
      return (await builtin.index(name)).versions.some((entry) => entry.version === version);
    } catch {
      return false;
    }
  }
  return {
    url: remote.url,
    async index(name) {
      if (name === BUILTIN_PACKAGE_NAME) {
        const index = await builtin.index(name).catch(() => null);
        if (index && index.versions.length > 0) return index;
      }
      return remote.index(name);
    },
    async version(name, version) {
      return (await builtinHas(name, version)) ? builtin.version(name, version) : remote.version(name, version);
    },
    async file(name, version, path) {
      return (await builtinHas(name, version)) ? builtin.file(name, version, path) : remote.file(name, version, path);
    },
    async archive(name, version) {
      return (await builtinHas(name, version)) ? builtin.archive(name, version) : remote.archive(name, version);
    },
    publish: (name, version, tgz) => remote.publish(name, version, tgz),
    async search(query) {
      const local = await builtin.search(query).catch(() => [] as SearchResult[]);
      let far: SearchResult[];
      try {
        far = await remote.search(query);
      } catch (error) {
        // Offline, the built-in spec package still answers.
        if (local.length > 0) return local;
        throw error;
      }
      return [...local, ...far.filter((result) => !local.some((item) => item.name === result.name))];
    },
  };
}
