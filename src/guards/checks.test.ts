// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: TLC's table of the model's
 * steps, read from its state dump, and a shortest sequence to each
 * state. The checks themselves run TLC: the integration suite shows
 * them, but for one a binding.yaml cannot cause, a declaration whose
 * assumptions are false at its declared values.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KEPT_FILE, KEPT_MARK, REPORT_FILE, checkForm, judgeRecords, leaveReport, prepareKeep, runFolder, seconds, tableOf, type Shop } from "./checks.js";
import type { Guard } from "./files.js";
import { TRANSLATION_A } from "./guards-fixture.test.js";
import { HAND_4711, HAND_4712, LOCK, LOCK_PARTS, ORDER_W1, line, withRecords } from "./records-fixture.test.js";
import { moduleSequence, newBook, readRecords, type Book, type Sequence } from "./records.js";
import { parseTla } from "./tla.js";
import { dumpStates, findTools, type Tools } from "./tlc.js";
import { GuardError, parseType, vocabulary, type Declaration, type Vocabulary } from "./types.js";

const vocab = vocabulary({ user: ["ann", "bob"] });
const declaration: Declaration = {
  vocabulary: vocab,
  events: {
    take: { params: { who: parseType("user", vocab) }, effect: { granted: parseType("bool", vocab) } },
    reset: { params: {}, effect: {} },
  },
};

const state = (n: number): string => `[n |-> ${n}]`;
const row = (from: number, event: string, next: number, effect = "<<>>", applies = false): string =>
  `/\\ state = ${state(from)}\n/\\ step = [ from |-> ${state(from)},\n  event |-> ${event},\n  effect |-> ${effect},\n  next |-> ${state(next)},\n  applies |-> ${applies ? "TRUE" : "FALSE"} ]\n`;
const reached = (n: number): string => `/\\ state = ${state(n)}\n/\\ step = Missing\n`;
const dump = (blocks: string[]): string => blocks.map((block, at) => `State ${at + 1}:\n${block}\n`).join("");

const ANN = '[event |-> "take", who |-> "ann"]';
const BOB = '[who |-> "bob", event |-> "take"]';
const RESET = '[event |-> "reset"]';

describe("checks: TLC's table of the model's steps", () => {
  it("reads every dumped step as a row, in TLC's order, and the start", () => {
    const table = tableOf(
      declaration,
      dumpStates(
        dump([
          reached(0),
          row(0, ANN, 1, "[granted |-> TRUE]"),
          row(0, BOB, 2, "[granted |-> TRUE]"),
          reached(1),
          reached(2),
          row(1, BOB, 3, "[granted |-> FALSE]", true),
          row(2, ANN, 3, "[granted |-> FALSE]", true),
          row(1, RESET, 0),
          reached(3),
          row(3, RESET, 0),
        ]),
      ),
    );
    assert.equal(table.rows.length, 6);
    assert.deepEqual(table.rows[1], {
      from: table.start,
      call: { event: "take", params: { who: "bob" } },
      effect: { granted: true },
      next: table.rows[3].from,
      applies: false,
    });
    assert.deepEqual(table.rows[4].call, { event: "reset", params: {} });
    assert.deepEqual(table.rows[4].effect, {});
    assert.equal(table.rows.filter((one) => one.applies).length, 2);

    // A shortest sequence to each of the four states; of the two to the last, TLC's first.
    assert.equal(table.paths.size, 4);
    assert.deepEqual(table.paths.get(table.start), []);
    const last = table.paths.get(table.rows[5].from) as typeof table.rows;
    assert.deepEqual(last.map((step) => step.call.params.who), ["ann", "bob"]);
    assert.equal(last[0], table.rows[0]);
    assert.equal(last[1], table.rows[2]);
  });

  it("refuses a table that cannot be TLC's", () => {
    const refuse = (blocks: string[]): string => {
      try {
        tableOf(declaration, dumpStates(dump(blocks)));
      } catch (error) {
        assert.ok(error instanceof GuardError);
        return error.message;
      }
      return "";
    };
    assert.equal(refuse([]), "TLC wrote no state of the model");
    assert.equal(refuse([reached(0), row(5, RESET, 0)]), "TLC wrote a step of the model from a state no step reaches");
    assert.equal(refuse([reached(0), row(0, ANN, 1, "[granted |-> 7]")]), "TLC wrote a step of the model that cannot be read");
    assert.equal(refuse([reached(0), row(0, '[event |-> "leave"]', 1)]), "TLC printed an event the declaration does not hold: {event: leave}");
  });
});

describe("checks: the folder of --output", () => {
  it("makes a marked folder, replaces one it marked and leaves any other alone", () => {
    const keep = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-keep-")));
    try {
      const folder = prepareKeep(keep, "lock-9");
      assert.equal(folder, join(keep, "lock-9"));
      assert.ok(readFileSync(join(folder, KEPT_FILE), "utf8").startsWith(`${KEPT_MARK}\n`));
      writeFileSync(join(folder, "old.txt"), "x");
      prepareKeep(keep, "lock-9");
      assert.equal(existsSync(join(folder, "old.txt")), false);

      mkdirSync(join(keep, "mine"));
      writeFileSync(join(keep, "mine", "notes.txt"), "x");
      assert.throws(
        () => prepareKeep(keep, "mine"),
        (error) =>
          error instanceof GuardError &&
          error.message === `--output: ${join(keep, "mine")} was not kept by spex verify — remove it, or name another folder`,
      );
      assert.equal(readFileSync(join(keep, "mine", "notes.txt"), "utf8"), "x");
      // A file of that name without the mark makes no folder Spex's to replace.
      writeFileSync(join(keep, "mine", KEPT_FILE), "my own notes\n");
      assert.throws(() => prepareKeep(keep, "mine"), GuardError);
      assert.equal(readFileSync(join(keep, "mine", "notes.txt"), "utf8"), "x");
      // The mark is the whole first line: one that goes on past it marks nothing.
      for (const first of [`${KEPT_MARK} And more`, `${KEPT_MARK}x`]) {
        writeFileSync(join(keep, "mine", KEPT_FILE), `${first}\nmy own notes\n`);
        assert.throws(() => prepareKeep(keep, "mine"), GuardError, `[guards-41] a first line ${JSON.stringify(first)} is not the mark`);
        assert.equal(readFileSync(join(keep, "mine", "notes.txt"), "utf8"), "x");
        assert.equal(readFileSync(join(keep, "mine", KEPT_FILE), "utf8"), `${first}\nmy own notes\n`);
      }
      // A Windows line end after the mark is still the mark.
      writeFileSync(join(keep, "mine", KEPT_FILE), `${KEPT_MARK}\r\nmore\r\n`);
      prepareKeep(keep, "mine");
      assert.equal(existsSync(join(keep, "mine", "notes.txt")), false, "[guards-41] a marked folder with a CRLF line end is replaced");
      assert.ok(readFileSync(join(keep, "mine", KEPT_FILE), "utf8").startsWith(`${KEPT_MARK}\n`));
    } finally {
      rmSync(keep, { recursive: true, force: true });
    }
  });

  it("replaces no link: not one at the guard's folder, not one for its mark", { skip: process.platform === "win32" }, () => {
    const keep = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-keep-")));
    const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-elsewhere-")));
    try {
      const refused = (guard: string): void => {
        assert.throws(
          () => prepareKeep(keep, guard),
          (error) =>
            error instanceof GuardError &&
            error.message === `--output: ${join(keep, guard)} was not kept by spex verify — remove it, or name another folder`,
        );
      };
      // A folder elsewhere that Spex marked, and a file there that holds the mark.
      const marked = prepareKeep(elsewhere, "lock-9");
      writeFileSync(join(marked, "notes.txt"), "x");
      writeFileSync(join(elsewhere, "mark.txt"), `${KEPT_MARK}\n`);

      // The mark file a link to a file that holds the mark.
      mkdirSync(join(keep, "linked-mark"));
      writeFileSync(join(keep, "linked-mark", "notes.txt"), "x");
      symlinkSync(join(elsewhere, "mark.txt"), join(keep, "linked-mark", KEPT_FILE));
      refused("linked-mark");
      assert.equal(readFileSync(join(keep, "linked-mark", "notes.txt"), "utf8"), "x", "[guards-41] the folder is left as it was");
      assert.equal(lstatSync(join(keep, "linked-mark", KEPT_FILE)).isSymbolicLink(), true);

      // The guard's folder a link to a marked folder elsewhere.
      symlinkSync(marked, join(keep, "linked"));
      refused("linked");
      assert.equal(lstatSync(join(keep, "linked")).isSymbolicLink(), true, "[guards-41] the link is left as it was");
      assert.equal(readFileSync(join(marked, "notes.txt"), "utf8"), "x", "[guards-41] the folder it leads to is untouched");
      assert.ok(readFileSync(join(marked, KEPT_FILE), "utf8").startsWith(`${KEPT_MARK}\n`));

      // A link that leads nowhere.
      symlinkSync(join(elsewhere, "gone"), join(keep, "dangling"));
      refused("dangling");
      assert.equal(lstatSync(join(keep, "dangling")).isSymbolicLink(), true, "[guards-41] the dangling link is left as it was");
      assert.equal(existsSync(join(elsewhere, "gone")), false, "[guards-41] nothing is made where it leads");
    } finally {
      rmSync(keep, { recursive: true, force: true });
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  it("leaves a report file whole, and only in a folder that bears the mark", () => {
    const keep = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-keep-")));
    try {
      const folder = prepareKeep(keep, "lock-9");
      assert.equal(leaveReport(keep, "lock-9", "one"), null);
      assert.equal(leaveReport(keep, "lock-9", "two"), null);
      assert.equal(readFileSync(join(folder, REPORT_FILE), "utf8"), "two");
      assert.deepEqual(readdirSync(folder).sort(), [REPORT_FILE, KEPT_FILE].sort(), "no other name is left");

      // What cannot be written over stays, with no part of the file beside it.
      rmSync(join(folder, REPORT_FILE));
      mkdirSync(join(folder, REPORT_FILE, "mine"), { recursive: true });
      assert.match(String(leaveReport(keep, "lock-9", "three")), /report\.json/);
      assert.deepEqual(readdirSync(folder).sort(), [REPORT_FILE, KEPT_FILE].sort());
      assert.deepEqual(readdirSync(join(folder, REPORT_FILE)), ["mine"]);

      // A folder without the mark, and none at all.
      writeFileSync(join(folder, KEPT_FILE), "my own notes\n");
      for (const guard of ["lock-9", "gone"]) {
        assert.equal(leaveReport(keep, guard, "four"), `${join(keep, guard)} was not kept by spex verify`);
      }
      assert.deepEqual(readdirSync(folder).sort(), [REPORT_FILE, KEPT_FILE].sort());
      assert.equal(existsSync(join(keep, "gone")), false);
    } finally {
      rmSync(keep, { recursive: true, force: true });
    }
  });

  it("writes a report file in the place of a link, not where it leads", { skip: process.platform === "win32" }, () => {
    const keep = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-keep-")));
    try {
      const folder = prepareKeep(keep, "lock-9");
      writeFileSync(join(keep, "mine.txt"), "x");
      symlinkSync(join(keep, "mine.txt"), join(folder, REPORT_FILE));
      assert.equal(leaveReport(keep, "lock-9", "one"), null);
      assert.equal(lstatSync(join(folder, REPORT_FILE)).isFile(), true);
      assert.equal(readFileSync(join(keep, "mine.txt"), "utf8"), "x");
    } finally {
      rmSync(keep, { recursive: true, force: true });
    }
  });

  it("counts seconds", () => {
    assert.equal(seconds(1), "1 second");
    assert.equal(seconds(300), "300 seconds");
  });
});

// guards-18, guards-40
describe("checks: the declaration's assumptions at the declared values", () => {
  it("cannot check a guard whose declared values break an assumption, and names the assumption (real TLC)", async () => {
    const tools = await findTools();
    // No binding.yaml gives such values: a value listed twice is
    // refused before TLC runs. Built by hand, the order it gives puts
    // the value before itself.
    const forged: Vocabulary = { sets: { user: ["ann", "ann"] }, orders: { user: { rule: "text" } }, home: new Map() };
    const binding = { vocabulary: forged, events: { tick: { params: {}, effect: {} } }, name: "x", folder: "guards/bindings/x" };
    const home = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-assume-")));
    try {
      const shop: Shop = {
        tools,
        guard: { binding, limits: { seconds: 120 } } as unknown as Guard,
        home,
        keep: null,
        version: { tlc: null },
      };
      const text = [
        "---- MODULE a ----",
        "EXTENDS Declaration",
        "Start == 0",
        "Legal(s, e) == TRUE",
        "Effect(s, e) == <<>>",
        "After(s, e) == s",
        "When(e) == FALSE",
        "While(s, e) == FALSE",
        "Shall(s, e, f) == TRUE",
        "====",
        "",
      ].join("\n");
      await assert.rejects(
        checkForm(shop, { name: "a", file: "guards/g/translations/a.tla", text }),
        (error) =>
          error instanceof GuardError &&
          error.message ===
            "guards/bindings/x/binding.yaml: TLC found the assumption UserBeforeIrreflexive of the declaration in TLA+ false at the declared values",
      );
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

// guards-54, guards-55
describe("checks: TLC judges the records (real TLC)", () => {
  const translation = { name: "a", file: "guards/lock-9/translations/a.tla", text: TRANSLATION_A };
  let found: Tools | undefined;

  /** Judge `files` of records for the lock, its own `home` and `keep`
   * folders taken away after. */
  async function judged(
    files: Record<string, string>,
    options: { declaration?: typeof LOCK; text?: string; most?: { records: number; different: number }; module?: (book: Book) => Sequence[] } = {},
  ) {
    found ??= await findTools();
    const declaration = options.declaration ?? LOCK;
    const book = newBook(declaration);
    const sequences = [...(options.module?.(book) ?? [])];
    const read = await withRecords(files, (folder) => readRecords(folder, book));
    sequences.push(...read.sequences);
    const home = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-judge-")));
    const keep = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-kept-")));
    try {
      const shop: Shop = {
        tools: found,
        guard: { binding: { ...declaration, name: "lock", folder: "guards/bindings/lock" }, limits: { seconds: 120 } } as unknown as Guard,
        home,
        keep,
        version: { tlc: null },
      };
      const check = await judgeRecords(shop, "records", { ...translation, text: options.text ?? TRANSLATION_A }, sequences, book, options.most);
      // What --output left of each run, read before the folder goes.
      const folders = readdirSync(keep).sort();
      const texts = new Map<string, string>();
      for (const folder of folders) {
        for (const file of readdirSync(join(keep, folder))) {
          if (/\.(tla|cfg|user|txt)$/.test(file)) texts.set(`${folder}/${file}`, readFileSync(join(keep, folder, file), "utf8"));
        }
      }
      const kept = (name: string, file: string): string => texts.get(`${name}/${file}`) ?? assert.fail(`kept ${name}/${file}`);
      return { check, sequences, kept, folders, left: readdirSync(home) };
    } finally {
      rmSync(home, { recursive: true, force: true });
      rmSync(keep, { recursive: true, force: true });
    }
  }

  it("walks every sequence of the hand-written lines and prints what it found for each, as the design gives", async () => {
    const { check, kept, folders, left } = await judged({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712 });
    assert.equal(check.kind, "judged");
    if (check.kind !== "judged") return;
    assert.deepEqual(
      kept("records", "SpexRecords.user").trimEnd().split("\n"),
      [
        '<<"sequence", 1, <<4, 2, "matched", Missing>>>>',
        '<<"sequence", 2, <<5, 2, "matched", Missing>>>>',
        '<<"sequence", 3, <<2, 2, "forbidden", [granted |-> FALSE, holder |-> "ann", waiting |-> {"bob", "cy"}]>>>>',
        '<<"sequence", 4, <<1, 0, "differs", [queue |-> 0, holder |-> Missing]>>>>',
        '<<"sequence", 5, <<1, 0, "matched", Missing>>>>',
        '<<"sequence", 6, <<1, 0, "not legal", Missing>>>>',
        '<<"sequence", 7, <<1, 0, "matched", Missing>>>>',
        '<<"sequence", 8, <<1, 0, "matched", Missing>>>>',
      ],
    );
    assert.deepEqual(check.judged, [
      { matched: 4, applied: 2, said: "matched", model: null },
      { matched: 5, applied: 2, said: "matched", model: null },
      { matched: 2, applied: 2, said: "forbidden", model: parseTla('[granted |-> FALSE, holder |-> "ann", waiting |-> {"bob", "cy"}]') },
      { matched: 1, applied: 0, said: "differs", model: parseTla("[queue |-> 0, holder |-> Missing]") },
      { matched: 1, applied: 0, said: "matched", model: null },
      { matched: 1, applied: 0, said: "not legal", model: null },
      { matched: 1, applied: 0, said: "matched", model: null },
      { matched: 1, applied: 0, said: "matched", model: null },
    ]);
    assert.equal(check.halted, null);
    assert.equal(check.runs, 1);
    assert.deepEqual(folders, ["records"]);
    assert.deepEqual(left, []);
  });

  it("keeps a model's effect that is the missing value, where the record is not the model's", async () => {
    // Beyond the declared values no check keeps an `Effect` among the declared effects: this
    // one gives the missing value for a leave while a user the declaration does not name waits.
    const text = TRANSLATION_A.replace('Effect(s, e) ==\n  CASE e.event = "take" ->', 'Effect(s, e) ==\n  CASE e.event = "leave" /\\ "x/k" \\in s.waiting -> Missing\n    [] e.event = "take" ->');
    assert.notEqual(text, TRANSLATION_A);
    const { check } = await judged({ "w1.jsonl": ORDER_W1 }, { declaration: LOCK_PARTS, text });
    assert.ok(check.kind === "judged", JSON.stringify(check));
    // The fourth record of each sequence is that leave: not the model's, whose effect is told.
    assert.deepEqual(check.judged, [
      { matched: 3, applied: 2, said: "differs", model: parseTla("Missing") },
      { matched: 3, applied: 2, said: "differs", model: parseTla("Missing") },
    ]);
  });

  it("judges by the declared order a value outside the declared ones", async () => {
    const { check } = await judged({ "w1.jsonl": ORDER_W1 }, { declaration: LOCK_PARTS });
    assert.ok(check.kind === "judged");
    assert.deepEqual(check.judged.map((one) => one && [one.matched, one.said]), [[4, "matched"], [3, "differs"]]);
  });

  it("reads a name with a line end and TLA+ text as one comment line, and odd values as strings", async () => {
    const odd = ['a"b', "c\\d", "(*e", "f\\*g"];
    const records = [
      line({ spex: "start", seq: "1", n: 0, test: "Odd\nASSUME FALSE (* x \\* y" }),
      ...odd.map((who, at) =>
        line({ spex: "record", seq: "1", n: at + 1, event: "take", params: { who }, effect: { granted: at === 0, holder: odd[0], waiting: odd.slice(1, at + 1) } }),
      ),
      line({ spex: "end", seq: "1", n: 5 }),
    ];
    const { check, kept } = await judged({ "1.jsonl": `${records.join("\n")}\n` });
    assert.ok(check.kind === "judged");
    assert.deepEqual(check.judged, [{ matched: 4, applied: 3, said: "matched", model: null }]);
    assert.ok(kept("records", "SpexRecords.tla").includes('  \\* 1: "Odd\\nASSUME FALSE (* x \\\\* y" (1.jsonl, seq "1")\n'));
  });

  it("judges the module's sequences in the same file, before the tests'", async () => {
    const take = (who: string) => ({ event: "take", params: { who } });
    const { check } = await judged(
      { "1.jsonl": HAND_4711 },
      {
        module: (book) => [
          moduleSequence(book, "the module, step 1 of the model", [take("ann"), take("bob")], [
            { granted: true, holder: "ann", waiting: [] },
            { granted: true, holder: "ann", waiting: ["bob"] },
          ]),
        ],
      },
    );
    assert.ok(check.kind === "judged");
    assert.deepEqual(check.judged.map((one) => one && [one.matched, one.said]), [[1, "forbidden"], [4, "matched"], [5, "matched"], [2, "forbidden"], [1, "differs"]]);
  });

  it("runs TLC one run after another in records, records~2, …, with the values of the whole copy", async () => {
    const { check, folders, kept } = await judged({ "4711.jsonl": HAND_4711, "4712.jsonl": HAND_4712 }, { most: { records: 9, different: 100 } });
    assert.ok(check.kind === "judged");
    // 4 and 5 records; 4, 4 and 1; 2, 1 and 1.
    assert.equal(check.runs, 3);
    assert.deepEqual(folders, ["records", "records~2", "records~3"]);
    assert.equal(runFolder("records-grants-twice", 2), "records-grants-twice~2");
    assert.deepEqual(check.judged.map((one) => one && one.said), ["matched", "matched", "forbidden", "differs", "matched", "not legal", "matched", "matched"]);
    for (const folder of folders) {
      const text = kept(folder, "SpexRecords.tla");
      assert.ok(text.includes('  "Al", "ann", "bob", "cy", "zed"\n'), folder);
      assert.match(text, /^\\\* Sequences \d to \d of 8\.$/m);
    }
    assert.equal(kept("records~2", "SpexRecords.cfg"), "CONSTANT Missing = Missing\n");
    assert.ok(kept("records", "command.txt").includes("SpexRecords"));
  });

  it("cannot check the guard where TLC cannot evaluate a record, and names the sequence after the last it printed", async () => {
    const text = TRANSLATION_A.replace('CASE e.event = "take"  -> e.who # s.holder', 'CASE e.event = "take"  -> (IF e.who = "zed" THEN 1 \\div 0 = 0 ELSE TRUE) /\\ e.who # s.holder');
    const { check } = await judged({ "4711.jsonl": HAND_4711 }, { text });
    assert.equal(check.kind, "cannot");
    if (check.kind !== "cannot") return;
    assert.equal(check.sequence, 1);
    assert.equal(check.cannot[0].note, "TLC met it judging the records of this sequence");
    assert.ok(check.cannot[0].cause.startsWith("guards/lock-9/translations/a.tla"), check.cannot[0].cause);
    assert.equal(check.cannot[0].steps[0].call.params.who, "zed");
  });
});
