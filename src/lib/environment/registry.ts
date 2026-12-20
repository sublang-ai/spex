// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The package registry source (environments-12), using its independent
// registry account. The version index carries every
// version with its dependencies, so a dependency graph
// resolves from indexes alone; a version resource is read only for a
// version picked; files come by raw URL or the release archive, each
// verified by its digest elsewhere. Registry-grant refusals are reported
// with the token refused and never affect Space grants.

import { setImmediate, setTimeout as delay } from "node:timers/promises";
import { canonicalOrigin } from "../instance.js";
import { isPackageName, portablePathIssues, sha256Hex } from "./format.js";
import { compareVersions, isRequirement, isVersion } from "./semver.js";

export type RegistryErrorKind = "not_found" | "forbidden" | "unauthenticated" | "unavailable" | "unreadable" | "format" | "rejected";

export class RegistryError extends Error {
  /** The HTTP status the registry answered, where it answered one. */
  readonly status?: number;
  readonly version?: string;
  /** The registry that answered, by its URL, where one did. */
  readonly registry?: string;
  /** Compressed byte limit, only when the registry supplied it. */
  readonly archiveLimitBytes?: number;
  constructor(
    readonly kind: RegistryErrorKind,
    /** The spec package the answer was about, where there is one. */
    readonly packageName: string | undefined,
    message: string,
    /** The registry's error code and issues, for a refused publish. */
    readonly code?: string,
    readonly details?: unknown[],
    answer: { status?: number; registry?: string; version?: string; archiveLimitBytes?: number } = {},
  ) {
    super(message);
    this.name = "RegistryError";
    if (answer.version !== undefined) this.version = answer.version;
    if (answer.status !== undefined) this.status = answer.status;
    if (answer.registry !== undefined) this.registry = answer.registry;
    if (answer.archiveLimitBytes !== undefined) this.archiveLimitBytes = answer.archiveLimitBytes;
  }
}

/** A registry's URL as a reader reads it: its host, with its port where
 * it names one. */
export function registryHost(url: string): string {
  try { return new URL(url).host || url; } catch { return url; }
}

export interface VersionIndexEntry {
  version: string;
  format: number;
  published_at?: string;
  checksum: string;
  yanked: boolean;
  suppressed: boolean;
  dependencies: Record<string, string>;
}

export interface VersionIndex {
  org: string;
  name: string;
  latest?: string | null;
  versions: VersionIndexEntry[];
}

export interface VersionResource {
  org: string;
  name: string;
  version: string;
  format: number;
  description?: string;
  license?: string;
  repository?: string;
  languages?: string[];
  dependencies: Record<string, string>;
  checksum: string;
  size?: number;
  published_at?: string;
  yanked: boolean;
  suppressed: boolean;
  yank_reason?: string;
  suppress_reason?: string;
  files?: { path: string; size: number; sha256: string; executable: boolean }[];
  dist?: { tarball: string; sha256: string };
}

export interface SearchResult {
  name: string;
  description: string;
  versions: string[];
}

/** An org the signed-in person may publish to (environments-27): its
 * name, its group's path in the instance, and the person's role there. */
export interface RegistryOrg {
  provider?: string;
  name: string;
  path: string;
  role: string;
}

/** How long the core waits for the registry's orgs (environments-27). */
export const ORGS_TIMEOUT_MS = 2_000;

/** What resolving and installing read from a registry (environments-12),
 * served by Spex Space, the stand-in and the built-in spec package alike. */
export interface RegistrySource {
  /** The registry the lock names in a registry source. */
  readonly url: string;
  index(name: string): Promise<VersionIndex>;
  version(name: string, version: string): Promise<VersionResource>;
  file(name: string, version: string, path: string): Promise<Uint8Array>;
  archive(name: string, version: string): Promise<Uint8Array>;
  publish(name: string, version: string, tgz: Uint8Array): Promise<void>;
  search(query: string): Promise<SearchResult[]>;
}

/** The only manifest format this client reads (DR-104 schema versions). */
export const KNOWN_FORMAT = 3;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function splitName(name: string): [string, string] {
  if (!isPackageName(name)) throw new RegistryError("not_found", name, `"${name}" is not a <org>/<pkg> name`);
  return name.split("/") as [string, string];
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function readDependencies(raw: unknown): Record<string, string> | undefined {
  if (!isPlainObject(raw) || !Object.entries(raw).every(([name, value]) => isPackageName(name) && typeof value === "string" && isRequirement(value))) return undefined;
  return raw as Record<string, string>;
}

const checksum = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/** Validate a version index answer, or throw `unreadable`. */
export function readVersionIndex(name: string, raw: unknown): VersionIndex {
  const unreadable = (why: string): RegistryError => new RegistryError("unreadable", name, `the registry's version index for ${name} is unreadable: ${why}`);
  if (!isPlainObject(raw) || !Array.isArray(raw.versions)) throw unreadable("no versions");
  const [org, pkg] = splitName(name);
  if (raw.org !== org || raw.name !== pkg) throw unreadable("package identity differs from the request");
  const seen = new Set<string>();
  const versions: VersionIndexEntry[] = [];
  for (const entry of raw.versions) {
    if (!isPlainObject(entry) || typeof entry.version !== "string" || !isVersion(entry.version) || !Number.isInteger(entry.format)) throw unreadable("an entry lacks a valid version or integer format");
    if (seen.has(entry.version)) throw unreadable(`duplicate version ${entry.version}`);
    seen.add(entry.version);
    // An older format's fields have no meaning to this client. Retain
    // its identity so resolution can explain an incompatible request.
    if (entry.format !== KNOWN_FORMAT) {
      versions.push({ version: entry.version, format: entry.format as number, checksum: "", dependencies: {}, yanked: false, suppressed: false });
      continue;
    }
    const dependencies = readDependencies(entry.dependencies);
    if (!dependencies || !checksum(entry.checksum) || typeof entry.yanked !== "boolean" || typeof entry.suppressed !== "boolean") throw unreadable(`version ${entry.version} has invalid metadata`);
    versions.push({
      version: entry.version, format: KNOWN_FORMAT,
      ...(typeof entry.published_at === "string" ? { published_at: entry.published_at } : {}),
      checksum: entry.checksum, yanked: entry.yanked, suppressed: entry.suppressed, dependencies,
    });
  }
  return { org, name: pkg, latest: typeof raw.latest === "string" ? raw.latest : null, versions };
}

/** Validate a version resource answer: a format this client does not
 * know is refused naming it (environments-12). */
export function readVersionResource(name: string, version: string, raw: unknown): VersionResource {
  const unreadable = (why: string): RegistryError => new RegistryError("unreadable", name, `the registry's answer for ${name} ${version} is unreadable: ${why}`);
  if (!isPlainObject(raw)) throw unreadable("not an object");
  if (raw.format !== KNOWN_FORMAT) {
    throw new RegistryError("format", name, `${name} ${version} is in format ${JSON.stringify(raw.format ?? null)}, which this Spex does not read`);
  }
  const [org, pkg] = splitName(name);
  if (raw.org !== org || raw.name !== pkg || raw.version !== version || !isVersion(version)) throw unreadable("package or version identity differs from the request");
  const dependencies = readDependencies(raw.dependencies);
  if (!dependencies || !checksum(raw.checksum) || typeof raw.yanked !== "boolean" || typeof raw.suppressed !== "boolean") throw unreadable("invalid dependencies, checksum or eligibility");
  let files: VersionResource["files"];
  let dist: VersionResource["dist"];
  if (raw.suppressed) {
    if (raw.files !== undefined || raw.dist !== undefined) throw unreadable("a suppressed version exposes files or distribution");
  } else {
    if (!Array.isArray(raw.files)) throw unreadable("files is not a list");
    files = raw.files.map((file) => {
      if (!isPlainObject(file) || typeof file.path !== "string" || !checksum(file.sha256)
        || !Number.isSafeInteger(file.size) || (file.size as number) < 0 || typeof file.executable !== "boolean") {
        throw unreadable("a file entry has invalid path, size, digest or executable flag");
      }
      return { path: file.path, size: file.size as number, sha256: file.sha256, executable: file.executable };
    });
    const paths = files.map((file) => file.path);
    if (!paths.includes("meta.yaml") || new Set(paths).size !== paths.length || portablePathIssues(paths).length) throw unreadable("invalid, duplicate or missing inventory path");
    const tarball = `/api/v1/packages/${org}/${pkg}/${version}/download`;
    if (!isPlainObject(raw.dist) || typeof raw.dist.tarball !== "string" || raw.dist.tarball.replace(/%2b/ig, "+") !== tarball || raw.dist.sha256 !== raw.checksum) throw unreadable("invalid distribution path or checksum");
    dist = { tarball: raw.dist.tarball, sha256: raw.checksum };
  }
  for (const field of ["yank_reason", "suppress_reason"]) {
    if (raw[field] !== undefined && typeof raw[field] !== "string") throw unreadable(`invalid ${field}`);
  }

  return {
    org,
    name: pkg,
    version,
    format: KNOWN_FORMAT,
    dependencies,
    ...(typeof raw.description === "string" ? { description: raw.description } : {}),
    ...(typeof raw.license === "string" ? { license: raw.license } : {}),
    ...(typeof raw.repository === "string" ? { repository: raw.repository } : {}),
    checksum: raw.checksum,
    yanked: raw.yanked === true,
    suppressed: raw.suppressed === true,
    ...(files ? { files } : {}),
    ...(dist ? { dist } : {}),
    ...(typeof raw.yank_reason === "string" ? { yank_reason: raw.yank_reason } : {}),
    ...(typeof raw.suppress_reason === "string" ? { suppress_reason: raw.suppress_reason } : {}),
  };
}

/** The codes that invalidate only the presented registry grant
 * (environments-12); `token_expired` is not one
 * of them, an expired access secret being a failure of its call. */
export const SIGN_OUT_CODES: readonly string[] = ["invalid_token", "token_revoked", "reauth_required"];

export interface RegistryDescriptor { origin: string; displayName: string; providers: string[] }
export interface SpaceDirectoryEntry { origin: string; displayName: string; signIn: string[] }

export interface RegistryClientOptions {
  url: string;
  /** The independent registry grant. A request-specific refusal hook
   * can retain the version of the grant used, even across concurrent
   * calls. A getter that throws fails the call as `unavailable`. */
  token?: () => Promise<string | { access: string; refused: () => Promise<void> } | null>;
  /** Told the token a call presented when the registry refused it with
   * one of `SIGN_OUT_CODES`, before that call fails (environments-12):
   * awaited; where it throws — the token no longer the registry's stored
   * one — the call fails with what it threw in place of the
   * registry's words, still `unauthenticated`. */
  refused?: (token: string, code: string) => void | Promise<void>;
  fetch?: typeof fetch;
}

/** A registry can reject Content-Length and close the connection while
 * a large write is still in flight. Give that reply a head start after
 * the first chunk, then yield to socket reads between subsequent writes. */
function uploadBody(bytes: Uint8Array): BodyInit {
  const chunk = 64 * 1024;
  if (bytes.length <= chunk) return bytes as BodyInit;
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      controller.enqueue(bytes.subarray(offset, offset + chunk));
      offset += chunk;
      if (offset >= bytes.length) controller.close();
      else return offset === chunk ? delay(100) : setImmediate();
    },
  }, { highWaterMark: 0 }); // Start only when fetch reads, after obtaining the registry grant.
}

/** The package service over HTTP (environments-12). */
export class RegistryClient implements RegistrySource {
  readonly url: string;
  private readonly token?: RegistryClientOptions["token"];
  private readonly refused?: (token: string, code: string) => void | Promise<void>;
  private readonly fetcher: typeof fetch;

  constructor(options: RegistryClientOptions) {
    this.url = options.url.replace(/\/+$/, "");
    this.token = options.token;
    this.refused = options.refused;
    this.fetcher = options.fetch ?? fetch;
  }

  /** Public discovery never presents a stored credential. */
  private async discovery(path: string): Promise<Record<string, unknown>> {
    const response = await this.fetcher(`${this.url}${path}`, { headers: { accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(ORGS_TIMEOUT_MS) });
    if (!response.ok) throw new RegistryError("unavailable", undefined, `service discovery answered ${response.status}`);
    const raw: unknown = await response.json();
    if (!isPlainObject(raw)) throw new RegistryError("unreadable", undefined, "service discovery is unreadable");
    return raw;
  }

  async describe(): Promise<RegistryDescriptor> {
    const raw = await this.discovery("/api/v1/registry");
    if (typeof raw.origin !== "string" || typeof raw.display_name !== "string" || !Array.isArray(raw.providers) || !raw.providers.every((provider) => typeof provider === "string")) {
      throw new RegistryError("unreadable", undefined, "registry descriptor is unreadable");
    }
    return { origin: canonicalOrigin(raw.origin), displayName: raw.display_name, providers: raw.providers as string[] };
  }

  async spaces(): Promise<SpaceDirectoryEntry[]> {
    const raw = await this.discovery("/api/v1/spaces");
    if (!Array.isArray(raw.spaces)) throw new RegistryError("unreadable", undefined, "Space directory is unreadable");
    return raw.spaces.map((entry: unknown) => {
      if (!isPlainObject(entry) || typeof entry.origin !== "string" || typeof entry.display_name !== "string" || !Array.isArray(entry.sign_in) || !entry.sign_in.every((provider) => typeof provider === "string")) {
        throw new RegistryError("unreadable", undefined, "Space directory is unreadable");
      }
      return { origin: canonicalOrigin(entry.origin), displayName: entry.display_name, signIn: entry.sign_in as string[] };
    });
  }

  private async request(path: string, name: string | undefined, init: RequestInit = {}, version?: string): Promise<Response> {
    const headers = new Headers(init.headers);
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const about = name ? `${name}: ` : "";
    const host = registryHost(this.url);
    const at = { registry: this.url };
    let token: string | null = null;
    let refused = this.refused;
    try {
      const grant = this.token ? await this.token() : null;
      if (grant && typeof grant !== "string") {
        token = grant.access;
        refused = grant.refused;
      } else token = grant;
    } catch (error) {
      // No token to be had: the call fails as one the registry could
      // not be asked, so a caller with another registry moves on.
      throw new RegistryError("unavailable", name, `${about}${error instanceof Error ? error.message : String(error)}`, undefined, undefined, at);
    }
    if (token) headers.set("authorization", `Bearer ${token}`);
    let response: Response;
    try {
      response = await this.fetcher(`${this.url}${path}`, { ...init, headers, redirect: "manual" });
    } catch {
      // The runtime's own words (`fetch failed`) name no cause a reader
      // can act on.
      throw new RegistryError("unavailable", name, `${about}${host} could not be reached`, "unreachable", undefined, at);
    }
    if (response.status === (init.method === "PUT" ? 201 : 200)) return response;
    const answered = { status: response.status, registry: this.url, ...(version ? { version } : {}) };
    const protocol = (): RegistryError => new RegistryError("unreadable", name, `${about}${host} returned an invalid error response (${response.status})`, "protocol_error", undefined, answered);
    if (response.ok) throw protocol();
    let body: unknown;
    try { body = await response.json(); } catch { throw protocol(); }
    if (!isPlainObject(body) || !isPlainObject(body.error)) throw protocol();
    const { code, message, details } = body.error;
    const allowed: Record<number, string[]> = {
      404: ["not_found"], 410: ["suppressed"],
      401: ["unauthenticated", "invalid_token", "token_revoked", "token_expired"],
      403: ["forbidden", "reauth_required"], 409: ["version_exists"],
      413: ["payload_too_large"], 422: ["invalid_artifact"],
      429: ["rate_limited"], 500: ["internal_error"], 502: ["provider_unavailable"],
    };
    if (typeof code !== "string" || !allowed[response.status]?.includes(code) || typeof message !== "string" || !message.trim()
      || (details !== undefined && (!Array.isArray(details) || !details.every((issue) => isPlainObject(issue) && typeof issue.code === "string" && typeof issue.message === "string" && issue.message.trim() && (issue.path === undefined || typeof issue.path === "string"))))) throw protocol();
    if (token && SIGN_OUT_CODES.includes(code) && refused) {
      try { await refused(token, code); }
      catch (error) {
        const failure = new RegistryError("unauthenticated", name, `${about}${error instanceof Error ? error.message : String(error)}`, code, details as unknown[] | undefined, answered);
        failure.cause = error;
        throw failure;
      }
    }
    const kind: RegistryErrorKind = response.status === 404 || response.status === 410 ? "not_found"
      : response.status === 401 ? "unauthenticated" : response.status === 403 ? "forbidden"
      : [409, 413, 422].includes(response.status) ? "rejected" : "unavailable";
    const limit = code === "payload_too_large" ? Number(/^the archive exceeds ([1-9]\d*) bytes$/.exec(message)?.[1]) : undefined;
    throw new RegistryError(kind, name, `${about}${host}: ${message}`, code, details as unknown[] | undefined, {
      ...answered, ...(Number.isSafeInteger(limit) ? { archiveLimitBytes: limit } : {}),
    });
  }

  private async json(path: string, name: string | undefined, init: RequestInit = {}, version?: string): Promise<unknown> {
    const response = await this.request(path, name, init, version);
    try {
      return await response.json();
    } catch (error) {
      throw new RegistryError("unreadable", name, `${name ?? "the registry"}: the registry's answer is not JSON: ${(error as Error).message}`);
    }
  }

  async index(name: string, signal?: AbortSignal): Promise<VersionIndex> {
    const [org, pkg] = splitName(name);
    return readVersionIndex(name, await this.json(`/api/v1/packages/${org}/${pkg}`, name, { signal }));
  }

  async version(name: string, version: string, signal?: AbortSignal): Promise<VersionResource> {
    const [org, pkg] = splitName(name);
    return readVersionResource(name, version, await this.json(`/api/v1/packages/${org}/${pkg}/${encodeURIComponent(version)}`, name, { signal }, version));
  }

  async file(name: string, version: string, path: string): Promise<Uint8Array> {
    const [org, pkg] = splitName(name);
    const response = await this.request(`/${org}/${pkg}/${encodeURIComponent(version)}/${encodePath(path)}`, name, { headers: { accept: "*/*" } }, version);
    return new Uint8Array(await response.arrayBuffer());
  }

  async archive(name: string, version: string): Promise<Uint8Array> {
    const [org, pkg] = splitName(name);
    const response = await this.request(`/api/v1/packages/${org}/${pkg}/${encodeURIComponent(version)}/download`, name, { headers: { accept: "application/gzip" } }, version);
    return new Uint8Array(await response.arrayBuffer());
  }

  /** A publish's refusals name what the publisher can act on: an org
   * not theirs, a version already there, or the registry's checks. */
  async publish(name: string, version: string, tgz: Uint8Array): Promise<void> {
    const [org, pkg] = splitName(name);
    const host = registryHost(this.url);
    try {
      // A registry can cancel an oversized request before finishing a
      // compressed error stream. Ask for the small JSON reply uncompressed.
      const upload = {
        method: "PUT",
        headers: { "content-type": "application/gzip", "accept-encoding": "identity", "content-length": String(tgz.byteLength) },
        body: uploadBody(tgz),
        duplex: "half" as const,
      };
      const response = await this.request(`/api/v1/packages/${org}/${pkg}/${encodeURIComponent(version)}`, name, upload);
      let receipt: unknown;
      try { receipt = await response.json(); } catch { /* checked below */ }
      if (response.status !== 201 || !isPlainObject(receipt) || receipt.org !== org || receipt.name !== pkg || receipt.version !== version || receipt.checksum !== sha256Hex(tgz)) {
        throw new RegistryError("unreadable", name, `${host} returned an invalid publication receipt (${response.status})`, "protocol_error", undefined, { status: response.status, registry: this.url });
      }
    } catch (error) {
      if (!(error instanceof RegistryError)) throw error;
      const answer = { status: error.status, registry: this.url, archiveLimitBytes: error.archiveLimitBytes };
      if (error.kind === "forbidden") throw new RegistryError("forbidden", name, `${org} is not yours at ${host}: ${error.message}`, error.code, error.details, answer);
      if (error.kind === "rejected" && error.status === 409) throw new RegistryError("rejected", name, `${name} ${version} is already at ${host}: ${error.message}`, error.code, error.details, answer);
      if (error.kind === "rejected" && error.status === 413) throw new RegistryError("rejected", name, `${name} ${version} is too large for ${host}: ${error.message}`, error.code, error.details, answer);
      if (error.kind === "rejected") throw new RegistryError("rejected", name, `${host} refused ${name} ${version}: ${error.message}`, error.code, error.details, answer);
      throw error;
    }
  }

  /** The orgs the signed-in person may publish to (environments-27):
   * `GET /api/v1/account/orgs` with the device's app token, read within
   * the timeout; null for no answer — a refusal, any other status, a
   * body not in its shape, a network failure, or none in time. */
  async orgs(timeoutMs = ORGS_TIMEOUT_MS): Promise<RegistryOrg[] | null> {
    return this.readOrgs(timeoutMs).catch(() => null);
  }

  private async readOrgs(timeoutMs: number): Promise<RegistryOrg[] | null> {
    const signal = AbortSignal.timeout(timeoutMs);
    const late = new Promise<null>((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true }));
    const asked = (async (): Promise<RegistryOrg[] | null> => {
      const response = await this.request("/api/v1/account/orgs", undefined, { signal });
      if (response.status !== 200) return null;
      const raw: unknown = await response.json();
      if (!isPlainObject(raw) || !Array.isArray(raw.orgs)) return null;
      const orgs: RegistryOrg[] = [];
      for (const org of raw.orgs) {
        if (!isPlainObject(org) || typeof org.name !== "string" || typeof org.path !== "string" || typeof org.role !== "string") return null;
        orgs.push({ name: org.name, path: org.path, role: org.role, ...(typeof org.provider === "string" ? { provider: org.provider } : {}) });
      }
      return orgs.sort((a, b) => a.name.localeCompare(b.name));
    })();
    return Promise.race([asked, late]);
  }

  /** Check publishing rights before a preview or upload. An unreadable
   * answer is not an empty list: neither case authorizes publishing. */
  async checkPublishOrg(name: string, timeoutMs = 30_000): Promise<void> {
    const [org] = splitName(name);
    const orgs = await this.readOrgs(timeoutMs).catch((error: unknown) => {
      // Keep an expired/revoked sign-in distinct from an unreadable or
      // unavailable list; request() already applied its refusal hook.
      if (error instanceof RegistryError && (error.kind === "unauthenticated" || error.code === "reauth_required")) throw error;
      return null;
    });
    if (orgs === null) {
      throw new RegistryError("unavailable", name, `Your orgs at ${registryHost(this.url)} could not be read`, "orgs_unavailable", undefined, { registry: this.url });
    }
    if (!orgs.some((entry) => entry.name === org)) {
      throw new RegistryError("forbidden", name, `${org} is not yours at ${registryHost(this.url)}`, "org_not_owned", undefined, { registry: this.url });
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    const raw = await this.json(`/api/v1/search?q=${encodeURIComponent(query)}`, undefined);
    const unreadable = (): RegistryError => new RegistryError("unreadable", undefined, "the registry's search answer is unreadable");
    if (!isPlainObject(raw) || !Array.isArray(raw.results) || raw.results.length > 20) throw unreadable();
    const out: SearchResult[] = [];
    const seen = new Set<string>();
    for (const result of raw.results) {
      if (!isPlainObject(result) || typeof result.org !== "string" || typeof result.name !== "string" || (result.description !== null && typeof result.description !== "string")) throw unreadable();
      const name = `${result.org}/${result.name}`;
      if (!isPackageName(name) || seen.has(name)) throw unreadable();
      seen.add(name);
      const versions = (await this.index(name)).versions
        .filter((entry) => entry.format === KNOWN_FORMAT && !entry.suppressed && !entry.yanked)
        .sort((a, b) => compareVersions(b.version, a.version)).map((entry) => entry.version);
      if (versions.length) out.push({ name, description: result.description ?? "", versions });
    }
    return out;
  }
}
