// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-103), DR-270: `spex guard bundle`, the
 * drafters' bundle with the digest of its facts, the provers' bundle,
 * what each is held to by `spex verify`, and the refusals, in the
 * fixture project of `guards-fixture.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { loadBinding } from "./files.js";
import { codeDigest } from "./record.js";
import {
  A,
  B,
  BINDING_YAML,
  CLI,
  CODE,
  DECLARATION,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  PROOF_A_FILE,
  PROVED,
  RECORD,
  SPEC,
  SPEC_FILE,
  SRC,
  TRANSLATIONS,
  TRANSLATION_A,
  WAITS,
  filesOf,
  project,
  read,
  repository,
  scratch,
  spex,
  swap,
  useFixture,
  type Change,
} from "./guards-fixture.test.js";

useFixture();

const USAGE = "Usage: spex guard bundle [--provers] <guard> <folder>";

/** No tool is there to run: a bundle needs none (guards-100, guards-101).
 * The path names one folder, which holds nothing. */
function noTools(): Record<string, string | null> {
  const empty = join(scratch, "bundle-no-tools");
  mkdirSync(empty, { recursive: true });
  return { PATH: empty, JAVA_HOME: null, SPEX_TLAPM: null, SPEX_TLC_JAR: join("no", "such.jar") };
}

/** Git and no tool of a run: the path names one folder, which holds
 * nothing but a stand-in that hands each command to the machine's Git. */
function gitAlone(): Record<string, string | null> {
  const bin = join(scratch, "bundle-git-alone");
  mkdirSync(bin, { recursive: true });
  const windows = process.platform === "win32";
  const real = (process.env.PATH ?? "")
    .split(delimiter)
    .filter((folder) => folder !== "")
    .map((folder) => join(folder, windows ? "git.exe" : "git"))
    .find((file) => existsSync(file));
  assert.ok(real, "the suite needs Git on PATH");
  if (windows) writeFileSync(join(bin, "git.cmd"), `@"${real}" %*\r\n`);
  else writeFileSync(join(bin, "git"), `#!/bin/sh\nexec "${real}" "$@"\n`, { mode: 0o755 });
  return { ...noTools(), PATH: bin };
}

let made = 0;

/** A folder outside the project that is not there yet. */
function fresh(): string {
  made += 1;
  return join(scratch, `bundle-${made}`);
}

/** An item's text as guards-2 reads it. */
function itemText(spec: string, id: string): string {
  const start = spec.indexOf(`### ${id}\n`);
  const rest = spec.slice(start);
  const next = rest.slice(1).search(/\n#{1,3} /);
  return (next < 0 ? rest : rest.slice(0, next + 1)).replace(/\n+$/, "");
}

/** Every file under `dir`, by its path with `/`. */
function listed(dir: string): string[] {
  return Object.keys(filesOf(dir)).sort();
}

/** The drafters' bundle of the fixture with `change` made: the run,
 * the folder and the digest of the facts it printed. */
async function drafted(change: Change = {}): Promise<{ dir: string; folder: string; facts: string; stdout: string }> {
  const dir = await project(change, { approve: false });
  const folder = fresh();
  const ran = await spex(dir, ["guard", "bundle", GUARD, folder], { env: noTools() });
  assert.equal(ran.stderr, "");
  assert.equal(ran.code, 0, ran.stdout);
  const facts = /^Facts: ([0-9a-f]{64})$/m.exec(ran.stdout)?.[1];
  assert.ok(facts !== undefined, `the run prints the digest of the facts:\n${ran.stdout}`);
  return { dir, folder, facts, stdout: ran.stdout };
}

/** The digest of a map from label to digest, as guards-75 takes it. */
function mapDigest(map: Record<string, string>): string {
  const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}

const DECLARED = BINDING_YAML.slice(BINDING_YAML.indexOf("values:"), BINDING_YAML.indexOf("files:"));

/** A module for `node --import` that stands in for another program
 * writing in the bundle's folder (guards-102): just before the command
 * makes the file `SPEX_TEST_FIRST` names, however it makes it, it puts
 * a note beside the bundle and that file in its place. */
const ANOTHER = `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
const write = fs.writeFileSync;
const first = process.env.SPEX_TEST_FIRST;
let put = false;
for (const name of ["openSync", "writeFileSync"]) {
  const made = fs[name];
  fs[name] = function (file, ...rest) {
    if (!put && typeof file === "string" && path.resolve(file) === first) {
      put = true;
      write(path.join(process.env.SPEX_TEST_FOLDER, "note.txt"), "mine\\n");
      write(first, "theirs\\n");
    }
    return made.call(this, file, ...rest);
  };
}
syncBuiltinESMExports();
`;

/** A module for `node --import` that stands in for another program
 * that puts its own file in the place of one the command has written
 * (guards-102): once the command has written the file
 * `SPEX_TEST_SWAP` names, it moves a file of its own, which may be
 * written, over it. */
const SWAPS = `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
const { chmodSync, openSync, renameSync, writeFileSync } = fs;
const swap = process.env.SPEX_TEST_SWAP;
let made = -1;
fs.openSync = function (file, ...rest) {
  const opened = openSync.call(this, file, ...rest);
  if (typeof file === "string" && path.resolve(file) === swap) made = opened;
  return opened;
};
fs.writeFileSync = function (file, ...rest) {
  const done = writeFileSync.call(this, file, ...rest);
  if ((typeof file === "number" && file === made) || (typeof file === "string" && path.resolve(file) === swap)) {
    made = -1;
    const theirs = swap + ".theirs";
    writeFileSync(theirs, "theirs\\n");
    chmodSync(theirs, 0o644);
    renameSync(theirs, swap);
  }
  return done;
};
syncBuiltinESMExports();
`;

describe("spex guard bundle", { concurrency: 3 }, () => {
  it("writes the drafters' bundle: the items, the declaration's values and events, the declaration in TLA+ and the code, read-only, with nothing changed in the project", async () => {
    const dir = await project({}, { approve: false });
    const before = filesOf(dir);
    const folder = fresh();
    const ran = await spex(dir, ["guard", "bundle", GUARD, folder], { env: noTools() });
    assert.equal(ran.stderr, "");
    assert.equal(ran.code, 0);
    const lines = ran.stdout.split("\n");
    assert.deepEqual(lines.slice(0, 5), [
      `Drafters' bundle of ${GUARD}: ${folder}`,
      "Rule: lock-3",
      `Guard item: ${GUARD}`,
      "Cited items: lock-4",
      "Code: 1 file",
    ]);
    assert.match(lines[5]!, /^Facts: [0-9a-f]{64}$/);
    assert.deepEqual(lines.slice(6), [""]);
    assert.deepEqual(listed(folder), ["Declaration.tla", "cited/lock-4.md", `code/${SRC}`, "declaration.yaml", "guard-item.md", "rule.md"]);
    assert.equal(read(folder, "rule.md"), `${itemText(SPEC, "lock-3")}\n`);
    assert.equal(read(folder, "guard-item.md"), `${itemText(SPEC, GUARD)}\n`);
    assert.equal(read(folder, "cited/lock-4.md"), `${itemText(SPEC, "lock-4")}\n`);
    assert.equal(read(folder, "declaration.yaml"), DECLARED);
    assert.equal(read(folder, `code/${SRC}`), CODE);
    if (process.platform !== "win32") {
      for (const path of listed(folder)) assert.equal(statSync(join(folder, ...path.split("/"))).mode & 0o222, 0, `${path} is read-only`);
    }
    assert.deepEqual(filesOf(dir), before, "the project holds the same files with the same bytes");

    // The declaration in TLA+ is the file `spex verify --output` leaves
    // for a guard with no translation yet (guards-41).
    const bare = await project({ [A]: null, [B]: null }, { approve: false });
    const keep = fresh();
    await spex(bare, ["verify", "--output", keep]);
    assert.equal(read(folder, "Declaration.tla"), read(join(keep, GUARD), "Declaration.tla"));
    // Without a translation the bundle and its facts are the same.
    const again = fresh();
    const second = await spex(bare, ["guard", "bundle", GUARD, again], { env: noTools() });
    assert.equal(second.stdout, ran.stdout.replace(folder, again));
    assert.deepEqual(filesOf(again), filesOf(folder));
  });

  it("holds the code the code digest counts, and takes the declaration's sections with their comments", async () => {
    const declaration = [
      "# About the binding.",
      "format: 1",
      "# Who can hold the lock.",
      "values:",
      "  user:",
      "    declared: [ann, bob, cy]   # three users",
      "    order: text",
      "",
      "# What happens to the lock.",
      "events:",
      "  take:",
      "    # the user who takes",
      "    params: { who: user }",
      "    effect: { granted: bool, holder: user?, waiting: set of user }",
      "  leave:",
      "    params: { who: user }",
      "    effect: { holder: user?, queue: 0..2 }",
      "  reset: {}",
      "",
      "# What a run copies.",
      "files:",
      "  - src",
      "# The lock alone.",
      "code:",
      `  - ${SRC}`,
      "",
    ].join("\n");
    const { dir, folder, facts } = await drafted({ [DECLARATION]: declaration, "src/other.mjs": "export const other = 1;\n" });
    // Each section runs from the comment lines directly above its key
    // to the line before the next key's, without the blank lines at
    // its end.
    assert.equal(
      read(folder, "declaration.yaml"),
      `${declaration.slice(declaration.indexOf("# Who can hold"), declaration.indexOf("\n\n# What happens"))}\n${declaration.slice(declaration.indexOf("# What happens"), declaration.indexOf("\n\n# What a run copies."))}\n`,
    );
    assert.deepEqual(listed(folder).filter((path) => path.startsWith("code/")), [`code/${SRC}`], "a file outside code is no part of it");

    // A key with white space before its colon is a key at the start of
    // its line all the same, and its section is taken as written.
    const spaced = await drafted({ [DECLARATION]: swap(declaration, "\nevents:\n", "\nevents :\n"), "src/other.mjs": "export const other = 1;\n" });
    assert.equal(read(spaced.folder, "declaration.yaml"), swap(read(folder, "declaration.yaml"), "\nevents:\n", "\nevents :\n"));
    assert.equal(spaced.facts, facts, "how a key is written is no fact");

    // A byte order mark at the file's start is no part of its first
    // line, be that a key or the comment above the first section.
    const plain = await drafted();
    const marked = await drafted({ [DECLARATION]: `\uFEFF${BINDING_YAML}` });
    assert.equal(read(marked.folder, "declaration.yaml"), read(plain.folder, "declaration.yaml"));
    assert.equal(marked.facts, plain.facts, "nor is the mark a fact");
    const sectionsFirst = `${swap(declaration, "# About the binding.\nformat: 1\n", "")}format: 1\n`;
    const markedComment = await drafted({ [DECLARATION]: `\uFEFF${sectionsFirst}`, "src/other.mjs": "export const other = 1;\n" });
    assert.equal(read(markedComment.folder, "declaration.yaml"), read(folder, "declaration.yaml"));
    assert.equal(markedComment.facts, facts);

    // An alias whose anchor stands in the two sections reads there as
    // it does in the file.
    const anchored = swap(swap(BINDING_YAML, "take:\n    params: { who: user }", "take:\n    params: &who { who: user }"), "leave:\n    params: { who: user }", "leave:\n    params: *who");
    const aliased = await drafted({ [DECLARATION]: anchored });
    assert.equal(read(aliased.folder, "declaration.yaml"), anchored.slice(anchored.indexOf("values:"), anchored.indexOf("files:")));
    assert.equal(read(aliased.folder, "Declaration.tla"), read(plain.folder, "Declaration.tla"));

    // The digest of these files is the digest of the code the rule
    // depends on (guards-75), as a passing run records it.
    const code = Object.fromEntries(
      listed(folder)
        .filter((path) => path.startsWith("code/"))
        .map((path) => [path.slice("code/".length), createHash("sha256").update(readFileSync(join(folder, ...path.split("/")))).digest("hex")]),
    );
    assert.equal(mapDigest(code), codeDigest(dir, loadBinding(dir, "lock").binding));
    if (PROVED) {
      assert.equal((await spex(dir, ["approve", GUARD])).code, 0);
      const checked = await spex(dir, ["verify"]);
      assert.equal(checked.code, 0, checked.stdout);
      assert.equal((JSON.parse(read(dir, RECORD)) as { code: { sha256: string } }).code.sha256, mapDigest(code));
    }
  });

  it("prints one digest of the facts, which the guard file, the declared values, the translations and what is no code leave as it was", async () => {
    const commented = swap(BINDING_YAML, "values:\n", "# Who can hold the lock.\nvalues:\n");
    const base = { [DECLARATION]: `${commented}code:\n  - ${SRC}\n`, "src/other.mjs": "export const other = 1;\n" };
    const { facts } = await drafted(base);
    const same: Record<string, Change> = {
      "the guard file's steps and limit": { [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", "seconds: 61").replace("effect: { granted: true } }\n  - case", "effect: { granted: true, holder: bob } }\n  - case") },
      "a declared value more": { [DECLARATION]: swap(base[DECLARATION], "[ann, bob, cy]", "[ann, bob, cy, dee]") },
      "another order of an ordered set": { [DECLARATION]: swap(base[DECLARATION], "    order: text\n", '    order: { parts: "." }\n') },
      "a translation": { [A]: swap(TRANSLATION_A, "---- MODULE a ----\n", "---- MODULE a ----\n\\* A note.\n") },
      "no translation, proof or kept fault": { [`guards/${GUARD}/translations`]: null, [`guards/${GUARD}/proofs`]: null, [`guards/${GUARD}/faults`]: null },
      "a file that is no code": { "src/other.mjs": "export const other = 2;\n" },
      "a comment outside the two sections": { [DECLARATION]: swap(base[DECLARATION], "files:\n", "# What a run copies.\nfiles:\n") },
      "an item no input cites": { [SPEC_FILE]: swap(SPEC, "## Verification\n", "### lock-5\n\nThe lock shall have a name.\n\n## Verification\n") },
    };
    for (const [what, change] of Object.entries(same)) {
      assert.equal((await drafted({ ...base, ...change })).facts, facts, `[DR-257] ${what} changes no fact`);
    }
    const other: Record<string, Change> = {
      "the rule's words": { [SPEC_FILE]: swap(SPEC, "refuse the taker", "turn the taker away") },
      "a case's words": { [SPEC_FILE]: swap(SPEC, `${WAITS}: ann`, `${WAITS}: first ann`) },
      "a cited item": { [SPEC_FILE]: swap(SPEC, "When the holder leaves, the lock shall pass", "When its holder leaves, the lock shall pass") },
      "an effect's field": { [DECLARATION]: swap(base[DECLARATION], "queue: 0..2", "queue: 0..3") },
      "a set's order": { [DECLARATION]: swap(base[DECLARATION], "    order: text\n", "") },
      "a comment of the two sections": { [DECLARATION]: swap(base[DECLARATION], "# Who can hold the lock.", "# Who can hold or wait for the lock.") },
      "the code": { [SRC]: swap(CODE, "return false;", "return false; // refused") },
    };
    const seen = new Set([facts]);
    for (const [what, change] of Object.entries(other)) {
      const changed = (await drafted({ ...base, ...change })).facts;
      assert.ok(!seen.has(changed), `[DR-257] ${what} changes the facts`);
      seen.add(changed);
    }
  });

  it("writes the provers' bundle, its statements those a run that reaches the proof check keeps, without a tool", async () => {
    const dir = await project({}, { approve: false });
    const before = filesOf(dir);
    const folder = fresh();
    const ran = await spex(dir, ["guard", "bundle", "--provers", GUARD, folder], { env: noTools() });
    assert.equal(ran.stderr, "");
    assert.equal(ran.code, 0);
    assert.equal(ran.stdout, [`Provers' bundle of ${GUARD}: ${folder}`, "Translations: a, b", "First in name order: a", ""].join("\n"));
    assert.deepEqual(listed(folder), [
      "cited/lock-4.md",
      "guard-item.md",
      "rule.md",
      "statements/Declaration.tla",
      "statements/SpexStatements_a.tla",
      "statements/SpexStatements_b.tla",
      "statements/a.tla",
      "statements/b.tla",
    ]);
    assert.equal(read(folder, "rule.md"), `${itemText(SPEC, "lock-3")}\n`);
    assert.deepEqual(filesOf(dir), before, "the project holds the same files with the same bytes");

    const keep = fresh();
    await spex(dir, ["verify", "--full", "--output", keep]);
    assert.deepEqual(filesOf(join(folder, "statements")), filesOf(join(keep, GUARD, "statements")), "[guards-41] the same statements, byte for byte");

    // A proof file is no part of it, and a third translation is proved
    // to agree with the first.
    const three = await project({ [`${TRANSLATIONS}/c.tla`]: TRANSLATION_A.replace("MODULE a", "MODULE c"), [PROOF_A_FILE]: null }, { approve: false });
    const third = fresh();
    const more = await spex(three, ["guard", "bundle", GUARD, "--provers", third], { env: noTools() });
    assert.equal(more.stdout, [`Provers' bundle of ${GUARD}: ${third}`, "Translations: a, b, c", "First in name order: a", ""].join("\n"));
    assert.ok(read(third, "statements/SpexStatements_c.tla").includes("F == INSTANCE a\n"));
    assert.ok(!read(third, "statements/SpexStatements_a.tla").includes("F == INSTANCE"));
  });

  it("refuses a call it cannot take, a folder it may not write in and a guard it cannot read, writing nothing", async () => {
    const dir = await project({}, { approve: false });
    const before = filesOf(dir);
    const out = fresh();
    const held = fresh();
    mkdirSync(held);
    writeFileSync(join(held, "note.txt"), "mine\n");
    const file = join(scratch, "bundle-file");
    writeFileSync(file, "a file\n");
    const linked = join(scratch, "bundle-link");
    // A junction where the system has them, which needs no right to make links.
    symlinkSync(dir, linked, "junction");
    const refusals: [args: string[], stderr: string][] = [
      [[], `spex guard bundle: missing <guard>\n${USAGE}\n`],
      [[GUARD], `spex guard bundle: missing <folder>\n${USAGE}\n`],
      [[GUARD, out, "more"], `spex guard bundle: unexpected argument more\n${USAGE}\n`],
      [["--drafters", GUARD, out], `spex guard bundle: unknown option --drafters\n${USAGE}\n`],
      [["lock-3", out], "spex guard bundle: lock-3 is no guard under guards/\n"],
      [[GUARD, join(dir, "out")], `spex guard bundle: ${join(dir, "out")}: the folder lies in the project \u2014 name a folder outside it\n`],
      [[GUARD, join(linked, "out")], `spex guard bundle: ${join(linked, "out")}: the folder lies in the project \u2014 name a folder outside it\n`],
      [[GUARD, held], `spex guard bundle: ${held}: the folder is not empty \u2014 name a new or empty folder\n`],
      [[GUARD, file], `spex guard bundle: ${file}: the folder is a file or lies below one \u2014 name a new or empty folder\n`],
      [[GUARD, join(file, "under")], `spex guard bundle: ${join(file, "under")}: the folder is a file or lies below one \u2014 name a new or empty folder\n`],
    ];
    for (const [args, stderr] of refusals) {
      for (const words of [args, ["--provers", ...args]]) {
        const ran = await spex(dir, ["guard", "bundle", ...words], { env: noTools() });
        assert.equal(ran.stderr, stderr, `spex guard bundle ${words.join(" ")}`);
        assert.equal(ran.stdout, "");
        assert.equal(ran.code, 1);
      }
    }
    assert.ok(!existsSync(out), "a refused call makes no folder");
    assert.deepEqual(readdirSync(held), ["note.txt"]);
    assert.deepEqual(filesOf(dir), before);

    // An empty folder that is there is taken.
    const empty = fresh();
    mkdirSync(empty);
    assert.equal((await spex(dir, ["guard", "bundle", GUARD, empty], { env: noTools() })).code, 0);
    assert.ok(existsSync(join(empty, "rule.md")));

    // A guard that does not load is refused with the cause `spex
    // verify` gives (guards-18), and the provers' bundle needs a
    // translation.
    const unread: [change: Change, args: string[], cause: string][] = [
      [{ [A]: null, [B]: null }, ["--provers"], `guards/${GUARD}/translations: no translation; a guard needs two or more`],
      [{ [GUARD_FILE]: swap(GUARD_YAML, "binding: lock", "binding: latch") }, [], "guards/bindings/latch: no such binding"],
      [{ [GUARD_FILE]: swap(GUARD_YAML, "binding: lock", "binding: latch") }, ["--provers"], "guards/bindings/latch: no such binding"],
      [
        { [DECLARATION]: BINDING_YAML.replace("values:\n", "values:   \n").replace("events:\n", "'events':\n") },
        [],
        `${DECLARATION}: its top-level keys cannot be told apart as written \u2014 write each at the start of a line of its own`,
      ],
      // The two sections alone would name an anchor they do not hold.
      [
        { [DECLARATION]: swap(swap(BINDING_YAML, "format: 1\n", "format: 1\nsinks: &users [ann, bob, cy]\n"), "declared: [ann, bob, cy]", "declared: *users") },
        [],
        `${DECLARATION}: its values and events do not read the same without its other keys \u2014 write no alias in them to an anchor under another key`,
      ],
    ];
    for (const [change, args, cause] of unread) {
      const broken = await project(change, { approve: false });
      const to = fresh();
      const ran = await spex(broken, ["guard", "bundle", ...args, GUARD, to], { env: noTools() });
      assert.equal(ran.stderr, `spex guard bundle: ${GUARD} cannot be read \u2014 ${cause}\n`);
      assert.equal(ran.stdout, "");
      assert.equal(ran.code, 1);
      assert.ok(!existsSync(to), "nothing is written");
    }
  });

  it("writes the root's guard in a folder below it, with Git there to tell the root", async () => {
    const { dir, folder, stdout } = await drafted();
    repository(dir);
    const out = fresh();
    const ran = await spex(join(dir, "src"), ["guard", "bundle", GUARD, out], { env: gitAlone() });
    assert.equal(ran.stderr, "");
    assert.equal(ran.code, 0, ran.stdout);
    assert.equal(ran.stdout, stdout.replace(folder, out));
    assert.deepEqual(filesOf(out), filesOf(folder));
  });

  it("removes only what it wrote where another program writes a file of the bundle first", async () => {
    const dir = await project({}, { approve: false });
    const before = filesOf(dir);
    const another = join(scratch, "bundle-another.mjs");
    writeFileSync(another, ANOTHER);
    // The bundle's first file, a later one, and one in a folder the
    // command makes, which then holds the other program's file.
    for (const taken of ["rule.md", "Declaration.tla", "cited/lock-4.md"]) {
      for (const there of [false, true]) {
        const out = fresh();
        if (there) mkdirSync(out);
        const file = join(out, ...taken.split("/"));
        const ran = await spex(dir, ["guard", "bundle", GUARD, out], {
          node: ["--import", pathToFileURL(another).href],
          env: { ...noTools(), SPEX_TEST_FOLDER: out, SPEX_TEST_FIRST: file },
        });
        const told = `${taken}, the folder ${there ? "there" : "made"}`;
        assert.ok(ran.stderr.startsWith(`spex guard bundle: ${out}: EEXIST`), `${told}: ${ran.stderr}`);
        assert.equal(ran.stdout, "", told);
        assert.equal(ran.code, 1, told);
        assert.deepEqual(listed(out), ["note.txt", taken].sort(), told);
        assert.equal(read(out, "note.txt"), "mine\n", told);
        assert.equal(read(out, taken), "theirs\n", told);
        // No folder of the command's is left empty.
        assert.deepEqual(readdirSync(out).sort(), ["note.txt", taken.split("/")[0]!].sort(), told);
      }
    }
    assert.deepEqual(filesOf(dir), before);
  });

  // On Windows a file's mode says only whether it may be written, and
  // a file that is open is not moved over.
  it("takes permission to write from the file it made, not from one put in its place", { skip: process.platform === "win32" }, async () => {
    const dir = await project({}, { approve: false });
    const swaps = join(scratch, "bundle-swaps.mjs");
    writeFileSync(swaps, SWAPS);
    for (const taken of ["rule.md", "Declaration.tla", "cited/lock-4.md"]) {
      const out = fresh();
      const file = join(out, ...taken.split("/"));
      const ran = await spex(dir, ["guard", "bundle", GUARD, out], {
        node: ["--import", pathToFileURL(swaps).href],
        env: { ...noTools(), SPEX_TEST_SWAP: file },
      });
      assert.equal(ran.stderr, "", taken);
      assert.equal(ran.code, 0, taken);
      assert.equal(read(out, taken), "theirs\n", taken);
      assert.equal(statSync(file).mode & 0o777, 0o644, `${taken}: the other program's file keeps its mode`);
      for (const path of listed(out)) {
        if (path !== taken) assert.equal(statSync(join(out, ...path.split("/"))).mode & 0o222, 0, `${taken}: ${path} may not be written`);
      }
    }
  });

  // Windows has no limit on a file's size to set for one command.
  it("leaves nothing of a bundle where the system ends the write of a file partway", { skip: process.platform === "win32" }, async () => {
    const dir = await project({ [SRC]: `${CODE}// ${"x".repeat(8192)}\n` }, { approve: false });
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const [name, value] of Object.entries(noTools())) {
      if (value === null) delete env[name];
      else env[name] = value;
    }
    for (const there of [false, true]) {
      const out = fresh();
      if (there) mkdirSync(out);
      // No file past two blocks, of 512 or 1,024 bytes by the shell: the
      // code file is past either, and its write ends partway.
      const ran = spawnSync("/bin/sh", ["-c", 'ulimit -f 2 && exec "$0" "$@"', process.execPath, CLI, "guard", "bundle", GUARD, out], { cwd: dir, env, encoding: "utf8" });
      const told = `the folder ${there ? "there" : "made"}`;
      assert.ok(ran.stderr.startsWith(`spex guard bundle: ${out}: EFBIG`), `${told}: ${ran.stderr}`);
      assert.equal(ran.stdout, "", told);
      assert.equal(ran.status, 1, told);
      if (there) assert.deepEqual(readdirSync(out), [], told);
      else assert.ok(!existsSync(out), told);
      // Without the limit the same folder is taken.
      const again = await spex(dir, ["guard", "bundle", GUARD, out], { env: noTools() });
      assert.equal(again.code, 0, `${told}: ${again.stderr}`);
      assert.ok(listed(out).includes(`code/${SRC}`), told);
    }
  });
});
