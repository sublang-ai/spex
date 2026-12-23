// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, posix, relative, resolve } from "node:path";
import { getScaffoldDir } from "./bundled-scaffold.js";
import {
  fileVersion,
  readVersioned,
  VersionConflictError,
  writeVersionedBytes,
  type FileVersion,
} from "./lib/files.js";

export const SUPPORTED_LANGUAGES = ["en", "zh"] as const;
export type ScaffoldLanguage = (typeof SUPPORTED_LANGUAGES)[number];

// SCAF-19: framework vs seed classification.
const FRAMEWORK_FILES = [
  "specs/meta.md",
  "specs/decisions/000-spec-structure-format.md",
] as const;

const SEED_FILES = [
  "specs/map.md",
  "specs/intents/000-spdx-headers.md",
  "specs/packages/git.md",
  "specs/packages/licensing.md",
] as const;

export type PristineState = "pristine" | "modified" | "missing";

/** Where a write to `file` lands: the file a symbolic link names, so
 * the link stays a link, else `file` itself, whose rename never writes
 * through another hard-linked path (SCAF-10, SCAF-14). */
export function writeTarget(file: string): string | null {
  try {
    return realpathSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Replace an agent file at its own path, through a symbolic link, only
 * while it stands at the version read, or create it where that is null
 * and none stands still (SCAF-10, DR-111). Without one, the version is
 * the file's as it stands now. */
export function writeInPlace(
  file: string,
  bytes: Buffer | string,
  expected: FileVersion = fileVersion(file),
): void {
  const target = settledTarget(file);
  if (expected === null) writeFileSync(target, bytes, { flag: "wx" });
  else writeVersionedBytes(target, bytes, expected);
}

type SeedIndicator =
  | "created"
  | "updated"
  | "unchanged"
  | "kept — user-modified";

type RefreshPristineSeedsOptions = {
  language?: ScaffoldLanguage;
  /**
   * A second language whose bundled versions also count as pristine.
   * A language switch reads the tree in its old language and writes
   * the new one, so a seed pristine in the old language is a
   * convertible bundled file, not a user customization.
   */
  alsoRecognize?: readonly ScaffoldLanguage[];
};

export function isSupportedLanguage(code: string): code is ScaffoldLanguage {
  return SUPPORTED_LANGUAGES.includes(code as ScaffoldLanguage);
}

export function formatSupportedLanguages(): string {
  return SUPPORTED_LANGUAGES.join(", ");
}

function getOverlayRelPath(language: ScaffoldLanguage, relPath: string): string {
  return posix.join("i18n", language, relPath);
}

function getOverlayBase(scaffoldDir: string, language: ScaffoldLanguage): string {
  return join(scaffoldDir, "i18n", language);
}

export function listFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === ".DS_Store") continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...listFiles(path));
    } else {
      files.push(path);
    }
  }
  return files;
}

function listBundledSpecRelPaths(
  scaffoldDir: string,
  language: ScaffoldLanguage,
): string[] {
  const relPaths = new Set(
    listFiles(join(scaffoldDir, "specs")).map((path) =>
      relative(scaffoldDir, path).replace(/\\/g, "/"),
    ),
  );

  if (language !== "en") {
    const overlayBase = getOverlayBase(scaffoldDir, language);
    const overlaySpecs = join(overlayBase, "specs");
    if (existsSync(overlaySpecs)) {
      for (const path of listFiles(overlaySpecs)) {
        relPaths.add(relative(overlayBase, path).replace(/\\/g, "/"));
      }
    }
  }

  return [...relPaths].sort();
}

export function getBundledSpecFilePath(
  relPath: string,
  language: ScaffoldLanguage = "en",
): string {
  const scaffoldDir = getScaffoldDir();
  if (language !== "en") {
    const overlayPath = join(scaffoldDir, getOverlayRelPath(language, relPath));
    if (existsSync(overlayPath)) return overlayPath;
  }
  return join(scaffoldDir, relPath);
}

/**
 * Copy bundled template files from scaffold/specs/ to target specs/.
 *
 * SCAF-8: recursively copies files; existing files are not overwritten.
 * SCAF-9: resolves scaffold/ from the dist/ output directory.
 */
export function copyTemplates(
  basePath: string,
  language: ScaffoldLanguage = "en",
): void {
  const scaffoldDir = getScaffoldDir();
  const srcSpecs = join(scaffoldDir, "specs");

  if (!existsSync(srcSpecs)) {
    throw new Error(`Bundled scaffold/specs/ not found: ${srcSpecs}`);
  }

  for (const relPath of listBundledSpecRelPaths(scaffoldDir, language)) {
    const target = join(basePath, relPath);
    if (existsSync(target)) {
      console.log(`  ${relPath} (already exists)`);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(getBundledSpecFilePath(relPath, language), target);
    console.log(`  ${relPath}`);
  }
}

/** Recognize an existing Apache-2.0 license for the header template (scaffold-37). */
export function hasApacheLicense(basePath: string): boolean {
  const file = join(basePath, "LICENSE");
  return lstatSync(file, { throwIfNoEntry: false })?.isFile() === true &&
    hashFile(file) === hashFile(join(getScaffoldDir(), "LICENSE"));
}

// SCAF-13.
export function getFrameworkSpecFiles(): readonly string[] {
  return FRAMEWORK_FILES;
}

// SCAF-20.
export function getSeedSpecFiles(): readonly string[] {
  return SEED_FILES;
}

function removeEmptyDirectories(dir: string): boolean {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return false;
  for (const entry of readdirSync(dir)) {
    removeEmptyDirectories(join(dir, entry));
  }
  if (readdirSync(dir).length === 0) {
    rmdirSync(dir);
    return true;
  }
  return false;
}


// SCAF-21.
export function getFileHistory(relPath: string): string[] {
  const manifestPath = join(getScaffoldDir(), ".file-history.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`File-history manifest not found: ${manifestPath}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8")) as Record<
    string,
    string[]
  >;
  return manifest[relPath] ?? [];
}

// Hash histories of bundled files that no longer ship (the legacy
// user/dev/test seeds), so migration can tell an untouched old seed
// from user-authored content.
export function getLegacyFileHistory(relPath: string): string[] {
  const manifestPath = join(getScaffoldDir(), ".legacy-file-history.json");
  if (!existsSync(manifestPath)) return [];
  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8")) as Record<
    string,
    string[]
  >;
  return manifest[relPath] ?? [];
}

/** isPristine over the legacy manifest (removed bundled paths). */
export function isLegacyPristine(
  basePath: string,
  relPath: string,
): PristineState {
  const target = join(basePath, relPath);
  if (!existsSync(target)) return "missing";
  return getLegacyFileHistory(relPath).includes(hashFile(target))
    ? "pristine"
    : "modified";
}

function getRecognizedFileHistory(
  relPath: string,
  language: ScaffoldLanguage,
  alsoRecognize: readonly ScaffoldLanguage[] = [],
): string[] {
  const history = new Set(getFileHistory(relPath));
  for (const lang of [language, ...alsoRecognize]) {
    if (lang === "en") continue;
    for (const hash of getFileHistory(getOverlayRelPath(lang, relPath))) {
      history.add(hash);
    }
  }
  return [...history];
}

function hashFile(path: string): string {
  return canonicalContentHash(readFileSync(path));
}

export function canonicalContentHash(data: Buffer): string {
  return `sha256-${createHash("sha256")
    .update(canonicalHashInput(data))
    .digest("hex")}`;
}

function canonicalHashInput(data: Buffer): Buffer | string {
  if (data.includes(0)) return data;
  return data.toString("utf-8").replace(/\r\n?/g, "\n");
}

// SCAF-22.
export function isPristine(
  basePath: string,
  relPath: string,
  language: ScaffoldLanguage = "en",
  alsoRecognize: readonly ScaffoldLanguage[] = [],
): PristineState {
  const target = join(basePath, relPath);
  if (!existsSync(target)) return "missing";
  return matchesHistory(hashFile(target), relPath, language, alsoRecognize)
    ? "pristine"
    : "modified";
}

function matchesHistory(
  hash: string,
  relPath: string,
  language: ScaffoldLanguage,
  alsoRecognize?: readonly ScaffoldLanguage[],
): boolean {
  return getRecognizedFileHistory(relPath, language, alsoRecognize).includes(hash);
}

/** A framework file as one read found it: where a write to it lands,
 * the version of the bytes read, and what they are. */
type FrameworkRead = {
  file: string;
  version: FileVersion;
  state: PristineState | "current";
};

type FrameworkIndicator =
  | "updated"
  | "unchanged"
  | "overwritten — user-modified";

// SCAF-14. Returns the framework paths that were overwritten while
// carrying unrecognized (user-modified) content, so the caller can warn
// before the run completes (SCAF-18).
export function overwriteFrameworkSpecFiles(
  basePath: string,
  language: ScaffoldLanguage = "en",
  alsoRecognize: readonly ScaffoldLanguage[] = [],
): string[] {
  // A file that cannot be replaced stops the run before any is (scaffold-43).
  for (const relPath of FRAMEWORK_FILES) {
    readFramework(basePath, relPath, language, alsoRecognize);
  }
  const replacedUserModified: string[] = [];
  for (const relPath of FRAMEWORK_FILES) {
    // A file changed meanwhile is read and judged again, once.
    const result =
      refreshFramework(basePath, relPath, language, alsoRecognize) ??
      refreshFramework(basePath, relPath, language, alsoRecognize);
    if (result === null) {
      throw new Error(
        `${relPath} keeps changing, so it was left as it is; run \`spex scaffold --update\` again once it is saved`,
      );
    }
    if (result === "overwritten — user-modified") replacedUserModified.push(relPath);
    console.log(`  ${relPath} (${result})`);
  }
  return replacedUserModified;
}

/** Replace a framework file under the version that was judged, or null
 * where it changed after that read. */
function refreshFramework(
  basePath: string,
  relPath: string,
  language: ScaffoldLanguage,
  alsoRecognize: readonly ScaffoldLanguage[],
): FrameworkIndicator | null {
  const { file, version, state } = readFramework(basePath, relPath, language, alsoRecognize);
  if (state === "current") return "unchanged";
  const template = readFileSync(getBundledSpecFilePath(relPath, language));
  try {
    if (version === null) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, template, { flag: "wx" });
    } else {
      writeVersionedBytes(file, template, version);
    }
  } catch (error) {
    const conflict = version === null
      ? (error as NodeJS.ErrnoException).code === "EEXIST"
      : error instanceof VersionConflictError;
    if (conflict) return null;
    throw error;
  }
  return state === "modified" ? "overwritten — user-modified" : "updated";
}

/** Read a framework file once and judge those bytes, throwing where
 * replacing them would lose them (scaffold-43). */
function readFramework(
  basePath: string,
  relPath: string,
  language: ScaffoldLanguage,
  alsoRecognize: readonly ScaffoldLanguage[],
): FrameworkRead {
  // The file a link names is settled before the read, so the bytes
  // judged are those of the file written.
  const file = settledTarget(join(basePath, relPath));
  const { bytes, version } = readVersioned(file);
  if (bytes === null) return { file, version, state: "missing" };
  const hash = canonicalContentHash(bytes);
  if (hash === hashFile(getBundledSpecFilePath(relPath, language))) {
    return { file, version, state: "current" };
  }
  if (matchesHistory(hash, relPath, language, alsoRecognize)) {
    return { file, version, state: "pristine" };
  }
  if (!isHeldByHead(file, bytes)) {
    const name = file === join(realpathSync(basePath), relPath)
      ? relPath
      : `${relPath} (${file})`;
    throw new Error(
      `${name} holds changes Git does not have, so it was left as it is; ` +
        "commit it (with `git add --force` where Git ignores it) and run " +
        "`spex scaffold --update` again",
    );
  }
  return { file, version, state: "modified" };
}

/** Where a write to a framework or agent file lands: `writeTarget`, or
 * the absent file a dangling link names, or the absent path itself. */
function settledTarget(path: string): string {
  const target = writeTarget(path);
  if (target !== null) return target;
  return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()
    ? settledTarget(resolve(realpathSync(dirname(path)), readlinkSync(path)))
    : path;
}

/** Whether the commit at HEAD holds exactly these bytes for `file`, as
 * Git would store them or as they stand: a file committed with CRLF line
 * endings is stored otherwise once `core.autocrlf` is on. Its status
 * cannot tell: it is empty for an ignored file. */
function isHeldByHead(file: string, bytes: Buffer): boolean {
  const git = (args: string[], input?: Buffer): string =>
    execFileSync("git", args, {
      cwd: dirname(file),
      encoding: "utf-8",
      input,
      stdio: ["pipe", "pipe", "ignore"],
    }).trim();
  let held: string;
  try {
    held = git(["rev-parse", "--verify", "--quiet", `HEAD:./${basename(file)}`]);
  } catch {
    return false; // HEAD has no such file, or there is no commit.
  }
  return held === git(["hash-object", "--stdin", `--path=${basename(file)}`], bytes) ||
    held === git(["hash-object", "--stdin", "--no-filters"], bytes);
}

export function refreshPristineSeeds(
  basePath: string,
  options: RefreshPristineSeedsOptions = {},
): void {
  const language = options.language ?? "en";
  for (const relPath of SEED_FILES) {
    let result: SeedIndicator | null = null;
    // A file changed meanwhile but still a bundled version is read
    // again; a customized one is kept (SCAF-23, DR-111).
    for (let attempt = 0; result === null; attempt++) {
      result = refreshSeed(basePath, relPath, language, options.alsoRecognize, attempt < 2);
    }
    console.log(`  ${relPath} (${result})`);
  }
}

function refreshSeed(
  basePath: string,
  relPath: string,
  language: ScaffoldLanguage,
  alsoRecognize: readonly ScaffoldLanguage[] | undefined,
  retry: boolean,
): SeedIndicator | null {
  const target = join(basePath, relPath);
  // Classify and authorize the write from the same read. A second read
  // here could give a later edit the earlier file's pristine status.
  const { bytes, version } = readVersioned(target);
  const source = getBundledSpecFilePath(relPath, language);
  try {
    if (bytes === null) {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target, constants.COPYFILE_EXCL);
      return "created";
    }
    const hash = canonicalContentHash(bytes);
    if (!matchesHistory(hash, relPath, language, alsoRecognize)) {
      return "kept — user-modified";
    }
    const template = readFileSync(source);
    if (hash === canonicalContentHash(template)) return "unchanged";
    writeVersionedBytes(writeTarget(target) ?? target, template, version);
    return "updated";
  } catch (error) {
    const conflict = bytes === null
      ? (error as NodeJS.ErrnoException).code === "EEXIST"
      : error instanceof VersionConflictError;
    if (conflict && isPristine(basePath, relPath, language, alsoRecognize) === "modified") {
      return "kept — user-modified";
    }
    if (conflict && retry) return null;
    throw error;
  }
}
