// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-1, guards-3, guards-10, guards-18), DR-252:
 * a guard's files. A binding's declaration
 * (`guards/bindings/<name>/binding.yaml`) names the values, the
 * events with their params and effects, the files a run copies, the
 * code the rule depends on among them and the commands that build the
 * copy. The guard file
 * (`guards/<guard>/guard.yaml`) names the binding, fixes the time
 * limit and holds each case of the guard item again as steps. Each
 * translation's proofs are `guards/<guard>/proofs/<name>_proofs.tla`.
 * `loadGuard` reads everything one guard is made of into one checked object, or
 * throws a GuardError naming the file or item and the cause.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { digest, itemLabel, sortInputs, type Inputs } from "./approval.js";
import { inside, leftOut } from "./copy.js";
import { guardItems, readItems, type GuardItems, type ItemCase, type ItemIndex } from "./items.js";
import { checkNames } from "./declaration.js";
import { parsePatch, type Patch } from "./patch.js";
import { translationNameFault, type Translation } from "./translation.js";
import {
  GuardError,
  byText,
  decodeFields,
  eventFault,
  fieldFault,
  mapping,
  mappingOrNone,
  parseType,
  parseYaml,
  showData,
  vocabulary,
  within,
  type Case,
  type Declaration,
  type EventDeclaration,
  type Order,
  type Step,
  type Type,
} from "./types.js";

/** What binding.yaml declares. */
export type BindingDeclaration = Declaration & {
  /** Project files and folders a run copies, relative to the root.
   * Empty where the declaration names none: no copy can then be made
   * (guards-36). */
  files: string[];
  /** The code the rule depends on, as `code` names it: files and
   * folders among `files`, relative to the root. Empty where `code` is
   * left out or names no path: every file of `files` but a probe is
   * then the code (guards-3); `isCode` says which a path is. */
  code: string[];
  /** Commands run in the copy, in order, each an argv list. */
  commands: string[][];
  /** Each probe, a file relative to the root written with `/`, in the
   * declaration's order; empty where it names none. */
  probes: string[];
  /** The command that runs the project's tests with the probes on, as
   * an argv list; null where it names none. */
  tests: string[] | null;
  /** Each sink, a text no copied file may hold unless held apart
   * (guards-83), as `sinks` lists them; empty where it names none. */
  sinks: string[];
  /** The files held apart from the search for a sink, as `apart`
   * names them: files and folders among `files`, relative to the root;
   * empty where it names none. */
  apart: string[];
};

/** What a binding has to cause or record the events: a module, probes
 * with the test command, both, or neither. */
export type BindingKind = "module" | "probes" | "both" | "neither";

/** A binding as loaded from its folder. */
export type Binding = BindingDeclaration & {
  name: string;
  /** `guards/bindings/<name>`. */
  folder: string;
  /** Every file under the folder, relative to the root, in order. */
  folderFiles: string[];
  /** The SHA-256 of the bytes each file of the folder and each probe
   * outside it held when the binding was loaded, by its path: every
   * copy of a run is held to these (guards-12). */
  loaded: Record<string, string>;
  /** The folder holds a `binding.mjs`. Without one the guard still
   * loads, and the checks on the code find a failing binding
   * (guards-36). */
  module: boolean;
  /** By its module and its test command. */
  kind: BindingKind;
};

/** The limits: the seconds each run of a tool and each command may
 * take. */
export type Limits = { seconds: number };

/** What guard.yaml holds: `entries` are its `cases` as written, in
 * the file's order. */
export type GuardFile = { binding: string; limits: Limits; entries: { label: string; steps: Step[] }[] };

/** A kept fault. */
export type Fault = { name: string; file: string; patch: Patch };

/** A translation's proofs, `guards/<guard>/proofs/<name>_proofs.tla`.
 * No approval input: every run checks them again. */
export type Proof = {
  /** The translation's name. */
  name: string;
  /** Its file, relative to the root, with `/`. */
  file: string;
  text: string;
};

/** A guard that loads but for its translations: it has none yet. Its
 * declaration is there for `spex verify --output` to leave in TLA+. */
export class NoTranslation extends GuardError {
  constructor(
    message: string,
    readonly binding: Binding,
  ) {
    super(message);
  }
}

/** Everything one guard is made of, loaded and checked. */
export type Guard = {
  /** The guard item's ID, which is also the folder's name. */
  name: string;
  root: string;
  /** `guards/<name>`. */
  folder: string;
  items: GuardItems;
  binding: Binding;
  limits: Limits;
  /** The guard item's cases with their steps, in the item's order. */
  cases: Case[];
  /** In name order; at least one, and two or more for the guard to pass. */
  translations: Translation[];
  /** In name order; may be empty. */
  faults: Fault[];
  /** The digest of each file of the guard's `faults/` folder, by its
   * path from the root, as its bytes were loaded (guards-75). */
  faultFiles: ReadonlyMap<string, string>;
  /** In name order, each of a translation; a translation may have
   * none. */
  proofs: Proof[];
  /** The digest of every approval input, labels in order: the guard
   * item, the behavior item and each item they cite, no file (guards-14). */
  inputs: Inputs;
  /** Digests of the exact bytes loaded for checking, by record label. */
  modelFiles: ReadonlyMap<string, string>;
};

const FOLDER_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// ---------------------------------------------------------------
// binding.yaml
// ---------------------------------------------------------------

function typedFields(raw: unknown, vocab: ReturnType<typeof vocabulary>): Record<string, Type> {
  const fields: Record<string, Type> = {};
  for (const [name, type] of Object.entries(mappingOrNone(raw))) {
    within(name, () => {
      const fault = fieldFault(name);
      if (fault !== null) throw new GuardError(fault);
      fields[name] = parseType(type, vocab);
    });
  }
  return fields;
}

/** The error for an entry of `files` or `code` that is `guards` or
 * under it. */
function underGuards(entry: string, key = "files"): string {
  return `${key}: '${entry}' is under guards/; a binding's folder is copied by itself and is no code under test`;
}

/** The paths of `files`, or of `code`, which is held to the same
 * rules (guards-3): each inside the project, written with `/`, in no
 * `node_modules` or `.git` folder, not under guards/ and listed once.
 * Left out, or `null`, is none. */
function parsePaths(data: unknown, key: "files" | "code" | "apart"): string[] {
  if (data !== undefined && data !== null && !Array.isArray(data)) {
    throw new GuardError(key === "files" ? "files: expected a list of paths to copy" : `${key}: expected a list of paths`);
  }
  const paths: string[] = [];
  for (const raw of (data ?? []) as unknown[]) {
    if (typeof raw !== "string") throw new GuardError(`${key}: expected a path, found ${showData(raw)}`);
    const path = raw.replace(/^(\.\/)+/, "").replace(/\/+$/, "");
    const parts = path.split("/");
    const outside =
      path === "" || path === "." || raw.startsWith("/") || /^[A-Za-z]:/.test(raw) || raw.includes("\\") ||
      parts.includes("..") || parts.includes(".") || parts.includes("");
    if (outside) {
      throw new GuardError(`${key}: '${raw}' must be a path inside the project, written with '/'`);
    }
    if (parts.includes("node_modules") || parts.includes(".git")) {
      throw new GuardError(`${key}: '${raw}' is in a node_modules or .git folder, which a run never copies`);
    }
    // The binding's own folder is copied by itself, and no kept fault
    // may reach a binding or a guard.
    if (parts[0] === "guards") throw new GuardError(underGuards(raw, key));
    if (paths.includes(path)) throw new GuardError(`${key}: '${raw}' is listed twice`);
    paths.push(path);
  }
  return paths;
}

/** A set's order as binding.yaml writes it: `text`, or
 * `{ parts: "<separator>" }` with one or more printable ASCII
 * characters. */
function parseOrder(data: unknown): Order {
  if (data === "text") return { rule: "text" };
  const bad = (): never => {
    throw new GuardError(`order must be text or { parts: "<separator>" }, found ${showData(data)}`);
  };
  if (typeof data !== "object" || data === null || Array.isArray(data)) return bad();
  const entry = data as Record<string, unknown>;
  if (Object.keys(entry).length !== 1 || !Object.hasOwn(entry, "parts")) return bad();
  const separator = entry.parts;
  if (typeof separator !== "string" || !/^[\x20-\x7e]+$/.test(separator)) {
    throw new GuardError(`order: parts must be one or more printable ASCII characters, found ${showData(separator)}`);
  }
  return { rule: "parts", separator };
}

/** Read binding.yaml's text. Errors carry no file name; the caller
 * adds it. */
export function parseBinding(text: string): BindingDeclaration {
  const top = mapping(parseYaml(text), ["format", "values", "events", "files", "code", "commands", "probes", "tests", "sinks", "apart"]);
  if (top.format !== 1) throw new GuardError("format must be 1");

  const sets: Record<string, string[]> = {};
  const orders: Record<string, Order> = {};
  for (const [set, raw] of Object.entries(within("values", () => mappingOrNone(top.values)))) {
    within(`values ${set}`, () => {
      // The earlier form, a bare list, held both the set and its
      // order; it is refused with the form that replaces it.
      if (Array.isArray(raw)) {
        throw new GuardError(
          `a set is written as a mapping, not a list: declared: [<the declared values>], with order: text or order: { parts: "<separator>" } where the set is ordered`,
        );
      }
      const entry = mapping(raw, ["declared", "order"]);
      if (!Array.isArray(entry.declared)) {
        throw new GuardError(`declared: expected a list of values, found ${showData(entry.declared)}`);
      }
      sets[set] = entry.declared as string[];
      if (entry.order !== undefined) orders[set] = parseOrder(entry.order);
    });
  }
  const vocab = vocabulary(sets, orders);

  const events: Record<string, EventDeclaration> = {};
  const declared = within("events", () => mapping(top.events));
  for (const [event, raw] of Object.entries(declared)) {
    within(`event ${event}`, () => {
      const fault = eventFault(event);
      if (fault !== null) throw new GuardError(fault);
      const entry = mappingOrNone(raw, ["params", "effect"]);
      events[event] = {
        params: within("params", () => typedFields(entry.params, vocab)),
        effect: within("effect", () => typedFields(entry.effect, vocab)),
      };
    });
  }
  if (Object.keys(events).length === 0) throw new GuardError("events: a binding declares at least one event");
  // The names the declaration in TLA+ would define must be free.
  checkNames({ vocabulary: vocab, events });

  // A declaration may name no files: it loads, and no copy can then
  // be made (guards-36).
  const files = parsePaths(top.files, "files");
  const code = parsePaths(top.code, "code");

  const commands: string[][] = [];
  if (top.commands !== undefined && top.commands !== null) {
    if (!Array.isArray(top.commands)) throw new GuardError("commands: expected a list of commands");
    for (const [index, raw] of (top.commands as unknown[]).entries()) {
      const ok =
        Array.isArray(raw) && raw.length > 0 && raw.every((word) => typeof word === "string") && raw[0] !== "";
      if (!ok) {
        throw new GuardError(
          `commands: command ${index + 1} must be a list of words, the program first, found ${showData(raw)}`,
        );
      }
      commands.push(raw as string[]);
    }
  }

  const probes = parseProbes(top.probes);
  const tests = parseTests(top.tests);
  if (probes.length > 0 && tests === null) {
    throw new GuardError(
      "probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, …]",
    );
  }
  if (tests !== null && probes.length === 0) {
    throw new GuardError("tests: a binding with a test command names each probe, as probes: [<path>, …]");
  }
  const sinks = parseSinks(top.sinks);
  // `apart` stands only with `sinks` (guards-3).
  if (top.apart !== undefined && sinks.length === 0) {
    throw new GuardError("apart: a binding holds files apart only from the search for its sinks, as sinks: [<text>, …]");
  }
  const apart = parsePaths(top.apart, "apart");
  return { vocabulary: vocab, events, files, code, commands, probes, tests, sinks, apart };
}

/** `sinks`: one text or more, each of printable ASCII with no space at
 * either end; none where the key is left out (guards-3). */
function parseSinks(data: unknown): string[] {
  if (data === undefined) return [];
  const ok =
    Array.isArray(data) && data.length > 0 &&
    data.every((sink) => typeof sink === "string" && /^[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?$/.test(sink));
  if (!ok) {
    throw new GuardError(
      `sinks: expected a list of one text or more, each printable ASCII with no space at either end, found ${showData(data)}`,
    );
  }
  return data as string[];
}

/** `probes`: one path or more, each inside the project and written
 * with `/`, each once; none where the key is left out. */
function parseProbes(data: unknown): string[] {
  if (data === undefined) return [];
  if (!Array.isArray(data) || data.length === 0 || !data.every((path) => typeof path === "string")) {
    throw new GuardError(`probes: expected a list of one path or more, found ${showData(data)}`);
  }
  const probes: string[] = [];
  for (const path of data as string[]) {
    const parts = path.split("/");
    const outside =
      path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.includes("\\") ||
      parts.some((part) => ["", ".", "..", "node_modules", ".git"].includes(part));
    if (outside) throw new GuardError(`probes: '${path}' must be a path inside the project, written with '/'`);
    if (probes.includes(path)) throw new GuardError(`probes: '${path}' is listed twice`);
    probes.push(path);
  }
  return probes;
}

/** `tests`: one command as an entry of `commands` is written; null
 * where the key is left out. */
function parseTests(data: unknown): string[] | null {
  if (data === undefined) return null;
  const ok = Array.isArray(data) && data.length > 0 && data.every((word) => typeof word === "string") && data[0] !== "";
  if (!ok) {
    throw new GuardError(`tests: expected one command, a list of one word or more, the program first, found ${showData(data)}`);
  }
  return data as string[];
}

/** Why a probe of the binding in `folder` cannot be one, or null: it
 * is no file, leads out of the project, whose real path is `base`, is
 * not copied, or is the binding's own declaration or module. */
function probeFault(root: string, base: string, folder: string, files: readonly string[], path: string): string | null {
  if (!isFile(abs(root, path))) return `probes: '${path}' is no file of the project`;
  if (!inside(base, realpathSync.native(abs(root, path)))) return `probes: '${path}' leads out of the project`;
  if (!path.startsWith(`${folder}/`) && !amongFiles(files, path)) {
    return `probes: '${path}' is not copied: list it under files, or keep it in the binding's folder`;
  }
  if (path === `${folder}/binding.yaml` || path === `${folder}/binding.mjs`) {
    return `probes: '${path}' is the binding's declaration or its module`;
  }
  return null;
}

function abs(root: string, path: string): string {
  return join(root, ...path.split("/"));
}

/** The names in a folder, in order, without `.DS_Store`. */
function names(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name !== ".DS_Store")
    .sort(byText);
}

function isDir(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

/** Every file under `folder` (relative to the root), in order,
 * leaving out the entries a copy leaves out, whatever they are, so
 * that a copy holds exactly these files of the folder. An entry that
 * leads out of the project, whose real path is `base`, is refused as
 * a copy refuses it (guards-3). */
function filesUnder(root: string, base: string, folder: string): string[] {
  const found: string[] = [];
  for (const name of names(abs(root, folder))) {
    if (leftOut(name)) continue;
    const path = `${folder}/${name}`;
    if (existsSync(abs(root, path)) && !inside(base, realpathSync.native(abs(root, path)))) {
      throw new GuardError(`${path} leads out of the project`);
    }
    if (isDir(abs(root, path))) found.push(...filesUnder(root, base, path));
    else found.push(path);
  }
  return found.sort(byText);
}

/** The SHA-256, in hex, of a file's bytes as they are. */
function bytesDigest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Whether `path` is `entry` or under it, by real path, links
 * followed. */
function reaches(entry: string, path: string): boolean {
  return path === entry || path.startsWith(entry + sep);
}

/**
 * Load the binding `guards/bindings/<name>`, noting the digest each
 * file of its folder and each probe outside it has now, which every
 * copy of a run is held to (guards-12). A folder with no `binding.mjs`
 * still loads. Every error is a GuardError starting with the file.
 */
export function loadBinding(root: string, name: string): { binding: Binding } {
  const folder = `guards/bindings/${name}`;
  if (!FOLDER_NAME_RE.test(name)) throw new GuardError(`'${name}' cannot be a binding's name`);
  if (!isDir(abs(root, folder))) throw new GuardError(`${folder}: no such binding`);
  const declarationFile = `${folder}/binding.yaml`;
  if (!isFile(abs(root, declarationFile))) throw new GuardError(`${declarationFile}: not found`);

  const base = realpathSync.native(root);
  const folderFiles = filesUnder(root, base, folder);
  // No prototype, so that a path named __proto__ is a key of its own.
  const loaded = Object.create(null) as Record<string, string>;
  let text = "";
  for (const path of folderFiles) {
    const bytes = readFileSync(abs(root, path));
    loaded[path] = bytesDigest(bytes);
    if (path === declarationFile) text = bytes.toString("utf8");
  }
  const declaration = within(declarationFile, () => {
    const parsed = parseBinding(text);
    // Where names differ only in case, or through a link, an entry
    // may lead under guards/ without saying so.
    const guards = realpathSync.native(abs(root, "guards"));
    const real = (key: "files" | "code" | "apart", path: string): string => {
      if (!existsSync(abs(root, path))) throw new GuardError(`${key}: '${path}' is not in the project`);
      const found = realpathSync.native(abs(root, path));
      if (reaches(guards, found)) throw new GuardError(underGuards(path, key));
      // A link is followed only where it leads: a path that leads out
      // of the project names files a fresh checkout would lack.
      if (!inside(base, found)) throw new GuardError(`${key}: '${path}' leads out of the project`);
      return found;
    };
    const copied = parsed.files.map((path) => real("files", path));
    // The code the rule depends on is among what a run copies, links
    // followed, so a kept fault held to it changes copied code alone.
    // A path of `apart` is held to the rules of a path of `code`.
    for (const key of ["code", "apart"] as const) {
      for (const path of parsed[key]) {
        const found = real(key, path);
        if (!copied.some((entry) => reaches(entry, found))) {
          throw new GuardError(`${key}: '${path}' is not among the files a run copies`);
        }
      }
    }
    for (const path of parsed.probes) {
      const fault = probeFault(root, base, folder, parsed.files, path);
      if (fault !== null) throw new GuardError(fault);
    }
    return parsed;
  });
  // A probe outside the binding's folder is held by its own path.
  for (const path of declaration.probes) {
    if (!path.startsWith(`${folder}/`)) loaded[path] = bytesDigest(readFileSync(abs(root, path)));
  }
  // One listing decides what the binding has and what a copy holds.
  const module = folderFiles.includes(`${folder}/binding.mjs`);
  const tested = declaration.tests !== null;
  const kind: BindingKind = module ? (tested ? "both" : "module") : tested ? "probes" : "neither";
  return { binding: { ...declaration, name, folder, folderFiles, loaded, module, kind } };
}

/**
 * The first of `paths`, each read under `folder` at the path it has
 * from the root, whose bytes' digest is not the one the binding noted
 * when it was loaded (guards-12), or null where every one is as it
 * was. A file that is not there, cannot be read or was not noted has
 * changed.
 */
export function changedSinceLoaded(loaded: Readonly<Record<string, string>>, folder: string, paths: readonly string[]): string | null {
  for (const path of paths) {
    let found: string | null;
    try {
      found = bytesDigest(readFileSync(abs(folder, path)));
    } catch {
      found = null;
    }
    if (found === null || !Object.hasOwn(loaded, path) || found !== loaded[path]) return path;
  }
  return null;
}

/**
 * Whether `path`, relative to the root and written with `/`, is a
 * file of the code the rule depends on (guards-3): in no
 * `node_modules` or `.git` folder, its real path one of the binding's
 * `files` or under one, no probe, and, where `code` names a path, its
 * real path one of those or under one. Every side is compared by real
 * path, links followed, as the declaration's paths are when it loads,
 * so a path written through a link is the file it reaches (guards-11).
 * A path that does not exist is resolved through the nearest folder
 * above it that does.
 */
export function isCode(root: string, binding: BindingDeclaration, path: string): boolean {
  if (!amongFilesReal(root, binding.files, path) || isProbeOf(root, binding, path)) return false;
  if (binding.code.length === 0) return true;
  const real = realOf(root, path);
  return binding.code.some((entry) => existsSync(abs(root, entry)) && reaches(realpathSync.native(abs(root, entry)), real));
}

/**
 * Whether `path` is a file of the code the rule depends on as the code
 * digest counts it (guards-3, guards-75): as `isCode` finds it, by real
 * path, or by its words, a path under an entry of `files`, and of
 * `code` where it names one, and no probe. The second takes in a path
 * that is no longer there, which an agent's command may have removed
 * (guards-65), and one that cannot be resolved counts.
 */
export function ofCodePath(root: string, binding: BindingDeclaration, path: string): boolean {
  try {
    return ofCodePathOrThrow(root, binding, path);
  } catch {
    return true;
  }
}

/** As `ofCodePath`, but a path that cannot be resolved throws what the
 * system said, for the sink search to name it (guards-83). */
function ofCodePathOrThrow(root: string, binding: BindingDeclaration, path: string): boolean {
  if (isCode(root, binding, path)) return true;
  const parts = path.split("/");
  if (parts.includes("node_modules") || parts.includes(".git")) return false;
  if (!binding.files.some((folder) => under(folder, path))) return false;
  if (binding.code.length > 0 && !binding.code.some((folder) => under(folder, path))) return false;
  // The fallback by name must still exclude a link to a probe.
  return binding.probes.length === 0 || !isProbeOf(root, binding, path);
}

/** Whether `path` is `folder` or under it, by its words. */
function under(folder: string, path: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/**
 * The error of the search for a sink (guards-83), without the
 * declaration's name, or null where no file searched holds one. The
 * files searched are those a run copies of `files`, links followed and
 * entries left out as a copy leaves them; a file is held apart where it
 * is of the code the rule depends on, a probe, under `guards/`, links
 * followed, or a path of `apart` or under one, by its words or where it
 * leads. A file whose place cannot be resolved is named with the
 * system's words. A file holds a sink where
 * its bytes hold the sink's bytes, wherever they stand. The first file
 * in sorted order is named, with the first sink `sinks` lists that it
 * holds; a file that cannot be read is named with the system's words.
 */
export function sinkFault(root: string, binding: BindingDeclaration): string | null {
  if (binding.sinks.length === 0) return null;
  const base = realpathSync.native(root);
  const guards = existsSync(abs(root, "guards")) ? realpathSync.native(abs(root, "guards")) : null;
  const apart = binding.apart.filter((path) => existsSync(abs(root, path))).map((path) => realpathSync.native(abs(root, path)));
  const found = new Set<string>();
  const failed = new Map<string, string>();
  const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));
  const walk = (path: string, held: readonly string[]): void => {
    let real: string;
    let directory: boolean;
    let file: boolean;
    try {
      real = realpathSync.native(abs(root, path));
      const stat = statSync(abs(root, path));
      directory = stat.isDirectory();
      file = stat.isFile();
    } catch (error) {
      failed.set(path, said(error));
      found.add(path);
      return;
    }
    // A copy refuses what leads out of the project or back into a
    // folder that holds it.
    if (!inside(base, real) || held.includes(real)) return;
    if (!directory) {
      // A copy holds files and folders alone. A file is held apart by
      // where it leads, links followed: under guards/ or a path of
      // apart. A folder that stands there is still walked, as a copy
      // walks it, for a link in it can lead out again.
      // A path of apart holds a file by its words too, as a path of code
      // does, so a copied file there that links elsewhere stays apart.
      if (!file || (guards !== null && inside(guards, real))) return;
      if (apart.some((entry) => reaches(entry, real)) || binding.apart.some((entry) => under(entry, path))) return;
      found.add(path);
      return;
    }
    let entries: string[];
    try {
      entries = readdirSync(abs(root, path)).sort(byText);
    } catch (error) {
      failed.set(path, said(error));
      found.add(path);
      return;
    }
    for (const name of entries) if (!leftOut(name)) walk(`${path}/${name}`, [...held, real]);
  };
  for (const path of binding.files) walk(path, []);
  const sinks = binding.sinks.map((sink) => Buffer.from(sink, "latin1"));
  for (const path of [...found].sort(byText)) {
    if (failed.has(path)) return `sinks: ${path}: ${failed.get(path)}`;
    // Of the code as the code digest counts it (guards-75), a probe
    // left out of both.
    // A file whose place cannot be resolved is named, never taken for
    // code.
    try {
      if (ofCodePathOrThrow(root, binding, path) || isProbeOf(root, binding, path)) continue;
    } catch (error) {
      return `sinks: ${path}: ${said(error)}`;
    }
    let bytes: Buffer;
    try {
      bytes = readFileSync(abs(root, path));
    } catch (error) {
      return `sinks: ${path}: ${said(error)}`;
    }
    const at = sinks.findIndex((sink) => bytes.includes(sink));
    if (at >= 0) {
      return `sinks: ${path} holds '${binding.sinks[at]}' outside the code the rule depends on — list it under code, or under apart`;
    }
  }
  return null;
}

/** Whether `path` has no `node_modules` or `.git` part and its real
 * path is an entry of `files` or under one, each by real path. */
function amongFilesReal(root: string, files: readonly string[], path: string): boolean {
  const parts = path.split("/");
  if (parts.includes("node_modules") || parts.includes(".git")) return false;
  const real = realOf(root, path);
  return files.some((file) => existsSync(abs(root, file)) && reaches(realpathSync.native(abs(root, file)), real));
}

/** The real path of `path`, links followed; where it does not exist,
 * that of the nearest folder above it that does, joined to the rest. */
function realOf(root: string, path: string): string {
  const parts = path.split("/");
  for (let kept = parts.length; kept > 0; kept--) {
    const head = abs(root, parts.slice(0, kept).join("/"));
    if (existsSync(head)) return join(realpathSync.native(head), ...parts.slice(kept));
  }
  return join(realpathSync.native(root), ...parts);
}

/** Whether `path` is a probe of the binding: by its own path, by a
 * link to it, or by a name that differs only in case where the file
 * system ignores case, each compared by real path (guards-11). */
export function isProbeOf(root: string, binding: BindingDeclaration, path: string): boolean {
  if (binding.probes.includes(path)) return true;
  if (!existsSync(abs(root, path))) return false;
  const real = realpathSync.native(abs(root, path));
  return binding.probes.some((probe) => existsSync(abs(root, probe)) && realpathSync.native(abs(root, probe)) === real);
}

// ---------------------------------------------------------------
// guard.yaml
// ---------------------------------------------------------------

/** The most seconds a time limit can be: the longest a timer of Node
 * runs, 2147483647 ms. */
const MOST_SECONDS = 2147483;

function limit(raw: unknown, name: string): number {
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > MOST_SECONDS) {
    throw new GuardError(`limits.${name} must be a whole number from 1 to ${MOST_SECONDS}, found ${showData(raw)}`);
  }
  return raw;
}

/**
 * Read guard.yaml's text (guards-10). `declarationOf` gives the
 * declaration of the binding the file names, against which every step
 * is decoded: every param stated, the stated effect fields of the
 * right type. A label entered twice is an error here; whether every
 * entry is a case of the guard item is `caseSteps`'s to say. Errors
 * carry no file name; the caller adds it.
 */
export function parseGuardFile(text: string, declarationOf: (binding: string) => Declaration): GuardFile {
  const top = mapping(parseYaml(text), ["format", "binding", "limits", "cases"]);
  if (top.format !== 1) throw new GuardError("format must be 1");
  if (typeof top.binding !== "string") {
    throw new GuardError(`binding must be a binding's name, found ${showData(top.binding)}`);
  }
  const written = within("limits", () => mapping(top.limits, ["seconds"]));
  const limits: Limits = { seconds: limit(written.seconds, "seconds") };
  const declaration = declarationOf(top.binding);

  if (!Array.isArray(top.cases)) throw new GuardError("cases must be a list");
  const entries: GuardFile["entries"] = [];
  for (const [index, raw] of (top.cases as unknown[]).entries()) {
    const entry = within(`cases entry ${index + 1}`, () => mapping(raw, ["case", "steps"]));
    if (typeof entry.case !== "string" || entry.case.trim() === "") {
      throw new GuardError(
        `cases entry ${index + 1}: case must be the label of a case of the guard item, found ${showData(entry.case)}`,
      );
    }
    const label = entry.case;
    if (entries.some((other) => other.label === label)) throw new GuardError(`a case entered twice: ${label}`);
    within(`case '${label}'`, () => {
      if (!Array.isArray(entry.steps) || entry.steps.length === 0) {
        throw new GuardError("steps must be a list of one or more steps");
      }
      const steps: Step[] = (entry.steps as unknown[]).map((rawStep, at) =>
        within(`step ${at + 1}`, () => {
          const step = mapping(rawStep, ["event", "params", "effect"]);
          if (typeof step.event !== "string" || !Object.hasOwn(declaration.events, step.event)) {
            throw new GuardError(`the binding declares no event ${showData(step.event)}`);
          }
          const declared = declaration.events[step.event];
          return {
            event: step.event,
            params: within("params", () => decodeFields(declared.params, step.params ?? {}, declaration.vocabulary)),
            effect: within("effect", () =>
              decodeFields(declared.effect, step.effect ?? {}, declaration.vocabulary, { partial: true }),
            ),
          };
        }),
      );
      entries.push({ label, steps });
    });
  }
  return { binding: top.binding, limits, entries };
}

/**
 * Each case of the guard item with its steps from the guard file, in
 * the item's order (guards-10). A case with no entry, and an entry
 * for no case, is a GuardError naming the label; the caller adds the
 * file.
 */
export function caseSteps(cases: readonly ItemCase[], entries: GuardFile["entries"]): Case[] {
  for (const entry of entries) {
    if (!cases.some((known) => known.label === entry.label)) {
      throw new GuardError(`an entry for no case: ${entry.label}`);
    }
  }
  return cases.map((known) => {
    const entry = entries.find((other) => other.label === known.label);
    if (entry === undefined) throw new GuardError(`a case with no entry: ${known.label}`);
    return { label: known.label, kind: known.kind, words: known.words, steps: entry.steps };
  });
}

// ---------------------------------------------------------------
// One guard
// ---------------------------------------------------------------

/** The guards under `<root>/guards`: every folder there other than
 * `bindings`, with or without a guard.yaml, so that a guard whose
 * file is gone or misnamed is reported and not passed over. In name
 * order. */
export function listGuards(root: string): string[] {
  const dir = join(root, "guards");
  if (!isDir(dir)) return [];
  return names(dir).filter((name) => name !== "bindings" && isDir(join(dir, name)));
}

/** Whether `path` is one of a binding's `files` or under one of
 * them, in no `node_modules` or `.git` folder: a file a run copies. */
function amongFiles(files: readonly string[], path: string): boolean {
  const parts = path.split("/");
  if (parts.includes("node_modules") || parts.includes(".git")) return false;
  return files.some((file) => path === file || path.startsWith(`${file}/`));
}

/** The `<name><suffix>` files of a folder, in name order: by the name
 * without its extension, so `a` comes before `a-b` (guards-1). */
function namedFiles(root: string, folder: string, suffix: string): { name: string; path: string }[] {
  if (!existsSync(abs(root, folder))) return [];
  if (!isDir(abs(root, folder))) throw new GuardError(`${folder}: expected a folder`);
  return names(abs(root, folder))
    .map((entry) => {
      const path = `${folder}/${entry}`;
      const name = entry.slice(0, -suffix.length);
      if (!entry.endsWith(suffix) || !FOLDER_NAME_RE.test(name) || !isFile(abs(root, path))) {
        throw new GuardError(`${path}: only <name>${suffix} files are kept in this folder`);
      }
      return { name, path };
    })
    .sort((a, b) => byText(a.name, b.name));
}

/** What a guard is made of before its translations, proofs and kept
 * faults: its binding's declaration, its guard file with the cases'
 * steps, and its items with the digest of each. */
export type GuardCore = {
  name: string;
  folder: string;
  guardDigest: string;
  binding: Binding;
  file: GuardFile;
  items: GuardItems;
  cases: Case[];
  inputs: Inputs;
};

/**
 * Load a guard's declaration, guard file and items, each checked as
 * `loadGuard` checks it, and nothing else of it: a guard that loads so
 * is one Spex can read for what a change touches (guards-62) and for
 * what an agent's command did (guards-65), whatever else its folder
 * holds. With `strict`, an entry of its folder that is no part of a
 * guard is refused first, as `loadGuard` refuses it.
 */
export function loadGuardCore(root: string, name: string, index?: ItemIndex, strict = false): GuardCore {
  const { folder, guardFile, guardDigest, file, binding } = loadHead(root, name, strict);
  // No file is an approval input (guards-14): the items alone are.
  const inputs: Inputs = {};
  const items = guardItems(index ?? readItems(root), name);
  for (const item of [items.guard, items.behavior, ...items.cited]) {
    inputs[itemLabel(item.id)] = digest(item.text);
  }
  const cases = within(guardFile, () => caseSteps(items.cases, file.entries));
  return { name, folder, guardDigest, binding, file, items, cases, inputs };
}

/** The guard's folder, its guard file and the binding it names, read
 * before any item. Every error is a GuardError naming the file and
 * the cause. */
function loadHead(
  root: string,
  name: string,
  strict: boolean,
): { folder: string; guardFile: string; guardDigest: string; file: GuardFile; binding: Binding } {
  const folder = `guards/${name}`;
  const guardFile = `${folder}/guard.yaml`;
  if (!FOLDER_NAME_RE.test(name) || name === "bindings") throw new GuardError(`'${name}' cannot be a guard's name`);
  if (!isFile(abs(root, guardFile))) throw new GuardError(`${guardFile}: not found`);
  if (strict) {
    for (const entry of names(abs(root, folder))) {
      if (!["guard.yaml", "translations", "proofs", "faults", "approval.json", "checked.json"].includes(entry)) {
        throw new GuardError(
          `${folder}/${entry}: not part of a guard; its folder holds guard.yaml, translations/, proofs/, faults/, approval.json and checked.json`,
        );
      }
    }
  }
  const bytes = within(guardFile, () => readFileSync(abs(root, guardFile)));

  let binding: Binding | undefined;
  // A fault in the binding names its own file, not guard.yaml.
  let bindingFault: GuardError | undefined;
  let file: GuardFile;
  try {
    file = within(guardFile, () =>
      parseGuardFile(bytes.toString("utf8"), (bindingName) => {
        try {
          const loaded = loadBinding(root, bindingName);
          binding = loaded.binding;
          return loaded.binding;
        } catch (error) {
          if (error instanceof GuardError) bindingFault = error;
          throw error;
        }
      }),
    );
  } catch (error) {
    throw bindingFault ?? error;
  }
  if (binding === undefined) throw new GuardError(`${guardFile}: no binding`);
  return { folder, guardFile, guardDigest: bytesDigest(bytes), file, binding };
}

/**
 * Load one guard: its items, guard file, binding declaration,
 * translations and kept faults, each checked but a translation's
 * text, which is TLC's to read, with the digest of
 * every approval input. `index` is the tree's items where the caller has
 * read them already. Every error is a GuardError naming the file or
 * item and the cause; the approval record is not read here.
 */
export function loadGuard(root: string, name: string, index?: ItemIndex): Guard {
  const core = loadGuardCore(root, name, index, true);
  const { folder, binding: declaration, items, file, cases, inputs } = core;
  const modelFiles = new Map(Object.entries(inputs));
  modelFiles.set("guard.yaml", core.guardDigest);
  modelFiles.set("binding.yaml", declaration.loaded[`${declaration.folder}/binding.yaml`]);
  const { translations, proofs, faults, faultFiles } = loadRest(root, folder, declaration, modelFiles);
  return {
    name,
    root,
    folder,
    items,
    binding: declaration,
    limits: file.limits,
    cases,
    translations,
    faults,
    faultFiles,
    proofs,
    inputs: sortInputs(inputs),
    modelFiles,
  };
}

/** A guard's own files, loaded and checked as `loadGuard` checks them,
 * without its items. */
export type GuardFiles = Pick<Guard, "folder" | "binding" | "limits" | "translations" | "faults" | "faultFiles" | "proofs"> & {
  /** The guard file's entries, in its order. */
  entries: GuardFile["entries"];
};

/**
 * Load the files of one guard alone (guards-73): its guard file,
 * binding, translations, proofs and kept faults, reading no spec item.
 * Every error is the GuardError `loadGuard` would throw for the same
 * file.
 */
export function loadGuardFiles(root: string, name: string): GuardFiles {
  const head = loadHead(root, name, true);
  const rest = loadRest(root, head.folder, head.binding);
  return { folder: head.folder, binding: head.binding, limits: head.file.limits, entries: head.file.entries, ...rest };
}

/** The guard's translations, proofs and kept faults. Every error is a
 * GuardError naming the file and the cause. */
function loadRest(
  root: string,
  folder: string,
  declaration: Binding,
  modelFiles?: Map<string, string>,
): Pick<Guard, "translations" | "proofs" | "faults" | "faultFiles"> {
  const readModel = (path: string): string => {
    const bytes = readFileSync(abs(root, path));
    modelFiles?.set(path.slice(folder.length + 1), bytesDigest(bytes));
    return bytes.toString("utf8");
  };

  const translations: Translation[] = namedFiles(root, `${folder}/translations`, ".tla").map((entry) => {
    const fault = translationNameFault(entry.name);
    if (fault !== null) throw new GuardError(`${entry.path}: ${fault}`);
    return { name: entry.name, file: entry.path, text: readModel(entry.path) };
  });
  if (translations.length === 0) {
    throw new NoTranslation(`${folder}/translations: no translation; a guard needs two or more`, declaration);
  }

  // A translation's proofs are no approval input: every run checks
  // them again.
  const proofs: Proof[] = namedFiles(root, `${folder}/proofs`, "_proofs.tla").map((entry) => {
    if (!translations.some((translation) => translation.name === entry.name)) {
      throw new GuardError(
        `${entry.path}: no translation ${entry.name}; a proof file is named after the translation it proves`,
      );
    }
    return { name: entry.name, file: entry.path, text: readModel(entry.path) };
  });

  // Each kept fault by the bytes loaded, which every trial applies
  // (guards-76).
  const faultFiles = new Map<string, string>();
  const faults: Fault[] = namedFiles(root, `${folder}/faults`, ".patch").map((entry) => {
    const patch = within(entry.path, () => {
      const bytes = readFileSync(abs(root, entry.path));
      faultFiles.set(entry.path, bytesDigest(bytes));
      const parsed = parsePatch(bytes.toString("utf8"));
      // A kept fault is a defect in the code the rule depends on
      // (guards-11), never in the binding or in an installed
      // dependency. No entry of `files` is under guards/; a path there
      // is refused here all the same. Where the declaration names no
      // files yet, it loads (guards-3) and the failing binding says
      // so; only what holds of any path is then checked here. A path
      // is refused as not among the files, then as a probe, which is
      // every file that writes a line or works out what one holds
      // (guards-50), then as not among the code.
      for (const changed of parsed.files) {
        const parts = changed.path.split("/");
        const never = parts[0] === "guards" || parts.includes("node_modules") || parts.includes(".git");
        if (never || (declaration.files.length > 0 && !amongFilesReal(root, declaration.files, changed.path))) {
          throw new GuardError(`${changed.path} is not among the binding's files`);
        }
        if (isProbeOf(root, declaration, changed.path)) {
          throw new GuardError(
            `${changed.path} is a probe of the binding; a kept fault changes the code, never the binding`,
          );
        }
        if (declaration.files.length > 0 && !isCode(root, declaration, changed.path)) {
          throw new GuardError(`${changed.path} is not among the code the rule depends on`);
        }
      }
      return parsed;
    });
    return { name: entry.name, file: entry.path, patch };
  });

  return { translations, proofs, faults, faultFiles };
}
