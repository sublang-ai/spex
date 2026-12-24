// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Exports (environments-6, environments-8, environments-64, environments-16, environments-30, environments-41, DR-104, DR-124, DR-174). Only what a release provides is
// placed, a support artifact installed and placed nowhere: each provided
// skill is copied — its `name` rewritten where aliased — and one skill
// is generated per provided playbook, into `<root>/.spex/skills/<name>/`;
// those are mirrored into the folder where each agent Spex drives reads
// project-level skills in the working folder, kept out of Git there by
// its `.git/info/exclude`, and, for the global environment, into the user-level
// folders of the agents this device has. A playbook's skill goes only
// where the table lets it. A manifest beside them records what Spex
// wrote, so a re-export removes only its own and a skill the reader put
// there stays, the export reporting each name such a skill kept out; an
// unchanged skill is left as it is, and a changed one is swapped in
// whole.
// A provided spec stands in a project's `specs/packages/<pkg>.md`,
// derived from the release's file — the marker line naming its package
// and version, a blank line, then the file with its citations rewritten
// for the tree — whenever the set of placed specs changes, its version
// and its bytes' hash kept in the install record at `.spex/placed.json`,
// and the file left for the reader to commit: a copy holding the
// derivation is the package's, record or no record; one holding the
// bytes recorded follows its release; one edited since, its marker line
// or one the record names at its path, stands as the reader's; one
// whose package no longer places it leaves unless edited; and a file of
// its basename anywhere under `specs/` that is none of these blocks it.
// A project not scaffolded yet, its root holding no `specs/`, places no
// spec and reports it; the global records repository, which is no project, has
// a generated skill hold the spec file instead.
// Playbooks go to the launcher as module locations at launch, bound to
// the environment whose lock exported them.

import { randomUUID } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  type Stats,
} from "node:fs";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import { parseDocument, stringify as stringifyYaml } from "yaml";

import { assertReadable, assertReplaceable, readVersioned, sha256, VersionConflictError, writeVersionedBytes, writeWorkingBytes, wrongEntry, WrongEntryError } from "../files.js";
import { AGENT_FOLDERS } from "./agent-folders.js";
import { rewriteForTree } from "./citations.js";
import { isSkillName } from "./format.js";
import { SPEX_DIR, skillsDir as generatedSkillsDir } from "./layout.js";
import { missingPathSources, withInstalledTree } from "./install-record.js";
import { currentPackages, readInputs, requireCurrentPackages, type CurrentPackages, type CurrentRelease } from "./current.js";
import { playbookModuleCandidates } from "./release.js";
import { isPathSource, resolutionVersion, type Lock, type Resolution, type SourceLock, type Staleness } from "./lock.js";
import type { Requests } from "./requests.js";
import { checkRequirements, localManifest } from "./requirements.js";
import type { ContentStore } from "./store.js";
import { placedMarker, readPlacedMarker } from "./marker.js";
import { PLACED_RECORD, parsePlacedRecord, placedRecordPath, placedSpecPath, serializePlacedRecord, writePlacedRecord, type PlacedSpec } from "./placed-record.js";

export { packageRoot } from "./current.js";
export { placedSpecPath } from "./placed-record.js";
export { playbookModuleCandidates } from "./release.js";

/** The built-in spec package's name. */
export const BUILTIN_PACKAGE_NAME = "sublang/playbooks";

/** The manifest an export leaves in each agent folder it writes. */
export const EXPORTS_MANIFEST = ".spex-exports.json";

/** The file a mirror writes in each skill folder it places, beside the
 * skill's files: a later mirror takes a folder as its own only while
 * the file stands in it, so a folder the reader put where a skill was
 * placed stays the reader's (environments-76, environments-78). */
export const PLACED_MARK = ".spex-placed";
const PLACED_MARK_TEXT = "Placed by Spex: each install writes this skill folder again. A folder you put here in its place is yours, and Spex leaves it as it is.\n";

/** A managed block of a working folder's `info/exclude`: the exports,
 * the engine links a compile provisions, or the history a compile
 * leaves (environments-104). */
export type ExcludeBlock = "exports" | "engine links" | "compiler history";

const EXCLUDE_BEGIN = "# >>> spex ";
const excludeBegin = (block: string): string => `${EXCLUDE_BEGIN}${block} (managed by Spex; do not edit)`;
const excludeEnd = (block: string): string => `# <<< spex ${block}`;

export interface ExportOptions {
  /** The environment's root (environments-26): its `.spex/` holds the
   * installed files and receives the generated skills. */
  root: string;
  lock: Lock;
  /** The working folder exported to; null exports nowhere but the
   * root's `.spex/` and the user's home. */
  workingFolder: string | null;
  /** The folder a path source's path is relative to (environments-2):
   * the global records repository; the working folder where omitted. */
  pathRoot?: string | null;
  /** The user's home when exporting the global environment; otherwise null. */
  userHome: string | null;
  /** The agents this device has: only their user-level folders are
   * written, while every project-level folder is (environments-16). */
  agents: string[];
  /** The rename a mirror swaps a changed skill in with; the file
   * system's, unless a test injects a failure (environments-30). */
  rename?: (from: string, to: string) => void;
}

/** Where a provided spec stands under a project's `specs/`
 * (environments-41, environments-64): placed at its path; edited there,
 * the package's copy by its marker line or the record, so left as the
 * reader's — as is an edited copy its package no longer places, the
 * project's own now; blocked by a file of its basename under `specs/`
 * that is neither the derivation nor the package's copy; waiting for
 * `specs/` where the root holds none; or, on inspection only, pending
 * placement where the destination is empty. */
export type SpecState = "placed" | "edited" | "blocked" | "no-specs" | "pending";

export interface SpecPlacement {
  /** The spec package, `<org>/<pkg>`. */
  name: string;
  /** Its path from the root, `specs/packages/<pkg>.md`. */
  path: string;
  state: SpecState;
  /** For a blocked placement, the actual obstacle or the package
   * claiming the shared destination (environments-41). */
  blockedBy?: { path: string; provider?: string;
    /** `path` is a link leading out of the project (environments-99). */
    outside?: true };
  /** Present only for a placed copy matching the current text. */
  choice?: SpecChoice;
  /** Each package the placed copy's links wait for, with their count,
   * in name order (environments-41). */
  waiting: { name: string; count: number }[];
  /** For an edited copy, the release's version where its marker line
   * names another: the newer release waiting under `.spex/`
   * (environments-41). */
  waitingVersion?: string;
}

export interface ExportReport {
  /** Whether placement changed any project or agent files. */
  changed: boolean;
  /** Every exported skill name, as it stands in `<root>/.spex/skills/`. */
  skills: string[];
  /** Each agent folder written, with the agents that read it. */
  folders: { agents: string[]; level: "project" | "user"; dir: string }[];
  /** Skill folders an earlier export wrote and this one removed. */
  removed: string[];
  /** Actual writes and removals under the names in the agent table. */
  skillChanges?: { name: string; folder: string; action: "placed" | "removed" }[];
  /** Exports left out of an agent folder because a folder the reader
   * placed there has the name: the folder as the agent table names it,
   * once under each name where a link makes two folders one. */
  skipped: { name: string; folder: string }[];
  /** Each link of the project that leads out of it where a skill would
   * be placed or an earlier placement's record stands, or where the LF
   * rules would be kept: left alone with what it leads to, by its path
   * from the root (environments-99). A spec reports its own. */
  outside: string[];
  /** Spec packages an exported artifact of which is not here: not
   * installed, or a path source missing where its path resolves. */
  missing: string[];
  /** Each provided spec of a project's root with where it stands
   * (environments-41), by the whole `<org>/<pkg>` name as the lock
   * lists its packages; none where the root is no working folder, as
   * the global records repository. */
  specs: SpecPlacement[];
  /** Project spec paths actually written on this placement (environments-92). */
  writtenSpecs: string[];
  /** Public spec text chosen per package, including global spec skills. */
  specLanguages: Record<string, string>;
}

/** Copy the native skill from the release inventory. A working tree
 * can have local files beside the captured ones (environments-1). */
function copySkill(release: CurrentRelease, path: string, target: string): void {
  for (const file of release.paths) {
    if (!file.startsWith(`${path}/`)) continue;
    const from = join(release.dir, file);
    const to = join(target, file.slice(path.length + 1));
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    chmodSync(to, lstatSync(from).mode & 0o100 ? 0o755 : 0o644);
  }
}

/** Mirror a generated skill folder, writable, leaving links out. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).sort()) {
    const source = join(from, name);
    const target = join(to, name);
    const stat = lstatSync(source);
    if (stat.isDirectory()) {
      copyTree(source, target);
    } else if (stat.isFile()) {
      copyFileSync(source, target);
      chmodSync(target, stat.mode & 0o100 ? 0o755 : 0o644);
    }
  }
}

/** A `name` as a YAML string, whatever YAML would read it as bare:
 * four agents read a skill by it (environments-8, environments-16). */
function yamlName(name: string): string {
  return `name: ${stringifyYaml(name, { lineWidth: 0 }).trimEnd()}`;
}

/** Rewrite the `name` of a SKILL.md's frontmatter (Agent Skills: the
 * name matches the folder). */
export function rewriteSkillName(text: string, name: string): string {
  const match = /^(---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/.exec(text);
  if (!match) return `---\n${yamlName(name)}\n---\n\n${text}`;
  const front = match[2]!;
  const line = /^name[ \t]*:.*$/m;
  let rewritten: string;
  if (line.test(front)) rewritten = front.replace(line, yamlName(name));
  else {
    const doc = parseDocument(front);
    doc.set("name", name);
    rewritten = doc.toString().replace(/\n$/, "");
  }
  return `${match[1]}${rewritten}${match[3]}${text.slice(match[0].length)}`;
}

/** The SKILL.md generated for an exported playbook (environments-16):
 * for an agent a person runs in the working folder, never for a player
 * Spex launches there, which sees the same skills. The description
 * leaves the version to the body, so its bounded names keep it within
 * the Agent Skills limit. */
export function playbookSkill(options: { name: string; id: string; packageName: string; version: string }): string {
  const { name, id, packageName, version } = options;
  const native = name === id ? "" : ` (native id \`${id}\`)`;
  return [
    "---",
    yamlName(name),
    `description: Starts the ${id} playbook of ${packageName} through Spex in this working folder. Not for an agent already playing a role in this or any playbook; that agent does the step it was given.`,
    "---",
    "",
    `Run the playbook \`${name}\`${native} of the spec package \`${packageName}\`, version \`${version}\`, through Spex in this working folder: start the playbook's command in a Spex session of this working folder.`,
    "",
    "If you are already inside a Spex session as a player of a playbook, given a role and a step, this skill does not apply: do the step you were given.",
    "",
  ].join("\n");
}

/** The Agent Skills limits on a name and a description
 * (https://agentskills.io/specification). */
const SKILL_NAME_MAX = 64;
const SKILL_DESCRIPTION_MAX = 1024;

/** The name a spec package's spec is exported under where no alias
 * names it (environments-6): `<org>-<pkg>`, or `<pkg>` where that is
 * longer than an Agent Skills name may be. */
export function specExportName(packageName: string): string {
  const joined = packageName.replace("/", "-");
  return joined.length <= SKILL_NAME_MAX ? joined : packageName.slice(packageName.indexOf("/") + 1);
}

/** Public names are derived from paths and requests, never stored in a
 * lock. Applets are addressed by package and path, outside this namespace. */
export function publicEntries(name: string, main: string[], alias?: Record<string, string>) {
  return main.filter((path) => !path.startsWith("applets/")).map((path) => {
    const id = path === "spec" ? name.split("/")[1]! : path.split("/")[1]!;
    const exportedName = alias?.[path] ?? (path === "spec" ? specExportName(name) : id);
    return { path, id, exportedName };
  });
}

/** The SKILL.md generated for an exported spec (environments-16): what
 * spec package it is, and the spec file beside it. */
export function specSkill(options: { name: string; packageName: string; version: string; description?: string | undefined; file: string }): string {
  const { name, packageName, version, file } = options;
  const [org, pkg] = packageName.split("/") as [string, string];
  const about = (options.description ?? "").replace(/\s+/g, " ").trim();
  const lead = `The spec of ${packageName} ${version}`;
  const tail = `. Read ${file} beside this skill.`;
  // The manifest's description, cut to fit the description's limit.
  let summary = Array.from(about.replace(/[.。]+$/, ""));
  const room = SKILL_DESCRIPTION_MAX - lead.length - tail.length - 2;
  if (summary.length > room) summary = [...Array.from(summary.slice(0, room - 1).join("").trimEnd()), "…"];
  const description = summary.length > 0 ? `${lead}: ${summary.join("")}${tail}` : `${lead}${tail}`;
  return [
    "---",
    stringifyYaml({ name, description }, { lineWidth: 0 }).trimEnd(),
    "---",
    "",
    `The spec package \`${packageName}\` — org \`${org}\`, name \`${pkg}\`, version \`${version}\`${about ? `: ${about}` : "."}`,
    "",
    `Its spec is \`${file}\` beside this file: read it whole when a request names the spec package or works from it. Each of its items states one requirement, cited by its id.`,
    "",
  ].join("\n");
}

/** An agent folder's manifest: the skills the last mirror there wrote,
 * and whether that mirror marked each folder it wrote (format 2); one
 * written before folders were marked names its folders alone. A clone
 * can hold a manifest no mirror wrote, so a name counts only where it is
 * an Agent Skills name, as each a mirror places is: a path would lead a
 * removal out of the agent folder (environments-99). */
interface ExportsRecord { names: string[]; marked: boolean; text?: string }

function readExportsManifest(dir: string): ExportsRecord {
  const file = join(dir, EXPORTS_MANIFEST);
  try {
    if (!statSync(file).isFile()) return { names: [], marked: true };
    const text = readFileSync(file, "utf8");
    const value = JSON.parse(text) as { format?: unknown; skills?: unknown };
    const names = Array.isArray(value.skills) ? value.skills.filter(isSkillName) : [];
    const record: ExportsRecord = { names, marked: value.format !== 1 };
    if ((value.format === 1 || value.format === 2) && Array.isArray(value.skills)) record.text = text;
    return record;
  } catch {
    return { names: [], marked: true };
  }
}

/** Whether a skill folder of an agent folder is one a mirror placed
 * (environments-78): named by the folder's manifest and, unless an
 * earlier version wrote the manifest, a real folder holding the mark.
 * Any other folder there is the reader's (environments-76). */
function placedHere(dir: string, name: string, record: ExportsRecord): boolean {
  if (!record.names.includes(name)) return false;
  if (!record.marked) return true;
  try {
    return lstatSync(join(dir, name)).isDirectory() && lstatSync(join(dir, name, PLACED_MARK)).isFile();
  } catch {
    return false;
  }
}

/** The skills a mirror placed in an agent folder and that stand there
 * as it placed them, by the folder's manifest and each folder's mark
 * (environments-78). */
export function placedSkills(dir: string): string[] {
  const record = readExportsManifest(dir);
  return record.names.filter((name) => placedHere(dir, name, record));
}

/** Whether two folders hold the same files, bytes and executable bits:
 * what copyTree writes from one it would write from the other, the
 * entry `skip` at the top of either passed over. */
function sameTree(a: string, b: string, skip?: string): boolean {
  let left: string[];
  let right: string[];
  try {
    left = readdirSync(a).filter((name) => name !== skip).sort();
    right = readdirSync(b).filter((name) => name !== skip).sort();
  } catch {
    return false;
  }
  if (left.length !== right.length || left.some((name, index) => name !== right[index])) return false;
  for (const name of left) {
    const x = lstatSync(join(a, name));
    const y = lstatSync(join(b, name));
    if (x.isDirectory() && y.isDirectory()) {
      if (!sameTree(join(a, name), join(b, name))) return false;
    } else if (x.isFile() && y.isFile()) {
      if (x.size !== y.size || (x.mode & 0o100) !== (y.mode & 0o100)) return false;
      if (!readFileSync(join(a, name)).equals(readFileSync(join(b, name)))) return false;
    } else return false;
  }
  return true;
}

/** The staging folders a mirror makes beside an agent folder, outside
 * every folder an agent reads skills from (environments-30). */
const STAGING_PREFIX = ".spex-staging-";

/** Whether anything stands at a path, a link included, dangling or not. */
function standing(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Where a path is on disk: every link on its way resolved as the system
 * follows it, one name at a time, a link whose target is not there yet
 * followed to that target, and names that stand nowhere kept as written.
 * A `..` in a link's text so leaves the folder the names before it lead
 * to, which another link may put anywhere. Two agent folders that are one
 * folder by a link resolve alike, before the folder exists too.
 * `byText` reads a broken link by its text alone: `..` leaves the folder
 * as named, a link or not. */
function realLocation(path: string, byText = false): string {
  const names = (text: string): string[] => text.split(process.platform === "win32" ? /[\\/]/ : "/").reverse();
  const full = resolve(path);
  let current = parse(full).root;
  const left = names(full.slice(current.length));
  let followed = 0;
  while (left.length > 0) {
    const name = left.pop()!;
    if (name === "" || name === ".") continue;
    if (name === "..") {
      current = dirname(current);
      continue;
    }
    const next = join(current, name);
    try {
      current = realpathSync.native(next);
      continue;
    } catch {
      // Nothing stands here, or a link to what does not.
    }
    let link: string | null = null;
    try {
      if (lstatSync(next).isSymbolicLink()) link = readlinkSync(next);
    } catch {
      // Nothing stands here: the name is kept.
    }
    // Past any count of links a system follows, a link is kept too.
    if (link === null || followed === 64) {
      current = next;
      continue;
    }
    followed += 1;
    const target = byText ? resolve(current, link) : link;
    const { root } = parse(target);
    if (root !== "") current = resolve(current, root);
    left.push(...names(target.slice(root.length)));
  }
  return current;
}

/** The first link on the way to `path`, `/`-separated below `root`,
 * that leads to any place but one below the root, by its own path; null
 * where none does. A clone can carry such a link, and what stands beyond
 * it is not the environment's to change (environments-99). A link to a
 * place not made yet leads there all the same. On Windows a `..` in a
 * broken link's text may leave a junction by its name or by its target,
 * so a link that leads outside by either reading does. */
export function linkedOutside(root: string, path: string): string | null {
  const top = realLocation(resolve(root));
  const parts = path.split("/");
  const readings = process.platform === "win32" ? [false, true] : [false];
  for (let end = 1; end <= parts.length; end += 1) {
    const at = join(resolve(root), ...parts.slice(0, end));
    for (const byText of readings) {
      const below = relative(top, realLocation(at, byText));
      if (below === "" || below === ".." || below.startsWith(`..${sep}`) || isAbsolute(below)) return parts.slice(0, end).join("/");
    }
  }
  return null;
}

function mirror(skillsDir: string, names: string[], folder: string, named: string[], report: ExportReport, rename: (from: string, to: string) => void): string[] {
  // With nothing to place, only an earlier placement needs attention.
  const recorded = join(folder, EXPORTS_MANIFEST);
  if (names.length === 0 && !existsSync(recorded)) return [];
  // The folder as it is on disk, made there where a link points at it
  // before it exists, so the staging copy beside it shares its
  // filesystem even where a link puts it elsewhere.
  const location = realLocation(folder);
  mkdirSync(location, { recursive: true });
  const dir = realpathSync.native(location);
  const changed = (name: string, action: "placed" | "removed"): void => {
    for (const folder of named) (report.skillChanges ??= []).push({ name, folder, action });
  };
  // Where no manifest can be written, a skill copied in would stay
  // unrecorded and count as the reader's from then on (environments-99).
  assertReplaceable(recorded);
  const previous = readExportsManifest(dir);
  // A folder the reader put there, one where a skill was placed
  // included, is never removed or written over (environments-76).
  const readers = (name: string): boolean => standing(join(dir, name)) && !placedHere(dir, name, previous);
  for (const name of previous.names) {
    if (names.includes(name) || readers(name)) continue;
    try {
      rmSync(join(dir, name), { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    changed(name, "removed");
    if (!report.removed.includes(name)) report.removed.push(name);
  }
  const written: string[] = [];
  // A changed skill is made whole beside the agent folder and renamed
  // into place, the replaced one moved aside first and back where the
  // rename fails; one whose files already match is left as it stands.
  const staging = join(dirname(dir), `${STAGING_PREFIX}${randomUUID()}`);
  try {
    for (const name of names) {
      const target = join(dir, name);
      if (readers(name)) {
        for (const as of named) report.skipped.push({ name, folder: as });
        continue;
      }
      const source = join(skillsDir, name);
      if (standing(join(target, PLACED_MARK)) && sameTree(source, target, PLACED_MARK)) {
        written.push(name);
        continue;
      }
      const staged = join(staging, "new", name);
      copyTree(source, staged);
      writeFileSync(join(staged, PLACED_MARK), PLACED_MARK_TEXT);
      chmodSync(join(staged, PLACED_MARK), 0o644);
      // A folder the reader put there while the copy was staged is
      // theirs too: test again just before moving what stands aside
      // (environments-76).
      if (readers(name)) {
        for (const as of named) report.skipped.push({ name, folder: as });
        continue;
      }
      written.push(name);
      const replaced = join(staging, "old", name);
      const hadTarget = standing(target);
      if (hadTarget) {
        mkdirSync(dirname(replaced), { recursive: true });
        rename(target, replaced);
      }
      try {
        rename(staged, target);
        report.changed = true;
        changed(name, "placed");
      } catch (error) {
        if (hadTarget) renameSync(replaced, target);
        throw error;
      }
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  const manifest = join(dir, EXPORTS_MANIFEST);
  const text = `${JSON.stringify({ format: 2, skills: written.sort() }, null, 2)}\n`;
  let current: string | null = null;
  try { if (statSync(manifest).isFile()) current = readFileSync(manifest, "utf8"); } catch { current = null; }
  if (written.length === 0) {
    // Only remove a recognized manifest that still holds what we read.
    if (previous.text !== undefined && current !== null) {
      if (current !== previous.text) throw new VersionConflictError(manifest);
      rmSync(manifest, { force: true });
      report.changed = true;
    }
  } else if (current !== text) {
    // A replacement, never a write through a link a clone carries there
    // (environments-99).
    writeWorkingBytes(manifest, text);
    report.changed = true;
  }
  return written;
}

/** The `info/exclude` file of the Git work tree a working folder lies
 * in, where it lies in one, with the folder's path below the work
 * tree's top, `/`-separated, empty at the top itself. */
export function gitExclude(workingFolder: string): { file: string; prefix: string } | null {
  const segments: string[] = [];
  for (let dir = resolve(workingFolder); ; dir = dirname(dir)) {
    const dotGit = join(dir, ".git");
    let stat;
    try { stat = statSync(dotGit); } catch { stat = undefined; }
    if (stat) {
      const prefix = segments.reverse().join("/");
      if (stat.isDirectory()) return { file: join(dotGit, "info", "exclude"), prefix };
      const read = (file: string): string => {
        try { return readFileSync(file, "utf8"); }
        catch { throw new PlacementReadError(relative(resolve(workingFolder), file).split(sep).join("/")); }
      };
      const match = /^gitdir:\s*(.+)$/m.exec(read(dotGit));
      if (!match) return null;
      const gitDir = resolve(dir, match[1]!.trim());
      const commonFile = join(gitDir, "commondir");
      const common = existsSync(commonFile) ? resolve(gitDir, read(commonFile).trim()) : gitDir;
      return { file: join(common, "info", "exclude"), prefix };
    }
    if (dirname(dir) === dir) return null;
    segments.push(basename(dir));
  }
}

/** A path's segments as a Git exclude pattern that matches them alone,
 * each character Git reads as a pattern escaped (environments-106). */
export function excludeLiteral(path: string): string {
  return path.replace(/[\\*?[]/g, "\\$&");
}

/** The `info/exclude` file of a working folder's Git, where it lies in
 * a work tree. */
export function gitExcludeFile(workingFolder: string): string | null {
  return gitExclude(workingFolder)?.file ?? null;
}

/** The lines after an exclude block's opening marker that are the
 * reader's, where its closing marker is gone (environments-103). Spex's
 * end with the last line naming an agent folder's record or a staging
 * folder, which only Spex writes. */
function readerLines(lines: readonly string[], prefix: string, entries: readonly string[]): string[] {
  const ours = (line: string): boolean => line.endsWith(`/${EXPORTS_MANIFEST}`) || line.endsWith(`/${STAGING_PREFIX}*/`);
  const last = lines.map(ours).lastIndexOf(true);
  // As written now, and as written before the folder's path was escaped.
  const folders = new Set(Object.values(AGENT_FOLDERS).flatMap(({ project }) => [prefix, excludeLiteral(prefix)].map((under) => `${under === "" ? "" : `/${under}`}/${project}`)));
  const skill = (line: string): boolean => line.endsWith("/") && folders.has(line.slice(0, line.lastIndexOf("/", line.length - 2)));
  return lines.filter((line, index) => !entries.includes(line) && !(index <= last && (ours(line) || skill(line))));
}

/** Replace a managed block of a working folder's `info/exclude`, under
 * the version read: the file changed meanwhile is refused as a conflict,
 * never overwritten (DR-111). The file is the folder's, so its mode is
 * kept; one made new is 0644. A folder below its work tree's top keeps
 * a block of its own, its anchored entries placed under its path, that
 * path matched as it is spelled and never as a pattern, so
 * two such folders of one work tree never replace each other's. */
export function writeExcludeBlock(workingFolder: string, entries: string[], block: ExcludeBlock = "exports"): boolean {
  const found = gitExclude(workingFolder);
  if (!found) return false;
  const { file, prefix } = found;
  const label = prefix === "" ? block : `${block} /${prefix}/`;
  const begin = excludeBegin(label);
  const end = excludeEnd(label);
  const placed = prefix === "" ? entries : entries.map((entry) => (entry.startsWith("/") ? `/${excludeLiteral(prefix)}${entry}` : entry));
  assertReadable(file);
  const read = readVersioned(file);
  const text = read.bytes === null ? "" : read.bytes.toString("utf8");
  const lines = text.split("\n");
  const kept: string[] = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at]!;
    if (line === end) continue;
    if (line !== begin) { kept.push(line); continue; }
    let close = at + 1;
    while (close < lines.length && lines[close] !== end && !lines[close]!.startsWith(EXCLUDE_BEGIN)) close += 1;
    if (lines[close] === end) { at = close; continue; }
    kept.push(...readerLines(lines.slice(at + 1, close), prefix, placed));
    at = close - 1;
  }
  while (kept.length > 0 && kept[kept.length - 1] === "") kept.pop();
  const managed = placed.length > 0 ? [begin, ...placed, end] : [];
  const out = [...kept, ...managed].join("\n");
  const next = out.length > 0 ? `${out}\n` : "";
  if (next === text) return false;
  let mode = 0o644;
  try { mode = statSync(file).mode & 0o7777; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  mkdirSync(dirname(file), { recursive: true });
  writeVersionedBytes(file, next, read.version, mode);
  return true;
}

/**
 * Remove what exports wrote into a working folder (environments-8): each
 * agent folder's exported skills and their manifest, and the exports'
 * block of the folder's `info/exclude`; a skill the reader placed stays,
 * as does all an agent folder outside the working folder holds
 * (environments-99).
 * Called when the folder stops being paired with the spex repository.
 */
export function removeExports(workingFolder: string): string[] {
  const removed: string[] = [];
  for (const folder of new Set(Object.values(AGENT_FOLDERS).map((folders) => folders.project))) {
    if (linkedOutside(workingFolder, folder) !== null) continue;
    const dir = join(workingFolder, ...folder.split("/"));
    const manifest = join(dir, EXPORTS_MANIFEST);
    if (!existsSync(manifest)) continue;
    const record = readExportsManifest(dir);
    for (const name of record.names) {
      if (standing(join(dir, name)) && !placedHere(dir, name, record)) continue;
      rmSync(join(dir, name), { recursive: true, force: true });
      removed.push(name);
    }
    rmSync(manifest, { force: true });
  }
  writeExcludeBlock(workingFolder, [], "exports");
  return removed.sort();
}

function userFolder(userHome: string, folder: string): string {
  if (folder.startsWith("~/")) return join(userHome, ...folder.slice(2).split("/"));
  return isAbsolute(folder) ? folder : join(userHome, ...folder.split("/"));
}

/** A project's specs folder at its root. */
const SPECS = "specs";

function isDirectory(path: string): boolean {
  try { return statSync(path).isDirectory(); } catch { return false; }
}

/** The digest of something at a path that is no file: no file's bytes
 * have it. */
const NOT_A_FILE = "not a file";

/** A file or folder a placement reads that stands and cannot be read, by
 * its path from the root: the placement ends there, that of specs before
 * it writes or removes a placed spec or the record (environments-67). */
export class PlacementReadError extends Error {
  constructor(readonly path: string) {
    super(`${path} cannot be read \u2014 make it readable, then retry`);
    this.name = "PlacementReadError";
  }
}

/** Why a read found nothing at a path: nothing stands there, `ENOENT`,
 * a link on the way that leads to itself included, or the path runs
 * under a file, `ENOTDIR`. A read that fails any other way shows neither
 * an absence nor an edit, and ends the placement (environments-67). */
function absence(error: unknown, path: string): "ENOENT" | "ENOTDIR" {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "ELOOP") return "ENOENT";
  if (code === "ENOENT" || code === "ENOTDIR") return code;
  throw new PlacementReadError(path);
}

/** What stands at a root's path, as a digest: the SHA-256 of a file's
 * bytes; null where nothing stands; and NOT_A_FILE where something else
 * stands — a folder, a link, or a path under a file or under a link
 * leading out of the root (environments-99). */
function standingDigest(root: string, path: string): string | null {
  const file = join(root, ...path.split("/"));
  try {
    if (!lstatSync(file).isFile() || linkedOutside(root, dirname(path)) !== null) return NOT_A_FILE;
    return sha256(readFileSync(file));
  } catch (error) {
    return absence(error, path) === "ENOENT" ? null : NOT_A_FILE;
  }
}

/** Every regular file under a root's `specs/` by its basename, each
 * with its paths from the root, in a walk of sorted entries that follows
 * no link: what a spec's basename, unique across the tree (meta-10),
 * meets wherever a collection holds it (environments-41). */
function specsByBasename(root: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (relativeDir: string): void => {
    let entries: string[];
    try { entries = readdirSync(join(root, ...relativeDir.split("/"))).sort(); } catch (error) { absence(error, relativeDir); return; }
    for (const entry of entries) {
      const path = `${relativeDir}/${entry}`;
      let stat;
      // An entry that cannot be examined is its folder's failure.
      try { stat = lstatSync(join(root, ...path.split("/"))); } catch (error) { absence(error, relativeDir); continue; }
      if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) out.set(entry, [...(out.get(entry) ?? []), path]);
    }
  };
  if (linkedOutside(root, SPECS) === null) walk(SPECS);
  return out;
}

/** Two `<org>/<pkg>` names by `<org>`, then by `<pkg>`, each compared
 * as a string: the order in which packages of one `<pkg>` claim its
 * path (environments-41). */
function byOrgThenPkg(a: string, b: string): number {
  const [orgA, pkgA] = a.split("/") as [string, string];
  const [orgB, pkgB] = b.split("/") as [string, string];
  if (orgA !== orgB) return orgA < orgB ? -1 : 1;
  return pkgA < pkgB ? -1 : pkgA > pkgB ? 1 : 0;
}

/** A record's waiting counts as a report lists them. */
function waitingList(waiting: Record<string, number>): { name: string; count: number }[] {
  return Object.keys(waiting).sort().map((name) => ({ name, count: waiting[name]! }));
}

/** How an environment's provided specs are placed (environments-8): as
 * files under `specs/packages/` where the root is the working folder
 * and holds `specs/`; nowhere in a working folder holding none, each
 * reported waiting for `specs/`; and as generated skills where the root
 * is no working folder — the global records repository. */
type SpecMode = "files" | "no-specs" | "skills";

function specMode(root: string, workingFolder: string | null): SpecMode {
  if (workingFolder === null || realLocation(resolve(workingFolder)) !== realLocation(resolve(root))) return "skills";
  return isDirectory(join(root, SPECS)) ? "files" : "no-specs";
}

/** A provided spec found to place: its spec package, its id `<pkg>`,
 * the release's version, and its spec file in its chosen language. */
interface SpecSource { name: string; id: string; version: string; file: string; choice: SpecChoice }

interface SpecChoice {
  language: string;
  fallback?: { requested: string; available: string[] };
}

/** The Git attributes an install keeps in a project's `.gitattributes`
 * (environments-44): the files Spex writes with LF — `spex.yaml`,
 * `spex.lock` and the placed specs — checked out with LF on every
 * device, so a checkout whose Git converts line endings, Windows by
 * default, holds the bytes the lock and the placement record digest. */
const LF_RULES = ["spex.yaml text eol=lf", "spex.lock text eol=lf", "specs/packages/*.md text eol=lf"];

/** Append to the root's `.gitattributes` each LF rule it lacks, the rest
 * of the file kept (environments-44) — an append, as DR-111 allows — and
 * leave it the reader's to commit; a link leading out of the root takes
 * none (environments-99). */
function pinLineEndings(root: string, report: ExportReport): boolean {
  const file = join(root, ".gitattributes");
  if (linkedOutside(root, ".gitattributes") !== null) {
    report.outside.push(".gitattributes");
    return false;
  }
  assertReadable(file);
  let prior = "";
  try { prior = readFileSync(file, "utf8"); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const present = new Set(prior.split(/\r?\n/).map((line) => line.trim()));
  const missing = LF_RULES.filter((rule) => !present.has(rule));
  if (missing.length === 0) return false;
  const lead = prior === "" || prior.endsWith("\n") ? "" : "\n";
  try { writeFileSync(file, `${lead}${missing.join("\n")}\n`, { flag: "a" }); }
  // A link into a folder that is not there.
  catch (error) { throw (error as NodeJS.ErrnoException).code === "ENOENT" ? wrongEntry(file, "file", error) : error; }
  return true;
}

/** Remove a copy only while it still holds the bytes recorded, checked
 * at the instant before (DR-111); whether it went. */
function removeUnchanged(root: string, path: string, digest: string): boolean {
  if (standingDigest(root, path) !== digest) return false;
  rmSync(join(root, ...path.split("/")), { force: true });
  return true;
}

/** The marker on the first line of the file at a root's path, where a
 * file stands there and opens with one (environments-41). */
function standingMarker(root: string, path: string): { name: string; version: string } | null {
  if (linkedOutside(root, dirname(path)) !== null) return null;
  const file = join(root, ...path.split("/"));
  try { return lstatSync(file).isFile() ? readPlacedMarker(readFileSync(file, "utf8")) : null; } catch (error) { absence(error, path); return null; }
}

/** The root's placement record as its file holds it, or null where no
 * file stands (environments-67). */
function placedRecordText(root: string): string | null {
  const file = placedRecordPath(root);
  try {
    assertReadable(file);
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error instanceof WrongEntryError) throw error;
    absence(error, `${SPEX_DIR}/${PLACED_RECORD}`);
    return null;
  }
}

/** A release's spec file as text, a failure naming its path from the
 * root: read before anything leaves, so a failure removes nothing. */
function sourceText(root: string, file: string): string {
  try { return readFileSync(file, "utf8"); } catch { throw new PlacementReadError(relative(root, file).split(sep).join("/")); }
}

/** The bytes a provided spec is placed as (environments-41): the marker
 * line naming its package and version, a blank line, then the release's
 * file, `released`, with each address rewritten for the specs standing — `standing`
 * giving each package's placed path below `specs/` — and the packages
 * its links wait for. */
function deriveSpec(source: SpecSource, released: string, standing: ReadonlyMap<string, string>): { text: string; sha256: string; waiting: Record<string, number> } {
  const self = placedSpecPath(source.id).slice(SPECS.length + 1);
  const placedPathOf = (name: string): string | null => (name === source.name ? self : standing.get(name) ?? null);
  const rewritten = rewriteForTree(released, { placedPathOf, selfPath: self });
  // Written with LF, whatever the release holds: Spex writes LF.
  const text = `${placedMarker(source.name, source.version)}\n\n${rewritten.text}`.replace(/\r\n/g, "\n");
  return { text, sha256: sha256(text), waiting: rewritten.waiting };
}

/** The spec packages whose files are not here, each with the paths the
 * specs its lock entry selects would take: all the lock says of what it
 * may hold or own. */
type UnreadSpecs = ReadonlyMap<string, ReadonlySet<string>>;

/** Only a public spec reserves a project path, even on a fresh clone. */
function lockedSpecPaths(name: string, resolution: Resolution): string[] {
  return resolution.main.includes("spec") ? [placedSpecPath(name.split("/")[1]!)] : [];
}

/** Note `paths` as ones `name`, whose files are not here, would take. */
function noteUnread(unread: Map<string, Set<string>>, name: string, paths: string[]): void {
  const known = unread.get(name) ?? new Set<string>();
  for (const path of paths) known.add(path);
  unread.set(name, known);
}

/** What placing a root's provided specs does: where each stands, each
 * file written with the digest it must still hold (DR-111), and the
 * record left. */
interface SpecPlan {
  placements: SpecPlacement[];
  writes: { path: string; text: string; digest: string | null }[];
  record: Record<string, PlacedSpec>;
  /** The record's file as the plan read it, null where none stood. */
  recorded: string | null;
}

/**
 * Plan the placement of a root's provided specs (environments-41) from
 * the files, their marker lines and the install record, writing nothing
 * but through `remove`, and reading all it rests on before anything
 * leaves, so a read that fails ends it with nothing written or removed
 * (environments-67):
 *
 * 1. each spec claims `specs/packages/<pkg>.md`: the package whose copy
 *    stands there — the one its marker line names, as on a fresh clone,
 *    else the one the record names — takes it, else the first by
 *    `<org>`, and a later one is
 *    blocked, as is one whose path a copy of a package whose files are
 *    not here holds, by the same rule, or its record where no file stands;
 * 2. a recorded copy its package no longer places there — removed, no
 *    longer providing its spec, or now blocked — leaves through `remove`
 *    while it holds the bytes recorded, else stays as the project's own,
 *    reported edited where its package places no spec now; an entry
 *    whose copy no longer stands there — nothing, a folder or a link, or
 *    another package's copy — goes unreported;
 * 3. a claimed spec is blocked by a link leading out of the root on the
 *    way to its path, by a folder or a link at its path, by a
 *    file there that the record does not name for it and whose marker
 *    line names another package or none, or
 *    by a file of its basename elsewhere under `specs/` whose marker line
 *    does not name its package: the derivation opens with that line, so
 *    such a file is never the derivation, whatever specs stand — which
 *    specs stand is known before any is derived, and no copy differs
 *    only for another's presumed standing;
 * 4. each spec not blocked is derived for the specs standing — those not
 *    blocked, a blocked package's own copy that still stands, and the
 *    copies of packages whose files are not here that hold their paths —
 *    and is placed where the file holds the derivation, recorded
 *    with or without an earlier record, as on a fresh clone; written
 *    where no file stands or the file holds the bytes recorded; and
 *    otherwise edited, the package's by its marker line or its record:
 *    left standing, its record kept as it was, the release's version
 *    waiting where the marker, else the record, names another. A file
 *    that blocks a claimant leaves its standing copy and that copy's
 *    record as they were.
 */
function planSpecs(root: string, sources: SpecSource[], unread: UnreadSpecs, remove: (path: string, digest: string) => boolean): SpecPlan {
  const recorded = placedRecordText(root);
  const previous = (recorded === null ? null : parsePlacedRecord(recorded))?.specs ?? {};
  const record: Record<string, PlacedSpec> = {};
  const placements: SpecPlacement[] = [];
  const writes: SpecPlan["writes"] = [];
  // Name order for a claim is by `<org>`, then by `<pkg>` (environments-41),
  // never by the whole name: `-` sorts before `/`, so `a-b/kit` would
  // come before `a/kit`, though org `a` is before org `a-b`. The kept
  // fault of the guard environments-55 patches the claim below as it
  // is written.
  const byName = (a: { name: string }, b: { name: string }): number => byOrgThenPkg(a.name, b.name);
  const ordered = [...sources].sort(byName);
  const names = new Set(ordered.map((source) => source.name));
  // A copy `remove` took leaves nothing standing at its path.
  const gone = new Set<string>();
  // Each path is read once.
  const digests = new Map<string, string | null>();
  const markers = new Map<string, { name: string; version: string } | null>();
  const digestOf = (path: string): string | null => {
    if (gone.has(path)) return null;
    if (!digests.has(path)) digests.set(path, standingDigest(root, path));
    return digests.get(path)!;
  };
  const markerOf = (path: string): { name: string; version: string } | null => {
    if (gone.has(path)) return null;
    if (!markers.has(path)) markers.set(path, standingMarker(root, path));
    return markers.get(path)!;
  };
  // A folder or a link at a path is no copy standing there.
  const fileStands = (path: string): boolean => {
    const digest = digestOf(path);
    return digest !== null && digest !== NOT_A_FILE;
  };

  // 0. All the plan rests on is read before anything leaves: each
  //    release's spec, the tree where a spec is to be placed, and what
  //    stands at each path a spec claims, the record names or a file of
  //    a claimed basename holds (environments-67).
  const released = new Map(ordered.map((source) => [source.name, sourceText(root, source.file)]));
  const elsewhere = ordered.length > 0 ? specsByBasename(root) : new Map<string, string[]>();
  const read = [
    ...ordered.flatMap((source) => [placedSpecPath(source.id), ...(elsewhere.get(`${source.id}.md`) ?? [])]),
    ...Object.values(previous).map((entry) => entry.path),
    ...[...unread.values()].flatMap((paths) => [...paths]),
  ];
  for (const path of read) { digestOf(path); markerOf(path); }

  // A standing copy is one package's: the selected one its marker line
  // names, else the one the record names for the path — of the packages
  // placing a spec there, and of those whose files are not here.
  const away = [...unread.keys()].filter((name) => !names.has(name)).sort();
  // Only a path its lock entry selects a spec for can be such a package's.
  const takes = (name: string, path: string): boolean => unread.get(name)?.has(path) === true;
  const ownerOf = (path: string): string | null => {
    if (!fileStands(path)) return null;
    const here = ordered.filter((source) => placedSpecPath(source.id) === path).map((source) => source.name);
    const marked = markerOf(path)?.name;
    if (marked !== undefined && (here.includes(marked) || (away.includes(marked) && takes(marked, path)))) return marked;
    return [...away.filter((name) => takes(name, path)), ...here].find((name) => previous[name]?.path === path) ?? null;
  };

  // A package whose files are not here keeps what the record says of its
  // copy, which still holds its path (environments-8), unless a file
  // there is another selected package's copy now.
  const held = new Map<string, string>();
  for (const name of away) {
    const entry = previous[name];
    if (entry === undefined || !takes(name, entry.path)) continue;
    const owner = ownerOf(entry.path);
    if (owner === null || owner === name) {
      record[name] = entry;
      held.set(entry.path, name);
    }
  }
  // So does a committed copy its marker line names it in, record or no
  // record, as a fresh clone finds it: it stands for the links citing
  // it, and nothing is recorded of bytes no derivation here vouches for.
  for (const name of away) {
    if (record[name] !== undefined) continue;
    for (const path of [...unread.get(name)!].sort()) if (!held.has(path) && ownerOf(path) === name) held.set(path, name);
  }

  // 1. The basename's claim: the package whose copy stands at the path,
  //    else the first in name order.
  const standsFor = (source: SpecSource): boolean => ownerOf(placedSpecPath(source.id)) === source.name;
  const claimants = [...ordered].sort((a, b) => Number(standsFor(b)) - Number(standsFor(a)) || byName(a, b));
  const claims = new Map<string, SpecSource>();
  const blocked = new Map<string, NonNullable<SpecPlacement["blockedBy"]>>();
  for (const source of claimants) {
    const path = placedSpecPath(source.id);
    const provider = claims.get(path)?.name ?? held.get(path);
    if (provider) blocked.set(source.name, { path, provider });
    else claims.set(path, source);
  }

  // 2. A copy no longer placed for its package leaves unless edited.
  for (const name of Object.keys(previous).sort()) {
    if (record[name] !== undefined) continue;
    const entry = previous[name]!;
    if (claims.get(entry.path)?.name === name) continue;
    if (!fileStands(entry.path)) continue;
    // A file that is another package's copy now is no copy of this one.
    const owner = ownerOf(entry.path);
    if (owner !== null && owner !== name) continue;
    if (digestOf(entry.path) === entry.sha256 && remove(entry.path, entry.sha256)) { gone.add(entry.path); continue; }
    if (!names.has(name)) placements.push({ name, path: entry.path, state: "edited", waiting: [] });
  }

  // 3. What stands at each claimed path, and the files that block.
  const candidates = new Map([...claims].map(([path, source]) => {
    const entry = previous[source.name];
    const found = {
      path,
      digest: digestOf(path),
      recorded: entry !== undefined && entry.path === path ? entry : null,
      marker: markerOf(path),
    };
    return [source.name, found] as const;
  }));
  // Windows reports a child of a file as absent, so check the parent
  // itself. Follow links so a dangling link still fails at mkdir.
  const parent = `${SPECS}/packages`;
  let parentStat: Stats | undefined;
  try { if (candidates.size > 0) parentStat = statSync(join(root, parent), { throwIfNoEntry: false }); }
  catch (error) { absence(error, parent); }
  const parentBlocks = parentStat !== undefined && !parentStat.isDirectory();
  // A broken link at the folder itself fails at mkdir too.
  const linked = linkedOutside(root, parent);
  const outside = linked === parent && parentStat === undefined ? null : linked;
  for (const [name, { path, digest, recorded, marker }] of candidates) {
    if (outside !== null) {
      blocked.set(name, { path: outside, outside: true });
      continue;
    }
    if (parentBlocks || digest === NOT_A_FILE || (digest !== null && recorded === null && marker?.name !== name)) {
      blocked.set(name, { path: parentBlocks ? parent : path });
      continue;
    }
    const other = elsewhere.get(basename(path))?.find((file) => file !== path && !gone.has(file) && markerOf(file)?.name !== name);
    if (other) blocked.set(name, { path: other });
  }

  // 4. Each derived for the specs standing: placed, written or edited.
  // A blocked package's own copy still stands for the links citing it.
  const copyStands = (source: SpecSource): boolean => candidates.has(source.name) && standsFor(source);
  const standing = new Map<string, string>();
  for (const source of ordered) {
    if (!blocked.has(source.name) || copyStands(source)) standing.set(source.name, placedSpecPath(source.id).slice(SPECS.length + 1));
  }
  for (const [path, name] of held) if (fileStands(path)) standing.set(name, path.slice(SPECS.length + 1));
  for (const source of ordered) {
    const path = placedSpecPath(source.id);
    const candidate = candidates.get(source.name);
    if (candidate === undefined || blocked.has(source.name)) {
      // A file that blocks leaves the claimant's standing copy and its
      // record as they were, so the copy is still known as placed or
      // edited once the file is gone. Where no copy stands, its entry goes.
      if (candidate?.recorded && copyStands(source)) record[source.name] = candidate.recorded;
      placements.push({ name: source.name, path, state: "blocked", blockedBy: blocked.get(source.name), waiting: [] });
      continue;
    }
    const { digest, recorded, marker } = candidate;
    const spec = deriveSpec(source, released.get(source.name)!, standing);
    if (digest !== null && digest !== spec.sha256 && digest !== recorded?.sha256) {
      // Edited since it was placed: the reader's to merge.
      if (recorded !== null) record[source.name] = recorded;
      const known = marker?.name === source.name ? marker.version : recorded?.version;
      const waiting = known !== undefined && known !== source.version ? { waitingVersion: source.version } : {};
      placements.push({ name: source.name, path, state: "edited", waiting: [], ...waiting });
      continue;
    }
    if (digest !== spec.sha256) writes.push({ path, text: spec.text, digest });
    record[source.name] = { path, version: source.version, sha256: spec.sha256, waiting: spec.waiting };
    placements.push({ name: source.name, path, state: "placed", choice: source.choice, waiting: waitingList(spec.waiting) });
  }
  // The report lists names as the lock does, by the whole name.
  placements.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { placements, writes, record, recorded };
}

/** Place the provided specs of a root holding `specs/` (environments-41)
 * as `planSpecs` decides: a copy that leaves removed while it holds the
 * bytes recorded, each file written under the version read so a hand
 * edit meanwhile is refused (DR-111), and the record written whole only
 * where it changed, removed once it records nothing. */
function placeSpecs(root: string, sources: SpecSource[], unread: UnreadSpecs, report: ExportReport): SpecPlacement[] {
  const plan = planSpecs(root, sources, unread, (path, digest) => removeUnchanged(root, path, digest));
  for (const { path, text, digest } of plan.writes) {
    // A project file the reader commits.
    const file = join(root, ...path.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    writeVersionedBytes(file, text, digest, 0o644);
    report.writtenSpecs.push(path);
    report.changed = true;
  }
  const record = { format: 1 as const, specs: plan.record };
  if (Object.keys(plan.record).length === 0) {
    if (plan.recorded !== null) {
      rmSync(placedRecordPath(root), { force: true });
      report.changed = true;
    }
  } else if (plan.recorded !== serializePlacedRecord(record)) {
    writePlacedRecord(root, record);
    report.changed = true;
  }
  return plan.placements;
}

/** Choose only a complete tag match, preserving the release spelling.
 * The original may itself have any language (environments-82). */
function chosenSpec(release: CurrentRelease, preference?: string) {
  const id = release.manifest.name;
  const prefix = `spec/${id}.`;
  const choice: SpecChoice = { language: "original" };
  if (preference) {
    const wanted = `${prefix}${preference.toLowerCase()}.md`;
    const original = release.manifest.language;
    const available = original ? [original] : [];
    for (const path of release.paths) {
      if (path.toLowerCase() === wanted) {
        return { file: join(release.dir, path), choice: { language: path.slice(prefix.length, -3) } };
      }
      if (path.startsWith(prefix) && path !== `${prefix}md`) available.push(path.slice(prefix.length, -3));
    }
    if (original?.toLowerCase() !== preference.toLowerCase()) {
      choice.fallback = { requested: preference, available: available.sort() };
    }
  }
  return { file: join(release.dir, `${prefix}md`), choice };
}

/**
 * Where each provided spec of a lock stands under a project's root, read
 * from the files, their marker lines and the install record as a
 * placement finds them, writing nothing (environments-64,
 * environments-41), so `spex list` and an install agree: waiting for
 * `specs/` where the root holds none, pending where the copy is missing,
 * else placed, edited or blocked. Without the locked release, a standing
 * copy still holds its path but its contents cannot be verified.
 */
export function readSpecPlacements(root: string, lock: Lock, pathRoot: string | null = root): SpecPlacement[] {
  return inspectSpecs(root, currentPackages(root, lock, pathRoot));
}

function inspectSpecs(root: string, current: CurrentPackages): SpecPlacement[] {
  const sources: SpecSource[] = [];
  const unread = new Map<string, Set<string>>();
  const hasSpecs = isDirectory(join(root, SPECS));
  const placements: SpecPlacement[] = [];
  for (const name of Object.keys(current.lock.packages).sort()) {
    const resolution = current.lock.packages[name]!;
    const [path] = lockedSpecPaths(name, resolution);
    if (!path) continue;
    const release = current.releases.get(name);
    if (!release) {
      noteUnread(unread, name, [path]);
      if (isPathSource(resolution.source) || name === BUILTIN_PACKAGE_NAME) continue;
    }
    if (!hasSpecs) {
      placements.push({ name, path, state: "no-specs", waiting: [] });
    } else if (release) {
      sources.push({ name, id: release.manifest.name, version: release.manifest.version, ...chosenSpec(release, current.requests?.language) });
    } else if (linkedOutside(root, dirname(path)) !== null || standingDigest(root, path) === null) {
      // A fresh clone has the lock's public paths before it has the release.
      placements.push({ name, path, state: "pending", waiting: [] });
    }
  }
  if (!hasSpecs) return placements;
  const plan = planSpecs(root, sources, unread, () => true);
  const pending = new Map(plan.writes.map((write) => [write.path, write.digest]));
  for (const placement of plan.placements) {
    const { name, path } = placement;
    if (placement.state === "placed" && pending.get(path) === null) {
      placements.push({ name, path, state: "pending", waiting: [] });
    } else {
      // A changed preference can leave the previous copy on disk until install.
      if (pending.has(path)) delete placement.choice;
      placements.push(placement);
    }
  }
  return placements.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

export interface EnvironmentInspection {
  requests: Requests | null;
  lock: Lock | null;
  /** Null means there is no lock to compare. */
  staleness: Staleness | null;
  /** Disagreements in a lock whose request digest is still current,
   * keyed by the missing or inconsistent package. */
  dependencyIssues?: ReadonlyMap<string, string>;
  packages: Map<string, {
    source: SourceLock;
    /** A Git commit has no known package version until its release is here. */
    version: string | null;
    state: "installed" | "not installed" | "files missing";
  }>;
  missingPaths: string[];
  specs: SpecPlacement[];
  /** Each agent folder's actual managed skills, keyed by absolute path. */
  skills: Map<string, string[]>;
}

/** Inspect a project, or the global environment with workingFolder:
 * null. Read both inputs before considering any recorded installation.
 * Never create a file, consult a registry or change a placement. */
export function inspectEnvironment(root: string, options: {
  workingFolder?: string | null;
  pathRoot?: string | null;
  userHome?: string | null;
  store?: ContentStore;
} = {}): EnvironmentInspection {
  const inputs = readInputs(root);
  const { read, lock } = inputs;
  const result: EnvironmentInspection = {
    requests: read?.requests ?? null, lock, staleness: null,
    packages: new Map(), missingPaths: [], specs: [], skills: new Map(),
  };
  if (!lock) return result;
  const workingFolder = options.workingFolder === undefined ? root : options.workingFolder;
  const pathRoot = options.pathRoot === undefined ? workingFolder ?? root : options.pathRoot;
  const current = currentPackages(root, lock, pathRoot, inputs);
  result.staleness = current.staleness;
  result.missingPaths = missingPathSources(lock, pathRoot);
  const manifests = new Map<string, CurrentRelease["manifest"]>();
  for (const [name, resolution] of Object.entries(lock.packages)) {
    const { source } = resolution;
    const release = current.releases.get(name);
    const live = isPathSource(source);
    if (!live && !current.staleness.stale) {
      const manifest = localManifest(resolution, release?.dir, options.store);
      if (manifest) manifests.set(name, manifest);
    }
    result.packages.set(name, {
      source,
      version: resolutionVersion(resolution) ?? release?.manifest.version ?? null,
      state: release ? "installed" : live || current.recorded.has(name) ? "files missing" : "not installed",
    });
  }
  if (read && !current.staleness.stale) {
    const { problems, affected } = checkRequirements(lock, read.requests, manifests);
    if (problems.size) result.dependencyIssues = problems;
    for (const name of affected) {
      const entry = result.packages.get(name);
      if (entry) entry.state = "not installed";
    }
  }
  if (workingFolder !== null) result.specs = inspectSpecs(root, current);
  const home = workingFolder ?? options.userHome;
  if (home) {
    for (const entry of Object.values(AGENT_FOLDERS)) {
      const dir = workingFolder ? join(home, entry.project) : userFolder(home, entry.user);
      if (!result.skills.has(dir)) result.skills.set(dir, workingFolder && linkedOutside(home, entry.project) !== null ? [] : placedSkills(dir));
    }
  }
  return result;
}

/** Export an installed environment (environments-8). */
export async function exportEnvironment(options: ExportOptions): Promise<ExportReport> {
  const { root, lock, workingFolder } = options;
  const pathRoot = options.pathRoot === undefined ? workingFolder ?? root : options.pathRoot;
  const report: ExportReport = { changed: false, skills: [], folders: [], removed: [], skipped: [], outside: [], missing: [], specs: [], writtenSpecs: [], specLanguages: {} };
  return withInstalledTree(root, () => requireCurrentPackages(root, lock, pathRoot), (current) => placeEnvironment(options, current, report), report);
}

function placeEnvironment(options: ExportOptions, { requests, releases, recorded }: CurrentPackages, report: ExportReport): ExportReport {
  const { root: envRoot, lock, workingFolder } = options;
  for (const name of recorded) {
    if (!releases.has(name)) throw new VersionConflictError(join(envRoot, SPEX_DIR, "packages", name));
  }
  const playbookSkills = new Set<string>();
  const mode = specMode(envRoot, workingFolder);
  const specSources: SpecSource[] = [];
  // Spec packages whose provided spec cannot be read here: what the
  // record says of their copies stands.
  const unread = new Map<string, Set<string>>();
  // The skills are generated whole into a folder beside `.spex/skills/`
  // and swapped in only where they differ, so an export that changes
  // nothing rewrites no file (cli-4).
  const finalSkillsDir = generatedSkillsDir(envRoot);
  const skillsDir = join(dirname(finalSkillsDir), `.skills-${randomUUID()}`);
  rmSync(skillsDir, { recursive: true, force: true });
  mkdirSync(skillsDir, { recursive: true });
  try {
    for (const name of Object.keys(lock.packages).sort()) {
      const resolution = lock.packages[name]!;
      const release = releases.get(name);
      if (!release) {
        report.missing.push(name);
        noteUnread(unread, name, lockedSpecPaths(name, resolution));
        continue;
      }
      const { manifest } = release;
      const { version } = manifest;
      const entries = publicEntries(name, resolution.main, requests?.packages[name]?.alias);
      for (const { path, id, exportedName: exported } of entries) {
        const target = join(skillsDir, exported);
        if (path.startsWith("skills/")) {
          copySkill(release, path, target);
          if (exported !== id) {
            const skill = join(target, "SKILL.md");
            writeFileSync(skill, rewriteSkillName(readFileSync(skill, "utf8"), exported));
          }
        } else if (path.startsWith("playbooks/")) {
          mkdirSync(target, { recursive: true });
          writeFileSync(join(target, "SKILL.md"), playbookSkill({ name: exported, id, packageName: name, version }));
          playbookSkills.add(exported);
        } else if (path === "spec") {
          const { file, choice } = chosenSpec(release, requests?.language);
          report.specLanguages[name] = choice.language;
          // In a project's `specs/`, a file placed after the skills
          // (environments-41); in a project holding no `specs/`, nowhere,
          // reported waiting for it; for the global environment, a generated
          // skill, the spec file in its chosen language byte for byte
          // beside a SKILL.md saying what spec package it is (DR-174).
          if (mode === "files") { specSources.push({ name, id, version, file, choice }); continue; }
          if (mode === "no-specs") { report.specs.push({ name, path: placedSpecPath(id), state: "no-specs", waiting: [] }); continue; }
          mkdirSync(target, { recursive: true });
          copyFileSync(file, join(target, `${id}.md`));
          chmodSync(join(target, `${id}.md`), 0o644);
          writeFileSync(join(target, "SKILL.md"), specSkill({ name: exported, packageName: name, version, description: manifest.description, file: `${id}.md` }));
        } else continue;
        report.skills.push(exported);
      }
    }
    report.skills.sort();
  } catch (error) {
    rmSync(skillsDir, { recursive: true, force: true });
    throw error;
  }
  if (sameTree(skillsDir, finalSkillsDir)) rmSync(skillsDir, { recursive: true, force: true });
  else {
    rmSync(finalSkillsDir, { recursive: true, force: true });
    renameSync(skillsDir, finalSkillsDir);
    report.changed = true;
  }
  const mirrored = mirrorExports(options, finalSkillsDir, report, playbookSkills);
  // A project's `.gitattributes`, then the specs after the skills, in the
  // project's `specs/`, never listed in its Git's exclude: they are the
  // reader's to commit.
  if (mode !== "skills" && pinLineEndings(envRoot, mirrored)) mirrored.changed = true;
  if (mode === "files") mirrored.specs = placeSpecs(envRoot, specSources, unread, mirrored);
  return mirrored;
}

function mirrorExports(options: ExportOptions, skillsDir: string, report: ExportReport, playbookSkills: Set<string>): ExportReport {
  const { workingFolder, userHome } = options;

  // Every project-level folder the table names, whatever agents this
  // device has; a user-level folder only for an agent it has
  // (environments-16). A folder several agents read is written once, and
  // so are two folders a link makes one, with playbook skills where
  // either takes them.
  interface Readers { folders: string[]; dir: string; agents: string[]; playbooks: boolean }
  const readers = (level: "project" | "user", root: string, present: (agent: string) => boolean): Readers[] => {
    const byLocation = new Map<string, Readers>();
    for (const [agent, entry] of Object.entries(AGENT_FOLDERS).sort(([a], [b]) => a.localeCompare(b))) {
      if (!present(agent)) continue;
      const folder = level === "project" ? entry.project : entry.user;
      const dir = level === "project" ? join(root, ...folder.split("/")) : userFolder(root, folder);
      const location = realLocation(dir);
      const known = byLocation.get(location) ?? { folders: [], dir, agents: [], playbooks: false };
      if (!known.folders.includes(folder)) known.folders.push(folder);
      known.agents.push(agent);
      known.playbooks ||= entry.playbooks;
      byLocation.set(location, known);
    }
    return [...byLocation.values()];
  };
  const exported = (playbooks: boolean): string[] => report.skills.filter((name) => playbooks || !playbookSkills.has(name));
  const rename = options.rename ?? renameSync;
  const excluded: string[] = [];
  if (workingFolder !== null) {
    for (const { folders, dir, agents, playbooks } of readers("project", workingFolder, () => true)) {
      const names = exported(playbooks);
      // A clone's link can lead anywhere: beyond the working folder
      // nothing is placed or removed. A user's own folders, below, may
      // lie where the user links them (environments-99).
      const outside = folders.flatMap((folder) => linkedOutside(workingFolder, folder) ?? []);
      if (outside.length > 0) {
        if (names.length > 0 || existsSync(join(dir, EXPORTS_MANIFEST))) report.outside.push(...outside);
        continue;
      }
      const written = mirror(skillsDir, names, dir, folders, report, rename);
      if (written.length === 0) continue;
      report.folders.push({ agents, level: "project", dir });
      for (const folder of folders) excluded.push(`/${folder}/${EXPORTS_MANIFEST}`, ...written.map((name) => `/${folder}/${name}/`), `/${dirname(folder)}/${STAGING_PREFIX}*/`);
      // The staging copy sits beside the folder as it is on disk, which a
      // link can move elsewhere in the working folder.
      const staging = relative(realpathSync.native(workingFolder), dirname(realpathSync.native(dir)));
      if (!staging.startsWith("..") && !isAbsolute(staging)) {
        const line = `/${staging === "" ? "" : `${staging.split(sep).join("/")}/`}${STAGING_PREFIX}*/`;
        if (!excluded.includes(line)) excluded.push(line);
      }
    }
    if (writeExcludeBlock(workingFolder, excluded)) report.changed = true;
  }
  if (userHome !== null) {
    const present = new Set(options.agents);
    for (const { folders, dir, agents, playbooks } of readers("user", userHome, (agent) => present.has(agent))) {
      const written = mirror(skillsDir, exported(playbooks), dir, folders, report, rename);
      if (written.length > 0) report.folders.push({ agents, level: "user", dir });
    }
  }
  return report;
}

/** A source-only playbook, or one whose files are missing, names its
 * package and native id, never a guessed runnable path (environments-84). */
export type ModuleLocation = {
  package: string;
  builtin: boolean;
  id: string;
} & ({ present: true; version: string; module: string }
  /** A Git commit has no known version until its release is here. */
  | { present: false; version: string | null; module?: never });

/** The first native registry module per public playbook, keyed by its
 * exported name. Discovering a module never evaluates release code. */
export function moduleLocations(lock: Lock, root: string, pathRoot: string | null): Map<string, ModuleLocation> {
  const out = new Map<string, ModuleLocation>();
  const { releases, requests } = requireCurrentPackages(root, lock, pathRoot);
  // The lock names every playbook, so one whose files are missing is
  // never taken from another environment (environments-8).
  for (const [name, resolution] of Object.entries(lock.packages)) {
    const release = releases.get(name);
    for (const { path, id, exportedName } of publicEntries(name, resolution.main, requests?.packages[name]?.alias)) {
      if (!path.startsWith("playbooks/")) continue;
      const file = release && playbookModuleCandidates(path, id).find((candidate) => release.paths.has(candidate.split(sep).join("/")));
      const entry = { package: name, builtin: name === BUILTIN_PACKAGE_NAME, id };
      out.set(exportedName, file
        ? { ...entry, version: release.manifest.version, present: true, module: join(release.dir, file) }
        : { ...entry, version: release?.manifest.version ?? resolutionVersion(resolution) ?? null, present: false });
    }
  }
  return out;
}

export interface AppletLocation {
  folder: string;
  index: string;
}

/** Public applets are keyed first by package, then by full main path.
 * Neither an unqualified id nor a translated page is an entry point. */
export function appletLocations(lock: Lock, root: string, pathRoot: string | null): Map<string, Map<string, AppletLocation>> {
  const out = new Map<string, Map<string, AppletLocation>>();
  const { releases } = requireCurrentPackages(root, lock, pathRoot);
  for (const [name, { dir, manifest, paths }] of releases) {
    const applets = new Map<string, AppletLocation>();
    for (const path of manifest.main) {
      if (!path.startsWith("applets/") || !paths.has(`${path}/index.html`)) continue;
      const folder = join(dir, path);
      applets.set(path, { folder, index: join(folder, "index.html") });
    }
    if (applets.size) out.set(name, applets);
  }
  return out;
}

export interface EnvironmentModules {
  /** The spex repository's key. */
  repository: string;
  locations: Map<string, ModuleLocation>;
}

type RunnableModule = ModuleLocation & { present: true; repository: string };
type MissingModule = { playbook: string; repository: string; package?: string; id?: string };

export type LaunchModules =
  | { ok: true; modules: Map<string, RunnableModule> }
  | { ok: false; errors: MissingModule[] };

/** The modules a session hands the launcher (environments-8): each
 * enabled playbook from the project's environment, else the global
 * environment; one no environment exports is a config error naming the
 * playbook and the spex repository whose environment lacks it. */
export function launchModules(enabled: Iterable<string>, project: EnvironmentModules | null, own: EnvironmentModules): LaunchModules {
  const modules = new Map<string, RunnableModule>();
  const errors: MissingModule[] = [];
  for (const playbook of [...new Set(enabled)].sort()) {
    const from = project?.locations.has(playbook) ? project : own;
    const entry = from.locations.get(playbook);
    if (!entry) errors.push({ playbook, repository: (project ?? own).repository });
    else if (!entry.present) errors.push({ playbook, repository: from.repository, package: entry.package, id: entry.id });
    else modules.set(playbook, { ...entry, repository: from.repository });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, modules };
}
