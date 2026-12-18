// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-65, guards-68, guards-69), DR-258, DR-260: how far
 * what an agent's command did is seen. Code read through a link, code
 * moved under a folder the agent names in the declaration, code
 * removed, a rule changed in the commit `HEAD` names alone, a process
 * the command left running that commits after it ended; and which
 * guards Spex can read: one with a stray file, one with no translation
 * yet, which is brought in step all the same; and one the agent's
 * revision leaves not checkable, whose block still says what the agent
 * revised.
 */

import assert from "node:assert/strict";
import { existsSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  B,
  CODE,
  DECLARATION,
  GUARD,
  MODULE,
  PROOFS,
  PROVED,
  RECORD,
  SPEC,
  SPEC_FILE,
  SRC,
  TRANSLATIONS,
  block,
  commitAll,
  scratch,
  spex,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { fourLines, recordOf, rerun } from "./guards-record-fixture.test.js";
import { FIT, NAMES, NOT_FIT, OTHER, PROMPT, SECOND, changedSinceRecord, notes, standIn, withAgent } from "./guards-agent-fixture.test.js";

useFixture();

/** The stand-in's code that adds a comment line to translation b and
 * commits it. */
const COMMIT_B = `write(${JSON.stringify(B)}, read(${JSON.stringify(B)}).replace("EXTENDS Declaration\\n", "EXTENDS Declaration\\n\\\\* A comment.\\n"));
commit([${JSON.stringify(B)}], "b");`;

/** The same, committed with the check record a `spex verify` the
 * stand-in runs leaves. */
const COMMIT_B_RECORD = COMMIT_B.replace(`commit([${JSON.stringify(B)}], "b");`, `commitWithRecord([${JSON.stringify(B)}], "b");`);

const RULE_WORD = ["the lock shall stay with its holder", "the lock shall remain with its holder"] as const;

// A guard that does not pass drops the record's faults part, and
// without a proof system the recheck drops the model part too
// (guards-76).
const lostModel = [`Not fit to publish: changed outside the agent's revision, not committed: ${RECORD}`];

/** The lines of a block from the agent's lines on, for a guard the
 * agent's command left not checked further. */
function notFurther(lines: string[], agent: string[], cause: string): void {
  assert.deepEqual(
    lines.slice(3),
    [...agent, "  Result: Inconclusive", `    ${cause}`, "  Does not pass — the result is Inconclusive"],
    lines.join("\n"),
  );
}

describe("spex verify with an agent: how far what it did is seen (guards-65)", { concurrency: 2 }, () => {
  it("a file a link of the code leads to, outside the binding's files, changed is code changed", { skip: process.platform === "win32" }, async () => {
    // The declaration names the folder src, and src/lock.mjs leads to
    // lib/lock.mjs, which no entry of files names: the link is code, the
    // file it leads to is not (guards-62).
    const dir = await changedSinceRecord(["lib/lock.mjs"], { "lib/lock.mjs": CODE }, {
      base: (folder) => {
        rmSync(join(folder, SRC));
        symlinkSync("../lib/lock.mjs", join(folder, SRC));
      },
    });
    const ran = await withAgent(dir, [], standIn(`write("lib/lock.mjs", read("lib/lock.mjs") + "// Another.\\n");`));
    notFurther(ran.lines, ["  Revised by the agent:", "    lib/lock.mjs", `    ${SRC}`], `the agent changed code the rule depends on: ${SRC}`);
    assert.equal(ran.after[0], `Not fit to publish: an agent changed what it may not: ${SRC}`, ran.stdout);
    assert.equal(ran.after.at(-1), NOT_FIT);
    assert.equal(ran.code, 1);
  });

  it("code the agent moves under a folder it names in the declaration is code changed", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write("src2/lock.mjs", read(${JSON.stringify(SRC)}) + "// Moved.\\n");
write(${JSON.stringify(DECLARATION)}, read(${JSON.stringify(DECLARATION)}).replace("files:\\n  - src\\n", "files:\\n  - src\\n  - src2\\n"));
write(${JSON.stringify(MODULE)}, read(${JSON.stringify(MODULE)}).replace("../../../src/lock.mjs", "../../../src2/lock.mjs"));
commit(["src2/lock.mjs", ${JSON.stringify(DECLARATION)}, ${JSON.stringify(MODULE)}], "moved");`),
    );
    notFurther(
      ran.lines,
      ["  Revised by the agent:", `    ${MODULE}`, `    ${DECLARATION}`, "    src2/lock.mjs"],
      "the agent changed code the rule depends on: src2/lock.mjs",
    );
    assert.deepEqual(ran.after, ["Not fit to publish: an agent changed what it may not: src2/lock.mjs", NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("the code removed is code changed", async () => {
    const dir = await changedSinceRecord([SRC, NAMES]);
    const ran = await withAgent(dir, [], standIn(`remove("src");\ngit(["add", "-A"]);\ngit(["commit", "-q", "-m", "gone"]);`));
    notFurther(ran.lines, ["  Revised by the agent:", `    ${SRC}`, `    ${NAMES}`], `the agent changed code the rule depends on: ${SRC}`);
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${SRC}`,
      `Not fit to publish: guard ${GUARD} could not be read`,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it("committing the approved working text over changes to two items names both (guards-69)", async () => {
    const dir = await changedSinceRecord();
    const before = recordOf(dir)?.code;
    assert.ok(before);
    write(dir, SPEC_FILE, SPEC.replace(...RULE_WORD).replace("who comes first", "who stands first"));
    commitAll(dir, "different rule and cited item");
    write(dir, SPEC_FILE, SPEC);
    const ran = await withAgent(dir, [], standIn(`commit(["${SPEC_FILE}"], "restore both");`));
    assert.deepEqual(ran.lines.slice(3, 6), [
      "  Revised by the agent:", `    ${SPEC_FILE}`, "  Approval: not approved — changed: item lock-3, item lock-4",
    ], ran.stdout);
    assert.ok(ran.stdout.includes("0 of 1 guards pass."), ran.stdout);
    assert.deepEqual(recordOf(dir)?.code, before);
    assert.deepEqual(ran.after, [`Not fit to publish: an agent changed what it may not: ${SPEC_FILE}`, ...lostModel, NOT_FIT]);
    assert.equal(ran.code, 1);
  });

  it("a rule changed in a commit and restored in the working folder is what a person approves, changed", async () => {
    const dir = await changedSinceRecord();
    const before = recordOf(dir)?.code;
    assert.ok(before);
    const ran = await withAgent(
      dir,
      [],
      standIn(`const old = read(${JSON.stringify(SPEC_FILE)});
write(${JSON.stringify(SPEC_FILE)}, old.replace(${JSON.stringify(RULE_WORD[0])}, ${JSON.stringify(RULE_WORD[1])}));
commit([${JSON.stringify(SPEC_FILE)}], "the rule");
write(${JSON.stringify(SPEC_FILE)}, old);`),
    );
    assert.deepEqual(ran.lines.slice(3, 6), ["  Revised by the agent:", `    ${SPEC_FILE}`, "  Approval: not approved — changed: item lock-3"], ran.stdout);
    assert.ok(ran.stdout.includes("0 of 1 guards pass."), ran.stdout);
    assert.deepEqual(recordOf(dir)?.code, before);
    assert.deepEqual(ran.after, [
      `Not fit to publish: an agent changed what it may not: ${SPEC_FILE}`,
      `Not fit to publish: not committed: ${SPEC_FILE}`,
      ...lostModel,
      NOT_FIT,
    ]);
    assert.equal(ran.code, 1);
  });

  it(
    "what a process the command left running commits after it ended is the command's doing",
    { skip: process.platform === "win32" },
    async () => {
      const dir = await changedSinceRecord();
      const done = join(scratch, `late-${Date.now()}-${Math.random().toString(16).slice(2)}`);
      // A process of a session of its own, which no stop of the
      // command's process group reaches, changes the code and commits
      // it a second after the command ended.
      const late = `setTimeout(() => {
  const { appendFileSync, writeFileSync } = require("node:fs");
  const { execFileSync } = require("node:child_process");
  appendFileSync(${JSON.stringify(SRC)}, "// Late.\\n");
  execFileSync("git", ["-c", "commit.gpgsign=false", "commit", "-q", "-a", "-m", "late"], { stdio: "ignore" });
  writeFileSync(${JSON.stringify(done)}, "done\\n");
}, 1000);`;
      const agent = standIn(`${COMMIT_B}
spawn(process.execPath, ["-e", ${JSON.stringify(late)}], { detached: true, stdio: "ignore", env }).unref();`);
      const ran = await spex(dir, ["verify", "--revise"], { env: { SPEX_AGENT: agent.command } });
      for (let waited = 0; !existsSync(done) && waited < 30; waited += 1) await new Promise((wake) => setTimeout(wake, 1000));
      assert.ok(existsSync(done), "the late process committed");
      const lines = block(ran.stdout);
      assert.deepEqual(lines.slice(3, 6), ["  Revised by the agent:", `    ${B}`, `    ${SRC}`], ran.stdout);
      const all = ran.stdout.split("\n").filter((line) => line !== "");
      assert.ok(all.includes(`Not fit to publish: an agent changed what it may not: ${SRC}`), ran.stdout);
      assert.equal(all.at(-1), NOT_FIT, ran.stdout);
      assert.equal(ran.code, 1);
    },
  );

  it("a second guard with a stray file in its folder is still read: the run is fit to publish", async () => {
    const dir = await changedSinceRecord([SRC], SECOND, {
      base: (folder) => write(folder, `guards/${OTHER}/notes.txt`, "Notes.\n"),
    });
    const ran = await withAgent(dir, [GUARD], standIn(COMMIT_B_RECORD));
    assert.deepEqual(ran.lines.slice(3, 7), ["  Revised by the agent:", `    guards/${GUARD}/checked.json`, `    ${B}`, "  Approval: approved"], ran.stdout);
    fourLines(ran.lines);
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
  });

  it("a guard with no translation yet is brought in step", async () => {
    // The record's model digest is that of the guard as it then stands,
    // so that the change touches its code alone (guards-62).
    const dir = await changedSinceRecord([SRC], {}, { model: { [TRANSLATIONS]: null, [PROOFS]: null } });
    const agent = standIn("");
    const ran = await withAgent(dir, [], agent);
    const { given } = notes(agent);
    assert.equal(given.length, 1, "the stand-in ran once");
    assert.equal(given[0].input, PROMPT);
    // The agent's command ran for it: its line stands before the cause
    // (guards-26, guards-65).
    assert.equal(ran.lines[1], "  Brought in step: nothing revised.", ran.stdout);
    assert.match(ran.lines[2] ?? "", /^ {2}Cannot be checked — guards\/lock-9\/translations: no translation/, ran.stdout);
    assert.equal(ran.lines.length, 3, ran.stdout);
    assert.equal(ran.code, 1);
  });

  it("a translation committed that TLC's parser cannot read: the agent's lines, then the cause alone; fit to publish", async () => {
    const dir = await changedSinceRecord();
    const ran = await withAgent(
      dir,
      [],
      standIn(`write(${JSON.stringify(B)}, read(${JSON.stringify(B)}).replace("EXTENDS Declaration\\n", "EXTENDS Declaration\\nBroken == (\\n"));
commit([${JSON.stringify(B)}], "b");`),
    );
    // The guard's name, the agent's lines, and its `Cannot be checked`
    // lines alone (guards-18, guards-26, guards-65).
    assert.deepEqual(ran.lines.slice(0, 3), [GUARD, "  Revised by the agent:", `    ${B}`], ran.stdout);
    const rest = ran.lines.slice(3);
    assert.ok(rest.length > 0 && rest[0].startsWith("  Cannot be checked — "), ran.stdout);
    for (const line of rest) assert.match(line, /^( {2}Cannot be checked — | {4})/, ran.stdout);
    assert.deepEqual(ran.after, [FIT]);
    assert.equal(ran.code, 3, ran.stdout);
    // A second run, naming no agent: the name and the cause alone.
    const again = await rerun(dir);
    assert.equal(again.lines[0], GUARD, again.stdout);
    assert.ok(again.lines.length > 1 && again.lines[1].startsWith("  Cannot be checked — "), again.stdout);
    for (const line of again.lines.slice(1)) assert.match(line, /^( {2}Cannot be checked — | {4})/, again.stdout);
    assert.equal(again.code, 1);
  });
});
