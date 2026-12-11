// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-14, guards-15, guards-19), DR-252, DR-258:
 * the approval record. A guard's inputs are its items alone — the
 * guard item with its cases, the rule and each item they cite — each
 * under its label `item <id>` with one SHA-256 digest; no file is an
 * input. The record, `guards/<guard>/approval.json`, is a committed
 * file holding the digests a person approved; a run compares the
 * inputs with it and names each one that changed, was added or is
 * gone. A record an earlier version wrote also holds `file <path>`
 * labels, which are read and dropped.
 */

import { createHash } from "node:crypto";
import { lstatSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GuardError, byText, mapping, showData } from "./types.js";

/** Digests by label, labels in order. */
export type Inputs = Record<string, string>;

/** The label of an item input. */
export function itemLabel(id: string): string {
  return `item ${id}`;
}

/**
 * The digest of one input: SHA-256, in hex, of an item's text with LF
 * line endings, so a checkout with CRLF endings digests the same.
 */
export function digest(text: string): string {
  return createHash("sha256").update(Buffer.from(text.replace(/\r\n/g, "\n"), "utf8")).digest("hex");
}

/** The same inputs with their labels in order. */
export function sortInputs(inputs: Inputs): Inputs {
  const sorted: Inputs = {};
  for (const label of Object.keys(inputs).sort(byText)) sorted[label] = inputs[label];
  return sorted;
}

/** How a guard's inputs stand against its approval record. Each list
 * holds labels in order. */
export type ApprovalState = {
  /** There is a record and nothing changed, was added or is gone. */
  approved: boolean;
  /** There is a record at all. */
  recorded: boolean;
  changed: string[];
  /** In the tree, not in the record. */
  added: string[];
  /** In the record, not in the tree. */
  gone: string[];
};

/** Compare a guard's inputs with its record (`null`: no record). */
export function compareApproval(inputs: Inputs, record: Inputs | null): ApprovalState {
  if (record === null) {
    return { approved: false, recorded: false, changed: [], added: Object.keys(inputs).sort(byText), gone: [] };
  }
  const changed: string[] = [];
  const added: string[] = [];
  for (const label of Object.keys(inputs).sort(byText)) {
    if (!Object.hasOwn(record, label)) added.push(label);
    else if (record[label] !== inputs[label]) changed.push(label);
  }
  const gone = Object.keys(record)
    .filter((label) => !Object.hasOwn(inputs, label))
    .sort(byText);
  return {
    approved: changed.length === 0 && added.length === 0 && gone.length === 0,
    recorded: true,
    changed,
    added,
    gone,
  };
}

/** Where a guard's approval record is, relative to the root. */
export function approvalPath(guard: string): string {
  return `guards/${guard}/approval.json`;
}

/** The record's text: keys in order, two-space indent, a final
 * newline. */
export function approvalText(inputs: Inputs): string {
  return `${JSON.stringify({ format: 1, inputs: sortInputs(inputs) }, null, 2)}\n`;
}

/** Read a record's text, keeping its `item` labels: a `file <path>`
 * label an earlier version wrote is read, held to the same form, and
 * dropped, so it is never changed or gone (guards-19). Throws a
 * GuardError saying what is wrong with it. */
export function parseApproval(text: string): Inputs {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new GuardError("not readable as JSON");
  }
  const top = mapping(data, ["format", "inputs"]);
  if (top.format !== 1) throw new GuardError("format must be 1");
  const inputs: Inputs = {};
  const recorded = mapping(top.inputs);
  for (const label of Object.keys(recorded).sort(byText)) {
    const value = recorded[label];
    if (typeof value !== "string" || !/^[0-9a-f]{64}$/.test(value)) {
      throw new GuardError(`'${label}' holds ${showData(value)}, not a SHA-256 digest`);
    }
    if (!label.startsWith("item ") && !label.startsWith("file ")) {
      throw new GuardError(`'${label}' is not an input's label`);
    }
    if (label.startsWith("item ")) inputs[label] = value;
  }
  return inputs;
}

/**
 * Read a guard's approval record, or null when there is none. A
 * record that cannot be read is a GuardError starting with its path.
 */
export function readApproval(root: string, guard: string): Inputs | null {
  const path = approvalPath(guard);
  const file = join(root, ...path.split("/"));
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat === undefined) return null;
  // A link is not read through: a record is the file at its path.
  if (stat.isSymbolicLink()) throw new GuardError(`${path}: a link, not a file`);
  try {
    return parseApproval(readFileSync(file, "utf8"));
  } catch (error) {
    if (error instanceof GuardError) throw new GuardError(`${path}: ${error.message}`);
    throw error;
  }
}

/** Write a guard's approval record. Returns its path from the root,
 * and whether the file was written: one that holds these bytes
 * already is left as it is. */
export function writeApproval(root: string, guard: string, inputs: Inputs): { path: string; written: boolean } {
  const path = approvalPath(guard);
  const file = join(root, ...path.split("/"));
  const text = approvalText(inputs);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat?.isFile() === true && readFileSync(file, "utf8") === text) return { path, written: false };
  // Nothing is written through a link: the link is removed and the
  // record written as a file in its place (guards-28).
  if (stat?.isSymbolicLink() === true) rmSync(file);
  writeFileSync(file, text);
  return { path, written: true };
}
