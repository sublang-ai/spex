// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-100, guards-101, guards-102), DR-270:
 * `spex guard bundle [--provers] <guard> <folder>` writes what the
 * agents drafting a guard are given, from the guard's files as
 * `spex verify` loads them, into a new or empty folder outside the
 * project. For the drafters: the items, the declaration's `values` and
 * `events`, the declaration in TLA+ and the code the rule depends on,
 * with one digest of the facts among them. For the provers: the items,
 * the declaration in TLA+, the translations and the statements to
 * prove. It checks nothing, runs no tool and writes nothing in the
 * project.
 */

import { createHash } from "node:crypto";
import { closeSync, fchmodSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Lexer } from "yaml";
import { misuse } from "../commands/run.js";
import { resolveBase } from "../resolve-base.js";
import { digest, itemLabel } from "./approval.js";
import { inside, leftOut } from "./copy.js";
import { declarationModule } from "./declaration.js";
import { listGuards, loadGuard, loadGuardCore, ofCodePath, type Binding } from "./files.js";
import type { GuardItems } from "./items.js";
import { statementFiles } from "./proofs.js";
import { codeDigest, mapDigest } from "./record.js";
import { GuardError, byText, mapping, parseYaml } from "./types.js";

const COMMAND = "guard bundle";

/** The two sections of a declaration the drafters read. */
const SECTIONS = ["values", "events"] as const;

function causeOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function refuse(cause: string): number {
  process.stderr.write(`spex ${COMMAND}: ${cause}\n`);
  return 1;
}

function refuseUse(cause: string): number {
  return refuse(misuse(COMMAND, cause).message);
}

/** Whether nothing stands at `path`; a path below a file has nothing
 * there either. */
function absent(path: string): boolean {
  try {
    return lstatSync(path, { throwIfNoEntry: false }) === undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOTDIR") return true;
    throw error;
  }
}

/** A path with every link in the part of it that exists followed, a
 * link that leads to a place that is not there yet too. */
function realPath(path: string, hops = 0): string {
  let known = resolve(path);
  const rest: string[] = [];
  while (absent(known) && dirname(known) !== known) {
    rest.unshift(known.slice(dirname(known).length).replace(/^[\\/]/, ""));
    known = dirname(known);
  }
  try {
    return join(realpathSync.native(known), ...rest);
  } catch (error) {
    if (hops >= 40 || absent(known) || !lstatSync(known).isSymbolicLink()) throw error;
    return join(realPath(resolve(dirname(known), readlinkSync(known)), hops + 1), ...rest);
  }
}

/**
 * Why a bundle cannot be written in `folder`, or null (guards-102): the
 * folder, links followed, lies in the project, a part of its path is a
 * file, or it holds an entry already. A bundle replaces nothing.
 */
function folderFault(root: string, folder: string): string | null {
  const real = realPath(folder);
  if (inside(realpathSync.native(root), real)) return "the folder lies in the project \u2014 name a folder outside it";
  let standing = real;
  while (absent(standing) && dirname(standing) !== standing) standing = dirname(standing);
  if (!statSync(standing).isDirectory()) return "the folder is a file or lies below one \u2014 name a new or empty folder";
  if (standing === real && readdirSync(real).length > 0) return "the folder is not empty \u2014 name a new or empty folder";
  return null;
}

/**
 * The `values` and `events` of a declaration as its file writes them
 * (guards-100): each from the comment lines that stand directly above
 * its key to the line before the next top-level key's. A key that is
 * not written plainly at the start of a line, with or without white
 * space before its colon, cannot be told from what surrounds it, and
 * is refused. So are two sections that do not read alone as they do
 * in the file, as with an alias to an anchor under another key: they
 * are handed over without the file's other keys.
 */
export function declaredSections(text: string): string {
  // A byte order mark says how the file is encoded and is no part of
  // its first line.
  const lines = text.replace(/^\uFEFF/, "").split("\n");
  const keys: { name: string; from: number }[] = [];
  lines.forEach((line, at) => {
    const name = /^([A-Za-z][A-Za-z0-9_-]*)[ \t]*:(?:\s|$)/.exec(line)?.[1];
    if (name === undefined) return;
    let from = at;
    while (from > 0 && lines[from - 1]!.startsWith("#")) from -= 1;
    keys.push({ name, from });
  });
  const whole = mapping(parseYaml(text));
  const declared = Object.keys(whole);
  if (keys.length !== declared.length || keys.some((key, at) => key.name !== declared[at])) {
    throw new GuardError("its top-level keys cannot be told apart as written \u2014 write each at the start of a line of its own");
  }
  const parts: string[] = [];
  keys.forEach((key, at) => {
    if (!(SECTIONS as readonly string[]).includes(key.name)) return;
    const part = lines.slice(key.from, keys[at + 1]?.from ?? lines.length);
    while (part.length > 0 && part[part.length - 1]!.trim() === "") part.pop();
    parts.push(part.join("\n"));
  });
  const sections = `${parts.join("\n")}\n`;
  let alone: unknown;
  try {
    alone = parseYaml(sections);
  } catch {
    alone = undefined;
  }
  const read = alone !== null && typeof alone === "object" ? (alone as Record<string, unknown>) : {};
  if (SECTIONS.some((name) => !isDeepStrictEqual(read[name], whole[name]))) {
    throw new GuardError("its values and events do not read the same without its other keys \u2014 write no alias in them to an anchor under another key");
  }
  return sections;
}

/** Each comment of a YAML text, from its `#` to the end of its line
 * without the white space there, in the text's order. */
export function commentsOf(text: string): string[] {
  return [...new Lexer().lex(text)].filter((token) => token.startsWith("#")).map((token) => token.trimEnd());
}

/** Every file under `path` as a copy reads it (guards-12): links
 * followed, the entries a copy leaves out left out, and no file whose
 * links lead under `guards/`. */
function walk(root: string, base: string, guards: string, path: string, found: Set<string>, held: readonly string[] = []): void {
  const from = join(root, ...path.split("/"));
  const stat = statSync(from);
  const real = realpathSync.native(from);
  if (!inside(base, real)) throw new GuardError(`${path} leads out of the project`);
  if (stat.isDirectory()) {
    if (held.includes(real)) throw new GuardError(`${path} links back to a folder that holds it`);
    for (const name of readdirSync(from).sort(byText)) {
      if (!leftOut(name)) walk(root, base, guards, `${path}/${name}`, found, [...held, real]);
    }
  } else if (stat.isFile() && !inside(guards, real)) found.add(path);
}

/**
 * The files of the code the rule depends on, each by its path from the
 * root with its bytes, in path order, with their digest: the files the
 * code digest counts (guards-75). The digest of what was read is held
 * to that digest, so that a bundle never holds another set of files
 * than a run would digest, and is the one the facts count, so that
 * they speak of the bytes the bundle holds.
 */
function codeFiles(root: string, binding: Binding): { files: Map<string, Buffer>; digest: string } {
  const base = realpathSync.native(root);
  const guards = realpathSync.native(join(root, "guards"));
  const found = new Set<string>();
  for (const path of binding.files) walk(root, base, guards, path, found);
  const files = new Map<string, Buffer>();
  const digests = new Map<string, string>();
  for (const path of [...found].sort(byText)) {
    if (path.startsWith(`${binding.folder}/`) || !ofCodePath(root, binding, path)) continue;
    const bytes = readFileSync(join(root, ...path.split("/")));
    files.set(path, bytes);
    digests.set(path, sha256(bytes));
  }
  const digest = mapDigest(digests);
  if (digest !== codeDigest(root, binding)) {
    throw new GuardError("the code the rule depends on changed while it was read \u2014 run again");
  }
  return { files, digest };
}

/** The items as files: the rule, the guard item and each item either
 * cites, each as the approval record digests it (guards-14), with a
 * newline at its end. */
function itemFiles(items: GuardItems): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  files.set("rule.md", Buffer.from(`${items.behavior.text}\n`, "utf8"));
  files.set("guard-item.md", Buffer.from(`${items.guard.text}\n`, "utf8"));
  for (const item of items.cited) files.set(`cited/${item.id}.md`, Buffer.from(`${item.text}\n`, "utf8"));
  return files;
}

/** Make `folder` with the folders above it that are not there, and
 * note in `made` each one this call made, the outermost first. */
function makeFolder(folder: string, made: string[]): void {
  const missing: string[] = [];
  for (let at = folder; absent(at) && dirname(at) !== at; at = dirname(at)) missing.unshift(at);
  for (const one of missing) {
    try {
      mkdirSync(one);
      made.push(one);
    } catch (error) {
      // Made by another program meanwhile: it is not this call's.
      if ((error as NodeJS.ErrnoException | null)?.code !== "EEXIST") throw error;
    }
  }
}

/** Write `files` under `folder`, each read-only and none in the place
 * of a file that is there, creating the folder where it is not there.
 * A file is this call's from the moment it is made, written in part or
 * whole, and permission to write is taken from that file, whatever
 * stands at its path by then. Where one of them cannot be written,
 * what stands at the path of each file this call made is removed
 * again, and each folder it made that then holds nothing, so that no
 * part of a bundle is left and no other path is touched (guards-102). */
function writeBundle(folder: string, files: ReadonlyMap<string, Buffer>): void {
  const wrote: string[] = [];
  const made: string[] = [];
  try {
    for (const [path, bytes] of files) {
      const to = join(folder, ...path.split("/"));
      makeFolder(dirname(to), made);
      const file = openSync(to, "wx");
      wrote.push(to);
      try {
        writeFileSync(file, bytes);
        fchmodSync(file, 0o444);
      } catch (error) {
        try {
          closeSync(file);
        } catch {
          // The first failure is the one to report.
        }
        throw error;
      }
      closeSync(file);
    }
  } catch (error) {
    // The first failure is the one to report, whatever stays behind.
    for (const file of wrote.reverse()) {
      try {
        rmSync(file, { force: true });
      } catch {
        // Left where it is.
      }
    }
    for (const one of made.reverse()) {
      try {
        rmdirSync(one);
      } catch {
        // It holds an entry that is not this call's.
      }
    }
    throw error;
  }
}

/**
 * `spex guard bundle [--provers] <guard> <folder>` (guards-100,
 * guards-101, guards-102). Returns the exit status: 0 with the bundle
 * written, else 1 with the cause on standard error and nothing
 * written.
 */
export async function bundle(words: string[]): Promise<number> {
  let provers = false;
  const args: string[] = [];
  for (let at = 0; at < words.length; at++) {
    const word = words[at]!;
    if (word === "--") {
      args.push(...words.slice(at + 1));
      break;
    }
    if (word === "--provers") provers = true;
    else if (word.startsWith("-") && word !== "-") return refuseUse(`unknown option ${word}`);
    else args.push(word);
  }
  if (args.length < 1) return refuseUse("missing <guard>");
  if (args.length < 2) return refuseUse("missing <folder>");
  if (args.length > 2) return refuseUse(`unexpected argument ${args[2]}`);
  const [name, folder] = args as [string, string];

  let root: string;
  try {
    root = resolveBase(undefined);
    if (!listGuards(root).includes(name)) return refuse(`${name} is no guard under guards/`);
  } catch (error) {
    return refuse(causeOf(error));
  }
  try {
    const fault = folderFault(root, folder);
    if (fault !== null) return refuse(`${folder}: ${fault}`);
  } catch (error) {
    return refuse(`${folder}: ${causeOf(error)}`);
  }

  const files = new Map<string, Buffer>();
  const said: string[] = [];
  try {
    if (provers) {
      const guard = loadGuard(root, name);
      const first = guard.translations[0]!.name;
      for (const [path, bytes] of itemFiles(guard.items)) files.set(path, bytes);
      for (const [file, text] of Object.entries(statementFiles(guard, first, guard.translations))) {
        files.set(`statements/${file}`, Buffer.from(text, "utf8"));
      }
      said.push(
        `Provers' bundle of ${name}: ${resolve(folder)}`,
        `Translations: ${guard.translations.map((one) => one.name).join(", ")}`,
        `First in name order: ${first}`,
      );
    } else {
      const core = loadGuardCore(root, name, undefined, true);
      const { binding, items } = core;
      const declarationFile = `${binding.folder}/binding.yaml`;
      const text = readFileSync(join(root, ...declarationFile.split("/")));
      if (sha256(text) !== binding.loaded[declarationFile]) throw new GuardError(`${declarationFile}: changed while it was read \u2014 run again`);
      let sections: string;
      try {
        sections = declaredSections(text.toString("utf8"));
      } catch (error) {
        throw error instanceof GuardError ? new GuardError(`${declarationFile}: ${error.message}`) : error;
      }
      const inTla = declarationModule(binding, binding.name);
      const code = codeFiles(root, binding);
      for (const [path, bytes] of itemFiles(items)) files.set(path, bytes);
      files.set("declaration.yaml", Buffer.from(sections, "utf8"));
      files.set("Declaration.tla", Buffer.from(inTla, "utf8"));
      for (const [path, bytes] of code.files) files.set(`code/${path}`, bytes);

      // The facts the drafters read (DR-257): the items, the
      // declaration in TLA+, which holds no declared value, the
      // comments of its two sections and the code. The guard file and
      // the declared values are no fact a translation may rest on.
      const facts = new Map<string, string>();
      for (const item of [items.guard, items.behavior, ...items.cited]) facts.set(itemLabel(item.id), digest(item.text));
      facts.set("Declaration.tla", sha256(Buffer.from(inTla, "utf8")));
      facts.set("comments", sha256(Buffer.from(commentsOf(sections).map((comment) => `${comment}\n`).join(""), "utf8")));
      facts.set("code", code.digest);
      said.push(
        `Drafters' bundle of ${name}: ${resolve(folder)}`,
        `Rule: ${items.behavior.id}`,
        `Guard item: ${items.guard.id}`,
        `Cited items: ${items.cited.length === 0 ? "none" : items.cited.map((item) => item.id).join(", ")}`,
        `Code: ${code.files.size} file${code.files.size === 1 ? "" : "s"}`,
        `Facts: ${mapDigest(facts)}`,
      );
    }
  } catch (error) {
    return refuse(`${name} cannot be read \u2014 ${causeOf(error)}`);
  }

  try {
    writeBundle(resolve(folder), files);
  } catch (error) {
    return refuse(`${folder}: ${causeOf(error)}`);
  }
  process.stdout.write(`${said.join("\n")}\n`);
  return 0;
}
