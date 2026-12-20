// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex export <org>/<pkg>` (cli-23, DR-266): capture project-owned
// skills and the original spec into a format 3 release. Refresh existing
// entries without changing their public/support roles or translations.
// Validate the complete proposed release before writing anything.

import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
  type Stats,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { basename, dirname, join, posix, relative, resolve, sep } from "node:path";
import { parseDocument } from "yaml";

import {
  FormatError,
  isLanguageTag,
  packageNameRefusal,
  parseManifestText,
  readPlacedMarker,
  readPlacedRecord,
  rewriteForRelease,
  serializeManifest,
  type CitationWarning,
  type Issue,
  type ReleaseContext,
  type ReleaseManifest,
} from "../lib/environment/index.js";
import { captureFolderSync } from "../lib/environment/capture.js";
import { validateRelease } from "../lib/environment/release.js";
import { inspectPackageSpec } from "../lint.js";
import { actualPath, Environment, isDirectory, releaseRefusal, requestedPath } from "./environment.js";
import { exportedIn, projectFolders, table } from "./settle.js";
import { misuse, needs, Refusal, type Command } from "./run.js";

function refuse(message: string): never {
  throw new Refusal(message);
}

/** A lowercase kebab-case name of at most 64 characters: an org, a
 * package's name, and an Agent Skills name alike (environments-1). */
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isName = (value: string): boolean => value.length <= 64 && KEBAB.test(value);

interface ExportOptions {
  org: string;
  name: string;
  skills: string[];
  spec?: string;
  /** The original spec's language, only when explicitly supplied. */
  language?: string;
  entries: ("spec" | number)[];
  description?: string;
  license?: string;
}

const VALUED = new Set(["skill", "spec", "language", "description", "license"]);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Parse the whole invocation before reading or writing anything. */
function parseExport(args: string[]): ExportOptions {
  const words: string[] = [];
  const skills: string[] = [];
  const entries: ("spec" | number)[] = [];
  const single: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith("-")) { words.push(arg); continue; }
    const match = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(arg);
    const key = match?.[1];
    if (key === "playbook" || key === "applet") {
      const entry = `${key}s/<id>`;
      const file = key === "playbook" ? "<id>.md" : "index.html";
      throw misuse("export", `unknown option --${key} — add ${entry}/${file} by hand under spex-packages/<org>/<pkg>/ and list ${entry} in meta.yaml's main`);
    }
    if (!key || !VALUED.has(key)) throw misuse("export", `unknown option ${arg.split("=")[0]}`);
    const inline = match![2];
    const value = inline ?? args[++i];
    if (value === undefined || value === "" || (inline === undefined && value.startsWith("-"))) throw misuse("export", `--${key} needs ${needs("export", key)}`);
    if (key === "skill") { entries.push(skills.length); skills.push(value); continue; }
    if (Object.hasOwn(single, key)) throw misuse("export", `--${key} given twice — give it once`);
    single[key] = value;
    if (key === "spec") entries.push("spec");
  }
  if (words.length === 0) throw misuse("export", "missing <org>/<pkg>");
  if (words.length > 1) throw misuse("export", `unexpected argument ${words[1]}`);
  const parts = words[0]!.split("/");
  if (parts.length !== 2 || !isName(parts[0]!) || !isName(parts[1]!))
    refuse(packageNameRefusal(words[0]!));
  const language = single.language;
  if (language !== undefined && !isLanguageTag(language)) refuse(`--language ${JSON.stringify(language)} is not a language tag — use one like en or zh-Hans`);
  if (language !== undefined && single.spec === undefined) refuse("--language labels the original spec — also give --spec <file>");
  if (single.description !== undefined && CONTROL.test(single.description.replace(/[\n\t]/g, " "))) refuse("--description holds control characters — remove them");
  if (single.license !== undefined && CONTROL.test(single.license)) refuse("--license holds control characters — remove them");
  if (single.license !== undefined && !single.license.trim()) throw misuse("export", `--license needs ${needs("export", "license")}`);
  if (single.description !== undefined && !single.description.trim()) throw misuse("export", `--description needs ${needs("export", "description")}`);
  return {
    org: parts[0]!,
    name: parts[1]!,
    skills,
    entries,
    ...(single.spec !== undefined ? { spec: single.spec } : {}),
    ...(language !== undefined ? { language } : {}),
    ...(single.description !== undefined ? { description: single.description.trim() } : {}),
    ...(single.license !== undefined ? { license: single.license.trim() } : {}),
  };
}

// -- SKILL.md frontmatter ------------------------------------------------

/** Plain YAML scalars the core schema reads as no string: a skill named
 * so would be refused by the core's reader. */
const NON_STRING = /^(?:~|null|Null|NULL|true|True|TRUE|false|False|FALSE|[-+]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+|[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;

/** A plain value YAML refuses in a block mapping, so the core's reader
 * reads no frontmatter at all. */
const REFUSED = Symbol("refused");

interface Frontmatter {
  name?: string;
  description?: string;
  /** The field whose unquoted value YAML refuses (`: ` inside it). */
  unreadable?: "name" | "description";
}

/** The top-level string fields of a SKILL.md's YAML frontmatter that
 * matter here — `name` and `description` — read from the common YAML
 * forms: plain, single- or double-quoted, and `|` or `>` blocks. Retain
 * the presence of a non-string name for diagnostics. Find frontmatter
 * as a release's readers do, from the text's first character: nothing
 * before `---`, a byte order mark included, is skipped. */
export function skillFrontmatter(text: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) return {};
  const lines = match[1]!.split(/\r?\n/);
  const out: Frontmatter = {};
  for (let i = 0; i < lines.length; i++) {
    const field = /^(name|description)[ \t]*:(?:[ \t]+(.*)|)$/.exec(lines[i]!);
    if (!field) continue;
    const key = field[1] as "name" | "description";
    // The value's continuation: the lines indented below its key.
    const rest: string[] = [];
    while (i + 1 < lines.length && (/^[ \t]/.test(lines[i + 1]!) || lines[i + 1]!.trim() === "")) rest.push(lines[++i]!);
    while (rest.length && rest[rest.length - 1]!.trim() === "") rest.pop();
    const value = scalar((field[2] ?? "").trim(), rest);
    if (value === REFUSED) out.unreadable ??= key;
    else if (value !== undefined || key === "name") out[key] = value;
  }
  return out;
}

function scalar(head: string, rest: string[]): string | undefined | typeof REFUSED {
  const block = /^([|>])[-+]?[1-9]?(?:[ \t]+#.*)?$/.exec(head);
  if (block) {
    const indent = Math.min(...rest.filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)![0].length));
    const body = rest.map((line) => line.slice(Math.min(indent, line.length)));
    if (block[1] === "|") return body.join("\n").trim() || undefined;
    return body.join("\n").split(/\n[ \t]*\n/).map((p) => p.split("\n").map((l) => l.trim()).join(" ")).join("\n").trim() || undefined;
  }
  // A nested mapping is no string.
  if (head === "" && rest[0] !== undefined && /^[ \t]+[^ \t#'"][^:]*:(?:[ \t]|$)/.test(rest[0])) return undefined;
  const joined = [head, ...rest.map((line) => line.trim())].filter((part) => part !== "").join(" ");
  if (joined.startsWith('"')) {
    const end = /^"((?:[^"\\]|\\.)*)"[ \t]*(?:#.*)?$/.exec(joined);
    if (!end) return undefined;
    // An escaped space is a space; a tab stands as it is.
    try { return JSON.parse(`"${end[1]!.replace(/\\(?=[ \t])/g, "").replace(/\t/g, "\\t")}"`) as string; } catch { return undefined; }
  }
  if (joined.startsWith("'")) {
    const end = /^'((?:[^']|'')*)'[ \t]*(?:#.*)?$/.exec(joined);
    return end ? end[1]!.replace(/''/g, "'") : undefined;
  }
  const plain = joined.replace(/[ \t]+#.*$/, "").trim();
  if (!plain || NON_STRING.test(plain) || /^[[{&*!|>%@`]/.test(plain)) return undefined;
  // `key: value: more` is no YAML: the whole frontmatter is refused.
  if (/:[ \t]/.test(plain) || plain.endsWith(":")) return REFUSED;
  return plain;
}

// -- the spec's Intent ---------------------------------------------------

/** The first paragraph under a spec's Intent heading, its lines joined. */
export function intentParagraph(text: string): string | undefined {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  let i = lines.findIndex((line) => /^#{1,6}[ \t]+Intent[ \t]*#*[ \t]*$/i.test(line));
  if (i < 0) return undefined;
  i++;
  while (i < lines.length && lines[i]!.trim() === "") i++;
  const paragraph: string[] = [];
  while (i < lines.length && lines[i]!.trim() !== "" && !/^#{1,6}(?:[ \t]|$)/.test(lines[i]!)) paragraph.push(lines[i++]!.trim());
  return paragraph.join(" ") || undefined;
}

// -- the license ---------------------------------------------------------

/** The license a root's LICENSE names (cli-23). */
export function detectLicense(text: string | undefined): string {
  const head = (text ?? "").replace(/^﻿/, "").trimStart();
  if (head.startsWith("Apache License")) return "Apache-2.0";
  if (head.startsWith("MIT License")) return "MIT";
  return "Apache-2.0";
}

// -- the project's files -------------------------------------------------

interface SkillSource {
  folder: string;
  id: string;
  description?: string;
  /** Captured bytes and modes, after the release exclusions. */
  dirs: Set<string>;
  files: Map<string, Buffer>;
  executable: Set<string>;
}

function lstatOrNull(path: string): Stats | null {
  try { return lstatSync(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR") return null;
    throw error;
  }
}

function isFile(path: string): boolean {
  try { return statSync(path).isFile(); } catch { return false; }
}

/** A skill folder read whole: only folders and regular files, no link.
 * `label` names it in a refusal: the option and its folder as given, or
 * the agent folder it was found in. */
function readSkill(folder: string, label: string): SkillSource {
  const stat = lstatOrNull(folder);
  if (stat?.isSymbolicLink()) refuse(`${label} is a link — name the skill's own folder`);
  if (!stat?.isDirectory()) refuse(`${label} is not a folder holding a SKILL.md`);
  const captured = captureFolderSync(folder, "skill");
  if (captured.issues.length) {
    const issue = captured.issues[0]!;
    if (issue.rule === "link" || issue.rule === "special") {
      refuse(`${label} holds a ${issue.rule === "link" ? "link" : "special file"} at ${issue.path} — a package holds files only`);
    }
    refuse(`${label}: ${issuesText(captured.issues)} — fix the skill, then retry`);
  }
  const bytes = captured.data.get("SKILL.md");
  if (!bytes) refuse(`${label} holds no SKILL.md`);
  const text = bytes.toString("utf8");
  // A release's readers find the frontmatter from the first byte, so a
  // byte order mark would hide the name from the app and the registry.
  if (text.startsWith("﻿"))
    refuse(`${label}: its SKILL.md begins with a byte order mark, which hides its name — save it as UTF-8 without one`);
  const frontmatter = skillFrontmatter(text);
  if (frontmatter.unreadable)
    refuse(`${label}: its SKILL.md's ${frontmatter.unreadable} holds ": " unquoted, so its name cannot be read — put the value in quotes`);
  if (frontmatter.name === undefined || !isName(frontmatter.name)) {
    const cause = !Object.hasOwn(frontmatter, "name") ? "has no name field"
      : frontmatter.name === undefined ? "needs a text value for name"
      : `name ${JSON.stringify(frontmatter.name)} is not an Agent Skills name`;
    refuse(`${label}: its SKILL.md ${cause} — give it a name of lowercase letters, digits and single hyphens, at most 64 characters`);
  }
  return { folder, id: frontmatter.name, ...(frontmatter.description?.trim() ? { description: frontmatter.description } : {}), dirs: captured.directories, files: captured.data, executable: new Set(captured.files.filter((file) => file.executable).map((file) => file.path)) };
}

/** A path under the root as a reader sees it, `/`-separated. */
function shownAt(root: string, path: string): string {
  return relative(root, path).split(sep).join("/") || ".";
}

/** A skill of the package found in the project by its id (cli-23): a
 * folder of that name in an agent folder of the root that no placement
 * wrote — not listed in that folder's exports manifest — a real folder
 * before a link; null where none stands. */
function findSkill(root: string, id: string): { folder: string; shown: string } | null {
  const found: { folder: string; shown: string; real: boolean }[] = [];
  for (const { folder } of projectFolders()) {
    const path = join(root, ...folder.split("/"), id);
    const stat = lstatOrNull(path);
    if (!stat || !(stat.isDirectory() || stat.isSymbolicLink())) continue;
    if (exportedIn(root, folder).includes(id)) continue;
    found.push({ folder: path, shown: `${folder}/${id}`, real: stat.isDirectory() });
  }
  return found.find((entry) => entry.real) ?? found[0] ?? null;
}

interface SpecSource {
  file: string;
  text: string;
}

/** Find the author's original without following links. A fresh clone
 * can have a placement marker without its record, or an edit can leave
 * the record alone. Neither copy is a refresh source (cli-23). */
function findSpec(root: string, name: string): SpecSource | null {
  const base = join(root, "specs");
  const placed = new Set(Object.values(readPlacedRecord(root)?.specs ?? {}).map((spec) => posix.normalize(spec.path)));
  const walk = (relativeDir: string): SpecSource | null => {
    let entries: string[];
    try { entries = readdirSync(join(base, ...relativeDir.split("/").filter(Boolean))).sort(); } catch { return null; }
    for (const entry of entries) {
      const path = relativeDir ? `${relativeDir}/${entry}` : entry;
      const full = join(base, ...path.split("/"));
      if (lstatOrNull(full)?.isDirectory()) {
        const inner = walk(path);
        if (inner !== null) return inner;
      } else if (entry === `${name}.md` && lstatOrNull(full)?.isFile() && !placed.has(`specs/${path}`)) {
        const text = readFileSync(full, "utf8");
        if (readPlacedMarker(text) === null) return { file: full, text };
      }
    }
    return null;
  };
  return walk("");
}

// -- the packages a citation may name ------------------------------------

/** A manifest standing in a folder, or null where none reads. */
function manifestIn(dir: string | null): ReleaseManifest | null {
  if (dir === null) return null;
  try { return parseManifestText(readFileSync(join(dir, "meta.yaml"), "utf8")).manifest; } catch { return null; }
}

/** The `<org>/<pkg>` names of the folders two levels below the root's
 * `spex-packages/`, in name order. */
function developedNames(root: string): string[] {
  const base = join(root, "spex-packages");
  const entries = (dir: string): string[] => {
    try { return readdirSync(dir).filter((entry) => !entry.startsWith(".") && isDirectory(join(dir, entry))).sort(); } catch { return []; }
  };
  return entries(base).flatMap((org) => entries(join(base, org)).map((pkg) => `${org}/${pkg}`));
}

/**
 * The package whose original spec a specs-relative file is, as building
 * a release's spec asks it (environments-42): the package whose install
 * placed that very file, by the placed specs' record; else, by the
 * file's basename `<pkg>.md`, the one package under development at
 * `spex-packages/<org>/<pkg>/` holding its original spec, or, where two or more
 * do, their claims, which leave the file no package's. Any other file —
 * the project's own, though an installed package's spec shares its
 * basename, or one outside `specs/` — is no package's.
 */
function releaseContext(root: string, selfPath: string): ReleaseContext {
  const placed = new Map<string, string>();
  for (const [name, spec] of Object.entries(readPlacedRecord(root)?.specs ?? {})) placed.set(posix.normalize(spec.path), name);
  // Each basename with the packages claiming it, in name order.
  const byFile = new Map<string, string[]>();
  for (const name of developedNames(root)) {
    const manifest = manifestIn(join(root, "spex-packages", ...name.split("/")));
    if (manifest === null || `${manifest.org}/${manifest.name}` !== name || !lstatOrNull(join(root, "spex-packages", ...name.split("/"), "spec", `${manifest.name}.md`))?.isFile()) continue;
    const file = `${manifest.name}.md`;
    byFile.set(file, [...(byFile.get(file) ?? []), name]);
  }
  const packageOf: ReleaseContext["packageOf"] = (specsPath) => {
    const path = posix.normalize(specsPath);
    if (path === ".." || path.startsWith("../") || posix.isAbsolute(path)) return null;
    const recorded = placed.get(`specs/${path}`);
    if (recorded !== undefined) return recorded;
    const claims = byFile.get(posix.basename(path)) ?? [];
    if (claims.length === 0) return null;
    return claims.length === 1 ? claims[0]! : { claims };
  };
  // Check the spec that supplied the address, once per file. A peer
  // may be unavailable or change independently of this release.
  const items = new Map<string, Set<string> | null>();
  return {
    selfPath, packageOf,
    hasItem(path, { name, anchor }) {
      const id = name.split("/")[1]!;
      const file = placed.has(`specs/${path}`)
        ? join(root, "specs", path)
        : join(root, "spex-packages", name, "spec", `${id}.md`);
      if (!items.has(file)) {
        let text: string | undefined;
        try { if (lstatOrNull(file)?.isFile()) text = readFileSync(file, "utf8"); }
        catch { /* The address still stands without a readable local copy. */ }
        items.set(file, text === undefined ? null : new Set(inspectPackageSpec(id, text).ids));
      }
      return items.get(file)?.has(anchor);
    },
  };
}

/** A warning of the rewrite as a reader reads it (cli-23): the citing
 * item and what it cited, with the packages claiming it alike. */
function warningLine(warning: CitationWarning): string {
  if (warning.kind === "record") return `Warning: ${warning.item} links ${warning.target} — the package keeps its text, not the link`;
  const target = posix.normalize(`specs/${warning.target}`);
  if (warning.missingIn) return `Warning: ${warning.item} cites ${target}, but the local spec of ${warning.missingIn} does not define that item. Kept the address. Check the item ID.`;
  if (warning.claims !== undefined) return `Warning: ${warning.item} cites ${target}, which ${claimants(warning.claims)} claim — left out of the package, its phrase kept`;
  return `Warning: ${warning.item} cites ${target}, a spec of no package — left out of the package, its phrase kept`;
}

/** "a and b both", or "a, b and c all". */
function claimants(names: string[]): string {
  const listed = names.length === 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${listed} ${names.length === 2 ? "both" : "all"}`;
}

// -- the folder ----------------------------------------------------------

/** One piece of the folder this export writes: a path of the release
 * and how to write it at a staged path. */
interface Piece {
  path: string;
  data: Map<string, Buffer>;
  dirs: Set<string>;
  write: (at: string) => void;
}

/** What the folder holds, one line per artifact: where it came from, or
 * why it stands as it was. */
interface Held {
  kind: string;
  id: string;
  note: string;
}

function skillPiece(skill: SkillSource): Piece {
  return {
    path: `skills/${skill.id}`,
    data: skill.files,
    dirs: skill.dirs,
    write: (into) => {
      mkdirSync(into, { recursive: true });
      for (const dir of skill.dirs) mkdirSync(join(into, ...dir.split("/")), { recursive: true });
      for (const [file, bytes] of skill.files) {
        const at = join(into, ...file.split("/"));
        writeFileSync(at, bytes);
        if (skill.executable.has(file)) chmodSync(at, 0o755);
      }
    },
  };
}

function filePiece(path: string, bytes: string | Buffer): Piece {
  return { path, data: new Map([["", Buffer.from(bytes)]]), dirs: new Set(), write: (at) => writeFileSync(at, bytes) };
}

const issuesText = (issues: readonly { path?: string; message: string }[]): string =>
  issues.map((issue) => `${issue.path ? `${issue.path}: ` : ""}${issue.message}`).join("; ");

/** Diagnose the proposed inventory at the files that supplied it. Kept
 * files still belong to the release; lint's repeated definitions of one
 * duplicate describe one problem, wherever that spec came from. */
function exportRefusal(folder: string, name: string, sources: ReadonlyMap<string, string>, issues: Issue[]): Refusal {
  const source = new Map<string, { spec: boolean; problems: Set<string> }>();
  const kept = new Map<string, Issue>();
  for (const issue of issues) {
    const spec = issue.path?.startsWith("spec/") ?? false;
    let message = spec && issue.rule === "package/heading"
      ? `the first heading must be "# ${name}: <Title>"`
      : issue.message.replace(/(?: across specs\/)? \(meta-\d+\)$/, "");
    // A collision names a second inventory path in its explanation.
    // Attribute that path to its source as well as the affected file.
    message = message.replace(/skills\/[a-z0-9]+(?:-[a-z0-9]+)*\//g, (prefix) => {
      const label = sources.get(prefix.slice(0, -1));
      return label ? `${label.replace(/\/$/, "")}/` : prefix;
    });
    const supplied = [...sources].find(([path]) => issue.path === path || issue.path?.startsWith(`${path}/`));
    if (!supplied) {
      kept.set(`${issue.path}\0${message}`, { ...issue, message });
      continue;
    }
    const [path, label] = supplied;
    const at = `${label.replace(/\/$/, "")}${issue.path!.slice(path.length)}`;
    const group = source.get(at) ?? { spec, problems: new Set<string>() };
    group.problems.add(message);
    source.set(at, group);
  }
  const causes = [...source].map(([at, { spec, problems }]) => `${at}: ${[...problems].join("; ")} — fix the ${spec ? "spec" : "skill"}, then retry`);
  if (kept.size) causes.push(releaseRefusal(folder, [...kept.values()]).message);
  return new Refusal(causes.join("\n"));
}

/** Put a staged piece at its place, the one standing there moved aside
 * first and back where the move in fails. */
function swap(from: string, to: string, aside: string): void {
  mkdirSync(dirname(to), { recursive: true });
  const had = lstatOrNull(to) !== null;
  if (had) renameSync(to, aside);
  try { renameSync(from, to); } catch (error) {
    if (had) renameSync(aside, to);
    throw error;
  }
}

/** Install a first export whole, only if the destination is still absent
 * or the same empty directory. */
function placeFirstExport(built: string, destination: string, before: Stats | null, folder: string): void {
  const now = lstatOrNull(destination);
  if (now?.dev !== before?.dev || now?.ino !== before?.ino ||
      (now && (!now.isDirectory() || readdirSync(destination).length > 0))) {
    refuse(`${folder} changed during export — check the folder, then retry`);
  }
  if (now) chmodSync(built, now.mode & 0o7777);
  // POSIX rename can replace an empty directory. Windows needs it
  // removed first. rmdir cannot remove a nonempty one.
  const removeEmpty = now && process.platform === "win32";
  if (removeEmpty) rmdirSync(destination);
  try { renameSync(built, destination); } catch (error) {
    if (removeEmpty && !lstatOrNull(destination)) mkdirSync(destination);
    throw error;
  }
}

/** `spex export` (cli-23): build the folder from the project's files. */
export const exportPackage: Command = async (args) => {
  const cwd = process.cwd();
  const options = parseExport(args);
  const { org, name } = options;
  const pkg = `${org}/${name}`;

  // The environment's root, whose placed specs the spec's citations may
  // name; nothing is requested of it.
  const env = new Environment(cwd);
  const root = env.root;
  const requests = env.readRequests()?.requests ?? null;
  const registry = env.registryOf(requests);

  // The org is a folder, as npm's scopes are, so two orgs' packages of
  // one name stand apart (environments-59, DR-165).
  const packages = join(root, "spex-packages");
  const parent = join(packages, org);
  const destination = join(parent, name);
  const folder = `spex-packages/${org}/${name}`;
  const packagesStat = lstatOrNull(packages);
  if (packagesStat && !packagesStat.isDirectory()) refuse(`spex-packages in ${root} is not a folder — move it aside, then retry`);
  const parentStat = lstatOrNull(parent);
  if (parentStat && !parentStat.isDirectory()) refuse(`spex-packages/${org} in ${root} is not a folder — move it aside, then retry`);
  const destinationStat = lstatOrNull(destination);
  if (destinationStat && !destinationStat.isDirectory()) refuse(`${folder} in ${root} is not a folder — move it aside, then retry`);

  // Capture the authored release without changing its bytes. The final
  // merged inventory below checks support entries as well as main.
  const metaFile = join(destination, "meta.yaml");
  const metaText = destinationStat && lstatOrNull(metaFile)?.isFile() ? readFileSync(metaFile, "utf8") : null;
  let kept: ReleaseManifest | null = null;
  let existing: ReturnType<typeof captureFolderSync> | null = null;
  if (destinationStat && (metaText !== null || readdirSync(destination).length > 0)) {
    if (metaText === null) refuse(`${folder}/meta.yaml is missing or not a regular file — give this folder a format 3 manifest, then retry`);
    const { manifest, issues } = parseManifestText(metaText);
    if (!manifest) throw releaseRefusal(folder, issues);
    const held = `${manifest.org}/${manifest.name}`;
    if (held !== pkg) throw env.releaseNameRefusal("export", requests, pkg, held);
    kept = manifest;
    existing = captureFolderSync(destination, 3);
    if (existing.issues.length) throw releaseRefusal(folder, existing.issues);
  }
  if (kept === null && options.skills.length === 0 && options.spec === undefined) refuse("name at least one skill or spec — --skill <folder> or --spec <file>");

  // The inventory, rather than main, identifies support entries too.
  const entries = new Set<string>();
  if (existing) {
    for (const path of [...existing.directories, ...existing.data.keys()]) {
      const native = /^(skills|playbooks|applets)\/[^/]+(?=\/|$)/.exec(path);
      if (native) entries.add(native[0]);
    }
    if (existing.data.has(`spec/${name}.md`)) entries.add("spec");
  }
  const flagged: SkillSource[] = [];
  const sources = new Map<string, string>();
  for (const argument of options.skills) {
    const skill = readSkill(resolve(cwd, argument), `--skill ${argument}`);
    if (flagged.some((other) => other.id === skill.id)) refuse(`two skills are named ${skill.id} — give each its own name in its SKILL.md`);
    if (entries.has(`playbooks/${skill.id}`)) refuse(`${folder}/ holds a playbook named ${skill.id} already — give the skill its own name in its SKILL.md`);
    flagged.push(skill);
    sources.set(`skills/${skill.id}`, `--skill ${argument}`);
  }

  let spec: SpecSource | null = null;
  if (options.spec !== undefined) {
    const file = resolve(cwd, options.spec);
    if (!isFile(file)) refuse(`--spec ${options.spec} is not a file — give your spec file, ${name}.md under specs/`);
    if (basename(file) !== `${name}.md`) refuse(`the spec file must be named ${name}.md, as its items are ${name}-<N> — rename it or the package`);
    spec = { file, text: readFileSync(file, "utf8") };
  }

  const refreshed: SkillSource[] = [];
  const held: Held[] = [];
  const from = new Map<string, string>();
  for (const entry of entries) {
    if (entry === "spec") {
      if (spec !== null) continue;
      spec = findSpec(root, name);
      if (spec === null) held.push({ kind: "spec", id: name, note: `no original ${name}.md under specs/ — left as it was` });
    } else if (entry.startsWith("skills/")) {
      const id = entry.slice("skills/".length);
      if (flagged.some((skill) => skill.id === id)) continue;
      const found = findSkill(root, id);
      if (found === null) {
        held.push({ kind: "skill", id, note: `not found in ${projectFolders().map((entry) => entry.folder).join(" or ")} — left as it was` });
        continue;
      }
      const label = `the skill ${id} in ${found.shown}`;
      const skill = readSkill(found.folder, label);
      if (skill.id !== id) refuse(`${label}: its SKILL.md names ${skill.id} — restore the name ${id}, or rename the folder to ${skill.id} and export that folder with --skill`);
      refreshed.push(skill);
      from.set(`skill:${id}`, `${found.shown}/`);
      sources.set(`skills/${id}`, label);
    } else {
      const [kind, id] = entry.split("/");
      held.push({ kind: kind === "playbooks" ? "playbook" : "applet", id: id!, note: "left as it is" });
    }
  }

  if (spec !== null) {
    from.set(`spec:${name}`, shownAt(root, spec.file));
    sources.set(`spec/${name}.md`, options.spec !== undefined ? `--spec ${options.spec}` : `the spec ${shownAt(root, spec.file)}`);
  }
  for (const skill of flagged) from.set(`skill:${skill.id}`, `${shownAt(root, skill.folder)}/`);

  let description: string | undefined;
  let license: string | undefined;
  let licenseText: Buffer | undefined;
  if (kept === null) {
    description = options.description
      ?? flagged[0]?.description
      ?? (spec !== null ? intentParagraph(spec.text) : undefined);
    const licenseFile = join(root, "LICENSE");
    if (isFile(licenseFile)) licenseText = readFileSync(licenseFile);
    license = options.license ?? detectLicense(licenseText?.toString("utf8"));
  }

  let warnings: CitationWarning[] = [];
  let releaseSpec: string | null = null;
  if (spec !== null) {
    const selfPath = relative(join(root, "specs"), spec.file).split(sep).join("/");
    const rewritten = rewriteForRelease(spec.text, releaseContext(root, selfPath));
    releaseSpec = rewritten.text.replace(/\r\n/g, "\n");
    warnings = rewritten.warnings;
  }

  const supplied = options.entries.map((entry) => entry === "spec" ? "spec" : `skills/${flagged[entry]!.id}`);
  const added = supplied.filter((entry) => !entries.has(entry));
  const pieces: Piece[] = [
    ...[...flagged, ...refreshed].map(skillPiece),
    ...(releaseSpec !== null ? [filePiece(`spec/${name}.md`, releaseSpec)] : []),
  ];
  let manifest: ReleaseManifest;
  if (kept === null) {
    manifest = {
      format: 3, org, name, version: "0.1.0", description, license: license!, dependencies: {}, main: supplied,
      ...(options.language !== undefined ? { language: options.language } : {}),
    };
    if (description) pieces.push(filePiece("README.md", `# ${pkg}\n\n${description}\n`));
    if (licenseText) pieces.push(filePiece("LICENSE", licenseText));
    pieces.push(filePiece("meta.yaml", serializeManifest(manifest)));
  } else {
    manifest = kept;
    if (added.length > 0) {
      // Edit only the public list and the language of a newly added
      // original. YAML comments, extensions and all other fields stay.
      const doc = parseDocument(metaText!);
      for (const entry of added) doc.addIn(["main"], entry);
      if (added.includes("spec") && options.language !== undefined) doc.set("language", options.language);
      pieces.push(filePiece("meta.yaml", doc.toString({ lineWidth: 0 })));
    }
  }

  // Validate in memory, before even a staging directory is made. A
  // refreshed native directory replaces its old tree; translations and
  // other authored entries remain in the proposed inventory.
  const data = new Map(existing?.data ?? []);
  const directories = new Set(existing?.directories ?? []);
  for (const piece of pieces) {
    for (const path of data.keys()) if (path === piece.path || path.startsWith(`${piece.path}/`)) data.delete(path);
    for (const path of directories) if (path === piece.path || path.startsWith(`${piece.path}/`)) directories.delete(path);
    for (const [path, bytes] of piece.data) data.set(path ? `${piece.path}/${path}` : piece.path, bytes);
    for (const dir of piece.dirs) directories.add(`${piece.path}/${dir}`);
    if (piece.dirs.size || piece.path.startsWith("skills/")) directories.add(piece.path);
  }
  try { manifest = validateRelease(data, pkg, directories); }
  catch (error) {
    if (!(error instanceof FormatError)) throw error;
    throw exportRefusal(folder, name, sources, error.issues);
  }
  // A description cannot repair a malformed spec. Check the release first.
  if (kept === null && !description?.trim()) refuse("no description in the first skill's SKILL.md or under the spec's Intent heading — pass --description <text>");

  // Everything is staged beside the folder: a first export's folder is
  // renamed into place whole; a later one's pieces are swapped in one by
  // one, so a session working in the folder keeps it.
  if (pieces.length > 0) {
    const madePackages = !packagesStat;
    const madeParent = !parentStat;
    mkdirSync(parent, { recursive: true });
    // Made as any folder is, not owner-only as a temporary one.
    const staging = join(parent, `.${name}.export-${randomBytes(6).toString("hex")}`);
    mkdirSync(staging);
    try {
      const built = join(staging, "release");
      mkdirSync(built);
      for (const piece of pieces) {
        const at = join(built, ...piece.path.split("/"));
        mkdirSync(dirname(at), { recursive: true });
        piece.write(at);
      }
      if (kept === null) placeFirstExport(built, destination, destinationStat, folder);
      else for (const [index, piece] of pieces.entries()) swap(join(built, ...piece.path.split("/")), join(destination, ...piece.path.split("/")), join(staging, `aside-${index}`));
    } catch (error) {
      rmSync(staging, { recursive: true, force: true });
      if (madeParent) { try { rmdirSync(parent); } catch { /* holds something else now */ } }
      if (madePackages) { try { rmdirSync(packages); } catch { /* holds something else now */ } }
      throw error;
    }
    rmSync(staging, { recursive: true, force: true });
  }

  console.log(`Publishing rights for ${org} are not checked — use a name you can claim at ${registry.origin}/account/orgs?scope=registry`);

  for (const warning of warnings) process.stderr.write(`${warningLine(warning)}\n`);
  if (kept !== null && (options.description !== undefined || options.license !== undefined)) {
    console.log("meta.yaml stays as you left it — edit its description and license there");
  }
  if (options.language !== undefined && entries.has("spec")) {
    console.log(manifest.language === undefined
      ? `meta.yaml keeps the original spec untagged — add language: ${options.language} there to label it`
      : `meta.yaml keeps language: ${manifest.language} — edit language there to change the original spec's tag`);
  }
  // What the folder holds, each artifact with where it came from or why
  // it stands as it was, then the next steps (cli-23).
  const notes = new Map(held.map((entry) => [`${entry.kind}:${entry.id}`, entry.note]));
  const finalEntries = [...new Set([...entries, ...supplied])];
  const rows = finalEntries.map((entry) => {
    const [kind, id] = entry === "spec" ? ["spec", name] : entry.split("/");
    const singular = kind === "skills" ? "skill" : kind === "playbooks" ? "playbook" : kind === "applets" ? "applet" : kind!;
    const key = `${singular}:${id}`;
    return [`${singular} ${id}`, from.has(key) ? `from ${from.get(key)}` : notes.get(key) ?? "left as it is"];
  });
  const requested = requestedPath(requests, pkg);
  console.log([
    `Exported ${pkg} ${manifest.version} to ${folder}/`,
    ...table(rows),
    "Next:",
    ...(requested !== undefined && actualPath(resolve(root, requested)) !== actualPath(destination)
      ? [`  To publish this export, change the path for ${pkg} in spex.yaml from ${requested} to ${folder}`]
      : []),
    `  spex publish ${pkg} --dry-run`,
    `  spex publish ${pkg}`,
  ].join("\n"));
};
