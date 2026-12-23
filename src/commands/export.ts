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
import { isDeepStrictEqual } from "node:util";
import type { Nodes } from "mdast";
import { parseDocument } from "yaml";

import {
  FormatError,
  isLanguageTag,
  packageNameRefusal,
  parseAddress,
  parseManifestText,
  PLACED_MARK,
  publicEntries,
  readPlacedMarker,
  readPlacedRecord,
  requestsDigest,
  rewriteForRelease,
  serializeManifest,
  type CitationWarning,
  type Issue,
  type ReleaseContext,
  type ReleaseManifest,
} from "../lib/environment/index.js";
import { byPath, captureFolderSync } from "../lib/environment/capture.js";
import { skillFrontmatter } from "../lib/environment/format.js";
import { validateRelease } from "../lib/environment/release.js";
import { inspectPackageSpec } from "../lint.js";
import { markdownText, parseMarkdown, plainHeadingText } from "../markdown.js";
import { actualPath, Environment, isDirectory, releaseRefusal, requestedPath, skillDescriptionWarnings, type ReadRequests } from "./environment.js";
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

// -- the spec's Intent ---------------------------------------------------

/** Use visible text in the package list. Link destinations are relative
 * to the author's tree and have no meaning in the registry. */
function descriptionText(node: Nodes): string {
  if (node.type === "text" || node.type === "inlineCode" || node.type === "code") return node.value;
  if (node.type === "image" || node.type === "imageReference") return node.alt ?? "";
  if (node.type === "break") return " ";
  if ("children" in node) return node.children.map(descriptionText).join(node.type === "list" || node.type === "blockquote" ? " " : "");
  return "";
}

export function intentParagraph(text: string): string | undefined {
  const source = markdownText(text);
  const { children } = parseMarkdown(source);
  const index = children.findIndex((node) =>
    node.type === "heading" && /^(?:Intent|意图)$/i.test(plainHeadingText(source, node).trim()));
  if (index < 0) return undefined;
  for (const block of children.slice(index + 1)) {
    if (block.type === "heading") break;
    const plain = descriptionText(block).replace(/\s+/g, " ").trim();
    if (plain) return plain;
  }
  return undefined;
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
  path: string;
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
  if (frontmatter.problem)
    refuse(`${label.replace(/\/$/, "")}/SKILL.md: ${frontmatter.problem} — fix the skill, then retry`);
  if (frontmatter.name === undefined || !isName(frontmatter.name)) {
    const cause = !Object.hasOwn(frontmatter, "name") ? "has no name field"
      : frontmatter.name === undefined ? "needs a text value for name"
      : `name ${JSON.stringify(frontmatter.name)} is not an Agent Skills name`;
    refuse(`${label}: its SKILL.md ${cause} — give it a name of lowercase letters, digits and single hyphens, at most 64 characters`);
  }
  // Only export omits the root marker. Capture still checks for links
  // and special files, and nested files of this name are ordinary data.
  captured.data.delete(PLACED_MARK);
  const executable = new Set(captured.files.filter((file) => file.executable && file.path !== PLACED_MARK).map((file) => file.path));
  return {
    path: folder, id: frontmatter.name,
    ...(frontmatter.description?.trim() ? { description: frontmatter.description } : {}),
    dirs: captured.directories, files: captured.data, executable,
  };
}

/** A path under the root as a reader sees it, `/`-separated. */
function shownAt(root: string, path: string): string {
  return relative(root, path).split(sep).join("/") || ".";
}

/** Repeated copies are interchangeable only if choosing either has the
 * same effect on the release and its citation diagnostics (cli-23). */
function chooseOriginal<T extends { path: string }>(
  root: string, candidates: T[], flag: string, equivalent: (a: T, b: T) => boolean,
): T | null {
  const [first, ...rest] = candidates;
  if (!first) return null;
  if (rest.some((other) => !equivalent(first, other))) {
    const paths = candidates.map(({ path }) => shownAt(root, path));
    refuse(`different sources for ${basename(first.path)}: ${paths.join(", ")} — choose one with ${flag}`);
  }
  return first;
}

function findSkill(root: string, id: string): SkillSource | null {
  const candidates: SkillSource[] = [];
  folders: for (const { folder } of projectFolders()) {
    let path = root;
    for (const part of [...folder.split("/"), id]) {
      path = join(path, part);
      if (!lstatOrNull(path)?.isDirectory()) continue folders;
    }
    if (exportedIn(root, folder).includes(id)) continue;
    const label = `the skill ${id} in ${folder}/${id}`;
    const skill = readSkill(path, label);
    if (skill.id !== id) refuse(`${label}: its SKILL.md names ${skill.id} — restore the name ${id}, or rename the folder to ${skill.id} and export that folder with --skill`);
    candidates.push(skill);
  }
  return chooseOriginal(root, candidates, "--skill <folder>", (a, b) =>
    isDeepStrictEqual(a.files, b.files) && isDeepStrictEqual(a.executable, b.executable));
}

function placementWarning(label: string, owner?: string): string {
  return `Warning: ${label} is a copy Spex placed${owner ? ` from ${owner}` : ""} — use the author's original if available`;
}

/** The agent manifest records folder names, not package names. Only a
 * matching lock can attribute an alias to its provider. */
function skillOwner(env: Environment, input: ReadRequests | null, id: string): string | undefined {
  if (!input) return;
  let lock;
  try { lock = env.readLock()?.lock; }
  catch { return; } // Export does not require a readable lock.
  if (!lock || lock.requests !== requestsDigest(input.text)) return;
  const owners = Object.keys(lock.packages).filter((name) =>
    publicEntries(name, lock.packages[name]!.main, input.requests.packages[name]?.alias)
      .some((entry) => entry.path !== "spec" && entry.exportedName === id));
  return owners.length === 1 ? owners[0] : undefined;
}

interface SpecSource {
  path: string;
  text: string;
  release: ReturnType<typeof rewriteForRelease>;
}

/** A fresh clone can have a marker alone, or an edit can leave only the
 * record. Either identifies a placement, even for this package itself. */
function findSpec(root: string, { org, name, spec: argument }: ExportOptions, warnings: string[]): SpecSource | null {
  const placed = new Map<string, string>();
  for (const [pkg, spec] of Object.entries(readPlacedRecord(root)?.specs ?? {})) placed.set(posix.normalize(spec.path), pkg);
  const base = join(root, "specs");
  const candidates: { path: string; text: string }[] = [];
  const consider = (path: string) => {
    const recorded = placed.get(shownAt(root, path));
    if (recorded && argument === undefined) return;
    const text = readFileSync(path, "utf8");
    const owner = readPlacedMarker(text)?.name ?? recorded;
    if (owner) {
      if (argument === undefined) return;
      warnings.push(placementWarning(`--spec ${argument}`, owner));
    }
    candidates.push({ path, text });
  };
  if (argument !== undefined) {
    const file = resolve(argument);
    if (!isFile(file)) refuse(`--spec ${argument} is not a file — give your spec file, ${name}.md under specs/`);
    if (basename(file) !== `${name}.md`) {
      const own = basename(file, ".md");
      const matches = isName(own) && basename(file) === `${own}.md`
        && !inspectPackageSpec(own, readFileSync(file, "utf8")).findings.some(({ severity }) => severity === "error");
      const suggestion = matches ? `use spex export ${org}/${own} --spec ${argument}, or ` : "";
      refuse(`--spec ${argument}: for ${org}/${name} the spec file must be named ${name}.md — ${suggestion}align the filename, "# ${name}: <Title>" heading and ${name}-<N> item IDs`);
    }
    consider(file);
  } else {
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir).sort()) {
        const path = join(dir, entry);
        const stat = lstatOrNull(path);
        if (stat?.isDirectory()) walk(path);
        else if (entry === `${name}.md` && stat?.isFile()) consider(path);
      }
    };
    if (lstatOrNull(base)?.isDirectory()) walk(base);
  }
  if (!candidates.length) return null;
  // Identical relative links can resolve differently in two folders.
  const context = releaseContext(root, placed);
  const specs = candidates.map(({ path, text }) => ({
    path, text, release: rewriteForRelease(text, { ...context, selfPath: shownAt(base, path) }),
  }));
  return chooseOriginal(root, specs, "--spec <file>", (a, b) => a.text === b.text && isDeepStrictEqual(a.release, b.release));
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
function releaseContext(root: string, placed: ReadonlyMap<string, string>): Omit<ReleaseContext, "selfPath"> {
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
    packageOf,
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
  if (kept.size) causes.push(releaseRefusal(folder, [...kept.values()], sources.get(`spec/${name}.md`)).message);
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

/** Refuse a refresh whose folder no longer holds what was read, right
 * before its pieces are swapped in (cli-23). */
function checkUnchanged(destination: string, folder: string, read: ReturnType<typeof captureFolderSync>): void {
  let now: ReturnType<typeof captureFolderSync>;
  try { now = captureFolderSync(destination, 3); }
  catch { refuse(`${folder} changed meanwhile — retry`); }
  const entries = ({ files, directories, issues }: typeof now) => new Map([
    ...[...directories].map((path) => [path, "folder"] as const),
    ...files.map(({ path, sha256, executable }) => [path, `${sha256} ${executable}`] as const),
    ...issues.map(({ path, rule }) => [path!, rule] as const),
  ]);
  const before = entries(read);
  const after = entries(now);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path)).sort(byPath)[0];
  if (changed !== undefined) refuse(`${folder}/${changed} changed meanwhile — retry`);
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
  const input = env.readRequests();
  const requests = input?.requests ?? null;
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
    if (existing.data.get("meta.yaml")?.toString("utf8") !== metaText) refuse(`${folder}/meta.yaml changed meanwhile — retry`);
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
  const skillPaths = new Map<string, string>();
  const warnings: string[] = [];
  const sources = new Map<string, string>();
  for (const argument of options.skills) {
    const path = resolve(cwd, argument);
    const label = `--skill ${argument}`;
    const real = actualPath(path);
    const repeated = skillPaths.get(real);
    if (repeated) refuse(`${repeated} and ${label} give the same folder twice — give it once`);
    skillPaths.set(real, label);
    const skill = readSkill(path, label);
    const other = sources.get(`skills/${skill.id}`);
    if (other) refuse(`two skills are named ${skill.id}: ${other} and ${label} — give each its own name in its SKILL.md`);
    if (entries.has(`playbooks/${skill.id}`)) refuse(`${folder}/ holds a playbook named ${skill.id} already — give the skill its own name in its SKILL.md`);
    const agent = projectFolders().find(({ folder }) => actualPath(join(root, folder)) === dirname(real));
    if (agent && exportedIn(root, agent.folder).includes(basename(real))) {
      warnings.push(placementWarning(label, skillOwner(env, input, basename(real))));
    }
    flagged.push(skill);
    sources.set(`skills/${skill.id}`, label);
  }

  const spec = options.spec !== undefined || entries.has("spec") ? findSpec(root, options, warnings) : null;

  const refreshed: SkillSource[] = [];
  const held: Held[] = [];
  const from = new Map<string, string>();
  for (const entry of entries) {
    if (entry === "spec") {
      if (spec === null) held.push({ kind: "spec", id: name, note: `no original ${name}.md under specs/ — left as it was` });
    } else if (entry.startsWith("skills/")) {
      const id = entry.slice("skills/".length);
      if (sources.has(entry)) continue;
      const skill = findSkill(root, id);
      if (skill === null) {
        held.push({ kind: "skill", id, note: `not found in ${projectFolders().map((entry) => entry.folder).join(" or ")} — left as it was` });
        continue;
      }
      const shown = shownAt(root, skill.path);
      refreshed.push(skill);
      from.set(`skill:${id}`, `${shown}/`);
      sources.set(`skills/${id}`, `the skill ${id} in ${shown}`);
    } else {
      const [kind, id] = entry.split("/");
      held.push({ kind: kind === "playbooks" ? "playbook" : "applet", id: id!, note: "left as it is" });
    }
  }

  if (spec !== null) {
    from.set(`spec:${name}`, shownAt(root, spec.path));
    sources.set(`spec/${name}.md`, options.spec !== undefined ? `--spec ${options.spec}` : `the spec ${shownAt(root, spec.path)}`);
    warnings.push(...spec.release.warnings.map(warningLine));
  }
  for (const skill of flagged) from.set(`skill:${skill.id}`, `${shownAt(root, skill.path)}/`);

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

  const supplied = options.entries.map((entry) => entry === "spec" ? "spec" : `skills/${flagged[entry]!.id}`);
  const added = supplied.filter((entry) => !entries.has(entry));
  const pieces: Piece[] = [
    ...[...flagged, ...refreshed].map(skillPiece),
    ...(spec !== null ? [filePiece(`spec/${name}.md`, spec.release.text.replace(/\r\n/g, "\n"))] : []),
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
  try { manifest = validateRelease(data, pkg, directories, [], false, true); }
  catch (error) {
    if (!(error instanceof FormatError)) throw error;
    throw exportRefusal(folder, name, sources, error.issues);
  }
  // A description cannot repair a malformed spec. Check the release first.
  const skillWarnings = skillDescriptionWarnings(folder, data, sources);
  if (kept === null && !description?.trim()) {
    refuse(["no package description in the first skill's SKILL.md or under the spec's Intent heading — pass --description <text>", ...skillWarnings].join("\n"));
  }
  warnings.push(...skillWarnings);
  if (spec) {
    const cited = new Set<string>();
    for (const link of inspectPackageSpec(name, spec.release.text).links) {
      if (link.kind !== "link" || !link.enclosed) continue;
      const target = parseAddress(link.url)?.name;
      if (target && target !== pkg && !manifest.dependencies[target]) cited.add(target);
    }
    for (const target of cited) {
      warnings.push(`Warning: ${pkg} cites ${target}. Citations do not install packages. If consumers need ${target}, add it under dependencies in ${folder}/meta.yaml.`);
    }
  }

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
      else {
        checkUnchanged(destination, folder, existing!);
        for (const [index, piece] of pieces.entries()) swap(join(built, ...piece.path.split("/")), join(destination, ...piece.path.split("/")), join(staging, `aside-${index}`));
      }
    } catch (error) {
      rmSync(staging, { recursive: true, force: true });
      if (madeParent) { try { rmdirSync(parent); } catch { /* holds something else now */ } }
      if (madePackages) { try { rmdirSync(packages); } catch { /* holds something else now */ } }
      throw error;
    }
    rmSync(staging, { recursive: true, force: true });
  }

  console.log(`Publishing rights for ${org} are not checked — use a name you can claim at ${registry.origin}/account/orgs?scope=registry`);

  for (const warning of warnings) process.stderr.write(`${warning}\n`);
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
    ...(kept !== null ? [`  If ${manifest.version} is already published, raise version in ${folder}/meta.yaml before publishing again.`] : []),
    `  spex publish ${pkg} --dry-run`,
    `  spex publish ${pkg}`,
  ].join("\n"));
};
