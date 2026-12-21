// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Placement, inspection and host discovery share the same inventory.
// Only a live source may contribute files outside the lock (DR-266).
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { readVersioned, VersionConflictError } from "../files.js";
import { captureFolderSync } from "./capture.js";
import type { ReleaseManifest } from "./format.js";
import { installation } from "./install-record.js";
import { installedDir } from "./layout.js";
import { isPathSource, lockStaleness, parseLock, parseLockValue, resolutionVersion, StaleLockError, type Lock, type Resolution } from "./lock.js";
import { parseManifestText, validateRelease } from "./release.js";
import { checkRequestFolders, readRequestsFile } from "./requests.js";

/** Where a spec package's files stand: its installed folder, or a path
 * source's folder where its path resolves (environments-8). */
export function packageRoot(name: string, resolution: Resolution, packagesDir: string, pathRoot: string | null): string | null {
  const source = resolution.source;
  if (isPathSource(source)) return pathRoot === null ? null : join(pathRoot, ...source.path.split("/"));
  return join(packagesDir, ...name.split("/"));
}

export interface CurrentRelease {
  dir: string;
  manifest: ReleaseManifest;
  paths: Set<string>;
}

export type CurrentPackages = ReturnType<typeof currentPackages>;

/** An incompatible input refuses inspection before the old tree can
 * be mistaken for an installation (environments-80). */
export function readInputs(root: string) {
  const read = readRequestsFile(join(root, "spex.yaml"));
  const { bytes } = readVersioned(join(root, "spex.lock"));
  if (read && bytes === null) checkRequestFolders(read.requests, root);
  return { read, lock: bytes === null ? null : parseLock(bytes.toString("utf8")) };
}

/** Only inspection may treat a stale lock as data. A host must never
 * mistake an out-of-date project for one without public entries. */
export function requireCurrentPackages(root: string, lock: Lock, pathRoot: string | null) {
  const current = currentPackages(root, lock, pathRoot);
  if (current.staleness.stale) throw new StaleLockError(current.staleness.reasons);
  return current;
}

/** Capture live folders once with the same rules as resolution. A host
 * can supply a lock before writing it, but cannot mix that snapshot
 * with a different one on disk. */
export function currentPackages(root: string, lock: Lock, pathRoot: string | null, inputs = readInputs(root)) {
  if (lock.format !== 2) parseLockValue(lock);
  if (inputs.lock && !isDeepStrictEqual(inputs.lock, lock)) throw new VersionConflictError(join(root, "spex.lock"));
  const { read } = inputs;
  if (read && pathRoot !== null) checkRequestFolders(read.requests, pathRoot);
  const live = new Map<string, CurrentRelease>();
  const staleness = lockStaleness(lock, read?.text ?? null, (path) => {
    if (pathRoot === null) return null;
    const dir = join(pathRoot, ...path.split("/"));
    if (!existsSync(join(dir, "meta.yaml"))) return null;
    const inside = relative(realpathSync(pathRoot), realpathSync(dir));
    if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) throw new Error("outside the environment");
    const { data, directories, issues } = captureFolderSync(dir, 3);
    const manifest = validateRelease(data, undefined, directories, issues);
    live.set(path, { dir, manifest, paths: new Set(data.keys()) });
    return manifest;
  });
  const { recorded, installed } = installation(root, lock);
  const releases = new Map<string, CurrentRelease>();
  for (const name of Object.keys(lock.packages).sort()) {
    const resolution = lock.packages[name]!;
    const { source } = resolution;
    let release: CurrentRelease | undefined;
    if (isPathSource(source)) {
      release = live.get(source.path);
      if (!release || !isDeepStrictEqual(source.dependencies, release.manifest.dependencies)) continue;
    } else {
      if (!installed.has(name)) continue;
      const dir = join(installedDir(root), name);
      const { manifest } = parseManifestText(readFileSync(join(dir, "meta.yaml"), "utf8"));
      if (!manifest) continue;
      release = { dir, manifest, paths: new Set(resolution.files.map((file) => file.path)) };
    }
    const { manifest } = release;
    const version = resolutionVersion(resolution);
    if (`${manifest.org}/${manifest.name}` !== name || (version && version !== manifest.version)
      || !isDeepStrictEqual(resolution.main, manifest.main)) continue;
    releases.set(name, release);
  }
  return { lock, requests: read?.requests ?? null, recorded, releases, staleness };
}
