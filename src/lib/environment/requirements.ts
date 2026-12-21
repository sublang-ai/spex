// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Check the chosen releases without solving again (environments-7, environments-64).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex, type ReleaseManifest } from "./format.js";
import { isGitSource, isPathSource, isRegistrySource, resolutionVersion, type Lock, type Resolution } from "./lock.js";
import { parseManifestText } from "./release.js";
import { isGitRequest, isPathRequest, type Requests } from "./requests.js";
import { satisfies } from "./semver.js";
import type { ContentStore } from "./store.js";

/** Only use an installed copy that still matches the lock. Inspection
 * can also use the store, even before a fresh clone's first install. */
export function localManifest(resolution: Resolution, installed?: string, store?: ContentStore): ReleaseManifest | undefined {
  const meta = resolution.files.find((file) => file.path === "meta.yaml");
  if (!meta) return;
  let bytes: Buffer | undefined;
  if (installed) {
    try {
      const copy = readFileSync(join(installed, "meta.yaml"));
      if (sha256Hex(copy) === meta.sha256) bytes = copy;
    } catch { /* The installed copy may have gone away. */ }
  }
  bytes ??= store?.readVerified(meta.sha256);
  if (bytes) return parseManifestText(bytes.toString("utf8")).manifest ?? undefined;
}

/** Missing evidence (an unavailable built-in, or a release not yet
 * here during inspection) says nothing about that release's children.
 * A live folder's locked requirements stand even on a device without it. */
export function checkRequirements(lock: Lock, requests: Requests, manifests: ReadonlyMap<string, ReleaseManifest>) {
  const problems = new Map<string, string>();
  const parents = new Map<string, Set<string>>();
  const version = (name: string) => resolutionVersion(lock.packages[name]!) ?? manifests.get(name)?.version;
  const dependencies = (name: string) => {
    const source = lock.packages[name]?.source;
    return source && isPathSource(source) ? source.dependencies : manifests.get(name)?.dependencies;
  };

  function check(name: string, requirement: string, by?: string) {
    const origin = by ? `${by} ${version(by)}` : "spex.yaml";
    const need = `${origin} requires ${name} ${requirement}`;
    const entry = lock.packages[name];
    if (!entry) {
      problems.set(name, `${need}, but ${name} is missing from spex.lock`);
      return;
    }
    const chosen = version(name);
    if (chosen && !satisfies(chosen, requirement)) {
      problems.set(name, `${need}, but spex.lock selects ${name} ${chosen}`);
    } else if (by && !entry.requiredBy.includes(by)) {
      const locked = chosen ? `${name} ${chosen}` : name;
      problems.set(name, `${need}, but spex.lock lists ${locked} with required-by [${entry.requiredBy.join(", ")}], missing ${by}`);
    }
  }

  for (const [name, request] of Object.entries(requests.packages)) {
    const source = lock.packages[name]?.source;
    if (isPathRequest(request)) {
      if (source && isPathSource(source) && source.path === request.path) continue;
    } else if (isGitRequest(request)) {
      if (source && isGitSource(source) && source.git === request.git && source.path === request.path) continue;
    } else if (!source || isRegistrySource(source)) {
      check(name, request.version);
      continue;
    }
    const expected = isPathRequest(request) ? `folder ${request.path}`
      : isGitRequest(request) ? `Git ${request.git} at ${request.rev}${request.path ? ", folder " + request.path : ""}`
      : `registry version ${request.version}`;
    const actual = !source ? "has no entry for it" : isPathSource(source) ? `selects folder ${source.path} at ${source.version}`
      : isGitSource(source) ? `selects Git commit ${source.commit}` : `selects registry version ${source.version}`;
    problems.set(name, `spex.yaml requires ${name} from ${expected}, but spex.lock ${actual}`);
  }
  for (const by of Object.keys(lock.packages)) {
    for (const [name, range] of Object.entries(dependencies(by) ?? {})) {
      if (!parents.has(name)) parents.set(name, new Set());
      parents.get(name)!.add(by);
      check(name, range, by);
    }
  }
  for (const [name, entry] of Object.entries(lock.packages)) {
    if (problems.has(name)) continue;
    for (const by of entry.requiredBy) {
      const needs = dependencies(by);
      if (needs && !Object.hasOwn(needs, name)) {
        const chosen = version(name);
        problems.set(name, `spex.lock lists ${by} in required-by for ${chosen ? name + " " + chosen : name}, but ${by} ${version(by)} does not require it`);
        break;
      }
    }
  }
  // Follow real edges, including those missing from required-by. A
  // Set visits each affected package once even in a dependency cycle.
  const affected = new Set(problems.keys());
  for (const name of affected) {
    for (const by of parents.get(name) ?? []) affected.add(by);
  }
  return { problems, affected };
}
