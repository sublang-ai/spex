// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Working folders and Git trees only. An archive or lock already names
// its complete file set (environments-1, environments-79).
import { createHash } from "node:crypto";
import { constants, lstatSync, readdirSync, readFileSync } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Issue, ReleaseFile } from "./format.js";

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function byPath(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right));
}

const CHECKS = ["fsm.coverage", "fsm.introspect", "gears-fsm", "prompt-contract"];

// A skill captured on its own has no release-root playbooks directory.
type CaptureRoot = 2 | 3 | "skill";

export function excluded(path: string, name: string, directory: boolean, layout: CaptureRoot): boolean {
  if (directory ? name === ".git" || name === "node_modules" : name === ".git" || name === ".DS_Store") return true;
  if (layout === "skill" || !path.startsWith("playbooks/")) return false;
  const parts = path.split("/");
  const root = layout === 2 ? 3 : 2;
  if (parts.length <= root) return false;
  if (directory) return name === ".slc" || name === ".slc-verify";
  const id = parts[root - 1];
  return (parts.length === root + 1 && name === `${id}.fsm.bundle.mjs`)
    || (parts.length === root + 2 && parts[root] === `${id}.playbook`
      && CHECKS.some((check) => name === `${id}.${check}.test.ts`));
}

type LegacyLayout = { version: 2; checkManifest: (bytes: Buffer | undefined, issue?: Issue) => void };

/** Retain bytes when validation or conversion needs the exact files
 * that were captured. A link at an excluded name is still a link. */
export async function captureFolder(dir: string, layout: LegacyLayout | 3, retain = true, locked: readonly { path: string }[] = []) {
  // A Git lock can include compiler output that a fresh resolution
  // would skip. Check it alongside the rest of the committed files.
  const pinned = new Set<string>();
  for (const { path } of locked) {
    for (let end = path.length; end > 0; end = path.lastIndexOf("/", end - 1)) pinned.add(path.slice(0, end));
  }
  const files: ReleaseFile[] = [];
  const issues: Issue[] = [];
  const data = new Map<string, Buffer>();
  const directories = new Set<string>();
  async function captureFile(path: string, mode: number): Promise<void> {
    const bytes = await readFile(join(dir, path), { flag: constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) });
    if (retain) data.set(path, bytes);
    files.push({ path, size: bytes.length, sha256: sha256Hex(bytes), executable: (mode & 0o100) !== 0 });
  }
  async function walk(relative: string, pinnedOnly = false): Promise<void> {
    const folder = join(dir, relative);
    const names = (await readdir(folder)).sort(byPath);
    if (!relative && layout !== 3) {
      // Migration must diagnose the captured manifest before even an
      // unreadable sibling can obscure it. Read each file only once.
      let manifestIssue: Issue | undefined;
      const index = names.indexOf("meta.yaml");
      if (index >= 0) {
        names.splice(index, 1);
        const stat = await lstat(join(dir, "meta.yaml"));
        if (stat.isFile()) await captureFile("meta.yaml", stat.mode);
        else {
          const kind = stat.isSymbolicLink() ? "a link" : stat.isDirectory() ? "a directory" : "a special file";
          manifestIssue = { path: "meta.yaml", rule: "manifest-kind", message: `is ${kind} — replace it with a regular format 2 manifest` };
        }
      }
      layout.checkManifest(data.get("meta.yaml"), manifestIssue);
    }
    for (const name of names) {
      const path = relative ? `${relative}/${name}` : name;
      const absolute = join(folder, name);
      if (pinnedOnly && !pinned.has(path)) continue;
      const stat = await lstat(absolute);
      if (!stat.isDirectory() && !stat.isFile()) {
        const link = stat.isSymbolicLink();
        issues.push({ path, rule: link ? "link" : "special", message: link ? "is a link" : "is a special file" });
        continue;
      }
      const skip = pinnedOnly || excluded(path, name, stat.isDirectory(), layout === 3 ? 3 : layout.version);
      if (skip && !pinned.has(path)) continue;
      if (stat.isDirectory()) {
        directories.add(path);
        await walk(path, skip);
        continue;
      }
      await captureFile(path, stat.mode);
    }
  }
  const root = await lstat(dir);
  if (root.isDirectory()) await walk("");
  else issues.push({ path: dir, rule: "folder", message: "a release must be a directory, not a file or link" });
  files.sort((a, b) => byPath(a.path, b.path));
  return { files, data, directories, issues };
}

/** Synchronous startup reader with the same capture boundary as resolution. */
export function captureFolderSync(dir: string, layout: CaptureRoot) {
  const files: ReleaseFile[] = [];
  const issues: Issue[] = [];
  const data = new Map<string, Buffer>();
  const directories = new Set<string>();
  function walk(relative: string): void {
    for (const name of readdirSync(join(dir, relative)).sort(byPath)) {
      const path = relative ? `${relative}/${name}` : name;
      const absolute = join(dir, path);
      const stat = lstatSync(absolute);
      if (!stat.isDirectory() && !stat.isFile()) {
        issues.push({ path, rule: stat.isSymbolicLink() ? "link" : "special", message: stat.isSymbolicLink() ? "is a link" : "is a special file" });
        continue;
      }
      if (excluded(path, name, stat.isDirectory(), layout)) continue;
      if (stat.isDirectory()) { directories.add(path); walk(path); continue; }
      const bytes = readFileSync(absolute);
      data.set(path, bytes);
      files.push({ path, size: bytes.length, sha256: sha256Hex(bytes), executable: (stat.mode & 0o100) !== 0 });
    }
  }
  if (lstatSync(dir).isDirectory()) walk("");
  else issues.push({ path: dir, rule: "folder", message: "a release must be a directory, not a file or link" });
  files.sort((a, b) => byPath(a.path, b.path));
  return { files, data, directories, issues };
}
