// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-96), DR-243: the short report of `spex verify`
 * (guards-95): where it is printed, and which lines of the whole report
 * it keeps for each outcome.
 */

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  CODE,
  B,
  BINDING_YAML,
  CODE_OK,
  DECLARATION,
  FAULT_FILE,
  GETS,
  GUARD,
  GUARD_FILE,
  NOT_REPRODUCED,
  OTHER_FAULT,
  OTHER_FAULT_FILE,
  PASSED,
  PROVED,
  RECORD_WRITTEN,
  SRC,
  STATEMENT_SAID,
  TRANSLATION_B,
  WAITING_FAULT,
  block,
  project,
  scratch,
  spex,
  swap,
  tools,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { OTHER, SECOND, changedSinceRecord, standIn, withAgent } from "./guards-agent-fixture.test.js";
import { NO_AGENT } from "./guards-record-fixture.test.js";

useFixture();

const SHORT = { env: { SPEX_REPORT: "short" } };
/** Standard output taken for a terminal, on every system. */
const TERMINAL = ["--import", "data:text/javascript,process.stdout.isTTY=true"];
const TITLE = `${GUARD} — checks the rule lock-3:`;
const SAID = "Short report: set SPEX_REPORT=all to print every line and what each result assumes.";
const GUIDE = "What each result means: https://github.com/sublang-ai/spex/blob/main/docs/guards.md#results";
const MODEL_REUSED = "  Not run again: the model check and the proofs, as the check record holds them.";
const FAULTS_REUSED = "  Not run again: the kept faults, as the check record holds them.";

/** The lines after the last block. */
function closing(stdout: string): string[] {
  const lines = stdout.trimEnd().split("\n");
  return lines.slice(lines.lastIndexOf("") + 1);
}

/** The lines of a block on the kept faults and the forbidden cases. */
function trials(lines: string[]): string[] {
  return lines.filter((line) => /^ {2}(Kept fault|Forbidden case) /.test(line));
}

/** The line of `lines` that starts with `start`, and those under it. */
function from(lines: string[], start: string): string[] {
  const at = lines.findIndex((line) => line.startsWith(start));
  assert.ok(at >= 0, `no line starts with ${JSON.stringify(start)}:\n${lines.join("\n")}`);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((line) => !line.startsWith("    "));
  return [lines[at], ...rest.slice(0, end < 0 ? rest.length : end)];
}

/** A short block without the versions, which stand in it where the suite
 * runs with a jar that is not the pinned copy. */
function versionless(lines: string[]): string[] {
  return tools.pinned ? lines : lines.filter((line) => !line.startsWith("    Spex "));
}

/** A project's whole and short blocks, every step run for both, after
 * checking that the short one holds lines of the whole one, unchanged
 * and in their order, and exits alike. */
async function both(dir: string): Promise<{ whole: string[]; short: string[]; stdout: string }> {
  // With --full too, so that the check record is settled: of the two
  // runs compared, neither writes it, and the lines on it are the same.
  await spex(dir, ["verify", "--full"]);
  const [first, second] = await Promise.all([spex(dir, ["verify", "--full"]), spex(dir, ["verify", "--full"], SHORT)]);
  const whole = block(first.stdout);
  const short = block(second.stdout);
  let next = 0;
  for (const line of short) {
    const at = whole.indexOf(line, next);
    assert.ok(at >= 0, `${JSON.stringify(line)} is no line of the whole block after line ${next}:\n${first.stdout}`);
    next = at + 1;
  }
  assert.equal(second.code, first.code);
  assert.equal(short.at(-1), whole.at(-1));
  assert.ok(!short.some((line) => /assumes:|^ {4}(limits:|its solvers:|revision |no Git revision)/.test(line)), second.stdout);
  return { whole, short, stdout: second.stdout };
}

describe("the short report of spex verify (guards-96)", { concurrency: 2 }, () => {
  it("is printed at a terminal or where SPEX_REPORT is short, and a pipe or SPEX_REPORT=all has the whole", async () => {
    const dir = await project();
    const first = await spex(dir, ["verify"], { node: TERMINAL });
    const piped = await spex(dir, ["verify"]);
    const [terminal, asked, all, other] = await Promise.all([
      spex(dir, ["verify"], { node: TERMINAL }),
      spex(dir, ["verify"], SHORT),
      spex(dir, ["verify"], { node: TERMINAL, env: { SPEX_REPORT: "all" } }),
      spex(dir, ["verify"], { env: { SPEX_REPORT: "brief" } }),
    ]);
    assert.equal(all.stdout, piped.stdout);
    assert.equal(other.stdout, piped.stdout, "another value is none");
    assert.equal(asked.stdout, terminal.stdout);
    assert.ok(!piped.stdout.includes(SAID));
    if (!PROVED) return;
    assert.deepEqual(versionless(block(first.stdout)), [TITLE, RECORD_WRITTEN, PASSED, "  Passes"], first.stdout);
    assert.deepEqual(versionless(block(terminal.stdout)), [TITLE, MODEL_REUSED, PASSED, FAULTS_REUSED, "  Passes"], terminal.stdout);
    assert.deepEqual(closing(terminal.stdout), [SAID, "1 of 1 guards pass."]);
  });

  it("a guard not approved says so and who can approve it", async () => {
    const dir = await project({}, { approve: false });
    const { short, stdout } = await both(dir);
    assert.ok(short.includes("  Approval: not approved — no approval record"), stdout);
    assert.ok(short.includes(`    The person reviewing the rule and cases can run spex approve ${GUARD} if they agree.`), stdout);
    assert.deepEqual(closing(stdout), [SAID, GUIDE, "0 of 1 guards pass."]);
  });

  it("a rule violated on the code shows the rule, the sequence and the case the code does", async () => {
    const dir = await project({ [SRC]: swap(CODE, "  if (lock.holder === null) {", "  if (true) {") });
    const { whole, short, stdout } = await both(dir);
    assert.equal(short.slice(1, 3).map((line) => line.trim()).join(" "), STATEMENT_SAID, stdout);
    assert.ok(short.includes("  Result: Violated on the code"), stdout);
    const sequence = from(short, "  On the code:");
    assert.deepEqual(sequence, from(whole, "  On the code:"), "the sequence is whole");
    assert.ok(sequence.some((line) => line.startsWith("    Violated on the code — found at step ")), stdout);
    assert.ok(sequence.some((line) => /^ +1\. /.test(line)), stdout);
    assert.ok(sequence.some((line) => line.includes("the model gives")) && sequence.some((line) => line.includes("the code gave")), stdout);
    assert.ok(sequence.some((line) => line.trim() === "forbidden by the rule"), stdout);
    const done = `  Forbidden case "${GETS}": the code as it stands does this`;
    assert.deepEqual(from(short, done), from(whole, done), "with the sequence that shows it");
  });

  it("a kept fault not caught is shown, and where a forbidden case is not reproduced, each fault caught with its sequence", async () => {
    const missed = await both(await project({ [OTHER_FAULT_FILE]: OTHER_FAULT }));
    assert.deepEqual(
      trials(missed.short),
      ["  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 52 steps tested; 3 did not give the model's effect"],
      missed.stdout,
    );
    assert.equal(missed.short.includes(CODE_OK), !PROVED, "what the code did is said only where the result is another");

    const alone = await both(await project({ [FAULT_FILE]: null, [`guards/${GUARD}/faults/grants-the-waiting.patch`]: WAITING_FAULT }));
    const caught = "  Kept fault grants-the-waiting: caught at step 4 of this sequence";
    assert.deepEqual(trials(alone.short), [caught, NOT_REPRODUCED], alone.stdout);
    assert.deepEqual(from(alone.short, caught), from(alone.whole, caught));
    assert.ok(from(alone.short, caught).some((line) => /^ +4\. /.test(line)), alone.stdout);
  });

  it("a kept fault not tried while another was is shown", async () => {
    const dir = await project({ [OTHER_FAULT_FILE]: OTHER_FAULT });
    // The command each copy runs changes the project's own code on the
    // copy with the first kept fault: the second one's cannot be made.
    const count = JSON.stringify(join(scratch, "short-copies"));
    const touch = `const fs = require("node:fs"); fs.appendFileSync(${count}, "x"); if (fs.readFileSync(${count}, "utf8") === "xx") fs.appendFileSync(${JSON.stringify(join(dir, SRC))}, "\\n// changed\\n")`;
    write(dir, DECLARATION, `${BINDING_YAML}commands:\n  - ["node", "-e", ${JSON.stringify(touch)}]\n`);
    assert.equal((await spex(dir, ["approve", GUARD])).code, 0);
    const ran = await spex(dir, ["verify"], SHORT);
    const shown = trials(block(ran.stdout));
    assert.equal(shown.length, 1, ran.stdout);
    assert.match(shown[0], /^ {2}Kept fault last-waiting: not tried — the binding failed: the copy could not be made: /);
  });

  it("where no kept fault is tried, no line stands for each of them or for a forbidden case", async () => {
    const none = await both(await project({ [FAULT_FILE]: null }));
    assert.deepEqual(trials(none.whole), [NOT_REPRODUCED]);
    assert.deepEqual(trials(none.short), [], none.stdout);
    assert.match(none.short.at(-1) ?? "", /no kept fault; forbidden case ".*" reproduced by no kept fault$/);

    // b's rule allows the lock to change hands: a case fails without
    // the code, so the code is not run and the fault is not tried.
    const loose = swap(TRANSLATION_B, "~f.granted /\\ f.holder = Holder(s) /\\ e.who \\in f.waiting", "f.granted \\/ ~f.granted");
    const untried = await both(await project({ [B]: loose }));
    assert.equal(trials(untried.whole).length, 2, untried.stdout);
    assert.match(trials(untried.whole)[0], /^ {2}Kept fault grants-twice: not tried — /);
    assert.deepEqual(trials(untried.short), [], untried.stdout);
    assert.deepEqual(from(untried.short, "  Cases, without the code:"), from(untried.whole, "  Cases, without the code:"));
    assert.deepEqual(versionless(from(untried.short, "  Result:")), [
      "  Result: Inconclusive",
      "    the check of cases without the code failed",
      "    the translations differ",
    ]);
  });

  it("the lines on bringing a guard in step stand where they tell why it does not pass", async () => {
    // The kept fault's patch no longer applies to the changed code.
    const edit = (text: string): string => swap(text, "  return false;", "  return (false);");
    const moved = await changedSinceRecord([SRC], {}, { edit });
    const plain = await spex(moved, ["verify"], SHORT);
    assert.ok(block(plain.stdout).includes(NO_AGENT), plain.stdout);
    assert.match(trials(block(plain.stdout))[0], /^ {2}Kept fault grants-twice: not caught — the patch does not apply: /);

    // Its one kept fault is caught and does not reproduce the case.
    const beside = await changedSinceRecord([SRC], {}, { base: (dir) => write(dir, FAULT_FILE, WAITING_FAULT) });
    const missing = await spex(beside, ["verify"], SHORT);
    assert.ok(block(missing.stdout).includes(NO_AGENT), missing.stdout);
    assert.deepEqual(trials(block(missing.stdout)), ["  Kept fault grants-twice: caught at step 4 of this sequence", NOT_REPRODUCED], missing.stdout);

    const [idle, adds, fine, unasked] = await Promise.all(
      [{ edit }, {}, {}, {}].map((options) => changedSinceRecord([SRC], {}, options)),
    );
    const nothing = await withAgent(idle, [], standIn(""), SHORT.env);
    assert.ok(nothing.lines.includes("  Brought in step: nothing revised."), nothing.stdout);
    const agent = standIn(`write(${JSON.stringify(OTHER_FAULT_FILE)}, ${JSON.stringify(OTHER_FAULT)}); commit([${JSON.stringify(OTHER_FAULT_FILE)}], "a kept fault");`);
    const revised = await withAgent(adds, [], agent, SHORT.env);
    assert.deepEqual(from(revised.lines, "  Revised by the agent:"), ["  Revised by the agent:", `    ${OTHER_FAULT_FILE}`], revised.stdout);

    if (!PROVED) return;
    const passing = await withAgent(fine, [], standIn(""), SHORT.env);
    // Every step runs after an agent's command.
    assert.deepEqual(versionless(passing.lines), [TITLE, RECORD_WRITTEN, PASSED, "  Passes"], passing.stdout);
    const alike = await spex(unasked, ["verify"], SHORT);
    assert.deepEqual(versionless(block(alike.stdout)), [TITLE, RECORD_WRITTEN, MODEL_REUSED, PASSED, "  Passes"], alike.stdout);
  });

  it("the versions stand where TLC is not the pinned copy", async () => {
    // The same jar with a comment of one byte at its end.
    const jar = readFileSync(tools.jar);
    assert.equal(jar.readUInt16LE(jar.length - 2), 0, "the jar has no comment");
    jar.writeUInt16LE(1, jar.length - 2);
    const other = join(scratch, "commented.jar");
    writeFileSync(other, Buffer.concat([jar, Buffer.from(" ")]));
    const ran = await spex(await project(), ["verify"], { env: { ...SHORT.env, SPEX_TLC_JAR: other } });
    const versions = block(ran.stdout).filter((line) => line.startsWith("    Spex "));
    assert.equal(versions.length, 1, ran.stdout);
    assert.ok(versions[0].includes("(not the pinned copy)"), versions[0]);
  });

  it("with several guards, both reports name those that do not pass, and a block that cannot be checked is whole", async () => {
    const dir = await project({ ...SECOND });
    write(dir, GUARD_FILE, "format: 1\n");
    const [whole, short] = [await spex(dir, ["verify"]), await spex(dir, ["verify"], SHORT)];
    // The second guard was never approved.
    assert.deepEqual(closing(whole.stdout), [`Do not pass: ${[OTHER, GUARD].sort().join(", ")}`, "0 of 2 guards pass."]);
    assert.deepEqual(closing(short.stdout), [SAID, GUIDE, ...closing(whole.stdout)]);
    assert.deepEqual(block(short.stdout), block(whole.stdout));
    const one = await spex(dir, ["verify", GUARD], SHORT);
    assert.deepEqual(closing(one.stdout), [GUIDE, "0 of 1 guards pass."], "nothing was left out");
  });
});
