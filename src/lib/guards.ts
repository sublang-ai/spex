// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The guards of a project as other tools read them (guards-73,
// DR-259): which items each guard checks, its cases, the files it is
// made of and how its inputs stand against its approval record. It
// reads with the code `spex verify` loads a guard with, so the two
// never read a guard differently, and it only reads files: it starts
// no process, writes nothing and keeps nothing between calls, so a
// host calls it at each use. Its result is plain JSON values.

import { compareApproval, digest, itemLabel, readApproval, type Inputs } from "../guards/approval.js";
import { codeDigest, faultsDigest, faultsFiles, modelDigest, readRecord } from "../guards/record.js";
import { caseSteps, listGuards, loadGuardFiles, type GuardFiles } from "../guards/files.js";
import {
  readCitedItems,
  readGuardRule,
  readCases,
  readItems,
  type Item,
  type ItemCase,
  type ItemIndex,
} from "../guards/items.js";
import { GuardError, UNEXPECTED, within } from "../guards/types.js";

/** A value of a step's params or effect, as the guard file states it
 * once decoded against the binding's declaration: a set or a list is
 * an array. */
export type GuardValue = boolean | number | string | null | GuardValue[];

/** A spec item by where it stands. */
export interface GuardItemRef {
  /** Its ID, e.g. `lock-9`. */
  id: string;
  /** Its file, relative to the root, with `/` between its parts. */
  path: string;
  /** The 1-based line of its heading. */
  line: number;
}

/** One step of a case, from the guard file. */
export interface GuardStep {
  /** The event's name, as the binding declares it. */
  event: string;
  /** Every param of the event, by name. */
  params: Record<string, GuardValue>;
  /** The effect fields the step states, by name; those it leaves out
   * are not here. */
  effect: Record<string, GuardValue>;
}

/** One case of the guard item. */
export interface GuardCase {
  kind: "permitted" | "forbidden";
  /** As the item writes it. */
  label: string;
  /** The case in plain words, on one line, each link as its text. */
  words: string;
  /** The case's steps from the guard file, or `null` where the guard's
   * files are not loaded or the guard file enters no steps for it. */
  steps: GuardStep[] | null;
}

/** A file or folder of a guard by its name. */
export interface GuardFileRef {
  name: string;
  /** Relative to the root, with `/` between its parts. */
  path: string;
}

/** A translation with the proof file named after it, if any. */
export interface GuardTranslationRef extends GuardFileRef {
  /** The path of its proof file, or `null` where it has none. */
  proof: string | null;
}

/** How a guard's inputs stand against its approval record:
 * `approved` where nothing changed, was added or is gone; `changed`
 * where something did; `none` where there is no record; `unknown`
 * where the entry holds a problem. */
export type GuardApprovalState = "approved" | "changed" | "none" | "unknown";

/** A guard's approval, each list holding input labels (`item <id>`) in
 * order. */
/** How one part of a guard's check record stands against the guard:
 * `same` where its digest is the one the guard has now, `changed`
 * where it is another, `none` where the record holds no such part,
 * `unknown` where the guard is not read whole. */
export type GuardCheckedState = "same" | "changed" | "none" | "unknown";

/** What a guard's check record says of it as it stands (guards-75). */
export interface GuardChecked {
  /** The model `spex verify` checked and proved. */
  model: GuardCheckedState;
  /** The code the guard passed on. */
  code: GuardCheckedState;
  /** The kept faults' inputs on which every kept fault was caught. */
  faults: GuardCheckedState;
  /** The versions of Spex, TLC and the proof system the record names
   * for its model part; null where it holds none. */
  versions: { spex: string; tlc: string; proofs: string } | null;
  /** Why the record cannot be read, where it cannot; it then counts
   * as none. */
  unreadable: string | null;
}

export interface GuardApproval {
  state: GuardApprovalState;
  /** Inputs whose digest is not the one recorded. */
  changed: string[];
  /** Inputs the record does not hold; every input where there is no
   * record. */
  added: string[];
  /** Inputs the record holds that are gone. */
  gone: string[];
}

/** One guard under `<root>/guards`. */
export interface GuardEntry {
  /** The guard's name: its folder's, which is its guard item's ID. */
  name: string;
  /** The guard item, or `null` where no one Verification item has
   * the guard's name as its ID. */
  item: GuardItemRef | null;
  /** The behavior item the guard item cites, or `null` where the guard
   * item is not read or cites none or several. */
  rule: GuardItemRef | null;
  /** The items the guard item and the rule cite, other than those two,
   * in ID order; none where `rule` is `null`. */
  cited: GuardItemRef[];
  /** The guard item's cases in the item's order; none where they
   * cannot be read. */
  cases: GuardCase[];
  /** The binding the guard file names, its path its folder's, or
   * `null` where the guard's files are not loaded. */
  binding: GuardFileRef | null;
  /** Each translation, in name order; none where the guard's files are
   * not loaded. */
  translations: GuardTranslationRef[];
  /** Each kept fault, in name order; none where the guard's files are
   * not loaded. */
  faults: GuardFileRef[];
  approval: GuardApproval;
  /** How the guard stands against its check record. */
  checked: GuardChecked;
  /** Each error that kept a part from being read, in the words
   * `spex verify` gives it as a cause; none for a guard read whole. */
  problems: string[];
}

/** A path relative to the root, with `/` between its parts. */
function slashed(path: string): string {
  return path.replace(/\\/g, "/");
}

function refOf(item: Item): GuardItemRef {
  return { id: item.id, path: slashed(item.file), line: item.line };
}

/** An error in the words `spex verify` gives it as a cause. */
function causeOf(error: unknown): string {
  if (error instanceof GuardError) return error.message;
  return `${UNEXPECTED}${error instanceof Error ? error.message : String(error)}`;
}

/** A plain copy of a value: JSON values alone. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The value of `work`, or `null` with its error added to `problems`. */
function attempt<T>(problems: string[], work: () => T): T | null {
  try {
    return work();
  } catch (error) {
    const cause = causeOf(error);
    if (!problems.includes(cause)) problems.push(cause);
    return null;
  }
}

/** Read one guard, part by part. */
function readGuard(root: string, name: string, index: ItemIndex | null, unread: string | null): GuardEntry {
  const problems: string[] = [];
  if (unread !== null) problems.push(unread);

  // The items: the guard item, its rule and what they cite, and its
  // cases, each read apart from the guard's files.
  const found = index?.byId.get(name) ?? [];
  const guardItem = found.length === 1 && found[0].section === "Verification" ? found[0] : null;
  // A citation that is no one item's is a problem and leaves the rule
  // and the other cited items read.
  const tell = (errors: readonly GuardError[]): void => {
    for (const error of errors) if (!problems.includes(error.message)) problems.push(error.message);
  };
  let ruled: { guard: Item; behavior: Item } | null = null;
  let cited: Item[] | null = null;
  if (index !== null) {
    const read = attempt(problems, () => readGuardRule(index, name));
    if (read !== null) {
      tell(read.errors);
      if (read.guard !== null && read.behavior !== null) {
        ruled = { guard: read.guard, behavior: read.behavior };
        const others = attempt(problems, () => readCitedItems(index, read.guard as Item, read.behavior as Item));
        if (others !== null) {
          tell(others.errors);
          cited = others.items;
        }
      }
    }
  }
  const itemCases: ItemCase[] | null = guardItem === null ? null : attempt(problems, () => readCases(guardItem));

  // The guard's files.
  const files: GuardFiles | null = attempt(problems, () => loadGuardFiles(root, name));

  // Each case's steps, where both its words and the guard file are read.
  let steps: (GuardStep[] | null)[] = (itemCases ?? []).map(() => null);
  if (itemCases !== null && files !== null) {
    const matched = attempt(problems, () => within(`${files.folder}/guard.yaml`, () => caseSteps(itemCases, files.entries)));
    steps = itemCases.map((known, at) => {
      if (matched !== null) return matched[at].steps;
      return files.entries.find((entry) => entry.label === known.label)?.steps ?? null;
    });
  }

  // The approval record is read whatever else is, so that one that
  // cannot be read is told.
  const record = attempt(problems, () => readApproval(root, name));
  let approval: GuardApproval = { state: "unknown", changed: [], added: [], gone: [] };
  const checked: GuardChecked = { model: "unknown", code: "unknown", faults: "unknown", versions: null, unreadable: null };
  if (problems.length === 0 && files !== null && ruled !== null && cited !== null) {
    const inputs: Inputs = {};
    for (const item of [ruled.guard, ruled.behavior, ...cited]) inputs[itemLabel(item.id)] = digest(item.text);
    const read = readRecord(root, name);
    const model = read.record?.model;
    const code = read.record?.code;
    const faults = read.record?.faults;
    const core = { folder: files.folder, binding: files.binding, inputs };
    // The model's digest is part of the kept faults' inputs too.
    const current = model === undefined && faults === undefined ? null : attempt(problems, () => modelDigest(root, core));
    // Keep the record's own fields even if the digest read failed.
    // Only a guard read whole has approval and check states.
    checked.unreadable = read.unreadable;
    if (model !== undefined) checked.versions = { spex: model.spex, tlc: model.tlc, proofs: model.proofs };
    if (problems.length === 0) {
      checked.model = model === undefined ? "none" : model.sha256 === current ? "same" : "changed";
      const codeNow = codeDigest(root, files.binding);
      checked.code = code === undefined ? "none" : code.sha256 === codeNow ? "same" : "changed";
      // The kept faults' inputs as the guard's files were loaded: the
      // binding's folder, its probes and its kept faults (guards-75).
      const faultsNow =
        current === null || codeNow === null ? null : faultsDigest(current, codeNow, faultsFiles(files.binding, files.faultFiles));
      checked.faults = faults === undefined ? "none" : faults.sha256 === faultsNow ? "same" : "changed";
      const state = compareApproval(inputs, record);
      approval = {
        state: !state.recorded ? "none" : state.approved ? "approved" : "changed",
        changed: state.changed,
        added: state.added,
        gone: state.gone,
      };
    }
  }

  return plain({
    name,
    item: guardItem === null ? null : refOf(guardItem),
    rule: ruled === null ? null : refOf(ruled.behavior),
    cited: ruled === null ? [] : (cited ?? []).map(refOf),
    cases: (itemCases ?? []).map((known, at) => ({
      kind: known.kind,
      label: known.label,
      words: known.words,
      steps: steps[at] === null ? null : steps[at].map((step) => ({ event: step.event, params: step.params, effect: step.effect })),
    })),
    binding: files === null ? null : { name: files.binding.name, path: slashed(files.binding.folder) },
    translations:
      files === null
        ? []
        : files.translations.map((translation) => {
            const proof = files.proofs.find((each) => each.name === translation.name);
            return { name: translation.name, path: slashed(translation.file), proof: proof === undefined ? null : slashed(proof.file) };
          }),
    faults: files === null ? [] : files.faults.map((fault) => ({ name: fault.name, path: slashed(fault.file) })),
    approval,
    checked,
    problems,
  });
}

/**
 * Read every guard under `<root>/guards` (guards-73): one entry per
 * guard folder, in name order, from the files there alone. It starts
 * no process, writes no file and keeps nothing between calls. A part
 * that cannot be read leaves the others read, and its error is one of
 * the entry's `problems`. A root with no `guards/` folder, or no guard
 * in it, gives an empty list. An entry says nothing of what
 * `spex verify` would find: only a run tells that.
 *
 * @param root The project's root folder.
 * @returns Plain JSON values, every path relative to `root` with `/`.
 */
export function readGuards(root: string): GuardEntry[] {
  const names = listGuards(root);
  if (names.length === 0) return [];
  let index: ItemIndex | null = null;
  let unread: string | null = null;
  try {
    index = readItems(root);
  } catch (error) {
    unread = causeOf(error);
  }
  return names.map((name) => readGuard(root, name, index, unread));
}
