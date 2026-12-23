// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-64, guards-65, guards-70), DR-258, DR-260,
 * DR-265: the agent that brings a guard in step. Where `spex verify
 * --revise` finds that the change since a guard's check record touches
 * its code and not its model, the command `SPEX_AGENT` names runs at
 * the root, without a shell, with the environment `spex verify` was
 * given less `SPEX_AGENT` and a prompt on its standard input; without
 * `--revise`, no agent runs. What it did is then found by comparing the
 * project's files,
 * and the tree of the commit `HEAD` names, with what they were before
 * it ran, and the guard is settled by the first row of guards-65 that
 * holds. Spex stages, commits and restores nothing: what the command
 * left stays as it left it.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { approvalPath, itemLabel } from "./approval.js";
import { seconds } from "./checks.js";
import { leftOut, makeHome, removeFolder } from "./copy.js";
import { listGuards, loadGuardCore, type Binding, type Fault, type Limits } from "./files.js";
import { readItems, type Item, type ItemIndex } from "./items.js";
import { applyToText, parsePatch } from "./patch.js";
import { runProcess } from "./processes.js";
import { headState, headTree, ofCodePath, type HeadState } from "./head.js";
import { recordPath } from "./record.js";
import { byText } from "./types.js";

/** The words of `SPEX_AGENT`, split on white space, the program first;
 * null where it is not set or holds no word, which `--revise` refuses
 * (guards-64, guards-27). */
export function agentWords(env: NodeJS.ProcessEnv = process.env): string[] | null {
  const words = (env.SPEX_AGENT ?? "").split(/\s+/).filter((word) => word !== "");
  return words.length === 0 ? null : words;
}

/** The text the agent's command reads on its standard input
 * (guards-64): the guard and its rule. */
export function agentPrompt(guard: string, rule: string): string {
  return [
    `Bring the guard ${guard} in step with the code its rule ${rule} depends on.`,
    "That code has changed since the guard last passed.",
    "Follow the guard skill's step for bringing a guard in step.",
    "Commit what you revise, with the check record `spex verify` leaves.",
    "",
  ].join("\n");
}

/** The environment the agent's command is given: the one `spex
 * verify` was given, less `SPEX_AGENT`, so that a `spex verify` the
 * command runs calls no agent (guards-64). */
export function agentEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const rest = { ...env };
  delete rest.SPEX_AGENT;
  return rest;
}

// ---------------------------------------------------------------
// The project's files and guards, as one command found them
// ---------------------------------------------------------------

/** One guard of the project as read for the rows of guards-65: its
 * binding, limits, approved items and the kept faults whose patch
 * parses. */
type Read = { binding: Binding; limits: Limits; items: Item[]; faults: Fault[] };

/** The project's files, by their path from the root: each as its kind,
 * mode and bytes; and each entry of the tree `HEAD` names. */
type Snapshot = { files: Map<string, string>; head: Map<string, string> };

/** The project's files and guards as one picture found them: what an
 * agent's command, or a process it left running, did since is found
 * against it. */
type Picture = {
  guards: Map<string, Read>;
  paths: Set<string>;
  snap: Snapshot;
  /** Each path of the code and the guards that depend on it. */
  code: Map<string, string[]>;
  /** The guards whose code an agent revised up to this picture. */
  revisedCode: Set<string>;
};

function abs(root: string, path: string): string {
  return join(root, ...path.split("/"));
}

/** How a path stands in the working folder: a link by where it leads
 * and what it leads to, a file by its executable bit and the digest of
 * its bytes; undefined where neither stands there. */
function entryOf(root: string, path: string): string | undefined {
  const file = abs(root, path);
  try {
    const stat = lstatSync(file);
    if (stat.isSymbolicLink()) {
      let through = "";
      try {
        through = createHash("sha256").update(readFileSync(file)).digest("hex");
      } catch {
        // A link to nothing, or to a folder: where it leads tells it.
      }
      return `link ${readlinkSync(file)} ${through}`;
    }
    if (!stat.isFile()) return undefined;
    const executable = process.platform !== "win32" && (stat.mode & 0o111) !== 0;
    return `file ${executable ? "x" : "-"} ${createHash("sha256").update(readFileSync(file)).digest("hex")}`;
  } catch {
    return undefined;
  }
}

/** Every file under `path`, links followed as a copy follows them,
 * `node_modules`, `.git` and `.DS_Store` left out, whatever Git
 * ignores: each by its path from the root. */
function walk(root: string, path: string, found: Set<string>, held: readonly string[] = []): void {
  const from = abs(root, path);
  let stat;
  let real: string;
  try {
    stat = statSync(from);
    real = realpathSync.native(from);
  } catch {
    // Not there, or a link to nothing: its path is noted all the same.
    found.add(path);
    return;
  }
  if (!stat.isDirectory()) {
    found.add(path);
    return;
  }
  if (held.includes(real)) return;
  let names: string[];
  try {
    names = readdirSync(from);
  } catch {
    return;
  }
  for (const name of names) if (!leftOut(name)) walk(root, path === "" ? name : `${path}/${name}`, found, [...held, real]);
}

/** The tracked files and the untracked files Git does not ignore, by
 * their path from the root; none where Git cannot list them. */
function listed(root: string): string[] {
  try {
    return execFileSync("git", ["--no-optional-locks", "-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 1 << 30,
    })
      .toString("utf8")
      .split("\0")
      .filter((name: string) => name !== "");
  } catch {
    return [];
  }
}

/** The kept faults of a guard whose patch parses, in name order; one
 * that does not is left out, and reads as applying to nothing. */
function keptFaults(root: string, folder: string): Fault[] {
  const faults: Fault[] = [];
  let names: string[];
  try {
    names = readdirSync(abs(root, `${folder}/faults`)).sort(byText);
  } catch {
    return faults;
  }
  for (const entry of names) {
    if (!entry.endsWith(".patch")) continue;
    const file = `${folder}/faults/${entry}`;
    try {
      faults.push({ name: entry.slice(0, -".patch".length), file, patch: parsePatch(readFileSync(abs(root, file), "utf8")) });
    } catch {
      // Not read: no patch that applied.
    }
  }
  return faults;
}

/**
 * One guard as the rows of guards-65 read it: its declaration, its
 * guard file and its items, each of which must load, and its kept
 * faults, read where they parse. What else its folder holds, its
 * translations and its proofs, are no part of it here: a guard with a
 * stray file, a kept fault Spex refuses or no translation yet is still
 * read.
 */
function readGuard(root: string, name: string, index: ItemIndex): Read {
  const { folder, binding, file, items } = loadGuardCore(root, name, index);
  return { binding, limits: file.limits, items: [items.guard, items.behavior, ...items.cited], faults: keptFaults(root, folder) };
}

/**
 * Every guard of the project, read as the rows of guards-65 need it,
 * whatever guards the run names: a guard whose declaration, guard file
 * or items cannot be loaded is unreadable, and stops nothing.
 */
function readGuards(root: string): { guards: Map<string, Read>; unreadable: string[]; index: ItemIndex | null } {
  const guards = new Map<string, Read>();
  const unreadable: string[] = [];
  let index: ItemIndex | null = null;
  try {
    index = readItems(root);
  } catch {
    index = null;
  }
  let names: string[] = [];
  try {
    names = listGuards(root);
  } catch {
    names = [];
  }
  for (const name of names) {
    try {
      if (index === null) throw new Error("no items");
      guards.set(name, readGuard(root, name, index));
    } catch {
      unreadable.push(name);
    }
  }
  return { guards, unreadable, index };
}

/** The paths of the project's files: those that make a change, and
 * every file a guard loads, copies or runs, whatever Git ignores
 * (guards-65), with those of `also`. */
function projectPaths(root: string, guards: ReadonlyMap<string, Read>, also: Iterable<string> = []): Set<string> {
  const paths = new Set<string>([...listed(root), ...also]);
  // Every guard's folder and every binding's folder, with all they hold.
  walk(root, "guards", paths);
  for (const { binding, items } of guards.values()) {
    // Approved items can live in spec files Git ignores.
    for (const item of items) paths.add(item.file);
    // The files the declaration copies, the tests the test command
    // runs among them, and every probe.
    for (const path of [...binding.files, ...binding.probes]) walk(root, path, paths);
  }
  paths.delete("guards");
  return paths;
}

function snapshot(root: string, paths: ReadonlySet<string>): Snapshot {
  const files = new Map<string, string>();
  for (const path of paths) {
    const entry = entryOf(root, path);
    if (entry !== undefined) files.set(path, entry);
  }
  return { files, head: headTree(root) };
}

/**
 * The project as it stands now: every guard read, the project's files
 * with those of `also`, and which of them, and of the paths of the tree
 * `HEAD` names, are files of the code the rule of a guard depends on,
 * each by the declarations as they stand now and on the files as they
 * stand now (guards-62): what lies under the code may move with the
 * declaration that names it.
 */
function picture(root: string, also: Iterable<string> = []): Picture & { index: ItemIndex | null; unreadable: string[] } {
  const read = readGuards(root);
  const paths = projectPaths(root, read.guards, also);
  const snap = snapshot(root, paths);
  const code = new Map<string, string[]>();
  for (const path of new Set([...paths, ...snap.head.keys()])) {
    const names = guardsOfCode(root, read.guards, path);
    if (names.length > 0) code.set(path, names);
  }
  return { guards: read.guards, paths, snap, code, revisedCode: new Set(), index: read.index, unreadable: read.unreadable };
}

/** Which guards depend on this code path as the files stand. */
function guardsOfCode(root: string, guards: ReadonlyMap<string, Read>, path: string): string[] {
  const names: string[] = [];
  for (const [name, { binding }] of guards) {
    if (ofCodePath(root, binding, path)) names.push(name);
  }
  return names;
}

/** Whether a kept fault's patch applies to the project's files as
 * they stand: every hunk matches its text file. Nothing is written. */
function applies(root: string, fault: Fault): boolean {
  for (const file of fault.patch.files) {
    let bytes: Buffer;
    try {
      bytes = readFileSync(abs(root, file.path));
    } catch {
      return false;
    }
    const text = bytes.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(bytes)) return false;
    if ("failedAt" in applyToText(text, file)) return false;
  }
  return true;
}

/**
 * The text of each spec item of the package file `file` as the tree
 * entry `entry` holds it, `<mode> <object>`, read with the linter's
 * own parser from a folder of that one file; none where the entry is
 * not there or Git cannot give it.
 */
function itemsOfEntry(root: string, entry: string | undefined, file: string): Map<string, string> {
  const found = new Map<string, string>();
  if (entry === undefined) return found;
  const home = makeHome();
  try {
    const bytes = execFileSync("git", ["--no-optional-locks", "-C", root, "cat-file", "blob", entry.split(" ")[1]], {
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 1 << 30,
    });
    const at = join(home, ...file.split("/"));
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, bytes);
    for (const [id, items] of readItems(home).byId) if (items.length === 1) found.set(id, items[0].text);
  } catch {
    // Git could not give it: it holds no item that can be compared.
  } finally {
    removeFolder(home);
  }
  return found;
}

// ---------------------------------------------------------------
// The command and what it did
// ---------------------------------------------------------------

/** How a guard was brought in step (guards-65): the paths the command
 * changed, added or removed, sorted; the cause where the guard is not
 * checked further; and what the end of the run needs. */
export type Brought = {
  /** The guard the command was called for. */
  guard: string;
  /** The rule as read before the command: its ID and its sentence. */
  rule: { id: string; statement: string };
  revised: string[];
  /** The cause of `Inconclusive`, where the first three rows settled
   * the guard; null where it is checked as revised. */
  cause: string | null;
  /** The command did what the fourth row names. */
  approves: boolean;
  /** Its own approved items changed in the working folder or in HEAD. */
  changedItems: string[];
  /** Its own approval record changed or added: step 2 says the agent
   * wrote it. */
  wroteRecord: boolean;
  /** Where another guard's approved item or record changed: the reason
   * the guard does not pass, with its path. */
  others: string | null;
  /** The first path of the first of the first, second and fourth rows
   * the command did, for `Not fit to publish: an agent changed what it
   * may not`; null where it did none. */
  mayNot: Prohibited | null;
  /** It could not start, was stopped, or ended otherwise than with 0. */
  failed: boolean;
};

/** What every command of a run found, for its end (guards-65,
 * guards-26). */
export type AgentRun = {
  /** Every path a command changed, added or removed. */
  revised: Set<string>;
  /** Commands in block order, including ones whose guard was refused. */
  commands: Brought[];
  /** The guards of the project that could not be read. */
  unreadable: Set<string>;
  /** The project as the last command left it, where one ran: what
   * changes after it, before the next command or the run's end, was
   * done by a process that command left running. */
  last: (Picture & { command: Command }) | null;
};

export function newAgentRun(): AgentRun {
  return { revised: new Set(), commands: [], unreadable: new Set(), last: null };
}

/** The first of `paths` in sorted order, or null. */
function first(paths: Iterable<string>): string | null {
  const sorted = [...paths].sort(byText);
  return sorted.length === 0 ? null : sorted[0];
}

/** The guard a path under `guards/<guard>/` belongs to, or null. */
function guardOf(path: string): string | null {
  const parts = path.split("/");
  return parts.length >= 3 && parts[0] === "guards" && parts[1] !== "bindings" ? parts[1] : null;
}

/** The guard whose kept fault a path is, or null. */
function faultOf(path: string): string | null {
  const owner = guardOf(path);
  return owner !== null && path.split("/")[2] === "faults" ? owner : null;
}

/** The guard whose check record a path is, or null. */
function recordOf(path: string): string | null {
  const owner = guardOf(path);
  return owner !== null && path === recordPath(owner) ? owner : null;
}

/** What was done between two pictures, read by the rows of guards-65:
 * every path changed, added or removed, in the working folder or in
 * the tree `HEAD` names; those of the code; the kept faults; the check
 * records; and the approved items and records, each with its guard. */
type Done = {
  revised: string[];
  code: string[];
  faults: string[];
  records: string[];
  approved: { path: string; guard: string; item?: string }[];
};

function judge(root: string, before: Picture, after: Picture & { index: ItemIndex | null }): Done {
  const revisedSet = new Set<string>();
  for (const path of new Set([...before.snap.files.keys(), ...after.snap.files.keys()])) {
    if (before.snap.files.get(path) !== after.snap.files.get(path)) revisedSet.add(path);
  }
  for (const path of new Set([...before.snap.head.keys(), ...after.snap.head.keys()])) {
    if (before.snap.head.get(path) !== after.snap.head.get(path)) revisedSet.add(path);
  }
  const revised = [...revisedSet].sort(byText);

  // The first row: a file of the code, by the declarations and the
  // files before, or by those after, so that code moved, removed, or
  // named anew by a declaration the command revised counts; a path the
  // command added is read by the declarations before on the files as
  // they stand.
  // Keep the guards too (guards-63). By a later guard's turn a file
  // that was its code can already have become a link to a probe.
  for (const name of before.revisedCode) after.revisedCode.add(name);
  const code: string[] = [];
  for (const path of revised) {
    const names = [
      ...(before.code.get(path) ?? []),
      ...(after.code.get(path) ?? []),
      ...guardsOfCode(root, before.guards, path),
    ];
    for (const name of names) after.revisedCode.add(name);
    if (names.length > 0) code.push(path);
  }
  const faults = revised.filter((path) => faultOf(path) !== null);
  const records = revised.filter((path) => recordOf(path) !== null);

  // The fourth: an approved item of any guard, as the working folder
  // holds it or as the tree `HEAD` names holds it, or any approval
  // record.
  const approved: Done["approved"] = [];
  const atHead = new Map<string, [Map<string, string>, Map<string, string>]>();
  for (const [guard, read] of before.guards) {
    for (const item of read.items) {
      const there = after.index?.byId.get(item.id) ?? [];
      const workingChanged = there.length !== 1 || there[0].text !== item.text;
      if (workingChanged) {
        approved.push({ path: item.file, guard, item: item.id });
        if (there.length === 1 && there[0].file !== item.file) approved.push({ path: there[0].file, guard, item: item.id });
      }
      const was = before.snap.head.get(item.file);
      const now = after.snap.head.get(item.file);
      if (was === now) continue;
      let texts = atHead.get(item.file);
      if (texts === undefined) {
        texts = [itemsOfEntry(root, was, item.file), itemsOfEntry(root, now, item.file)];
        atHead.set(item.file, texts);
      }
      // Count a change to this item at this path only once across both trees.
      if (texts[0].get(item.id) !== texts[1].get(item.id) && !workingChanged) {
        approved.push({ path: item.file, guard, item: item.id });
      }
    }
  }
  for (const path of revised) {
    const owner = guardOf(path);
    if (owner !== null && path === approvalPath(owner)) approved.push({ path, guard: owner });
  }
  return { revised, code, faults, records, approved };
}

// Publication uses the guard and the faults that applied before this
// command, even for a revision first seen after the command returned.
type Command = { name: string; applying: ReadonlySet<string>; brought: Brought };
type Prohibited = { row: 1 | 2 | 4; path: string };

function prohibited(done: Done, name: string, applying: ReadonlySet<string>): Prohibited | null {
  const code = first(done.code);
  if (code !== null) return { row: 1, path: code };
  const faultOrRecord = first([
    ...done.faults.filter((path) => faultOf(path) !== name || applying.has(path)),
    ...done.records.filter((path) => recordOf(path) !== name),
  ]);
  if (faultOrRecord !== null) return { row: 2, path: faultOrRecord };
  const approved = first(done.approved.map((one) => one.path));
  return approved === null ? null : { row: 4, path: approved };
}

/** Find what changed since the last command's picture, where a
 * process it left running went on after it ended, and count it as
 * that command's doing. Keep one prohibited path per command, by
 * row then path, without changing the cause that settled its guard. */
function since(root: string, run: AgentRun, also: Iterable<string> = []): Picture & { index: ItemIndex | null; unreadable: string[] } {
  const last = run.last;
  const now = picture(root, [...also, ...(last?.paths ?? [])]);
  for (const one of now.unreadable) run.unreadable.add(one);
  if (last === null) return now;
  const done = judge(root, last, now);
  for (const path of done.revised) run.revised.add(path);
  const { name, applying, brought } = last.command;
  const late = prohibited(done, name, applying);
  const prior = brought.mayNot;
  if (late !== null && (prior === null || late.row < prior.row || (late.row === prior.row && byText(late.path, prior.path) < 0))) {
    brought.mayNot = late;
  }
  brought.revised = [...new Set([...brought.revised, ...done.revised])].sort(byText);
  run.last = { ...now, command: last.command };
  return now;
}

/** Where Spex itself wrote or removed `path`, a guard's check record
 * (guards-76), after an agent's command ran: the last picture takes it
 * as it now stands, so that it is no command's doing (guards-65). */
export function noteOwnWrite(root: string, run: AgentRun, path: string): void {
  const last = run.last;
  if (last === null) return;
  last.paths.add(path);
  const entry = entryOf(root, path);
  if (entry === undefined) last.snap.files.delete(path);
  else last.snap.files.set(path, entry);
}

/** At the run's end, what a process an agent's command left running
 * did after the last picture (guards-65). */
export function settleLate(root: string, run: AgentRun): void {
  if (run.last !== null) since(root, run);
}

/**
 * Run the agent's command to bring `name` in step (guards-64) and
 * settle the guard by what it did (guards-65).
 */
export async function bringInStep(
  root: string,
  name: string,
  words: readonly string[],
  run: AgentRun,
): Promise<Brought | null> {
  // Before: every guard of the project, its files and HEAD's tree, and
  // what a process an earlier command left running did since.
  const before = since(root, run);
  const own = before.guards.get(name);
  // A guard that cannot be read is no guard a change touches the code
  // of alone (guards-62); it is not brought in step.
  if (own === undefined) return null;
  const rule = own.items[1];
  const limit = own.limits.seconds;
  // The kept faults of this guard whose patch applies as the project
  // stands before the command.
  const applying = new Set(
    own.faults.filter((fault) => before.snap.files.has(fault.file) && applies(root, fault)).map((fault) => fault.file),
  );

  const home = makeHome();
  let ran;
  try {
    const input = join(home, "input.txt");
    writeFileSync(input, agentPrompt(name, rule.id));
    ran = await runProcess(words[0], words.slice(1), {
      cwd: root,
      // The environment `spex verify` was given, less SPEX_AGENT.
      env: agentEnv(),
      seconds: limit,
      // Its output is no part of a result.
      errors: join(home, "errors.txt"),
      input,
    });
  } finally {
    removeFolder(home);
  }

  // After: the same files, those that make a change now and every
  // file a guard loads now, and HEAD's tree.
  const after = picture(root, before.paths);
  for (const one of after.unreadable) run.unreadable.add(one);
  const done = judge(root, before, after);
  const { revised } = done;
  for (const path of revised) run.revised.add(path);

  const mayNot = prohibited(done, name, applying);
  // The third: the command failed.
  const failure =
    ran.failed !== null
      ? `the agent's command could not start: ${ran.failed}`
      : ran.timedOut
        ? `the agent's command was stopped after ${seconds(limit)}`
        : ran.code === null
          ? "the agent's command was ended before it finished"
          : ran.code !== 0
            ? `the agent's command ended with status ${ran.code}`
            : null;
  const approved = done.approved;
  const approves = approved.length > 0;
  const ownItems = approved.flatMap(({ guard, item }) => guard === name && item !== undefined ? [itemLabel(item)] : []);
  const changedItems = [...new Set(ownItems)].sort(byText);
  const wroteRecord = revised.includes(approvalPath(name)) && after.snap.files.has(approvalPath(name));
  const others = first(approved.filter((one) => one.guard !== name).map((one) => one.path));

  let cause: string | null = null;
  if (mayNot?.row === 1) cause = `the agent changed code the rule depends on: ${mayNot.path}`;
  else if (mayNot?.row === 2) {
    const { path } = mayNot;
    cause = faultOf(path) === name
      ? `the agent changed a kept fault that still applied: ${path}`
      : recordOf(path) !== null
        ? `the agent changed another guard's check record: ${path}`
        : `the agent changed another guard's kept fault: ${path}`;
  } else if (failure !== null) cause = failure;

  const brought = {
    guard: name,
    rule: { id: rule.id, statement: rule.statement },
    revised, cause, approves, changedItems, wroteRecord, others, mayNot, failed: failure !== null,
  };
  run.commands.push(brought);
  run.last = { ...after, command: { name, applying, brought } };
  return brought;
}

/** The reasons a guard checked as revised does not pass in this run,
 * found at its end (guards-65): each revised path not committed, in
 * sorted order, or, where every one is and the fourth row did not
 * hold, that it is to be run again on the committed revision. */
export function broughtReasons(brought: Brought, head: HeadState): string[] {
  if (brought.revised.length === 0) return [];
  const loose = brought.revised.filter((path) => !head.committed(path));
  if (loose.length > 0) return loose.map((path) => `brought in step, not committed: ${path}`);
  return brought.approves ? [] : ["brought in step: run again on the committed revision"];
}

/** Why a block of the guard `name` does not pass for a change another
 * block's command made, `own` being the block's own command, whose
 * changes its own reasons tell: each other command called for the
 * guard in this run that changed what it may not (guards-81). */
export function barredReasons(run: AgentRun, name: string, own: Brought | null): string[] {
  return run.commands.flatMap((command) =>
    command.guard === name && command !== own && command.mayNot !== null
      ? [`the agent changed what it may not: ${command.mayNot.path}`]
      : [],
  );
}

/** How a run in which an agent's command revised a file ends
 * (guards-65, guards-26): null where it is fit to publish, else a
 * `Not fit to publish:` line for each cause, in their order. */
export function notFit(run: AgentRun, head: HeadState): string[] | null {
  const lines: string[] = [];
  for (const { mayNot } of run.commands) {
    if (mayNot !== null) lines.push(`Not fit to publish: an agent changed what it may not: ${mayNot.path}`);
  }
  if (run.commands.some((command) => command.failed)) lines.push("Not fit to publish: an agent's command failed");
  const revised = [...run.revised].sort(byText);
  for (const path of revised) if (!head.committed(path)) lines.push(`Not fit to publish: not committed: ${path}`);
  for (const path of head.uncommitted) {
    if (!run.revised.has(path)) lines.push(`Not fit to publish: changed outside the agent's revision, not committed: ${path}`);
  }
  for (const guard of [...run.unreadable].sort(byText)) lines.push(`Not fit to publish: guard ${guard} could not be read`);
  return lines.length === 0 ? null : lines;
}

export { headState };
