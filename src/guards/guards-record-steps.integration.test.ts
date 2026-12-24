// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-67), DR-260, DR-265, DR-272: the steps `spex
 * verify` runs on the fixture committed to a Git repository with the
 * check record a first run wrote: where nothing changed, the checks
 * without the code and the kept faults are taken from the record and one
 * run of TLC lists the model's steps; where the change touches the guard,
 * every step runs; where it touches the code alone and the checks fall
 * short, the block says that the code changed; and with `--full`, nothing
 * is taken from the record.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { findProofSystem } from "./tlapm.js";
import {
  ASSUMES,
  B,
  CASES_ON_CODE,
  CODE,
  CODE_OK,
  GUARD,
  PASSED,
  PROOF_NAMED,
  RECORD,
  RECORD_FORMAT,
  RECORDS_OK,
  RESULT_OK,
  RECORD_WRITTEN,
  SOLVERS,
  SPEX_VERSION,
  SRC,
  TRANSLATION_B,
  LIMITS,
  git,
  lineOf,
  project,
  scratch,
  swap,
  tools,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { TLC_PIN } from "./tlc.js";
import {
  CODE_CHANGED,
  COMMENTED_B,
  FAULTS_ASSUMED,
  FAULTS_NOT_RUN_AGAIN,
  NOT_RUN_AGAIN,
  RECORD_ASSUMED,
  faultTried,
  fourLines,
  mapDigest,
  modelMap,
  noCodeChanged,
  recordOf,
  recordText,
  recorded,
  rerun,
} from "./guards-record-fixture.test.js";

useFixture();

/** The lock's code granting a take of a held lock. */
const GRANTS = swap(CODE, "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return false;", "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return true;");

/** Translation b choosing the first waiting user with CHOOSE, which
 * gives the same value as UserFirst. */
const CHOOSING = TRANSLATION_B.replace(
  "Holder(s) == s[1]",
  "First(S) == CHOOSE x \\in S : \\A y \\in S : x # y => UserBefore(x, y)\n\nHolder(s) == s[1]",
).replaceAll("UserFirst(Waiting(s))", "First(Waiting(s))");

/** The proof system the run would find without `SPEX_TLAPM`. */
const UNSET = findProofSystem({ ...process.env, SPEX_TLAPM: undefined });

describe("spex verify after a run wrote the check record: the steps a change calls for (guards-67)", { concurrency: 2 }, () => {
  it("with nothing done, the block holds the code's lines, the result with nine assumptions and the kept faults taken from the record, and passes", async () => {
    const dir = await recorded();
    const commit = git(dir, ["rev-parse", "--short", "HEAD"]).trim();
    const ran = await rerun(dir);
    assert.equal(ran.stderr, "");
    const { lines } = ran;
    assert.deepEqual(lines.slice(3, 9), ["  Approval: approved", NOT_RUN_AGAIN, CODE_OK, CASES_ON_CODE, RECORDS_OK, PASSED], ran.stdout);
    const assumes = [...ASSUMES, RECORD_ASSUMED, FAULTS_ASSUMED];
    assert.deepEqual(lines.slice(9, 9 + assumes.length), assumes, ran.stdout);
    const after = 9 + assumes.length;
    assert.equal(
      lines[after],
      `    Spex ${SPEX_VERSION}, Node ${process.versions.node}, TLC ${TLC_PIN.version} (${tools.pinned ? "the pinned copy" : "not the pinned copy"}), ${PROOF_NAMED}, Java ${tools.javaVersion}`,
    );
    const rest = after + 1 + SOLVERS.length;
    assert.match(lines[rest], new RegExp(`^ {4}revision ${commit}, copied files sha256 [0-9a-f]{12}$`));
    assert.equal(lines[rest + 1], LIMITS);
    assert.deepEqual(lines.slice(rest + 2), [FAULTS_NOT_RUN_AGAIN, "  Passes"]);
    assert.equal(ran.code, 0, ran.stdout);
  });

  it("under --output, only the model's steps are listed, by TLC with no check of the rule, and no kept fault's copy is made", async () => {
    const dir = await recorded();
    const keep = mkdtempSync(join(scratch, "keep-"));
    const ran = await rerun(dir, ["--output", keep]);
    assert.equal(ran.code, 0, ran.stdout);
    const kept = readdirSync(join(keep, GUARD));
    for (const folder of ["form-a", "form-b", "cases", "compare", "statements", "proofs-a", "proofs-b", "records-grants-twice", "sequences-grants-twice.txt"]) {
      assert.ok(!kept.includes(folder), `no ${folder}: ${kept.join(", ")}`);
    }
    assert.ok(kept.includes("records"), `the project's own copy is judged: ${kept.join(", ")}`);
    assert.ok(existsSync(join(keep, GUARD, "model", "SpexModel.dump")));
    const cfg = readFileSync(join(keep, GUARD, "model", "SpexModel.cfg"), "utf8");
    assert.ok(cfg.includes("INVARIANT Declared\n"), cfg);
    assert.ok(!cfg.includes("INVARIANT Kept"), cfg);
  });

  it("without SPEX_TLAPM, the proofs are taken from the record where nothing changed, and not accepted where a translation did", async () => {
    const dir = await recorded();
    const code = recordOf(dir)?.code;
    const ran = await rerun(dir, [], { env: { SPEX_TLAPM: null } });
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED, ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes");
    // The variable is the one place Spex looks for the proof system, so
    // a run without it finds none.
    assert.equal(UNSET.kind, "none", "no proof system is found without SPEX_TLAPM");
    write(dir, B, COMMENTED_B);
    const changed = await rerun(dir, [], { env: { SPEX_TLAPM: null } });
    assert.equal(lineOf(changed.lines, "  Proofs:"), `  Proofs: not accepted — ${UNSET.kind === "none" ? UNSET.cause : ""}`, changed.stdout);
    assert.equal(lineOf(changed.lines, "  Result:"), "  Result: Inconclusive");
    assert.deepEqual(recordOf(dir), { code, format: RECORD_FORMAT }, "a record holding its code part alone");
  });

  it("a first run without SPEX_TLAPM writes no check record", async () => {
    const dir = await project();
    const ran = await rerun(dir, [], { env: { SPEX_TLAPM: null } });
    assert.ok(!ran.lines.some((line) => line.startsWith("  Check record:")), ran.stdout);
    assert.equal(recordOf(dir), null);
  });

  it("a translation that uses CHOOSE passes where the record holds its model, and cannot be checked with --full", async () => {
    // Approval refuses a translation that uses CHOOSE: it is written
    // after the guard was approved, and the record by the suite.
    const dir = await project();
    write(dir, B, CHOOSING);
    write(dir, RECORD, recordText({ format: RECORD_FORMAT, model: { proofs: "1.0.0", sha256: mapDigest(modelMap(dir)), spex: SPEX_VERSION, tlc: TLC_PIN.version } }));
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.equal(ran.code, 0);
    const full = await rerun(dir, ["--full"]);
    assert.equal(full.lines[0], GUARD, full.stdout);
    assert.equal(full.lines.length, 2, full.stdout);
    assert.match(full.lines[1], /^ {2}Cannot be checked — .*CHOOSE/, full.stdout);
    assert.equal(full.code, 1);
  });

  it("a change to the lock's code that grants a take of a held lock is Violated on the code, the record written without its faults part", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, SRC, GRANTS);
    const ran = await rerun(dir);
    noCodeChanged(ran.lines);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    faultTried(ran.lines);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code");
    assert.equal(ran.code, 1);
    assert.deepEqual(recordOf(dir), { code: before?.code, format: RECORD_FORMAT, model: before?.model }, "the model and code parts as they were, and no faults part");
  });

  it("a change to the lock's code that keeps the rule and passes the lock to another user differs from the model, and the block says that the code changed but with --full", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, SRC, swap(CODE, "lock.waiting.shift()", "lock.waiting.pop()"));
    // The record keeps the parts it held, so a later run says so again.
    for (const time of ["first", "second"]) {
      const ran = await rerun(dir);
      assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
      faultTried(ran.lines);
      assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Code differs from the model", time);
      assert.equal(ran.lines.at(-2), CODE_CHANGED, ran.stdout);
      assert.ok(ran.lines.at(-1)?.startsWith("  Does not pass — the result is Code differs from the model"), ran.stdout);
      assert.equal(ran.code, 1);
      assert.deepEqual(recordOf(dir), { code: before?.code, format: RECORD_FORMAT, model: before?.model }, time);
    }
    const full = await rerun(dir, ["--full"]);
    fourLines(full.lines, false);
    assert.equal(lineOf(full.lines, "  Result:"), "  Result: Code differs from the model", full.stdout);
    // A change to the model besides is no change to the code alone.
    write(dir, B, COMMENTED_B);
    const both = await rerun(dir);
    fourLines(both.lines, false);
    assert.equal(lineOf(both.lines, "  Result:"), "  Result: Code differs from the model", both.stdout);
  });

  it("a change to the lock's code that the kept fault's patch no longer applies to is validated, and the block says that the code changed but with --full", async () => {
    const dir = await recorded();
    write(dir, SRC, swap(CODE, "  return false;", "  return (false);"));
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED);
    assert.ok(lineOf(ran.lines, "  Kept fault grants-twice:").startsWith("  Kept fault grants-twice: not caught — the patch does not apply: "), ran.stdout);
    assert.equal(ran.lines.at(-2), CODE_CHANGED, ran.stdout);
    assert.ok(ran.lines.at(-1)?.startsWith("  Does not pass — kept fault grants-twice not caught"), ran.stdout);
    assert.equal(ran.code, 1);
    const full = await rerun(dir, ["--full"]);
    fourLines(full.lines);
    assert.equal(lineOf(full.lines, "  Result:"), RESULT_OK);
    assert.equal(full.code, 1);
  });

  it("with --full, the block holds the four lines, no line on what was not run again, and the seven assumptions", async () => {
    // Nothing done, under --output, a comment added to a translation, and
    // the code granting a take of a held lock.
    const projects: { change: Record<string, string>; keep?: boolean }[] = [{ change: {} }, { change: {}, keep: true }, { change: { [B]: COMMENTED_B } }, { change: { [SRC]: GRANTS } }];
    for (const { change, keep } of projects) {
      const dir = await recorded();
      for (const [path, text] of Object.entries(change)) write(dir, path, text);
      const { lines } = await rerun(dir, keep === true ? ["--full", "--output", mkdtempSync(join(scratch, "keep-"))] : ["--full"]);
      fourLines(lines, false);
      const at = lines.findIndex((line) => line.startsWith("    assumes:"));
      assert.deepEqual(lines.slice(at, at + ASSUMES.length), ASSUMES);
      assert.ok(!lines[at + ASSUMES.length].includes("the check record"), lines.join("\n"));
    }
  });
});
