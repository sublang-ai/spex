// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The settle of an environment from the command line (cli-2 to cli-5,
// environments-5, environments-7, environments-8): read `spex.yaml` and
// `spex.lock` at the root; resolve where asked, or where the lock is
// missing or stale; write the lock under the version read; install under
// `<root>/.spex/` with no engine (cli-14), the app's built-in spec
// package that no seed and no registry serves left to the app; export
// into the root with the library's agent table. It follows the order
// and the version checks of the app's settle, without its state,
// announcements or catalog: every write is a versioned write, refused
// where its file changed meanwhile (DR-111). What it prints speaks a
// project's Packages tab's words (DR-165): added, installed, updated,
// removed, the registry by its name, skills for agents, and beneath a
// package providing a spec where that spec stands in `specs/` with the
// packages its links wait for (cli-6, environments-41, DR-174).

import { existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

import {
  AGENT_FOLDERS,
  BUILTIN_PACKAGE_NAME,
  compareVersions,
  exportEnvironment,
  type EnvironmentInspection,
  gitExclude,
  GitSourceError,
  install,
  InstallError,
  InstalledTreeBusyError,
  LinkedSpexDirError,
  linkedOutside,
  LockMismatchError,
  MissingDependencyError,
  installedPackages,
  isGitRequest,
  isGitSource,
  isPathSource,
  isPathRequest,
  isRegistrySource,
  lockStaleness,
  parseRequirement,
  packageRoot,
  installedDir,
  readRequestsFile,
  requestCandidate,
  readManifest,
  publicEntries,
  placedSkills,
  recordedPackages,
  RegistryError,
  REQUESTS_FILE,
  resolve,
  ResolveError,
  resolutionVersion,
  satisfies,
  serializeLock,
  writeLock,
  type Conflict,
  type ConflictRequirement,
  type ExportReport,
  type InstallReport,
  type Lock,
  type ReleaseManifest,
  type Request,
  type Requests,
  type Resolution,
  type SpecPlacement,
  type VersionIndexEntry,
  type VersionResource,
} from "../lib/environment/index.js";
import { localManifest } from "../lib/environment/requirements.js";
import { FileBusyError, fileVersion, removeVersioned, sha256, VersionConflictError, writeVersionedBytes, type FileVersion } from "../lib/files.js";
import type { AuthScope } from "../lib/git-host.js";
import { incompatibleReleases, legacyFolder, missingRequestedFolder, packageProblems, pathProblem, shown, type Environment, type ReadRequests } from "./environment.js";
import { Refusal } from "./run.js";
import { bareAddRecovery, LOCK_RECOVERY, lockedVersionFailure, requiringReleases, versionFailure, yankNotices } from "./versions.js";

/** `install`: resolve only where the lock is missing or stale;
 * `resolve`: resolve again from `spex.yaml` whatever the lock holds,
 * rewriting a lock that does not read. */
export type SettleMode = "install" | "resolve";

export interface Settled {
  /** The lock as it stood before; null where none stood or it did not
   * read. */
  before: Lock | null;
  /** Versions of displaced Git packages, absent from the lock itself. */
  priorGitVersions: ReadonlyMap<string, string>;
  /** Why the lock standing before was stale; null where it was not. */
  staleBefore: string[] | null;
  /** The lock installed. */
  lock: Lock;
  /** The saved requests and indexes used by this solve, for update advice. */
  requests: Requests | null;
  indexes: ReadonlyMap<string, VersionIndexEntry[]>;
  /** Whether a resolution ran, and whether it wrote the lock. */
  resolved: boolean;
  lockWritten: boolean;
  install: InstallReport;
  /** Packages that needed installation, excluding intact neighbours copied in the same swap. */
  installedNow: ReadonlySet<string>;
  exported: ExportReport;
  replacedYanks: ReadonlyMap<string, string>;
  warnings: string[];
}

/** A path source's manifest where its path resolves under the root; null
 * where the folder holds none (environments-7). */
function pathManifest(root: string, path: string): ReleaseManifest | null {
  const file = join(root, ...path.split("/"), "meta.yaml");
  if (!existsSync(file)) return null;
  return readManifest(join(root, ...path.split("/")));
}

/** Why a lock no longer stands against the files at the root, or null. */
export function staleReasons(root: string, lock: Lock, requestsText: string | null): string[] | null {
  const staleness = lockStaleness(lock, requestsText, (path) => pathManifest(root, path));
  return staleness.stale ? staleness.reasons : null;
}

// -- Git locators as a reader is shown them (DR-127) ---------

/** Whether a Git locator is a folder of this computer: a path, or a
 * file URL. */
function localGit(repo: string): boolean {
  return isAbsolute(repo) || /^file:/i.test(repo)
    || (!/^[a-z][a-z0-9+.-]*:\/\//i.test(repo) && !/^[^/\\]+:/.test(repo));
}

/** A Git locator as a reader reads it: a local path or file URL as
 * given; a network remote unnamed, since the command line reads no
 * Space's Git origin and so never tells a Space's repository from
 * another's, and never names the Git host behind a Space. */
export function gitShown(repo: string): string {
  return localGit(repo) ? repo : "a Git remote";
}

/** A Git repository as a source's words name it: `Git <repository>`
 * for one of this computer, `a Git remote` for a network one. */
export function gitLabel(repo: string): string {
  return localGit(repo) ? `Git ${repo}` : gitShown(repo);
}

/** Every Git locator the environment's files name, longest first, with
 * the spec packages fetched from it. */
export type GitLocators = [repo: string, names: string[]][];

export function gitLocators(requests: Requests | null, lock: Lock | null): GitLocators {
  const out = new Map<string, Set<string>>();
  const add = (repo: string, name: string): void => { out.set(repo, (out.get(repo) ?? new Set()).add(name)); };
  for (const [name, request] of Object.entries(requests?.packages ?? {})) if (isGitRequest(request)) add(request.git, name);
  for (const [name, resolution] of Object.entries(lock?.packages ?? {})) if (isGitSource(resolution.source)) add(resolution.source.git, name);
  return [...out.entries()].map(([repo, names]): [string, string[]] => [repo, [...names].sort()]).sort(([a], [b]) => b.length - a.length);
}

/** A text with every network Git locator of the environment unnamed. */
export function unnamedText(text: string, locators: GitLocators): string {
  return locators.reduce((out, [repo]) => (localGit(repo) ? out : out.split(repo).join(gitShown(repo))), text);
}

/** A Git fetch's failure as a reader reads it: Git's own words for a
 * local repository; for a network remote, what it answered and no raw
 * output, which may name the host behind a Space. */
function gitFailure(error: GitSourceError, locators: GitLocators): string {
  if (localGit(error.repo)) return error.message;
  const status = /returned error: (\d{3})|RPC failed; HTTP (\d{3})|HTTP (\d{3})/i.exec(error.run?.stderr ?? "");
  const answer = status ? ` (HTTP ${status[1] ?? status[2] ?? status[3]})` : "";
  const names = locators.find(([repo]) => repo === error.repo)?.[1] ?? [];
  return `${names.length > 0 ? `${names.join(", ")}: ` : ""}${gitShown(error.repo)} answered with an error${answer} — check that Git on this computer can read it, then retry`;
}

/** What the library's install says before its cause where it kept the
 * last files. */
const KEPT = "installing failed; the last files stay: ";

/** A resolution's refusal of a package's source in the CLI's words, each
 * ending in what to do (cli-13): a folder missing, holding no
 * `meta.yaml` or another package, leading out of the project folder, or
 * no package; a Git repository holding none. */
function resolvePhrase(error: ResolveError): string | null {
  const pkg = error.packageName ?? "a package";
  const { path, git, rev, folderMissing, found, issues, releaseIssues } = error.detail;
  const where = git !== undefined ? `${gitShown(git)} at ${rev}${path ? `, folder ${path}` : ""}` : path;
  const fix = git !== undefined ? "fix its git, rev or path in spex.yaml" : "fix its path in spex.yaml";
  switch (error.kind) {
    case "path_missing":
      if (git !== undefined) return `${pkg}: ${where} holds no package — ${fix}`;
      return missingRequestedFolder(pkg, path!, folderMissing);
    case "path_outside":
      return `${pkg}: ${path} leads out of this project folder — ${fix} to a folder inside it, or spex remove ${pkg}`;
    case "name_mismatch":
      return `${pkg}: ${where} holds ${found} — fix the name in spex.yaml, or in its meta.yaml`;
    case "not_a_package":
      if (error.detail.legacyRelease) {
        return git !== undefined
          ? `${pkg} at ${rev} uses format 2 — choose a Git revision with a format 3 release`
          : legacyFolder(path!).message;
      }
      return `${pkg}: ${where} is not a package: ${releaseIssues ? packageProblems(releaseIssues) : issues}`;
    default:
      return null;
  }
}

/** A failure of a settle as one phrase ending in what to do (cli-13). */
export async function refusalOf(env: Environment, error: unknown, context: { origin: string; scope: AuthScope }, locators: GitLocators = []): Promise<Refusal> {
  if (error instanceof Refusal) return error;
  if (error instanceof GitSourceError) return new Refusal(gitFailure(error, locators));
  if (error instanceof InstallError && error.cause instanceof GitSourceError) return new Refusal(gitFailure(error.cause, locators));
  const registryError = error instanceof RegistryError ? error : error instanceof InstallError && error.cause instanceof RegistryError ? error.cause : null;
  if (error instanceof InstallError && error.packageName && registryError?.code === "not_found" && registryError.version) {
    return new Refusal(await lockedVersionFailure(env, error.packageName, registryError.version, registryError.registry ?? context.origin, context.origin));
  }
  if (registryError !== null) return new Refusal(unnamedText((await env.registryRefusal(registryError, context)).message, locators));
  if (error instanceof VersionConflictError) return new Refusal(`${shown(env.root, error.file)} changed meanwhile — retry`);
  const phrase = error instanceof ResolveError ? resolvePhrase(error) : null;
  if (phrase !== null) return new Refusal(unnamedText(phrase, locators));
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof InstallError && message.startsWith(KEPT)) return new Refusal(unnamedText(`installing stopped, the last files stay: ${message.slice(KEPT.length)} — retry`, locators));
  if (error instanceof LockMismatchError) {
    return new Refusal(unnamedText(`${message} — ${LOCK_RECOVERY}`, locators));
  }
  // Anything else still ends in what to do.
  return new Refusal(unnamedText(/ — /.test(message) ? message : `${message} — retry`, locators));
}

export interface RequestEdit {
  prior: ReadRequests | null;
  name: string;
  request: Request | null;
  bare?: boolean;
}

async function conflictMessage(
  env: Environment, origin: string, conflicts: Conflict[], requests: Requests, previous: Lock | null, edit?: RequestEdit,
): Promise<string> {
  const adding = edit?.request ? edit.name : undefined;
  const causes = new Set<string>();
  const grouped = new Map<string, ConflictRequirement[]>();
  const diagnosed = new Set<string>();
  for (const { name, requirements, placement, incompatible, versions, unmatched } of conflicts) {
    if (placement?.kind === "alias") {
      const paths = placement.targets.map((path) => path === "spec" ? "spec (global skill only)" : path);
      const choices = paths.length ? ` or use a public path (${paths.join(", ")})` : "";
      causes.add(`alias key ${placement.path} is outside main for ${name} — remove the alias from spex.yaml${choices}`);
    } else if (placement?.kind === "collision") {
      let aliases = 0;
      const providers = requirements.map(({ by, requirement }) => {
        if (requests.packages[by]?.alias?.[requirement] !== name) return `${by} (${requirement})`;
        aliases++;
        return `${by} (${requirement} aliased to ${name})`;
      });
      let action: string;
      if (aliases) {
        action = aliases === 1 ? "in spex.yaml, change that alias to an unused name"
          : "in spex.yaml, change those aliases to distinct unused names";
        if (requirements.length - aliases > 1) action += ", then give the other paths distinct aliases, requesting dependencies directly if needed";
      } else {
        // A failed add has not saved its request. Prefer a provider already in the file.
        const saved = requirements.find(({ by }) => by !== adding && requests.packages[by]);
        action = saved && requirements.length === 2
          ? `in spex.yaml, map ${saved.requirement} to an unused name under alias for ${saved.by}`
          : "request the providers directly in spex.yaml and give their paths distinct names under alias";
      }
      causes.add(`skill ${name} would be placed by ${providers.join(" and ")} — ${action}`);
    } else if (incompatible) causes.add(incompatibleReleases(name, incompatible).message);
    else if (versions) {
      const need = unmatched ?? requirements[0];
      // Several rejected releases can lead to the same direct request.
      if (need?.by === REQUESTS_FILE) {
        if (diagnosed.has(name)) continue;
        diagnosed.add(name);
      }
      causes.add(await versionFailure(env, origin, name, versions, { need, requests, adding, bare: edit?.bare, previous: previous?.packages[name] }));
    } else {
      const needs = grouped.get(name) ?? [];
      needs.push(...requirements);
      grouped.set(name, needs);
    }
  }
  for (const [name, needs] of grouped) {
    const details = requiringReleases(needs);
    const direct = needs.find(({ by }) => by === REQUESTS_FILE);
    if (direct) {
      const source = name !== adding ? "spex.yaml requests" : edit?.bare ? "spex add inferred" : "spex add requests";
      details.unshift(`${source} ${direct.requirement}`);
    }
    const roots = new Set(needs.filter(({ by }) => by !== REQUESTS_FILE).map(({ by, via }) => via?.[0].name ?? by));
    const folders = [...roots].flatMap((root) => {
      const request = requests.packages[root];
      return request && isPathRequest(request) ? [`${request.path}/meta.yaml`] : [];
    });
    const context = adding && adding !== name && roots.has(adding) ? ` when adding ${adding}` : "";
    let action: string;
    if (folders.length) action = `check the dependency requirements in ${folders.join(" and ")}`;
    else if (name === adding) action = "change the version in spex add or choose compatible releases of the requiring packages";
    else if (direct) action = "choose compatible versions in spex.yaml";
    else if (roots.size === 1) action = `choose another release of ${[...roots][0]} or ask its publisher to reconcile its dependencies`;
    else action = `choose compatible releases of ${[...roots].join(" and ")}`;
    causes.add(`no version of ${name} meets all requirements${context} (${details.join(", ")}) — ${action}`);
  }
  return [...causes].join("\n");
}

interface WriteProblem { cause: string; action: string }

/** What is wrong with a link of the project leading out of it, and the
 * repair (environments-99). */
function outsideProblem(path: string): WriteProblem {
  const kind = path === ".gitattributes" ? "file" : "folder";
  return { cause: `${path} is a link to a place that is not inside this project`, action: `replace ${path} with a ${kind} or remove it` };
}

/** Find the first existing obstacle. An absent directory is normally
 * creatable. A link whose target is absent occupies the name. */
export function placementBlocker(root: string, folder: string, createsLinkTarget = false): WriteProblem | null {
  let path = root;
  for (const part of folder.split("/")) {
    path = join(path, part);
    const name = shown(root, path);
    try {
      const entry = lstatSync(path, { throwIfNoEntry: false });
      if (!entry) return null;
      if (entry.isSymbolicLink()) {
        let target, circular = false;
        try { target = statSync(path, { throwIfNoEntry: false }); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ELOOP") throw error;
          circular = true;
        }
        // Skill placement makes the directory at a link's destination.
        if (circular || (!target && !createsLinkTarget)) return { cause: `${name} is a broken link`, action: `repair ${name} or move it aside` };
        const outside = name.startsWith("../") ? null : linkedOutside(root, name);
        if (outside !== null) return outsideProblem(outside);
        if (!target) return null;
        if (!target.isDirectory()) return { cause: `${name} links to a file`, action: `point ${name} to a folder or move it aside` };
      } else if (!entry.isDirectory()) {
        return { cause: `${name} is a file`, action: `move ${name} aside` };
      }
    } catch { return null; } // Do not guess at an inaccessible path.
  }
  return null;
}

/** Name the destination, never the temporary file or internal staging tree. */
export function writeFailure(root: string, error: unknown): WriteProblem | null {
  if (error instanceof InstalledTreeBusyError || error instanceof FileBusyError) {
    return { cause: `${shown(root, error.file)} is busy`, action: "wait for the other writer to finish" };
  }
  const failed = error instanceof InstallError ? error.cause : error;
  if (failed instanceof LinkedSpexDirError) {
    const path = shown(root, failed.path);
    return { cause: `${path} is a link`, action: `replace ${path} with a folder or remove it` };
  }
  const problem = pathProblem(root, failed);
  if (problem) return problem;
  const cause = failed as (NodeJS.ErrnoException & { dest?: string }) | undefined;
  const denied = cause?.code === "EACCES" || cause?.code === "EPERM" || cause?.code === "EROFS";
  if (!cause || (!denied && !["ENOTDIR", "ENOENT", "EEXIST", "ELOOP"].includes(cause.code ?? ""))) return null;
  const action = (place: string): string => cause.code === "EPERM" ? `close programs using ${place} and check write access` : "make the folder writable";
  // Skill placement writes where links resolve, as the real path names
  // it; on Windows that also expands a short (8.3) name in the root.
  let real = root;
  try { real = realpathSync.native(root); } catch { /* the root as given */ }
  const outside = (file: string): boolean => isAbsolute(file) || file === ".." || file.startsWith("../");
  // The work tree's Git folder, above a project below the tree's top.
  let exclude: string | undefined;
  try { exclude = gitExclude(root)?.file; } catch { /* a Git file that cannot be read names no folder */ }
  const inGit = (path: string): boolean => exclude !== undefined && (path === dirname(exclude) || path.startsWith(join(dirname(exclude), "/")));
  for (const path of [cause.dest, cause.path]) {
    if (!path) continue;
    let file = shown(root, path);
    if (outside(file) && real !== root) file = shown(real, path);
    if (outside(file) && inGit(path)) file = shown(root, path);
    else if (outside(file)) continue;
    const target = file === ".spex" || file.startsWith(".spex/") ? ".spex/"
      : file.replace(/\.[0-9a-f-]{36}\.tmp$/i, "").replace(/\/\.spex-staging-.*$/, "/");
    const problem = placementBlocker(root, cause.syscall === "mkdir" ? target : dirname(target));
    if (problem) return { cause: `cannot write ${target} because ${problem.cause}`, action: problem.action };
    if (denied) return { cause: `cannot write ${target}`, action: action(target) };
  }
  if (!denied) return null;
  const place = cause.path || cause.dest ? "the Spex home" : "the package files";
  return { cause: `cannot write ${place}`, action: action(place) };
}

/** Only an explicit update can replace an old lock. Resolve proposed
 * edits before writing either file, so a legacy source changes neither. */
export async function settle(env: Environment, mode: SettleMode, edit?: RequestEdit): Promise<Settled | null> {
  const read = edit
    ? { ...requestCandidate(edit.prior?.text ?? null, edit.name, edit.request), version: edit.prior?.version ?? null }
    : env.readRequests();
  if (read === null && mode === "resolve") return null;
  const locked = mode === "resolve" && !edit ? env.readLockForUpdate() : env.readLock();
  if (read === null && locked === null) return null;
  const { root, requestsFile, lockFile } = env;
  // Use the registry named in `spex.yaml` or the public default
  // (environments-2, environments-38).
  const target = env.registryOf(read?.requests ?? null);
  const context = { origin: target.origin, scope: target.scope };
  const instance = target.origin;
  const registry = env.registryAt(instance);
  const locators = gitLocators(read?.requests ?? null, locked?.lock ?? null);

  let lock = locked?.lock ?? null;
  let lockVersion: FileVersion = locked?.version ?? null;
  const staleBefore = lock !== null && read !== null ? staleReasons(root, lock, read.text) : null;
  const needsResolve = mode === "resolve" || lock === null || staleBefore !== null;
  const selected = new Map<string, VersionResource>();
  const indexes = new Map<string, VersionIndexEntry[]>();
  const warnings: string[] = [];
  let lockWritten = false;
  const failedWrite = async (error: unknown): Promise<Refusal> => {
    const failure = writeFailure(root, error);
    if (!failure) return refusalOf(env, error, context, locators);
    const issues = [failure.cause];
    // The installed tree may already have committed. Undo only the
    // inputs this edit published, under their published versions (DR-111).
    if (edit && read) {
      for (const [file, prior, written] of [
        [requestsFile, edit.prior, read.version],
        [lockFile, locked, lockVersion],
      ] as const) {
        if (written === (prior?.version ?? null)) continue;
        try {
          if (prior) writeVersionedBytes(file, prior.bytes, written);
          else if (written !== null) removeVersioned(file, written);
        } catch (failure) {
          const name = shown(root, file);
          issues.push(failure instanceof VersionConflictError ? `${name} changed meanwhile` : `could not restore ${name}`);
        }
      }
    }
    const review = issues.length > 1 ? "review spex.yaml and spex.lock, " : "";
    return new Refusal(`${issues.join(", ")} — ${review}${failure.action}, then retry`);
  };
  if (needsResolve) {
    if (read === null) throw new Refusal(`no spex.yaml in ${root} — spex add <org>/<pkg>`);
    // A failed resolution can also be overtaken. Name the changed input
    // before the caller acts on an obsolete answer.
    const checkInputs = (): void => {
      if (fileVersion(requestsFile) !== read.version) throw new VersionConflictError(requestsFile);
      if (fileVersion(lockFile) !== lockVersion) throw new VersionConflictError(lockFile);
    };
    let result;
    try {
      try {
        result = await resolve({
          requests: read.requests, requestsText: read.text, pathRoot: root, git: env.git,
          // Reuse the resolver's answers for notices. A locked install
          // skips this entirely and reads no index.
          registry: {
            ...registry,
            async index(name) {
              const index = await registry.index(name);
              indexes.set(name, index.versions);
              return index;
            },
            async version(name, version) {
              const record = await registry.version(name, version);
              selected.set(name, record);
              return record;
            },
          },
          ...(locked?.lock ? { previous: locked.lock } : {}),
        });
        if (!result.ok) {
          const message = await conflictMessage(env, instance, result.conflicts, read.requests, lock, edit);
          throw new Refusal(unnamedText(message, locators));
        }
        if (result.skipped) {
          const name = await env.registryName(instance);
          const login = await env.tokenAt(instance).catch(() => undefined) === null ? " — if private, run spex login" : "";
          for (const skip of result.skipped) {
            const reason = skip.requiredBy ? `via ${skip.requiredBy.name}@${skip.requiredBy.version}, dependency` : "its dependency";
            warnings.push(`Warning: ${skip.name} ${skip.version} skipped — ${reason} ${skip.dependency}@${skip.requirement} may be missing or private at ${name}${login}`);
          }
        }
      } catch (error) {
        if (!edit?.bare || !(error instanceof MissingDependencyError) || error.code !== "not_found") throw error;
        const recovery = await bareAddRecovery(env, instance, read.requests, edit.name, indexes.get(edit.name) ?? []);
        if (!recovery) throw error;
        const cause = await refusalOf(env, error, context, locators);
        throw new Refusal(`${cause.message}. Try ${recovery}`);
      } finally {
        checkInputs();
      }
    } catch (error) {
      throw await refusalOf(env, error, context, locators);
    }
    // The lock is written only while `spex.yaml` stands as resolved and
    // the lock as read, both checked at the instant of the write; a lock
    // already holding these bytes is left as it is.
    try {
      if (edit && read.text !== edit.prior?.text) {
        checkInputs();
        writeVersionedBytes(requestsFile, read.text, read.version);
        read.version = sha256(read.text);
      }
      if (serializeLock(result.lock) !== locked?.text) {
        checkInputs();
        lockVersion = sha256(await writeLock(lockFile, result.lock, lockVersion));
        lockWritten = true;
      }
    } catch (error) {
      throw await failedWrite(error);
    }
    lock = result.lock;
  }
  if (lock === null) throw new Refusal(`no spex.lock in ${root} — spex install`);

  // Installation replaces the old Git manifest. Only a copy verified
  // against the old lock can tell us the version we are leaving.
  const before = locked?.lock ?? null;
  const priorGitVersions = new Map<string, string>();
  for (const [name, was] of Object.entries(before?.packages ?? {})) {
    if (!isGitSource(was.source)) continue;
    const now = lock.packages[name];
    if (now && sourceKind(was) === sourceKind(now)) continue;
    const manifest = localManifest(was, join(installedDir(root), name), env.store);
    priorGitVersions.set(name, manifest?.version ?? "?");
  }
  let report: InstallReport;
  const targetLock = lock;
  const intact = new Set<string>();
  try {
    report = await install({
      root,
      lock,
      lockVersion,
      // A repair replaces the whole tree. Check individual packages
      // against the incoming lock while the old files still stand.
      beforeReplace() {
        for (const name of installedPackages(root, targetLock)) {
          if (localManifest(targetLock.packages[name]!, join(installedDir(root), name))) intact.add(name);
        }
      },
      store: env.store,
      cache: env.cache,
      registry,
      registries: (source) => env.installRegistries(instance, source),
      // The built-in spec package from this computer's seed, by its
      // files' digests; where no seed and no registry serves it, left
      // out as not installed for the app's next use to install, the rest
      // installed (environments-7).
      seed: env.seed(),
      git: env.git,
      pathRoot: root,
      requestsText: read?.text ?? null,
    });
  } catch (error) {
    throw await failedWrite(error);
  }
  // A stale lock installs and exports nothing (environments-7).
  if (report.stale) throw new Refusal(unnamedText(`${report.stale.join("; ")} while spex ran — retry`, locators));
  // Exports derive from the installed tree and its lock: written only
  // while both still stand as this install left them, and cover the
  // spec packages installed alone (environments-8).
  let exported: ExportReport;
  try {
    if (fileVersion(lockFile) !== lockVersion) throw new VersionConflictError(lockFile);
    const installed = installedPackages(root, lock);
    const left = new Set(report.left ?? []);
    if (!Object.entries(lock.packages).every(([name, resolution]) => isPathSource(resolution.source) || left.has(name) || installed.has(name))) {
      throw new VersionConflictError(installedDir(root));
    }
    // Placement reads the install record to distinguish a skipped
    // built-in while checking the complete lock against the file.
    exported = await exportEnvironment({ root, lock, workingFolder: root, pathRoot: root, userHome: null, agents: [] });
  } catch (error) {
    throw await failedWrite(error);
  }
  if (edit && !edit.prior) console.log(`Made spex.yaml in ${root}`);
  const yanks = await yankNotices(env, instance, lock, { selected, previous: before, indexes });
  return {
    before, priorGitVersions, staleBefore, lock, requests: read?.requests ?? null, indexes,
    resolved: needsResolve, lockWritten, install: report, exported,
    replacedYanks: yanks.replaced, warnings: [...warnings, ...outsideWarnings(exported), ...yanks.warnings],
    installedNow: new Set(report.installed.filter((name) => !intact.has(name))),
  };
}

/** What placement left alone beyond a link of the project. */
function outsideWarnings({ outside }: ExportReport): string[] {
  return [...new Set(outside)].sort().map((path) => {
    const { cause, action } = outsideProblem(path);
    return `Warning: ${cause}, so Spex changed nothing there — ${action}, then run spex install`;
  });
}

// -- what a reader is told ----------------------------------------------------

/** A spec package's version as its lock records it, or as its folder's
 * manifest states it. */
export function versionOf(root: string, name: string, resolution: Resolution): string {
  return resolutionVersion(resolution) ?? manifestVersion(root, name, resolution) ?? "?";
}

function manifestVersion(root: string, name: string, resolution: Resolution): string | null {
  const dir = packageRoot(name, resolution, installedDir(root), root);
  if (dir === null) return null;
  try { return pathManifest(dir, ".")?.version ?? null; } catch { return null; }
}

/** Where a package comes from, as a project's Packages tab says it
 * (cli-6): the registry, a folder, a Git repository at its commit with
 * no network remote named, or built in for the app's own. */
export function sourceLabel(name: string, resolution: Resolution): string {
  const source = resolution.source;
  if (isRegistrySource(source)) return name === BUILTIN_PACKAGE_NAME ? "built in" : "from the registry";
  if (isGitSource(source)) return `from ${gitLabel(source.git)} at ${source.commit.slice(0, 12)}${source.path ? `, folder ${source.path}` : ""}`;
  return `from folder ${source.path}`;
}

/** The project-level agent folders of the table, each once, with
 * whether a playbook's skill goes there (environments-16). */
export function projectFolders(): { folder: string; playbooks: boolean }[] {
  const out = new Map<string, boolean>();
  for (const entry of Object.values(AGENT_FOLDERS)) out.set(entry.project, (out.get(entry.project) ?? false) || entry.playbooks);
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([folder, playbooks]) => ({ folder, playbooks }));
}

/** The skills Spex's last export left in an agent folder of the root,
 * as that folder's manifest names them and each folder's mark shows
 * them still Spex's (environments-78). */
export function exportedIn(root: string, folder: string): string[] {
  return placedSkills(join(root, ...folder.split("/")));
}

/** Whether a package's files stand as the lock records them
 * (environments-64): `installed`; `not installed`; or `files missing`
 * where the install placed it, or its folder is not at its path. */
export type PackageState = "installed" | "not installed" | "files missing";

export function packageState(root: string, lock: Lock, name: string, installed: Set<string>, recorded: Set<string>): PackageState {
  const resolution = lock.packages[name]!;
  if (isPathSource(resolution.source)) return existsSync(join(root, ...resolution.source.path.split("/"), "meta.yaml")) ? "installed" : "files missing";
  if (installed.has(name)) return "installed";
  return recorded.has(name) ? "files missing" : "not installed";
}

/** The state of every package of a lock, read from the files. */
export function packageStates(root: string, lock: Lock): Map<string, PackageState> {
  const installed = installedPackages(root, lock);
  const recorded = recordedPackages(root, lock);
  return new Map(Object.keys(lock.packages).map((name) => [name, packageState(root, lock, name, installed, recorded)]));
}

function standing(path: string): boolean {
  try { lstatSync(path); return true; } catch { return false; }
}

/** Where one exported skill of a package stands, read from the files:
 * the agent folders holding it as Spex's export, those a folder of the
 * reader's keeps it out of, and why it is placed nowhere (environments-8). */
export interface SkillPlace { skill: string; placed: string[]; yours: string[]; blocked: string[]; missing: string[]; why: string | null }

export function skillPlaces(root: string, lock: Lock, name: string, state: PackageState, inspection?: EnvironmentInspection): SkillPlace[] {
  const resolution = lock.packages[name]!;
  const requests = inspection ? inspection.requests : readRequestsFile(join(root, "spex.yaml"))?.requests;
  const alias = requests?.packages[name]?.alias;
  const canRepair = inspection && state === "installed" && !inspection.staleness?.stale && !inspection.dependencyIssues?.size;
  const skills = publicEntries(name, resolution.main, alias)
    .filter((entry) => entry.path !== "spec")
    .sort((a, b) => a.exportedName < b.exportedName ? -1 : a.exportedName > b.exportedName ? 1 : 0);
  const folders = projectFolders().map((entry) => ({
    ...entry, blocker: placementBlocker(root, entry.folder, true),
    skills: new Set(inspection?.skills.get(join(root, entry.folder)) ?? exportedIn(root, entry.folder)),
  }));
  return skills.map(({ exportedName: skill, path }) => {
    const playbook = path.startsWith("playbooks/");
    const placed: string[] = [];
    const yours: string[] = [];
    const blocked: string[] = [];
    const missing: string[] = [];
    for (const folder of folders) {
      if (playbook && !folder.playbooks) continue;
      const destination = join(root, folder.folder, skill);
      const managed = folder.skills.has(skill);
      if (folder.blocker) blocked.push(`${folder.blocker.cause} — ${folder.blocker.action}`);
      else if (managed && existsSync(join(destination, "SKILL.md"))) placed.push(folder.folder);
      else if (!managed && standing(destination)) yours.push(folder.folder);
      else if (canRepair) missing.push(folder.folder);
    }
    let why: string | null = null;
    if (placed.length === 0) {
      why = yours.length > 0 ? `yours is in ${yours.join(", ")}`
        : state === "files missing" ? "files missing"
          : state === "not installed" ? (name === BUILTIN_PACKAGE_NAME ? "the Spex app installs it" : "not installed")
            : blocked.length ? "placement blocked" : null;
    }
    return { skill, placed, yours, blocked, missing, why };
  });
}

/** One skill's place as a line's cell: its folders, with those yours
 * keeps it out of, or `not placed` with why. */
export function placeText(place: SkillPlace): string {
  const remedy = place.blocked.length ? "" : " — spex install";
  const missing = place.missing.length ? `missing from ${place.missing.join(", ")}${remedy}` : "";
  if (place.placed.length === 0) {
    const why = [place.why, missing].filter(Boolean).join(", ");
    return `not placed: ${why || "spex install places it"}`;
  }
  const yours = place.yours.length ? `not ${place.yours.join(", ")} (yours is there)` : "";
  return [...place.placed, yours, missing].filter(Boolean).join(", ");
}

/** Rows aligned in columns, two spaces apart, under a two-space indent;
 * a column no row fills is left out. */
export function table(rows: string[][]): string[] {
  const widths = rows.reduce<number[]>((out, row) => row.map((cell, at) => Math.max(out[at] ?? 0, cell.length)), []);
  const kept = widths.map((width, at) => (width > 0 ? at : -1)).filter((at) => at >= 0);
  const last = kept.at(-1);
  return rows.map((row) => `  ${kept.map((at) => (at === last ? row[at] ?? "" : (row[at] ?? "").padEnd(widths[at]!))).join("  ")}`.trimEnd());
}

/** The lines of a package's skills under its line: each skill with where
 * it stands for the agents (cli-2, cli-4). */
export function skillLines(root: string, lock: Lock, name: string, state: PackageState): string[] {
  return table(skillPlaces(root, lock, name, state).map((place) => [place.skill, placeText(place)]));
}

/** Moving a package's copy aside would only make the next install put
 * it back. Free its claim instead, accounting for dependencies. */
function blockedAdvice({ path, provider, outside }: NonNullable<SpecPlacement["blockedBy"]>, lock: Lock): string {
  if (outside) {
    const { cause, action } = outsideProblem(path);
    return `${cause}. ${action[0]!.toUpperCase()}${action.slice(1)}, then run spex install`;
  }
  if (provider) {
    const requiredBy = lock.packages[provider]!.requiredBy;
    const remedy = requiredBy.length
      ? `It is required by ${requiredBy.join(", ")}. Change the requests in spex.yaml so they no longer need it, then run spex install`
      : `If you no longer need it, run spex remove ${provider}`;
    return `${provider} claims ${path}. ${remedy}`;
  }
  const cause = path === "specs/packages" ? "specs/packages must be a folder" : `${path} is in the way`;
  return `${cause}. Move it outside specs/, then run spex install`;
}

/** A provided spec's place as a line, in a project's Packages tab's
 * words (cli-6, environments-41), an edited copy naming the newer
 * release's version where one waits; an edited copy its package no
 * longer places, the project's own now, reads as edited too (DR-174). */
export function specText(placement: SpecPlacement, lock: Lock): string {
  switch (placement.state) {
    case "placed": return `spec in ${placement.path} ${placement.choice ? `(${placement.choice.language})` : "— refresh with spex install"}`;
    case "edited": {
      const kept = "spec edited in specs/ — left as yours";
      if (!placement.waitingVersion) return kept;
      const waiting = `${kept}, ${placement.waitingVersion} waiting`;
      // Moving the standing copy gives the path to the first org (environments-41).
      const [org, pkg] = placement.name.split("/") as [string, string];
      const first = Object.keys(lock.packages)
        .filter((name) => name.endsWith(`/${pkg}`) && lock.packages[name]!.main.includes("spec"))
        .map((name) => name.split("/")[0]!).sort()[0];
      if (first && first < org) return `${waiting}. ${first}/${pkg} would take ${placement.path} if you moved it. Resolve that conflict in spex.yaml first`;
      return `${waiting}. To take it, move ${placement.path} outside specs/, then run spex install`;
    }
    case "blocked": return `spec not placed — ${blockedAdvice(placement.blockedBy!, lock)}`;
    case "pending": return "spec not placed yet";
    case "no-specs": return "spec needs specs/ — spex scaffold, then spex install";
  }
}

function languageFallback(placement: SpecPlacement): string | undefined {
  const fallback = placement.choice?.fallback;
  if (!fallback) return;
  const tags = fallback.available.length ? `offers ${fallback.available.join(", ")}` : "has no language tags";
  return `language ${fallback.requested} unavailable — using original. This release ${tags}.`;
}

function waitingAdvice(name: string, placements: readonly SpecPlacement[], lock: Lock): string {
  const locked = lock.packages[name];
  if (!locked) return `${name} — spex add ${name}`;
  const target = placements.find((spec) => spec.name === name);
  const prefix = `${name}'s spec — `;
  if (target?.blockedBy) return prefix + blockedAdvice(target.blockedBy, lock);
  if (!locked.main.includes("spec")) return prefix + "the locked package provides no spec. Check which release provides it before changing spex.yaml";
  if (!target && isPathSource(locked.source)) return prefix + `restore the package at ${locked.source.path}, then run spex install`;
  if (!target && name === BUILTIN_PACKAGE_NAME) return prefix + "open this project in the Spex app to install it";
  return prefix + "spex install";
}

/** The lines beneath a package of its provided spec (cli-2, cli-4,
 * cli-6): where it stands, then one line per package its links wait
 * for, with the next step for that package. */
export function specLines(placements: readonly SpecPlacement[], lock: Lock, name: string, {
  indent = "  ", dependencyIssues, writtenSpecs,
}: { indent?: string; dependencyIssues?: ReadonlyMap<string, string>; writtenSpecs?: readonly string[] } = {}): string[] {
  return placements.filter((placement) => placement.name === name).flatMap((placement) => {
    const wrote = placement.state === "placed" && writtenSpecs?.includes(placement.path);
    const lines = [`${indent}${wrote ? "Placed " : ""}${specText(placement, lock)}`];
    const fallback = languageFallback(placement);
    if (fallback) lines.push(indent + fallback);
    for (const wait of placement.waiting) {
      const advice = dependencyIssues?.has(wait.name) ? `${wait.name} — repair spex.lock` : waitingAdvice(wait.name, placements, lock);
      lines.push(`${indent}${wait.count === 1 ? "1 link waits" : `${wait.count} links wait`} for ${advice}`);
    }
    return lines;
  });
}

/** Each change from one lock to the next: a package gained, updated from
 * one version to another, switched to another source at one version, or
 * removed. */
export interface LockChange {
  name: string;
  from: string | null;
  to: string | null;
  /** The source after, where the source changed. */
  source?: string;
  /** A Git branch can move even when the package version stays put. */
  commits?: string;
}

export function lockChanges(root: string, { before, lock: after, priorGitVersions }: Settled): LockChange[] {
  const out: LockChange[] = [];
  const names = new Set([...Object.keys(before?.packages ?? {}), ...Object.keys(after.packages)]);
  for (const name of [...names].sort()) {
    const was = before?.packages[name];
    const now = after.packages[name];
    const from = was ? priorGitVersions.get(name) ?? versionOf(root, name, was) : null;
    const to = now ? versionOf(root, name, now) : null;
    if (was && now && sourceKind(was) !== sourceKind(now)) {
      const change: LockChange = { name, from, to, source: sourceLabel(name, now) };
      if (isGitSource(was.source) && isGitSource(now.source) && was.source.commit !== now.source.commit) {
        change.commits = `${was.source.commit.slice(0, 12)} → ${now.source.commit.slice(0, 12)}`;
      }
      out.push(change);
    } else if (from !== to) out.push({ name, from, to });
  }
  return out;
}

/** A resolution's source with no version: where its files come from. */
function sourceKind(resolution: Resolution): string {
  const source = resolution.source;
  if (isRegistrySource(source)) return `registry ${source.registry}`;
  if (isGitSource(source)) return `git ${source.git} ${source.commit} ${source.path ?? ""}`;
  return `path ${source.path}`;
}

/** Use only the selected parents' requirements. A compatible parent
 * cannot explain why the old version had to move (cli-13). */
export function changeLine(root: string, settled: Settled, change: LockChange, edit?: RequestEdit): string {
  const { name, from, to, source } = change;
  if (to === null) return `Removed ${name} ${from}`;
  const { requiredBy } = settled.lock.packages[name]!;
  if (from === null) {
    const forOthers = !settled.requests?.packages[name] && requiredBy.length ? ` for ${requiredBy.join(", ")}` : "";
    const added = edit?.request && edit.prior?.version !== settled.lock.requests;
    return `${added ? "Added" : "Locked"} ${name} ${to}${forOthers}`;
  }
  const moved = from !== to && from !== "?" && to !== "?";
  const verb = moved && compareVersions(to, from) < 0 ? "Downgraded" : "Updated";
  const version = from === to || from === "?" ? to : `${from} → ${to}`;
  const line = `${verb} ${name} ${version}${source ? `, now ${source}` : ""}`;
  if (!moved) return line;
  const yank = settled.replacedYanks.get(name);
  const reasons = yank ? [yank] : [];
  for (const by of requiredBy) {
    const parent = settled.lock.packages[by]!;
    const needs = isPathSource(parent.source) ? parent.source.dependencies
      : localManifest(parent, join(installedDir(root), by))?.dependencies;
    const requirement = needs?.[name];
    if (requirement && !satisfies(from, requirement)) reasons.push(`${by} requires ${requirement}`);
  }
  if (!reasons.length && edit && edit.name !== name) {
    reasons.push(`spex ${edit.request ? "add" : "remove"} ${edit.name} resolved all requests again`);
  }
  return `${yank ? "Warning: " : ""}${line}${reasons.length ? ` (${reasons.join(", ")})` : ""}`;
}

export function skillChangeLines({ skillChanges = [] }: ExportReport): string[] {
  const lines: string[] = [];
  for (const action of ["removed", "placed"]) {
    const byName = new Map<string, string[]>();
    for (const change of skillChanges) {
      if (change.action !== action) continue;
      const folders = byName.get(change.name) ?? [];
      folders.push(change.folder);
      byName.set(change.name, folders);
    }
    for (const name of [...byName.keys()].sort()) {
      const folders = byName.get(name)!.sort().join(", ");
      lines.push(action === "placed" ? `Placed skill ${name} in ${folders}` : `Removed skill ${name} from ${folders}`);
    }
  }
  return lines;
}

/** A repair or language preference can write a spec at the same version. */
export function sameVersionSpecs(settled: Settled, changes: LockChange[], requested?: string): string[] {
  const written = new Set(settled.exported.writtenSpecs);
  const reported = new Set(changes.map((change) => change.name));
  return settled.exported.specs.flatMap((spec) => {
    if (spec.state !== "placed" || reported.has(spec.name)) return [];
    if (!written.has(spec.path)) {
      if (requested && spec.name !== requested) return [];
      const fallback = languageFallback(spec);
      return fallback ? [`Warning: ${spec.name}: ${fallback}`] : [];
    }
    return [spec.name, ...specLines(settled.exported.specs, settled.lock, spec.name, requested ? settled.exported : {})];
  });
}

/** Report requirements replaced by a bare add and edits the lock
 * changes leave out, then the packages gained, moved or lost (cli-2, cli-3). */
export function editLines(root: string, settled: Settled, edit: RequestEdit): string[] {
  const { prior, name, request, bare } = edit;
  const lines: string[] = [];
  const changes = lockChanges(root, settled);
  const kept = settled.lock.packages[name];
  if (request === null) {
    if (kept || !settled.before?.packages[name]) {
      const why = kept?.requiredBy.length ? ` (still required by ${kept.requiredBy.join(", ")})` : "";
      lines.push(`Removed ${name} from spex.yaml${why}`);
    }
  } else {
    const previous = prior?.requests.packages[name];
    if (bare && previous && "version" in previous && "version" in request && previous.version !== request.version) {
      lines.push(`Updated ${name} requirement ${previous.version} → ${request.version} in spex.yaml`);
    } else if (kept && prior?.version !== settled.lock.requests && !changes.some((change) => change.name === name)) {
      // The new lock names the digest of the exact request bytes saved.
      const value = "version" in request ? request.version : `folder ${request.path}`;
      lines.push(previous
        ? `Updated ${name} in spex.yaml to ${value} (still ${versionOf(root, name, kept)})`
        : `Added ${name} ${value} to spex.yaml`);
    }
  }
  if (!lines.length && !changes.length) {
    if (settled.lockWritten) lines.push("Updated spex.lock");
    for (const pkg of settled.installedNow) {
      lines.push(`Reinstalled ${pkg} ${versionOf(root, pkg, settled.lock.packages[pkg]!)}`);
    }
    if (!settled.install.unchanged && !settled.installedNow.size) lines.push("Updated package installation");
    const skills = skillChangeLines(settled.exported);
    lines.push(...skills);
    if (settled.exported.changed && !skills.length && !settled.exported.writtenSpecs.length) lines.push("Updated package placements");
  }
  const states = packageStates(root, settled.lock);
  for (const change of changes) {
    lines.push(changeLine(root, settled, change, edit), ...specLines(settled.exported.specs, settled.lock, change.name));
    if (change.to === null) continue;
    lines.push(...skillLines(root, settled.lock, change.name, states.get(change.name)!));
  }
  lines.push(...missingPathLines(settled), ...leftToAppLines(root, settled));
  if (!lines.length && !settled.exported.writtenSpecs.length) lines.push("Nothing changed.");
  if (request && "version" in request && kept && isRegistrySource(kept.source)
    && request.version !== kept.source.version && parseRequirement(request.version).op === "exact") {
    lines.push(`${name}: exact matching ignores build metadata. Requested ${request.version}, selected ${kept.source.version}.`);
  }
  if (request) lines.push(...sameVersionSpecs(settled, changes, name));
  return lines;
}

/** The line naming the app's built-in spec package an install left to
 * the app, no seed and no registry serving it: marked built in, for
 * the Spex app to install (cli-4). */
export function leftToAppLine(name: string, version: string): string {
  return `${name} ${version}  built in — the Spex app installs it when it opens this project`;
}

/** The lines naming each spec package an install left to the app. */
export function leftToAppLines(root: string, settled: Settled): string[] {
  return (settled.install.left ?? []).map((name) => leftToAppLine(name, versionOf(root, name, settled.lock.packages[name]!)));
}

/** The lines naming each folder package whose folder is not at its path
 * here (environments-7). */
export function missingPathLines(settled: Settled): string[] {
  return settled.install.missingPaths.map((name) => {
    const source = settled.lock.packages[name]?.source;
    return `Files missing for ${name}: no folder at ${source && isPathSource(source) ? source.path : "its path"}`;
  });
}
