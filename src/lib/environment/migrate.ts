// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Offline format 2 conversion (environments-79). Compute public entries
// before discarding the catalog and validate the exact output bytes.
import { lstat, mkdir, open, realpath, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { stringify } from "yaml";
import { byPath, captureFolder } from "./capture.js";
import {
  checkRelease, FormatError, KIND_FOLDERS, parseManifest, placeOf, portablePathIssues, providedArtifacts,
  type Manifest,
} from "./format.js";
import { manifestMapping, validateRelease } from "./release.js";

export interface MigrationReport {
  name: string;
  destination: string;
  main: string[];
  removed: { artifacts: Record<string, unknown>; provides?: unknown };
  paths: { from: string; to: string }[];
  warnings: string[];
}

function entryPath(manifest: Manifest, id: string): string {
  const { kind } = manifest.artifacts[id];
  return kind === "spec" ? "spec" : `${KIND_FOLDERS[kind]}/${id}`;
}

function convertedPath(path: string, manifest: Manifest): string {
  const [folder, tag] = path.split("/");
  if (folder === "specs") {
    const suffix = tag === manifest.artifacts[manifest.name].language ? "" : `.${tag}`;
    return `spec/${manifest.name}${suffix}.md`;
  }
  return path.replace(/^(skills|playbooks)\/[^/]+\//, "$1/");
}

function inside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

async function checkDestination(source: string, destination: string): Promise<void> {
  // Resolve existing ancestors too: a path outside the source can lead
  // back into it through a symlink or a differently spelled directory.
  const original = await realpath(source);
  let parent = destination;
  for (;;) {
    try {
      await lstat(parent);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT" || parent === dirname(parent)) throw error;
      parent = dirname(parent);
    }
  }
  if (parent === destination) throw Object.assign(new Error(`${destination} already exists`), { code: "EEXIST" });
  if (inside(source, destination) || inside(original, await realpath(parent))) {
    throw Object.assign(new Error(`${destination} must be outside the source folder`), { code: "EINVAL" });
  }
}

async function writeCopy(destination: string, data: Map<string, Buffer>, executable: Set<string>): Promise<void> {
  await mkdir(dirname(destination), { recursive: true });
  // Unlike a directory rename, mkdir will never replace a competing
  // writer's empty directory. Only the winner owns cleanup on failure.
  await mkdir(destination, { mode: 0o700 });
  try {
    const directories = new Set<string>();
    for (const [path, bytes] of data) {
      const file = join(destination, path);
      const parent = dirname(file);
      if (parent !== destination && !directories.has(parent)) {
        await mkdir(parent, { recursive: true });
        directories.add(parent);
      }
      const mode = executable.has(path) ? 0o755 : 0o644;
      const handle = await open(file, "wx", mode);
      try {
        await handle.writeFile(bytes);
        if (process.platform !== "win32") await handle.chmod(mode);
      } finally {
        await handle.close();
      }
    }
  } catch (error) {
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
}

export async function migrateRelease(source: string, destination: string): Promise<MigrationReport> {
  source = resolve(source);
  destination = resolve(destination);
  await checkDestination(source, destination);
  const { files, data, directories, issues } = await captureFolder(source, 2);
  const raw = manifestMapping(data.get("meta.yaml"), issues);
  if (directories.has("sources")) {
    issues.push({ rule: "migration", path: "sources", message: "move source material out of the release before migration" });
  }
  const parsed = raw && parseManifest(raw);
  const manifest = parsed?.manifest;
  if (!raw || !manifest) {
    if (parsed) issues.push(...parsed.issues);
    issues.push(...portablePathIssues([...data.keys()]));
    for (const path of data.keys()) {
      if (!placeOf(path, String(raw?.name))) issues.push({ path, rule: "layout", message: "outside the format 2 layout" });
    }
    throw new FormatError(issues, "migration");
  }
  issues.push(...checkRelease((path) => data.get(path), manifest, files));
  for (const [id, artifact] of Object.entries(manifest.artifacts)) {
    if (artifact.kind === "source") {
      issues.push({ rule: "migration", path: "meta.yaml", message: `source artifact ${id} cannot be converted` });
    }
  }
  for (const path of directories) {
    const match = /^(skills|playbooks)\/([^/]+)\/([^/]+)$/.exec(path);
    if (match && match[2] !== manifest.artifacts[match[3]]?.language) {
      issues.push({ rule: "migration", path, message: "cannot flatten a translated or undeclared native folder" });
    }
  }
  const main = [...providedArtifacts(manifest)].map((id) => entryPath(manifest, id)).sort(byPath);
  if (!main.length) issues.push({ rule: "main", path: "meta.yaml", message: "no public entries remain for main" });
  if (issues.length) throw new FormatError(issues, "migration");

  const { artifacts, provides, ...fields } = raw;
  const spec = manifest.artifacts[manifest.name];
  const output = new Map<string, Buffer>();
  const executable = new Set<string>();
  const paths = files.map(({ path: from, executable: flag }) => {
    const to = convertedPath(from, manifest);
    if (flag) executable.add(to);
    if (from !== "meta.yaml") output.set(to, data.get(from)!);
    return { from, to };
  });
  // Write the manifest last, after all files it names.
  output.set("meta.yaml", Buffer.from(stringify({
    ...fields, format: 3, ...(spec?.kind === "spec" ? { language: spec.language } : {}), main,
  })));
  const name = `${manifest.org}/${manifest.name}`;
  validateRelease(output, name);
  await writeCopy(destination, output, executable);
  return {
    name, destination, main, paths,
    removed: { artifacts: artifacts as Record<string, unknown>, ...(provides === undefined ? {} : { provides }) },
    warnings: [
      "Review embedded paths, including references in compiled code. They have not been rewritten.",
      "Publish the migrated package at a new version.",
    ],
  };
}
