// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Requests: an environment's `spex.yaml` (environments-2, DR-104,
// DR-165, DR-168). Exactly `{format: 2, language?, space?, registry?, packages}` — `space`
// the origin of the environment's instance — each package named
// `<org>/<pkg>` and requested from one source — a registry version
// requirement, a path inside the working folder, or a Git repository at
// a revision — with an optional path-based `alias`. Edits go through
// yaml's Document API, so comments and key order survive, and each is a
// versioned write of the bytes it read (DR-111).

import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, isAbsolute, posix } from "node:path";
import { Document, isMap, isScalar, isSeq } from "yaml";

import { readVersioned, writeVersionedBytes } from "../files.js";
import type { AuthScope } from "../git-host.js";
import { defaultInstanceOf, type HomeFile } from "../home-file.js";
import { canonicalOrigin, OriginRefused } from "../instance.js";
import { isLanguageTag, isPackageName, isSkillName, sha256Hex, type Issue } from "./format.js";
import { managedSource } from "./source-path.js";
import { isRequirement } from "./semver.js";
import { parseLock } from "./lock.js";
import { readPackageYaml } from "./yaml.js";

interface RequestExtras {
  alias?: Record<string, string>;
}

export type RegistryRequest = { version: string } & RequestExtras;
export type PathRequest = { path: string } & RequestExtras;
export type GitRequest = { git: string; rev: string; path?: string } & RequestExtras;
export type Request = RegistryRequest | PathRequest | GitRequest;

export interface Requests {
  format: 2;
  language?: string;
  /** The origin of the environment's instance, as `spex.yaml` names it
   * (environments-2). */
  space?: string;
  /** Package service selected independently from Space. */
  registry?: string;
  packages: Record<string, Request>;
}

export class RequestsError extends Error {
  /** The format a `spex.yaml` from a newer Spex names, where it names one. */
  readonly newerFormat?: number;
  constructor(readonly issues: Issue[], newerFormat?: number) {
    const file = issues[0]?.rule === "yaml" ? "spex.yaml cannot be read" : "spex.yaml";
    super(newerFormat !== undefined
      ? `spex.yaml is from a newer Spex (format ${newerFormat})`
      : `${file}: ${issues.map((issue) => issue.message).join("; ")}`);
    this.name = "RequestsError";
    if (newerFormat !== undefined) this.newerFormat = newerFormat;
  }
}

/** Candidate locations for a host to show before any resolution (environments-80). */
export class LegacyRequestsError extends RequestsError {
  readonly candidates: ReturnType<typeof reviewCandidates>;
  constructor(raw: Record<string, unknown>, readonly format: 1 | 2) {
    const candidates = reviewCandidates(raw);
    super([{ rule: format === 1 ? "format" : "select", message: reviewGuidance(candidates, format) }]);
    this.candidates = candidates;
  }
}

export function isRegistryRequest(request: Request): request is RegistryRequest {
  return "version" in request && typeof request.version === "string";
}

export function isPathRequest(request: Request): request is PathRequest {
  return !("git" in request) && "path" in request && typeof request.path === "string";
}

export function isGitRequest(request: Request): request is GitRequest {
  return "git" in request && typeof request.git === "string";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Why a name is no package name, with the rule, one wording wherever a
 * name is refused. */
export function packageNameRefusal(name: string): string {
  return `${JSON.stringify(name)} is not a package name — use <org>/<pkg>, each part lowercase letters, digits and single hyphens, at most 64 characters, like acme/tool`;
}

/** Whether a request path stays inside the working folder. */
export function isInsidePath(path: string): boolean {
  if (path === "" || isAbsolute(path) || path.includes("\\") || /^[a-zA-Z]:/.test(path)) return false;
  const normalized = posix.normalize(path);
  return normalized !== ".." && !normalized.startsWith("../") && !posix.isAbsolute(normalized);
}

/** Check live folder requests where they will be used. Reading the
 * YAML alone must still let a reader remove or replace an old request. */
export function checkRequestFolders(requests: Requests, root: string): void {
  for (const [name, request] of Object.entries(requests.packages)) {
    if (isPathRequest(request) && managedSource(root, request.path)) {
      throw new RequestsError([{ rule: "managed-path", path: `packages.${name}.path`,
        message: `${name}: ${request.path} is in .spex/, managed by Spex — change its path to a project folder outside .spex/ or remove the request` }]);
    }
  }
}

/** Alias keys identify public entries rather than catalog ids. */
export function isAliasPath(value: string): boolean {
  if (value === "spec") return true;
  const [kind, id, extra] = value.split("/");
  return (kind === "skills" || kind === "playbooks") && isSkillName(id) && extra === undefined;
}

function reviewCandidates(raw: Record<string, unknown>) {
  const candidates: { name: string; location: string; folder?: string; edits?: string[] }[] = [];
  const packages = isPlainObject(raw.packages) ? raw.packages : {};
  const registry = raw.registry === undefined ? PUBLIC_REGISTRY_ORIGIN
    : addressRefusal("registry", raw.registry) ? null : raw.registry;
  for (const [name, request] of Object.entries(packages)) {
    if (!isPackageName(name) || !isPlainObject(request)) continue;
    if (raw.format === 2 && !("select" in request)) continue;
    const edits: string[] = [];
    if ("select" in request) edits.push("compare select with main, then remove select");
    if (isPlainObject(request.alias)) {
      for (const key of Object.keys(request.alias)) {
        if (!isAliasPath(key)) edits.push(`replace alias key ${JSON.stringify(key)} with its path in main (public paths are spec, skills/<id> or playbooks/<id>)`);
      }
    }
    if (typeof request.git === "string") {
      const rev = typeof request.rev === "string" ? ` (current rev ${JSON.stringify(request.rev)})` : "";
      const path = typeof request.path === "string" ? `in ${JSON.stringify(request.path)} ` : "";
      candidates.push({ name, edits, location: `${path}at a Git revision with a format 3 release${rev}` });
    } else if (typeof request.path === "string") {
      candidates.push({ name, edits, location: `in ${JSON.stringify(request.path)} or its format 3 copy`, folder: request.path });
    } else {
      const page = registry === null ? "after fixing registry in spex.yaml" : `at ${registry}/${name}`;
      candidates.push({ name, edits, location: `for the format 3 version you choose ${page}` });
    }
  }
  return candidates;
}

function reviewGuidance(locations: ReturnType<typeof reviewCandidates>, format: 1 | 2): string {
  return [
    format === 1 ? "format 1 requires review" : "select requires review",
    ...locations.flatMap(({ name, location, edits = [] }) => [`${name}: review main in meta.yaml ${location}`, ...edits]),
    ...(format === 1 ? ["set format: 2"] : []),
    "run an explicit update (through the IDE for its global environment)",
  ].join("; ");
}

const REQUEST_FIELDS = new Set(["version", "path", "git", "rev", "alias"]);

/** Every reason a request for a name is refused (environments-2,
 * environments-65): a bad name, no or several sources, a malformed
 * requirement, a path that is not relative or leads out of the folder
 * it is relative to, a bad select or alias. */
export function requestIssues(name: string, request: unknown): Issue[] {
  const at = `packages.${name}`;
  const issues: Issue[] = [];
  if (!isPackageName(name)) issues.push({ path: at, rule: "name", message: packageNameRefusal(name) });
  if (!isPlainObject(request)) {
    const version = isRequirement(request) ? request : "1.2.3";
    return [...issues, { path: at, rule: "request", message: `${name} needs a source mapping — write ${name}: {version: ${version}}` }];
  }
  for (const key of Object.keys(request)) {
    if (!REQUEST_FIELDS.has(key) && key !== "select") issues.push({ path: at, rule: "field", message: `${name} has an unknown field "${key}"` });
  }
  const sources = [
    request.version !== undefined ? "registry" : undefined,
    request.git !== undefined ? "git" : undefined,
    request.path !== undefined && request.git === undefined ? "path" : undefined,
  ].filter(Boolean);
  if (sources.length !== 1) {
    issues.push({ path: at, rule: "source", message: `${name} needs exactly one of version, path, or git with rev` });
  } else if (sources[0] === "registry") {
    if (!isRequirement(request.version)) issues.push({ path: at, rule: "version", message: `${JSON.stringify(request.version)} is not a version for ${name} — use 1.2.3, ^1.2.3 or ~1.2.3` });
    if (request.rev !== undefined || request.path !== undefined) issues.push({ path: at, rule: "source", message: `${name} needs exactly one of version, path, or git with rev` });
  } else if (sources[0] === "path") {
    if (typeof request.path !== "string" || !isInsidePath(request.path)) {
      issues.push({ path: at, rule: "path", message: `path ${JSON.stringify(request.path)} is not a relative folder inside the project folder or your Personal records` });
    }
    if (request.rev !== undefined) issues.push({ path: at, rule: "source", message: `rev goes with git` });
  } else {
    if (typeof request.git !== "string" || request.git.trim() === "") issues.push({ path: at, rule: "git", message: `git names no repository` });
    if (typeof request.rev !== "string" || request.rev.trim() === "" || request.rev.startsWith("-")) issues.push({ path: at, rule: "git", message: `git needs a rev: a branch, tag or commit` });
    if (request.path !== undefined && (typeof request.path !== "string" || !isInsidePath(request.path))) {
      issues.push({ path: at, rule: "path", message: `path ${JSON.stringify(request.path)} is not a relative folder inside the repository` });
    }
  }
  if ("select" in request) issues.push({ path: at, rule: "select", message: reviewGuidance(reviewCandidates({ packages: { [name]: request } }), 2) });
  if (request.alias !== undefined) {
    if (!isPlainObject(request.alias)) {
      issues.push({ path: at, rule: "alias", message: `${name}: alias is not a mapping of public paths to names` });
    } else {
      for (const [id, alias] of Object.entries(request.alias)) {
        if (!isAliasPath(id)) issues.push({ path: at, rule: "alias", message: `${name}: alias key ${JSON.stringify(id)} must be spec, skills/<id> or playbooks/<id>` });
        if (!isSkillName(alias)) issues.push({ path: at, rule: "alias", message: `${name}: alias of ${id}, ${JSON.stringify(alias)}, is not an Agent Skills name` });
      }
    }
  }
  return issues;
}

function toRequest(value: Record<string, unknown>): Request {
  const extras: RequestExtras = {
    ...(isPlainObject(value.alias) ? { alias: { ...(value.alias as Record<string, string>) } } : {}),
  };
  if (value.version !== undefined) return { version: value.version as string, ...extras };
  if (value.git !== undefined) {
    return { git: value.git as string, rev: value.rev as string, ...(typeof value.path === "string" ? { path: value.path } : {}), ...extras };
  }
  return { path: value.path as string, ...extras };
}

function checkRequestFormat(raw: unknown): asserts raw is Record<string, unknown> {
  if (!isPlainObject(raw)) throw new RequestsError([{ rule: "requests", message: "it is not a mapping" }]);
  if (typeof raw.format === "number" && Number.isInteger(raw.format) && raw.format > 2) {
    throw new RequestsError([{ rule: "format", message: `spex.yaml is from a newer Spex (format ${raw.format})` }], raw.format);
  }
  if (raw.format !== 1 && raw.format !== 2) {
    let message = `unsupported format ${JSON.stringify(raw.format)} — check that the file uses format: 2`;
    if (raw.format === undefined) {
      message = raw.packages === undefined
        ? "missing format and packages — add format: 2 and packages: {} on separate lines"
        : "missing format — add format: 2";
    } else if (raw.format === "2") message = "format must be a number — write format: 2 without quotes";
    else if (raw.format === null) message = "format has no value — write format: 2";
    throw new RequestsError([{ rule: "format", message }]);
  }
}

/** Read a parsed `spex.yaml` value as requests, or throw. */
export function parseRequestsValue(raw: unknown): Requests {
  checkRequestFormat(raw);
  if (raw.format === 1) throw new LegacyRequestsError(raw, 1);
  if (isPlainObject(raw.packages) && Object.values(raw.packages).some((request) => isPlainObject(request) && "select" in request)) {
    throw new LegacyRequestsError(raw, 2);
  }
  const issues: Issue[] = [];
  for (const key of Object.keys(raw)) {
    if (key !== "format" && key !== "language" && key !== "space" && key !== "registry" && key !== "packages") {
      issues.push({ rule: "field", message: `unknown field "${key}"` });
    }
  }
  if (raw.language !== undefined && !isLanguageTag(raw.language)) {
    const tag = typeof raw.language === "string" ? raw.language.replaceAll("_", "-") : undefined;
    const remedy = isLanguageTag(tag) ? `write language: ${tag}` : "use a language tag such as zh-CN";
    issues.push({ rule: "language", message: `language ${JSON.stringify(raw.language)} is invalid — ${remedy}` });
  }
  for (const field of ["space", "registry"] as const) {
    if (raw[field] === undefined) continue;
    const refusal = addressRefusal(field, raw[field]);
    if (refusal !== null) issues.push({ rule: field, message: refusal });
  }
  const packages: Record<string, Request> = {};
  const rawPackages = raw.packages;
  if (!isPlainObject(rawPackages)) {
    const message = rawPackages === undefined ? "missing packages — add packages: {}"
      : rawPackages === null ? "packages has no value — write packages: {}"
      : "packages must list requests by name — write packages: {} if there are none";
    issues.push({ rule: "packages", message });
  } else {
    for (const [name, request] of Object.entries(rawPackages)) {
      const found = requestIssues(name, request);
      if (found.length > 0) issues.push(...found);
      else packages[name] = toRequest(request as Record<string, unknown>);
    }
  }
  if (issues.length > 0) throw new RequestsError(issues);
  return {
    format: 2,
    ...(typeof raw.language === "string" ? { language: raw.language } : {}),
    ...(typeof raw.space === "string" ? { space: raw.space } : {}),
    ...(typeof raw.registry === "string" ? { registry: canonicalOrigin(raw.registry) } : {}),
    packages,
  };
}

/** Only suggest an address after validating it. A refused URL may contain a secret. */
function addressRefusal(field: "space" | "registry", value: unknown): string | null {
  const label = field === "space" ? "Space" : "registry";
  if (typeof value !== "string") return `${field} needs an address — give the ${label} URL without a path or trailing slash`;
  try {
    const origin = canonicalOrigin(value);
    if (origin === value) return null;
    const reason = value.endsWith("/") ? "ends in a slash" : "needs the base address";
    return `${field} ${reason} — write ${field}: ${origin}`;
  } catch (error) {
    if (!(error instanceof OriginRefused)) throw error;
    return `${field}: ${error.message.replace(/^origin refused: /, "")} — check the ${label} address`;
  }
}

/** The origin of an environment's instance (environments-2, DR-165): the
 * `space` its `spex.yaml` names, else the home's default instance —
 * the first it lists, or the origin it was created with while it lists
 * none (storage-2) — canonical. Registry selection and publishing
 * authority are independent of this choice (DR-216). */
export function environmentInstance(requests: Pick<Requests, "space"> | null, home: Pick<HomeFile, "origin" | "instances">): string {
  const space = requests?.space;
  return canonicalOrigin(space ?? defaultInstanceOf(home as HomeFile).origin);
}

/** The public package service used explicitly by new environments. */
export const PUBLIC_REGISTRY_ORIGIN = "https://spex.sublang.ai";

export interface EnvironmentRegistry { origin: string; scope: AuthScope; legacy: boolean }

/** Package routing never inherits collaboration settings or grants.
 * Existing locked sources keep their provenance when installed. The
 * home argument remains for compatibility with published callers. */
export function environmentRegistry(
  requests: Pick<Requests, "space" | "registry"> | null,
  _home: Pick<HomeFile, "origin" | "instances">,
): EnvironmentRegistry {
  return { origin: canonicalOrigin(requests?.registry ?? PUBLIC_REGISTRY_ORIGIN), scope: "registry", legacy: false };
}

/** Name a package registry without changing the Space binding. */
export function setRegistryIn(doc: Document, origin: string): void {
  doc.set("registry", canonicalOrigin(origin));
}

function requestDocument(text: string) {
  const parsed = readPackageYaml(text);
  if (parsed.issue) throw new RequestsError([parsed.issue]);
  return { doc: parsed.doc, raw: parsed.value ?? {} };
}

/** Search and accounts need the service address before the user can
 * review old selections. Never turn those selections into requests. */
export function parseRegistrySettings(text: string): Pick<Requests, "registry"> {
  const { raw } = requestDocument(text);
  checkRequestFormat(raw);
  if (raw.registry === undefined) return {};
  const message = addressRefusal("registry", raw.registry);
  if (message !== null) throw new RequestsError([{ rule: "registry", message }]);
  return { registry: raw.registry as string };
}

function requestsYaml(text: string) {
  const { doc, raw } = requestDocument(text);
  return { doc, requests: parseRequestsValue(raw) };
}

/** Parse `spex.yaml` text, or throw. */
export function parseRequests(text: string): Requests {
  return requestsYaml(text).requests;
}

/** The lock's `requests` field: the SHA-256 of the file's bytes. */
export function requestsDigest(text: string | Uint8Array): string {
  return sha256Hex(text);
}

export async function readRequests(file: string): Promise<Requests> {
  return parseRequests(await readFile(file, "utf8"));
}

/** Read `spex.yaml` with its text and digest; null where absent. */
export function readRequestsFile(file: string): { requests: Requests; text: string; digest: string } | null {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, "utf8");
  return { requests: parseRequests(text), text, digest: requestsDigest(text) };
}

function requestValue(request: Request): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  if (isRegistryRequest(request)) value.version = request.version;
  else if (isGitRequest(request)) {
    value.git = request.git;
    value.rev = request.rev;
    if (request.path !== undefined) value.path = request.path;
  } else value.path = request.path;
  if (request.alias !== undefined) value.alias = { ...request.alias };
  return value;
}

function requestsValue(requests: Requests): Record<string, unknown> {
  const packages: Record<string, unknown> = {};
  for (const [name, request] of Object.entries(requests.packages)) packages[name] = requestValue(request);
  return {
    format: 2,
    ...(requests.language !== undefined ? { language: requests.language } : {}),
    ...(requests.space !== undefined ? { space: requests.space } : {}),
    ...(requests.registry !== undefined ? { registry: requests.registry } : {}),
    packages,
  };
}

/** Name the environment's instance in a `spex.yaml` document
 * (environments-2): `space` set to `origin`, a new key placed before
 * `packages` so the file reads format, language, space, packages; null
 * removes it. Comments and the order of every other key stay. */
export function setSpaceIn(doc: Document, origin: string | null): void {
  if (origin === null) {
    if (doc.has("space")) doc.delete("space");
    return;
  }
  if (doc.has("space")) {
    doc.set("space", origin);
    return;
  }
  const map = doc.contents;
  if (!isMap(map)) {
    doc.set("space", origin);
    return;
  }
  const pair = doc.createPair("space", origin);
  const at = map.items.findIndex((item) => ((item.key as { value?: unknown })?.value ?? item.key) === "packages");
  if (at < 0) map.items.push(pair);
  else map.items.splice(at, 0, pair);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Bring a document node to a value, touching only what differs, so
 * comments and key order of what stays survive. */
function syncNode(doc: Document, path: (string | number)[], value: unknown): void {
  const node = path.length === 0 ? doc.contents : doc.getIn(path, true);
  if (isPlainObject(value) && isMap(node)) {
    for (const item of [...node.items]) {
      const key = (item.key as { value?: unknown })?.value ?? item.key;
      if (typeof key === "string" && !(key in value)) doc.deleteIn([...path, key]);
    }
    for (const [key, child] of Object.entries(value)) {
      if (!node.has(key)) doc.setIn([...path, key], doc.createNode(child));
      else syncNode(doc, [...path, key], child);
    }
    return;
  }
  if (Array.isArray(value) && isSeq(node) && node.items.length === value.length) {
    value.forEach((child, index) => syncNode(doc, [...path, index], child));
    return;
  }
  const current = node === undefined || node === null ? undefined
    : typeof (node as { toJSON?: () => unknown }).toJSON === "function" ? (node as { toJSON: () => unknown }).toJSON() : node;
  if (sameValue(current, value)) return;
  if (path.length === 0) doc.contents = doc.createNode(value) as typeof doc.contents;
  else doc.setIn(path, typeof value === "object" && value !== null ? doc.createNode(value) : value);
}

function documentOf(text: string | null): Document {
  return text === null ? new Document({ format: 2, packages: {} }) : requestsYaml(text).doc;
}

/** YAML attaches the first request's leading comments to the block map,
 * later ones to their keys. Only adjacent lines at the key's indent
 * belong to that request. Keep map notes separate across removals. */
function editedText(doc: Document, original: string | null, edit: (doc: Document) => void): string {
  const packages = doc.get("packages", true);
  const before = isMap(packages) && !packages.flow ? [...packages.items] : [];
  edit(doc);
  if (original && isMap(packages) && packages.items.length < before.length) {
    const notes: string[] = [];
    const remaining = new Set(packages.items);
    let offset = 0;
    for (const pair of before) {
      const key = pair.key;
      if (!isScalar(key) || !key.range) continue;
      const first = pair === before[0];
      const comment = first ? packages.commentBefore : key.commentBefore;
      if (!comment || (!first && remaining.has(pair))) continue;
      const lines = original.slice(offset, key.range[0]).split(/\r?\n/);
      offset = key.range[0];
      const indent = lines.pop();
      const comments = comment.split("\n");
      let start = comments.length;
      while (start && lines.pop()?.startsWith(`${indent}#`)) start--;
      if (first) key.commentBefore = comments.slice(start).join("\n");
      const kept = comments.slice(0, start).join("\n").trimEnd();
      if (kept) notes.push(kept);
    }
    if (packages.items.length === 0) {
      packages.flow = true;
      packages.spaceBefore = false;
      packages.comment = [...notes, packages.comment].filter(Boolean).join("\n");
      packages.commentBefore = null;
    } else packages.commentBefore = notes.length ? notes.join("\n") + "\n" : null;
  }
  return doc.toString({ lineWidth: 0 });
}

/** Write requests, preserving the file's comments and key order. */
export async function writeRequests(file: string, requests: Requests): Promise<string> {
  parseRequestsValue(requests);
  return (await editRequests(file, (doc) => syncNode(doc, [], requestsValue(requests)))).text;
}

/** Edit `spex.yaml` through the Document of the bytes read, then
 * validate the candidate and write it under their version: a refused
 * edit writes nothing, and a file changed meanwhile — or a clone gone —
 * is refused as a conflict, no folder made (DR-111). */
export async function editRequests(
  file: string,
  edit: (doc: Document) => void,
): Promise<{ requests: Requests; text: string; digest: string }> {
  const { bytes, version } = readVersioned(file);
  const original = bytes === null ? null : bytes.toString("utf8");
  const doc = documentOf(original);
  const lockFile = join(dirname(file), "spex.lock");
  if (existsSync(lockFile)) parseLock(readFileSync(lockFile, "utf8"));
  const text = editedText(doc, original, edit);
  const requests = parseRequests(text);
  checkRequestFolders(requests, dirname(file));
  writeVersionedBytes(file, text, version);
  return { requests, text, digest: requestsDigest(text) };
}

/** Set one package's request, or remove it with null (environments-65). */
export async function setRequest(file: string, name: string, request: Request | null): Promise<{ requests: Requests; text: string; digest: string }> {
  if (request !== null) {
    const issues = requestIssues(name, request);
    if (issues.length > 0) throw new RequestsError(issues);
  }
  return editRequests(file, (doc) => changeRequest(doc, name, request));
}

/** Resolve an add or removal against the exact YAML that would be saved.
 * An incompatible dependency must leave the original requests alone. */
export function requestCandidate(text: string | null, name: string, request: Request | null) {
  const doc = documentOf(text);
  if (text === null) setRegistryIn(doc, PUBLIC_REGISTRY_ORIGIN);
  const candidate = editedText(doc, text, (doc) => changeRequest(doc, name, request));
  return { requests: parseRequests(candidate), text: candidate };
}

function changeRequest(doc: Document, name: string, request: Request | null): void {
  if (!doc.has("packages") || !isMap(doc.get("packages", true))) doc.set("packages", doc.createNode({}));
  // An empty map reads `{}`, which YAML can only write in flow style:
  // its first request takes block style, as every other file's do.
  const packages = doc.get("packages", true);
  if (isMap(packages) && packages.items.length === 0) packages.flow = false;
  if (request === null) doc.deleteIn(["packages", name]);
  else if (doc.hasIn(["packages", name])) syncNode(doc, ["packages", name], requestValue(request));
  else doc.setIn(["packages", name], doc.createNode(requestValue(request)));
}
