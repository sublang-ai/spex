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
import { checkRequestFolders, isGitRequest, isInsidePath, isPathRequest, isRegistryRequest, parseRequests, parseRequestsValue, requestsDigest, type Request, type Requests } from "./requests.js";
import { compareVersions, isVersion, parseRequirement, satisfies, type Requirement } from "./semver.js";

export interface ConflictRequirement {
  /** The spec package stating it, or `spex.yaml` for a request. */
  by: string;
  /** The release stating a dependency, including a candidate rejected during search. */
  version?: string;
  requirement: string;
  /** The request and intermediate releases leading to an indirect requirer. */
  via?: { name: string; version: string }[];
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

/** A higher release ruled out by the registry's answer for a dependency.
 * These notices belong to the search, never to the lock. */
export interface SkippedRelease {
  name: string;
  version: string;
  dependency: string;
  requirement: string;
  answer: RegistryError;
}

export type ResolveResult = { ok: true; lock: Lock; skipped?: SkippedRelease[] } | { ok: false; conflicts: Conflict[] };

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
  /** Optional trial limit. By default the search runs to a solution or conflict. */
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
  if (input.pathRoot !== null && !input.confined) checkRequestFolders(requests, input.pathRoot);
  const requested = Object.keys(requests.packages).sort();
  const fixed = new Map<string, Fixed>();
  for (const name of requested) {
    const loaded = await loadFixed(name, requests.packages[name]!, input);
    if (loaded) fixed.set(name, loaded);
  }

  const indexes = new Map<string, VersionIndexEntry[]>();
  const assigned = new Map<string, Candidate>();

  // A package's first assigned parent introduced it to the search. That
  // parent was assigned earlier, even when a later edge closes a cycle.
  function origin(by: string): NonNullable<ConflictRequirement["via"]> {
    const via = [];
    while (!requests.packages[by]) {
      const parent = [...assigned].find(([, release]) => release.dependencies[by] !== undefined);
      if (!parent) break;
      by = parent[0];
      via.push({ name: by, version: parent[1].version });
    }
    return via.reverse();
  }
  function traced(need: ConflictRequirement): ConflictRequirement {
    if (need.by === REQUESTS_FILE || need.via) return need;
    const via = origin(need.by);
    return via.length ? { ...need, via } : need;
  }
  // Cache the answer once, but retain the requiring releases from every
  // branch. A direct request cannot disappear by changing its parents.
  const unlisted = new Map<string, { answer: RegistryError; parents: Map<string, RequiringRelease> }>();
  function parent(need: ConflictRequirement): RequiringRelease {
    const release = traced(need);
    const source = requests.packages[release.via?.[0].name ?? need.by];
    return source && isPathRequest(source) ? { ...release, folder: source.path } : release;
  }
  async function loadIndex(name: string, requirements: ConflictRequirement[]): Promise<void> {
    if (!indexes.has(name)) {
      try {
        indexes.set(name, (await registry.index(name)).versions);
      } catch (error) {
        if (requests.packages[name] || !(error instanceof RegistryError)) throw error;
        if (error.kind === "forbidden" && error.code !== "reauth_required") {
          throw new MissingDependencyError(error, requirements.map(parent));
        }
        // The client also uses not_found for a suppressed release (410).
        if (error.status !== 404 || error.code !== "not_found") throw error;
        unlisted.set(name, { answer: error, parents: new Map() });
        indexes.set(name, []);
      }
    }
    const missing = unlisted.get(name);
    if (missing) {
      for (const need of requirements) missing.parents.set(`${need.by}@${need.version}`, parent(need));
    }
  }

  const failures = new Map<string, Conflict>();
  type Pending = { by: string; needs: ConflictRequirement[]; via: ReturnType<typeof origin> };
  const siblings = new Map<Conflict, { pending: Pending[]; chosen?: string }>();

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

  function pendingPackages(): string[] {
    const dependencies = new Set<string>();
    for (const candidate of assigned.values()) {
      for (const dependency of Object.keys(candidate.dependencies)) {
        if (!requests.packages[dependency] && !assigned.has(dependency)) dependencies.add(dependency);
      }
    }
    return [...requested.filter((name) => !assigned.has(name)), ...[...dependencies].sort()];
  }

  function fail(name: string, requirements: ConflictRequirement[], incompatible?: VersionIndexEntry[]): void {
    const request = requests.packages[name];
    const extra: ConflictRequirement[] = [];
    if (request && isPathRequest(request)) extra.push({ by: REQUESTS_FILE, requirement: `path ${request.path} at ${fixed.get(name)?.release.manifest.version}` });
    if (request && isGitRequest(request)) extra.push({ by: REQUESTS_FILE, requirement: `git ${request.git} at ${request.rev} (${fixed.get(name)?.release.manifest.version})` });
    const needs = [...extra, ...requirements];
    const key = needs.map(({ by, version, requirement }) => `${by}@${version ?? ""}:${requirement}`).sort().join("\u0000");
    const id = `${name}\u0000${key}`;
    if (failures.has(id)) return;
    const conflict = { name, requirements: needs.map(traced),
      ...(incompatible && { incompatible: incompatible.map(({ version, format }) => ({ version, format })) }) };
    failures.set(id, conflict);
    // A contradiction can cut off another required branch before its
    // index is read. Save its constraints, but don't fetch it for a
    // branch the search may yet replace with a working solution.
    if (needs.length < 2 || incompatible || unlisted.has(name)) return;
    const pending = pendingPackages()
      .filter((by) => by !== name && !needs.some((need) => need.by === by))
      .map((by) => ({ by, needs: requirementsOn(by).map(traced), via: origin(by) }));
    if (pending.length) siblings.set(conflict, { pending, chosen: assigned.get(name)?.version });
  }

  function candidates(name: string, requirements: ConflictRequirement[]): { found: Candidate[]; incompatible?: VersionIndexEntry[] } {
    const parsed: Requirement[] = requirements.map((entry) => parseRequirement(entry.requirement));
    const own = fixed.get(name);
    if (own) {
      const candidate = candidateOfFixed(own);
      return { found: parsed.every((requirement) => satisfies(candidate.version, requirement)) ? [candidate] : [] };
    }
    const entries = indexes.get(name)!;
    const { compatible, incompatible: skipped } = matchingVersions(entries, parsed);
    const found = compatible
      .filter((entry) => !entry.suppressed)
      .sort((a, b) => compareVersions(b.version, a.version))
      .map((entry) => ({ version: entry.version, dependencies: entry.dependencies, entry }));
    return { found, incompatible: compatible.length === 0 && skipped.length > 0 ? skipped : undefined };
  }

  // After a dead end, check shared dependencies before trying the next
  // combination. Only use indexes the search has already read. A pending
  // package constrains a dependency only if *every* choice requires it.
  function blocked(pending: string[]): boolean {
    const forced = new Map<string, ConflictRequirement[][]>();
    for (const by of pending) {
      if (!fixed.has(by) && !indexes.has(by)) continue;
      const { found } = candidates(by, requirementsOn(by));
      if (!found.length) continue;
      for (const name of Object.keys(found[0].dependencies)) {
        if (!assigned.has(name) && !indexes.get(name)?.length) continue;
        if (!found.every((candidate) => candidate.dependencies[name] !== undefined)) continue;
        const groups = forced.get(name) ?? [];
        groups.push(found.map(({ version, dependencies }) => ({ by, version, requirement: dependencies[name] })));
        forced.set(name, groups);
      }
    }
    for (const [name, groups] of forced) {
      const needs = requirementsOn(name);
      if (needs.length + groups.length < 2) continue;
      // One version must satisfy the assigned releases and at least one
      // alternative per pending parent. Count even yanked and older-format
      // matches here: eligibility and format errors belong to the search.
      const chosen = assigned.get(name);
      const versions = chosen ? [chosen] : indexes.get(name)!;
      if (versions.some(({ version }) => isVersion(version)
        && needs.every((need) => satisfies(version, need.requirement))
        && groups.every((group) => group.some((need) => satisfies(version, need.requirement))))) continue;
      fail(name, [...needs, ...groups.flat()]);
      return true;
    }
    return false;
  }

  const hasExact = (needs: ConflictRequirement[]) =>
    needs.some(({ requirement }) => parseRequirement(requirement).op === "exact");

  // Explain a failed search from indexes only. Count a sibling as a
  // blocker only if every eligible choice independently rejects the
  // chosen version. Follow unambiguous branches once, including cycles.
  async function completeConflict(conflict: Conflict): Promise<void> {
    const rest = siblings.get(conflict);
    if (!rest) return;
    const { name, requirements } = conflict;
    const seen = new Set([name, ...requirements.map(({ by }) => by), ...rest.pending.map(({ by }) => by)]);
    for (const { by, needs, via } of rest.pending) {
      if (!fixed.has(by)) await loadIndex(by, needs);
      const choices = candidates(by, needs).found.filter((entry) => !entry.entry?.yanked || hasExact(needs));
      if (!choices.length) continue;
      if (choices.every(({ dependencies }) => dependencies[name] !== undefined
        && (!rest.chosen || !satisfies(rest.chosen, dependencies[name])))) {
        for (const { version, dependencies } of choices) {
          requirements.push({ by, version, requirement: dependencies[name], ...(via.length && { via }) });
        }
      }
      if (choices.length !== 1) continue;
      const { version, dependencies } = choices[0]!;
      for (const [child, requirement] of Object.entries(dependencies)) {
        if (seen.has(child) || requests.packages[child] || via.some((step) => step.name === child)) continue;
        seen.add(child);
        const need = { by, version, requirement, ...(via.length && { via }) };
        rest.pending.push({ by: child, needs: [need], via: [...via, { name: by, version }] });
      }
    }
  }
  const deferred = new Map<string, string>();

  // A range cannot select a yanked version on its own. While waiting for
  // a pin, stop as soon as no remaining package can introduce one. Do
  // not fetch new indexes or follow the yanked release's own dependencies.
  function canStillPin(target: string, version: string, pending: string[]): boolean {
    const reachable = new Set(pending);
    for (const by of reachable) {
      if (by === target || assigned.has(by)) continue;
      if (!fixed.has(by) && !indexes.has(by)) return true;
      for (const candidate of candidates(by, requirementsOn(by)).found) {
        for (const [name, requirement] of Object.entries(candidate.dependencies)) {
          if (name !== target) reachable.add(name);
          else if (parseRequirement(requirement).op === "exact" && satisfies(version, requirement)) return true;
        }
      }
    }
    return false;
  }

  const { maxSteps } = input;
  let steps = 0;
  async function solve(): Promise<boolean> {
    const pending = pendingPackages();
    if (!pending.length) return true;
    if (failures.size && blocked(pending)) return false;
    for (const [pkg, version] of deferred) {
      if (!assigned.has(pkg) && !hasExact(requirementsOn(pkg)) && !canStillPin(pkg, version, pending)) return false;
    }
    const name = pending.find((pkg) => !deferred.has(pkg) || hasExact(requirementsOn(pkg)));
    if (name === undefined) return false;
    const requirements = requirementsOn(name);
    if (!fixed.has(name)) await loadIndex(name, requirements);
    const { found, incompatible } = candidates(name, requirements);
    const reserved = deferred.get(name);
    const exact = hasExact(requirements);
    let tried = false;
    for (const candidate of found) {
      if (reserved && reserved !== candidate.version) continue;
      const wait = candidate.entry?.yanked && !exact;
      if (wait && pending.length === 1) continue;
      if (!reserved && maxSteps !== undefined && ++steps > maxSteps) {
        throw new ResolveError("bound", name, `resolution stopped at the limit of ${maxSteps} candidate trials`);
      }
      // Keep the version's place in highest-first order, but don't follow
      // its dependencies unless another release supplies the exact pin.
      if (wait) {
        deferred.set(name, candidate.version);
        if (await solve()) return true;
        deferred.delete(name);
        continue;
      }
      tried = true;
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
    if (!tried) fail(name, requirements, incompatible);
    return false;
  }

  if (!(await solve())) {
    const missing = unlisted.values().next().value;
    if (missing) throw new MissingDependencyError(missing.answer, [...missing.parents.values()]);
    const conflicts = [...failures.values()];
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
      } else await completeConflict(conflict);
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
  const skipped = new Map<string, SkippedRelease>();
  for (const [dependency, { answer, parents }] of unlisted) {
    for (const [id, { by, version, requirement }] of parents) {
      const chosen = assigned.get(by);
      if (chosen && version && compareVersions(version, chosen.version) > 0 && !skipped.has(id)) {
        skipped.set(id, { name: by, version, dependency, requirement, answer });
      }
    }
  }
  const digest = requestsDigest(input.requestsText ?? JSON.stringify(requests));
  return { ok: true, lock: { format: 2, requests: digest, packages }, ...(skipped.size && { skipped: [...skipped.values()] }) };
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
