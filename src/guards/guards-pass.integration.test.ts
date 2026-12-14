// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-29), DR-243, DR-244 and DR-252: `spex verify`
 * on the fixture project of `guards-fixture.test.ts`, a guard that
 * passes and what passing takes. Where the run of the tests has no
 * proof system (`SPEX_TLAPM` unset), the same guard is Inconclusive for
 * want of one, and each scenario asserts that in place of a pass.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { TLC_PIN } from "./tlc.js";
import {
  AGREE,
  ASSUMES,
  B,
  BINDING_YAML,
  CASES_OK,
  CASES_ON_CODE,
  CODE,
  CODE_OK,
  DECLARATION,
  RECORDS_OK,
  FAULT_CAUGHT,
  FAULT_FILE,
  GETS,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  HEADING,
  LIMITS,
  MODEL_OK,
  NOT_PROVED,
  NOT_REPRODUCED,
  NOT_REPRODUCED_REASON,
  OTHER_FAULT,
  OTHER_FAULT_FILE,
  PROOFS_CAUSE,
  PROOFS_OK,
  PROOF_B_FILE,
  PROOF_NAMED,
  PROOF_VERSION,
  PROVED,
  RECORD_WRITTEN,
  REPRODUCED,
  SOLVERS,
  SPEC,
  SPEC_FILE,
  RESULT_OK,
  SPEX_VERSION,
  SRC,
  STATEMENT_SAID,
  TRANSLATION_B,
  WAITING_FAULT,
  WAITS,
  block,
  lineOf,
  project,
  spex,
  swap,
  tools,
  under,
  useFixture,
  verified,
  write,
} from "./guards-fixture.test.js";

useFixture();

describe("spex verify: the result Rule proved, code validated", { concurrency: 3 }, () => {
  it("an approved guard whose kept fault is caught passes with every line of its block, and is Inconclusive without a proof system", async () => {
    const ran = await verified();
    assert.equal(ran.stderr, "");
    assert.deepEqual(ran.lines.slice(0, 3), [
      `${GUARD} — checks the rule lock-3:`,
      "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
      "  refuse the taker and report the taker among those waiting, as [lock-4] orders them.",
    ]);
    assert.equal(STATEMENT_SAID.length > 100, true, "the statement is wrapped");
    // The check record is written where the run established a part of
    // it: without a proof system, it neither checked the proofs nor
    // passed, and writes none (guards-76).
    const written = PROVED ? [RECORD_WRITTEN] : [];
    assert.deepEqual(ran.lines.slice(3, 4 + written.length), ["  Approval: approved", ...written]);
    const lines = [...ran.lines.slice(0, 4), ...ran.lines.slice(4 + written.length)];
    assert.deepEqual(lines.slice(4, 7), [CASES_OK, AGREE, MODEL_OK]);
    assert.match(lines[7], /^ {4}TLC's own estimate of the chance it missed a state: \S+$/);
    // Without a proof system the proofs are not accepted: the code is tested all the same.
    const after = 8 + 5 + PROOFS_CAUSE.length + ASSUMES.length;
    assert.deepEqual(lines.slice(8, after), [PROOFS_OK, CODE_OK, CASES_ON_CODE, RECORDS_OK, RESULT_OK, ...PROOFS_CAUSE, ...ASSUMES]);
    assert.equal(
      lines[after],
      `    Spex ${SPEX_VERSION}, Node ${process.versions.node}, TLC ${TLC_PIN.version} (${tools.pinned ? "the pinned copy" : "not the pinned copy"}), ${PROOF_NAMED}, Java ${tools.javaVersion}`,
    );
    // The solvers the proof system names stand under the versions line, only where one was found.
    assert.deepEqual(lines.slice(after + 1, after + 1 + SOLVERS.length), SOLVERS);
    const rest = after + 1 + SOLVERS.length;
    assert.match(lines[rest], /^ {4}no Git revision, copied files sha256 [0-9a-f]{12}$/);
    assert.equal(lines[rest + 1], LIMITS);
    const verdict = PROVED ? "  Passes" : `  Does not pass — ${NOT_PROVED.join("; ")}`;
    // The forbidden case stands after the kept fault, reproduced by it in the module's sequence of it.
    assert.deepEqual(lines.slice(rest + 2), [...FAULT_CAUGHT, ...REPRODUCED, verdict]);
    assert.equal(ran.stdout, `${HEADING}\n\n${ran.lines.join("\n")}\n\n${PROVED ? 1 : 0} of 1 guards pass.\n`);
    assert.equal(ran.code, PROVED ? 0 : 1, PROVED ? "every guard passes: exit 0" : "an Inconclusive guard does not pass: exit 1");
  });

  it("a guard with one translation runs in full and does not pass, and a Git revision is named", async () => {
    const dir = await project({ [B]: null, [PROOF_B_FILE]: null });
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-qm", "one"]]) {
      execFileSync("git", args, { cwd: dir });
    }
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
    write(dir, SRC, `${CODE}\n`);
    const ran = await spex(dir, ["verify", GUARD]);
    const lines = block(ran.stdout);
    assert.equal(
      lineOf(lines, "  Cases"),
      "  Cases, without the code: the translation allows the 2 permitted cases and forbids the 1 forbidden case",
    );
    assert.equal(lineOf(lines, "  Translations"), "  Translations against each other: 1 translation, nothing to compare it with", ran.stdout);
    // It is checked and tested as any other guard, to its result.
    assert.equal(lineOf(lines, "  On the model:"), MODEL_OK);
    assert.equal(lineOf(lines, "  On the code:"), CODE_OK);
    assert.equal(
      lineOf(lines, "  Proofs:"),
      PROVED
        ? `  Proofs: accepted — the proof system ${PROOF_VERSION} proved, for any values, that the model keeps the rule`
        : PROOFS_OK,
    );
    assert.equal(lineOf(lines, "  Result:"), RESULT_OK, "the result does not rest on the number of translations");
    assert.match(lineOf(lines, "    revision"), new RegExp(`^ {4}revision ${commit} with changes, copied files sha256 [0-9a-f]{12}$`));
    assert.equal(lineOf(lines, "  Kept fault"), FAULT_CAUGHT[0]);
    assert.equal(
      lines.at(-1),
      `  Does not pass — ${["only one translation", ...NOT_PROVED].join("; ")}`,
      "one translation is compared with nothing",
    );
    assert.ok(ran.stdout.endsWith("\n0 of 1 guards pass.\n"));
    assert.equal(ran.code, 1, ran.stdout);
  });

  it("the Git revision counts a change where a link among the copied files leads", { skip: process.platform === "win32" }, async () => {
    // src/shared.mjs, among the declared files, is a tracked link to lib/shared.mjs, which is not.
    const dir = await project({ "lib/shared.mjs": "export const shared = 1;\n" });
    symlinkSync(join("..", "lib", "shared.mjs"), join(dir, "src", "shared.mjs"));
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-qm", "one"]]) {
      execFileSync("git", args, { cwd: dir });
    }
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
    const clean = await spex(dir, ["verify", GUARD]);
    assert.match(lineOf(block(clean.stdout), "    revision"), new RegExp(`^ {4}revision ${commit}, copied files sha256 [0-9a-f]{12}$`), clean.stdout);
    write(dir, "lib/shared.mjs", "export const shared = 2;\n");
    const changed = await spex(dir, ["verify", GUARD]);
    assert.match(
      lineOf(block(changed.stdout), "    revision"),
      new RegExp(`^ {4}revision ${commit} with changes, copied files sha256 [0-9a-f]{12}$`),
      changed.stdout,
    );
  });

  it("the Git revision counts a change of a link that stands above a declared path", { skip: process.platform === "win32" }, async () => {
    // alias/lock.mjs, among the declared files, is reached through alias, a tracked link to src;
    // same/ holds the same bytes, so the link can lead there with the copy unchanged.
    const declared = swap(BINDING_YAML, "  - src\n", "  - src\n  - alias/lock.mjs\n");
    const dir = await project({ [DECLARATION]: declared, "same/lock.mjs": CODE }, { approve: false });
    symlinkSync("src", join(dir, "alias"));
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-qm", "one"]]) {
      execFileSync("git", args, { cwd: dir });
    }
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
    const clean = await spex(dir, ["verify", GUARD]);
    const cleanLine = lineOf(block(clean.stdout), "    revision");
    assert.match(cleanLine, new RegExp(`^ {4}revision ${commit}, copied files sha256 [0-9a-f]{12}$`), clean.stdout);
    rmSync(join(dir, "alias"));
    symlinkSync("same", join(dir, "alias"));
    const changed = await spex(dir, ["verify", GUARD]);
    const changedLine = lineOf(block(changed.stdout), "    revision");
    assert.equal(changedLine, cleanLine.replace(`revision ${commit},`, `revision ${commit} with changes,`), "the copied bytes are the same");
    assert.equal(lineOf(block(changed.stdout), "  Result:"), RESULT_OK, "and the approval still holds");
  });

  it("the Git revision reads each declared path as the name of a file, never a pattern", async () => {
    // routes/[id].mjs is declared; routes/i.mjs, which [id] would match as a pattern, is tracked but not.
    const declared = swap(BINDING_YAML, "  - src\n", "  - src\n  - routes/[id].mjs\n");
    const dir = await project(
      { [DECLARATION]: declared, "routes/[id].mjs": "export const id = 1;\n", "routes/i.mjs": "export const i = 1;\n" },
      { approve: false },
    );
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, approved.stderr);
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-qm", "one"]]) {
      execFileSync("git", args, { cwd: dir });
    }
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
    const clean = await spex(dir, ["verify", GUARD]);
    assert.match(lineOf(block(clean.stdout), "    revision"), new RegExp(`^ {4}revision ${commit}, copied files sha256 [0-9a-f]{12}$`), clean.stdout);
    write(dir, "routes/i.mjs", "export const i = 2;\n");
    const other = await spex(dir, ["verify", GUARD]);
    assert.equal(lineOf(block(other.stdout), "    revision"), lineOf(block(clean.stdout), "    revision"), "a file the pattern would match is no copied file");
    write(dir, "routes/[id].mjs", "export const id = 2;\n");
    const changed = await spex(dir, ["verify", GUARD]);
    assert.match(
      lineOf(block(changed.stdout), "    revision"),
      new RegExp(`^ {4}revision ${commit} with changes, copied files sha256 [0-9a-f]{12}$`),
      changed.stdout,
    );
  });

  it("without an approval, with a changed input, without a kept fault or with one not caught it does not pass", async () => {
    const fresh = await verified({}, { approve: false });
    assert.deepEqual(under(fresh.lines, "  Approval:"), [`    The person reviewing the rule and cases can run spex approve ${GUARD} if they agree.`]);
    assert.equal(lineOf(fresh.lines, "  Approval:"), "  Approval: not approved — no approval record");
    assert.equal(lineOf(fresh.lines, "  Result:"), RESULT_OK, "the result does not rest on the approval");
    assert.equal(fresh.lines.at(-1), `  Does not pass — ${["not approved", ...NOT_PROVED].join("; ")}`);
    assert.equal(fresh.code, 1);

    const dir = await project();
    write(dir, B, `${TRANSLATION_B}\n\\* A note.\n`);
    write(dir, FAULT_FILE, null);
    write(dir, OTHER_FAULT_FILE, OTHER_FAULT);
    const changed = await spex(dir, ["verify"]);
    const lines = block(changed.stdout);
    assert.equal(lineOf(lines, "  Approval:"), "  Approval: approved", "[guards-14] no file is an input");
    assert.equal(
      lineOf(lines, "  Kept fault"),
      "  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 52 steps tested; 3 did not give the model's effect",
      "a difference from the model that the rule does not forbid catches no kept fault",
    );
    assert.equal(lineOf(lines, "  Forbidden case"), NOT_REPRODUCED, "nor reproduces the forbidden case");
    assert.equal(lines.at(-1), `  Does not pass — ${[...NOT_PROVED, "kept fault last-waiting not caught", NOT_REPRODUCED_REASON].join("; ")}`);

    // An edit to the text of the item the rule cites is a change a person approves.
    write(dir, SPEC_FILE, swap(SPEC, "who comes first among ann, bob and cy", "who comes first among ann, bob and cy, in that order"));
    const edited = await spex(dir, ["verify"]);
    assert.equal(lineOf(block(edited.stdout), "  Approval:"), "  Approval: not approved — changed: item lock-4", edited.stdout);

    const none = await verified({ [FAULT_FILE]: null });
    assert.equal(lineOf(none.lines, "  Forbidden case"), NOT_REPRODUCED);
    assert.deepEqual(under(none.lines, "  Forbidden case"), []);
    assert.equal(none.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, "no kept fault", NOT_REPRODUCED_REASON].join("; ")}`);
    assert.equal(none.code, 1);
  });
});

/** A kept fault that grants a take of a held lock only while another
 * user waits: a waiting user's take again, while the other waits, a
 * state the forbidden case does not reach. */
const WAITING_FAULT_FILE = `guards/${GUARD}/faults/grants-the-waiting.patch`;

describe("spex verify: each forbidden case reproduced by a kept fault (guards-71, guards-72)", { concurrency: 3 }, () => {
  it("a kept fault caught where the forbidden case does not reach reproduces nothing, and another one does", async () => {
    const alone = await verified({ [FAULT_FILE]: null, [WAITING_FAULT_FILE]: WAITING_FAULT });
    // Caught at a step of the model, after a shortest sequence, not in a case.
    assert.match(lineOf(alone.lines, "  Kept fault"), /^ {2}Kept fault grants-the-waiting: caught at step 4 of this sequence$/, alone.stdout);
    assert.equal(lineOf(alone.lines, "  Forbidden case"), NOT_REPRODUCED);
    assert.equal(lineOf(alone.lines, "  Result:"), RESULT_OK, "the result stays as it is");
    assert.equal(alone.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, NOT_REPRODUCED_REASON].join("; ")}`);
    assert.equal(alone.code, 1);

    const both = await verified({ [WAITING_FAULT_FILE]: WAITING_FAULT });
    assert.equal(lineOf(both.lines, "  Kept fault grants-the-waiting"), "  Kept fault grants-the-waiting: caught at step 4 of this sequence");
    assert.equal(lineOf(both.lines, "  Kept fault grants-twice"), FAULT_CAUGHT[0]);
    assert.deepEqual(both.lines.slice(both.lines.indexOf(REPRODUCED[0]), -1), REPRODUCED, "reproduced by the first alone");
    assert.equal(both.lines.at(-1), PROVED ? "  Passes" : `  Does not pass — ${NOT_PROVED.join("; ")}`);
    assert.equal(both.code, PROVED ? 0 : 1);
  });

  it("a stated field of the forbidden case's last step that the fault's copy gives otherwise keeps it from reproducing the case", async () => {
    const stated = swap(GUARD_YAML, "effect: { granted: true } }", "effect: { granted: true, holder: bob } }");
    const ran = await verified({ [GUARD_FILE]: stated });
    assert.equal(lineOf(ran.lines, "  Kept fault"), FAULT_CAUGHT[0], "the kept fault is caught all the same");
    assert.equal(lineOf(ran.lines, "  Forbidden case"), NOT_REPRODUCED);
    assert.equal(ran.lines.at(-1), `  Does not pass — ${[...NOT_PROVED, NOT_REPRODUCED_REASON].join("; ")}`);
  });

  it("with the forbidden case listed first, the kept fault is caught at its last step", async () => {
    const first = swap(
      swap(SPEC, `- forbidden — ${GETS}: the same two takes, ending with the lock granted;\n`, ""),
      `- permitted — ${WAITS}:`,
      `- forbidden — ${GETS}: ann takes the free lock and bob takes it, the lock granted to bob;\n- permitted — ${WAITS}:`,
    );
    const ran = await verified({ [SPEC_FILE]: first });
    const caught = `  Kept fault grants-twice: caught at step 2 of the forbidden case "${GETS}"`;
    // Printed as a violation is: its steps, the model's effect, the code's and the rule's word.
    assert.deepEqual(ran.lines.slice(ran.lines.indexOf(caught), ran.lines.indexOf(REPRODUCED[0])), [caught, ...FAULT_CAUGHT.slice(1)], ran.stdout);
    assert.deepEqual(ran.lines.slice(-3, -1), REPRODUCED);
  });
});
