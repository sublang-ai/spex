// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the TLA+ files Spex writes
 * around a guard's translations. What TLC makes of them is the
 * integration suite's to show; here, that they are written from the
 * data alone.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  casesModule,
  compareCfg,
  compareModule,
  evaluateCfg,
  formModule,
  modelCfg,
  modelModule,
  recordsCfg,
  recordsModule,
} from "./harness.js";
import { HAND_4711, HAND_4712, HAND_TLA, LOCK, withRecords } from "./records-fixture.test.js";
import { copyValues, moduleSequence, newBook, readRecords, runsOf, type Sequence } from "./records.js";
import { parseBinding } from "./files.js";
import { vocabulary, type Case } from "./types.js";

/** One ordered set, one in no order, and one whose values a
 * configuration file cannot write. */
const VOCAB = vocabulary(
  { user: ["ann", "bob", "cy"], room: ["east", "west"], plan: ['a"b', "c\\d"] },
  { user: { rule: "text" }, plan: { rule: "text" } },
);

/** What every file for TLC defines after its EXTENDS line for VOCAB,
 * with the empty line that follows. */
const VALUES = [
  "",
  "\\* values.user in the order the binding declares.",
  'SpexUserOrder == <<"ann", "bob", "cy">>',
  "SpexUserBefore(x, y) ==",
  "  \\E i, j \\in 1..Len(SpexUserOrder) :",
  "    i < j /\\ SpexUserOrder[i] = x /\\ SpexUserOrder[j] = y",
  "",
  "\\* values.plan as the binding declares them, which a configuration file cannot write.",
  'SpexPlanValues == {"a\\"b", "c\\\\d"}',
  "",
  "\\* values.plan in the order the binding declares.",
  'SpexPlanOrder == <<"a\\"b", "c\\\\d">>',
  "SpexPlanBefore(x, y) ==",
  "  \\E i, j \\in 1..Len(SpexPlanOrder) :",
  "    i < j /\\ SpexPlanOrder[i] = x /\\ SpexPlanOrder[j] = y",
  "",
];

/** As many lines of `text` as VALUES holds, after its EXTENDS line. */
function afterExtends(text: string): string[] {
  const lines = text.split("\n");
  const at = lines.findIndex((line) => line.startsWith("EXTENDS "));
  return lines.slice(at + 1, at + 1 + VALUES.length);
}

const CASES: Case[] = [
  {
    label: "a second taker waits",
    kind: "permitted",
    words: "",
    steps: [
      { event: "take", params: { who: "ann" }, effect: {} },
      { event: "take", params: { who: "bob" }, effect: { granted: false, holder: null, waiting: ["bob"] } },
    ],
  },
  { label: "a second taker gets it — 锁", kind: "forbidden", words: "", steps: [{ event: "reset", params: {}, effect: {} }] },
];

describe("harness: Spex's own TLA+ files", () => {
  // guards-40
  it("writes the configuration files, binding each values set to its declared values and each order to theirs", () => {
    const bound = [
      "CONSTANT Missing = Missing",
      'CONSTANT User = {"ann", "bob", "cy"}',
      "CONSTANT UserBefore <- SpexUserBefore",
      'CONSTANT Room = {"east", "west"}',
      "CONSTANT Plan <- SpexPlanValues",
      "CONSTANT PlanBefore <- SpexPlanBefore",
      "",
    ].join("\n");
    assert.equal(evaluateCfg(VOCAB), bound);
    assert.equal(compareCfg(VOCAB), `${bound}INIT Init\nNEXT Next\nINVARIANT Agree\nCHECK_DEADLOCK FALSE\n`);
    assert.equal(modelCfg(VOCAB), `${bound}INIT Init\nNEXT Next\nINVARIANT Declared\nINVARIANT Kept\nCHECK_DEADLOCK FALSE\n`);
    // A binding with no values sets binds only Missing.
    assert.equal(evaluateCfg(vocabulary({})), "CONSTANT Missing = Missing\n");
  });

  // guards-40
  it("defines the declared values and their order right after the EXTENDS line of every file for TLC", () => {
    for (const text of [
      formModule("a", VOCAB),
      casesModule(["a"], CASES, VOCAB).text,
      compareModule(["a", "b"], VOCAB),
      modelModule("a", VOCAB),
    ]) {
      assert.deepEqual(afterExtends(text), VALUES, text);
    }
    // No ordered set and no value a configuration file cannot write: nothing.
    const plain = vocabulary({ room: ["east"] });
    assert.ok(modelModule("a", plain).includes("EXTENDS Declaration\n\nM == INSTANCE a\n"));
    assert.ok(formModule("a", plain).includes("EXTENDS Declaration\n\nT == INSTANCE a\n"));
  });

  it("writes each case's steps as values, and says which translation and case each ASSUME line evaluates", () => {
    const { text, assumes } = casesModule(["a", "b_2"], CASES, VOCAB);
    const lines = text.split("\n");
    assert.equal(lines[0], "---- MODULE SpexCases ----");
    assert.ok(lines.includes("T_a == INSTANCE a") && lines.includes("T_b_2 == INSTANCE b_2"));
    const at = lines.indexOf("Case_1 == <<");
    assert.deepEqual(lines.slice(at - 1, at + 4), [
      "\\* permitted: a second taker waits",
      "Case_1 == <<",
      '  [event |-> [event |-> "take", who |-> "ann"], stated |-> <<>>],',
      '  [event |-> [event |-> "take", who |-> "bob"], stated |-> [granted |-> FALSE, holder |-> Missing, waiting |-> {"bob"}]]',
      ">>",
    ]);
    assert.ok(lines.includes("\\* forbidden: a second taker gets it ? ?"), "a label is a comment in ASCII");
    assert.ok(lines.includes("Result_a_1 == Walk_a(Case_1, FALSE, 1, T_a!Start, {})"));
    assert.ok(lines.includes("Result_b_2_2 == Walk_b_2(Case_2, TRUE, 1, T_b_2!Start, {})"));
    assert.ok(lines.includes("Applied_a == (Result_a_1.pass /\\ Result_a_1.applied # {})"));
    assert.equal(assumes.size, 6);
    for (const [line, assumed] of assumes) {
      const written = lines[line - 1];
      assert.equal(
        written,
        assumed.case === null
          ? `ASSUME PrintT(<<"applied", "${assumed.translation}", Applied_${assumed.translation}>>)`
          : `ASSUME PrintT(<<"case", "${assumed.translation}", ${assumed.case}, Result_${assumed.translation}_${assumed.case}>>)`,
      );
    }
    assert.equal(casesModule(["a", "b_2"], CASES, VOCAB).text, text, "the same data gives the same file");
  });

  it("names every translation in the comparison, the first one's answers where one stands for all", () => {
    const text = compareModule(["a", "b", "c"], VOCAB);
    assert.ok(text.includes("Legal(st, e)        == [a |-> T_a!Legal(st.a, e), b |-> T_b!Legal(st.b, e), c |-> T_c!Legal(st.c, e)]"));
    assert.ok(text.includes("  /\\ states = [a |-> T_a!Start, b |-> T_b!Start, c |-> T_c!Start]"));
    assert.ok(text.includes("          /\\ step' = [event |-> e, effect |-> Effect(states, e).a]"));
    assert.ok(text.includes("Forbidden_c(s, e, f) == Applies_c(s, e) /\\ ~T_c!Shall(s, e, f)"));
    assert.ok(!text.includes("CHOOSE"), "which differing effect is asked about is Spex's to pick, in declared order");
    // Each translation's effect is tested against the declaration before any effect is compared.
    assert.ok(text.includes("Declared(st, e)     == [a |-> T_a!Effect(st.a, e) \\in Effects(e), b |-> T_b!Effect(st.b, e) \\in Effects(e), c |-> T_c!Effect(st.c, e) \\in Effects(e)]"));
    assert.ok(text.includes('    THEN [on |-> "undeclared", event |-> e, answers |-> Effect(st, e), declared |-> Declared(st, e)]'));
    assert.ok(text.indexOf('"undeclared"') < text.indexOf('[on |-> "effect"'));
  });

  it("instantiates the one translation of the form and model files", () => {
    assert.ok(formModule("a", VOCAB).includes("T == INSTANCE a\n"));
    assert.ok(modelModule("first", VOCAB).includes("M == INSTANCE first\n"));
  });
});

// guards-54
describe("harness: the file that judges the records", () => {
  it("writes the lock's hand-written records as the design gives them, byte for byte", async () => {
    const book = newBook(LOCK);
    const read = await withRecords({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712 }, (folder) => readRecords(folder, book));
    const runs = runsOf(read.sequences);
    assert.equal(runs.length, 1);
    assert.equal(recordsModule("a", LOCK.vocabulary, read.sequences, runs[0], copyValues(book), 1, book), HAND_TLA);
    assert.equal(recordsCfg(), "CONSTANT Missing = Missing\n");
  });

  it("writes a set with no order, a later run, places 24 to a line and names with every other character as ?", () => {
    const declaration = parseBinding(
      "format: 1\nvalues: { room: { declared: [west, east] }, user: { declared: [ann], order: text } }\nevents:\n  go: { params: { to: room, n: 0..30 } }\n  stop: {}\n",
    );
    const book = newBook(declaration);
    const calls = Array.from({ length: 30 }, (_, n) => ({ event: "go", params: { to: n % 2 === 0 ? "west" : "east", n } }));
    const sequences: Sequence[] = [
      moduleSequence(book, "the module, step 1 of the model", [{ event: "stop", params: {} }], [{}]),
      moduleSequence(book, "the module, the permitted case \"x \u2014 y\"", calls, calls.map(() => ({}))),
      { ...moduleSequence(book, '"a\\nb" (1.jsonl, seq "1")', [], []), source: "tests", why: "it has no start" },
    ];
    const runs = runsOf(sequences, 30, 100);
    assert.equal(runs.length, 2);
    const text = recordsModule("a", declaration.vocabulary, sequences, runs[1], copyValues(book), runs.length, book);
    const lines = text.split("\n");
    assert.deepEqual(lines.slice(0, 3), [
      "---- MODULE SpexRecords ----",
      "\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.",
      "\\* Sequences 2 to 3 of 3.",
    ]);
    const at = lines.indexOf("\\* values.room: its declared values.");
    assert.deepEqual(lines.slice(at, at + 5), [
      "\\* values.room: its declared values.",
      "SpexRoomValues == {",
      '  "west", "east"',
      "}",
      "ASSUME SpexRoomNotMissing == Missing \\notin SpexRoomValues",
    ]);
    assert.ok(lines.includes("M == INSTANCE a WITH Room <- SpexRoomValues, User <- SpexUserValues, UserBefore <- SpexUserBefore"));
    // The run's own records, numbered from 1, every tenth with its place.
    assert.equal(lines[lines.indexOf("SpexRecord == <<") + 1], '  <<[event |-> "go", n |-> 0, to |-> "west"], <<>>>>,');
    assert.ok(lines.includes('  <<[event |-> "go", n |-> 9, to |-> "east"], <<>>>>,  \\* 10'));
    const sequence = lines.indexOf("SpexSequence == <<");
    assert.deepEqual(lines.slice(sequence + 1, sequence + 7), [
      '  \\* 1: the module, the permitted case "x ? y"',
      "  <<1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,",
      "    25, 26, 27, 28, 29, 30>>,",
      '  \\* 2: "a\\nb" (1.jsonl, seq "1"); not whole: it has no start',
      "  <<>>",
      ">>",
    ]);
  });
});
