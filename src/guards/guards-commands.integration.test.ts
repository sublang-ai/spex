// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-30, guards-34), DR-244, DR-252 and DR-260:
 * `spex approve`, an approval record that is a link, `spex verify
 * --output`, the refusals of both commands and an interrupt, in the
 * fixture project of `guards-fixture.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { KEPT_FILE, KEPT_MARK, quoted } from "./checks.js";
import { tlcArgs } from "./tlc.js";
import {
  A,
  APPROVAL,
  B,
  BINDING_MJS,
  DECLARATION,
  FAULT_FILE,
  GETS,
  GUARD,
  GUARD_FILE,
  HEADING,
  MODULE,
  NEXT,
  PROOFS,
  PROOFS_OK,
  PROOF_A_FILE,
  PROOF_B,
  PROOF_B_FILE,
  PROVED,
  SPEC,
  SPEC_FILE,
  TRANSLATIONS,
  TRANSLATION_A,
  TRANSLATION_B,
  WAITS,
  block,
  filesOf,
  gone,
  lineOf,
  project,
  read,
  scratch,
  spex,
  swap,
  tools,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { OTHER, OTHER_GUARD_FILE, SECOND } from "./guards-second-fixture.test.js";

useFixture();

/** An item's text as guards-2 reads it: from its heading to the line
 * before the next heading of its depth or a shallower one, trailing
 * blank lines dropped. */
function itemText(spec: string, id: string): string {
  const start = spec.indexOf(`### ${id}\n`);
  const rest = spec.slice(start);
  const next = rest.slice(1).search(/\n#{1,3} /);
  return (next < 0 ? rest : rest.slice(0, next + 1)).replace(/\n+$/, "");
}

/** A drafter gets all the statements together, without a proof file
 * or a command for a tool that did not run. */
function checkStatements(dir: string, folder: string, names: string[]): void {
  const statements = join(folder, "statements");
  assert.deepEqual(
    readdirSync(statements).sort(),
    ["Declaration.tla", ...names.flatMap((name) => [`${name}.tla`, `SpexStatements_${name}.tla`])].sort(),
  );
  assert.equal(read(statements, "Declaration.tla"), read(folder, "model/Declaration.tla"));
  for (const name of names) {
    assert.equal(read(statements, `${name}.tla`), read(dir, `${TRANSLATIONS}/${name}.tla`));
    const text = read(statements, `SpexStatements_${name}.tla`);
    assert.ok(text.startsWith(`---- MODULE SpexStatements_${name} ----\n`));
    assert.ok(text.includes(`EXTENDS Declaration\nT == INSTANCE ${name}\n`));
    assert.ok(text.includes("KeepsRule == RuleSpec => []RuleAt(state)\n"));
    if (name === names[0]) {
      assert.ok(text.endsWith("KeepsRule == RuleSpec => []RuleAt(state)\n====\n"));
    } else {
      assert.ok(text.includes(`F == INSTANCE ${names[0]}\n`));
      assert.ok(text.endsWith("Agrees == AgreeSpec => []AgreeAt(first, other)\n====\n"));
    }
  }
}

describe("spex verify and spex approve: the commands", { concurrency: 3 }, () => {
  it("spex verify --output leaves every generated file with the command line that reruns TLC", async () => {
    const dir = await project();
    const keep = join(scratch, "kept-1");
    const ran = await spex(dir, ["verify", "--output", keep]);
    // Without a proof system the guard does not pass, and no run of the proofs is kept.
    const passing = PROVED ? 0 : 1;
    assert.equal(ran.code, passing, ran.stdout);
    const folder = join(keep, GUARD);
    assert.ok(readFileSync(join(folder, KEPT_FILE), "utf8").startsWith(`${KEPT_MARK}\n`));
    assert.deepEqual(
      readdirSync(folder).sort(),
      [
        "cases",
        "compare",
        "form-a",
        "form-b",
        "model",
        "records",
        "records-grants-twice",
        "report.json",
        "sequences.txt",
        "sequences-grants-twice.txt",
        "statements",
        KEPT_FILE,
        ...(PROVED ? ["proofs-a", "proofs-b"] : []),
      ].sort(),
    );
    // TLC judged the module's records in one run, from SpexRecords alone; no folder judge.
    assert.deepEqual(readdirSync(join(folder, "records")).sort(), [
      "Declaration.tla",
      "SpexRecords.cfg",
      "SpexRecords.err",
      "SpexRecords.out",
      "SpexRecords.tla",
      "SpexRecords.user",
      "a.tla",
      "command.txt",
      "java-tmp",
    ]);
    assert.equal(read(folder, "records/SpexRecords.cfg"), "CONSTANT Missing = Missing\n");
    const listed = read(folder, "sequences.txt").split("\n");
    assert.equal(listed.length, 56, "one line for each of the 55 sequences, and none for a test command");
    assert.equal(listed[0], `records 1: the module, the permitted case "${WAITS}": whole; 2 records, 2 handed to TLC`);
    // Every case is caused in the item's order, the forbidden one among them, before the model's steps.
    assert.equal(listed[1], `records 2: the module, the forbidden case "${GETS}": whole; 2 records, 2 handed to TLC`);
    assert.equal(listed[54], "records 55: the module, step 52 of the model: whole; 4 records, 4 handed to TLC");
    const faulty = read(folder, "sequences-grants-twice.txt").split("\n");
    assert.equal(faulty.length, 56, "the kept fault's copy caused the same sequences");
    assert.equal(faulty[1], `records-grants-twice 2: the module, the forbidden case "${GETS}": whole; 2 records, 2 handed to TLC`);
    assert.ok(read(folder, "records/SpexRecords.tla").includes(`  \\* 1: the module, the permitted case "${WAITS}"\n  <<1, 2>>,`));
    assert.deepEqual(readdirSync(join(folder, "model")).sort(), [
      "Declaration.tla",
      "SpexModel.cfg",
      "SpexModel.dump",
      "SpexModel.err",
      "SpexModel.out",
      "SpexModel.tla",
      "SpexModel.user",
      "a.tla",
      "command.txt",
      "java-tmp",
    ]);
    assert.equal(read(folder, "model/a.tla"), TRANSLATION_A);
    assert.equal(
      read(folder, "compare/SpexCompare.cfg"),
      'CONSTANT Missing = Missing\nCONSTANT User = {"ann", "bob", "cy"}\nCONSTANT UserBefore <- SpexUserBefore\nINIT Init\nNEXT Next\nINVARIANT Agree\nCHECK_DEADLOCK FALSE\n',
    );

    // The command line reruns TLC there, without Spex: its words, each
    // quoted as a POSIX shell takes it, so a path with a space in it
    // is one word still.
    const command = read(folder, "model/command.txt").trim().split("\n").at(-1) as string;
    const words = [tools.java, ...tlcArgs(tools.jar, "SpexModel", true)];
    assert.equal(words.slice(1).join(" "), `-XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp ${tools.jar} tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexModel.user -dump SpexModel.dump -config SpexModel.cfg SpexModel`);
    assert.equal(command, words.map(quoted).join(" "));
    assert.equal(quoted("/opt/java 21/bin/java"), "'/opt/java 21/bin/java'");
    assert.equal(quoted("C:\\tools\\tla2tools.jar"), "'C:\\tools\\tla2tools.jar'");
    assert.equal(quoted("/usr/bin/java"), "/usr/bin/java");
    const env = { ...process.env };
    for (const name of ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"]) delete env[name];
    const dump = read(folder, "model/SpexModel.dump");
    // A POSIX shell runs the line as kept; where there is none, its words are run.
    const again =
      process.platform === "win32"
        ? spawnSync(words[0], words.slice(1), { cwd: join(folder, "model"), env, encoding: "utf8" })
        : spawnSync("sh", ["-c", command], { cwd: join(folder, "model"), env, encoding: "utf8" });
    assert.equal(again.status, 0, again.stdout);
    assert.match(again.stdout, /Model checking completed\. No error has been found\./);
    assert.equal(read(folder, "model/SpexModel.dump"), dump, "the same inputs give the same table");

    // A jar in a folder whose name holds a space: the kept line quotes its path, and runs.
    const spaced = join(scratch, "jar dir", "tla2tools.jar");
    mkdirSync(dirname(spaced), { recursive: true });
    cpSync(tools.jar, spaced);
    const kept = join(scratch, "kept-4");
    // With --full, every step runs again, as the first run's (guards-63).
    assert.equal((await spex(dir, ["verify", "--full", "--output", kept], { env: { SPEX_TLC_JAR: spaced } })).code, passing);
    const line = read(join(kept, GUARD), "cases/command.txt").trim().split("\n").at(-1) as string;
    assert.ok(line.includes(` -cp '${spaced}' tlc2.TLC `), line);
    if (process.platform !== "win32") {
      const rerun = spawnSync("sh", ["-c", line], { cwd: join(kept, GUARD, "cases"), env, encoding: "utf8" });
      assert.equal(rerun.status, 0, rerun.stdout);
    }

    // A second run replaces what the first kept; a folder Spex did not keep is left alone.
    assert.equal((await spex(dir, ["verify", "--output", keep])).code, passing);
    const foreign = join(scratch, "kept-2");
    mkdirSync(join(foreign, GUARD), { recursive: true });
    const refused = await spex(dir, ["verify", "--output", foreign]);
    assert.equal(refused.code, 1);
    assert.equal(refused.stderr, `spex verify: --output ${foreign}: ${join(foreign, GUARD)} was not kept by spex verify — remove it, or name another folder\n`);
    // A folder in the project is refused, wherever it lies and though it is not there yet:
    // what a run generates is kept outside the project alone.
    const refusedInside = async (named: string): Promise<void> => {
      const ran = await spex(dir, ["verify", "--output", named]);
      assert.equal(ran.stderr, `spex verify: --output ${named}: the folder lies in the project — name a folder outside it\n`, `[guards-28] ${named}`);
      assert.equal(ran.code, 1);
    };
    for (const named of ["kept", "src/left", "guards/kept"]) {
      await refusedInside(named);
      assert.equal(existsSync(join(dir, ...named.split("/"))), false, `nothing is made at ${named}`);
    }
    // One that Git ignores is refused the same: ignoring it no longer admits it.
    execFileSync("git", ["init", "-q"], { cwd: dir });
    write(dir, ".gitignore", "kept/\nguards/kept/\n");
    for (const named of ["kept", "guards/kept"]) {
      await refusedInside(named);
      assert.equal(existsSync(join(dir, ...named.split("/"))), false, `nothing is made at ${named}`);
    }
    // A folder named outside the project that is a link to one in it lies in the project.
    if (process.platform !== "win32") {
      const link = join(scratch, "kept-link");
      symlinkSync(join(dir, "src"), link, "dir");
      await refusedInside(link);
      assert.equal(existsSync(join(dir, "src", GUARD)), false, "nothing is made where the link leads");
      // So does one that is a link to a place in it that is not there yet.
      const later = join(scratch, "kept-link-later");
      symlinkSync(join(dir, "not-yet"), later, "dir");
      await refusedInside(later);
      assert.equal(existsSync(join(dir, "not-yet")), false, "nothing is made where that link leads");
    }
    // A folder that is a file, or lies below one, is refused naming the file, in the same
    // words on every system, and with no error of Spex's own.
    const file = join(scratch, "kept-file");
    write(scratch, "kept-file", "notes\n");
    for (const named of [file, join(file, "below")]) {
      const ran = await spex(dir, ["verify", "--output", named]);
      assert.equal(ran.stderr, `spex verify: --output ${named}: ${realpathSync.native(file)} is no folder\n`, "[guards-41]");
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
    }
    assert.equal(readFileSync(file, "utf8"), "notes\n");
    // The project in a folder named as its guard: `<folder>/<guard>` of its parent is the
    // project itself, which a run would be given to replace.
    const named = join(scratch, "holds", GUARD);
    mkdirSync(dirname(named), { recursive: true });
    cpSync(dir, named, { recursive: true });
    const holds = await spex(named, ["verify", "--output", dirname(named)]);
    assert.equal(holds.stderr, `spex verify: --output ${dirname(named)}: ${named} holds the project — name another folder\n`, "[guards-28]");
    assert.equal(holds.code, 1);
    assert.ok(existsSync(join(named, "guards", GUARD, "guard.yaml")), "the project stands as it was");
  });

  // guards-40, guards-41
  it("spex verify --output leaves all three translations' statements before the first missing or unfinished proof stops the check", async () => {
    const names = ["a", "b", "c"];
    const dir = await project({ [PROOFS]: null, [`${TRANSLATIONS}/c.tla`]: swap(TRANSLATION_B, "MODULE b", "MODULE c") });
    const keep = join(scratch, "kept-statements");
    const folder = join(keep, GUARD);
    for (const missing of [true, false]) {
      if (!missing) {
        for (const name of names) {
          write(dir, `${PROOFS}/${name}_proofs.tla`, `---- MODULE ${name}_proofs ----\nEXTENDS SpexStatements_${name}\n====\n`);
        }
      }
      const before = filesOf(dir);
      const ran = await spex(dir, ["verify", "--output", keep]);
      assert.equal(ran.code, 1, ran.stdout);
      const why = missing ? "not found — every translation needs its proofs" : "it holds no theorem RuleProved, which proves KeepsRule";
      assert.equal(lineOf(block(ran.stdout), "  Proofs:"), PROVED ? `  Proofs: not accepted — ${PROOF_A_FILE}: ${why}` : PROOFS_OK);
      checkStatements(dir, folder, names);
      const parsed = PROVED && !missing;
      assert.deepEqual(readdirSync(folder).filter((name) => name.startsWith("proofs-")), parsed ? ["proofs-a"] : []);
      if (parsed) assert.deepEqual(readdirSync(join(folder, "proofs-a")), ["parse"]);
      assert.deepEqual(filesOf(dir), before);
    }
  });

  it("spex verify --output leaves, for each translation's proofs, the files of TLC's parser and of the proof system with their command lines", async () => {
    const dir = await project();
    const keep = join(scratch, "kept-5");
    const ran = await spex(dir, ["verify", "--output", keep]);
    checkStatements(dir, join(keep, GUARD), ["a", "b"]);
    const folder = join(keep, GUARD, "proofs-b");
    if (!PROVED) {
      // Without a proof system the statements are kept but no tool runs on the proofs.
      assert.equal(lineOf(block(ran.stdout), "  Proofs:"), PROOFS_OK);
      assert.equal(existsSync(folder), false);
      assert.equal(ran.code, 1);
      return;
    }
    assert.equal(ran.code, 0, ran.stdout);
    assert.deepEqual(readdirSync(folder).sort(), ["parse", "prove"]);
    assert.deepEqual(readdirSync(join(folder, "parse")).sort(), [
      "Declaration.tla",
      "SpexStatements_b.tla",
      "a.tla",
      "b.tla",
      "b_proofs.sany",
      "b_proofs.sany.err",
      "b_proofs.tla",
      "b_proofs.xml",
      "b_proofs.xml.err",
      "command.txt",
      "java-tmp",
    ]);
    assert.deepEqual(readdirSync(join(folder, "parse", "java-tmp")), [], "the parser's temp folder is left empty");
    assert.equal(read(folder, "parse/b_proofs.tla"), PROOF_B);
    assert.equal(read(folder, "parse/SpexStatements_b.tla"), read(join(keep, GUARD), "statements/SpexStatements_b.tla"));
    assert.deepEqual(readdirSync(join(folder, "prove")).sort(), [
      "Declaration.tla",
      "SpexProved_b.tla",
      "SpexStatements_b.tla",
      "a.tla",
      "b.tla",
      "b_proofs.tla",
      "b_proofs.tlapm",
      "cache",
      "command.txt",
      "tmp",
    ]);
    assert.deepEqual(readdirSync(join(folder, "prove", "cache")), [], "the proof system's cache is left empty");
    assert.equal(
      read(folder, "prove/SpexProved_b.tla"),
      "---- MODULE SpexProved_b ----\n\\* Generated by Spex. The statements of translation b, from its proof file.\nEXTENDS b_proofs\nTHEOREM SpexKeepsRule == KeepsRule BY RuleProved\nTHEOREM SpexAgrees == Agrees BY AgreementProved\n====\n",
    );
    const env: NodeJS.ProcessEnv = {};
    for (const [name, value] of Object.entries(process.env)) {
      if (!/^TLAPM/i.test(name) && !["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"].includes(name)) env[name] = value;
    }
    // Each kept line runs again there, without Spex.
    const parse = read(folder, "parse/command.txt").trim().split("\n");
    assert.equal(parse.length, 4, parse.join("\n"));
    const sany = spawnSync("sh", ["-c", parse[2]], { cwd: join(folder, "parse"), env, encoding: "utf8" });
    assert.equal(sany.status, 0, sany.stdout);
    assert.ok(!/Semantic errors|\*\*\* Errors/.test(sany.stdout), sany.stdout);
    const prove = read(folder, "prove/command.txt").trim().split("\n").at(-1) as string;
    const scratchDir = join(folder, "prove", "tmp");
    const proved = spawnSync("sh", ["-c", prove], { cwd: join(folder, "prove"), env: { ...env, TMPDIR: scratchDir, TMP: scratchDir, TEMP: scratchDir }, encoding: "utf8" });
    assert.equal(proved.status, 0, `${proved.stdout}${proved.stderr}`);
    assert.match(`${proved.stdout}${proved.stderr}`, /File "\.\/SpexProved_b\.tla", line 1, character 1 to line 6, character 4:\n\[INFO\]: All 4 obligations proved\./);
  });

  it("spex verify --output leaves the declaration in TLA+ for a guard with no translation yet", async () => {
    const dir = await project({ [A]: null, [B]: null, [PROOF_B_FILE]: null }, { approve: false });
    const keep = join(scratch, "kept-3");
    const ran = await spex(dir, ["verify", "--output", keep]);
    assert.deepEqual(block(ran.stdout), [GUARD, `  Cannot be checked — ${TRANSLATIONS}: no translation; a guard needs two or more`]);
    assert.equal(ran.code, 1);
    assert.deepEqual(readdirSync(join(keep, GUARD)).sort(), ["Declaration.tla", KEPT_FILE, "report.json"].sort());
    const declaration = readFileSync(join(keep, GUARD, "Declaration.tla"), "utf8");
    assert.ok(declaration.startsWith(`---- MODULE Declaration ----\n\\* Generated by Spex from ${DECLARATION}. Do not edit.\n`), declaration);
    // Every values set is a parameter there; TLC is given the declared values apart.
    assert.ok(declaration.includes("CONSTANT User, UserBefore(_, _)\n"), declaration);
    assert.ok(!declaration.includes('"ann"'), declaration);

    // It is the file every run of TLC is given once a translation is there.
    write(dir, A, TRANSLATION_A);
    assert.equal((await spex(dir, ["verify", "--output", keep])).stdout.includes("Cannot be checked"), false);
    assert.equal(readFileSync(join(keep, GUARD, "model", "Declaration.tla"), "utf8"), declaration);
    assert.equal(existsSync(join(keep, GUARD, "Declaration.tla")), false, "a second run replaces what the first kept");
  });

  it("spex approve prints the guard item, the rule and each case with its steps, and records the inputs' digests", async () => {
    const dir = await project({}, { approve: false });
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(
      ran.stdout,
      [
        `${GUARD} — the guard item:`,
        "  When `spex verify` checks the lock, it shall find that a held lock stays with its holder [lock-3],",
        "  reading the rule by these cases:",
        "",
        "lock-3 — the rule:",
        "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
        "  refuse the taker and report the taker among those waiting, as [lock-4] orders them.",
        "",
        `permitted — ${WAITS}`,
        "  ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and",
        "  bob waits",
        "    1. take who=ann -> granted=true",
        "    2. take who=bob -> granted=false holder=ann waiting={bob}",
        "",
        `forbidden — ${GETS}`,
        "  the same two takes, ending with the lock granted",
        "    1. take who=ann",
        "    2. take who=bob -> granted=true",
        "",
        `permitted — ${NEXT}`,
        "  ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits",
        "    1. take who=ann",
        "    2. take who=cy",
        "    3. take who=bob",
        "    4. leave who=ann -> holder=bob queue=1",
        "",
        "Also recorded, not printed here:",
        "  item lock-4",
        "",
        "First approval.",
        `Approved ${GUARD} — commit ${APPROVAL}.`,
        "",
      ].join("\n"),
    );
    const record = JSON.parse(read(dir, APPROVAL)) as { format: number; inputs: Record<string, string> };
    assert.equal(record.format, 1);
    // guards-14 — the items alone: no file, the guard file, a
    // translation, a proof file, the kept fault and the binding's
    // files among them.
    assert.deepEqual(Object.keys(record.inputs), ["item lock-3", "item lock-4", "item lock-9"]);
    for (const id of ["lock-3", "lock-9"]) {
      assert.equal(record.inputs[`item ${id}`], createHash("sha256").update(itemText(SPEC, id)).digest("hex"), id);
    }
    // One item's text written out by hand, so that the digest is not
    // checked only against the suite's own reading of the item.
    const lock4 = "### lock-4\n\nWhen the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.";
    assert.equal(record.inputs["item lock-4"], createHash("sha256").update(lock4).digest("hex"), "lock-4");
    assert.equal(read(dir, APPROVAL), `${JSON.stringify(record, null, 2)}\n`);

    // A second approval of the same inputs with --full prints the same
    // review, leaves the record's file as it is, and says so.
    const written = statSync(join(dir, ...APPROVAL.split("/"))).mtimeMs;
    const second = await spex(dir, ["approve", "--full", GUARD]);
    const same = ran.stdout.replace(`First approval.\nApproved ${GUARD} — commit ${APPROVAL}.\n`, `Nothing changed since the last approval: ${APPROVAL} stands as it was.\n`);
    assert.equal(second.stdout, same);
    assert.equal(second.code, 0);
    assert.equal(statSync(join(dir, ...APPROVAL.split("/"))).mtimeMs, written);
    // A translation is no input: an edit to one changes nothing approved.
    write(dir, B, `${TRANSLATION_B}\\* A note.\n`);
    const third = await spex(dir, ["approve", "--full", GUARD]);
    assert.equal(third.stdout, same);
    assert.equal(third.code, 0);
    write(dir, SPEC_FILE, swap(SPEC, "refuse the taker", "turn the taker away"));
    const fourth = await spex(dir, ["approve", "--full", GUARD]);
    assert.ok(fourth.stdout.endsWith(`\n\nSince the last approval:\n  changed: item lock-3\nApproved ${GUARD} — commit ${APPROVAL}.\n`), fourth.stdout);
    assert.equal(fourth.code, 0);
  });

  it("spex approve finishes the review before writing and reports success only after writing", async () => {
    const dir = await project({}, { approve: false });
    // Observe the record in the CLI process. Waiting for the parent to
    // receive stdout would race the write. Block the second run's write
    // with a real directory at the record path once the review is out.
    write(dir, "observe.cjs", `
const fs = require("node:fs");
const file = ${JSON.stringify(APPROVAL)};
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (text, ...args) => {
  if (text.startsWith("Approved ")) fs.copyFileSync(file, "at-success");
  if (!text.endsWith("First approval.\\n")) return write(text, ...args);
  const done = args.at(-1);
  return write(text, () => {
    fs.writeFileSync("at-review", fs.existsSync(file) ? "present" : "absent");
    if (process.env.BLOCK_WRITE) fs.mkdirSync(file);
    done();
  });
};
`);
    const node = ["--require", join(dir, "observe.cjs")];
    const ran = await spex(dir, ["approve", GUARD], { node, env: { BLOCK_WRITE: null } });
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(read(dir, "at-review"), "absent");
    assert.equal(read(dir, "at-success"), read(dir, APPROVAL));
    write(dir, APPROVAL, null);
    const failed = await spex(dir, ["approve", GUARD], { node, env: { BLOCK_WRITE: "1" } });
    assert.equal(failed.code, 1);
    assert.equal(failed.stdout, ran.stdout.slice(0, ran.stdout.indexOf("Approved ")));
    assert.match(failed.stderr, /^spex approve: .*approval\.json/);
    assert.ok(statSync(join(dir, APPROVAL)).isDirectory());
  });

  it("a broken output pipe stops approval at the review but leaves a written approval successful", async () => {
    const dir = await project({}, { approve: false });
    // Fail the stream at the chosen write without racing a pipe reader.
    write(dir, "pipe.cjs", `
const { Writable } = require("node:stream");
const stdout = process.stdout;
const pipe = new Writable({
  write(chunk, encoding, done) {
    if (process.env.BREAK_AT === "review" || chunk.toString().startsWith("Approved ")) {
      done(Object.assign(new Error("write EPIPE"), { code: "EPIPE" }));
    } else {
      stdout.write(chunk, done);
    }
  },
});
Object.defineProperty(process, "stdout", { value: pipe });
`);
    const node = ["--require", join(dir, "pipe.cjs")];
    const review = await spex(dir, ["approve", GUARD], { node, env: { BREAK_AT: "review" } });
    assert.equal(review.code, 1);
    assert.equal(review.stderr, "spex approve: write EPIPE\n");
    assert.equal(review.stdout, "");
    assert.ok(!existsSync(join(dir, APPROVAL)));

    const success = await spex(dir, ["approve", GUARD], { node, env: { BREAK_AT: "success" } });
    assert.equal(success.code, 0, success.stderr);
    assert.equal(success.stderr, "");
    assert.ok(success.stdout.endsWith("First approval.\n"), success.stdout);
    assert.equal(JSON.parse(read(dir, APPROVAL)).format, 1);
  });

  it("spex approve prints no other item where the rule and the guard item cite none", async () => {
    const dir = await project({ [SPEC_FILE]: swap(SPEC, ", as [[lock-4](#lock-4)] orders them.", ", first come first served.") }, { approve: false });
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(!ran.stdout.includes("Also recorded"), ran.stdout);
    assert.ok(ran.stdout.includes("    4. leave who=ann -> holder=bob queue=1\n\nFirst approval.\n"), ran.stdout);
    assert.deepEqual(Object.keys((JSON.parse(read(dir, APPROVAL)) as { inputs: object }).inputs), ["item lock-3", "item lock-9"]);
  });

  it("a record an earlier version wrote, with file labels, stands approved and is written again without them", async () => {
    const dir = await project();
    const record = JSON.parse(read(dir, APPROVAL)) as { format: number; inputs: Record<string, string> };
    const digestOf = (path: string): string => createHash("sha256").update(read(dir, path)).digest("hex");
    const legacy = {
      format: 1,
      inputs: Object.fromEntries(
        Object.entries({
          ...record.inputs,
          [`file ${A}`]: digestOf(A),
          [`file ${GUARD_FILE}`]: digestOf(GUARD_FILE),
          [`file ${MODULE}`]: "0".repeat(64),
        }).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      ),
    };
    write(dir, APPROVAL, `${JSON.stringify(legacy, null, 2)}\n`);
    const verified = await spex(dir, ["verify"]);
    assert.equal(lineOf(block(verified.stdout), "  Approval:"), "  Approval: approved", verified.stdout);
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    // Nothing above the line that nothing changed: no review of what changed (guards-86).
    assert.equal(approved.stdout, `Nothing changed since the last approval.\nApproved ${GUARD} — commit ${APPROVAL}.\n`);
    assert.equal(read(dir, APPROVAL), `${JSON.stringify(record, null, 2)}\n`, "written without the file labels");
  });

  it("an approval record that is a link is not read or written through", { skip: process.platform === "win32" }, async () => {
    const dir = await project();
    // The record moved outside the project, a link left in its place.
    const outside = join(scratch, `approval-outside-${Date.now()}.json`);
    const text = read(dir, APPROVAL);
    writeFileSync(outside, text);
    rmSync(join(dir, ...APPROVAL.split("/")));
    symlinkSync(outside, join(dir, ...APPROVAL.split("/")));
    const verified = await spex(dir, ["verify"]);
    assert.equal(lineOf(block(verified.stdout), "  Approval:"), `  Approval: not approved — ${APPROVAL}: a link, not a file`, verified.stdout);
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    assert.ok(approved.stdout.includes(`\n\nThe last record cannot be read — ${APPROVAL}: a link, not a file.\nApproved ${GUARD} — commit ${APPROVAL}.\n`), approved.stdout);
    assert.ok(lstatSync(join(dir, ...APPROVAL.split("/"))).isFile(), "a file in the link's place");
    assert.equal(read(dir, APPROVAL), text);
    assert.equal(readFileSync(outside, "utf8"), text, "the file the link led to as it was");
  });

  it("spex approve needs no Java, and refuses a guard whose translation breaks the form, leaving the record as it was", async () => {
    const dir = await project();
    const record = read(dir, APPROVAL);
    write(dir, A, swap(TRANSLATION_A, "EXTENDS Declaration, Naturals, FiniteSets", "EXTENDS Declaration, Naturals, FiniteSets\nCONSTANT Limit"));
    const empty = join(scratch, "no-java-2");
    mkdirSync(empty, { recursive: true });
    const ran = await spex(dir, ["approve", GUARD], { env: { PATH: empty, JAVA_HOME: null, SPEX_TLC_JAR: null } });
    assert.equal(ran.code, 1);
    assert.equal(ran.stderr, `spex approve: ${GUARD} cannot be checked — ${A}:3:1: CONSTANT is not for a translation: a translation declares no constant\n`);
    assert.equal(read(dir, APPROVAL), record);
    write(dir, A, TRANSLATION_A);
    assert.equal((await spex(dir, ["approve", GUARD], { env: { PATH: empty, JAVA_HOME: null, SPEX_TLC_JAR: null } })).code, 0);
  });

  it("the commands refuse what they do not take, with the usage line and exit 1", async () => {
    const dir = await project();
    const files = filesOf(dir);
    const cases: [string[], string][] = [
      [["verify", "--fast"], "spex verify: unknown option --fast\nUsage: spex verify [--full] [--output <folder>] [<guard>…]\n"],
      [["verify", "--output"], "spex verify: --output needs a folder\nUsage: spex verify [--full] [--output <folder>] [<guard>…]\n"],
      [["verify", "lock-10"], "spex verify: lock-10 is no guard under guards/\n"],
      [["approve"], "spex approve: missing <guard>\nUsage: spex approve [--full] <guard>\n"],
      [["approve", GUARD, "x"], "spex approve: unexpected argument x\nUsage: spex approve [--full] <guard>\n"],
      [["approve", "--since", GUARD], "spex approve: unknown option --since\nUsage: spex approve [--full] <guard>\n"],
    ];
    for (const [args, said] of cases) {
      const ran = await spex(dir, args);
      assert.equal(ran.code, 1, `spex ${args.join(" ")} exits 1`);
      assert.equal(ran.stderr, said);
      assert.equal(ran.stdout, "");
    }
    assert.deepEqual(filesOf(dir), files, "nothing is written");

    const none = join(scratch, "no-guards");
    mkdirSync(none, { recursive: true });
    const ran = await spex(none, ["verify"]);
    assert.equal(ran.stdout, "No guards under guards/.\n");
    assert.equal(ran.code, 0);
  });

  it("spex verify checks a guard named twice once, where it is first named, with --full and --output too", async () => {
    const dir = await project({ ...SECOND, [GUARD_FILE]: "cases: [", [OTHER_GUARD_FILE]: "cases: [" }, { approve: false });
    const ran = await spex(dir, ["verify", "--full", "--output", join(scratch, "named-twice"), GUARD, OTHER, OTHER, GUARD]);
    assert.equal(ran.stderr, "", ran.stdout);
    assert.deepEqual(ran.stdout.split("\n").filter((line) => line === GUARD || line === OTHER), [GUARD, OTHER], ran.stdout);
    assert.ok(ran.stdout.endsWith("0 of 2 guards pass.\n"), ran.stdout);
    assert.equal(ran.code, 1, ran.stdout);
  });

  it("spex verify refuses to run with the OS temp folder in the project, writing nothing", async () => {
    const dir = await project();
    const temp = join(dir, "tmp-inside");
    mkdirSync(temp);
    const files = filesOf(dir);
    const ran = await spex(dir, ["verify"], { env: { TMPDIR: temp, TEMP: temp, TMP: temp } });
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(
      ran.stderr,
      `spex verify: the OS temp folder ${realpathSync.native(temp)} lies in the project — point TMPDIR, or TEMP and TMP on Windows, at a folder outside it\n`,
    );
    assert.deepEqual(filesOf(dir), files, "nothing is written");
    assert.deepEqual(readdirSync(temp), [], "not even in the temp folder");

    // It is asked once the guards are listed: a project with none says so.
    const none = join(scratch, "no-guards-temp");
    mkdirSync(join(none, "tmp-inside"), { recursive: true });
    const inside = join(none, "tmp-inside");
    const listed = await spex(none, ["verify"], { env: { TMPDIR: inside, TEMP: inside, TMP: inside } });
    assert.equal(listed.stdout, "No guards under guards/.\n");
    assert.equal(listed.stderr, "");
    assert.equal(listed.code, 0);
  });

  it("an interrupt stops the run with status 130, its processes gone and nothing left", { skip: process.platform === "win32" }, async () => {
    // The signal comes from inside the run, once the copy's process
    // is in an event that never returns.
    const hanging = swap(
      BINDING_MJS,
      "    const granted = take(state.lock, who);",
      '    appendFileSync(process.env.SPEX_TEST_PIDS, process.pid + "\\n");\n    process.kill(process.ppid, "SIGINT");\n    await new Promise(() => {});\n    const granted = take(state.lock, who);',
    ).replace("  take(state, { who }) {", "  async take(state, { who }) {");
    const dir = await project({ [MODULE]: `import { appendFileSync } from "node:fs";\n${hanging}` });
    const files = filesOf(dir);
    const pids = `${dir}.pids`;
    // spex() itself checks that nothing is left under the temp folder.
    const ran = await spex(dir, ["verify"], { env: { SPEX_TEST_PIDS: pids } });
    assert.equal(ran.code, 130, `${ran.stdout}${ran.stderr}`);
    assert.equal(ran.stdout, `${HEADING}\n`);
    for (const pid of readFileSync(pids, "utf8").trim().split("\n").map(Number)) {
      while (!gone(pid)) await pause(20);
    }
    assert.deepEqual(filesOf(dir), files);
  });
});
