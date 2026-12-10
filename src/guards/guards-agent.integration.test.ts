// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-68), DR-258: `spex verify --since HEAD~1`
 * with `SPEX_AGENT` naming a stand-in, on the fixture committed to a
 * Git repository with a comment added to two files of the lock's code
 * since the base: when the agent's command runs, what it is given, and
 * what a command that revises nothing, or never ends, comes to.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { B, GUARD_FILE, GUARD_YAML, SRC, git, gone, swap, write, useFixture } from "./guards-fixture.test.js";
import { AGAIN, NO_AGENT, asUnchanged, fourLines, saysThenFour } from "./guards-since-fixture.test.js";
import { COMMENTED_B, NAMES, changedSinceBase, notes, prompt, standIn, standing, withAgent } from "./guards-agent-fixture.test.js";

useFixture();

describe("spex verify --since with an agent that brings the guard in step (guards-68)", { concurrency: 2 }, () => {
  it("runs the agent's command once, at the root, with the prompt, and a command that revises nothing changes nothing", async () => {
    const dir = await changedSinceBase([SRC, NAMES]);
    const agent = standIn("");
    const before = standing(dir);
    const ran = await withAgent(dir, ["--since", "HEAD~1"], agent);
    // Spex itself wrote nothing, staged nothing and committed nothing,
    // before the agent ran or after it.
    assert.deepEqual(standing(dir), before, "the project, HEAD, git status --porcelain and the index are as before the run");
    const { given } = notes(agent);
    assert.equal(given.length, 1, "the stand-in ran once");
    assert.deepEqual(given[0].words, [agent.program], "with the words of SPEX_AGENT after the program");
    assert.equal(given[0].cwd, dir, "at the root");
    assert.equal(given[0].input, prompt([SRC, NAMES]), "reading the prompt, the paths sorted");
    assert.ok(given[0].input.endsWith("Commit what you revise.\n"));
    assert.equal(ran.lines[3], "  Brought in step: nothing revised.", ran.stdout);
    assert.equal(ran.lines[4], "  Approval: approved", ran.stdout);
    fourLines(ran.lines);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.deepEqual(ran.after, [], "no line after the count where nothing was revised");
    assert.equal(ran.code, 0, ran.stdout);
  });

  it("runs no agent with --since HEAD, with SPEX_AGENT empty, or without --since", async () => {
    const dir = await changedSinceBase([SRC, NAMES]);
    const agent = standIn("");
    const unchanged = await withAgent(dir, ["--since", "HEAD"], agent);
    asUnchanged(unchanged.lines, "HEAD");
    const empty = await withAgent(dir, ["--since", "HEAD~1"], "");
    saysThenFour(empty.lines, NO_AGENT);
    const plain = await withAgent(dir, [], agent);
    saysThenFour(plain.lines, null);
    assert.equal(notes(agent).given.length, 0, "the stand-in never ran");
  });

  it("runs no agent where the change revises the guard already", async () => {
    const dir = await changedSinceBase([SRC, NAMES]);
    // Translation b is changed in the same commit as the code.
    write(dir, B, COMMENTED_B);
    git(dir, ["commit", "-q", "--amend", "-a", "--no-edit"]);
    const agent = standIn("");
    const ran = await withAgent(dir, ["--since", "HEAD~1"], agent);
    assert.equal(notes(agent).given.length, 0, "the stand-in did not run");
    saysThenFour(ran.lines, AGAIN);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
  });

  it(
    "stops a command that never ends at the time limit, with the process it started",
    { skip: process.platform === "win32" },
    async () => {
      const dir = await changedSinceBase([SRC], { [GUARD_FILE]: swap(GUARD_YAML, "limits: { seconds: 60 }", "limits: { seconds: 12 }") });
      const agent = standIn(`
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
appendFileSync(NOTES, JSON.stringify({ pids: [process.pid, child.pid] }) + "\\n");
await new Promise(() => setInterval(() => {}, 1000));
`);
      const ran = await withAgent(dir, ["--since", "HEAD~1"], agent);
      const lines = ran.lines;
      assert.deepEqual(lines.slice(3), [
        "  Brought in step: nothing revised.",
        "  Result: Inconclusive",
        "    the agent's command was stopped after 12 seconds",
        "  Does not pass — the result is Inconclusive",
      ], ran.stdout);
      assert.equal(ran.code, 1);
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
