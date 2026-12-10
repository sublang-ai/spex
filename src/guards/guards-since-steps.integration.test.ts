// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-67), DR-258: the steps `spex verify --since
 * HEAD` runs on the fixture committed to a Git repository, with
 * `SPEX_AGENT` unset: where nothing changed, the checks without the
 * code are taken from the base and one run of TLC lists the model's
 * steps; where the change touches the guard, every step runs; and
 * without `--since`, nothing of a base is said.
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
  FAULT_CAUGHT,
  GUARD,
  PASSED,
  PROOF_NAMED,
  RECORDS_OK,
  REPRODUCED,
  SOLVERS,
  SPEX_VERSION,
  SRC,
  TRANSLATION_B,
  LIMITS,
  git,
  lineOf,
  project,
  repository,
  scratch,
  swap,
  tools,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { TLC_PIN } from "./tlc.js";
import { NO_AGENT, based, fourLines, notRunAgain, since } from "./guards-since-fixture.test.js";

useFixture();

/** The eighth assumption, where steps 4 to 6 were not run. */
const PASSED_AT = "             the guard passed at HEAD: not checked";

/** The lock's code granting a take of a held lock. */
const GRANTS = swap(CODE, "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return false;", "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return true;");

/** Translation b choosing the first waiting user with CHOOSE, which
 * gives the same value as UserFirst. */
const CHOOSING = TRANSLATION_B.replace(
  "Holder(s) == s[1]",
  "First(S) == CHOOSE x \\in S : \\A y \\in S : x # y => UserBefore(x, y)\n\nHolder(s) == s[1]",
).replaceAll("UserFirst(Waiting(s))", "First(Waiting(s))");

/** Translation b with a comment added. */
const COMMENTED_B = swap(TRANSLATION_B, "EXTENDS Declaration\n", "EXTENDS Declaration\n\\* A comment.\n");

/** The proof system the run would find without `SPEX_TLAPM`. */
const UNSET = findProofSystem({ ...process.env, SPEX_TLAPM: undefined });

describe("spex verify --since HEAD: the steps a change calls for (guards-67)", { concurrency: 2 }, () => {
  it("with no change, the block holds the code's lines and the result with the eighth assumption, and passes", async () => {
    const dir = await based();
    const commit = git(dir, ["rev-parse", "--short", "HEAD"]).trim();
    // A file of the code given another time, its bytes unchanged, is
    // no change, and the run writes no refreshed index (guards-28).
    const ran = await since(dir, ["--since", "HEAD"], { stale: SRC });
    assert.equal(ran.stderr, "");
    const { lines } = ran;
    assert.deepEqual(lines.slice(3, 9), ["  Approval: approved", notRunAgain("HEAD"), CODE_OK, CASES_ON_CODE, RECORDS_OK, PASSED], ran.stdout);
    const assumes = [...ASSUMES, PASSED_AT];
    assert.deepEqual(lines.slice(9, 9 + assumes.length), assumes, ran.stdout);
    const after = 9 + assumes.length;
    assert.equal(
      lines[after],
      `    Spex ${SPEX_VERSION}, Node ${process.versions.node}, TLC ${TLC_PIN.version} (${tools.pinned ? "the pinned copy" : "not the pinned copy"}), ${PROOF_NAMED}, Java ${tools.javaVersion}`,
    );
    const rest = after + 1 + SOLVERS.length;
    assert.match(lines[rest], new RegExp(`^ {4}revision ${commit}, copied files sha256 [0-9a-f]{12}$`));
    assert.equal(lines[rest + 1], LIMITS);
    assert.deepEqual(lines.slice(rest + 2), [...FAULT_CAUGHT, ...REPRODUCED, "  Passes"]);
    assert.equal(ran.code, 0, ran.stdout);
  });

  it("under --keep, only the model's steps are listed, by TLC with no check of the rule", async () => {
    const dir = await based();
    const keep = mkdtempSync(join(scratch, "keep-"));
    const ran = await since(dir, ["--since", "HEAD", "--keep", keep]);
    assert.equal(ran.code, 0, ran.stdout);
    const kept = readdirSync(join(keep, GUARD));
    for (const folder of ["form-a", "form-b", "cases", "compare", "proofs-a", "proofs-b"]) {
      assert.ok(!kept.includes(folder), `no ${folder} folder: ${kept.join(", ")}`);
    }
    assert.ok(existsSync(join(keep, GUARD, "model", "SpexModel.dump")));
    const cfg = readFileSync(join(keep, GUARD, "model", "SpexModel.cfg"), "utf8");
    assert.ok(cfg.includes("INVARIANT Declared\n"), cfg);
    assert.ok(!cfg.includes("INVARIANT Kept"), cfg);
  });

  it("without SPEX_TLAPM, the proofs are taken from the base where nothing changed, and not accepted where a translation did", async () => {
    const dir = await based();
    const ran = await since(dir, ["--since", "HEAD"], { env: { SPEX_TLAPM: null } });
    assert.equal(lineOf(ran.lines, "  Result:"), PASSED, ran.stdout);
    assert.equal(ran.lines.at(-1), "  Passes");
    // The variable is the one place Spex looks for the proof system, so
    // a run without it finds none.
    assert.equal(UNSET.kind, "none", "no proof system is found without SPEX_TLAPM");
    write(dir, B, COMMENTED_B);
    const changed = await since(dir, ["--since", "HEAD"], { env: { SPEX_TLAPM: null } });
    assert.equal(lineOf(changed.lines, "  Proofs:"), `  Proofs: not accepted — ${UNSET.kind === "none" ? UNSET.cause : ""}`, changed.stdout);
    assert.equal(lineOf(changed.lines, "  Result:"), "  Result: Inconclusive");
  });

  it("a translation that uses CHOOSE passes from a base with no change, and cannot be checked once it changed or without --since", async () => {
    // Approval refuses a translation that uses CHOOSE: it is written
    // after the guard was approved, then committed as the base.
    const dir = await project();
    write(dir, B, CHOOSING);
    repository(dir);
    const ran = await since(dir, ["--since", "HEAD"]);
    assert.equal(ran.lines.at(-1), "  Passes", ran.stdout);
    assert.equal(ran.code, 0);
    const cannot = (lines: string[], stdout: string): void => {
      assert.equal(lines[0], GUARD, stdout);
      assert.equal(lines.length, 2, stdout);
      assert.match(lines[1], /^ {2}Cannot be checked — .*CHOOSE/, stdout);
    };
    const without = await since(dir, []);
    cannot(without.lines, without.stdout);
    assert.equal(without.code, 1);
    write(dir, B, `${CHOOSING}\\* A comment.\n`);
    const changed = await since(dir, ["--since", "HEAD"]);
    cannot(changed.lines, changed.stdout);
    assert.equal(changed.code, 1);
  });

  it("a change to the lock's code that grants a take of a held lock runs every step and is Violated on the code", async () => {
    const dir = await based();
    write(dir, SRC, GRANTS);
    const ran = await since(dir, ["--since", "HEAD"]);
    assert.equal(ran.lines[3], NO_AGENT, ran.stdout);
    fourLines(ran.lines);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Violated on the code");
    assert.equal(ran.code, 1);
  });

  it("without --since, the block holds the four lines, no line of a base and the seven assumptions", async () => {
    // The projects of the rows above, CHOOSE's aside, which cannot be
    // checked without --since: no change, under --keep, a comment added
    // to a translation, and the code granting a take of a held lock.
    const projects: { change: Record<string, string>; keep?: boolean }[] = [{ change: {} }, { change: {}, keep: true }, { change: { [B]: COMMENTED_B } }, { change: { [SRC]: GRANTS } }];
    for (const { change, keep } of projects) {
      const dir = await based();
      for (const [path, text] of Object.entries(change)) write(dir, path, text);
      const { lines } = await since(dir, keep === true ? ["--keep", mkdtempSync(join(scratch, "keep-"))] : []);
      fourLines(lines);
      for (const opening of ["  Not brought", "  Revised by", "  Brought in step", "  Not run again", "  Approved since", "  Case steps changed since"]) {
        assert.ok(!lines.some((line) => line.startsWith(opening)), `no ${opening} line:\n${lines.join("\n")}`);
      }
      const at = lines.findIndex((line) => line.startsWith("    assumes:"));
      assert.deepEqual(lines.slice(at, at + ASSUMES.length), ASSUMES);
      assert.ok(!lines[at + ASSUMES.length].includes("the guard passed at"), lines.join("\n"));
    }
  });
});
