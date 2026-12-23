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
import { isDeepStrictEqual } from "node:util";
import { isMap, isScalar, parseDocument, Scalar, type YAMLMap } from "yaml";

import { byPath } from "./capture.js";
import { FormatError, portablePathIssues, sha256Hex, type Issue, type ReleaseManifest, type ReleaseFile } from "./format.js";
import { readReleaseFolderData, validateRelease } from "./release.js";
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

const SUPPLIED = ["org", "license"] as const;

/** The captured `meta.yaml` with the supplied org and license set in it
 * and every other byte kept (environments-101): a field already holding
 * the supplied value is left as it is; one holding another value has
 * that value's text, a plain or quoted scalar on one line with no
 * anchor or tag, replaced by the value written as a JSON string; an
 * absent one is added as a line `<field>: <value as a JSON string>`
 * in the file's first line ending, at the indent of the top-level block
 * mapping's first key and right before it, so before the line on which
 * that key stands; a mapping whose first key does not start its line,
 * past spaces and a byte-order mark, is refused. A manifest that is not
 * UTF-8 as read, whose field holds anything else, or whose result reads
 * as other than the captured manifest with those two values is refused,
 * since no edit of that file alone would change only them. */
export function setPublicationFields(data: Uint8Array, publication: PublicationFields): Uint8Array {
  const refuse = (message: string): never => {
    throw new FormatError([{ path: "meta.yaml", rule: "field", message }], "publishing");
  };
  const text = Buffer.from(data).toString("utf8");
  if (!Buffer.from(text, "utf8").equals(Buffer.from(data))) refuse("is not UTF-8 text, so the org and license cannot be set in it without changing other bytes");
  const doc = parseDocument(text, { prettyErrors: false, uniqueKeys: true });
  if (doc.errors.length > 0 || !isMap(doc.contents)) refuse("is not one YAML mapping, so the org and license cannot be set in it");
  const map = doc.contents as YAMLMap;
  const original = doc.toJS() as Record<string, unknown>;
  const edits: { at: number; end: number; text: string }[] = [];
  const added: string[] = [];
  for (const field of SUPPLIED) {
    const value = publication[field];
    if (original[field] === value) continue;
    const pair = map.items.find((item) => isScalar(item.key) && item.key.value === field);
    if (!pair) {
      added.push(`${field}: ${JSON.stringify(value)}`);
      continue;
    }
    const node = pair.value;
    const plainOrQuoted = isScalar(node) && [Scalar.PLAIN, Scalar.QUOTE_DOUBLE, Scalar.QUOTE_SINGLE].includes(node.type as string);
    if (!plainOrQuoted || node.anchor || node.tag || !node.range || /[\r\n]/.test(text.slice(node.range[0], node.range[1]))) {
      refuse(`its ${field} is not a plain or quoted value on one line without an anchor or tag, so it cannot be set alone; write it so and retry`);
    }
    const range = (node as Scalar).range!;
    edits.push({ at: range[0], end: range[1], text: JSON.stringify(value) });
  }
  if (added.length > 0) {
    if (map.flow || !map.range) refuse("holds a flow mapping, so the org and license cannot be added to it alone; write it as a block mapping and retry");
    const eol = /\r\n|\n/.exec(text)?.[0] ?? "\n";
    // Before the line of the mapping's first key, at that key's indent:
    // a block mapping's first key starts a line, after any byte-order
    // mark, directive, `---` or comment, so nothing about how the
    // mapping or the document ends decides where the lines go.
    const first = map.items[0]?.key;
    const start = isScalar(first) && first.range ? first.range[0] : -1;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const prefix = (lineStart === 0 ? /^\uFEFF? */ : /^ */).exec(text.slice(lineStart, start))?.[0] ?? "";
    if (start < 0 || lineStart + prefix.length !== start) {
      refuse("has no key at the start of its first entry's line, so the org and license cannot be added to it alone");
    }
    const indent = prefix.replace(/^\uFEFF/, "");
    const at = start - indent.length;
    edits.push({ at, end: at, text: added.map((line) => `${indent}${line}${eol}`).join("") });
  }
  let result = text;
  for (const edit of edits.sort((a, b) => b.at - a.at)) result = result.slice(0, edit.at) + edit.text + result.slice(edit.end);
  const after = parseDocument(result, { prettyErrors: false, uniqueKeys: true });
  const expected = { ...original, org: publication.org, license: publication.license };
  if (after.errors.length > 0 || !isDeepStrictEqual(after.toJS(), expected)) {
    refuse("would read as another manifest than the captured one with the org and license set, so it cannot be set alone; write those fields as plain values and retry");
  }
  return Buffer.from(result, "utf8");
}

/** Capture and validate the exact bytes a publication will upload. No file
 * is written, including when publication metadata changes the snapshot.
 * Each file is read once, and the manifest, every check, the digest and
 * the archive take that reading's bytes (environments-93). Once every
 * file is read, each is read again only to be compared with its first
 * reading, so a release whose folder changed while it was read, as one
 * file edited after its reading and another before it, goes nowhere. */
export async function preparePublication(dir: string, publication?: PublicationFields): Promise<{ source: ReleaseManifest; manifest: ReleaseManifest; files: ReleaseFile[]; archive: Uint8Array }> {
  return (await capturePublication(dir, publication)).prepared;
}

/** Keep the checked bytes available for CLI diagnostics without reading
 * the working folder again or changing the public publication result. */
export async function capturePublication(dir: string, publication?: PublicationFields) {
  const release = await readReleaseFolderData(dir, { publication: true });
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
    meta.data = Buffer.from(setPublicationFields(meta.data, publication));
  }
  const archive = packFiles(source.name, captured);
  const checked = unpackRelease(archive, source.name);
  const issues = [...checked.issues, ...(checked.manifest ? publicationIssues(checked.manifest) : [])];
  if (!checked.manifest || issues.length) throw new FormatError(issues, "publishing");
  // The archive holds exactly the captured files, as captured but for
  // the supplied fields in meta.yaml: what is uploaded is what was checked.
  const packed = new Map(checked.files.map((file) => [file.path, file]));
  const differs = captured.length !== packed.size || captured.some((file) => {
    const entry = packed.get(file.path);
    return !entry || entry.sha256 !== sha256Hex(file.data) || entry.executable !== file.executable;
  });
  if (differs) throw new FormatError([{ rule: "archive", message: "the packed release differs from the captured files" }], "publishing");
  return { prepared: { source, manifest: checked.manifest, files: checked.files, archive }, data: release.data };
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
  const { manifest, files } = await readReleaseFolderData(dir, { publication: true });
  const issues = publicationIssues(manifest);
  if (issues.length) throw new FormatError(issues, "publishing");
  return { manifest, files };
}
