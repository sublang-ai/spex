// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The format 3 release boundary (DR-266, environments-1). Check bytes,
// never import a package, compile a draft or resolve its dependencies.
import { isUtf8 } from "node:buffer";
import { join, sep } from "node:path";
import { isScalar, stringify } from "yaml";
import { inspectPackageSpec } from "../../lint.js";
import { captureFolder, captureFolderSync } from "./capture.js";
import { parseAddress } from "./citations.js";
import {
  FormatError, isKebabName, isLanguageTag, isSkillName, parseReleaseFields, parseReleaseManifest, portablePathIssues,
  ROOT_FILES, skillFrontmatter, type Issue, type ReleaseFile, type ReleaseManifest,
} from "./format.js";
import { readPackageYaml } from "./yaml.js";

export interface PackageRelease {
  manifest: ReleaseManifest;
  files: ReleaseFile[];
}

export function readManifest(bytes: Buffer | undefined, issues: Issue[], publication = false) {
  function refuse(message: string, rule = "manifest"): null {
    issues.push({ path: "meta.yaml", rule, message });
    return null;
  }
  if (!bytes) return refuse("file is missing — add the package manifest", "missing-manifest");
  if (!isUtf8(bytes)) return refuse("expected UTF-8 YAML");
  const { value, issue, doc } = readPackageYaml(bytes.toString("utf8"), publication);
  if (issue) return refuse(issue.message, issue.rule);
  if (!value || typeof value !== "object" || Array.isArray(value)) return refuse("expected a YAML mapping");
  try {
    // Cyclic aliases cannot describe a manifest or a migration report.
    JSON.stringify(value);
  } catch {
    return refuse("cannot use cyclic YAML aliases", "yaml");
  }
  const version = doc.get("version", true);
  return { doc, raw: value as Record<string, unknown>, versionSource: isScalar(version) ? version.source : undefined };
}

export function manifestMapping(bytes: Buffer | undefined, issues: Issue[]): Record<string, unknown> | null {
  return readManifest(bytes, issues)?.raw ?? null;
}

type Contents = ReadonlyMap<string, Buffer>;

function checkSpec(path: string, bytes: Buffer, name: string, issues: Issue[], org?: string, translated = false, authoring = false): Set<string> {
  const { findings, ids, links } = inspectPackageSpec(name, bytes.toString("utf8"));
  for (const { rule, message, severity } of findings) {
    // Existing releases may localize headings beyond the linter's catalog.
    // Reading and migration retain the format's item identity checks; full
    // translation lint belongs to authoring, preview and publication.
    if (severity === "error" && (!translated || authoring || rule.startsWith("id/"))) issues.push({ path, rule, message });
  }
  const items = new Set(ids);
  for (const { url, enclosed, kind, text } of links) {
    if (kind !== "link") continue;
    // An enclosed section link is ordinary Markdown, not an item citation.
    const itemCitation = enclosed && /^[a-z0-9]+(?:-[a-z0-9]+)*-[1-9][0-9]*$/.test(text);
    const address = parseAddress(url);
    if (address) {
      const pkg = address.name.split("/")[1];
      if (itemCitation && (text !== address.anchor || !new RegExp(`^${pkg}-[1-9][0-9]*$`).test(text))) {
        issues.push({ path, rule: "citation", message: `invalid release item citation ${url}` });
        continue;
      }
    } else if (url.startsWith("spex:") || (itemCitation && url !== `#${text}` && url !== `../meta.md#${text}`)) {
      issues.push({ path, rule: "citation", message: `invalid release citation ${url}` });
      continue;
    }
    if (authoring && itemCitation && (url.startsWith("#") || address?.name === `${org}/${name}`) && !items.has(text)) {
      issues.push({ path, rule: "citation", message: `citation to ${text} has no matching item in this spec` });
    }
  }
  return items;
}

/** Keep the identity from this capture so publication can explain a
 * mismatch even when the layout is invalid for that identity. */
export class ReleaseLayoutError extends FormatError {
  constructor(issues: Issue[], readonly packageName: string) {
    super(issues);
  }
}

/** Validate a complete inventory, including support entries. Capture
 * exclusions belong to the folder reader, never to this check. */
export function validateRelease(
  data: Contents, expectedName?: string, directories: Iterable<string> = [], issues: Issue[] = [], publication = false,
  specAuthoring = publication,
): ReleaseManifest {
  return validateInventory(data.get("meta.yaml"), [...data.keys()], expectedName, data, directories, issues, publication, specAuthoring);
}

/** Resolution has the verified manifest and file names only. Installation
 * supplies the bytes as well, so both enforce the same layout. */
export function validateInventory(
  metadata: Buffer | undefined, paths: string[], expectedName?: string,
  data?: Contents, directories: Iterable<string> = [], issues: Issue[] = [], publication = false,
  specAuthoring = publication,
): ReleaseManifest {
  const read = readManifest(metadata, issues, publication);
  const raw = read?.raw;
  const parsed = read && parseReleaseFields(read.raw, read.versionSource);
  if (parsed) issues.push(...parsed.issues);
  if (publication && parsed?.manifest && Buffer.byteLength(parsed.manifest.version) > 256) {
    issues.push({ path: "meta.yaml", rule: "version", message: "version exceeds 256 ASCII bytes — shorten the version in meta.yaml" });
  }
  // Validate independent paths even when a field in the manifest failed.
  const name = isKebabName(raw?.name) ? raw.name : undefined;
  const org = raw?.org;
  const language = typeof raw?.language === "string" ? raw.language : undefined;
  if (name && expectedName !== undefined && expectedName !== `${org}/${name}`) {
    issues.push({ path: "meta.yaml", rule: "name", message: `package name ${org}/${name} differs from ${expectedName}` });
  }
  issues.push(...inventoryIssues(name, parsed?.manifest?.main ?? [], paths, language, data, directories, parsed?.manifest?.org, publication, specAuthoring));
  if (!parsed?.manifest) throw new FormatError(issues);
  if (issues.length) throw new ReleaseLayoutError(issues, `${parsed.manifest.org}/${parsed.manifest.name}`);
  return parsed.manifest;
}

/** The module candidates of a playbook artifact folder, preferred first. */
export function playbookModuleCandidates(folder: string, id: string): string[] {
  return [
    join(folder, `${id}.playbook`, `${id}.registry.js`),
    join(folder, `${id}.playbook`, `${id}.registry.mjs`),
    join(folder, `${id}.registry.mjs`),
    join(folder, `${id}.registry.js`),
  ];
}

/** Locks and version records carry names before any payload is available. */
export function inventoryIssues(
  name: string | undefined, main: string[], paths: string[], language?: string,
  data?: Contents, directories: Iterable<string> = [], org?: string, publication = false,
  specAuthoring = publication,
): Issue[] {
  const files = new Set(paths);
  const issues = portablePathIssues(paths);
  const native = new Set<string>();
  const translations = new Map<string, string>();
  let foldedFiles: Set<string> | undefined;
  const original = `spec/${name}.md`;
  const source = name ? data?.get(original) : undefined;
  const ids = source && name ? checkSpec(original, source, name, issues, org, false, specAuthoring) : undefined;
  if (!files.has(original) && language !== undefined) {
    issues.push({ path: "meta.yaml", rule: "language", message: "language requires an original spec" });
  }
  for (const path of directories) {
    if (/^(skills|playbooks|applets)\/[^/]+$/.test(path)) native.add(path);
  }
  for (const path of paths) {
    if ((ROOT_FILES as readonly string[]).includes(path) || path === original) continue;
    if (!name && path.startsWith("spec/")) continue;
    const entry = /^(skills|playbooks|applets)\/[^/]+(?=\/)/.exec(path);
    if (entry) {
      native.add(entry[0]);
      continue;
    }
    const spec = /^spec\/([^.]+)\.([^.]+)\.md$/.exec(path);
    if (!name || !spec || spec[1] !== name) {
      issues.push({ path, rule: "layout", message: `outside the release layout for ${name}` });
      continue;
    }
    const tag = spec[2].toLowerCase();
    if (!files.has(original)) issues.push({ path, rule: "translation", message: `missing original ${original}` });
    const other = translations.get(tag);
    if (!isLanguageTag(tag)) {
      const corrected = spec[2].replaceAll("_", "-");
      const target = `spec/${name}.${corrected}.md`.toLowerCase();
      foldedFiles ??= new Set(paths.map((file) => file.toLowerCase()));
      const available = isLanguageTag(corrected) && corrected.toLowerCase() !== language?.toLowerCase()
        && !foldedFiles.has(target);
      const advice = available ? `use ${corrected}` : "choose a valid tag distinct from the original and other translations";
      issues.push({ path, rule: "language", message: `${spec[2]} is not a BCP 47 tag — ${advice}` });
    } else if (tag === language?.toLowerCase()) {
      issues.push({ path, rule: "language", message: `${spec[2]} is the original spec's language (meta.yaml language: ${language}) — use another tag for the translation` });
    } else if (other) {
      issues.push({ path, rule: "language", message: `duplicate language tag ${spec[2]} also used by ${other} — keep one translation per tag` });
    } else translations.set(tag, path);
    if (!data) continue;
    const translated = checkSpec(path, data.get(path)!, name, issues, org, true, specAuthoring);
    if (ids) {
      const missing = [...ids].filter((id) => !translated.has(id));
      const extra = [...translated].filter((id) => !ids.has(id));
      const differences = [];
      if (missing.length) differences.push(`missing ${missing.join(", ")}`);
      if (extra.length) differences.push(`extra ${extra.join(", ")}`);
      if (differences.length) issues.push({
        path, originalSpec: original, rule: "translation",
        message: `a translation must keep the original item ids (${differences.join("; ")})`,
      });
    }
  }

  for (const path of native) {
    const [kind, id] = path.split("/");
    if (kind === "applets") {
      if (!files.has(`${path}/index.html`)) issues.push({ path, rule: "applet-entry", message: `applet ${id} has no index.html` });
      continue;
    }
    if (!isSkillName(id)) issues.push({ path, rule: "name", message: `invalid Agent Skills name ${id}` });
    if (kind === "skills") {
      if (native.has(`playbooks/${id}`)) issues.push({ path, rule: "shared-id", message: `skill and playbook share id ${id}` });
      const file = `${path}/SKILL.md`;
      const skill = data?.get(file);
      if (!files.has(file)) {
        issues.push({ path: file, rule: "skill-md", message: "missing SKILL.md" });
      } else if (skill) {
        const { name, problem } = skillFrontmatter(skill.toString("utf8"), publication);
        if (name !== id) issues.push({ path: file, rule: "skill-md", message: problem ?? `SKILL.md name differs from ${id}` });
      }
    } else if (!files.has(`${path}/${id}.md`)
      && !playbookModuleCandidates(path, id).some((file) => files.has(file.split(sep).join("/")))) {
      issues.push({ path, rule: "playbook-entry", message: `missing ${id}.md source or registry module` });
    }
  }
  for (const entry of main) {
    if (entry === "spec" ? !files.has(original) : !native.has(entry)) {
      issues.push({ path: "meta.yaml", rule: "main", message: `main entry ${entry} is absent` });
    }
  }
  return issues;
}

/** Validate a live release synchronously for startup and stale-lock checks. */
export function readReleaseManifestSync(dir: string, expectedName?: string): ReleaseManifest {
  const { data, directories, issues } = captureFolderSync(dir, 3);
  return validateRelease(data, expectedName, directories, issues);
}

export function parseManifestText(text: string) {
  const issues: Issue[] = [];
  const read = readManifest(Buffer.from(text), issues);
  return read ? parseReleaseFields(read.raw, read.versionSource) : { manifest: null, issues };
}

export function serializeManifest(manifest: ReleaseManifest): string {
  const { issues } = parseReleaseManifest(manifest);
  if (issues.length) throw new FormatError(issues);
  return stringify(manifest);
}

export async function readReleaseFolder(dir: string, expectedName?: string): Promise<PackageRelease> {
  const { manifest, files } = await readReleaseFolderData(dir, { expectedName });
  return { manifest, files };
}

/** Read and check a release folder, reading each file once: the
 * manifest, every check and each digest come from the bytes of that one
 * reading, which a caller may use as they are (environments-93). */
export async function readReleaseFolderData(
  dir: string, options: { expectedName?: string; publication?: boolean } = {},
): Promise<PackageRelease & { data: Map<string, Buffer> }> {
  const { data, files, issues, directories } = await captureFolder(dir, 3);
  return { manifest: validateRelease(data, options.expectedName, directories, issues, options.publication), files, data };
}
