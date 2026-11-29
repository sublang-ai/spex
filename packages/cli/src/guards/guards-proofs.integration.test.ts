// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-243, DR-244 and DR-252: `spex verify` on
 * variants of the fixture project of `guards-fixture.test.ts`, each
 * with one change to a proof file or to the proof system: when the
 * proofs are accepted, and the first reason they are not.
 * guards-48
 *
 * The proofs are checked by the proof system `SPEX_TLAPM` names for
 * the run of the tests. Where it names none, every scenario asserts
 * the proofs not accepted for want of a proof system in place of the
 * reason it is about, and nothing is downloaded.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { solversOf } from "./tlapm.js";
import {
  CODE_OK,
  CASES_ON_CODE,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  NO_PROOF_SYSTEM,
  PASSED,
  PROOFS,
  PROOFS_OK,
  PROOF_A,
  PROOF_A_FILE,
  PROOF_B,
  PROOF_B_FILE,
  PROVED,
  RESULT_OK,
  SOLVERS,
  cannot,
  lineOf,
  project,
  scratch,
  spex,
  swap,
  under,
  useFixture,
  verified,
  withinLimit,
  write,
  block,
  type Change,
} from "./guards-fixture.test.js";

useFixture();

/** What a run shows where the proofs are not accepted for `reason`:
 * the proofs line, the code tested all the same, the result
 * Inconclusive with the reason under it and no sequence, and the
 * guard not passing. Without a proof system the reason is that one. */
async function notAccepted(change: Change, reason: string): Promise<void> {
  const ran = await verified(change);
  const said = PROVED ? reason : NO_PROOF_SYSTEM;
  assert.equal(lineOf(ran.lines, "  Proofs:"), `  Proofs: not accepted — ${said}`, ran.stdout);
  assert.deepEqual(under(ran.lines, "  Proofs:"), [], "a proof that is not accepted prints no sequence");
  assert.equal(lineOf(ran.lines, "  On the code:"), CODE_OK, "the code is tested all the same");
  assert.equal(lineOf(ran.lines, "    the 2 permitted"), CASES_ON_CODE);
  assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
  assert.equal(under(ran.lines, "  Result:")[0], `    the proofs were not accepted: ${said}`);
  assert.equal(ran.lines.at(-1), "  Does not pass — the result is Inconclusive");
  assert.equal(ran.code, 1);
}

/** The fixture's proofs of a, with one more line after its EXTENDS. */
function withLine(line: string): string {
  return swap(PROOF_A, "EXTENDS SpexStatements_a, TLAPS\n", `EXTENDS SpexStatements_a, TLAPS\n${line}\n`);
}

/** What a proof file holds only, as a reason says it. */
const ONE_MODULE = "the word MODULE stands once in the file, in its line ---- MODULE a_proofs ----, after blank lines and \\* comment lines alone";
const HOLDS_ONLY = "a proof file holds only definitions of new names, and theorems and lemmas with their proofs";

describe("spex verify: the proofs of a guard's translations", { concurrency: 3 }, () => {
  it("proofs the proof system accepts give Model proved, code tested, and a proof file is no approval input", async () => {
    const ran = await verified();
    assert.equal(lineOf(ran.lines, "  Proofs:"), PROOFS_OK, ran.stdout);
    assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
    if (PROVED) assert.equal(RESULT_OK, PASSED);
    // A changed proof file leaves the approval as it stands: every run checks it again.
    const dir = await project();
    write(dir, PROOF_A_FILE, swap(PROOF_A, "\\* The rule holds", "\\* Here, the rule holds"));
    const changed = await spex(dir, ["verify"]);
    const lines = block(changed.stdout);
    assert.equal(lineOf(lines, "  Approval:"), "  Approval: approved");
    assert.equal(lineOf(lines, "  Proofs:"), PROOFS_OK);
  });

  it("the solvers the proof system names stand under the versions line, and no such line without a proof system", async () => {
    const ran = await verified();
    const at = ran.lines.findIndex((line) => line.startsWith("    Spex "));
    assert.ok(at > 0, ran.stdout);
    if (PROVED) {
      // As tlapm --config names them, each with its version.
      const config = execFileSync(process.env.SPEX_TLAPM ?? "", ["--config"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const named = solversOf(config);
      assert.deepEqual(SOLVERS, [`    its solvers: ${named.length === 0 ? "it names none" : named.join(", ")}`]);
      assert.equal(ran.lines[at + 1], SOLVERS[0], ran.stdout);
    }
    const none = await verified({}, { env: { SPEX_TLAPM: null } });
    const versions = none.lines.findIndex((line) => line.startsWith("    Spex "));
    assert.ok(none.lines[versions].includes(", no proof system, Java "), none.stdout);
    assert.ok(!none.lines.some((line) => line.startsWith("    its solvers:")), "no solvers line without a proof system");
    assert.match(none.lines[versions + 1], /^ {4}no Git revision, copied files sha256 [0-9a-f]{12}$/);
  });

  it("comment lines before a proof file's MODULE line leave its proofs accepted", async () => {
    const ran = await verified({ [PROOF_A_FILE]: `\\* SPDX-License-Identifier: Apache-2.0\n\\* A note before the module.\n${PROOF_A}` });
    assert.equal(lineOf(ran.lines, "  Proofs:"), PROOFS_OK, ran.stdout);
    assert.equal(lineOf(ran.lines, "  On the code:"), CODE_OK);
    assert.equal(lineOf(ran.lines, "  Result:"), RESULT_OK);
  });

  it("a character outside printable ASCII in a proof file is refused before any tool reads it", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: withLine("\\* Caf\u00e9") },
      `${PROOF_A_FILE}:4:7: it holds the character U+00E9: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike`,
    );
  });

  it("a proof file with an inner module that loads the statements, itself defining KeepsRule, is refused", async () => {
    // It proves only TRUE: its RuleProved speaks of its own KeepsRule.
    const inner = [
      "---- MODULE a_proofs ----",
      "EXTENDS TLAPS",
      "KeepsRule == TRUE",
      "THEOREM RuleProved == KeepsRule BY DEF KeepsRule",
      "---- MODULE Inner ----",
      "EXTENDS SpexStatements_a",
      "====",
      "====",
      "",
    ].join("\n");
    await notAccepted({ [PROOF_A_FILE]: inner }, `${PROOF_A_FILE}: ${ONE_MODULE}`);
  });

  it("a module within a proof file is refused where its name stands on the line after MODULE, and where a commented line opens the file's module", async () => {
    // Both tools read each of these as a second module, holding an axiom, and neither is one MODULE line.
    await notAccepted({ [PROOF_A_FILE]: PROOF_A.replace(/====\s*$/, "---- MODULE\nInner ----\nAXIOM Bad == FALSE\n====\n====\n") }, `${PROOF_A_FILE}: ${ONE_MODULE}`);
    const within = PROOF_A.replace("---- MODULE a_proofs ----\n", "\\* ---- MODULE a_proofs ----\nEXTENDS SpexStatements_a, TLAPS\n---- MODULE a_proofs ----\nAXIOM Within == FALSE\n====\n");
    await notAccepted({ [PROOF_A_FILE]: within }, `${PROOF_A_FILE}: ${ONE_MODULE}`);
  });

  it("a proof file that does not extend its statements, and defines its own KeepsRule, is refused", async () => {
    const own = "---- MODULE a_proofs ----\nEXTENDS TLAPS\nKeepsRule == TRUE\nTHEOREM RuleProved == KeepsRule BY DEF KeepsRule\n====\n";
    await notAccepted({ [PROOF_A_FILE]: own }, `${PROOF_A_FILE}: it does not extend SpexStatements_a, the statements it proves`);
  });

  it("a proof file without its theorem RuleProved, or a later one without AgreementProved, is refused", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: swap(PROOF_A, "THEOREM RuleProved == KeepsRule", "THEOREM Kept == KeepsRule") },
      `${PROOF_A_FILE}: it holds no theorem RuleProved, which proves KeepsRule`,
    );
    await notAccepted(
      { [PROOF_B_FILE]: swap(PROOF_B, "THEOREM AgreementProved == Agrees", "THEOREM AgreementShown == Agrees") },
      `${PROOF_B_FILE}: it holds no theorem AgreementProved, which proves Agrees`,
    );
  });

  it("a RuleProved that proves another statement leaves the statements unproved from it", async () => {
    // Proved itself, it proves the rule of every state, not that the model keeps it.
    await notAccepted(
      {
        [PROOF_A_FILE]: swap(
          PROOF_A,
          "THEOREM RuleProved == KeepsRule\n<1>1. RuleAt(state) BY RuleAnyState\n<1> QED BY <1>1, PTL DEF KeepsRule\n",
          "THEOREM RuleProved == \\A s : RuleAt(s)\nBY RuleAnyState\n",
        ),
      },
      `${PROOF_A_FILE}: the proof system could not prove the statements from its theorem RuleProved`,
    );
  });

  it("a step the proof system cannot prove leaves the proofs not accepted, with its place and no sequence", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: swap(PROOF_A, "<1>1. RuleAt(state) BY RuleAnyState", "<1>1. RuleAt(state) BY DEF RuleAt") },
      `${PROOF_A_FILE}:10:21: the proof system could not prove this step`,
    );
  });

  it("an omitted proof and a theorem with no proof are not accepted", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: swap(PROOF_A, "<1>1. RuleAt(state) BY RuleAnyState", "<1>1. RuleAt(state) OMITTED") },
      `${PROOF_A_FILE}:10:21: a proof is omitted`,
    );
    await notAccepted(
      { [PROOF_A_FILE]: swap(PROOF_A, "BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After\n", "") },
      `${PROOF_A_FILE}:6:39: a step has no proof`,
    );
  });

  it("an axiom, a constant or an instance in a proof file is refused by what TLC's parser says it holds", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: withLine("AXIOM Cheat == FALSE") },
      `${PROOF_A_FILE}:4:1: it states an assumption or an axiom; ${HOLDS_ONLY}`,
    );
    await notAccepted({ [PROOF_A_FILE]: withLine("CONSTANT Extra") }, `${PROOF_A_FILE}:4:10: it declares a constant; ${HOLDS_ONLY}`);
    await notAccepted({ [PROOF_A_FILE]: withLine("N == INSTANCE Naturals") }, `${PROOF_A_FILE}:4:1: it instantiates a module; ${HOLDS_ONLY}`);
  });

  it("a name of the statements defined again is refused by TLC's parser, which the proof system would not refuse", async () => {
    await notAccepted({ [PROOF_A_FILE]: withLine("RuleAt(s) == TRUE") }, `${PROOF_A_FILE}:4:1: Operator RuleAt already defined or declared.`);
  });

  it("a comment that opens with (*{ is refused before any tool reads the file", async () => {
    await notAccepted(
      { [PROOF_A_FILE]: withLine('Cheat == TRUE (*{ by (prover:"isabelle") }*)') },
      `${PROOF_A_FILE}:4:15: a comment opened by (*{ is an instruction to a prover, which TLC's parser does not read; ${HOLDS_ONLY}`,
    );
  });

  it("a translation without a proof file leaves the proofs not accepted", async () => {
    await notAccepted({ [PROOF_B_FILE]: null }, `${PROOF_B_FILE}: not found — every translation needs its proofs`);
  });

  it("without a proof system, or with SPEX_TLAPM naming no file, the proofs are not accepted and the rest is checked", async () => {
    const none = await verified({}, { env: { SPEX_TLAPM: null } });
    assert.equal(lineOf(none.lines, "  Proofs:"), "  Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable");
    assert.equal(lineOf(none.lines, "  On the code:"), CODE_OK);
    assert.equal(lineOf(none.lines, "  Result:"), "  Result: Inconclusive");
    assert.ok(lineOf(none.lines, "    Spex ").includes(", no proof system, Java "), none.stdout);
    assert.equal(none.code, 1);
    const missing = join(scratch, "no-such-tlapm");
    const named = await verified({}, { env: { SPEX_TLAPM: missing } });
    assert.equal(
      lineOf(named.lines, "  Proofs:"),
      `  Proofs: not accepted — SPEX_TLAPM names ${missing}, which is no file — set it to a tlapm executable`,
    );
  });

  it("a proof file for no translation, or another file in proofs/, keeps the guard from being checked", async () => {
    assert.deepEqual(await cannot({ [`${PROOFS}/c_proofs.tla`]: PROOF_B }), [
      `  Cannot be checked — ${PROOFS}/c_proofs.tla: no translation c; a proof file is named after the translation it proves`,
    ]);
    assert.deepEqual(await cannot({ [`${PROOFS}/notes.txt`]: "notes\n" }), [
      `  Cannot be checked — ${PROOFS}/notes.txt: only <name>_proofs.tla files are kept in this folder`,
    ]);
  });
});

describe("spex verify: a proof system that reaches the time limit", () => {
  it("a run of the proof system stopped at the time limit leaves the proofs not accepted", async () => {
    // Without the count's definition, no solver proves b's effect equal to a's: each tries
    // until its own limit, longer in all than the guard's.
    const slow = swap(
      PROOF_B,
      "<2> QED BY <2>1, Zenon DEF Same, Events, F!Effect, T!Effect, T!Holder, F!Cardinality, T!Cardinality",
      "<2> QED BY <2>1 DEF Same, Events, F!Effect, T!Effect, T!Holder",
    );
    // Only the proof system is to reach the limit: no run of TLC, no command, no run of the code.
    const started = Date.now();
    const { ran, seconds } = await withinLimit(
      (limit) => ({ [PROOF_B_FILE]: slow, [GUARD_FILE]: swap(GUARD_YAML, "seconds: 60", `seconds: ${limit}`) }),
      /TLC was stopped|TLC's parser was stopped|a timeout:/,
    );
    const said = PROVED ? `${PROOF_B_FILE}: the proof system was stopped after ${seconds} seconds` : NO_PROOF_SYSTEM;
    assert.equal(lineOf(ran.lines, "  Proofs:"), `  Proofs: not accepted — ${said}`, ran.stdout);
    assert.equal(lineOf(ran.lines, "  On the code:"), CODE_OK, "the code is tested all the same");
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
    assert.equal(under(ran.lines, "  Result:")[0], `    the proofs were not accepted: ${said}`);
    // The run ends at the limit, not when the solvers would: what the proof system started is stopped with it.
    assert.ok(Date.now() - started < 150_000, `${GUARD} is done well before its solvers would be`);
  });
});
