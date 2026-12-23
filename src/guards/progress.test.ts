// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Progress, elapsed, fitted } from "./progress.js";

/** A progress writing to a list, its clock moved by hand. */
function made(live: boolean, columns?: number): { said: string[]; progress: Progress; clock: { at: number } } {
  const said: string[] = [];
  const clock = { at: 0 };
  const progress = new Progress({ write: (text) => said.push(text), columns }, live, 3, () => clock.at);
  return { said, progress, clock };
}

describe("what spex verify says while it runs", () => {
  it("says each step once on a line of its own, and the tools once in a run", () => {
    const { said, progress } = made(false);
    progress.on("lock-9", 1);
    progress.say({ kind: "read" });
    progress.say({ kind: "tools" });
    progress.say({ kind: "code" });
    progress.say({ kind: "code" });
    progress.say({ kind: "fault", at: 1, of: 2 });
    progress.clear();
    progress.on("gate-2", 2);
    progress.say({ kind: "tools" });
    progress.say({ kind: "proofs", at: 2, of: 2 });
    progress.end();
    assert.deepEqual(said, [
      "lock-9 (1 of 3): reading the guard\n",
      "lock-9 (1 of 3): finding Java, TLC and the proof system\n",
      "lock-9 (1 of 3): testing the code\n",
      "lock-9 (1 of 3): trying kept fault 1 of 2\n",
      "gate-2 (2 of 3): checking the proofs, 2 of 2\n",
    ]);
  });

  it("rewrites one line with the step's time, and takes it away until the next step", () => {
    const { said, progress, clock } = made(true, 40);
    progress.on("lock-9", 1);
    progress.say({ kind: "model" });
    clock.at = 72_400;
    progress.draw();
    progress.clear();
    progress.draw();
    progress.clear();
    progress.end();
    assert.deepEqual(said, [
      "\r\x1b[Klock-9 (1 of 3): checking the model, 0s",
      "\r\x1b[Klock-9 (1 of 3): checking the model, 1m",
      "\r\x1b[K",
    ]);
  });

  it("gives a time in seconds, then in minutes and seconds", () => {
    assert.deepEqual([999, 45_000, 72_000, 903_000].map(elapsed), ["0s", "45s", "1m 12s", "15m 03s"]);
  });

  it("cuts a line one column short of the width, 80 where there is none", () => {
    assert.equal(fitted("abcdef", 4), "abc");
    assert.equal(fitted("锁锁锁", 6), "锁锁");
    assert.equal(fitted("x".repeat(100), 0).length, 79);
    assert.equal(fitted("x".repeat(100), undefined).length, 79);
  });
});
