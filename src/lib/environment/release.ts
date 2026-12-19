// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The format 3 release boundary (DR-266, environments-1). Check bytes,
// never import a package, compile a draft or resolve its dependencies.
import { sep } from "node:path";
import { parseDocument } from "yaml";
import { inspectPackageSpec } from "../../lint.js";
import { captureFolder } from "./capture.js";
import { parseAddress } from "./citations.js";
import { playbookModuleCandidates } from "./exports.js";
import {
  FormatError, isKebabName, isLanguageTag, isSkillName, parseReleaseManifest, portablePathIssues,
  ROOT_FILES, skillFrontmatterName, type Issue, type ReleaseFile, type ReleaseManifest,
} from "./format.js";

export interface PackageRelease {
  manifest: ReleaseManifest;
  files: ReleaseFile[];
}

export function manifestMapping(bytes: Buffer | undefined, issues: Issue[]): Record<string, unknown> | null {
  try {
    if (!bytes) throw new Error("missing meta.yaml");
    const doc = parseDocument(bytes.toString("utf8"), { prettyErrors: false, uniqueKeys: true });
    if (doc.errors.length) throw new Error(doc.errors.map((error) => error.message).join("; "));
    const value: unknown = doc.toJS();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("expected a YAML mapping");
    // Cyclic aliases cannot describe a manifest or a migration report.
    JSON.stringify(value);
    return value as Record<string, unknown>;
  } catch (error) {
    issues.push({ path: "meta.yaml", rule: "manifest", message: (error as Error).message });
    return null;
  }
}

type Contents = ReadonlyMap<string, Buffer>;

function checkSpec(path: string, bytes: Buffer, name: string, issues: Issue[], translated = false): string[] {
  const { findings, ids, links } = inspectPackageSpec(name, bytes.toString("utf8"));
  for (const { rule, message, severity } of findings) {
    // Translations may localize section headings. Their item identities
    // still belong to the same spec.
    if (severity === "error" && (!translated || rule.startsWith("id/"))) issues.push({ path, rule, message });
  }
  for (const { url, enclosed, kind, text } of links) {
    if (kind !== "link") continue;
    const address = parseAddress(url);
    if (address) {
      const pkg = address.name.split("/")[1];
      if (enclosed && (text !== address.anchor || !new RegExp(`^${pkg}-[1-9][0-9]*$`).test(text))) {
        issues.push({ path, rule: "citation", message: `invalid release item citation ${url}` });
      }
    } else if (url.startsWith("spex:") || (enclosed && url !== `#${text}` && url !== `../meta.md#${text}`)) {
      issues.push({ path, rule: "citation", message: `invalid release citation ${url}` });
    }
  }
  return ids.sort();
}

/** Validate a complete inventory, including support entries. Capture
 * exclusions belong to the folder reader, never to this check. */
export function validateRelease(
  data: Contents, expectedName?: string, directories: Iterable<string> = [], issues: Issue[] = [],
): ReleaseManifest {
  const raw = manifestMapping(data.get("meta.yaml"), issues);
  const parsed = raw && parseReleaseManifest(raw);
  if (parsed) issues.push(...parsed.issues);
  // Validate independent paths even when a field in the manifest failed.
  const name = isKebabName(raw?.name) ? raw.name : undefined;
  const org = raw?.org;
  const language = typeof raw?.language === "string" ? raw.language : undefined;
  if (name && expectedName !== undefined && expectedName !== `${org}/${name}`) {
    issues.push({ path: "meta.yaml", rule: "name", message: `package name ${org}/${name} differs from ${expectedName}` });
  }
  issues.push(...portablePathIssues([...data.keys()]));
  const native = new Set<string>();
  const translations = new Set<string>();
  const original = `spec/${name}.md`;
  const source = name ? data.get(original) : undefined;
  const ids = source && name ? checkSpec(original, source, name, issues) : undefined;
  if (!source && language !== undefined) {
    issues.push({ path: "meta.yaml", rule: "language", message: "language requires an original spec" });
  }
  for (const path of directories) {
    if (/^(skills|playbooks|applets)\/[^/]+$/.test(path)) native.add(path);
  }
  for (const [path, bytes] of data) {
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
    if (!ids) issues.push({ path, rule: "translation", message: `missing original ${original}` });
    if (!isLanguageTag(tag) || tag === language?.toLowerCase() || translations.has(tag)) {
      issues.push({ path, rule: "language", message: `invalid or repeated language tag ${spec[2]}` });
    }
    translations.add(tag);
    const translated = checkSpec(path, bytes, name, issues, true);
    if (ids && translated.join(",") !== ids.join(",")) {
      issues.push({ path, rule: "translation", message: "a translation must keep the original item ids" });
    }
  }

  for (const path of native) {
    const [kind, id] = path.split("/");
    if (kind === "applets") {
      if (!data.has(`${path}/index.html`)) issues.push({ path, rule: "applet-entry", message: `applet ${id} has no index.html` });
      continue;
    }
    if (!isSkillName(id)) issues.push({ path, rule: "name", message: `invalid Agent Skills name ${id}` });
    if (kind === "skills") {
      if (native.has(`playbooks/${id}`)) issues.push({ path, rule: "shared-id", message: `skill and playbook share id ${id}` });
      const file = `${path}/SKILL.md`;
      const skill = data.get(file);
      if (!skill || skillFrontmatterName(skill.toString("utf8")) !== id) {
        issues.push({ path: file, rule: "skill-md", message: `missing SKILL.md or its name differs from ${id}` });
      }
    } else if (!data.has(`${path}/${id}.md`)
      && !playbookModuleCandidates(path, id).some((file) => data.has(file.split(sep).join("/")))) {
      issues.push({ path, rule: "playbook-entry", message: `missing ${id}.md source or registry module` });
    }
  }
  for (const entry of parsed?.manifest?.main ?? []) {
    if (entry === "spec" ? !source : !native.has(entry)) {
      issues.push({ path: "meta.yaml", rule: "main", message: `main entry ${entry} is absent` });
    }
  }
  if (!parsed?.manifest || issues.length) throw new FormatError(issues);
  return parsed.manifest;
}

export async function readReleaseFolder(dir: string, expectedName?: string): Promise<PackageRelease> {
  const { data, files, issues, directories } = await captureFolder(dir, 3);
  return { manifest: validateRelease(data, expectedName, directories, issues), files };
}
