// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Installation and read-only host queries use the same evidence of
// which immutable releases stand under .spex/packages/ (environments-64).
import { existsSync, lstatSync, readFileSync, statSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { withFileLockSync } from "@openclaw/fs-safe/file-lock";
import { isObject, wrongEntry } from "../files.js";
import { assertOwnSpexDir, ensureSpexDir, installedDir, spexDir } from "./layout.js";
import { isPathSource, sourceValue, type Lock, type Resolution } from "./lock.js";

/** The installed tree's record of what it holds, beside the packages. */
export const INSTALL_RECORD = ".spex-install.json";

// Staging and downloads happen before this lock. Allow a generous lease
// for synchronous placement, but bound a sidecar left with a reused PID.
const WRITER_LOCK_STALE_MS = 10 * 60_000;
const INCOMPLETE_LOCK_STALE_MS = 30_000;

/** The environment is busy, without evidence that its files changed. */
export class InstalledTreeBusyError extends Error {
  readonly code = "installed_tree_busy";
  constructor(readonly file: string) {
    super(`Another Spex process is changing ${file}`);
    this.name = "InstalledTreeBusyError";
  }
}

/** Only a lost sidecar, never this manager's active synchronous writer,
 * can be taken over. fs-safe rechecks the approved snapshot on removal. */
function writerGone({ payload, lockPath, heldByThisProcess = false }: { payload: unknown; lockPath: string; heldByThisProcess?: boolean }): boolean {
  if (heldByThisProcess) return false;
  const identified = isObject(payload) && typeof payload.host === "string" && payload.host.length > 0
    && Number.isSafeInteger(payload.pid) && (payload.pid as number) > 0;
  if (identified && payload.host === hostname()) {
    if (payload.pid === process.pid) return true;
    try { process.kill(payload.pid as number, 0); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ESRCH") return true; }
  }
  // An incomplete record may still be being filled. A live or foreign
  // PID gets the longer lease; EPERM does not prove a writer has ended.
  const stat = lstatSync(lockPath, { throwIfNoEntry: false });
  return !!stat && Date.now() - stat.mtimeMs > (identified ? WRITER_LOCK_STALE_MS : INCOMPLETE_LOCK_STALE_MS);
}

/** A swap and a placement both need this environment's installed tree
 * to stand throughout their synchronous update (environments-7). */
export function withInstalledTree<T, R>(root: string, check: () => T, update: (current: T) => R, report?: { changed: boolean }): R {
  assertOwnSpexDir(root);
  // An overtaken first install must not even create .spex/. Check
  // again under the lock, since another writer may get there first.
  if (!existsSync(spexDir(root))) {
    check();
    ensureSpexDir(root, report);
  }
  const target = installedDir(root);
  try {
    return withFileLockSync(target, {
      payload: () => ({ host: hostname(), pid: process.pid, createdAt: new Date().toISOString() }),
      timeoutMs: 1000,
      staleMs: WRITER_LOCK_STALE_MS,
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
    if (code === "file_lock_timeout" || code === "file_lock_stale") throw new InstalledTreeBusyError(target);
    if (code === "not-file") throw wrongEntry(`${target}.lock`, "file", error);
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
    const file = join(target, INSTALL_RECORD);
    if (!statSync(file).isFile()) return null;
    const text = readFileSync(file, "utf8");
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
