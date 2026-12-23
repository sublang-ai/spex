// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-94), DR-243: what `spex verify` says on
 * standard error while it runs (guards-93), as lines and as the one
 * line it rewrites in a terminal.
 */

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BINDING_MJS, CLI, GUARD, MODULE, PROVED, block, project, scratch, spex, swap, tools, useFixture } from "./guards-fixture.test.js";
import { OTHER, SECOND, changedSinceRecord, notes, standIn, withAgent } from "./guards-agent-fixture.test.js";

useFixture();

const at = (step: string, guard = GUARD, of = "1 of 1"): string => `${guard} (${of}): ${step}`;
const READ = "reading the guard";
const TOOLS = "finding Java, TLC and the proof system";
const MODEL = "checking the model";
const TESTING = "testing the code";
const FAULT_STEP = "trying kept fault 1 of 1";
const PROOFS = PROVED ? ["checking the proofs, 1 of 2", "checking the proofs, 2 of 2"] : [];
const FIRST = [READ, TOOLS, MODEL, TESTING, FAULT_STEP, ...PROOFS];

/** Runs the words it is given in a terminal of its own, and prints
 * what they wrote there. */
const IN_TERMINAL = `import os, pty, sys
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[1], sys.argv[1:])
said = b""
while True:
    try:
        part = os.read(fd, 65536)
    except OSError:
        break
    if not part:
        break
    said += part
sys.stdout.buffer.write(said)
sys.stdout.flush()
status = os.waitpid(pid, 0)[1]
sys.exit(os.WEXITSTATUS(status) if os.WIFEXITED(status) else 1)
`;
const python = process.platform === "win32" ? "no pseudo-terminal on Windows" : spawnSync("python3", ["-c", "import pty"]).status === 0 ? false : "no python3 to make a terminal";

/** `spex verify` in `dir`, both its outputs one terminal. */
function inTerminal(dir: string, term: string, status = PROVED ? 0 : 1): string {
  const program = join(mkdtempSync(join(scratch, "terminal-")), "in_terminal.py");
  writeFileSync(program, IN_TERMINAL);
  const ran = spawnSync("python3", [program, process.execPath, CLI, "verify"], {
    cwd: dir,
    env: { ...process.env, SPEX_TLC_JAR: tools.jar, TERM: term },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(ran.status, status, `${ran.stdout}${ran.stderr}`);
  return ran.stdout.replaceAll("\r\n", "\n");
}

describe("what spex verify says while it runs (guards-94)", { concurrency: 2 }, () => {
  it("each step on a line as it begins; a run that reuses the record says only what it does", async () => {
    const dir = await project();
    const first = await spex(dir, ["verify"]);
    assert.equal(first.stderr, "", "nothing else on standard error");
    assert.deepEqual(first.progress, FIRST.map((step) => at(step)));
    assert.ok(!/[\x00-\x09\x0b-\x1f]/.test(first.progress.join("\n")), "no control character");
    if (!PROVED) return;
    const again = await spex(dir, ["verify"]);
    assert.deepEqual(again.progress, [READ, TOOLS, TESTING].map((step) => at(step)));
  });

  it("two guards are counted, and the tools found once", async () => {
    const dir = await project(SECOND);
    const ran = await spex(dir, ["verify"]);
    const guards = [OTHER, GUARD].sort();
    assert.equal(ran.progress[0], at(READ, guards[0], "1 of 2"));
    assert.ok(ran.progress.includes(at(READ, guards[1], "2 of 2")), ran.progress.join("\n"));
    assert.equal(ran.progress.filter((line) => line.endsWith(TOOLS)).length, 1);
  });

  it("an agent's command stands between two readings of the guard", async () => {
    const dir = await changedSinceRecord();
    const agent = standIn("");
    const ran = await withAgent(dir, [], agent);
    assert.equal(notes(agent).given.length, 1);
    assert.deepEqual(ran.progress.slice(0, 3), [READ, "the agent is bringing the guard in step", READ].map((step) => at(step)));
  });

  it("a reader of standard error that went away changes neither the report nor the status", async () => {
    const dir = await project();
    const read = await spex(await project(), ["verify"]);
    const child = spawn(process.execPath, [CLI, "verify"], { cwd: dir, env: { ...process.env, SPEX_TLC_JAR: tools.jar }, stdio: ["ignore", "pipe", "pipe"] });
    child.stderr.destroy();
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    const code = await new Promise((done) => child.on("close", done));
    assert.equal(code, read.code);
    assert.deepEqual(block(stdout), block(read.stdout));
  });

  it("in a terminal, one line is rewritten and taken away before the report", { skip: python }, async () => {
    const said = inTerminal(await project(), "xterm");
    const parts = said.split("\r\x1b[K");
    let from = 0;
    for (const step of FIRST) {
      const next = parts.findIndex((part, index) => index >= from && /^\S+ \(1 of 1\): (.*), \d+s$/.exec(part)?.[1] === step);
      assert.ok(next >= 0, `${step} after part ${from}: ${JSON.stringify(parts)}`);
      from = next + 1;
    }
    // Every line of the report stands alone, and the last thing written
    // is the report's own last line.
    const last = parts[parts.length - 1];
    assert.ok(last.startsWith(`\n${GUARD} — checks the rule`), JSON.stringify(last));
    assert.ok(last.endsWith("of 1 guards pass.\n"), JSON.stringify(last));
    assert.ok(!last.includes("\x1b"));
  });

  it("in a terminal, an interrupt takes the line away", { skip: python }, async () => {
    // The signal comes from inside the run, from an event that never
    // returns.
    const hanging = swap(
      BINDING_MJS,
      "    const granted = take(state.lock, who);",
      '    process.kill(process.ppid, "SIGINT");\n    await new Promise(() => {});\n    const granted = take(state.lock, who);',
    ).replace("  take(state, { who }) {", "  async take(state, { who }) {");
    const said = inTerminal(await project({ [MODULE]: hanging }), "xterm", 130);
    assert.match(said, /testing the code, \d+s\r\x1b\[K$/);
  });

  it("in a terminal that takes no control character, the steps are lines", { skip: python }, async () => {
    const said = inTerminal(await project(), "dumb");
    assert.ok(!said.includes("\x1b"), JSON.stringify(said));
    assert.deepEqual(said.split("\n").filter((line) => line.startsWith(`${GUARD} (`)), FIRST.map((step) => at(step)));
  });
});
