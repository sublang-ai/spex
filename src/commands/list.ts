// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex list`, or `spex ls` (cli-6, environments-64): the packages of
// this folder as its files stand, in a project's Packages tab's words
// (DR-165) — the folder and its registry by name; each package added,
// with its version or folder; each package installed, with its version,
// where it comes from, the packages it came for and whether its files
// stand, beneath one providing a spec where that spec stands in
// `specs/` and the packages its links wait for, read from the files,
// their marker lines and the install record as an install would find
// them, with no placement run (environments-41); each
// skill with the agent folders it is placed in; and, where `spex.lock`
// is missing or stale, or a package is not installed, the command to
// run: `spex update` for a stale lock, as the Packages tab's chip offers
// Update, else `spex install`.

import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  BUILTIN_PACKAGE_NAME, isGitRequest, isPathRequest, isPathSource, isRegistrySource,
  inspectEnvironment, RegistryError, type Request, type Staleness, type VersionIndexEntry, type VersionResource,
} from "../lib/environment/index.js";
import { cachedLockedVersion, registryInventoryMismatch, storedManifestMismatch } from "../lib/environment/install.js";
import { Environment, inputRefusal, legacyFolder, missingRequestedFolder, releaseProblem } from "./environment.js";
import { gitLabel, gitLocators, placementBlocker, placeText, skillPlaces, sourceLabel, specLines, table, unnamedText } from "./settle.js";
import { parsed, Refusal, type Command } from "./run.js";
import { caretLabel, LOCK_RECOVERY, lockedVersionFailure, yankNotices, zeroMajorCaret } from "./versions.js";

/** A package as `spex.yaml` adds it: its version, its folder, or its Git
 * repository at a branch, tag or commit. */
function addedLabel(name: string, request: Request, versions?: VersionIndexEntry[]): string {
  if (isPathRequest(request)) return `folder ${request.path}`;
  if (isGitRequest(request)) return `${gitLabel(request.git)} at ${request.rev}${request.path ? `, folder ${request.path}` : ""}`;
  return zeroMajorCaret(request) ? caretLabel(name, request, versions) : request.version;
}

/** The last line of a stale lock: what changed, and what to do — a
 * folder package's `meta.yaml` that cannot be read fixed first. */
function staleLine({ reasons, folderIssues }: Extract<Staleness, { stale: true }>): string {
  if (reasons.includes("spex.yaml is missing")) return "spex.yaml is missing — spex add <org>/<pkg>";
  if (!folderIssues) return `${reasons.join("; ")} — spex update`;
  let newer = false;
  const text = reasons.map((reason, index) => {
    const failure = folderIssues[index];
    if (!failure) return reason;
    const { name, path, issues } = failure;
    if (issues.some((issue) => issue.rule === "format" && (issue.format ?? 0) > 3)) newer = true;
    const problems = issues.map((issue) => releaseProblem(issue, `fix ${path}/${issue.path ?? "meta.yaml"}`));
    return `${name} changed in ${path}: its meta.yaml cannot be read: ${problems.join("; ")}`;
  }).join("; ");
  return newer ? text : `${text}, then spex update`;
}

export const list: Command = async (args) => {
  parsed("list", args, {}, { min: 0, max: 0 });
  const env = new Environment();
  let inspection;
  try { inspection = inspectEnvironment(env.root, { store: env.store }); }
  catch (error) { throw inputRefusal(error, env.requestsFile); }
  const { requests, lock, packages, specs, staleness, dependencyIssues } = inspection;
  if (staleness?.stale && staleness.legacyFolders) {
    throw new Refusal(staleness.legacyFolders.map((path) => legacyFolder(path).message).join("\n"));
  }
  if (requests === null && lock === null) {
    console.log(`No packages in ${env.root} yet — spex add <org>/<pkg>`);
    return;
  }
  const { origin } = env.registryOf(requests);
  const registry = await env.registryName(origin);
  const lines = [`Folder    ${env.root}`, `Registry  ${registry}`];
  const locators = gitLocators(requests, lock);

  const added = Object.entries(requests?.packages ?? {}).sort(([a], [b]) => a.localeCompare(b));
  // A missing or stale lock may not name the folder currently requested.
  const missing = added.flatMap(([name, request]) => {
    if (!isPathRequest(request)) return [];
    const dir = join(env.root, request.path);
    const absent = lock && !staleness?.stale ? inspection.missingPaths.includes(name) : !existsSync(join(dir, "meta.yaml"));
    return absent ? [missingRequestedFolder(name, request.path, !existsSync(dir))] : [];
  });
  const locked = lock?.packages ?? {};
  const names = Object.keys(locked).sort();
  const indexes = new Map<string, VersionIndexEntry[]>();
  const selected = new Map<string, VersionResource>();
  // Reuse the exact release read for yank notices. A failed refresh
  // alone is no evidence that a stored release cannot be installed.
  const problems = await Promise.all(names.map(async (name) => {
    const resolution = locked[name]!;
    const { source } = resolution;
    if (name === BUILTIN_PACKAGE_NAME || !isRegistrySource(source)) return;
    let unavailable = false;
    if (source.registry === origin) {
      const client = env.registryClientAt(origin);
      const signal = AbortSignal.timeout(2_000);
      const index = !staleness?.stale && packages.get(name)!.state === "installed" && zeroMajorCaret(requests?.packages[name])
        ? client.index(name, signal).catch(() => undefined) : undefined;
      try {
        selected.set(name, await client.version(name, source.version, signal));
      } catch (error) {
        unavailable = error instanceof RegistryError && error.code === "not_found";
      }
      const fresh = await index;
      if (fresh) indexes.set(name, fresh.versions);
    }
    if (staleness?.stale || packages.get(name)!.state === "installed") return;
    const missing = resolution.files.some(({ sha256 }) => !env.store.has(sha256) && !env.store.readVerified(sha256));
    // An entirely stored install consults only a cached record at the
    // locked checksum. Fresh notice metadata does not change that verdict.
    const record = await cachedLockedVersion(env.cache, name, source) ?? (missing ? selected.get(name) : undefined);
    const mismatch = (record && registryInventoryMismatch(name, resolution, record))
      ?? storedManifestMismatch(env.store, name, resolution);
    if (mismatch) return `${mismatch.message} — ${LOCK_RECOVERY}`;
    // A cached record can also serve a missing file from a cached
    // archive. Its failed notice refresh says nothing about that read.
    if (unavailable && missing && !record) {
      return lockedVersionFailure(env, name, source.version, source.registry, origin);
    }
  }));
  if (added.length > 0) lines.push("Added", ...table(added.map(([name, request]) => [name, addedLabel(name, request, indexes.get(name))])));
  else if (requests !== null) lines.push("Nothing added yet — spex add <org>/<pkg>");

  if (lock === null) {
    if (missing.length) lines.push(...missing);
    else if (added.length > 0) lines.push("Not installed yet — spex install");
    console.log(lines.join("\n"));
    return;
  }
  if (names.length > 0) {
    const rows = table(names.map((name) => {
      const resolution = lock.packages[name]!;
      const requiredBy = resolution.requiredBy.length > 0 ? `for ${resolution.requiredBy.join(", ")}` : "";
      return [name, packages.get(name)!.version ?? "?", sourceLabel(name, resolution), requiredBy, packages.get(name)!.state];
    }));
    lines.push("Installed", ...names.flatMap((name, at) => [rows[at]!, ...specLines(specs, lock, name, { indent: "    ", dependencyIssues })]));
    lines.push(...(await yankNotices(env, origin, lock, { selected })).warnings);
  }
  const skills = names.flatMap((name) => skillPlaces(env.root, lock, name, packages.get(name)!.state, inspection));
  if (skills.length > 0) lines.push("Skills for agents", ...table(skills.map((place) => [place.skill, placeText(place)])));
  const blockers = new Set(skills.flatMap((place) => place.blocked));
  if (specs.some((spec) => spec.state === "pending")) {
    const blocker = placementBlocker(env.root, "specs/packages");
    if (blocker) blockers.add(`${blocker.cause} — ${blocker.action}`);
  }
  for (const blocker of blockers) lines.push(`${blocker}, then run spex install`);
  // Keep a more specific inventory or registry diagnosis for the same
  // package, including a locked version contradicted by its manifest.
  const remedies = new Map<string, string>();
  for (const [name, message] of dependencyIssues ?? []) remedies.set(name, `${message} — ${LOCK_RECOVERY}`);
  problems.forEach((problem, index) => { if (problem) remedies.set(names[index]!, problem); });
  if (remedies.size || missing.length) lines.push(...remedies.values(), ...missing);
  else if (staleness?.stale) lines.push(staleLine(staleness));
  // A lock that stands with files an install places not in place, as
  // after a clone; the built-in waits for the Spex app (cli-4), and a
  // folder package's files are its folder's.
  else if (!blockers.size && names.some((name) => name !== BUILTIN_PACKAGE_NAME && !isPathSource(lock.packages[name]!.source) && packages.get(name)!.state !== "installed")) lines.push("Not installed yet — spex install");
  else if (!blockers.size && specs.some((spec) => spec.state === "pending")) lines.push("To place missing specs, run spex install");
  console.log(unnamedText(lines.join("\n"), locators));
};
