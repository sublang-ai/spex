// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-252: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts` with tests that start a
 * process of their own and end with status 0: one that waits for it,
 * one that does not, and, on Linux, one whose process starts a session
 * of its own, with the copy's temp folder in its environment and with
 * an empty environment. Each started process writes its number to the
 * file LEFT_PIDS names, outside the copy, so that the suite can see
 * whether it still runs once `spex verify` has ended.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { PROOFS_CAUSE, scratch, useFixture } from "./guards-fixture.test.js";
import { caughtAt, causes, keptFault, onCode, PROBES_CASES, probesVerified, resultLine, verdict } from "./guards-probes-fixture.test.js";

useFixture();

/** The fixture's counts with one more test that writes no record. */
const COUNTS = "    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps";
const ON_CODE = ["  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole", PROBES_CASES, COUNTS];
const LEFT = "    the tests left processes running when they ended";
const CAUGHT = caughtAt('"a second taker waits" (<pid>.jsonl, seq "1")');
const LINUX = process.platform === "linux";

/** What the started process runs: after the delay its second word
 * gives, a whole sequence of its own written into the folder its
 * first names. It first makes the file its third word names: the
 * process then runs this script, and no longer needs the file of it.
 * One that waits stays after its delay, whether or not the folder was
 * still there to write into, until it is stopped: the test that left
 * it, or Spex, stops it, however long the run took. It ends by itself
 * only after a quarter of an hour, longer than any test may run, so
 * that none outlives a suite that was itself stopped. */
const LATER = `const { appendFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const [folder, delay, up] = process.argv.slice(2);
writeFileSync(up, "");
setTimeout(() => {
  try {
    appendFileSync(join(folder, "late.jsonl"), '{"spex":"start","seq":"1","n":0}\\n{"spex":"end","seq":"1","n":1}\\n');
  } catch (error) {
    if (Number(delay) === 0) throw error;
  }
}, Number(delay));
if (Number(delay) > 0) setTimeout(() => {}, 900000);
`;

/** A test that starts `test/later.cjs` with the spawn options
 * `options`, and waits for it, which then writes at once, or leaves it
 * to write a minute later, once the process runs its script: the copy
 * that holds the script is removed when the tests end, and a process
 * that had not read it by then would end at once. */
function starter(options: string, wait: boolean): Record<string, string> {
  const test = `import { test } from "node:test";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";

test("starts a process", async () => {
  const up = \`\${process.env.LEFT_PIDS}.\${process.pid}.up\`;
  const child = spawn(process.execPath, [fileURLToPath(new URL("./later.cjs", import.meta.url)), process.env.SPEX_RECORDS, "${wait ? 0 : 60000}", up], { stdio: "ignore", ${options} });
  appendFileSync(process.env.LEFT_PIDS, \`\${child.pid}\\n\`);
  ${wait ? 'await once(child, "exit");' : "child.unref();\n  while (!existsSync(up)) await pause(10);"}
});
`;
  return { "test/left.test.mjs": test, "test/later.cjs": LATER };
}

/** Whether no process of this number runs any more; one ended and not
 * yet collected counts as gone. */
function gone(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return true;
  }
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.charAt(stat.lastIndexOf(") ") + 2) === "Z";
  } catch {
    return !existsSync("/proc/self/stat");
  }
}

/** The numbers of the processes the tests started, one for the
 * project's code and one for the kept fault's copy. */
function startedIn(file: string): number[] {
  const pids = readFileSync(file, "utf8").trim().split("\n").map(Number);
  assert.equal(pids.length, 2, "the test ran on the project's code and on the kept fault's copy");
  return pids;
}

let made = 0;

/** Verify lock-10 with the files of `change` added. */
async function withTest(change: Record<string, string>) {
  made += 1;
  const file = join(scratch, `left-pids-${made}`);
  const ran = await probesVerified(change, { env: { LEFT_PIDS: file } });
  return { ran, pids: startedIn(file) };
}

describe("spex verify: tests that start processes of their own", { concurrency: 3 }, () => {
  it("tests that wait for the process they start: judged by their records alone", async () => {
    const { ran, pids } = await withTest(starter("", true));
    // guards-53 — the waited process's sequence, written before it ended, is read.
    assert.deepEqual(onCode(ran.lines), [
      "  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole",
      PROBES_CASES,
      "    9 records in 4 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps",
    ], ran.stdout);
    assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
    assert.deepEqual(causes(ran.lines), PROOFS_CAUSE, "no cause names a process left running");
    assert.deepEqual(keptFault(ran.lines), CAUGHT);
    assert.ok(pids.every(gone));
  });

  it(
    "tests that end with status 0 and leave a process of their group running: Inconclusive, the process stopped, its later lines not read",
    { skip: process.platform === "win32" && "Windows cannot see a process left when the tests ended" },
    async () => {
      const { ran, pids } = await withTest(starter("", false));
      // guards-53 — status 0, every sequence whole, yet the left process makes it Inconclusive.
      assert.deepEqual(onCode(ran.lines), ON_CODE, ran.stdout);
      assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
      assert.deepEqual(causes(ran.lines), [LEFT, ...PROOFS_CAUSE]);
      // guards-24 — a forbidden record catches the fault all the same.
      assert.deepEqual(keptFault(ran.lines), CAUGHT);
      assert.equal(ran.lines.at(-1), verdict("Inconclusive"));
      assert.equal(ran.code, 1);
      // guards-12 — stopped once the tests ended.
      assert.ok(pids.every(gone), `the processes the tests left are stopped: ${pids.join(", ")}`);
    },
  );

  it(
    "on Linux, tests whose process starts a session of its own: found by the copy's folder in its environment, Inconclusive, the process stopped",
    { skip: !LINUX && "only on Linux is a process found once it has left the group" },
    async () => {
      const { ran, pids } = await withTest(starter("detached: true", false));
      assert.deepEqual(onCode(ran.lines), ON_CODE, ran.stdout);
      assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), "  Result: Inconclusive");
      assert.deepEqual(causes(ran.lines), [LEFT, ...PROOFS_CAUSE]);
      assert.deepEqual(keptFault(ran.lines), CAUGHT);
      assert.ok(pids.every(gone), `the processes the tests left are stopped: ${pids.join(", ")}`);
    },
  );

  it(
    "on Linux, the same process with an empty environment: not seen, so not stopped, and nothing said of it",
    { skip: !LINUX && "only on Linux is a process found once it has left the group" },
    async () => {
      const { ran, pids } = await withTest(starter("detached: true, env: {}", false));
      try {
        // guards-53 — what Spex cannot see takes no part in the result.
        assert.deepEqual(onCode(ran.lines), ON_CODE, ran.stdout);
        assert.equal(ran.lines.find((line) => line.startsWith("  Result:")), resultLine("Rule proved, code validated"));
        assert.deepEqual(causes(ran.lines), PROOFS_CAUSE);
        assert.ok(pids.every((pid) => !gone(pid)), "the processes still run");
      } finally {
        for (const pid of pids) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            // Gone already.
          }
        }
        while (!pids.every(gone)) await pause(20);
      }
    },
  );
});
