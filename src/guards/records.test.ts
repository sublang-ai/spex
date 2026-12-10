// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the records of the code read
 * from a folder of lines, grouped into sequences, each found whole or
 * not; the values of a copy, its runs, a permitted case at the opening
 * of a sequence, and TLC's table followed with the matched records.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Row, Table } from "./checks.js";
import { parseBinding } from "./files.js";
import {
  ATTACK_W1,
  ATTACK_W2,
  HAND_4711,
  HAND_4712,
  LOCK,
  LOCK_PARTS,
  ORDER_W1,
  line,
  withRecords,
} from "./records-fixture.test.js";
import {
  MOST_DIFFERENT,
  MOST_RECORDS,
  addRecord,
  caseOpenings,
  copyValues,
  moduleCaseName,
  moduleSequence,
  moduleStepName,
  newBook,
  reach,
  readRecords,
  runsOf,
  sequenceName,
  stepFailure,
  valueTla,
  type Book,
  type Sequence,
} from "./records.js";
import type { Declaration, Step } from "./types.js";

/** Read `files` as a folder of records for `declaration`. */
async function read(files: Record<string, string>, declaration: Declaration = LOCK) {
  const book = newBook(declaration);
  const found = await withRecords(files, (folder) => readRecords(folder, book));
  return { ...found, book };
}

/** How the design tells a sequence that is not whole. */
function told(sequence: Sequence): string {
  const s = sequence.records === 1 ? "" : "s";
  return `${sequence.name}: not whole: ${sequence.why}; ${sequence.handed.length} of its ${sequence.records} record${s} handed to TLC`;
}

const START = (seq: string, test?: string): string => line({ spex: "start", seq, n: 0, ...(test === undefined ? {} : { test }) });
const TAKE = (seq: string, n: number, who: string, granted: boolean, holder: string | null, waiting: string[]): string =>
  line({ spex: "record", seq, n, event: "take", params: { who }, effect: { granted, holder, waiting } });
const END = (seq: string, n: number): string => line({ spex: "end", seq, n });
const lines = (...all: string[]): string => `${all.join("\n")}\n`;

describe("records: the hand-written lines of two processes", () => {
  it("reads every sequence of each file, by file and seq, with its name, whole or not", async () => {
    const found = await read({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712 });
    assert.deepEqual(found.strays, []);
    assert.deepEqual(found.refused, [
      { file: "4712.jsonl", line: 9, cause: "it is no JSON" },
      { file: "4712.jsonl", line: 12, cause: 'the binding declares no event "grab"' },
      { file: "4712.jsonl", line: 17, cause: "the line is cut short: it has no line end" },
    ]);
    assert.deepEqual(
      found.sequences.map((sequence) => sequence.name),
      [
        '"TestWaitAndPass" (4711.jsonl, seq "1")',
        '"TestNewUsers" (4711.jsonl, seq "2")',
        '"TestThirdTaker" (4711.jsonl, seq "3")',
        '"TestLeaveCount" (4711.jsonl, seq "4")',
        '"TestGap" (4712.jsonl, seq "1")',
        '"TestTakeTwice" (4712.jsonl, seq "2")',
        '"TestGrab" (4712.jsonl, seq "3")',
        '(4712.jsonl, seq "4")',
      ],
    );
    // Both processes number their sequences from 1; each file's are its own.
    assert.deepEqual(
      found.sequences.map((sequence) => [sequence.file, sequence.seq, sequence.records, sequence.handed.length]),
      [
        ["4711.jsonl", "1", 4, 4],
        ["4711.jsonl", "2", 5, 5],
        ["4711.jsonl", "3", 4, 4],
        ["4711.jsonl", "4", 4, 4],
        ["4712.jsonl", "1", 2, 1],
        ["4712.jsonl", "2", 2, 2],
        ["4712.jsonl", "3", 3, 1],
        ["4712.jsonl", "4", 1, 1],
      ],
    );
    assert.deepEqual(found.sequences.filter((sequence) => sequence.why !== null).map(told), [
      '"TestGap" (4712.jsonl, seq "1"): not whole: place 2 is missing; 1 of its 2 records handed to TLC',
      '"TestGrab" (4712.jsonl, seq "3"): not whole: place 2 cannot be read; 1 of its 3 records handed to TLC',
      '(4712.jsonl, seq "4"): not whole: it has no end; 1 of its 1 record handed to TLC',
    ]);
    // Each different record once, its sets' members by their text; a
    // record no sequence hands to TLC is in the book all the same.
    assert.equal(found.book.records.length, 17);
    assert.equal(runsOf(found.sequences)[0].index.size, 16);
    assert.equal(
      found.book.records[2].text,
      '<<[event |-> "take", who |-> "bob"], [granted |-> FALSE, holder |-> "ann", waiting |-> {"bob", "cy"}]>>',
    );
    assert.deepEqual(found.sequences[2].handed, [0, 9, 10, 3]);
  });

  it("takes the values outside the declared ones, and gives each set its values in its order", async () => {
    const found = await read({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712 });
    assert.deepEqual(copyValues(found.book), { user: { values: ["Al", "ann", "bob", "cy", "zed"], others: 2 } });
    const parts = await read({ "w1.jsonl": ORDER_W1 }, LOCK_PARTS);
    // By parts `x/k` comes first; by text `x-b/k` would.
    assert.deepEqual(copyValues(parts.book), { user: { values: ["ann", "bob", "cy", "x/k", "x-b/k"], others: 2 } });
    assert.equal(parts.sequences.filter((sequence) => sequence.why === null).length, 2);
  });

  it("gives a set with no order its declared values as declared, then the others in name order", async () => {
    const declaration = parseBinding(
      "format: 1\nvalues: { room: { declared: [west, east] } }\nevents:\n  go: { params: { to: room } }\n",
    );
    const go = (seq: string, n: number, to: string): string => line({ spex: "record", seq, n, event: "go", params: { to } });
    const found = await read({ "1.jsonl": lines(START("1"), go("1", 1, "zz"), go("1", 2, "north"), go("1", 3, "east"), END("1", 4)) }, declaration);
    assert.deepEqual(copyValues(found.book), { room: { values: ["west", "east", "north", "zz"], others: 2 } });
  });
});

describe("records: the attacks", () => {
  it("refuses each bad line by its words, and spoils only its own sequence from its place on", async () => {
    const found = await read({ "w1.jsonl": ATTACK_W1, "w2.jsonl": ATTACK_W2 });
    assert.deepEqual(
      found.refused.map((one) => `${one.file}:${one.line}: ${one.cause}`),
      [
        'w1.jsonl:12: the binding declares no event "grab"',
        "w1.jsonl:27: event take: effect: no value for 'waiting'",
        'w1.jsonl:39: the binding declares no event "constructor"',
        'w1.jsonl:53: unknown key "note"',
        "w1.jsonl:54: event take: params: '__proto__' is not declared",
        'w1.jsonl:57: event take: params: who: " eve" cannot be a value (printable ASCII, no space at either end)',
        "w1.jsonl:58: event leave: effect: queue: expected 0..2, found 7",
        'w1.jsonl:59: event take: effect: waiting: a value repeats in ["ann","ann"]',
      ],
    );
    const byTest = new Map(found.sequences.map((sequence) => [sequence.name, sequence]));
    const not = found.sequences.filter((sequence) => sequence.why !== null).map(told);
    for (const said of [
      '(w1.jsonl, seq "2"): not whole: it has no start; 0 of its 2 records handed to TLC',
      '"PlaceTwice" (w1.jsonl, seq "4"): not whole: place 2 is written twice; 1 of its 4 records handed to TLC',
      '"LineAfterEnd" (w1.jsonl, seq "11"): not whole: a line stands after its end; 2 of its 3 records handed to TLC',
      '"StartTwice" (w1.jsonl, seq "12"): not whole: its start is written twice; 0 of its 1 record handed to TLC',
      '"FarPlace" (w1.jsonl, seq "10"): not whole: place 2 is missing; 1 of its 2 records handed to TLC',
      // A record after the end mark at the end's own place.
      '"AfterEnd" (w1.jsonl, seq "5"): not whole: place 3 is written twice; 2 of its 3 records handed to TLC',
      '"ProtoEvent" (w1.jsonl, seq "9"): not whole: place 1 cannot be read; 0 of its 1 record handed to TLC',
    ]) {
      assert.ok(not.includes(said), `${said}\n${not.join("\n")}`);
    }
    // Two processes numbering from 1, the lines of two sequences mixed: each whole.
    for (const name of ['"SecondProcessA" (w2.jsonl, seq "1")', '"SecondProcessB" (w2.jsonl, seq "2")', '"ForbiddenAfterUnmatched" (w1.jsonl, seq "1")']) {
      assert.equal(byTest.get(name)?.why, null, name);
    }
    // A start and an end alone are whole, with no record.
    assert.deepEqual(byTest.get('"Empty" (w1.jsonl, seq "13")'), {
      name: '"Empty" (w1.jsonl, seq "13")', source: "tests", file: "w1.jsonl", seq: "13", test: "Empty", why: null, records: 0, handed: [],
    });
    // The sequences of a file stand by the line of their first line.
    assert.deepEqual(
      found.sequences.map((sequence) => `${sequence.file} ${sequence.seq}`),
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "11", "12", "13", "14", "15", "10"].map((seq) => `w1.jsonl ${seq}`).concat(["w2.jsonl 1", "w2.jsonl 2"]),
    );
  });

  it("writes a name with a line end and TLA+ text in it as JSON writes a string", async () => {
    const test = "Line\nASSUME FALSE (* \\* \"";
    const found = await read({ "1.jsonl": lines(START("1", test), END("1", 1)) });
    assert.equal(found.sequences[0].name, '"Line\\nASSUME FALSE (* \\\\* \\"" (1.jsonl, seq "1")');
    assert.equal(sequenceName(null, "1.jsonl", 'a"b'), '(1.jsonl, seq "a\\"b")');
  });

  it("takes values holding a quote, a backslash and the marks of TLA+ comments", async () => {
    const odd = ['a"b', "c\\d", "(*e", "f\\*g"];
    const found = await read({ "1.jsonl": lines(START("1"), ...odd.map((who, at) => TAKE("1", at + 1, who, at === 0, odd[0], odd.slice(1, at + 1))), END("1", 5)) });
    assert.deepEqual(found.refused, []);
    assert.equal(found.sequences[0].why, null);
    assert.equal(
      found.book.records[3].text,
      '<<[event |-> "take", who |-> "f\\\\*g"], [granted |-> FALSE, holder |-> "a\\"b", waiting |-> {"(*e", "c\\\\d", "f\\\\*g"}]>>',
    );
  });

  it("reads a place of 2,000,000,000 at once", async () => {
    const started = Date.now();
    const found = await read({ "1.jsonl": lines(START("1"), TAKE("1", 1, "ann", true, "ann", []), TAKE("1", 2_000_000_000, "bob", true, "ann", ["bob"]), END("1", 2_000_000_001)) });
    assert.equal(found.sequences[0].why, "place 2 is missing");
    assert.equal(found.sequences[0].handed.length, 1);
    assert.ok(Date.now() - started < 5000);
  });
});

describe("records: a line with no place (guards-51)", () => {
  const rows: [string, string][] = [
    ["panic: runtime error", "it is no JSON"],
    ["[1, 2]", "it is no JSON object"],
    ['"start"', "it is no JSON object"],
    [line({ spex: "begin", seq: "1", n: 0 }), '"spex" must be "start", "record" or "end", found "begin"'],
    [line({ seq: "1", n: 0 }), '"spex" must be "start", "record" or "end", found nothing'],
    [line({ spex: "start", seq: "", n: 0 }), '"seq" must be a string of 1 to 200 characters, found ""'],
    [line({ spex: "start", seq: 7, n: 0 }), '"seq" must be a string of 1 to 200 characters, found 7'],
    [line({ spex: "start", seq: "s".repeat(201), n: 0 }), `"seq" must be a string of 1 to 200 characters, found "${"s".repeat(76)}...`],
    [line({ spex: "start", seq: "1", n: -1 }), '"n" must be a whole number from 0, found -1'],
    [line({ spex: "start", seq: "1", n: 1.5 }), '"n" must be a whole number from 0, found 1.5'],
    [line({ spex: "start", seq: "1", n: "0" }), '"n" must be a whole number from 0, found "0"'],
  ];
  for (const [text, cause] of rows) {
    it(`tells ${JSON.stringify(text.slice(0, 40))} as ${cause}`, async () => {
      const found = await read({ "1.jsonl": lines(text) });
      assert.deepEqual(found.refused, [{ file: "1.jsonl", line: 1, cause }]);
      assert.deepEqual(found.sequences, []);
    });
  }

  it("tells the text after a file's last line end as a line cut short, and reads it into no sequence", async () => {
    const found = await read({ "1.jsonl": `${START("1")}\n\n${END("1", 1)}` });
    assert.deepEqual(found.refused, [{ file: "1.jsonl", line: 3, cause: "the line is cut short: it has no line end" }]);
    assert.equal(found.sequences[0].why, "it has no end");
  });

  it("passes over an empty line, reads no CR before a line end, and reads the last of a key written twice", async () => {
    const twice = '{"spex":"end","seq":"1","n":9,"n":1}';
    const found = await read({ "1.jsonl": `${START("1", "T")}\r\n\n\r\n${twice}\r\n` });
    assert.deepEqual(found.refused, []);
    assert.equal(found.sequences[0].why, null);
  });

  it("tells each entry that is no file of records and reads none of it", async () => {
    const book = newBook(LOCK);
    const found = await withRecords({ "a.jsonl": lines(START("1"), END("1", 1)), "notes.txt": "x", ".jsonl": "x" }, async (folder) => {
      mkdirSync(join(folder, "deep.jsonl"));
      return readRecords(folder, book);
    });
    assert.deepEqual(found.strays, [".jsonl", "deep.jsonl", "notes.txt"]);
    assert.equal(found.sequences.length, 1);
  });
});

describe("records: a refused line (guards-51)", () => {
  /** The record line at place 1 of a sequence otherwise whole. */
  const at1 = (data: Record<string, unknown>): Record<string, string> => ({
    "1.jsonl": lines(START("1"), line({ spex: "record", seq: "1", n: 1, ...data }), END("1", 2)),
  });
  const TAKE_OK = { event: "take", params: { who: "ann" }, effect: { granted: true, holder: "ann", waiting: [] } };
  const rows: [string, Record<string, unknown>, string][] = [
    ["a key its kind does not take", { ...TAKE_OK, test: "x" }, 'unknown key "test"'],
    ["an undeclared event", { ...TAKE_OK, event: "grab" }, 'the binding declares no event "grab"'],
    ["an event named as what every object has", { ...TAKE_OK, event: "constructor" }, 'the binding declares no event "constructor"'],
    ["no event", { params: {} }, "the binding declares no event nothing"],
    ["params that are no object", { ...TAKE_OK, params: [1] }, "event take: params: expected named values, found [1]"],
    ["an effect that is no object", { ...TAKE_OK, effect: "x" }, 'event take: effect: expected named values, found "x"'],
    ["an effect of null", { ...TAKE_OK, effect: null }, "event take: effect: expected named values, found null"],
    ["an undeclared param", { ...TAKE_OK, params: { who: "ann", how: 1 } }, "event take: params: 'how' is not declared"],
    ["an undeclared effect field", { ...TAKE_OK, effect: { ...TAKE_OK.effect, hold: 1 } }, "event take: effect: 'hold' is not declared"],
    ["a param left out", { ...TAKE_OK, params: {} }, "event take: params: no value for 'who'"],
    ["params left out where the event declares one", { event: "take", effect: TAKE_OK.effect }, "event take: params: no value for 'who'"],
    ["an effect field left out", { ...TAKE_OK, effect: { granted: true, holder: "ann" } }, "event take: effect: no value for 'waiting'"],
    ["a number out of its range", { event: "leave", params: { who: "ann" }, effect: { holder: null, queue: 3 } }, "event leave: effect: queue: expected 0..2, found 3"],
    ["a string for a bool", { ...TAKE_OK, effect: { ...TAKE_OK.effect, granted: "yes" } }, 'event take: effect: granted: expected bool, found "yes"'],
    ["null where the type has no ?", { ...TAKE_OK, params: { who: null } }, "event take: params: who: expected user, found null"],
    ["a set that is no list", { ...TAKE_OK, effect: { ...TAKE_OK.effect, waiting: "bob" } }, 'event take: effect: waiting: expected set of user, found "bob"'],
    ["a set with a member of another type", { ...TAKE_OK, effect: { ...TAKE_OK.effect, waiting: ["bob", 1] } }, 'event take: effect: waiting: expected set of user, found ["bob",1]'],
    ["a set with a value twice", { ...TAKE_OK, effect: { ...TAKE_OK.effect, waiting: ["bob", "bob"] } }, 'event take: effect: waiting: a value repeats in ["bob","bob"]'],
    ["a value with a space at its end", { ...TAKE_OK, params: { who: "eve " } }, 'event take: params: who: "eve " cannot be a value (printable ASCII, no space at either end)'],
    ["a value beyond printable ASCII", { ...TAKE_OK, params: { who: "é" } }, 'event take: params: who: "é" cannot be a value (printable ASCII, no space at either end)'],
    ["a value with a line end", { ...TAKE_OK, params: { who: "a\nb" } }, 'event take: params: who: "a\\nb" cannot be a value (printable ASCII, no space at either end)'],
    ["a value holding a backtick", { ...TAKE_OK, params: { who: "`" } }, 'event take: params: who: "`" cannot be a value (no backtick: TLC does not read one in a string as written)'],
    ["the value none", { ...TAKE_OK, params: { who: "none" } }, "event take: params: who: 'none' cannot be a value"],
    ["the value true", { ...TAKE_OK, effect: { ...TAKE_OK.effect, holder: "true" } }, "event take: effect: holder: 'true' cannot be a value"],
  ];
  for (const [name, data, cause] of rows) {
    it(`refuses ${name}`, async () => {
      const found = await read(at1(data));
      assert.deepEqual(found.refused, [{ file: "1.jsonl", line: 2, cause }]);
      assert.equal(found.sequences[0].why, "place 1 cannot be read");
      assert.equal(found.sequences[0].records, 1);
    });
  }

  it("refuses a start whose test is no string, and a start or end with a key too many", async () => {
    const found = await read({
      "1.jsonl": lines(line({ spex: "start", seq: "1", n: 0, test: 5 }), END("1", 1)),
      "2.jsonl": lines(START("1"), line({ spex: "end", seq: "1", n: 1, records: 0 })),
    });
    assert.deepEqual(found.refused, [
      { file: "1.jsonl", line: 1, cause: '"test" must be a string, found 5' },
      { file: "2.jsonl", line: 2, cause: 'unknown key "records"' },
    ]);
    assert.deepEqual(found.sequences.map((sequence) => [sequence.name, sequence.why]), [
      ['(1.jsonl, seq "1")', "its start cannot be read"],
      ['(2.jsonl, seq "1")', "place 1 cannot be read"],
    ]);
  });

  it("takes a record that leaves out params and effect where its event declares none", async () => {
    const found = await read({ "1.jsonl": lines(START("1"), line({ spex: "record", seq: "1", n: 1, event: "reset" }), END("1", 2)) });
    assert.deepEqual(found.refused, []);
    assert.equal(found.book.records[0].text, '<<[event |-> "reset"], <<>>>>');
  });

  it("refuses a value of one set recorded under another, declared or recorded before", async () => {
    const declaration = parseBinding(
      "format: 1\nvalues: { user: { declared: [ann] }, room: { declared: [east] } }\nevents:\n  go: { params: { who: user, to: room } }\n",
    );
    const go = (n: number, who: string, to: string): string => line({ spex: "record", seq: "1", n, event: "go", params: { who, to } });
    const found = await read(
      {
        "1.jsonl": lines(START("1"), go(1, "zed", "north"), go(2, "east", "east"), go(3, "ann", "zed"), go(4, "kim", "kim"), END("1", 5)),
      },
      declaration,
    );
    assert.deepEqual(found.refused.map((one) => one.cause), [
      "event go: params: who: 'east' is a declared value of values room; a value belongs to one set",
      "event go: params: to: 'zed' is recorded as a value of values user and of values room; a value belongs to one set",
      "event go: params: who: 'kim' is recorded as a value of values room and of values user; a value belongs to one set",
    ]);
    // Only the lines taken add values to the copy.
    assert.deepEqual(copyValues(found.book), { user: { values: ["ann", "zed"], others: 1 }, room: { values: ["east", "north"], others: 1 } });
  });
});

describe("records: when a sequence is whole (guards-52)", () => {
  const R = (n: number, who = "ann"): string => TAKE("1", n, who, true, who, []);
  const rows: [string, string[], string | null, number][] = [
    ["a start, its records and an end", [START("1"), R(1), R(2), END("1", 3)], null, 2],
    ["no start", [R(1), END("1", 2)], "it has no start", 0],
    ["a record at place 0", [line({ spex: "record", seq: "1", n: 0, event: "reset" }), R(1), END("1", 2)], "it has no start", 0],
    ["its start twice", [START("1"), START("1"), R(1), END("1", 2)], "its start is written twice", 0],
    ["a start and another line at place 0", [START("1"), END("1", 0), R(1), END("1", 2)], "place 0 is written twice", 0],
    ["a start that is refused", [line({ spex: "start", seq: "1", n: 0, x: 1 }), R(1), END("1", 2)], "its start cannot be read", 0],
    ["a place missing", [START("1"), R(1), R(3), END("1", 4)], "place 2 is missing", 1],
    ["a place written twice", [START("1"), R(1), R(2), R(2, "bob"), END("1", 3)], "place 2 is written twice", 1],
    ["a place that cannot be read", [START("1"), R(1), line({ spex: "record", seq: "1", n: 2, event: "grab" }), R(3), END("1", 4)], "place 2 cannot be read", 1],
    ["a second start", [START("1"), R(1), line({ spex: "start", seq: "1", n: 2 }), R(3), END("1", 4)], "place 2 is a second start", 1],
    ["a line after its end", [START("1"), R(1), END("1", 2), R(3)], "a line stands after its end", 1],
    ["no end", [START("1"), R(1), R(2)], "it has no end", 2],
    ["a start alone", [START("1")], "it has no end", 0],
    ["the first of two faults: a gap before a place twice", [START("1"), R(1), R(3), R(3), END("1", 4)], "place 2 is missing", 1],
  ];
  for (const [name, all, why, handed] of rows) {
    it(`finds ${name} ${why === null ? "whole" : `not whole: ${why}`}`, async () => {
      // The order of lines in a file is not read.
      const found = await read({ "1.jsonl": lines(...[...all].reverse()) });
      assert.equal(found.sequences[0].why, why);
      assert.equal(found.sequences[0].handed.length, handed);
    });
  }

  it("names the test of the start, and none where the start is missing", async () => {
    const found = await read({ "1.jsonl": lines(START("a", "TestA"), END("a", 1), R(1), END("1", 2)) });
    assert.deepEqual(found.sequences.map((sequence) => [sequence.name, sequence.test]), [
      ['"TestA" (1.jsonl, seq "a")', "TestA"],
      ['(1.jsonl, seq "1")', null],
    ]);
  });
});

describe("records: the module's sequences", () => {
  it("puts the module's observed effects in the same book as the tests' lines", async () => {
    const book = newBook(LOCK);
    const calls = [
      { event: "take", params: { who: "ann" } },
      { event: "take", params: { who: "cy" } },
    ];
    // The module's sets come in declared order; a probe's in any order.
    const sequence = moduleSequence(book, moduleCaseName("permitted", "a second taker waits"), calls, [
      { granted: true, holder: "ann", waiting: [] },
      { granted: false, holder: "ann", waiting: ["cy"] },
    ]);
    assert.deepEqual(sequence, {
      name: 'the module, the permitted case "a second taker waits"', source: "module", file: null, seq: null, test: null, why: null, records: 2, handed: [0, 1],
    });
    assert.equal(moduleCaseName("forbidden", "a second taker gets the lock"), 'the module, the forbidden case "a second taker gets the lock"');
    assert.equal(moduleStepName(3), "the module, step 3 of the model");
    const tests = await withRecords({ "1.jsonl": HAND_4711 }, (folder) => readRecords(folder, book));
    assert.deepEqual(tests.sequences[0].handed.slice(0, 2), [0, 1]);
    assert.equal(addRecord(book, { event: "take", params: { who: "bob" } }, { waiting: ["cy", "bob"], holder: "ann", granted: false }), 2);
    assert.equal(valueTla(["cy", "bob", "Al"]), '{"Al", "bob", "cy"}');
    assert.equal(valueTla(-3), "(-3)");
  });
});

describe("records: runs", () => {
  /** Sequences of the given handed records, by number. */
  const sequences = (...all: number[][]): Sequence[] =>
    all.map((handed, at) => ({ name: `s${at}`, source: "tests", file: "1.jsonl", seq: String(at), test: null, why: null, records: handed.length, handed }));

  it("closes a run before the sequence that would bring it past either bound", () => {
    assert.equal(MOST_RECORDS, 100_000);
    assert.equal(MOST_DIFFERENT, 20_000);
    const byRecords = runsOf(sequences([1, 1, 1], [1, 1], [2]), 5, 100);
    assert.deepEqual(byRecords.map((run) => [run.from, run.to, run.records]), [[0, 2, 5], [2, 3, 1]]);
    const byDifferent = runsOf(sequences([1, 2], [1, 3], [4]), 100, 3);
    assert.deepEqual(byDifferent.map((run) => [run.from, run.to, [...run.index]]), [
      [0, 2, [[1, 1], [2, 2], [3, 3]]],
      [2, 3, [[4, 1]]],
    ]);
    // A sequence with more is a run alone.
    assert.deepEqual(runsOf(sequences([1], [1, 2, 3, 4, 5, 6], [7]), 4, 100).map((run) => [run.from, run.to]), [[0, 1], [1, 2], [2, 3]]);
    assert.deepEqual(runsOf([], 4, 4), []);
    // A sequence with no record still has a place in a run.
    assert.deepEqual(runsOf(sequences([]), 4, 4).map((run) => [run.from, run.to, run.records]), [[0, 1, 0]]);
  });
});

describe("records: a case at the opening of a sequence (guards-56, guards-71)", () => {
  const NEXT: Step[] = [
    { event: "take", params: { who: "ann" }, effect: {} },
    { event: "take", params: { who: "cy" }, effect: {} },
    { event: "take", params: { who: "bob" }, effect: {} },
    { event: "leave", params: { who: "ann" }, effect: { holder: "bob", queue: 1 } },
  ];
  const WAITS: Step[] = [
    { event: "take", params: { who: "ann" }, effect: { granted: true } },
    { event: "take", params: { who: "bob" }, effect: { granted: false, holder: "ann", waiting: ["bob"] } },
  ];

  it("finds every sequence that opens with a case, and none that opens it only in part", async () => {
    const found = await read({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712, "7.jsonl": lines(START("7"), TAKE("7", 1, "ann", true, "ann", []), TAKE("7", 2, "cy", false, "ann", ["cy"]), END("7", 3)) });
    assert.deepEqual(caseOpenings(NEXT, found.sequences, found.book), [{ sequence: 0, failed: null }]);
    assert.deepEqual(caseOpenings(WAITS, found.sequences, found.book), [{ sequence: 2, failed: null }]);
    // The module's sequences are matched to no case.
    const module = moduleSequence(found.book, moduleCaseName("permitted", "x"), [WAITS[0]], [{ granted: true, holder: "ann", waiting: [] }]);
    assert.deepEqual(caseOpenings(WAITS.slice(0, 1), [module], found.book), []);
  });

  it("names the first step whose record differs in a field the step states, with both values", async () => {
    const found = await read({
      "1.jsonl": lines(
        START("1", "test_first_waiting_user_is_next"),
        TAKE("1", 1, "ann", true, "ann", []),
        TAKE("1", 2, "cy", false, "ann", ["cy"]),
        TAKE("1", 3, "bob", false, "ann", ["cy", "bob"]),
        line({ spex: "record", seq: "1", n: 4, event: "leave", params: { who: "ann" }, effect: { holder: "bob", queue: 2 } }),
        END("1", 5),
      ),
    });
    assert.deepEqual(caseOpenings(NEXT, found.sequences, found.book), [
      { sequence: 0, failed: { step: 4, differences: [{ field: "queue", stated: 1, observed: 2 }] } },
    ]);
    // A forbidden case compares every step but its last: its last
    // record TLC alone judges.
    assert.deepEqual(caseOpenings(NEXT, found.sequences, found.book, NEXT.length - 1), [{ sequence: 0, failed: null }]);
    assert.equal(stepFailure(NEXT, found.sequences[0].handed, found.book, 3), null);
    assert.deepEqual(stepFailure(NEXT, found.sequences[0].handed, found.book)?.step, 4);
    // A set is compared as a set.
    assert.equal(stepFailure([{ event: "take", params: { who: "cy" }, effect: { waiting: ["cy", "bob"] } }], [found.sequences[0].handed[2]], found.book), null);
  });
});

describe("records: how much of the model the records reached", () => {
  it("follows TLC's table with each sequence's matched records, the rest beyond the declared values", async () => {
    const found = await read({ "4711.jsonl": HAND_4711 });
    const book: Book = found.book;
    const [r1, r2] = [book.records[0], book.records[1]];
    // Two rows: take ann from the start, then take cy.
    const rows: Row[] = [
      { from: "s0", call: r1.call, effect: { granted: true, holder: "ann", waiting: [] }, next: "s1", applies: false },
      { from: "s1", call: r2.call, effect: { granted: false, holder: "ann", waiting: ["cy"] }, next: "s2", applies: true },
      { from: "s1", call: { event: "leave", params: { who: "ann" } }, effect: { holder: null, queue: 0 }, next: "s0", applies: false },
    ];
    const table: Table = { start: "s0", rows, paths: new Map() };
    const judged = [
      { matched: 4, applied: 2, said: "matched" as const, model: null },
      { matched: 5, applied: 2, said: "matched" as const, model: null },
      null,
      { matched: 1, applied: 0, said: "differs" as const, model: null },
    ];
    const { reached, beyond } = reach(table, found.sequences, judged, book);
    assert.deepEqual([...reached], [rows[0], rows[1]]);
    // Sequence 1 leaves the table at its third record, sequence 2 at its first.
    assert.equal(beyond, 2 + 5);
  });
});
