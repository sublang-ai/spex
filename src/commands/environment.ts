// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The environment a package command acts on (cli-1, environments-26,
// DR-165): its root is the nearest folder, the current one included,
// holding `spex.yaml`, else the top level of the Git work tree the
// current folder lies in, else the current folder. Its instance is the
// `space` its `spex.yaml` names, else the home's default instance
// (environments-2). The home is `SPEX_HOME` else `~/.spex`, read with
// no folder check; the store and the cache are the ones the app's core
// uses under it, so both hosts share one store (environments-7). No
// clone, lease, session or record of the home is read or written: a
// root inside the Spex home is refused, as is the user's home folder.

import { spawnSync } from "node:child_process";
import { lstatSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import {
  builtinRegistrySource,
  compositeRegistry,
  ContentStore,
  environmentInstance,
  environmentRegistry,
  type EnvironmentRegistry,
  FormatError,
  gitSource,
  installRegistryOrder,
  IncompatibleReleasesError,
  isInsidePath,
  isPathRequest,
  LegacyLockError,
  LegacyRequestsError,
  LockError,
  MissingDependencyError,
  parseLock,
  parseRegistrySettings,
  parseRequests,
  PlacementReadError,
  RegistryClient,
  RegistryError,
  RequestsError,
  unaskedRegistry,
  type GitSource,
  type Issue,
  type Lock,
  type RegistrySource,
  type RegistrySourceLock,
  type Requests,
} from "../lib/environment/index.js";
import { skillFrontmatter } from "../lib/environment/format.js";
import { emptyReformat } from "../lib/environment/reformat.js";
import { actualPath, within } from "../lib/environment/source-path.js";
import { readVersioned, WrongEntryError, type FileVersion } from "../lib/files.js";
import { CredentialChanged, type AuthScope, type GitHostClient } from "../lib/git-host.js";
import { accountAt, instanceAt, type HomeFile, type HomeInstance } from "../lib/home-file.js";
import { canonicalOrigin } from "../lib/instance.js";
import { clientOf, credentialsOf, defaultInstance, homeDir, hostCause, invalidResponse, nameOf, readHome, registryName, serviceFailure } from "./home.js";
import { Refusal } from "./run.js";
import { requiringReleases } from "./versions.js";

export { actualPath };

/** Why a folder cannot be an environment's root (cli-1), or null: the
 * user's home folder, a folder inside the Spex home, and a folder whose
 * `.spex` holds the home. */
export function refusedRoot(dir: string, home: string): string | null {
  const at = actualPath(dir);
  const spexHome = actualPath(home);
  if (at === actualPath(homedir())) return "is your home folder, where spex manages no packages";
  if (within(spexHome, at)) {
    return `lies in the Spex home ${home}, which the app keeps`;
  }
  if (within(join(at, ".spex"), spexHome)) return `holds the Spex home ${home} as its .spex`;
  return null;
}

function unreadable(name: "spex.yaml" | "spex.lock"): Refusal {
  return new Refusal(`cannot read ${name} — check that it is a file and you have permission to read it`);
}

/** Only an absent entry permits looking for a parent project's requests
 * or registry. A dangling link is still an entry (cli-1). */
export function nearestRequestsFolder(start = process.cwd(), home = homeDir()): string | null {
  for (let dir = start; ; dir = dirname(dir)) {
    if (refusedRoot(dir, home) === null) {
      const file = join(dir, "spex.yaml");
      let entry;
      try {
        entry = lstatSync(file, { throwIfNoEntry: false });
        if (entry?.isFile() || (entry?.isSymbolicLink() && statSync(file, { throwIfNoEntry: false })?.isFile())) return dir;
      } catch { throw unreadable("spex.yaml"); }
      if (entry) throw new Refusal(`spex.yaml in ${dir} is not a file — remove or rename it, then retry`);
    }
    if (dirname(dir) === dir) return null;
  }
}

/** The environment root of a command run in `cwd` (cli-1), spelled as
 * `cwd` is, so a path given from `cwd` compares with it as text. A
 * `spex.yaml` in a folder that cannot be a root is passed over; a root
 * that cannot be one refuses the command. */
export function environmentRoot(cwd: string = process.cwd(), home: string = homeDir()): string {
  const start = resolve(cwd);
  const root = nearestRequestsFolder(start, home) ?? gitTopLevel(start) ?? start;
  const refused = refusedRoot(root, home);
  if (refused !== null) throw new Refusal(`${root} ${refused} — run spex in a project folder`);
  return root;
}

/** The top level of `start`'s Git work tree as Git names it, spelled as
 * `start` is where the two are one folder. */
function spelledAs(start: string, top: string): string {
  const real = actualPath(top);
  const path = relative(real, actualPath(start));
  if (path === "" ) return start;
  if (path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path)) return top;
  const candidate = resolve(start, ...path.split(sep).map(() => ".."));
  return actualPath(candidate) === real ? candidate : top;
}

/** The top level of the Git work tree `cwd` lies in; none where Git is
 * absent or `cwd` lies in no work tree. */
function gitTopLevel(cwd: string): string | null {
  let result;
  try {
    result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
  const top = result.status === 0 ? result.stdout.trim() : "";
  return top === "" ? null : spelledAs(cwd, resolve(top));
}

/** Retain the exact input bytes in case a denied write undoes an add. */
interface ReadInput { bytes: Buffer; text: string; version: FileVersion }
export interface ReadRequests extends ReadInput { requests: Requests }
export interface ReadLock extends ReadInput { lock: Lock }

/** A path under the root as a reader sees it, `/`-separated. */
export function shown(root: string, path: string): string {
  const inside = relative(root, path);
  return inside === "" ? "." : inside.split(sep).join("/");
}

/** What is wrong with a path Spex reads or writes, and the repair
 * (cli-13): something else stands there, or it cannot be read. */
export function pathProblem(root: string, error: unknown): { cause: string; action: string } | null {
  if (error instanceof PlacementReadError) return { cause: `${error.path} cannot be read`, action: `make ${error.path} readable` };
  if (!(error instanceof WrongEntryError)) return null;
  const name = shown(root, error.path);
  return { cause: `${name} is ${error.kind}`, action: `move ${name} aside` };
}

/** Only a local path request overrides the default publication folder. */
export function requestedPath(requests: Requests | null, name: string): string | undefined {
  const request = requests?.packages[name];
  return request && isPathRequest(request) ? request.path : undefined;
}

export function missingRequestedFolder(name: string, path: string, folderMissing = true): string {
  const cause = folderMissing ? `no folder at ${path}` : `${path} has no meta.yaml, so it is no package`;
  return `${name}: ${cause} — fix its path in spex.yaml, or spex remove ${name}`;
}

/** A link, even a dangling one, occupies the destination. */
function freeDestination(path: string): boolean {
  try {
    const parent = lstatSync(dirname(path), { throwIfNoEntry: false });
    return !parent || (parent.isDirectory() && !lstatSync(path, { throwIfNoEntry: false }));
  } catch { return false; }
}

export function legacyFolder(folder: string): Refusal {
  return new Refusal(`${folder} uses format 2 — spex migrate ${folder} <new-folder>, review the copy, then replace the old folder or change its request path. Republish at a new version.`);
}

/** Until the manifest can be read, layout errors can be misleading. */
export function refuseInvalidManifestYaml(folder: string, issues: readonly Issue[]): void {
  const yaml = issues.find((issue) => issue.rule === "yaml" && issue.path === "meta.yaml");
  if (yaml) throw new Refusal(`${folder.replace(/\/$/, "")}/meta.yaml: ${yaml.message} — fix it, then retry`);
}

/** A field's own correction takes precedence over the command's fallback.
 * Keep issues separate: one specific correction says nothing about the next. */
export function releaseProblem(issue: Issue, fallback: string): string {
  const { rule, path, message } = issue;
  if (rule === "format" || rule === "version" || rule === "missing-manifest"
    || rule === "manifest-read" || rule === "manifest-kind"
    || (rule === "language" && path?.startsWith("spec/"))
    || (rule === "provides" && message.startsWith("provides is an empty list — "))) return message;
  return `${message} — ${fallback}`;
}

export function packageProblems(issues: readonly Issue[]): string {
  return issues.map((issue) => {
    const file = issue.path ? `${issue.path}: ` : "";
    return file + releaseProblem(issue, issue.path === "meta.yaml" ? "fix its meta.yaml, then retry" : "fix it, then retry");
  }).join("; ");
}

/** A skill description helps agents discover it. Check the validated
 * inventory, including support skills and retained copies on refresh. */
export function skillDescriptionWarnings(folder: string, data: ReadonlyMap<string, Buffer>, sources?: ReadonlyMap<string, string>): string[] {
  const warnings: string[] = [];
  for (const [path, bytes] of data) {
    const skill = /^(skills\/[^/]+)\/SKILL\.md$/.exec(path)?.[1];
    if (!skill || skillFrontmatter(bytes.toString("utf8")).description) continue;
    const source = sources?.get(skill)?.replace(/\/$/, "") ?? `${folder.replace(/\/$/, "")}/${skill}`;
    warnings.push(`Warning: ${source}/SKILL.md lacks a description. Agents may not discover this skill. Add a nonempty description to its front matter.`);
  }
  return warnings;
}

/** Name the affected files in an authored release, including its translations. */
export function releaseRefusal(folder: string, issues: readonly Issue[], specSource?: string): Refusal {
  refuseInvalidManifestYaml(folder, issues);
  if (issues.some((issue) => issue.rule === "format" && issue.format === 2)) return legacyFolder(folder);
  const root = folder.replace(/\/$/, "");
  return new Refusal(issues.map((issue) => {
    const file = issue.path ? `${root}/${issue.path}` : root;
    const remedy = issue.originalSpec
      ? `match the IDs in ${specSource ?? `${root}/${issue.originalSpec}`}, then retry`
      : "fix it, then retry";
    return `${file}: ${releaseProblem(issue, remedy)}`;
  }).join("; "));
}

export function incompatibleReleases(name: string, releases: IncompatibleReleasesError["releases"]): Refusal {
  const versions = releases.map(({ version, format }) => `${version} (format ${format})`).join(", ");
  return new Refusal(`${name}: incompatible releases ${versions} — choose a published format 3 release`);
}

function requestGuidance(error: LegacyRequestsError): Refusal {
  const guide = "Upgrade steps: https://github.com/sublang-ai/spex/blob/main/docs/upgrading.md#spec-package-format-3";
  if (error.format === 2 && !error.candidates.length) return new Refusal(`spex.yaml still uses select — fix the package name, then review main and remove select\n${guide}`);
  const lines = [error.format === 1 ? "spex.yaml uses format 1" : "spex.yaml still uses select"];
  for (const { name, location, folder, edits = [] } of error.candidates) {
    lines.push(`${name}: review main in meta.yaml ${location}`);
    if (folder !== undefined && isInsidePath(folder)) {
      const source = /^[\w./-]+$/.test(folder) ? folder : JSON.stringify(folder);
      lines.push(`  If ${source} uses format 2, run spex migrate ${source} <new-folder> from the project root, review the copy and change the request path to it.`);
    }
    for (const edit of edits) lines.push(`  ${edit}`);
  }
  lines.push(error.format === 1 ? "After review, set format: 2 in spex.yaml and run spex update" : "After review, run spex update", guide);
  return new Refusal(lines.join("\n"));
}

/** Missing settings select the default registry. An unreadable file
 * or invalid address must never silently send a request elsewhere. */
export function registrySettings(file: string): Pick<Requests, "registry"> | null {
  try {
    const { bytes } = readVersioned(file);
    return bytes === null ? null : parseRegistrySettings(bytes.toString("utf8"));
  } catch (error) {
    throw inputRefusal(error, dirname(file));
  }
}

/** Whether an explicit update converts the environment as it stands
 * (environments-109). A failed read keeps the refusal at hand. */
function convertible(root: string | undefined): boolean {
  try { return root !== undefined && emptyReformat(root) !== null; } catch { return false; }
}

/** Use the same recovery for read-only inspection and changes. */
export function inputRefusal(error: unknown, root?: string): Refusal {
  if ((error instanceof LegacyRequestsError || error instanceof LegacyLockError) && convertible(root)) {
    return new Refusal(error instanceof LegacyLockError
      ? "spex.lock uses format 1 and holds no package — run spex update"
      : "spex.yaml uses format 1 and requests no package — run spex update");
  }
  if (error instanceof LegacyRequestsError) return requestGuidance(error);
  if (error instanceof RequestsError && error.newerFormat !== undefined) return new Refusal("spex.yaml is from a newer Spex — update Spex");
  if (error instanceof LegacyLockError) return new Refusal("spex.lock uses format 1 — review spex.yaml for format 2, then spex update");
  if (error instanceof LockError) {
    if (error.newerFormat !== undefined) return new Refusal("spex.lock is from a newer Spex — update Spex");
    if (error.incompatibleFormat !== undefined) return new Refusal(`spex.lock uses unsupported format ${JSON.stringify(error.incompatibleFormat)} — use a compatible Spex`);
    const missing = error.issues.filter((issue) => issue.rule === "registry");
    if (missing.length) {
      return new Refusal(missing.map(({ path }) => {
        const name = path!.slice("packages.".length, -".source".length);
        return `${name}: spex.lock names no registry address for it — spex update writes spex.lock again`;
      }).join("\n"));
    }
    return new Refusal(`${error.message} — spex update rewrites it`);
  }
  if (error instanceof RequestsError) {
    const guided = ["format", "packages", "language", "space", "registry", "version", "request", "managed-path"];
    if (error.issues.every(({ rule }) => guided.includes(rule))) return new Refusal(error.message);
    return new Refusal(`${error.message} — fix the file, then retry`);
  }
  const problem = root ? pathProblem(root, error) : null;
  if (problem) return new Refusal(`${problem.cause} — ${problem.action}, then retry`);
  if (root && error instanceof Error && "code" in error) {
    // A directory read can fail without a path.
    for (const name of ["spex.yaml", "spex.lock"] as const) {
      const file = join(root, name);
      if (("path" in error && error.path === file) || (error.code === "EISDIR" && isDirectory(file))) return unreadable(name);
    }
  }
  throw error;
}

export class Environment {
  readonly root: string;
  readonly homeDir: string;
  /** `home.yaml` as it stood when the command began; null where none. */
  readonly home: HomeFile | null;
  readonly requestsFile: string;
  readonly lockFile: string;
  readonly store: ContentStore;
  readonly cache: string;
  readonly git: GitSource;
  private readonly registries = new Map<string, { remote: RegistryClient; source: RegistrySource }>();
  private readonly clients = new Map<string, GitHostClient>();
  private builtin?: RegistrySource;

  constructor(cwd: string = process.cwd()) {
    this.homeDir = homeDir();
    this.root = environmentRoot(cwd, this.homeDir);
    this.home = readHome(this.homeDir);
    this.requestsFile = join(this.root, "spex.yaml");
    this.lockFile = join(this.root, "spex.lock");
    this.store = new ContentStore(this.homeDir);
    this.cache = join(this.homeDir, "cache");
    this.git = gitSource(this.cache);
  }

  /** `spex.yaml` as it stands, null where absent; one that does not read
   * refuses the command saying why and what to do (environments-2,
   * cli-13). */
  readRequests(): ReadRequests | null {
    try {
      const { bytes, version } = readVersioned(this.requestsFile);
      if (bytes === null) return null;
      const text = bytes.toString("utf8");
      return { requests: parseRequests(text), bytes, text, version };
    } catch (error) {
      throw inputRefusal(error, this.root);
    }
  }

  /** Changing the command's argument alone would select a different
   * folder. Offer a move or request edit only if that identity is free. */
  releaseNameRefusal(command: "publish" | "export", requests: Requests | null, name: string, held: string, override?: string): Refusal {
    const requested = command === "publish" ? requestedPath(requests, name) : undefined;
    const folder = requested ?? `spex-packages/${name}`;
    const [org, pkg] = name.split("/");
    const [otherOrg, otherPkg] = held.split("/");
    const fields = [org !== otherOrg && `org: ${org}`, pkg !== otherPkg && `name: ${pkg}`].filter(Boolean);
    let fix = `set ${fields.join(" and ")} in its meta.yaml`;
    if (pkg !== otherPkg && isDirectory(join(this.root, folder, "spec"))) fix += " and update the spec filenames, headings and item IDs to match";
    const target = `spex-packages/${held}`;
    const retry = command === "export" ? `spex export ${held}` : `spex publish ${held}${override ? ` --registry ${override}` : ""} --dry-run`;
    if (requested !== undefined) {
      if (!requests?.packages[held]) fix += `, or rename the request in spex.yaml to ${held} and run ${retry}`;
    } else if (freeDestination(join(this.root, target)) && (command === "export" || !requestedPath(requests, held))) {
      fix += `, or move this folder to ${target}/ and run ${retry}`;
    }
    return new Refusal(`${folder} holds ${held}, not ${name} — ${fix}`);
  }

  /** Refuse malformed lock contents outside an explicit update. */
  readLock(): ReadLock | null {
    const read = this.readLockForUpdate();
    if (read && !read.lock) throw inputRefusal(read.error, this.root);
    return read;
  }

  /** Retain the file version even when an update has to resolve from
   * scratch. Unknown lock formats cannot be replaced (environments-80). */
  readLockForUpdate(): ReadLock | (Omit<ReadLock, "lock"> & { lock: null; error: LockError }) | null {
    let input;
    try { input = readVersioned(this.lockFile); }
    catch (error) { throw inputRefusal(error, this.root); }
    const { bytes, version } = input;
    if (bytes === null) return null;
    const text = bytes.toString("utf8");
    try {
      return { lock: parseLock(text), bytes, text, version };
    } catch (error) {
      if (!(error instanceof LockError) || (error.incompatibleFormat !== undefined && !(error instanceof LegacyLockError))) throw inputRefusal(error);
      return { lock: null, bytes, text, version, error };
    }
  }

  /** The home's default instance (storage-2). */
  defaultOrigin(): string {
    return canonicalOrigin(defaultInstance(this.home).origin);
  }

  /** The environment's instance (environments-2): the `space` the
   * requests name, else the home's default instance. */
  instanceOf(requests: Pick<Requests, "space"> | null): string {
    return environmentInstance(requests, { origin: defaultInstance(this.home).origin, instances: this.home?.instances ?? [] });
  }

  registryOf(requests: Pick<Requests, "space" | "registry"> | null): EnvironmentRegistry {
    return environmentRegistry(requests, { origin: defaultInstance(this.home).origin, instances: this.home?.instances ?? [] });
  }

  /** A registry as the reader knows it (cli-22): its descriptor's
   * display name, else its host; never a Space entry's name. */
  registryName(origin: string): Promise<string> {
    return registryName(this.homeDir, origin);
  }

  /** The login a registry call presents at an origin, for a refusal to
   * name (cli-13): null where this computer holds no sign-in for that
   * purpose there; undefined where it holds one whose login cannot be
   * read now. A Space's login is its home entry's; a registry's is read
   * from its account API. */
  async loginAt(origin: string): Promise<string | null | undefined> {
    const credentials = credentialsOf(this.homeDir, origin, "registry");
    try { if (!(await credentials.read())) return null; } catch { return undefined; }
    try {
      return (await clientOf(origin, credentials, undefined, "registry").me()).login;
    } catch {
      try { return (await credentials.read()) ? undefined : null; } catch { return undefined; }
    }
  }

  /** A registry's refusal or failure as one phrase ending in what to do
   * (cli-13): the registry named as cli-22 names it, a private package by
   * the sign-in state, a 403 by the operation refused. */
  async registryRefusal(error: unknown, context: { origin: string; scope: AuthScope } & (
    { operation?: "read" } | { operation: "publish"; version: string; path: string }
  )): Promise<Refusal> {
    if (error instanceof Refusal) return error;
    if (error instanceof FormatError) {
      return new Refusal(`the package is not ready: ${packageProblems(error.issues)}`);
    }
    if (!(error instanceof RegistryError)) return new Refusal(`${error instanceof Error ? error.message : String(error)} — retry`);
    if (error instanceof IncompatibleReleasesError) return incompatibleReleases(error.packageName!, error.releases);
    let origin = context.origin;
    try { if (error.registry !== undefined) origin = canonicalOrigin(error.registry); } catch { /* the registry asked */ }
    const name = await this.registryName(origin);
    const pkg = error.packageName;
    // `spex login` selects this folder's package registry (cli-10).
    // An exact locked source at another registry names that target.
    const login = context.operation !== "publish" && origin === context.origin
      ? "spex login"
      : `spex login --registry ${origin}`;
    const about = pkg ? `${pkg}: ` : "";
    if (error.cause instanceof CredentialChanged) return new Refusal(`your sign-in at ${name} changed meanwhile — retry`);
    if (error.code === "reauth_required") return new Refusal(`sign-in expired at ${name} — ${login}`);
    if (error.code === "suppressed" && error.version) {
      return new Refusal(`${pkg}@${error.version} is suppressed at ${name} — choose another release`);
    }
    if (context.operation === "publish" && (error.kind === "forbidden" || error.code === "not_found")) {
      const org = pkg?.split("/")[0] ?? "this org";
      return new Refusal(`${org} is not yours at ${name} — claim it at ${origin}/account/orgs?scope=registry`);
    }
    switch (error.kind) {
      case "not_found":
      case "forbidden": {
        const who = await this.loginAt(origin);
        const hidden = error.kind === "not_found";
        const account = typeof who === "string" ? `@${who}` : "this account";
        const reason = hidden
          ? `${about}not at ${name}, or ${who === null ? "private" : `not shared with ${account}`}`
          : `${about}not shared with ${account} at ${name}`;
        if (error instanceof MissingDependencyError) {
          const needs = requiringReleases(error.requiredBy);
          if (!hidden) return new Refusal(`${reason} (${needs.join(", ")}) — check access to ${pkg}, then retry`);
          const fixes = new Set(error.requiredBy.map(({ by, folder, via }) => folder
            ? `check the dependency in ${folder}/meta.yaml` : `choose another release of ${via?.[0].name ?? by} or ask its owner`));
          const signIn = who === null ? `if private, run ${login}, otherwise ` : "";
          return new Refusal(`${reason} (${needs.join(", ")}) — ${signIn}${[...fixes].join(", ")}`);
        }
        const fix = !hidden ? "ask its owner" : who === null ? `${login}, then retry` : "check the name, or ask its owner";
        return new Refusal(`${reason} — ${fix}`);
      }
      case "unauthenticated":
        return new Refusal(`sign-in expired at ${name} — ${login}`);
      case "unavailable":
        if (error.code === "orgs_unavailable") return new Refusal(`Your orgs at ${name} could not be read — check the connection, then retry`);
        if (error.code === "unreachable") return new Refusal(`${name} could not be reached — check the connection, then retry`);
        // A registry the lock names by no address is never asked.
        if (error.code === "unasked") return new Refusal(`${about}spex.lock names no registry address for it — spex update writes spex.lock again`);
        if (error.status !== undefined) return new Refusal(serviceFailure(name, error.status));
        // No sign-in to present: its cause, which says what to do.
        return new Refusal(/ — /.test(error.message) ? error.message : `${error.message} — retry later`);
      case "rejected": {
        if (error.status === 409 && context.operation === "publish") {
          return new Refusal(`${pkg}@${context.version} already exists at ${name} — raise version in ${context.path}/meta.yaml`);
        }
        if (error.status === 413) {
          const limit = error.archiveLimitBytes;
          const size = limit === undefined ? "" : ` of ${limit} ${limit === 1 ? "byte" : "bytes"}`;
          return new Refusal(`${pkg} exceeds the archive limit${size} at ${name} — reduce the release size`);
        }
        const issues = (error.details ?? []).map((issue) => {
          const { code, path, message } = issue as { code: string; path?: string; message: string };
          return `${code}: ${path ? `${path}: ` : ""}${message}`;
        });
        return new Refusal([`${name} refused ${pkg} — fix the reported issues`, ...issues].join("\n"));
      }
      case "format":
      case "unreadable":
        return new Refusal(invalidResponse(name, error.status ?? 200));
    }
  }

  /** A Space as the reader knows it: its display name where the home
   * holds one, else its host. */
  nameOf(origin: string): string {
    const entry: HomeInstance = (this.home && instanceAt(this.home, origin)) ?? { origin, clientId: "spex" };
    return nameOf(entry);
  }

  /** Whether the device is signed in at an instance: the home lists it
   * with its account, not signed out. */
  signedInAt(origin: string): boolean {
    return this.home !== null && accountAt(this.home, origin) !== null;
  }

  /** Every instance the home is signed in to, in its order. */
  signedIn(): string[] {
    return (this.home?.instances ?? []).filter((entry) => this.signedInAt(entry.origin)).map((entry) => entry.origin);
  }

  /** Bind each refusal to the very pair used by this request. Only
   * the access secret goes to the registry (environments-12). */
  async tokenAt(origin: string) {
    if (!(await credentialsOf(this.homeDir, origin, "registry").read())) return null;
    try {
      const client = this.clientAt(origin);
      const used = await client.accessCredential();
      if (!used) return null;
      return {
        access: used.access,
        refused: async () => {
          if (!(await client.signOutRefused(used))) throw new CredentialChanged();
        },
      };
    } catch (error) {
      throw new Error(hostCause(error, await this.registryName(origin)));
    }
  }

  /** One registry-purpose client per origin. A refused refresh affects
   * only its registry slot and never the Space's home entry. */
  private clientAt(origin: string): GitHostClient {
    const at = canonicalOrigin(origin);
    const key = at;
    let client = this.clients.get(key);
    if (!client) {
      client = clientOf(at, credentialsOf(this.homeDir, at, "registry"), undefined, "registry");
      this.clients.set(key, client);
    }
    return client;
  }

  /** The built-in spec package as this device's seed holds it
   * (environments-7): what the app seeded into the
   * shared store, read from `cache/builtins/`; the command line ships
   * none of its own. */
  seed(): RegistrySource {
    this.builtin ??= builtinRegistrySource({ store: this.store, cacheDir: this.cache });
    return this.builtin;
  }

  /** One package registry and its independent grant, composed with the
   * device's built-in seed (environments-12). */
  private registry(origin: string): { remote: RegistryClient; source: RegistrySource } {
    const at = canonicalOrigin(origin);
    const key = at;
    let registry = this.registries.get(key);
    if (!registry) {
      const remote = new RegistryClient({
        url: at,
        token: () => this.tokenAt(at),
      });
      registry = { remote, source: compositeRegistry(this.seed(), remote) };
      this.registries.set(key, registry);
    }
    return registry;
  }

  registryAt(origin: string): RegistrySource {
    return this.registry(origin).source;
  }

  registryClientAt(origin: string): RegistryClient {
    return this.registry(origin).remote;
  }

  /** The registries an install asks for a registry package's files, in
   * the library's order (environments-7). */
  installRegistries(instance: string, source: RegistrySourceLock): RegistrySource[] {
    return installRegistryOrder(instance, source.registry, [])
      .map((entry) => ("origin" in entry ? this.registryAt(entry.origin) : compositeRegistry(this.seed(), unaskedRegistry(entry.unasked))));
  }
}

/** Whether a folder stands at a path. */
export function isDirectory(path: string): boolean {
  try { return statSync(path).isDirectory(); } catch { return false; }
}
