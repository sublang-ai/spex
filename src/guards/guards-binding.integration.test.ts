// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-33), DR-244 and DR-252: `spex verify` on
 * variants of the fixture project of `guards-fixture.test.ts`, each
 * with one change to its binding: what leaves a test on the code
 * short of a result. A command stopped at the time limit is in
 * `guards-limits.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  BINDING_MJS,
  BINDING_YAML,
  CODE_OK,
  DECLARATION,
  GUARD,
  MODULE,
  NOT_PROVED,
  NOT_REPRODUCED,
  NOT_REPRODUCED_REASON,
  PROOFS_OK,
  REPRODUCED,
  SPEC,
  SPEC_FILE,
  block,
  lineOf,
  project,
  spex,
  swap,
  under,
  useFixture,
  verified,
  write,
  RECORD,
} from "./guards-fixture.test.js";

useFixture();

describe("spex verify: a binding that leaves the tests on the code short", { concurrency: 3 }, () => {
  it("a copied file that changes while the guard is checked: the kept fault's copy is not made, and the fault is not tried", async () => {
    const dir = await project();
    // The command each copy runs changes a file of the project itself, after the copy of the
    // project's code was made: the kept fault's copy would hold other files than that one held.
    const touch = `require("node:fs").appendFileSync(${JSON.stringify(join(dir, "src", "lock.mjs"))}, "\\n// changed\\n")`;
    write(dir, DECLARATION, `${BINDING_YAML}commands:\n  - ["node", "-e", ${JSON.stringify(touch)}]\n`);
    assert.equal((await spex(dir, ["approve", GUARD])).code, 0, "the guard is approved with its command");
    const ran = await spex(dir, ["verify"]);
    const lines = block(ran.stdout);
    assert.equal(lineOf(lines, "  On the code:"), CODE_OK, ran.stdout);
    assert.equal(
      lineOf(lines, "  Kept fault"),
      "  Kept fault grants-twice: not tried — the binding failed: the copy could not be made: the project's files changed while the guard was checked",
      "no result joins what two versions of the code did",
    );
    assert.equal(lines.at(-1), `  Does not pass — ${[...NOT_PROVED, "kept fault grants-twice not tried", NOT_REPRODUCED_REASON].join("; ")}`);
    assert.equal(ran.code, 1);
  });

  it("a copied file whose mode alone changes while the guard is checked: the kept fault is not tried", async () => {
    const dir = await project();
    // The bytes stay, so the digest of the copied files does: the kept fault's copy is held to
    // the modes of the copy of the code too, or a fault could be caught by a file that may now
    // be written.
    const lock = `require("node:fs").chmodSync(${JSON.stringify(join(dir, "src", "lock.mjs"))}, 0o444)`;
    write(dir, DECLARATION, `${BINDING_YAML}commands:\n  - ["node", "-e", ${JSON.stringify(lock)}]\n`);
    assert.equal((await spex(dir, ["approve", GUARD])).code, 0, "the guard is approved with its command");
    const ran = await spex(dir, ["verify"]);
    const lines = block(ran.stdout);
    assert.equal(lineOf(lines, "  On the code:"), CODE_OK, ran.stdout);
    assert.equal(
      lineOf(lines, "  Kept fault"),
      "  Kept fault grants-twice: not tried — the binding failed: the copy could not be made: the project's files changed while the guard was checked",
    );
    assert.equal(ran.code, 1);
  });

  it("an event function that throws is a failing binding, and what a copy showed before it stands", async () => {
    const throws = await verified({ [MODULE]: swap(BINDING_MJS, "    leave(state.lock);", '    if (state.lock.waiting.length === 2) throw new Error("the queue is full");\n    leave(state.lock);') });
    assert.equal(lineOf(throws.lines, "  Result:"), "  Result: Inconclusive", throws.stdout);
    assert.deepEqual(under(throws.lines, "  Result:")[0], "    a failing binding: leave threw: the queue is full");
    // guards-17 — a failed binding says nothing against the model.
    assert.equal(lineOf(throws.lines, "  Proofs:"), PROOFS_OK);
    assert.equal(lineOf(throws.lines, "  On the code:"), "  On the code: 0 of 52 steps tested", "the case caused third met it");
    assert.deepEqual(
      under(throws.lines, "  On the code:"),
      [
        "    1 of 2 permitted cases went as their steps state",
        // Each of the first two cases is the same two takes, each the model's; the rule
        // applies at bob's. The forbidden case's last step is judged as any record.
        "    4 records in 2 sequences: 4 matched, 0 not judged; the rule applied at 2; they reached 2 of the model's 52 steps",
      ],
      "the cases before the third were caused, and TLC judged their records",
    );
    assert.equal(lineOf(throws.lines, "  Kept fault"), "  Kept fault grants-twice: caught at step 2 of the permitted case \"a second taker waits\"", "what a copy showed before it failed stands");
    assert.deepEqual([lineOf(throws.lines, "  Forbidden case"), ...under(throws.lines, "  Forbidden case")], REPRODUCED, "the forbidden case was caused whole before the binding failed");
  });

  it("a binding that fails before any case is caused prints no line on the permitted cases", async () => {
    // Only a sequence caused to its end stands. With the four-step case first, the kept
    // fault's forbidden effect is given at its step 2 and the binding fails at its step 4.
    const entries = SPEC.slice(SPEC.indexOf("- permitted"));
    const [waits, gets, next] = [entries.indexOf("- permitted"), entries.indexOf("- forbidden"), entries.lastIndexOf("- permitted")];
    const reordered = `${entries.slice(next).trimEnd().replace(/\.$/, ";")}\n${entries.slice(waits, gets)}${entries.slice(gets, next).trimEnd().replace(/;$/, ".")}\n`;
    const early = await verified({
      [SPEC_FILE]: swap(SPEC, entries, reordered),
      [MODULE]: swap(BINDING_MJS, "    leave(state.lock);", '    throw new Error("no way out");'),
    });
    assert.deepEqual(under(early.lines, "  Result:")[0], "    a failing binding: leave threw: no way out", early.stdout);
    assert.equal(lineOf(early.lines, "  On the code:"), "  On the code: 0 of 52 steps tested");
    assert.deepEqual(under(early.lines, "  On the code:"), ["    0 records in 0 sequences: 0 matched, 0 not judged; the rule applied at 0; they reached 0 of the model's 52 steps"], "no case was caused, so nothing is said of how the cases went");
    assert.equal(lineOf(early.lines, "  Kept fault"), "  Kept fault grants-twice: not caught — the binding failed: leave threw: no way out");
    assert.equal(lineOf(early.lines, "  Forbidden case"), NOT_REPRODUCED, "the forbidden case comes after the case at which the fault's copy failed");
  });

  it("a cause names a path into the copy relative to the copy, so two runs print the same report", async () => {
    // The module imports a file that is not there: Node names both paths in full.
    const dir = await project({ [MODULE]: swap(BINDING_MJS, '"../../../src/lock.mjs"', '"../../../src/nope.mjs"') });
    const first = await spex(dir, ["verify"]);
    const lines = block(first.stdout);
    const cause = under(lines, "  Result:")[0];
    assert.ok(cause.startsWith("    a failing binding: binding.mjs does not load: "), first.stdout);
    assert.match(cause, /'src[\\/]nope\.mjs'/, "the file it did not find, from the copy");
    assert.match(cause, /guards[\\/]bindings[\\/]lock[\\/]binding\.mjs$/, "and the module that asked for it");
    assert.ok(!first.stdout.includes("spex-guard-"), `no line names the copy's fresh folder: ${first.stdout}`);
    assert.equal(lineOf(lines, "  On the code:"), "  On the code: 0 of 52 steps tested");
    assert.deepEqual(under(lines, "  On the code:"), ["    0 records in 0 sequences: 0 matched, 0 not judged; the rule applied at 0; they reached 0 of the model's 52 steps"], "the binding failed before any event");
    assert.equal(lineOf(lines, "  Kept fault"), `  Kept fault grants-twice: not caught — the binding failed: ${cause.slice("    a failing binding: ".length)}`);
    // Each run starts with no check record, so that every step runs (guards-29).
    write(dir, RECORD, null);
    const second = await spex(dir, ["verify"]);
    assert.equal(second.stdout, first.stdout, "the same inputs give the same report");
  });

  it("an effect out of its declared type is a failing binding naming the event, the field, the type and the value", async () => {
    const undeclared = await verified({ [MODULE]: swap(BINDING_MJS, "queue: state.lock.waiting.length }", "queue: state.lock.waiting.length + 7 }") });
    assert.deepEqual(under(undeclared.lines, "  Result:")[0], "    a failing binding: leave returned what is not its declared effect: queue: expected 0..2, found 8");
  });

  it("a sequence that gives another effect when caused again is told with both effects, and TLC finds the other effect", async () => {
    // From its thirtieth start on, the binding reports the first take otherwise.
    const drifting = swap(
      swap(BINDING_MJS, "export function start() {", "let starts = 0;\n\nexport function start() {\n  starts += 1;"),
      "    return { granted, holder: state.lock.holder, waiting: [...state.lock.waiting].reverse() };",
      "    const all = starts >= 30 && state.lock.waiting.length === 0 ? [who] : [...state.lock.waiting].reverse();\n    return { granted, holder: state.lock.holder, waiting: all };",
    );
    const again = await verified({ [MODULE]: drifting });
    // TLC walks every record: the first take that is not the model's is a difference.
    assert.equal(lineOf(again.lines, "  Result:"), "  Result: Code differs from the model", again.stdout);
    assert.match(lineOf(again.lines, "    Code differs from the model"), /^ {4}Code differs from the model — found at step 1 of this sequence$/);
    const cause = under(again.lines, "  Result:");
    assert.equal(cause[0], "    a sequence did not repeat: caused again, its last step gave another effect");
    assert.match(cause[1], /^ {6}1\. take who=(ann|bob|cy)$/);
    assert.match(cause[2], /^ {9}first {2}granted=true holder=(ann|bob|cy) waiting=\{\}$/);
    assert.match(cause[3], /^ {9}again {2}granted=true holder=(ann|bob|cy) waiting=\{(ann|bob|cy)\}$/);
  });

  it("a project file loaded from outside the copy is named, and a command that fails is a failing binding", async () => {
    const dir = await project();
    write(dir, MODULE, swap(BINDING_MJS, '"../../../src/lock.mjs"', JSON.stringify(pathToFileURL(join(dir, "src", "lock.mjs")).href)));
    const outside = await spex(dir, ["verify"]);
    assert.deepEqual(under(block(outside.stdout), "  Result:")[0], "    a project file loaded from outside the copy: src/lock.mjs");

    const failing = await verified({ [DECLARATION]: `${BINDING_YAML}commands:\n  - [node, -e, "console.error('no build'); process.exit(3)"]\n` });
    assert.deepEqual(under(failing.lines, "  Result:")[0], "    a failing binding: command 1 (node -e console.error('no build'); process.exit(3)) ended with status 3: no build");
    assert.equal(lineOf(failing.lines, "  On the code:"), "  On the code: not validated", "the copy's process never started");
  });
});
