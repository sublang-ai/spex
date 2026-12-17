// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: `spex verify` on the fixture
 * project of `guards-fixture.test.ts` with a stand-in for the proof
 * system or for TLC's parser: the first reason the proofs are not
 * accepted where a tool misbehaves.
 * guards-48
 *
 * Each scenario names its own stand-in, so it keeps its reason
 * whatever proof system the run of the tests has, and none runs a
 * real one. A stand-in for Java runs TLC as it is and stands in for
 * TLC's parser alone.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  BINDING,
  GUARD,
  PROOF_A,
  PROOF_A_FILE,
  RECORD,
  RECORD_FORMAT,
  SPEX_VERSION,
  block,
  cannot,
  lineOf,
  project,
  scratch,
  spex,
  swap,
  tools,
  useFixture,
  notAccepted,
  write,
} from "./guards-fixture.test.js";
import { mapDigest, modelMap, recheckProofs, recordOf, recordText, rerun } from "./guards-record-fixture.test.js";

useFixture();

/** The fixture's proofs of a, with one more line after its EXTENDS. */
function withLine(line: string): string {
  return swap(PROOF_A, "EXTENDS SpexStatements_a, TLAPS\n", `EXTENDS SpexStatements_a, TLAPS\n${line}\n`);
}

const HOLDS_ONLY = "a proof file holds only definitions of new names, and theorems and lemmas with their proofs";

/** A program of `text`, a POSIX shell script, at `path`. */
function program(path: string, text: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${text}\n`);
  chmodSync(path, 0o755);
  return path;
}

/** A shell word that is `text`. */
function shellWord(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

let made = 0;

/**
 * A stand-in for the proof system, named by SPEX_TLAPM: it answers
 * `--version`, `--where` and `--config` as tlapm does, its standard
 * modules a TLAPS.tla that defines what the fixture's proofs use, and
 * runs `prove` where tlapm would prove. `tlaps` replaces that TLAPS.tla
 * and `config` what it does for `--config`.
 */
function standIn(prove: string, options: { tlaps?: string; config?: string; version?: string } = {}): string {
  made += 1;
  const folder = join(scratch, `stand-in-${made}`);
  const stdlib = join(folder, "stdlib");
  mkdirSync(stdlib, { recursive: true });
  writeFileSync(join(stdlib, "TLAPS.tla"), options.tlaps ?? "---- MODULE TLAPS ----\nPTL == TRUE\nZenon == TRUE\n====\n");
  return program(
    join(folder, "tlapm"),
    [
      'case "$1" in',
      `  --version) ${options.version ?? ""} echo "1.6.0";;`,
      `  --where) echo ${shellWord(stdlib)};;`,
      `  --config) ${options.config ?? 'echo \'zenon version == "0.8.4"\''};;`,
      `  *) ${prove};;`,
      "esac",
    ].join("\n"),
  );
}

/**
 * A Java home whose `java` runs the suite's Java for every run but TLC's
 * parser's two: there it runs `sany` for the parser alone and `xml` for
 * its writer of the XML. `$JAVA` in either is the suite's Java.
 */
function javaHome(sany: string, xml: string): string {
  made += 1;
  const home = join(scratch, `java-${made}`);
  program(
    join(home, "bin", "java"),
    [
      `JAVA=${shellWord(tools.java)}`,
      'case " $* " in',
      `  *" tla2sany.SANY "*) ${sany};;`,
      `  *" tla2sany.xml.XMLExporter "*) ${xml};;`,
      '  *) exec "$JAVA" "$@";;',
      "esac",
    ].join("\n"),
  );
  return home;
}

/** The suite's Java, as it is. */
const AS_IT_IS = 'exec "$JAVA" "$@"';
/** What TLC's parser prints first, which says it started. */
const STARTED = 'echo "****** SANY2 Version 2.2 of 4 March 2026"';

describe(
  "spex verify: a proof system or a parser that misbehaves",
  { concurrency: 3, skip: process.platform === "win32" ? "the stand-ins are POSIX shell scripts" : false },
  () => {
    it("a file added to the binding's folder while the guard is checked: no copy is made, and no kept fault is tried", async () => {
      const dir = await project();
      // The proof system is asked its version once the guard's inputs are read and before any
      // copy is made: this stand-in then writes a helper beside the module, which no input names.
      const helper = `${BINDING}/helper.mjs`;
      const tlapm = standIn("exit 1", { version: `echo 'export const added = 1;' > ${shellWord(join(dir, helper))};` });
      const ran = await spex(dir, ["verify"], { env: { SPEX_TLAPM: tlapm } });
      const lines = block(ran.stdout);
      const cause = `the copy could not be made: the project's files changed while the guard was checked: ${helper}`;
      assert.equal(lineOf(lines, "  Approval:"), "  Approval: approved", ran.stdout);
      assert.equal(lineOf(lines, "  On the code:"), "  On the code: not validated");
      assert.ok(lines.includes(`    a failing binding: ${cause}`), ran.stdout);
      // The helper stays for the whole run, so a fault's own copy would meet it too: this line
      // holds with or without the rule that no fault is tried without a copy of the code.
      assert.equal(lineOf(lines, "  Kept fault"), `  Kept fault grants-twice: not tried — the binding failed: ${cause}`, "a fault's copy would meet the same change");
      assert.equal(ran.code, 1);
    });

    it("a failed discovery reports the cause before the last stack line and still checks the code", async () => {
      const tlapm = standIn("exit 1", {
        version: 'echo "ps: permission denied" >&2; echo "Raised at startup" >&2; echo "Called from main" >&2; exit 2;',
      });
      await notAccepted({}, `SPEX_TLAPM (${tlapm}) does not run as tlapm: --version ended with status 2: ps: permission denied … Called from main — set SPEX_TLAPM to a tlapm executable`, {
        SPEX_TLAPM: tlapm,
      });
    });

    it("a prover that cannot prove a previously recorded model prompts a recheck (guards-77)", async () => {
      const dir = await project();
      const model = { proofs: "1.6.0", sha256: mapDigest(modelMap(dir)), spex: SPEX_VERSION, tlc: "2.19" };
      write(dir, RECORD, recordText({ format: RECORD_FORMAT, model }));
      const tlapm = standIn('echo "[ERROR]: Could not prove or check:"; echo "  TRUE"; exit 1');
      const ran = await rerun(dir, ["--full", GUARD], { env: { SPEX_TLAPM: tlapm } });
      assert.equal(lineOf(ran.lines, "  Proofs:"), `  Proofs: not accepted — ${PROOF_A_FILE}: the proof system could not prove this step`);
      assert.equal(lineOf(ran.lines, "  Check record:"), recheckProofs("removed"));
      assert.equal(recordOf(dir), null);
      assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
      assert.equal(ran.code, 1);
    });

    it("a step the proof system names no place for, and words it does not accept, leave the proofs not accepted", async () => {
      await notAccepted({}, `${PROOF_A_FILE}: the proof system could not prove this step`, {
        SPEX_TLAPM: standIn('echo "[ERROR]: Could not prove or check:"; echo "  TRUE"; exit 1'),
      });
      await notAccepted({}, `${PROOF_A_FILE}: the proof system did not accept it: The backend zenon could not be found`, {
        SPEX_TLAPM: standIn('echo "[ERROR]: The backend zenon could not be found"'),
      });
    });

    it("a proof system that ends badly is told by its status or by its end, with its own words and not its stack", async () => {
      const stack = [
        'echo "(* loading fingerprints *)"',
        'echo "Fatal error: exception Not_found"',
        `echo ${shellWord('Raised at Stdlib__Hashtbl.find in file "hashtbl.ml", line 544, characters 13-28')}`,
        `echo ${shellWord('Called from Tlapm.main in file "tlapm.ml", line 9, characters 2-10')}`,
        `echo ${shellWord('Re-raised at Tlapm.main in file "tlapm.ml", line 12, characters 4-11')}`,
        'echo "(* done *)"',
        "exit 2",
      ].join("; ");
      await notAccepted({}, `${PROOF_A_FILE}: the proof system did not accept it: it ended with status 2: Fatal error: exception Not_found`, {
        SPEX_TLAPM: standIn(stack),
      });
      await notAccepted({}, `${PROOF_A_FILE}: the proof system did not accept it: it was ended before it finished: Proving a_proofs`, {
        SPEX_TLAPM: standIn('echo "Proving a_proofs"; kill -9 $$'),
      });
    });

    it("a proof system that does not report every module proved, or whose program is gone, leaves the proofs not accepted", async () => {
      const half = [
        `echo ${shellWord('File "./a_proofs.tla", line 1, character 1 to line 12, character 4:')}`,
        'echo "[INFO]: All 6 obligations proved."',
      ].join("; ");
      await notAccepted({}, `${PROOF_A_FILE}: the proof system did not accept it: it did not report every obligation of SpexProved_a proved`, {
        SPEX_TLAPM: standIn(half),
      });
      // It takes itself away when asked for its solvers, the last thing asked before a proof file.
      const gone = standIn("exit 0", { config: 'rm -f "$0"' });
      await notAccepted({}, `the proof system could not start: spawn ${gone} ENOENT`, { SPEX_TLAPM: gone });
    });

    it("an error TLC's parser finds in a module of the proof system's own is told with that module", async () => {
      await notAccepted({}, `${PROOF_A_FILE}: in the module TLAPS: Operator Zenon already defined or declared.`, {
        SPEX_TLAPM: standIn("exit 0", { tlaps: "---- MODULE TLAPS ----\nPTL == TRUE\nZenon == TRUE\nZenon == FALSE\n====\n" }),
      });
    });

    it("TLC's parser that ends badly is told by its status or by its end, with Java's words and not its stack", async () => {
      const proofs = standIn("exit 0");
      const oom = [
        STARTED,
        `echo ${shellWord('Exception in thread "main" java.lang.OutOfMemoryError: Java heap space')} >&2`,
        `echo ${shellWord("\tat tla2sany.drivers.SANY.main(SANY.java:1)")} >&2`,
        "exit 3",
      ].join("; ");
      await notAccepted(
        {},
        `${PROOF_A_FILE}: TLC's parser ended with status 3: Exception in thread "main" java.lang.OutOfMemoryError: Java heap space`,
        { SPEX_TLAPM: proofs, JAVA_HOME: javaHome(oom, "exit 0") },
      );
      await notAccepted({}, `${PROOF_A_FILE}: TLC's parser was ended before it finished`, {
        SPEX_TLAPM: proofs,
        JAVA_HOME: javaHome(`${STARTED}; kill -9 $$`, "exit 0"),
      });
    });

    it("TLC's parser that ends badly while it writes what the file holds is told so", async () => {
      const proofs = standIn("exit 0");
      const npe = [
        `echo ${shellWord('Exception in thread "main" java.lang.NullPointerException')} >&2`,
        `echo ${shellWord("\tat tla2sany.xml.XMLExporter.main(XMLExporter.java:9)")} >&2`,
        "echo 'Caused by: java.io.IOException' >&2",
        "exit 5",
      ].join("; ");
      await notAccepted(
        {},
        `${PROOF_A_FILE}: TLC's parser ended with status 5 while it wrote what the file holds: Exception in thread "main" java.lang.NullPointerException Caused by: java.io.IOException`,
        { SPEX_TLAPM: proofs, JAVA_HOME: javaHome(AS_IT_IS, npe) },
      );
      await notAccepted({}, `${PROOF_A_FILE}: TLC's parser was ended before it finished while it wrote what the file holds`, {
        SPEX_TLAPM: proofs,
        JAVA_HOME: javaHome(AS_IT_IS, "kill -9 $$"),
      });
    });

    it("XML that is not the parser's of the proof file, or holds a unit a proof file does not, is refused", async () => {
      const proofs = standIn("exit 0");
      await notAccepted({}, `${PROOF_A_FILE}: what TLC's parser wrote of it cannot be read: it is not TLC's parser's XML of the module`, {
        SPEX_TLAPM: proofs,
        JAVA_HOME: javaHome(AS_IT_IS, "echo '<modules><RootModule>b_proofs</RootModule><context/></modules>'"),
      });
      // The parser's own XML, its constants made of a kind no constant has, and its USE named otherwise.
      await notAccepted({ [PROOF_A_FILE]: withLine("CONSTANT Extra") }, `${PROOF_A_FILE}:4:10: it declares a name it does not define; ${HOLDS_ONLY}`, {
        SPEX_TLAPM: proofs,
        JAVA_HOME: javaHome(AS_IT_IS, `"$JAVA" "$@" | sed 's#<kind>2</kind>#<kind>24</kind>#g'`),
      });
      await notAccepted({ [PROOF_A_FILE]: withLine("USE DEF RuleAt") }, `${PROOF_A_FILE}:4:1: it holds a unit TLC's parser calls ProofStepNode; ${HOLDS_ONLY}`, {
        SPEX_TLAPM: proofs,
        JAVA_HOME: javaHome(AS_IT_IS, `"$JAVA" "$@" | sed 's#UseOrHideNode#ProofStepNode#g'`),
      });
    });
  },
);
