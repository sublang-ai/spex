// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Resolve whole packages from indexes (environments-5, DR-266).
// Choose versions before reading manifests or checking public names.
// An invalid alias or a conflict cannot silently downgrade a package.

import { isDeepStrictEqual } from "node:util";
import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve as resolvePath, sep } from "node:path";

import { FormatError, type Issue } from "./format.js";
import { readReleaseFolder, validateInventory, type PackageRelease } from "./release.js";
import { byPath } from "./capture.js";
import { sha256 } from "../files.js";
import { canonicalOrigin } from "../instance.js";
import { publicEntries } from "./exports.js";
import type { GitCredential, GitSource } from "./git-source.js";
import { isRegistrySource, type Lock, type Resolution, type SourceLock } from "./lock.js";
import { ownFolderIssue, ownPathIssue, ownPathMessage, type OwnPathIssue } from "./own-paths.js";
import { RegistryError, type RegistrySource, type VersionIndexEntry, KNOWN_FORMAT } from "./registry.js";
import { isGitRequest, isInsidePath, isPathRequest, isRegistryRequest, parseRequests, parseRequestsValue, requestsDigest, type Request, type Requests } from "./requests.js";
import { compareVersions, isVersion, parseRequirement, satisfies, type Requirement } from "./semver.js";

export interface ConflictRequirement {
  /** The spec package stating it, or `spex.yaml` for a request. */
  by: string;
  /** The release stating a dependency, including a candidate rejected during search. */
  version?: string;
  requirement: string;
}

export interface Conflict {
  name: string;
  requirements: ConflictRequirement[];
  /** Placement failures concern the chosen releases, after version selection. */
  placement?: { kind: "collision" } | { kind: "alias"; path: string; targets: string[] };
  /** Only these incompatible releases met this branch's requirements. */
  incompatible?: Pick<VersionIndexEntry, "version" | "format">[];
  /** The readable index when a registry requirement failed on its own. */
  versions?: Pick<VersionIndexEntry, "version" | "yanked" | "suppressed">[];
  /** The individually unmet direct request when other requirements are present. */
  unmatched?: ConflictRequirement;
}

export type ResolveResult = { ok: true; lock: Lock } | { ok: false; conflicts: Conflict[] };

export interface ResolveInput {
  requests: Requests;
  /** The `spex.yaml` text the requests were read from: the lock's
   * `requests` digest is taken over these bytes. */
  requestsText?: string;
  registry: RegistrySource;
  /** The folder a request's `path` is relative to (environments-2): the
   * paired working folder's root, or the global records repository's; null
   * where this device has none. */
  pathRoot: string | null;
  /** Whether `pathRoot` is the global records repository, whose requests by
   * path name only a folder that syncs with it. */
  confined?: boolean;
  git: GitSource;
  /** The credential for a Git repository, where one applies. */
  gitCredential?: (repo: string) => Promise<GitCredential | undefined>;
  /** The lock being replaced. A resolve takes the highest solution
   * whatever it holds (DR-104); a registry package resolving to the
   * version and checksum it records keeps the registry it records
   * (environments-5). */
  previous?: Lock;
  /** A bound on candidate trials before the search gives up. */
  maxSteps?: number;
}

export type ResolveErrorKind = "no_working_folder" | "path_outside" | "path_confined" | "path_missing" | "not_a_package" | "name_mismatch" | "bound";

/** What a host needs to phrase a resolution's refusal in its own words:
 * the request's folder or Git repository at its revision; whether the
 * folder itself is missing; the package a folder holds in place of the
 * one asked; the issues of a `meta.yaml` that does not read; and the
 * reason the global records repository refuses a folder. */
export interface ResolveErrorDetail {
  path?: string;
  git?: string;
  rev?: string;
  folderMissing?: boolean;
  found?: string;
  issues?: string;
  /** Keep the original issues for hosts that give per-file recovery advice. */
  releaseIssues?: Issue[];
  legacyRelease?: boolean;
  confined?: OwnPathIssue;
}

export class ResolveError extends Error {
  constructor(readonly kind: ResolveErrorKind, readonly packageName: string | undefined, message: string, readonly detail: ResolveErrorDetail = {}) {
    super(message);
    this.name = "ResolveError";
  }
}

/** A `meta.yaml`'s issues as one cause. */
const issuesText = (error: FormatError): string =>
  error.issues.map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message)).join("; ");

/** Where the request file names spec packages in a conflict report. */
export const REQUESTS_FILE = "spex.yaml";

interface Fixed {
  kind: "path" | "git";
  release: PackageRelease;
  /** The request's path, for a path source. */
  path?: string;
  repo?: string;
  commit?: string;
  subpath?: string;
}

interface Candidate {
  version: string;
  dependencies: Record<string, string>;
  entry?: VersionIndexEntry;
  fixed?: Fixed;
}

/** A path the global records repository refuses, in the library's words, with its reason for a host to phrase. */
function confinedError(name: string, path: string, issue: OwnPathIssue): ResolveError {
  return new ResolveError("path_confined", name, ownPathMessage(name, path, issue), { path, confined: issue });
}

/** A release read from a request's folder; one whose `meta.yaml` does not
 * read is no package, named with where it was asked. */
async function readRequested(name: string, dir: string, where: string, detail: ResolveErrorDetail): Promise<PackageRelease> {
  try {
    return await readReleaseFolder(dir);
  } catch (error) {
    if (!(error instanceof FormatError)) throw error;
    const issues = detail.git && error.issues.some((issue) => issue.rule === "format")
      ? "use a Git revision containing a migrated format 3 folder" : issuesText(error);
    throw new ResolveError("not_a_package", name, `${name}: ${where} is not a package: ${issues}`, {
      ...detail, issues, releaseIssues: error.issues, legacyRelease: error.legacyRelease,
    });
  }
}

async function loadFixed(name: string, request: Request, input: ResolveInput): Promise<Fixed | undefined> {
  if (isPathRequest(request)) {
    const root = input.pathRoot;
    const path = request.path;
    if (root === null) throw new ResolveError("no_working_folder", name, `${name} is added from a folder, and this project has no folder on this computer`, { path });
    const place = input.confined ? "your Personal records" : "the project folder";
    if (!isInsidePath(path)) throw new ResolveError("path_outside", name, `${name}: ${path} is outside ${place}`, { path });
    const dir = resolvePath(root, path);
    const inside = relative(resolvePath(root), dir);
    if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) throw new ResolveError("path_outside", name, `${name}: ${path} is outside ${place}`, { path });
    if (input.confined) {
      const issue = ownPathIssue(root, path);
      if (issue) throw confinedError(name, path, issue);
    }
    if (!existsSync(join(dir, "meta.yaml"))) {
      const folderMissing = !existsSync(dir);
      throw new ResolveError("path_missing", name, folderMissing ? `${name}: no folder at ${path}` : `${name}: ${path} has no meta.yaml`, { path, folderMissing });
    }
    // A link may not lead the path out of the folder either.
    const real = relative(realpathSync(root), realpathSync(dir));
    if (real === ".." || real.startsWith(`..${sep}`) || isAbsolute(real)) throw new ResolveError("path_outside", name, `${name}: ${path} leads out of ${place} through a link`, { path });
    const release = await readRequested(name, dir, path, { path });
    // The global records repository syncs the files it tracks.
    if (input.confined) {
      const issue = ownFolderIssue(root, request.path, release.files.map((file) => file.path));
      if (issue) throw confinedError(name, request.path, issue);
    }
    const found = `${release.manifest.org}/${release.manifest.name}`;
    if (found !== name) throw new ResolveError("name_mismatch", name, `${name}: the folder ${path} holds ${found}`, { path, found });
    return { kind: "path", release, path };
  }
  if (isGitRequest(request)) {
    const credential = input.gitCredential ? await input.gitCredential(request.git) : undefined;
    const { commit, dir } = await input.git.fetch(request.git, request.rev, credential);
    const releaseDir = request.path ? join(dir, ...request.path.split("/")) : dir;
    const detail: ResolveErrorDetail = { git: request.git, rev: request.rev, ...(request.path ? { path: request.path } : {}) };
    const where = `${request.git} at ${request.rev}${request.path ? `, folder ${request.path}` : ""}`;
    if (!existsSync(join(releaseDir, "meta.yaml"))) throw new ResolveError("path_missing", name, `${name}: ${where} holds no package`, detail);
    const subdir = relative(realpathSync(dir), realpathSync(releaseDir));
    if (subdir === ".." || subdir.startsWith(`..${sep}`) || isAbsolute(subdir)) {
      throw new ResolveError("path_outside", name, `${name}: ${where} leads out of the repository`, detail);
    }
    const release = await readRequested(name, releaseDir, where, detail);
    const found = `${release.manifest.org}/${release.manifest.name}`;
    if (found !== name) throw new ResolveError("name_mismatch", name, `${name}: ${where} holds ${found}`, { ...detail, found });
    return { kind: "git", release, repo: request.git, commit, ...(request.path ? { subpath: request.path } : {}) };
  }
  return undefined;
}

function candidateOfFixed(fixed: Fixed): Candidate {
  const { manifest } = fixed.release;
  return { version: manifest.version, dependencies: manifest.dependencies, fixed };
}

/** The registry a registry package keeps from the lock being replaced:
 * the one that lock records for it where it records the same version
 * and checksum (environments-5), as its instance's canonical origin
 * (environments-3); none where it records another release, or a
 * registry that names no origin. */
function keptRegistry(previous: Lock | undefined, name: string, version: string, checksum: string): string | undefined {
  const source = previous?.packages[name]?.source;
  if (source === undefined || !isRegistrySource(source) || source.version !== version || source.checksum !== checksum) return undefined;
  try { return canonicalOrigin(source.registry); } catch { return undefined; }
}

/** The index chose the release. Its version record binds the inventory,
 * and the inventory binds the manifest that declares the public paths. */
async function registryRelease(registry: RegistrySource, name: string, entry: VersionIndexEntry) {
  const { version } = entry;
  const resource = await registry.version(name, version);
  const invalid = (why: string) => new RegistryError("unreadable", name, `${name} ${version}: ${why}`);
  if (resource.suppressed) throw new RegistryError("unavailable", name, `${name} ${version} is suppressed`, "suppressed", undefined, { version, status: 200, registry: registry.url });
  if (`${resource.org}/${resource.name}` !== name || resource.version !== version
    || resource.format !== entry.format || resource.checksum !== entry.checksum
    || resource.yanked !== entry.yanked || !isDeepStrictEqual(resource.dependencies, entry.dependencies)) {
    throw invalid("the version record disagrees with the index");
  }
  const files = resource.files;
  const listed = files?.find((file) => file.path === "meta.yaml");
  if (!files || !listed) throw invalid("the release lists no meta.yaml");
  const bytes = Buffer.from(await registry.file(name, version, "meta.yaml"));
  if (bytes.length !== listed.size || sha256(bytes) !== listed.sha256) throw invalid("meta.yaml does not match its listed size or digest");
  try {
    const manifest = validateInventory(bytes, files.map((file) => file.path), name);
    if (manifest.version !== version || !isDeepStrictEqual(manifest.dependencies, entry.dependencies)) {
      throw invalid("meta.yaml disagrees with the index");
    }
    return { manifest, files };
  } catch (error) {
    if (!(error instanceof FormatError)) throw error;
    throw invalid(issuesText(error));
  }
}

/** A format mismatch is distinct from a version conflict. Only inspect
 * the common version and format fields of an incompatible entry. */
export function matchingVersions(entries: VersionIndexEntry[], requirements: Requirement[]) {
  const matching = entries.filter((entry) => isVersion(entry.version)
    && requirements.every((requirement) => satisfies(entry.version, requirement)));
  const compatible = matching.filter((entry) => entry.format === KNOWN_FORMAT);
  return { compatible, incompatible: matching.filter((entry) => entry.format !== KNOWN_FORMAT) };
}

export class IncompatibleReleasesError extends RegistryError {
  constructor(name: string, readonly releases: Pick<VersionIndexEntry, "version" | "format">[]) {
    const versions = releases.map(({ version, format }) => `${version} (format ${format})`).join(", ");
    super("format", name, `${name}: ${versions} — require a compatible format 3 release`);
  }
}

type RequiringRelease = ConflictRequirement & { folder?: string };

/** A dependency hidden from or refused to this reader is still a registry
 * refusal. Keep the releases that led to it when resolution failed. */
export class MissingDependencyError extends RegistryError {
  constructor(error: RegistryError, readonly requiredBy: RequiringRelease[]) {
    super(error.kind, error.packageName, error.message, error.code, error.details, error);
    this.cause = error;
  }
}

/** Resolve requests into a lock (environments-5, environments-6). */
export async function resolve(input: ResolveInput): Promise<ResolveResult> {
  const { registry } = input;
  const requests = parseRequestsValue(input.requests);
  if (input.requestsText !== undefined && !isDeepStrictEqual(requests, parseRequests(input.requestsText))) {
    throw new Error("the requests differ from the supplied spex.yaml bytes");
  }
  const requested = Object.keys(requests.packages).sort();
  const fixed = new Map<string, Fixed>();
  for (const name of requested) {
    const loaded = await loadFixed(name, requests.packages[name]!, input);
    if (loaded) fixed.set(name, loaded);
  }

  const indexes = new Map<string, VersionIndexEntry[]>();
  // The packages the registry does not list to this reader — absent, or
  // private to others — with its answer: a search finding no solution
  // through one of them says the registry's answer, not a conflict, so a
  // host can tell the reader to sign in (environments-12).
  const unlisted = new Map<string, RegistryError>();
  async function indexOf(name: string): Promise<VersionIndexEntry[]> {
    const cached = indexes.get(name);
    if (cached) return cached;
    let entries: VersionIndexEntry[];
    try {
      entries = (await registry.index(name)).versions;
    } catch (error) {
      if (!(error instanceof RegistryError && error.kind === "not_found")) throw error;
      unlisted.set(name, error);
      entries = [];
    }
    indexes.set(name, entries);
    return entries;
  }

  const assigned = new Map<string, Candidate>();
  const failures: Conflict[] = [];

  function requirementsOn(name: string): ConflictRequirement[] {
    const out: ConflictRequirement[] = [];
    const request = requests.packages[name];
    if (request && isRegistryRequest(request)) out.push({ by: REQUESTS_FILE, requirement: request.version });
    for (const [by, candidate] of assigned) {
      const requirement = candidate.dependencies[name];
      if (requirement !== undefined) out.push({ by, version: candidate.version, requirement });
    }
    return out;
  }

  function pickNext(): string | undefined {
    for (const name of requested) if (!assigned.has(name)) return name;
    let next: string | undefined;
    for (const candidate of assigned.values()) {
      for (const dependency of Object.keys(candidate.dependencies)) {
        if (!assigned.has(dependency) && (next === undefined || dependency < next)) next = dependency;
      }
    }
    return next;
  }

  function fail(name: string, requirements: ConflictRequirement[], incompatible?: VersionIndexEntry[]): void {
    const request = requests.packages[name];
    const extra: ConflictRequirement[] = [];
    if (request && isPathRequest(request)) extra.push({ by: REQUESTS_FILE, requirement: `path ${request.path} at ${fixed.get(name)?.release.manifest.version}` });
    if (request && isGitRequest(request)) extra.push({ by: REQUESTS_FILE, requirement: `git ${request.git} at ${request.rev} (${fixed.get(name)?.release.manifest.version})` });
    failures.push({ name, requirements: [...extra, ...requirements],
      ...(incompatible && { incompatible: incompatible.map(({ version, format }) => ({ version, format })) }) });
  }

  async function candidates(name: string, requirements: ConflictRequirement[]): Promise<{ found: Candidate[]; incompatible?: VersionIndexEntry[] }> {
    const parsed: Requirement[] = requirements.map((entry) => parseRequirement(entry.requirement));
    const own = fixed.get(name);
    if (own) {
      const candidate = candidateOfFixed(own);
      return { found: parsed.every((requirement) => satisfies(candidate.version, requirement)) ? [candidate] : [] };
    }
    const entries = await indexOf(name);
    const { compatible, incompatible: skipped } = matchingVersions(entries, parsed);
    const found = compatible
      .filter((entry) => !entry.suppressed && (!entry.yanked || parsed.some((requirement) => requirement.op === "exact")))
      .sort((a, b) => compareVersions(b.version, a.version))
      .map((entry) => ({ version: entry.version, dependencies: entry.dependencies, entry }));
    return { found, incompatible: compatible.length === 0 && skipped.length > 0 ? skipped : undefined };
  }

  const maxSteps = input.maxSteps ?? 20000;
  let steps = 0;
  async function solve(): Promise<boolean> {
    const name = pickNext();
    if (name === undefined) return true;
    const requirements = requirementsOn(name);
    let choices;
    try {
      choices = await candidates(name, requirements);
    } catch (error) {
      if (!(error instanceof RegistryError && error.kind === "forbidden")) throw error;
      const parents = requirements.filter(({ by }) => by !== REQUESTS_FILE).map((entry) => {
        const source = requests.packages[entry.by];
        return { ...entry, ...(source && isPathRequest(source) ? { folder: source.path } : {}) };
      });
      if (parents.length) throw new MissingDependencyError(error, parents);
      throw error;
    }
    const { found, incompatible } = choices;
    if (found.length === 0) {
      fail(name, requirements, incompatible);
      return false;
    }
    for (const candidate of found) {
      steps += 1;
      if (steps > maxSteps) throw new ResolveError("bound", name, `no versions found that fit every package within ${maxSteps} tries`);
      const broken = Object.entries(candidate.dependencies)
        .find(([dependency, requirement]) => assigned.has(dependency) && !satisfies(assigned.get(dependency)!.version, requirement));
      if (broken) {
        fail(broken[0], [...requirementsOn(broken[0]), { by: name, version: candidate.version, requirement: broken[1] }]);
        continue;
      }
      assigned.set(name, candidate);
      if (await solve()) return true;
      assigned.delete(name);
    }
    return false;
  }

  if (!(await solve())) {
    const seen = new Set<string>();
    const conflicts: Conflict[] = [];
    for (const failure of failures) {
      const needs = failure.requirements.map(({ by, version, requirement }) => `${by}@${version ?? ""}:${requirement}`);
      const key = `${failure.name}\u0000${needs.sort().join("\u0000")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      conflicts.push(failure);
    }
    const missing = conflicts.find((conflict) => unlisted.has(conflict.name));
    if (missing) {
      const error = unlisted.get(missing.name)!;
      const parents = new Map<string, RequiringRelease>();
      for (const { name, requirements } of conflicts) {
        if (name !== missing.name) continue;
        for (const entry of requirements) {
          if (entry.by === REQUESTS_FILE) continue;
          const source = requests.packages[entry.by];
          const folder = source && isPathRequest(source) ? { folder: source.path } : {};
          parents.set(`${entry.by}@${entry.version}`, { ...entry, ...folder });
        }
      }
      if (parents.size) throw new MissingDependencyError(error, [...parents.values()]);
      throw error;
    }
    // Keep the standalone registry refusal. With competing failures the
    // host needs every branch's cause, regardless of traversal order.
    const only = conflicts.length === 1 ? conflicts[0] : undefined;
    if (only?.incompatible) throw new IncompatibleReleasesError(only.name, only.incompatible);
    for (const conflict of conflicts) {
      const entries = indexes.get(conflict.name);
      // A missing exact version (or another individually impossible need)
      // remains that cause even if a parent was assigned before it.
      const unmatched = entries && !conflict.incompatible && conflict.requirements.find(({ by, requirement }) => {
        if (conflict.requirements.length > 1 && by !== REQUESTS_FILE) return false;
        const parsed = parseRequirement(requirement);
        const { compatible, incompatible } = matchingVersions(entries, [parsed]);
        return (compatible.length > 0 || !incompatible.length)
          && !compatible.some((entry) => !entry.suppressed && (!entry.yanked || parsed.op === "exact"));
      });
      if (entries && unmatched) {
        conflict.versions = matchingVersions(entries, []).compatible.map(({ version, yanked, suppressed }) =>
          ({ version, yanked, suppressed }));
        if (conflict.requirements.length > 1) conflict.unmatched = unmatched;
      }
    }
    return { ok: false, conflicts };
  }

  // The solution stands: read each picked registry version's resource.
  const names = [...assigned.keys()].sort();
  const requiredBy = new Map<string, string[]>();
  for (const name of names) requiredBy.set(name, []);
  for (const [by, candidate] of assigned) {
    for (const dependency of Object.keys(candidate.dependencies)) requiredBy.get(dependency)?.push(by);
  }

  const packages: Record<string, Resolution> = {};
  for (const name of names) {
    const { fixed, entry, version } = assigned.get(name)!;
    const { manifest, files } = fixed?.release ?? await registryRelease(registry, name, entry!);
    let source: SourceLock;
    if (fixed?.kind === "path") {
      source = { path: fixed.path!, version, dependencies: manifest.dependencies };
    } else if (fixed) {
      source = { git: fixed.repo!, commit: fixed.commit!, ...(fixed.subpath ? { path: fixed.subpath } : {}) };
    } else {
      const checksum = entry!.checksum;
      source = { registry: keptRegistry(input.previous, name, version, checksum) ?? canonicalOrigin(registry.url), version, checksum };
    }
    const { main } = manifest;
    packages[name] = {
      source, requiredBy: requiredBy.get(name)!.sort(), main,
      files: fixed?.kind === "path" ? [] : files.map(({ path, sha256, executable }) =>
        ({ path, sha256, executable })).sort((a, b) => byPath(a.path, b.path)),
    };
  }
  const conflicts = publicNameConflicts(packages, requests, input.confined === true);
  if (conflicts.length) return { ok: false, conflicts };
  const digest = requestsDigest(input.requestsText ?? JSON.stringify(requests));
  return { ok: true, lock: { format: 2, requests: digest, packages } };
}

/** Check the chosen entries before either resolution or built-in startup
 * commits a lock. Only a global environment places the spec as a skill. */
export function publicNameConflicts(packages: Lock["packages"], requests: Requests, global: boolean): Conflict[] {
  const exported = new Map<string, ConflictRequirement[]>();
  const conflicts: Conflict[] = [];
  for (const [name, { main }] of Object.entries(packages)) {
    const alias = requests.packages[name]?.alias;
    const entries = publicEntries(name, main, alias);
    for (const path of Object.keys(alias ?? {})) {
      if (!main.includes(path)) conflicts.push({
        name, placement: { kind: "alias", path, targets: entries.map((entry) => entry.path) },
        requirements: [{ by: REQUESTS_FILE, requirement: `alias for non-public entry ${path}` }],
      });
    }
    for (const { path, exportedName } of entries) {
      if (path === "spec" && !global) continue;
      const list = exported.get(exportedName) ?? [];
      list.push({ by: name, requirement: path });
      exported.set(exportedName, list);
    }
  }
  for (const [name, requirements] of exported) {
    if (requirements.length > 1) conflicts.push({ name, placement: { kind: "collision" }, requirements });
  }
  return conflicts;
}
