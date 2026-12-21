// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import {
  BUILTIN_PACKAGE_NAME, compareVersions, isPathRequest, isRegistryRequest, isRegistrySource, KNOWN_FORMAT,
  parseRequirement, parseVersion, REQUESTS_FILE, resolve, satisfies,
  type Conflict, type ConflictRequirement, type Lock, type RegistryRequest, type Request, type Requests, type Resolution, type VersionIndexEntry, type VersionResource,
} from "../lib/environment/index.js";
import { caretUpperBound } from "../lib/environment/semver.js";
import { lockedYank } from "../lib/environment/install.js";
import type { Environment } from "./environment.js";
import { terminalText } from "./run.js";

export const LOCK_RECOVERY = "restore spex.lock from Git or run spex update";

function stableReleases(versions: VersionIndexEntry[]): string[] {
  return versions
    .filter((entry) => entry.format === KNOWN_FORMAT && !entry.yanked && !entry.suppressed && !parseVersion(entry.version).prerelease.length)
    .map((entry) => entry.version)
    .sort((a, b) => compareVersions(b, a));
}

/** The release a bare add would request, before resolving dependencies. */
export function newestRelease(versions: VersionIndexEntry[]): string | undefined {
  return stableReleases(versions)[0];
}

export function zeroMajorCaret(request?: Request): request is RegistryRequest & { version: `^0.${string}` } {
  return !!request && isRegistryRequest(request) && request.version.startsWith("^0.");
}

/** A saved caret below 1.0 can exclude even the next patch. The limit
 * comes from the request alone, availability only from a current index. */
export function caretLabel(name: string, request: RegistryRequest, versions?: VersionIndexEntry[]): string {
  const upper = caretUpperBound(parseRequirement(request.version).version);
  const label = `${request.version} stops before ${upper.raw}`;
  const newest = versions && newestRelease(versions);
  if (!newest || compareVersions(newest, upper) < 0) return label;
  return `${label}\n    ${newest} is outside this range — run spex add ${name} to request the newest stable release`;
}

/** A version's 404 cannot distinguish an absent release from private
 * package access. The package index can, without revealing a private name. */
export async function lockedVersionFailure(env: Environment, name: string, version: string, origin: string, selectedOrigin = origin): Promise<string> {
  let index;
  try { index = await env.registryClientAt(origin).index(name, AbortSignal.timeout(2_000)); }
  catch (error) { return (await env.registryRefusal(error, { origin: selectedOrigin, scope: "registry" })).message; }
  const registry = await env.registryName(origin);
  if (index.versions.some((entry) => entry.version === version)) {
    return `${name} ${version}: the listed release could not be read at ${registry} — check registry access, then retry`;
  }
  return `${name} ${version}: the version in spex.lock is unavailable at ${registry} — ${LOCK_RECOVERY}`;
}

/** A reason is advisory. Never download content or hold up a command
 * indefinitely for it, and never consult a different registry. */
async function noticeRecord(env: Environment, origin: string, name: string, version: string) {
  return env.registryClientAt(origin).version(name, version, AbortSignal.timeout(2_000)).catch(() => undefined);
}

function yankReason(record?: VersionResource): string {
  return record?.yanked && !record.suppressed ? terminalText(record.yank_reason ?? "").trim() : "";
}

/** List supplies refreshed records. Install uses only records it already
 * needed. A new solve also tells us which old pins were yanked. */
export async function yankLines(env: Environment, origin: string, lock: Lock, solve: {
  selected: Map<string, VersionResource>; previous?: Lock | null; indexes?: Map<string, VersionIndexEntry[]>;
}): Promise<string[]> {
  const lines = await Promise.all(Object.keys(lock.packages).sort().map(async (name) => {
    const resolution = lock.packages[name]!;
    const { source } = resolution;
    if (!isRegistrySource(source) || name === BUILTIN_PACKAGE_NAME) return [];
    const notices: string[] = [];
    const warn = (version: string, record?: VersionResource) => {
      const reason = yankReason(record);
      notices.push(`Warning: ${name} ${version} was yanked${reason ? `: ${reason}` : ""}`);
    };
    const old = solve.previous?.packages[name];
    if (old && isRegistrySource(old.source) && old.source.registry === origin && old.source.version !== source.version) {
      const { version, checksum } = old.source;
      if (solve.indexes?.get(name)?.some((v) => v.version === version && v.checksum === checksum && v.yanked && !v.suppressed)) {
        warn(version, await lockedYank(env.cache, name, old, await noticeRecord(env, origin, name, version)));
      }
    }
    const selected = solve.selected.get(name);
    const fresh = source.registry === origin ? selected : undefined;
    const yanked = source.registry !== origin && selected?.yanked ? selected : await lockedYank(env.cache, name, resolution, fresh);
    if (yanked) warn(source.version, yanked);
    return notices;
  }));
  return lines.flat();
}

/** Even the only request may have dependencies the failed search never
 * reached. Try just the proposed correction without publishing a lock
 * or changing the original failure on a read error. */
async function pinFits(env: Environment, origin: string, requests: Requests, name: string, version: string): Promise<boolean> {
  const alias = requests.packages[name]?.alias;
  const packages = { ...requests.packages, [name]: { version, ...(alias && { alias }) } };
  try {
    const result = await resolve({ requests: { ...requests, packages }, registry: env.registryAt(origin), pathRoot: env.root, git: env.git });
    return result.ok;
  } catch { return false; }
}

/** The inferred caret has already failed. Keep every other request and
 * check older stable releases in order, without installing any of them. */
export async function bareAddRecovery(
  env: Environment, origin: string, requests: Requests, name: string, versions: VersionIndexEntry[],
): Promise<string | undefined> {
  const request = requests.packages[name]!;
  for (const version of stableReleases(versions)) {
    if (isRegistryRequest(request) && satisfies(version, request.version)) continue;
    if (await pinFits(env, origin, requests, name, version)) return `spex add ${name}@${version}`;
  }
  return undefined;
}

/** Explain a bare add or a single unmet requirement from the index that
 * failed it. A pin for a dependency cannot relax its parent's requirement. */
export async function versionFailure(
  env: Environment,
  origin: string,
  name: string,
  versions: NonNullable<Conflict["versions"]>,
  context: { need?: ConflictRequirement; requests: Requests; adding?: string; previous?: Resolution },
): Promise<string> {
  const registry = await env.registryName(origin);
  const { need, requests, adding, previous } = context;
  const parent = need && need.by !== REQUESTS_FILE ? need.by : undefined;
  const saved = adding !== name;
  const who = parent ? `${parent} requires` : saved ? "spex.yaml requests" : "you asked for";
  const subject = need ? `${who} ${name}@${need.requirement}, but ${registry}` : `${name} at ${registry}`;
  const requirement = need && parseRequirement(need.requirement);
  const matches = requirement ? versions.filter((entry) => satisfies(entry.version, requirement)) : versions;
  const visible = matches.filter((entry) => !entry.suppressed);
  const yanked = visible.length > 0 && visible.every((entry) => entry.yanked);
  const available = versions.filter((entry) => !entry.suppressed);
  const active = available.filter((entry) => !entry.yanked);
  const choices = yanked ? visible : active.length ? active : available;
  choices.sort((a, b) => compareVersions(b.version, a.version));
  const stable = choices.find((entry) => !parseVersion(entry.version).prerelease.length);
  const prereleases = !stable && active.length > 0 && requirement?.op !== "exact";

  let reason: string;
  if (yanked) reason = need ? "has only yanked matches" : "has only yanked versions";
  else if (matches.length && !visible.length) {
    reason = requirement?.op === "exact" ? "has suppressed that version" : "has suppressed all matching versions";
  } else if (prereleases) {
    reason = active.length === available.length ? "has only prereleases" : "has only prereleases left after yanks";
  } else if (!need) reason = "has no published versions";
  else reason = requirement?.op === "exact" ? "has no such version" : "has no matching version";

  let pin = stable ?? choices[0];
  const source = previous?.source;
  const locked = source && isRegistrySource(source) && source.registry === origin ? source.version : undefined;
  const yank = choices.find((entry) => entry.yanked && entry.version === locked) ?? (pin?.yanked ? pin : undefined);
  const record = yank && await noticeRecord(env, origin, name, yank.version);
  const why = yankReason(previous && yank && yank.version === locked ? await lockedYank(env.cache, name, previous, record) : record);
  const examples = choices.slice(0, 3);
  if (yank && !examples.includes(yank)) examples.push(yank);
  const list = examples.map((entry) => entry === yank && why ? `${entry.version}: ${why}` : entry.version).join(", ");
  const label = yanked || prereleases ? "" : pin?.yanked ? "yanked " : "found ";
  let shown = pin ? ` (${label}${list}${choices.length > examples.length ? ", …" : ""})` : "";
  if (yanked && active.length) {
    active.sort((a, b) => compareVersions(b.version, a.version));
    shown += `. Active: ${active.slice(0, 3).map((entry) => entry.version).join(", ")}`;
    if (saved) pin = active.find((entry) => !parseVersion(entry.version).prerelease.length) ?? active[0]!;
  }
  let action: string;
  if (parent) {
    const source = requests.packages[parent];
    const where = source && adding !== parent ? " in spex.yaml" : "";
    action = source && isPathRequest(source)
      ? `change the ${name} requirement in ${source.path}/meta.yaml`
      : `choose a different release of ${parent}${where} or ask its publisher to update the requirement`;
  } else if (!pin) {
    action = `ask the publisher of ${name} for an available release`;
  } else if (!await pinFits(env, origin, requests, name, pin.version)) {
    const others = Object.keys(requests.packages).some((other) => other !== name && other !== adding);
    action = others
      ? `choose a version of ${name} compatible with the other requests in spex.yaml`
      : `choose a compatible version of ${name}${saved ? " in spex.yaml" : ""}`;
    if (saved) action += ", then spex update";
  } else {
    const fix = saved ? `set ${name} to ${pin.version} in spex.yaml, then spex update` : `spex add ${name}@${pin.version}`;
    action = pin.yanked ? `to use a yanked version, ${saved ? "" : "run "}${fix}` : fix;
  }
  return `${subject} ${reason}${shown} — ${action}`;
}
