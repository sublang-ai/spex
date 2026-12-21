// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Resolve whole packages from indexes (environments-5, DR-266).
// Choose versions before reading manifests or checking public names.
// An invalid alias or a conflict cannot silently downgrade a package.

import { setImmediate as yieldTurn } from "node:timers/promises";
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
  /** The release stating an indirect dependency. */
  requiredBy?: { name: string; version: string };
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

  // Requirements are a trail. Push an edge with the path that introduced
  // its parent, and pop it with that choice. A cycle never retraces itself.
  const incoming = new Map<string, ConflictRequirement[]>();
  for (const name of requested) {
    const request = requests.packages[name]!;
    incoming.set(name, isRegistryRequest(request) ? [{ by: REQUESTS_FILE, requirement: request.version }] : []);
  }
  function pathTo(name: string, needs: ConflictRequirement[]) {
    if (requests.packages[name]) return [];
    const first = needs[0]!;
    return [...first.via ?? [], { name: first.by, version: first.version! }];
  }

  // Cache the answer once, but retain the requiring releases from every
  // branch. A direct request cannot disappear by changing its parents.
  const unlisted = new Map<string, { answer: RegistryError; parents: Map<string, RequiringRelease> }>();
  function parent(need: ConflictRequirement): RequiringRelease {
    const source = requests.packages[need.via?.[0].name ?? need.by];
    return source && isPathRequest(source) ? { ...need, folder: source.path } : need;
  }
  async function loadIndex(name: string, requirements: ConflictRequirement[]): Promise<void> {
    if (fixed.has(name)) return;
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

  const hasExact = (needs: ConflictRequirement[]) =>
    needs.some(({ requirement }) => parseRequirement(requirement).op === "exact");
  const failures = new Map<string, Conflict>();
  type Branch = { by: string; needs: ConflictRequirement[] };
  const unexplored = new Map<Conflict, { branches: Branch[]; chosen?: string }>();

  function fail(name: string, incompatible?: VersionIndexEntry[]): void {
    const request = requests.packages[name];
    const needs: ConflictRequirement[] = [];
    if (request && isPathRequest(request)) needs.push({ by: REQUESTS_FILE, requirement: `path ${request.path} at ${fixed.get(name)?.release.manifest.version}` });
    if (request && isGitRequest(request)) needs.push({ by: REQUESTS_FILE, requirement: `git ${request.git} at ${request.rev} (${fixed.get(name)?.release.manifest.version})` });
    for (const need of incoming.get(name)!) {
      needs.push(need);
      // A learned conflict also rejects every other eligible release
      // stating this same requirement. Preserve those witnesses for users.
      if (need.by === REQUESTS_FILE || unlisted.has(name)) continue;
      const parents = incoming.get(need.by)!;
      for (const other of candidates(need.by, parents).found) {
        if (other.version !== need.version && other.dependencies[name] === need.requirement
          && (!other.entry?.yanked || hasExact(parents))) needs.push({ ...need, version: other.version });
      }
    }
    const key = needs.map(({ by, version, requirement }) => `${by}@${version ?? ""}:${requirement}`).sort().join("\u0000");
    const id = `${name}\u0000${key}`;
    if (failures.has(id)) return;
    const conflict = { name, requirements: needs,
      ...(incompatible && { incompatible: incompatible.map(({ version, format }) => ({ version, format })) }) };
    failures.set(id, conflict);
    if (needs.length < 2 || incompatible || unlisted.has(name)) return;
    const branches = [...incoming].filter(([by]) => by !== name && !assigned.has(by))
      .map(([by, requirements]) => ({ by, needs: [...requirements] }));
    if (branches.length) unexplored.set(conflict, { branches, chosen: assigned.get(name)?.version });
  }

  // Only on final refusal, include independent blockers from required
  // branches the search jumped over. Never fetch these to choose a version.
  async function explain(conflict: Conflict): Promise<void> {
    const rest = unexplored.get(conflict);
    if (!rest) return;
    const { name, requirements } = conflict;
    const seen = new Set([name, ...requirements.map(({ by }) => by), ...rest.branches.map(({ by }) => by)]);
    for (const { by, needs } of rest.branches) {
      await loadIndex(by, needs);
      const choices = candidates(by, needs).found.filter((entry) => !entry.entry?.yanked || hasExact(needs));
      if (!choices.length) continue;
      const via = pathTo(by, needs);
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
        rest.branches.push({ by: child, needs: [{ by, version, requirement, ...(via.length && { via }) }] });
      }
    }
  }

  // A cause is a selected version or an edge it imposes. The latter
  // holds across versions of the same parent, even several hops away.
  type Cause = { by: string; target?: string; requirement: string };
  type Failure = { causes: Cause[]; missing?: SkippedRelease; local?: boolean };
  const learned = new Map<string, Cause[][]>();
  const rejected = new Map<string, SkippedRelease>();
  const selected = (by: string): Cause => ({ by, requirement: assigned.get(by)!.version });
  function active({ by, target, requirement }: Cause) {
    const choice = assigned.get(by);
    return (target ? choice?.dependencies[target] : choice?.version) === requirement;
  }

  // Check eligibility over the whole solution. An exact pin may arrive
  // last, even on the closing edge of a cycle. Without it a solution must
  // change the yank, supply a pin or reach a package outside this graph.
  // This absence depends on the frontier, so never learn it as an edge.
  function checkPins(): Failure | undefined {
    for (const [target, choice] of assigned) {
      if (!choice.entry?.yanked || hasExact(incoming.get(target)!)) continue;
      fail(target);
      const causes = [selected(target)];
      for (const [by] of assigned) {
        if (by === target || fixed.has(by)) continue;
        const alternatives = indexes.get(by)!;
        if (alternatives.some((entry) => entry.format === KNOWN_FORMAT && !entry.suppressed
          && Object.entries(entry.dependencies).some(([pkg, range]) =>
            !incoming.has(pkg) || (pkg === target && parseRequirement(range).op === "exact")))) causes.push(selected(by));
      }
      return { causes, local: true };
    }
  }

  let steps = 0;
  async function solve(): Promise<Failure | undefined> {
    const name = requested.find((pkg) => !assigned.has(pkg))
      ?? [...incoming.keys()].filter((pkg) => !assigned.has(pkg)).sort()[0];
    if (!name) return checkPins();
    const needs = incoming.get(name)!;
    await loadIndex(name, needs);
    const { found, incompatible } = candidates(name, needs);
    const via = pathTo(name, needs);
    // When every version fails, resolve away this choice. One producer
    // per distinct incoming requirement suffices to keep its domain.
    const causes = new Map<string, Cause>();
    const include = (cause: Cause) => causes.set(JSON.stringify(cause), cause);
    const ranges = new Set<string>();
    for (const { by, requirement } of needs) {
      if (by !== REQUESTS_FILE && !ranges.has(requirement)) include({ by, target: name, requirement });
      ranges.add(requirement);
    }
    let missing: SkippedRelease | undefined;
    let local = false;
    for (const [index, candidate] of found.entries()) {
      if (input.maxSteps !== undefined && steps >= input.maxSteps) {
        throw new ResolveError("bound", name, `resolution stopped at the limit of ${input.maxSteps} candidate trials`);
      }
      if (++steps % 128 === 0) await yieldTurn();
      let failure: Failure | undefined;
      assigned.set(name, candidate);
      const known = learned.get(name)?.find((clause) => clause.every(active));
      if (known) failure = { causes: known };
      else {
        const pushed: string[] = [];
        for (const [target, requirement] of Object.entries(candidate.dependencies)) {
          const edges = incoming.get(target) ?? [];
          edges.push({ by: name, version: candidate.version, requirement, ...(via.length && { via }) });
          incoming.set(target, edges);
          pushed.push(target);
          const choice = assigned.get(target);
          if (choice && !satisfies(choice.version, requirement)) {
            fail(target);
            failure = { causes: [selected(target), { by: name, target, requirement }] };
            break;
          }
        }
        failure ??= await solve();
        if (!failure) return;
        for (const target of pushed) {
          const edges = incoming.get(target)!;
          edges.pop();
          if (!edges.length && !requests.packages[target]) incoming.delete(target);
        }
        if (!failure.local && !failure.missing && failure.causes.some((cause) => cause.by === name)) {
          const clauses = learned.get(name) ?? [];
          clauses.push(failure.causes);
          learned.set(name, clauses);
        }
      }
      // Jump past unrelated choices. Their indexes may already prove
      // another conflict, even when the first cause was format-only.
      // Retain those edges without searching or fetching another branch.
      if (!failure.causes.some((cause) => cause.by === name)) {
        const reported = new Set<string>();
        for (const other of found.slice(index + 1)) {
          if (other.entry?.yanked && !hasExact(needs)) continue;
          for (const [target, requirement] of Object.entries(other.dependencies)) {
            const choice = assigned.get(target);
            const key = `${target}@${requirement}`;
            if (!choice || reported.has(key) || satisfies(choice.version, requirement)) continue;
            reported.add(key);
            const edges = incoming.get(target)!;
            edges.push({ by: name, version: other.version, requirement, ...(via.length && { via }) });
            fail(target);
            edges.pop();
          }
        }
        assigned.delete(name);
        return failure;
      }
      assigned.delete(name);
      for (const cause of failure.causes) if (cause.by !== name) include(cause);
      local ||= !!failure.local;
      if (failure.missing) {
        missing ??= failure.missing;
        const leaf = failure.missing;
        const requiredBy = leaf.requiredBy ?? { name: leaf.name, version: leaf.version };
        rejected.set(`${name}@${candidate.version}`, { ...leaf, name, version: candidate.version,
          ...(requiredBy.name !== name && { requiredBy }) });
      }
    }
    if (!found.length) fail(name, incompatible);
    const absent = unlisted.get(name);
    if (absent) {
      const { by, version, requirement } = needs[0]!;
      missing = { name: by, version: version!, dependency: name, requirement, answer: absent.answer };
    }
    return { causes: [...causes.values()], missing, local };
  }

  if (await solve()) {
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
      } else await explain(conflict);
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
  const skipped = [...rejected.values()].filter(({ name, version }) => {
    const chosen = assigned.get(name);
    if (!chosen || compareVersions(version, chosen.version) <= 0) return false;
    const needs = incoming.get(name)!;
    return candidates(name, needs).found.some((other) => other.version === version && (!other.entry?.yanked || hasExact(needs)));
  });
  const digest = requestsDigest(input.requestsText ?? JSON.stringify(requests));
  return { ok: true, lock: { format: 2, requests: digest, packages }, ...(skipped.length && { skipped }) };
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
