// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the records the unit tests of
 * records, of the file that judges them and of TLC's runs on it share,
 * for the lock of `guards-fixture.test.ts`. The hand-written lines are
 * two processes that each number their sequences from 1; the second
 * writes its lines out of order, with a gap, a line that is no JSON, an
 * event the binding does not declare, a sequence with no end and a last
 * line cut short. This file holds no test: it is named as one so that
 * it stays out of the published package.
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseBinding, type BindingDeclaration } from "./files.js";
import { BINDING_YAML } from "./guards-fixture.test.js";

/** The lock's declaration, its files apart. */
export const LOCK: BindingDeclaration = parseBinding(BINDING_YAML);

/** The same with the order `{ parts: "/" }`. */
export const LOCK_PARTS: BindingDeclaration = parseBinding(BINDING_YAML.replace("order: text", 'order: { parts: "/" }'));

/** Write each file of records into a fresh folder of its own, run
 * `work` on it and take the folder away. */
export async function withRecords<T>(files: Record<string, string>, work: (folder: string) => Promise<T>): Promise<T> {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-records-")));
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(folder, name, ".."), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    return await work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** One line a probe writes. */
export function line(data: Record<string, unknown>): string {
  return JSON.stringify(data);
}

/** The first process: four whole sequences. */
export const HAND_4711 = [
  "{\"spex\":\"start\",\"seq\":\"1\",\"n\":0,\"test\":\"TestWaitAndPass\"}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"cy\",\"bob\"]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":4,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":\"bob\",\"queue\":1}}",
  "{\"spex\":\"end\",\"seq\":\"1\",\"n\":5}",
  "{\"spex\":\"start\",\"seq\":\"2\",\"n\":0,\"test\":\"TestNewUsers\"}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"zed\"},\"effect\":{\"granted\":true,\"holder\":\"zed\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"zed\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"Al\"},\"effect\":{\"granted\":false,\"holder\":\"zed\",\"waiting\":[\"bob\",\"Al\"]}}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":4,\"event\":\"leave\",\"params\":{\"who\":\"zed\"},\"effect\":{\"holder\":\"Al\",\"queue\":1}}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":5,\"event\":\"reset\"}",
  "{\"spex\":\"end\",\"seq\":\"2\",\"n\":6}",
  "{\"spex\":\"start\",\"seq\":\"3\",\"n\":0,\"test\":\"TestThirdTaker\"}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\",\"cy\"]}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":4,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":\"bob\",\"queue\":1}}",
  "{\"spex\":\"end\",\"seq\":\"3\",\"n\":5}",
  "{\"spex\":\"start\",\"seq\":\"4\",\"n\":0,\"test\":\"TestLeaveCount\"}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":2,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":null,\"queue\":1}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":4,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"4\",\"n\":5}",
].join("\n") + "\n";

/** The second process, its last line cut short. */
export const HAND_4712 = [
  "{\"spex\":\"start\",\"seq\":\"1\",\"n\":0,\"test\":\"TestGap\"}",
  "{\"spex\":\"start\",\"seq\":\"2\",\"n\":0,\"test\":\"TestTakeTwice\"}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"1\",\"n\":4}",
  "{\"spex\":\"end\",\"seq\":\"2\",\"n\":3}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"ann\"]}}",
  "panic: runtime error",
  "{\"spex\":\"start\",\"seq\":\"3\",\"n\":0,\"test\":\"TestGrab\"}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"cy\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":2,\"event\":\"grab\",\"params\":{\"who\":\"bob\"}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":3,\"event\":\"leave\",\"params\":{\"who\":\"cy\"},\"effect\":{\"holder\":null,\"queue\":0}}",
  "{\"spex\":\"end\",\"seq\":\"3\",\"n\":4}",
  "{\"spex\":\"start\",\"seq\":\"4\",\"n\":0}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"cy\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":2,\"event\":\"le",
].join("\n");

/** The file that judges the hand-written lines, whole. */
export const HAND_TLA = [
  "---- MODULE SpexRecords ----",
  "\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.",
  "EXTENDS Integers, FiniteSets, Sequences, TLC",
  "",
  "\\* The value of a field of a type `T?` that holds nothing.",
  "CONSTANT Missing",
  "",
  "\\* values.user: its declared values and the 2 others the records hold,",
  "\\* in the order the binding declares, text. One value comes before another where its",
  "\\* place in this list is lower: a strict total order, since TLC finds no value twice in it.",
  "SpexUserOrder == <<",
  "  \"Al\", \"ann\", \"bob\", \"cy\", \"zed\"",
  ">>",
  "SpexUserValues == {SpexUserOrder[i] : i \\in 1..Len(SpexUserOrder)}",
  "ASSUME SpexUserOnce == Cardinality(SpexUserValues) = Len(SpexUserOrder)",
  "ASSUME SpexUserNotMissing == Missing \\notin SpexUserValues",
  "SpexUserPlace ==",
  "  [x \\in SpexUserValues |-> CHOOSE i \\in 1..Len(SpexUserOrder) : SpexUserOrder[i] = x]",
  "SpexUserBefore(x, y) == SpexUserPlace[x] < SpexUserPlace[y]",
  "",
  "\\* The model and the rule: translation a, over those values.",
  "M == INSTANCE a WITH User <- SpexUserValues, UserBefore <- SpexUserBefore",
  "",
  "\\* Each different record, once: its event with its params, then the effect the code gave.",
  "SpexRecord == <<",
  "  <<[event |-> \"take\", who |-> \"ann\"], [granted |-> TRUE, holder |-> \"ann\", waiting |-> {}]>>,",
  "  <<[event |-> \"take\", who |-> \"cy\"], [granted |-> FALSE, holder |-> \"ann\", waiting |-> {\"cy\"}]>>,",
  "  <<[event |-> \"take\", who |-> \"bob\"], [granted |-> FALSE, holder |-> \"ann\", waiting |-> {\"bob\", \"cy\"}]>>,",
  "  <<[event |-> \"leave\", who |-> \"ann\"], [holder |-> \"bob\", queue |-> 1]>>,",
  "  <<[event |-> \"take\", who |-> \"zed\"], [granted |-> TRUE, holder |-> \"zed\", waiting |-> {}]>>,",
  "  <<[event |-> \"take\", who |-> \"bob\"], [granted |-> FALSE, holder |-> \"zed\", waiting |-> {\"bob\"}]>>,",
  "  <<[event |-> \"take\", who |-> \"Al\"], [granted |-> FALSE, holder |-> \"zed\", waiting |-> {\"Al\", \"bob\"}]>>,",
  "  <<[event |-> \"leave\", who |-> \"zed\"], [holder |-> \"Al\", queue |-> 1]>>,",
  "  <<[event |-> \"reset\"], <<>>>>,",
  "  <<[event |-> \"take\", who |-> \"bob\"], [granted |-> FALSE, holder |-> \"ann\", waiting |-> {\"bob\"}]>>,  \\* 10",
  "  <<[event |-> \"take\", who |-> \"cy\"], [granted |-> TRUE, holder |-> \"ann\", waiting |-> {\"bob\", \"cy\"}]>>,",
  "  <<[event |-> \"leave\", who |-> \"ann\"], [holder |-> Missing, queue |-> 1]>>,",
  "  <<[event |-> \"take\", who |-> \"bob\"], [granted |-> TRUE, holder |-> \"bob\", waiting |-> {}]>>,",
  "  <<[event |-> \"take\", who |-> \"cy\"], [granted |-> TRUE, holder |-> \"bob\", waiting |-> {\"cy\"}]>>,",
  "  <<[event |-> \"take\", who |-> \"ann\"], [granted |-> FALSE, holder |-> \"ann\", waiting |-> {\"ann\"}]>>,",
  "  <<[event |-> \"take\", who |-> \"cy\"], [granted |-> TRUE, holder |-> \"cy\", waiting |-> {}]>>",
  ">>",
  "",
  "\\* Each sequence, from a fresh start: its records in order, each by its place in SpexRecord.",
  "SpexSequence == <<",
  "  \\* 1: \"TestWaitAndPass\" (4711.jsonl, seq \"1\")",
  "  <<1, 2, 3, 4>>,",
  "  \\* 2: \"TestNewUsers\" (4711.jsonl, seq \"2\")",
  "  <<5, 6, 7, 8, 9>>,",
  "  \\* 3: \"TestThirdTaker\" (4711.jsonl, seq \"3\")",
  "  <<1, 10, 11, 4>>,",
  "  \\* 4: \"TestLeaveCount\" (4711.jsonl, seq \"4\")",
  "  <<1, 12, 13, 14>>,",
  "  \\* 5: \"TestGap\" (4712.jsonl, seq \"1\"); not whole: place 2 is missing",
  "  <<13>>,",
  "  \\* 6: \"TestTakeTwice\" (4712.jsonl, seq \"2\")",
  "  <<1, 15>>,",
  "  \\* 7: \"TestGrab\" (4712.jsonl, seq \"3\"); not whole: place 2 cannot be read",
  "  <<16>>,",
  "  \\* 8: (4712.jsonl, seq \"4\"); not whole: it has no end",
  "  <<16>>",
  ">>",
  "",
  "Applies(s, e) == M!When(e) /\\ M!While(s, e)",
  "",
  "\\* What the model says of one record, the event e with the effect f, in the state s:",
  "\\* the first of these that holds.",
  "Said(s, e, f) ==",
  "  IF e \\notin M!Events \\/ f \\notin M!Effects(e) THEN \"not declared\"",
  "  ELSE IF ~M!Legal(s, e) THEN \"not legal\"",
  "  ELSE IF Applies(s, e) /\\ ~M!Shall(s, e, f) THEN \"forbidden\"",
  "  ELSE IF f # M!Effect(s, e) THEN \"differs\"",
  "  ELSE \"matched\"",
  "",
  "\\* A walk: w.state is the model's state, w.matched records were matched, the rule applied",
  "\\* at w.applied records, w.said is what the model says of the last record judged, and",
  "\\* w.model is the model's effect there where that record is not matched and its event is legal.",
  "\\* One record more, r, with what the model says of it, said.",
  "Step(w, r, said) ==",
  "  [ state   |-> IF said = \"matched\" THEN M!After(w.state, r[1]) ELSE w.state,",
  "    matched |-> IF said = \"matched\" THEN w.matched + 1 ELSE w.matched,",
  "    applied |-> IF said \\in {\"matched\", \"forbidden\", \"differs\"} /\\ Applies(w.state, r[1])",
  "                THEN w.applied + 1 ELSE w.applied,",
  "    said    |-> said,",
  "    model   |-> IF said \\in {\"forbidden\", \"differs\"} THEN M!Effect(w.state, r[1]) ELSE Missing ]",
  "",
  "One(w, r) == Step(w, r, Said(w.state, r[1], r[2]))",
  "",
  "\\* The records lo to hi of the sequence q, in order, no further than the first that is",
  "\\* not matched: the first half, then the second from where the first ended. A sequence",
  "\\* is halved so that TLC's evaluation stays shallow however long it is.",
  "RECURSIVE Walk(_, _, _, _)",
  "Walk(q, lo, hi, w) ==",
  "  IF lo > hi \\/ w.said # \"matched\" THEN w",
  "  ELSE IF lo = hi THEN One(w, SpexRecord[q[lo]])",
  "  ELSE Walk(q, (lo + hi) \\div 2 + 1, hi, Walk(q, lo, (lo + hi) \\div 2, w))",
  "",
  "\\* One sequence from the model's start: how many of its records were matched, at how many",
  "\\* the rule applied, what the model says of the first not matched, and the model's effect there.",
  "Judged(q) ==",
  "  LET w == Walk(q, 1, Len(q), [state |-> M!Start, matched |-> 0, applied |-> 0, said |-> \"matched\", model |-> Missing])",
  "  IN <<w.matched, w.applied, w.said, w.model>>",
  "",
  "\\* TLC walks each sequence in turn and prints what it found, under the sequence's number.",
  "ASSUME \\A k \\in 1..Len(SpexSequence) : PrintT(<<\"sequence\", k, Judged(SpexSequence[k])>>)",
  "====",
].join("\n") + "\n";

/** The attacks: places written twice, a line after its end, a far place, refused lines. */
export const ATTACK_W1 = [
  "{\"spex\":\"start\",\"seq\":\"1\",\"n\":0,\"test\":\"ForbiddenAfterUnmatched\"}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":2,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":null,\"queue\":1}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":4,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"1\",\"n\":5}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"2\",\"n\":3}",
  "{\"spex\":\"start\",\"seq\":\"3\",\"n\":0,\"test\":\"UnknownEvent\"}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":2,\"event\":\"grab\",\"params\":{\"who\":\"bob\"},\"effect\":{}}",
  "{\"spex\":\"record\",\"seq\":\"3\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"3\",\"n\":4}",
  "{\"spex\":\"start\",\"seq\":\"4\",\"n\":0,\"test\":\"PlaceTwice\"}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"record\",\"seq\":\"4\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\",\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"4\",\"n\":4}",
  "{\"spex\":\"start\",\"seq\":\"5\",\"n\":0,\"test\":\"AfterEnd\"}",
  "{\"spex\":\"record\",\"seq\":\"5\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"5\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"5\",\"n\":3}",
  "{\"spex\":\"record\",\"seq\":\"5\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\",\"cy\"]}}",
  "{\"spex\":\"start\",\"seq\":\"6\",\"n\":0,\"test\":\"FieldMissing\"}",
  "{\"spex\":\"record\",\"seq\":\"6\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\"}}",
  "{\"spex\":\"record\",\"seq\":\"6\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"6\",\"n\":3}",
  "{\"spex\":\"start\",\"seq\":\"7\",\"n\":0,\"test\":\"CaseHalfOpen\"}",
  "{\"spex\":\"record\",\"seq\":\"7\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"7\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"cy\"]}}",
  "{\"spex\":\"end\",\"seq\":\"7\",\"n\":3}",
  "{\"spex\":\"start\",\"seq\":\"8\",\"n\":0,\"test\":\"CaseOpen\"}",
  "{\"spex\":\"record\",\"seq\":\"8\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"8\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"8\",\"n\":3}",
  "{\"spex\":\"start\",\"seq\":\"9\",\"n\":0,\"test\":\"ProtoEvent\"}",
  "{\"spex\":\"record\",\"seq\":\"9\",\"n\":1,\"event\":\"constructor\",\"params\":{},\"effect\":{}}",
  "{\"spex\":\"end\",\"seq\":\"9\",\"n\":2}",
  "{\"spex\":\"start\",\"seq\":\"11\",\"n\":0,\"test\":\"LineAfterEnd\"}",
  "{\"spex\":\"record\",\"seq\":\"11\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"11\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"11\",\"n\":3}",
  "{\"spex\":\"record\",\"seq\":\"11\",\"n\":4,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[\"bob\",\"cy\"]}}",
  "{\"spex\":\"start\",\"seq\":\"12\",\"n\":0,\"test\":\"StartTwice\"}",
  "{\"spex\":\"start\",\"seq\":\"12\",\"n\":0,\"test\":\"StartTwice\"}",
  "{\"spex\":\"record\",\"seq\":\"12\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"end\",\"seq\":\"12\",\"n\":2}",
  "{\"spex\":\"start\",\"seq\":\"13\",\"n\":0,\"test\":\"Empty\"}",
  "{\"spex\":\"end\",\"seq\":\"13\",\"n\":1}",
  "{\"spex\":\"start\",\"seq\":\"14\",\"n\":0,\"test\":\"KeyTooMany\"}",
  "{\"spex\":\"record\",\"seq\":\"14\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]},\"note\":\"x\"}",
  "{\"spex\":\"record\",\"seq\":\"14\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"bob\",\"__proto__\":{\"x\":1}},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"14\",\"n\":3}",
  "{\"spex\":\"start\",\"seq\":\"15\",\"n\":0,\"test\":\"BadValues\"}",
  "{\"spex\":\"record\",\"seq\":\"15\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\" eve\"},\"effect\":{\"granted\":true,\"holder\":\" eve\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"15\",\"n\":2,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":null,\"queue\":7}}",
  "{\"spex\":\"record\",\"seq\":\"15\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":false,\"holder\":\"bob\",\"waiting\":[\"ann\",\"ann\"]}}",
  "{\"spex\":\"end\",\"seq\":\"15\",\"n\":4}",
  "{\"spex\":\"start\",\"seq\":\"10\",\"n\":0,\"test\":\"FarPlace\"}",
  "{\"spex\":\"record\",\"seq\":\"10\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"10\",\"n\":2000000000,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"bob\"]}}",
  "{\"spex\":\"end\",\"seq\":\"10\",\"n\":2000000001}",
].join("\n") + "\n";

/** A second process whose two sequences' lines stand mixed. */
export const ATTACK_W2 = [
  "{\"spex\":\"start\",\"seq\":\"1\",\"n\":0,\"test\":\"SecondProcessA\"}",
  "{\"spex\":\"start\",\"seq\":\"2\",\"n\":0,\"test\":\"SecondProcessB\"}",
  "{\"spex\":\"record\",\"seq\":\"2\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"cy\"},\"effect\":{\"granted\":true,\"holder\":\"cy\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"bob\"},\"effect\":{\"granted\":true,\"holder\":\"bob\",\"waiting\":[]}}",
  "{\"spex\":\"end\",\"seq\":\"2\",\"n\":2}",
  "{\"spex\":\"record\",\"seq\":\"1\",\"n\":2,\"event\":\"leave\",\"params\":{\"who\":\"bob\"},\"effect\":{\"holder\":null,\"queue\":0}}",
  "{\"spex\":\"end\",\"seq\":\"1\",\"n\":3}",
].join("\n") + "\n";

/** Two sequences with values that `{ parts: "/" }` orders otherwise than text. */
export const ORDER_W1 = [
  "{\"spex\":\"start\",\"seq\":\"o1\",\"n\":0,\"test\":\"PartsOrderRight\"}",
  "{\"spex\":\"record\",\"seq\":\"o1\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"o1\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"x-b/k\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"x-b/k\"]}}",
  "{\"spex\":\"record\",\"seq\":\"o1\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"x/k\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"x-b/k\",\"x/k\"]}}",
  "{\"spex\":\"record\",\"seq\":\"o1\",\"n\":4,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":\"x/k\",\"queue\":1}}",
  "{\"spex\":\"end\",\"seq\":\"o1\",\"n\":5}",
  "{\"spex\":\"start\",\"seq\":\"o2\",\"n\":0,\"test\":\"PartsOrderAsText\"}",
  "{\"spex\":\"record\",\"seq\":\"o2\",\"n\":1,\"event\":\"take\",\"params\":{\"who\":\"ann\"},\"effect\":{\"granted\":true,\"holder\":\"ann\",\"waiting\":[]}}",
  "{\"spex\":\"record\",\"seq\":\"o2\",\"n\":2,\"event\":\"take\",\"params\":{\"who\":\"x-b/k\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"x-b/k\"]}}",
  "{\"spex\":\"record\",\"seq\":\"o2\",\"n\":3,\"event\":\"take\",\"params\":{\"who\":\"x/k\"},\"effect\":{\"granted\":false,\"holder\":\"ann\",\"waiting\":[\"x-b/k\",\"x/k\"]}}",
  "{\"spex\":\"record\",\"seq\":\"o2\",\"n\":4,\"event\":\"leave\",\"params\":{\"who\":\"ann\"},\"effect\":{\"holder\":\"x-b/k\",\"queue\":1}}",
  "{\"spex\":\"end\",\"seq\":\"o2\",\"n\":5}",
].join("\n") + "\n";
