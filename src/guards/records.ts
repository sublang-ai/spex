// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the records of the code. A probe
 * writes JSON lines into the folder SPEX_RECORDS names; the module's
 * process observes the sequences it causes. This file reads each line
 * by the binding's declared types, groups the lines into sequences,
 * finds each sequence whole or not, numbers the different records,
 * collects the values of a copy and cuts its sequences into runs of
 * TLC. It matches a case, permitted or forbidden, to the opening of a
 * sequence, compares the fields the case compares and follows TLC's
 * table of the model's steps. It evaluates no TLA+ and
 * answers none of the four questions: TLC judges every record.
 */

import { createReadStream, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Row, Table } from "./checks.js";
import { tlaString, type Tla } from "./tla.js";
import {
  GuardError,
  byText,
  compareInOrder,
  showData,
  showType,
  valueFault,
  type Call,
  type Declaration,
  type Fields,
  type Step,
  type Type,
  type Value,
} from "./types.js";

/** The most records handed to TLC one run is given, unless one
 * sequence holds more. */
export const MOST_RECORDS = 100_000;

/** The most different records one run is given, unless one sequence
 * holds more. */
export const MOST_DIFFERENT = 20_000;

// ---------------------------------------------------------------
// The different records of a copy
// ---------------------------------------------------------------

/** One different record: its event with its params, the effect the
 * code gave, and the two as one TLA+ value. Sets hold their members
 * in the order of their TLA+ text. */
export type Recorded = { call: Call; effect: Fields; text: string };

/**
 * What one copy's records share: each different record once, by the
 * number it is met in, and the set each value outside the declared
 * ones was first recorded under.
 */
export type Book = {
  declaration: Declaration;
  records: Recorded[];
  /** A record's TLA+ text to its place in `records`. */
  index: Map<string, number>;
  /** A value outside the declared ones to its set. */
  homes: Map<string, string>;
};

/** An empty book for one copy of the code. */
export function newBook(declaration: Declaration): Book {
  return { declaration, records: [], index: new Map(), homes: new Map() };
}

/** A value as TLA+ text: a set's members in the order of their text,
 * the missing value as `Missing`. */
export function valueTla(value: Value): string {
  if (value === null) return "Missing";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return value < 0 ? `(${value})` : String(value);
  if (typeof value === "string") return tlaString(value);
  return `{${value.map(valueTla).sort(byText).join(", ")}}`;
}

/** A value in its one form for records: a set's members in the order
 * of their TLA+ text. */
function settled(value: Value): Value {
  if (!Array.isArray(value)) return value;
  return value
    .map((member) => ({ member: settled(member), text: valueTla(member) }))
    .sort((a, b) => byText(a.text, b.text))
    .map((one) => one.member);
}

/** Named values in name order, each in its one form. */
function settledFields(fields: Fields): Fields {
  const out: Fields = {};
  for (const name of Object.keys(fields).sort(byText)) out[name] = settled(fields[name]);
  return out;
}

/** A record as TLA+ text: <<its event with its params, its effect>>. */
function recordText(call: Call, effect: Fields): string {
  const event = [`event |-> ${tlaString(call.event)}`, ...Object.entries(call.params).map(([name, value]) => `${name} |-> ${valueTla(value)}`)];
  const fields = Object.entries(effect).map(([name, value]) => `${name} |-> ${valueTla(value)}`);
  return `<<[${event.join(", ")}], ${fields.length === 0 ? "<<>>" : `[${fields.join(", ")}]`}>>`;
}

/** Put a record in the book, once: its number there. */
export function addRecord(book: Book, call: Call, effect: Fields): number {
  return addSettled(book, { event: call.event, params: settledFields(call.params) }, settledFields(effect));
}

/** `addRecord` for a call and an effect in their one form already. */
function addSettled(book: Book, call: Call, effect: Fields): number {
  const text = recordText(call, effect);
  const known = book.index.get(text);
  if (known !== undefined) return known;
  book.records.push({ call, effect, text });
  book.index.set(text, book.records.length - 1);
  return book.records.length - 1;
}

// ---------------------------------------------------------------
// Sequences
// ---------------------------------------------------------------

/** A sequence of records, the module's or the tests'. */
export type Sequence = {
  /** How a report names it (`sequenceName`). */
  name: string;
  source: "module" | "tests";
  /** The tests' sequence's file and `seq`; null for the module's. */
  file: string | null;
  seq: string | null;
  /** The test its start names, or null. */
  test: string | null;
  /** Why it is not whole, or null where it is. */
  why: string | null;
  /** Its record lines, a refused one among them. */
  records: number;
  /** The records handed to TLC, in order, each by its number in the
   * book. */
  handed: number[];
};

/** How a report names a sequence of the tests: `"<test>" (<file>, seq
 * "<seq>")`, without the test where its start names none. */
export function sequenceName(test: string | null, file: string, seq: string): string {
  return `${test === null ? "" : `${JSON.stringify(test)} `}(${file}, seq ${JSON.stringify(seq)})`;
}

/** The name of the module's sequence for a case of either kind. */
export function moduleCaseName(kind: "permitted" | "forbidden", label: string): string {
  return `the module, the ${kind} case "${label}"`;
}

/** The name of the module's sequence for the `k`-th step of the model,
 * from 1. */
export function moduleStepName(k: number): string {
  return `the module, step ${k} of the model`;
}

/** A sequence the module caused to its end: its events with their
 * params and the effects the copy's process observed, whole. */
export function moduleSequence(book: Book, name: string, calls: readonly Call[], effects: readonly Fields[]): Sequence {
  const handed = calls.map((call, at) => addRecord(book, call, effects[at]));
  return { name, source: "module", file: null, seq: null, test: null, why: null, records: handed.length, handed };
}

// ---------------------------------------------------------------
// Reading a line
// ---------------------------------------------------------------

/** A line that cannot be read, by its file and line from 1. */
export type RefusedLine = { file: string; line: number; cause: string };

/** What a folder of records holds. */
export type RecordsRead = {
  /** The tests' sequences: files in name order, in a file by the line
   * of each sequence's first line. */
  sequences: Sequence[];
  /** Each line with no place, and each refused line, in the order of
   * files and lines. */
  refused: RefusedLine[];
  /** The entries of the folder that are no file of records, in name
   * order. */
  strays: string[];
};

const KEYS: Readonly<Record<string, readonly string[]>> = {
  start: ["spex", "seq", "n", "test"],
  record: ["spex", "seq", "n", "event", "params", "effect"],
  end: ["spex", "seq", "n"],
};

/** A value of a record that is not of its type: `expected <type>,
 * found <data>`, said where the type is named. */
class Mismatch extends Error {}

/** A line's place, what it is, and why it is refused. */
type Entry = { kind: "start" | "record" | "end"; line: number; refused: boolean; record: number };

function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}

/** The reading of one value against its declared type. `staged` holds
 * the values outside the declared ones that this line records, kept
 * only where the whole line is taken. */
function readValue(
  book: Book,
  type: Type,
  data: unknown,
  staged: Map<string, string>,
): Value {
  switch (type.kind) {
    case "optional":
      return data === null ? null : readValue(book, type.of, data, staged);
    case "bool":
      if (typeof data !== "boolean") throw new Mismatch();
      return data;
    case "int":
      if (typeof data !== "number" || !Number.isSafeInteger(data) || data < type.min || data > type.max) throw new Mismatch();
      return data;
    case "value": {
      if (typeof data !== "string") throw new Mismatch();
      const fault = valueFault(data);
      if (fault !== null) throw new GuardError(fault);
      const declared = book.declaration.vocabulary.home.get(data);
      if (declared !== undefined) {
        if (declared.set !== type.set) {
          throw new GuardError(`'${data}' is a declared value of values ${declared.set}; a value belongs to one set`);
        }
        return data;
      }
      const home = book.homes.get(data) ?? staged.get(data);
      if (home !== undefined && home !== type.set) {
        throw new GuardError(`'${data}' is recorded as a value of values ${home} and of values ${type.set}; a value belongs to one set`);
      }
      staged.set(data, type.set);
      return data;
    }
    case "set": {
      if (!Array.isArray(data)) throw new Mismatch();
      const members = data.map((member) => readValue(book, type.of, member, staged));
      if (new Set(members.map(valueTla)).size !== members.length) {
        throw new GuardError(`a value repeats in ${showData(data)}`);
      }
      return settled(members);
    }
  }
}

/** Named values against their declared fields, in name order. `what`
 * is `params` or `effect`. */
function readFields(
  book: Book,
  declared: Record<string, Type>,
  data: unknown,
  what: string,
  staged: Map<string, string>,
): Fields {
  if (!isRecord(data)) throw new GuardError(`${what}: expected named values, found ${showData(data)}`);
  for (const name of Object.keys(data)) {
    if (!Object.hasOwn(declared, name)) throw new GuardError(`${what}: '${name}' is not declared`);
  }
  const fields: Fields = {};
  for (const name of Object.keys(declared).sort(byText)) {
    if (!Object.hasOwn(data, name)) throw new GuardError(`${what}: no value for '${name}'`);
    try {
      fields[name] = readValue(book, declared[name], data[name], staged);
    } catch (error) {
      if (error instanceof Mismatch) {
        throw new GuardError(`${what}: ${name}: expected ${showType(declared[name])}, found ${showData(data[name])}`);
      }
      if (error instanceof GuardError) throw new GuardError(`${what}: ${name}: ${error.message}`);
      throw error;
    }
  }
  return fields;
}

/** What one line is: no place, with its cause; or its sequence and
 * place, with the record it holds and the cause it is refused for. */
type Read =
  | { placed: false; cause: string }
  | {
      placed: true;
      kind: Entry["kind"];
      seq: string;
      n: number;
      test: string | null;
      record: number;
      cause: string | null;
    };

function readLine(book: Book, text: string): Read {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { placed: false, cause: "it is no JSON" };
  }
  if (!isRecord(data)) return { placed: false, cause: "it is no JSON object" };
  const { spex, seq, n } = data;
  if (typeof spex !== "string" || !Object.hasOwn(KEYS, spex)) {
    return { placed: false, cause: `"spex" must be "start", "record" or "end", found ${showData(spex)}` };
  }
  if (typeof seq !== "string" || seq.length < 1 || seq.length > 200) {
    return { placed: false, cause: `"seq" must be a string of 1 to 200 characters, found ${showData(seq)}` };
  }
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) {
    return { placed: false, cause: `"n" must be a whole number from 0, found ${showData(n)}` };
  }
  const kind = spex as Entry["kind"];
  const placed = { placed: true as const, kind, seq, n, test: null, record: -1 };
  const refuse = (cause: string): Read => ({ ...placed, cause });
  const extra = Object.keys(data).find((name) => !KEYS[kind].includes(name));
  if (extra !== undefined) return refuse(`unknown key ${JSON.stringify(extra)}`);
  if (kind === "start") {
    if (data.test !== undefined && typeof data.test !== "string") return refuse(`"test" must be a string, found ${showData(data.test)}`);
    return { ...placed, test: (data.test as string | undefined) ?? null, cause: null };
  }
  if (kind === "end") return { ...placed, cause: null };
  const { event } = data;
  const { events } = book.declaration;
  if (typeof event !== "string" || !Object.hasOwn(events, event)) return refuse(`the binding declares no event ${showData(event)}`);
  const staged = new Map<string, string>();
  try {
    const params = readFields(book, events[event].params, data.params === undefined ? {} : data.params, "params", staged);
    const effect = readFields(book, events[event].effect, data.effect === undefined ? {} : data.effect, "effect", staged);
    for (const [value, set] of staged) book.homes.set(value, set);
    // Read in name order, each set in its one form.
    return { ...placed, record: addSettled(book, { event, params }, effect), cause: null };
  } catch (error) {
    if (error instanceof GuardError) return refuse(`event ${event}: ${error.message}`);
    throw error;
  }
}

// ---------------------------------------------------------------
// A folder of records
// ---------------------------------------------------------------

/** Call `take` with each line of a file ended by LF, read as a stream,
 * with its number from 1; a CR before the LF is not part of it. Gives
 * the number of lines ended and the text after the last LF. */
async function eachLine(path: string, take: (text: string, line: number) => void): Promise<{ lines: number; rest: string }> {
  let pending: Buffer[] = [];
  let line = 0;
  for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
    let from = 0;
    for (;;) {
      const at = chunk.indexOf(10, from);
      if (at < 0) {
        if (from < chunk.length) pending.push(chunk.subarray(from));
        break;
      }
      const piece = chunk.subarray(from, at);
      const whole = pending.length === 0 ? piece : Buffer.concat([...pending, piece]);
      pending = [];
      line += 1;
      let text = whole.toString("utf8");
      if (text.endsWith("\r")) text = text.slice(0, -1);
      take(text, line);
      from = at + 1;
    }
  }
  return { lines: line, rest: Buffer.concat(pending).toString("utf8") };
}

/** One sequence while its file is read. */
type Building = { seq: string; test: string | null; places: Map<number, Entry[]> };

/** Whether a sequence is whole, and the records handed to TLC: at
 * place 0 its one start, at its highest place its one end, every
 * place between one record that is not refused. */
function settle(places: ReadonlyMap<number, readonly Entry[]>): { why: string | null; records: number; handed: number[] } {
  let records = 0;
  for (const entries of places.values()) for (const entry of entries) if (entry.kind === "record") records += 1;
  const handed: number[] = [];
  const start = places.get(0);
  if (start === undefined || !start.some((entry) => entry.kind === "start")) return { why: "it has no start", records, handed };
  if (start.length > 1) {
    return { why: start.every((entry) => entry.kind === "start") ? "its start is written twice" : "place 0 is written twice", records, handed };
  }
  if (start[0].refused) return { why: "its start cannot be read", records, handed };
  // Without one fresh start no record is judged; from it, the places
  // in order, no further than the first that is not as it should be.
  const keys = [...places.keys()].filter((n) => n > 0).sort((a, b) => a - b);
  const highest = keys.length === 0 ? 0 : keys[keys.length - 1];
  let expected = 1;
  let ended = false;
  for (const k of keys) {
    let why: string | null = null;
    const at = places.get(k) as readonly Entry[];
    if (k > expected) why = `place ${expected} is missing`;
    else if (at.length > 1) why = `place ${k} is written twice`;
    else if (at[0].refused) why = `place ${k} cannot be read`;
    else if (at[0].kind === "start") why = `place ${k} is a second start`;
    else if (at[0].kind === "end" && k < highest) why = "a line stands after its end";
    if (why !== null) return { why, records, handed };
    if (at[0].kind === "end") ended = true;
    else handed.push(at[0].record);
    expected = k + 1;
  }
  return { why: ended ? null : "it has no end", records, handed };
}

/**
 * Read every entry of a folder of records in name order (guards-51,
 * guards-52). An entry that is no file named `<name>.jsonl` is told
 * and not read. Each line is read by the binding's declared types into
 * `book`; the lines of one file that share a `seq` are one sequence.
 */
export async function readRecords(folder: string, book: Book): Promise<RecordsRead> {
  const sequences: Sequence[] = [];
  const refused: RefusedLine[] = [];
  const strays: string[] = [];
  for (const file of readdirSync(folder).sort(byText)) {
    const path = join(folder, file);
    if (!/^.+\.jsonl$/.test(file) || !lstatSync(path).isFile()) {
      strays.push(file);
      continue;
    }
    const building = new Map<string, Building>();
    const ended = await eachLine(path, (text, line) => {
      if (text === "") return;
      const read = readLine(book, text);
      if (!read.placed) {
        refused.push({ file, line, cause: read.cause });
        return;
      }
      if (read.cause !== null) refused.push({ file, line, cause: read.cause });
      let sequence = building.get(read.seq);
      if (sequence === undefined) building.set(read.seq, (sequence = { seq: read.seq, test: null, places: new Map() }));
      const entry: Entry = { kind: read.kind, line, refused: read.cause !== null, record: read.record };
      const held = sequence.places.get(read.n);
      if (held === undefined) sequence.places.set(read.n, [entry]);
      else held.push(entry);
      // The test a sequence is named by: its first start at place 0
      // that can be read.
      if (read.kind === "start" && read.n === 0 && read.cause === null && sequence.test === null) sequence.test = read.test;
    });
    // The text after the file's last line end is a line cut short.
    if (ended.rest !== "") refused.push({ file, line: ended.lines + 1, cause: "the line is cut short: it has no line end" });
    for (const one of building.values()) {
      const found = settle(one.places);
      sequences.push({
        name: sequenceName(one.test, file, one.seq),
        source: "tests",
        file,
        seq: one.seq,
        test: one.test,
        ...found,
      });
    }
  }
  return { sequences, refused, strays };
}

// ---------------------------------------------------------------
// The values of a copy, and its runs
// ---------------------------------------------------------------

/** One set's values for TLC: its declared values and every other value
 * the copy's records hold, in the order the set has. */
export type SetValues = { values: string[]; others: number };

/**
 * Each set, in the order of `values`: its declared values and every
 * other value of it the book holds, sorted by the declared order where
 * the set has one, else the declared values as declared and then the
 * others in name order.
 */
export function copyValues(book: Book): Record<string, SetValues> {
  const { sets, orders } = book.declaration.vocabulary;
  const out: Record<string, SetValues> = {};
  for (const [set, declared] of Object.entries(sets)) {
    const others = [...book.homes].filter(([, home]) => home === set).map(([value]) => value);
    const order = Object.hasOwn(orders, set) ? orders[set] : undefined;
    out[set] = {
      values:
        order === undefined
          ? [...declared, ...others.sort(byText)]
          : [...declared, ...others].sort((a, b) => compareInOrder(order, a, b)),
      others: others.length,
    };
  }
  return out;
}

/** One run of TLC: the sequences `from` to `to` (not included) of a
 * copy, the records handed in them, and each different record's place
 * in the run's `SpexRecord`, from 1, by its number in the book. */
export type Run = { from: number; to: number; records: number; index: Map<number, number> };

/**
 * Cut a copy's sequences into runs, in order: a run is closed before
 * the sequence that would bring it past `mostRecords` handed records
 * or past `mostDifferent` different records. A sequence with more is
 * a run alone. No sequence, no run.
 */
export function runsOf(sequences: readonly Sequence[], mostRecords = MOST_RECORDS, mostDifferent = MOST_DIFFERENT): Run[] {
  const runs: Run[] = [];
  let run: Run = { from: 0, to: 0, records: 0, index: new Map() };
  sequences.forEach((sequence, at) => {
    const fresh = new Set<number>();
    for (const record of sequence.handed) if (!run.index.has(record)) fresh.add(record);
    if (run.to > run.from && (run.records + sequence.handed.length > mostRecords || run.index.size + fresh.size > mostDifferent)) {
      runs.push(run);
      run = { from: at, to: at, records: 0, index: new Map() };
    }
    for (const record of sequence.handed) if (!run.index.has(record)) run.index.set(record, run.index.size + 1);
    run.records += sequence.handed.length;
    run.to = at + 1;
  });
  if (run.to > run.from) runs.push(run);
  return runs;
}

// ---------------------------------------------------------------
// What TLC says of a sequence
// ---------------------------------------------------------------

/** What TLC printed for one sequence: how many of its handed records
 * were matched, at how many the rule applied, what the model says of
 * the first not matched (`matched` where every one was), and the
 * model's effect there, or null. */
export type Judged = {
  matched: number;
  applied: number;
  said: "matched" | "forbidden" | "differs" | "not legal";
  model: Tla | null;
};

// ---------------------------------------------------------------
// Cases at the opening of a sequence
// ---------------------------------------------------------------

/** One text for a value, whatever the order of a set's members. */
function valueKey(value: Value): string {
  return Array.isArray(value) ? `{${value.map(valueKey).sort(byText).join(",")}}` : JSON.stringify(value);
}

/** One text for named values, whatever their order. */
function fieldsKey(fields: Fields): string {
  return Object.keys(fields)
    .sort(byText)
    .map((name) => `${name}=${valueKey(fields[name])}`)
    .join(";");
}

/** One text for an event with its params. */
export function callKey(call: Call): string {
  return `${call.event}\n${fieldsKey(call.params)}`;
}

/** A field a step states whose recorded value is another. */
export type StatedDifference = { field: string; stated: Value; observed: Value };

/**
 * The first of the first `compared` steps of `steps` whose record, of
 * `handed` in order, differs in a field the step states, with each such
 * field, the values compared as values of their types; null where every
 * such step's record is as it states. A forbidden case compares every
 * step but its last, whose effect TLC alone judges (guards-21); its
 * reproduction compares them all (guards-71).
 */
export function stepFailure(
  steps: readonly Step[],
  handed: readonly number[],
  book: Book,
  compared = steps.length,
): { step: number; differences: StatedDifference[] } | null {
  for (const [at, step] of steps.slice(0, compared).entries()) {
    const record = book.records[handed[at]];
    if (record === undefined) return null;
    const differences: StatedDifference[] = [];
    for (const [field, stated] of Object.entries(step.effect)) {
      const observed = Object.hasOwn(record.effect, field) ? record.effect[field] : null;
      if (!Object.hasOwn(record.effect, field) || valueKey(stated) !== valueKey(observed)) {
        differences.push({ field, stated, observed });
      }
    }
    if (differences.length > 0) return { step: at + 1, differences };
  }
  return null;
}

/** A sequence of the tests that opens with a case, and the first step
 * there, of those the case compares, that is not as the case states. */
export type Opening = { sequence: number; failed: { step: number; differences: StatedDifference[] } | null };

/**
 * Every sequence of the tests that opens with the case's steps: its
 * first handed records, as many as the case has steps, hold the case's
 * events with the case's params. By the sequence's place in
 * `sequences`, in order; `compared` is as `stepFailure` takes it.
 */
export function caseOpenings(steps: readonly Step[], sequences: readonly Sequence[], book: Book, compared = steps.length): Opening[] {
  const openings: Opening[] = [];
  sequences.forEach((sequence, at) => {
    if (sequence.source !== "tests" || sequence.handed.length < steps.length) return;
    const opens = steps.every((step, j) => callKey(step) === callKey(book.records[sequence.handed[j]].call));
    if (opens) openings.push({ sequence: at, failed: stepFailure(steps, sequence.handed, book, compared) });
  });
  return openings;
}

// ---------------------------------------------------------------
// How much of the model the records reached
// ---------------------------------------------------------------

/**
 * Follow TLC's table of the model's steps with the matched records of
 * each sequence judged: from the table's start, each record's row by
 * the state and its event with its params, reached where the row's
 * effect is the record's; where there is none, the sequence's other
 * matched records are beyond the declared values. It looks up and
 * evaluates nothing.
 */
export function reach(
  table: Table,
  sequences: readonly Sequence[],
  judged: readonly (Judged | null)[],
  book: Book,
): { reached: Set<Row>; beyond: number } {
  const rowAt = new Map<string, Row>();
  for (const row of table.rows) rowAt.set(`${row.from}\n${callKey(row.call)}`, row);
  const reached = new Set<Row>();
  let beyond = 0;
  sequences.forEach((sequence, k) => {
    const answer = judged[k];
    if (answer === null || answer === undefined) return;
    let state = table.start;
    for (let j = 0; j < answer.matched; j += 1) {
      const record = book.records[sequence.handed[j]];
      const row = rowAt.get(`${state}\n${callKey(record.call)}`);
      if (row === undefined || fieldsKey(row.effect) !== fieldsKey(record.effect)) {
        beyond += answer.matched - j;
        break;
      }
      reached.add(row);
      state = row.next;
    }
  });
  return { reached, beyond };
}
