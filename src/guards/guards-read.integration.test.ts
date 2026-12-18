// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-74), DR-259, DR-265: `readGuards` through the built
 * package's `@sublang/spex/guards` export, on variants of the fixture
 * project of `guards-fixture.test.ts` with a second guard beside its
 * own, approved by the built CLI. Nothing here needs TLC or Java.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readGuards, type GuardEntry } from "@sublang/spex/guards";
import {
  A,
  APPROVAL,
  B,
  BINDING,
  CLI,
  FAULT_FILE,
  FILES,
  GETS,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  NEXT,
  OTHER_FAULT,
  OTHER_FAULT_FILE,
  PACKAGE,
  DECLARATION,
  PROOF_A,
  RECORD,
  RECORD_FORMAT,
  SRC,
  PROOF_A_FILE,
  PROOF_B_FILE,
  SPEC,
  SPEC_FILE,
  TRANSLATION_A,
  TRANSLATION_B,
  WAITS,
  filesOf,
  read,
  swap,
  write,
  type Change,
} from "./guards-fixture.test.js";

/** The second guard: lock-10, on lock-4, which cites nothing. */
const SECOND = "lock-10";
const PASSES = "the next user gets it";
const STAYS = "the lock stays free";
const SECOND_ITEM = `### ${SECOND}

When \`spex verify\` checks the lock, it shall find that a leaving holder passes the lock on [[lock-4](#lock-4)], reading the rule by these cases:

- permitted — ${PASSES}: ann takes, bob takes, and ann leaves; the lock passes to bob;
- forbidden — ${STAYS}: the same three steps, ending with the lock free.
`;
const TWO_SPEC = `${SPEC}\n${SECOND_ITEM}`;
const SECOND_YAML = `format: 1
binding: lock
limits: { seconds: 60 }
cases:
  - case: ${STAYS}
    steps:
      - { event: take, params: { who: ann } }
      - { event: take, params: { who: bob } }
      - { event: leave, params: { who: ann }, effect: { holder: null } }
  - case: ${PASSES}
    steps:
      - { event: take, params: { who: ann } }
      - { event: take, params: { who: bob } }
      - { event: leave, params: { who: ann }, effect: { holder: bob } }
`;
const SECOND_A = `guards/${SECOND}/translations/a.tla`;
const SECOND_B = `guards/${SECOND}/translations/b.tla`;
const SECOND_PROOF = `guards/${SECOND}/proofs/a_proofs.tla`;
const TWO: Change = {
  [SPEC_FILE]: TWO_SPEC,
  [`guards/${SECOND}/guard.yaml`]: SECOND_YAML,
  [SECOND_A]: TRANSLATION_A,
  [SECOND_B]: TRANSLATION_B,
  [SECOND_PROOF]: PROOF_A,
};

let scratch = "";
let made = 0;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-read-")));
});
after(() => {
  if (scratch !== "") rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
});

/** A fresh fixture project with `change` made, each guard of
 * `approve` approved by the built CLI. */
function project(change: Change, approve: string[] = []): string {
  made += 1;
  const dir = join(scratch, `project-${made}`);
  for (const [path, text] of Object.entries({ ...FILES, ...change })) write(dir, path, text);
  for (const guard of approve) {
    const ran = spawnSync(process.execPath, [CLI, "approve", guard], { cwd: dir, encoding: "utf8" });
    assert.equal(ran.status, 0, `the fixture's ${guard} is approved: ${ran.stderr}`);
  }
  return dir;
}

/** `readGuards` on `dir`, which leaves the project's files as they
 * were, byte for byte. */
function guardsOf(dir: string): GuardEntry[] {
  const files = filesOf(dir);
  const entries = readGuards(dir);
  assert.deepEqual(filesOf(dir), files, "[guards-73] the project's files are the same after the call, byte for byte");
  return entries;
}

/** The line of the heading of item `id` in the spec file `text`. */
function headingLine(text: string, id: string): number {
  const at = text.split("\n").indexOf(`### ${id}`);
  assert.ok(at >= 0, `the spec holds ${id}`);
  return at + 1;
}

function entryOf(entries: GuardEntry[], name: string): GuardEntry {
  const found = entries.find((entry) => entry.name === name);
  assert.ok(found !== undefined, `an entry for ${name}: ${JSON.stringify(entries)}`);
  return found;
}

/** The labels of the approval record of `guard` in `dir`. */
function recorded(dir: string, guard: string): string[] {
  return Object.keys((JSON.parse(read(dir, `guards/${guard}/approval.json`)) as { inputs: Record<string, string> }).inputs);
}

const take = (who: string, effect: Record<string, unknown> = {}) => ({ event: "take", params: { who }, effect });
const leave = (who: string, effect: Record<string, unknown> = {}) => ({ event: "leave", params: { who }, effect });

/** lock-9's cases in the item's order, its words and steps. */
const FIRST_CASES = [
  {
    kind: "permitted",
    label: WAITS,
    words: "ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and bob waits",
    steps: [take("ann", { granted: true }), take("bob", { granted: false, holder: "ann", waiting: ["bob"] })],
  },
  { kind: "forbidden", label: GETS, words: "the same two takes, ending with the lock granted", steps: [take("ann"), take("bob", { granted: true })] },
  {
    kind: "permitted",
    label: NEXT,
    words: "ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits",
    steps: [take("ann"), take("cy"), take("bob"), leave("ann", { holder: "bob", queue: 1 })],
  },
];

describe("readGuards: the guards of a project as other tools read them", () => {
  it("resolves through the package's own export", () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")) as { exports: Record<string, { default: string }> };
    assert.equal(manifest.exports["./guards"].default, "./dist/lib/guards.js");
    assert.equal(fileURLToPath(import.meta.resolve("@sublang/spex/guards")), join(PACKAGE, "dist", "lib", "guards.js"));
  });

  it("two approved guards come whole, in name order, as plain JSON", () => {
    const dir = project(TWO, [GUARD, SECOND]);
    const entries = guardsOf(dir);
    assert.deepEqual(entries.map((entry) => entry.name), [SECOND, GUARD], "[guards-73] the entries come in name order");
    const at = (id: string) => ({ id, path: SPEC_FILE, line: headingLine(TWO_SPEC, id) });
    assert.deepEqual(entries, [
      {
        name: SECOND,
        item: at(SECOND),
        rule: at("lock-4"),
        cited: [],
        cases: [
          { kind: "permitted", label: PASSES, words: "ann takes, bob takes, and ann leaves; the lock passes to bob", steps: [take("ann"), take("bob"), leave("ann", { holder: "bob" })] },
          { kind: "forbidden", label: STAYS, words: "the same three steps, ending with the lock free", steps: [take("ann"), take("bob"), leave("ann", { holder: null })] },
        ],
        binding: { name: "lock", path: BINDING },
        translations: [
          { name: "a", path: SECOND_A, proof: SECOND_PROOF },
          { name: "b", path: SECOND_B, proof: null },
        ],
        faults: [],
        approval: { state: "approved", changed: [], added: [], gone: [] },
        checked: { model: "none", code: "none", faults: "none", versions: null, unreadable: null },
        problems: [],
      },
      {
        name: GUARD,
        item: at(GUARD),
        rule: at("lock-3"),
        cited: [at("lock-4")],
        cases: FIRST_CASES,
        binding: { name: "lock", path: BINDING },
        translations: [
          { name: "a", path: A, proof: PROOF_A_FILE },
          { name: "b", path: B, proof: PROOF_B_FILE },
        ],
        faults: [{ name: "grants-twice", path: FAULT_FILE }],
        approval: { state: "approved", changed: [], added: [], gone: [] },
        checked: { model: "none", code: "none", faults: "none", versions: null, unreadable: null },
        problems: [],
      },
    ], "[guards-73] each entry holds its items, cases with steps, binding, translations with proofs, faults and approval, every path relative with /");
    assert.deepEqual(JSON.parse(JSON.stringify(entries)), entries, "[guards-73] the result is equal to itself after a round trip through JSON");
  });

  it("an input edited, added or removed after approval, and no record, are told by the state and labels", () => {
    const approved = (change: Change): GuardEntry => {
      const dir = project({}, [GUARD]);
      for (const [path, text] of Object.entries(change)) write(dir, path, text);
      return entryOf(guardsOf(dir), GUARD);
    };
    const edited = approved({ [SPEC_FILE]: swap(SPEC, "comes first among", "comes first of all among") });
    assert.deepEqual(edited.approval, { state: "changed", changed: ["item lock-4"], added: [], gone: [] }, "[guards-73] an edited input is under changed");
    const FIFTH = "### lock-5\n\nWhen no user waits, the lock shall be free.\n\n";
    const added = approved({
      [SPEC_FILE]: swap(swap(SPEC, "orders them.", "orders them [[lock-5](#lock-5)]."), "## Verification", `${FIFTH}## Verification`),
    });
    assert.deepEqual(added.approval, { state: "changed", changed: ["item lock-3"], added: ["item lock-5"], gone: [] }, "[guards-73] an added input is under added");
    const removed = approved({ [SPEC_FILE]: swap(SPEC, ", as [[lock-4](#lock-4)] orders them", "") });
    assert.deepEqual(removed.approval, { state: "changed", changed: ["item lock-3"], added: [], gone: ["item lock-4"] }, "[guards-73] a removed input is under gone");

    const labels = recorded(project({}, [GUARD]), GUARD);
    const none = entryOf(guardsOf(project({})), GUARD);
    assert.deepEqual(none.approval, { state: "none", changed: [], added: labels, gone: [] }, "[guards-73] with no record every input is under added");
    assert.deepEqual(none.problems, []);
  });

  it("a guard whose binding is not there keeps its items and cases, with no steps, files or approval", () => {
    const dir = project({ [GUARD_FILE]: swap(GUARD_YAML, "binding: lock", "binding: nowhere") });
    const [entry] = guardsOf(dir);
    assert.deepEqual(entry, {
      name: GUARD,
      item: { id: GUARD, path: SPEC_FILE, line: headingLine(SPEC, GUARD) },
      rule: { id: "lock-3", path: SPEC_FILE, line: headingLine(SPEC, "lock-3") },
      cited: [{ id: "lock-4", path: SPEC_FILE, line: headingLine(SPEC, "lock-4") }],
      cases: FIRST_CASES.map((known) => ({ ...known, steps: null })),
      binding: null,
      translations: [],
      faults: [],
      approval: { state: "unknown", changed: [], added: [], gone: [] },
      checked: { model: "unknown", code: "unknown", faults: "unknown", versions: null, unreadable: null },
      problems: ["guards/bindings/nowhere: no such binding"],
    }, "[guards-73] the items are read apart from the guard's files, and the error is a problem");
  });

  it("a guard folder no item is named for, and a guard item that cites two behavior items, give no rule", () => {
    const named: Change = { "guards/lock-11/guard.yaml": GUARD_YAML, "guards/lock-11/translations/a.tla": TRANSLATION_A };
    const unnamed = entryOf(guardsOf(project(named)), "lock-11");
    assert.equal(unnamed.item, null);
    assert.equal(unnamed.rule, null, "[guards-73] no item, no rule");
    assert.deepEqual(unnamed.cited, [], "[guards-73] and no cited item");
    assert.deepEqual(unnamed.problems, ["lock-11: no spec item has this ID"], "[guards-73] the error is a problem");

    const twice = swap(SPEC, "[[lock-3](#lock-3)], reading", "[[lock-3](#lock-3)] [[lock-4](#lock-4)], reading");
    const [several] = guardsOf(project({ [SPEC_FILE]: twice }));
    assert.equal(several.name, GUARD);
    assert.equal(several.rule, null, "[guards-73] a guard item citing two behavior items has no rule");
    assert.deepEqual(several.cited, [], "[guards-73] and no cited item");
    assert.deepEqual(several.problems, [`${GUARD}: cites several behavior items (lock-3, lock-4); a guard checks one`], "[guards-73] the error is a problem");
  });

  it("a citation of an ID two items have leaves the rule and the other cited items read", () => {
    const unknown = { state: "unknown", changed: [], added: [], gone: [] };
    const twice = (id: string): string => `\n### ${id}\n\nThe suite shall assert one thing.\n\n### ${id}\n\nThe suite shall assert another.\n`;
    const ref = (text: string, id: string) => ({ id, path: SPEC_FILE, line: headingLine(text, id) });
    const cause = /^lock-20: several spec items have this ID/;

    // The rule cites lock-4 and the ID two test items have.
    const byRule = `${swap(SPEC, "as [[lock-4](#lock-4)] orders them", "as [[lock-4](#lock-4)] orders them [[lock-20](#lock-20)]")}${twice("lock-20")}`;
    const first = entryOf(guardsOf(project({ [SPEC_FILE]: byRule })), GUARD);
    assert.deepEqual(first.rule, ref(byRule, "lock-3"), "[guards-73] the rule is still read");
    assert.deepEqual(first.cited, [ref(byRule, "lock-4")], "[guards-73] and every other cited item");
    assert.equal(first.problems.length, 1);
    assert.match(first.problems[0], cause, "[guards-73] the citation is a problem");
    assert.deepEqual(first.approval, unknown, "[guards-73] a guard with a problem has no approval state");

    // The rule cites lock-4 and an item that is no longer there.
    const gone = swap(SPEC, "as [[lock-4](#lock-4)] orders them", "as [[lock-4](#lock-4)] orders them [[lock-30](#lock-30)]");
    for (const approve of [[], [GUARD]]) {
      const dir = project({}, approve);
      write(dir, SPEC_FILE, gone);
      const missing = entryOf(guardsOf(dir), GUARD);
      assert.deepEqual(missing.rule, ref(gone, "lock-3"), "[guards-73] the rule is still read");
      assert.deepEqual(missing.cited, [ref(gone, "lock-4")], "[guards-73] and every other cited item");
      assert.deepEqual(missing.problems, ["lock-30: no spec item has this ID"], "[guards-73] a citation of an ID no item has is a problem");
      assert.deepEqual(missing.approval, unknown, "[guards-73] with or without a record, the state is unknown");
    }

    // The guard item cites its rule and that ID.
    const byGuard = `${swap(SPEC, "[[lock-3](#lock-3)], reading", "[[lock-3](#lock-3)] [[lock-20](#lock-20)], reading")}${twice("lock-20")}`;
    const second = entryOf(guardsOf(project({ [SPEC_FILE]: byGuard })), GUARD);
    assert.deepEqual(second.rule, ref(byGuard, "lock-3"), "[guards-73] the rule is still read");
    assert.deepEqual(second.cited, [ref(byGuard, "lock-4")], "[guards-73] and every other cited item");
    assert.equal(second.problems.length, 1);
    assert.match(second.problems[0], cause);
    assert.deepEqual(second.approval, unknown);

    // One of the two items of that ID is a behavior item of the file.
    const beside = swap(byGuard, "\n## Verification\n", "\n### lock-20\n\nThe lock shall stand.\n\n## Verification\n");
    const third = entryOf(guardsOf(project({ [SPEC_FILE]: beside })), GUARD);
    assert.equal(third.rule, null, "[guards-73] an ID that may be a second behavior item leaves no rule");
    assert.deepEqual(third.cited, []);
    assert.match(third.problems.join("\n"), /lock-20: several spec items have this ID/);
    assert.deepEqual(third.approval, unknown);
  });

  it("an approved guard whose cases no longer load has the state unknown, keeping the cases it can read", () => {
    const unknown = { state: "unknown", changed: [], added: [], gone: [] };
    const lost = project({}, [GUARD]);
    const entryAt = GUARD_YAML.indexOf(`  - case: ${NEXT}`);
    assert.ok(entryAt > 0, "the fixture's guard file holds the last case's entry");
    write(lost, GUARD_FILE, GUARD_YAML.slice(0, entryAt));
    const first = entryOf(guardsOf(lost), GUARD);
    assert.deepEqual(first.approval, unknown, "[guards-73] a guard with a problem has no approval state");
    assert.equal(first.problems.length, 1, "[guards-73] the error is a problem");
    assert.match(first.problems[0], new RegExp(NEXT));
    assert.deepEqual(
      first.cases,
      FIRST_CASES.map((known) => (known.label === NEXT ? { ...known, steps: null } : known)),
      "[guards-73] each case keeps the steps the guard file holds under its label",
    );
    assert.notEqual(first.binding, null, "[guards-73] the guard's files are still read");

    const bare = project({}, [GUARD]);
    write(bare, SPEC_FILE, swap(read(bare, SPEC_FILE), `- forbidden \u2014 ${GETS}`, `- refused \u2014 ${GETS}`));
    const second = entryOf(guardsOf(bare), GUARD);
    assert.deepEqual(second.approval, unknown, "[guards-73] a guard item whose cases cannot be read has no approval state");
    assert.deepEqual(second.cases, [], "[guards-73] no case is given where the cases cannot be read");
    assert.match(second.problems.join("\n"), /no forbidden case/);
  });

  it("the check record's parts are compared with the guard as it stands", () => {
    const sha = (bytes: string): string => createHash("sha256").update(bytes, "utf8").digest("hex");
    const mapDigest = (map: Record<string, string>): string =>
      sha(JSON.stringify(Object.fromEntries(Object.keys(map).sort().map((key) => [key, map[key]]))));
    const dir = project({}, [GUARD]);
    const inputs = (JSON.parse(read(dir, APPROVAL)) as { inputs: Record<string, string> }).inputs;
    const model = mapDigest({
      ...inputs,
      "guard.yaml": sha(read(dir, GUARD_FILE)),
      "binding.yaml": sha(read(dir, DECLARATION)),
      "translations/a.tla": sha(read(dir, A)),
      "translations/b.tla": sha(read(dir, B)),
      "proofs/a_proofs.tla": sha(read(dir, PROOF_A_FILE)),
      "proofs/b_proofs.tla": sha(read(dir, PROOF_B_FILE)),
    });
    const code = mapDigest({ [SRC]: sha(read(dir, SRC)) });
    // The kept faults' inputs: the model and code digests as they are,
    // each file of the binding's folder and the kept fault (guards-75).
    const faults = mapDigest({
      model,
      code,
      [`file ${DECLARATION}`]: sha(read(dir, DECLARATION)),
      [`file ${BINDING}/binding.mjs`]: sha(read(dir, `${BINDING}/binding.mjs`)),
      [`file ${FAULT_FILE}`]: sha(read(dir, FAULT_FILE)),
    });
    const versions = { spex: "9.9.9", tlc: "2.19", proofs: "1.6.0" };
    const record = (parts: object): string => `${JSON.stringify({ format: RECORD_FORMAT, ...parts }, null, 2)}\n`;
    const parts = { code: { sha256: code }, faults: { sha256: faults }, model: { sha256: model, ...versions } };
    const whole = record(parts);

    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "none", code: "none", faults: "none", versions: null, unreadable: null }, "[guards-73] with no check record each part is none");
    write(dir, RECORD, record({ ...parts, format: 1 }));
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "none", code: "none", faults: "none", versions: null, unreadable: "format must be 2" }, "[guards-73] format 1 cannot establish any digest");
    write(dir, RECORD, whole);
    const held = entryOf(guardsOf(dir), GUARD);
    assert.deepEqual(held.checked, { model: "same", code: "same", faults: "same", versions, unreadable: null }, "[guards-73] a record holding the guard's digests gives same, with its versions");
    assert.equal(held.approval.state, "approved");
    assert.deepEqual(held.problems, []);

    write(dir, A, swap(TRANSLATION_A, "---- MODULE a ----", "---- MODULE a ----\n\\* Edited."));
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "changed", code: "same", faults: "changed", versions, unreadable: null }, "[guards-73] an edited translation changes the model and the kept faults' inputs");
    write(dir, A, TRANSLATION_A);
    const source = read(dir, SRC);
    write(dir, SRC, `${source}// Edited.\n`);
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "same", code: "changed", faults: "changed", versions, unreadable: null }, "[guards-73] an edited file of the code changes the code and the kept faults' inputs");
    write(dir, SRC, source);
    write(dir, FAULT_FILE, swap(read(dir, FAULT_FILE), "A take of a held lock is granted.", "A take of a held lock is granted twice."));
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "same", code: "same", faults: "changed", versions, unreadable: null }, "[guards-73] an edited kept fault changes the kept faults' inputs alone");

    write(dir, RECORD, record({ model: { sha256: model, ...versions } }));
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "same", code: "none", faults: "none", versions, unreadable: null }, "[guards-73] a record with a model part alone gives none for the code and the kept faults");

    write(dir, RECORD, "{");
    const unread = entryOf(guardsOf(dir), GUARD);
    assert.deepEqual(unread.checked, { model: "none", code: "none", faults: "none", versions: null, unreadable: "not readable as JSON" }, "[guards-73] a record that cannot be read counts as none, with why");
    assert.equal(unread.approval.state, "approved", "[guards-73] and leaves the approval state as it was");
    assert.deepEqual(unread.problems, []);

    write(dir, RECORD, whole);
    write(dir, APPROVAL, "{");
    assert.deepEqual(entryOf(guardsOf(dir), GUARD).checked, { model: "unknown", code: "unknown", faults: "unknown", versions: null, unreadable: null }, "[guards-73] a guard with a problem has every part unknown");
  });

  it("an unexpected model digest error is a problem on that guard alone", () => {
    const dir = project(TWO);
    const versions = { spex: "9.9.9", tlc: "2.19", proofs: "1.6.0" };
    write(dir, `guards/${SECOND}/checked.json`, JSON.stringify({ format: RECORD_FORMAT, model: { ...versions, sha256: "0".repeat(64) } }));
    const [first, next] = guardsOf(dir);
    assert.equal(first.name, SECOND); // lock-10 sorts before lock-9.
    const before = filesOf(dir);
    // Let the loader read the proof, then fail the digest read in an isolated process.
    const ran = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import fs from "node:fs";
      import { syncBuiltinESMExports } from "node:module";
      import { readGuards } from "@sublang/spex/guards";
      const read = fs.readFileSync;
      let reads = 0;
      fs.readFileSync = (file, ...args) => {
        if (file === ${JSON.stringify(join(dir, SECOND_PROOF))} && ++reads === 2) throw new TypeError("unexpected digest read");
        return read(file, ...args);
      };
      syncBuiltinESMExports();
      console.log(JSON.stringify(readGuards(${JSON.stringify(dir)})));
    `], { cwd: PACKAGE, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
    assert.deepEqual(JSON.parse(ran.stdout), [{
      ...first,
      approval: { state: "unknown", changed: [], added: [], gone: [] },
      checked: { model: "unknown", code: "unknown", faults: "unknown", versions, unreadable: null },
      problems: ["an error Spex did not expect: unexpected digest read"],
    }, next]);
    assert.deepEqual(filesOf(dir), before);
  });

  it("an approval record that is no JSON leaves the state unknown and the rest read", () => {
    const dir = project({}, [GUARD]);
    write(dir, APPROVAL, "{");
    const [entry] = guardsOf(dir);
    assert.deepEqual(entry.approval, { state: "unknown", changed: [], added: [], gone: [] }, "[guards-73] an unreadable record gives unknown");
    assert.deepEqual(entry.problems, [`${APPROVAL}: not readable as JSON`], "[guards-73] and is a problem");
    assert.deepEqual(entry.cases, FIRST_CASES, "[guards-73] the rest of the entry is read");
    assert.deepEqual(entry.binding, { name: "lock", path: BINDING });
    assert.equal(entry.translations.length, 2);
    assert.deepEqual(entry.faults, [{ name: "grants-twice", path: FAULT_FILE }]);
  });

  it("a project with no guards folder, or with bindings alone in it, gives an empty list", () => {
    const bare = project({});
    write(bare, "guards", null);
    assert.deepEqual(guardsOf(bare), [], "[guards-73] no guards folder, no entry");
    const bindings = project({});
    write(bindings, `guards/${GUARD}`, null);
    assert.deepEqual(guardsOf(bindings), [], "[guards-73] bindings alone, no entry");
  });
});
