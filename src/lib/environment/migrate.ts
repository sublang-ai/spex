// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Offline format 2 conversion (environments-79). Compute public entries
// before discarding the catalog and validate the exact output bytes.
import { chmodSync, lstatSync, mkdirSync, renameSync, rmdirSync, rmSync } from "node:fs";
import { lstat, mkdir, mkdtemp, open, realpath, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { stringify, visit } from "yaml";
import { byPath, captureFolder } from "./capture.js";
import {
  checkRelease, FormatError, KIND_FOLDERS, parseManifest, placeOf, portablePathIssues, providedArtifacts,
  type Issue, type Manifest,
} from "./format.js";
import { readManifest, validateRelease } from "./release.js";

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
  const staged = await mkdtemp(join(dirname(destination), ".spex-migrate-"));
  // The CLI exits immediately on SIGINT. Clean up our private staging
  // tree even on that exit, without touching any destination.
  const onExit = (): void => { rmSync(staged, { recursive: true, force: true }); };
  process.on("exit", onExit);
  try {
    const directories = new Set<string>();
    for (const [path, bytes] of data) {
      const file = join(staged, path);
      const parent = dirname(file);
      if (parent !== staged && !directories.has(parent)) {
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
    if (process.platform === "win32") {
      // Windows refuses to rename a directory onto an existing directory
      // but replaces an existing file, and Node offers no rename that
      // refuses both. Refuse any entry that appeared during the copy just
      // before the rename; only the gap between these two calls remains.
      let appeared = true;
      try { lstatSync(destination); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        appeared = false;
      }
      if (appeared) throw Object.assign(new Error(`${destination} already exists`), { code: "EEXIST" });
      try { renameSync(staged, destination); }
      catch (error) {
        // Windows can report EPERM rather than EEXIST for directories.
        let exists = false;
        try { lstatSync(destination); exists = true; } catch { /* Keep the original failure. */ }
        if (exists) throw Object.assign(new Error(`${destination} already exists`), { code: "EEXIST" });
        throw error;
      }
    } else {
      // POSIX rename can replace an empty directory. Claim the name with
      // mkdir first, so competing conversions and existing entries refuse.
      // Keep claim and promotion synchronous: SIGINT cannot exit between
      // them and leave an empty destination behind.
      mkdirSync(destination);
      const owned = lstatSync(destination);
      try {
        // Reuse the permissions applied by mkdir without reading or
        // changing the process-wide mask.
        chmodSync(staged, owned.mode & 0o777);
        renameSync(staged, destination);
      } catch (error) {
        try {
          const current = lstatSync(destination);
          if (current.dev === owned.dev && current.ino === owned.ino) rmdirSync(destination);
        } catch { /* Preserve an entry another writer changed or populated. */ }
        throw error;
      }
    }
  } finally {
    try { await rm(staged, { recursive: true, force: true }); }
    finally { process.off("exit", onExit); }
  }
}

function migrationManifest(bytes: Buffer | undefined) {
  const manifestIssues: Issue[] = [];
  const read = readManifest(bytes, manifestIssues);
  // Until the manifest and its format are readable, legacy layout advice
  // would obscure the input's cause and can prescribe the wrong repair.
  if (!read) throw new FormatError(manifestIssues, "migration");
  const { raw, doc } = read;
  if (raw.format !== 2) {
    const format = raw.format;
    let message: string;
    if (format === 3) message = "already format 3";
    else if (format === 1) message = "migration requires format 2, found format 1";
    else if (format === undefined) message = "missing format — add format: 2";
    else if (format === null) message = "format has no value — write format: 2";
    else if (format === "2") message = "format must be a number — write format: 2 without quotes";
    else if (typeof format === "number" && Number.isInteger(format) && format > 3) {
      message = `format ${format} is from a newer Spex — update Spex`;
    } else message = `format ${typeof format === "number" ? String(format) : JSON.stringify(format)} is unsupported — use a format 2 release`;
    throw new FormatError([{ path: "meta.yaml", rule: "format", ...(typeof format === "number" ? { format } : {}), message }], "migration");
  }
  // Only the parsed document distinguishes comments from literal # in values.
  let comments = Boolean(doc.commentBefore || doc.comment);
  visit(doc, {
    Node(_, node) {
      if (node.commentBefore || node.comment) {
        comments = true;
        return visit.BREAK;
      }
    },
  });
  return { raw, comments };
}

export async function migrateRelease(source: string, destination: string): Promise<MigrationReport> {
  source = resolve(source);
  destination = resolve(destination);
  const root = await lstat(source);
  if (!root.isDirectory()) {
    const link = root.isSymbolicLink();
    throw new FormatError([{ path: source, rule: link ? "link" : "folder", message: link
      ? "is a link — pass the real format 2 release folder"
      : "a release must be a directory, not a file or link" }], "migration");
  }
  await checkDestination(source, destination);
  let input: ReturnType<typeof migrationManifest> | undefined;
  const { files, data, directories, issues } = await captureFolder(source, {
    version: 2, checkManifest(bytes, issue) {
      if (issue) throw new FormatError([issue], "migration");
      input = migrationManifest(bytes);
    },
  }).catch((error) => {
    if (error.path === join(source, "meta.yaml") && (error.code === "EACCES" || error.code === "EPERM")) {
      throw new FormatError([{ path: "meta.yaml", rule: "manifest-read", message: "cannot read file — check read permissions" }], "migration");
    }
    throw error;
  });
  if (!input) throw new FormatError(issues, "migration");
  const { raw, comments } = input;
  if (directories.has("sources")) {
    issues.push({ rule: "migration", path: "sources", message: "move source material out of the release before migration" });
  }
  const parsed = parseManifest(raw);
  const manifest = parsed.manifest;
  if (!manifest) {
    issues.push(...parsed.issues);
    issues.push(...portablePathIssues([...data.keys()]));
    for (const path of data.keys()) {
      if (!placeOf(path, String(raw.name))) issues.push({ path, rule: "layout", message: "outside the format 2 layout" });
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
    ...fields, ...(fields.dependencies === null ? { dependencies: manifest.dependencies } : {}),
    format: 3, ...(spec?.kind === "spec" ? { language: spec.language } : {}), main,
  })));
  const name = `${manifest.org}/${manifest.name}`;
  validateRelease(output, name);
  await writeCopy(destination, output, executable);
  return {
    name, destination, main, paths,
    removed: { artifacts: artifacts as Record<string, unknown>, ...(provides === undefined ? {} : { provides }) },
    warnings: [
      ...(comments ? ["Comments in meta.yaml were not kept — copy any you need from the source."] : []),
      "Review embedded paths, including references in compiled code. They have not been rewritten.",
      "Publish the migrated package at a new version.",
    ],
  };
}
