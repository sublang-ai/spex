// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Release archives (Spex Space DR-016): a gzipped tarball rooted at
// `<pkg>/` holding the declared release files and nothing else, each
// with its owner-execute bit. Packing is deterministic, so one release
// always packs to the same checksum; unpacking refuses a link or a
// special entry and anything outside the root.

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseDocument } from "yaml";

import { byPath } from "./capture.js";
import { FormatError, portablePathIssues, sha256Hex, type Issue, type ReleaseManifest, type ReleaseFile } from "./format.js";
import { readReleaseFolder, readReleaseFolderData, validateRelease } from "./release.js";
import type { RegistrySource } from "./registry.js";
import { gunzip, gzip, readTar, writeTar } from "./tar.js";

/** Pack files into a release archive rooted at `<pkg>/`. */
export function packFiles(pkg: string, files: readonly { path: string; executable: boolean; data: Uint8Array }[]): Uint8Array {
  const sorted = [...files].sort((a, b) => byPath(a.path, b.path));
  return gzip(writeTar(sorted.map((file) => ({
    path: `${pkg}/${file.path}`,
    type: "file" as const,
    mode: file.executable ? 0o755 : 0o644,
    data: file.data,
  }))));
}

/** Pack a release folder's declared files. */
export function packRelease(dir: string, manifest: ReleaseManifest, files: readonly ReleaseFile[]): Uint8Array {
  return packFiles(manifest.name, files.map((file) => ({
    path: file.path,
    executable: file.executable,
    data: readFileSync(join(dir, ...file.path.split("/"))),
  })));
}

export interface UnpackedRelease {
  manifest: ReleaseManifest | null;
  files: ReleaseFile[];
  data: Map<string, Uint8Array>;
  issues: Issue[];
}

/** Unpack and check a release archive as the registry does. */
export function unpackRelease(tgz: Uint8Array, pkg: string): UnpackedRelease {
  const issues: Issue[] = [];
  const data = new Map<string, Uint8Array>();
  const files: ReleaseFile[] = [];
  let entries;
  try {
    entries = readTar(gunzip(tgz));
  } catch (error) {
    return { manifest: null, files, data, issues: [{ rule: "archive", message: `not a gzipped tarball: ${(error as Error).message}` }] };
  }
  const root = `${pkg}/`;
  for (const entry of entries) {
    if (entry.path === pkg && entry.type === "directory") continue;
    if (!entry.path.startsWith(root)) {
      issues.push({ path: entry.path, rule: "archive", message: `lies outside the archive's root ${root}` });
      continue;
    }
    const path = entry.path.slice(root.length);
    if (entry.type === "directory") continue;
    if (entry.type === "symlink" || entry.type === "hardlink") { issues.push({ path, rule: "link", message: "is a link; a release holds files only" }); continue; }
    if (entry.type !== "file") { issues.push({ path, rule: "special", message: "is a special file; a release holds files only" }); continue; }
    if (data.has(path)) { issues.push({ path, rule: "path", message: "appears twice in the archive" }); continue; }
    data.set(path, entry.data);
    files.push({ path, size: entry.data.length, sha256: sha256Hex(entry.data), executable: (entry.mode & 0o100) !== 0 });
  }
  files.sort((a, b) => byPath(a.path, b.path));
  issues.push(...portablePathIssues(files.map((file) => file.path)).filter((issue) => !issues.some((other) => other.path === issue.path)));
  const meta = data.get("meta.yaml");
  if (!meta) {
    issues.push({ path: "meta.yaml", rule: "manifest", message: "the folder has no meta.yaml" });
    return { manifest: null, files, data, issues };
  }
  let manifest: ReleaseManifest | null = null;
  try { manifest = validateRelease(new Map([...data].map(([path, bytes]) => [path, Buffer.from(bytes)])), undefined, [], issues); }
  catch (error) { if (!(error instanceof FormatError)) throw error; }
  return { manifest, files, data, issues };
}

/** Explicit metadata for a publication snapshot; the local package keeps
 * its own identity and license (environments-59). */
export interface PublicationFields { org: string; license: string }

/** Capture and validate the exact bytes a publication will upload. No file
 * is written, including when publication metadata changes the snapshot.
 * Each file is read once, and the manifest, every check, the digest and
 * the archive take that reading's bytes (environments-93). Once every
 * file is read, each is read again only to be compared with its first
 * reading, so a release whose folder changed while it was read, as one
 * file edited after its reading and another before it, goes nowhere. */
export async function preparePublication(dir: string, publication?: PublicationFields): Promise<{ source: ReleaseManifest; manifest: ReleaseManifest; files: ReleaseFile[]; archive: Uint8Array }> {
  const release = await readReleaseFolderData(dir);
  for (const file of release.files) {
    let again: Uint8Array | null;
    try {
      again = await readFile(join(dir, ...file.path.split("/")));
    } catch {
      again = null;
    }
    if (again === null || sha256Hex(again) !== file.sha256) {
      throw new FormatError([{ path: file.path, rule: "changed", message: "changed while preparing publication; retry" }]);
    }
  }
  const captured = release.files.map((file) => ({ path: file.path, executable: file.executable, data: Buffer.from(release.data.get(file.path)!) }));
  const meta = captured.find((file) => file.path === "meta.yaml")!;
  const source = release.manifest;
  if (publication) {
    if (!publication.license || publication.license.trim() !== publication.license || /[\r\n]/.test(publication.license)) {
      throw new FormatError([{ path: "meta.yaml", rule: "field", message: "license must be a nonempty trimmed line" }], "publishing");
    }
    const doc = parseDocument(meta.data.toString("utf8"));
    doc.set("org", publication.org);
    doc.set("license", publication.license);
    meta.data = Buffer.from(doc.toString({ lineWidth: 0 }));
  }
  const archive = packFiles(source.name, captured);
  const checked = unpackRelease(archive, source.name);
  const issues = [...checked.issues, ...(checked.manifest ? publicationIssues(checked.manifest) : [])];
  if (!checked.manifest || issues.length) throw new FormatError(issues, "publishing");
  return { source, manifest: checked.manifest, files: checked.files, archive };
}

/** Publish a release folder as it is (environments-59), uploading the
 * same captured bytes that passed validation. */
export async function publishRelease(registry: RegistrySource, dir: string): Promise<{ name: string; version: string; checksum: string }> {
  const { manifest, archive } = await preparePublication(dir);
  const name = `${manifest.org}/${manifest.name}`;
  await registry.publish(name, manifest.version, archive);
  return { name, version: manifest.version, checksum: sha256Hex(archive) };
}

/** Publication adds the two registry-required descriptive fields. */
export function publicationIssues(manifest: ReleaseManifest): Issue[] {
  return (["description", "license"] as const).filter((field) => !manifest[field]?.trim())
    .map((field) => ({ path: "meta.yaml", rule: "field", message: `missing required field "${field}"` }));
}

/** The public folder reader enforces publication fields after layout validation. */
export async function readPublishableRelease(dir: string) {
  const release = await readReleaseFolder(dir);
  const issues = publicationIssues(release.manifest);
  if (issues.length) throw new FormatError(issues, "publishing");
  return release;
}
