// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Installation and read-only host queries use the same evidence of
// which immutable releases stand under .spex/packages/ (environments-64).
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { withFileLockSync } from "@openclaw/fs-safe/file-lock";
import { isObject, VersionConflictError } from "../files.js";
import { ensureSpexDir, installedDir, spexDir } from "./layout.js";
import { isPathSource, sourceValue, type Lock, type Resolution } from "./lock.js";

/** The installed tree's record of what it holds, beside the packages. */
export const INSTALL_RECORD = ".spex-install.json";

/** A killed writer can leave its sidecar behind. Never retire a live
 * local writer just because copying a large tree took a long time. */
function writerGone({ payload, lockPath }: { payload: unknown; lockPath: string }): boolean {
  if (isObject(payload) && payload.host === hostname() && typeof payload.pid === "number" && payload.pid > 0) {
    try { process.kill(payload.pid, 0); return false; }
    catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH"; }
  }
  // Allow for a writer still filling in the sidecar.
  const stat = lstatSync(lockPath, { throwIfNoEntry: false });
  return !!stat && Date.now() - stat.mtimeMs > 30_000;
}

/** A swap and a placement both need this environment's installed tree
 * to stand throughout their synchronous update (environments-7). */
export function withInstalledTree<T, R>(root: string, check: () => T, update: (current: T) => R, report?: { changed: boolean }): R {
  // An overtaken first install must not even create .spex/. Check
  // again under the lock, since another writer may get there first.
  if (!existsSync(spexDir(root))) {
    check();
    ensureSpexDir(root, report);
  }
  const target = installedDir(root);
  try {
    return withFileLockSync(target, {
      payload: () => ({ host: hostname(), pid: process.pid }),
      timeoutMs: 1000,
      staleRecovery: "remove-if-unchanged",
      shouldReclaim: writerGone,
      shouldRemoveStaleLock: writerGone,
    }, () => {
      const current = check();
      ensureSpexDir(root, report);
      return update(current);
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "file_lock_timeout" || code === "file_lock_stale") throw new VersionConflictError(target);
    throw error;
  }
}

/** The path sources of a lock this device lacks where their paths
 * resolve (environments-7). */
export function missingPathSources(lock: Lock, pathRoot: string | null): string[] {
  const missing: string[] = [];
  for (const name of Object.keys(lock.packages).sort()) {
    const source = lock.packages[name]!.source;
    if (!isPathSource(source)) continue;
    if (pathRoot === null || !existsSync(join(pathRoot, ...source.path.split("/"), "meta.yaml"))) missing.push(name);
  }
  return missing;
}

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  }
  return value;
};

/** One spec package as the install record holds it: what the lock
 * locks of it, in one order however the lock was read. */
export function recordEntry(resolution: Resolution): unknown {
  return canonical({
    source: sourceValue(resolution.source),
    files: [...resolution.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map((file) => ({ path: file.path, sha256: file.sha256, executable: file.executable })),
    main: [...resolution.main],
  });
}

/** The install record's format (environments-7, DR-251): `3` says the
 * tree is a whole format 3 release. Earlier records cannot establish a
 * current installation and the next successful install replaces them. */
const INSTALL_RECORD_FORMAT = 3;

export function installRecord(lock: Lock): Record<string, unknown> {
  const packages: Record<string, unknown> = {};
  for (const name of Object.keys(lock.packages).sort()) {
    const resolution = lock.packages[name]!;
    if (isPathSource(resolution.source)) continue;
    packages[name] = recordEntry(resolution);
  }
  return { format: INSTALL_RECORD_FORMAT, packages };
}

function readInstallRecord(target: string): { text: string; packages: Record<string, unknown> } | null {
  try {
    const text = readFileSync(join(target, INSTALL_RECORD), "utf8");
    const value = JSON.parse(text) as { format?: unknown; packages?: unknown };
    if (value.format !== INSTALL_RECORD_FORMAT) return null;
    return { text, packages: typeof value.packages === "object" && value.packages !== null ? value.packages as Record<string, unknown> : {} };
  } catch {
    return null;
  }
}

function filesStand(target: string, name: string, resolution: Resolution): boolean {
  // Reject a file or any enclosing directory replaced by a link.
  const checked = new Set<string>();
  try {
    if (!lstatSync(target).isDirectory()) return false;
    for (const entry of resolution.files) {
      let dir = target;
      const parts = [...name.split("/"), ...entry.path.split("/")];
      const file = parts.pop()!;
      for (const part of parts) {
        dir = join(dir, part);
        if (checked.has(dir)) continue;
        if (!lstatSync(dir).isDirectory()) return false;
        checked.add(dir);
      }
      if (!lstatSync(join(dir, file)).isFile()) return false;
    }
    return true;
  } catch { return false; }
}

export function treeMatches(target: string, lock: Lock, record: Record<string, unknown>): boolean {
  if (readInstallRecord(target)?.text !== JSON.stringify(record)) return false;
  return Object.entries(lock.packages).every(([name, resolution]) => isPathSource(resolution.source) || filesStand(target, name, resolution));
}

/** The registry and Git packages the install record holds as the lock
 * locks them, whether or not every file still stands: one recorded here
 * that `installedPackages` lacks has files missing (environments-64). */
export function recordedPackages(root: string, lock: Lock): Set<string> {
  const record = readInstallRecord(installedDir(root));
  const out = new Set<string>();
  if (!record) return out;
  for (const [name, resolution] of Object.entries(lock.packages)) {
    if (!isPathSource(resolution.source) && JSON.stringify(record.packages[name]) === JSON.stringify(recordEntry(resolution))) out.add(name);
  }
  return out;
}

/** The registry and Git sources of a lock whose files stand installed
 * under the root's `.spex/` as the lock locks them: recorded by the
 * install that placed them, the same source, files and public paths, every
 * file there. */
export function installedPackages(root: string, lock: Lock): Set<string> {
  return installation(root, lock).installed;
}

export function installation(root: string, lock: Lock) {
  const target = installedDir(root);
  const recorded = recordedPackages(root, lock);
  const installed = new Set([...recorded].filter((name) => filesStand(target, name, lock.packages[name]!)));
  return { recorded, installed };
}
