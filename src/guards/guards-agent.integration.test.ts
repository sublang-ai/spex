// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-68), DR-258, DR-260, DR-265: `spex verify
 * --revise` with `SPEX_AGENT` naming a stand-in, on the fixture committed to a Git
 * repository with the check record a first run wrote and a comment
 * then added to two files of the lock's code: when the agent's command
 * runs, what it is given, when it does not run or `--revise` is
 * refused, and what a command that revises nothing, or never ends,
 * comes to.
 */

import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { describe, it } from "node:test";
import { B, GUARD_FILE, GUARD_YAML, NOT_PROVED, PROVED, RECORD, RECORD_FORMAT, RECORD_WRITTEN, SRC, block, git, gone, lineOf, read, spex, swap, write, useFixture } from "./guards-fixture.test.js";
import { AGAIN, NO_AGENT, codeMap, faultsOf, fourLines, mapDigest, recheckProofs, recordOf, saysThenFour } from "./guards-record-fixture.test.js";
import { COMMENTED_B, NAMES, PROMPT, changedSinceRecord, notes, standIn, standing, withAgent } from "./guards-agent-fixture.test.js";

useFixture();

describe("spex verify with an agent that brings the guard in step (guards-68)", { concurrency: 2 }, () => {
  it("runs the agent's command once, at the root, with the prompt, and a command that revises nothing changes nothing", async () => {
    const dir = await changedSinceRecord([SRC, NAMES]);
    const recordBefore = recordOf(dir);
    const agent = standIn("");
    const before = standing(dir);
    const ran = await withAgent(dir, [], agent);
    // Spex itself wrote nothing but the check record, staged nothing and
    // committed nothing, before the agent ran or after it.
    const after = standing(dir);
    const { [RECORD]: _was, ...beforeFiles } = before.files;
    const { [RECORD]: _now, ...afterFiles } = after.files;
    assert.deepEqual(afterFiles, beforeFiles, "the project's files are as before the run but the check record");
    assert.equal(after.head, before.head, "and HEAD");
    assert.equal(after.index, before.index, "and the index");
    assert.equal(after.status, ` M ${RECORD}\n`, "the check record alone not committed");
    const { given } = notes(agent);
    assert.equal(given.length, 1, "the stand-in ran once");
    assert.deepEqual(given[0].words, [agent.program], "with the words of SPEX_AGENT after the program");
    // By real path: on Windows the root Git names and the suite's temp
    // folder may spell one folder differently, as a short or a long name.
    assert.equal(realpathSync.native(given[0].cwd), realpathSync.native(dir), "at the root");
    assert.equal(given[0].agent, false, "without SPEX_AGENT in its environment");
    assert.equal(given[0].input, PROMPT, "reading the prompt");
    assert.ok(given[0].input.endsWith("Commit what you revise, with the check record `spex verify` leaves.\n"));
    assert.equal(ran.lines[3], "  Brought in step: nothing revised.", ran.stdout);
    assert.equal(ran.lines[4], "  Approval: approved", ran.stdout);
    assert.equal(ran.lines[5], PROVED ? RECORD_WRITTEN : recheckProofs("written"), ran.stdout);
    fourLines(ran.lines);
    if (PROVED) {
      assert.equal(recordOf(dir)?.code?.sha256, mapDigest(codeMap(dir)), "the record's code digest is that of the changed code");
      assert.equal(recordOf(dir)?.faults?.sha256, faultsOf(dir), "and its faults digest one this run took");
      assert.notEqual(recordOf(dir)?.faults?.sha256, recordBefore?.faults?.sha256);
    } else {
      // Without a proof system the guard is Inconclusive: the record
      // keeps the code part it held before the command and loses its
      // model and faults parts (guards-76).
      assert.deepEqual(recordOf(dir), { code: recordBefore?.code, format: RECORD_FORMAT }, "the record's code part as before the command, and no model or faults part");
    }
    assert.equal(ran.lines.at(-1), PROVED ? "  Passes" : `  Does not pass — ${NOT_PROVED.join("; ")}`, ran.stdout);
    assert.deepEqual(ran.after, [], "no line after the count where nothing was revised");
    assert.equal(ran.code, PROVED ? 0 : 1, ran.stdout);
  });

  it("runs no agent without --revise or with --full, in place of the first run", async () => {
    const dir = await changedSinceRecord([SRC, NAMES]);
    const record = read(dir, RECORD);
    const agent = standIn("");
    // Without --revise, SPEX_AGENT naming the stand-in calls no agent
    // (guards-70).
    const plain = await spex(dir, ["verify"], { env: { SPEX_AGENT: agent.command } });
    assert.equal(block(plain.stdout)[3], NO_AGENT, plain.stdout);
    write(dir, RECORD, record);
    const full = await spex(dir, ["verify", "--full"], { env: { SPEX_AGENT: agent.command } });
    const fullLines = block(full.stdout);
    saysThenFour(fullLines, null);
    assert.equal(notes(agent).given.length, 0, "the stand-in never ran");
    if (!PROVED) {
      // Inconclusive without a proof system: the record keeps only the
      // code part it held (guards-76).
      const prior = JSON.parse(record) as { code?: unknown };
      assert.deepEqual(recordOf(dir), { code: prior.code, format: RECORD_FORMAT }, full.stdout);
      assert.equal(lineOf(fullLines, "  Result:"), "  Result: Inconclusive", full.stdout);
      assert.equal(full.code, 1, full.stdout);
    }
  });

  it("refuses --revise with --full, or with no agent in SPEX_AGENT, before any guard is checked", async () => {
    const dir = await changedSinceRecord([SRC, NAMES]);
    const agent = standIn("");
    const before = standing(dir);
    const usage = "Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]";
    const cases: [string[], string | null, string][] = [
      [["--revise"], null, "spex verify: --revise needs an agent — name its command in SPEX_AGENT"],
      [["--revise"], "", "spex verify: --revise needs an agent — name its command in SPEX_AGENT"],
      [["--revise"], " \t ", "spex verify: --revise needs an agent — name its command in SPEX_AGENT"],
      // With --full beside it, whatever SPEX_AGENT holds.
      [["--full", "--revise"], agent.command, "spex verify: --revise cannot be given with --full"],
      [["--revise", "--full"], null, "spex verify: --revise cannot be given with --full"],
    ];
    for (const [args, held, said] of cases) {
      const ran = await spex(dir, ["verify", ...args], { env: { SPEX_AGENT: held } });
      assert.equal(ran.stderr, `${said}\n${usage}\n`, `spex verify ${args.join(" ")} with SPEX_AGENT ${JSON.stringify(held)}`);
      assert.equal(ran.stdout, "", "nothing on standard output");
      assert.equal(ran.code, 1);
    }
    assert.equal(notes(agent).given.length, 0, "the stand-in never ran");
    assert.deepEqual(standing(dir), before, "no guard was checked: nothing changed");
  });

  it("runs no agent where the change revises the guard already", async () => {
    const dir = await changedSinceRecord([SRC, NAMES]);
    // Translation b is changed in the same commit as the code.
    write(dir, B, COMMENTED_B);
    git(dir, ["commit", "-q", "--amend", "-a", "--no-edit"]);
    const prior = recordOf(dir);
    const agent = standIn("");
    const ran = await withAgent(dir, [], agent);
    assert.equal(notes(agent).given.length, 0, "the stand-in did not run");
    saysThenFour(ran.lines, AGAIN);
    // Without a proof system, only the code part it held stays (guards-76).
    if (!PROVED) assert.deepEqual(recordOf(dir), { code: prior?.code, format: RECORD_FORMAT }, ran.stdout);
    assert.equal(ran.lines.at(-1), PROVED ? "  Passes" : `  Does not pass — ${NOT_PROVED.join("; ")}`, ran.stdout);
    assert.equal(ran.code, PROVED ? 0 : 1, ran.stdout);
  });

  it(
    "stops a command that never ends at the time limit, with the process it started",
    { skip: process.platform === "win32" },
    async () => {
      const dir = await changedSinceRecord([SRC], {}, { model: { [GUARD_FILE]: swap(GUARD_YAML, "limits: { seconds: 60 }", "limits: { seconds: 12 }") } });
      const record = read(dir, RECORD);
      const agent = standIn(`
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
appendFileSync(NOTES, JSON.stringify({ pids: [process.pid, child.pid] }) + "\\n");
await new Promise(() => setInterval(() => {}, 1000));
`);
      const ran = await withAgent(dir, [], agent);
      const lines = ran.lines;
      assert.deepEqual(lines.slice(3), [
        "  Brought in step: nothing revised.",
        "  Result: Inconclusive",
        "    the agent's command was stopped after 12 seconds",
        "  Does not pass — the result is Inconclusive",
      ], ran.stdout);
      assert.equal(ran.code, 1);
      assert.equal(read(dir, RECORD), record, "no check record written");
      // Neither the stand-in nor the process it started runs once
      // spex verify has ended.
      const noted = readFileSync(agent.notes, "utf8")
        .split("\n")
        .filter((line) => line.includes('"pids"'))
        .map((line) => (JSON.parse(line) as { pids: number[] }).pids);
      assert.equal(noted.length, 1, "the stand-in started its process");
      for (const pid of noted[0]) assert.ok(gone(pid), `process ${pid} runs no more`);
    },
  );
});
