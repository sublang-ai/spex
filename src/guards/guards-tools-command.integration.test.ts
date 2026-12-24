// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-107), DR-270: `spex guard tools` says how
 * `spex verify` would find Java, TLC and the proof system, with the
 * machine's own tools and with stand-ins, fetching and writing
 * nothing, in the fixture project of `guards-fixture.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { filesOf, project, scratch, spex, tools, useFixture } from "./guards-fixture.test.js";

useFixture();

const USAGE = "Usage: spex guard tools";
const NEEDS_JAVA = "spex verify runs TLC, which needs Java 11 or later \u2014 install one, or set JAVA_HOME to one";
const NO_PROOFS = "Proof system: none \u2014 no proof system: set SPEX_TLAPM to a tlapm executable";

let made = 0;

/** A folder of this suite's own that is there and holds nothing. */
function folder(): string {
  made += 1;
  const dir = join(scratch, `tools-${made}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** A program that runs `text` in a shell, on macOS and Linux. */
function program(path: string, text: string): string {
  writeFileSync(path, `#!/bin/sh\n${text}\n`);
  chmodSync(path, 0o755);
  return path;
}

/** A Java home whose `java` names `version`. */
function javaHome(version: string): string {
  const home = folder();
  mkdirSync(join(home, "bin"));
  program(join(home, "bin", "java"), `echo 'openjdk version "${version}"' >&2`);
  return home;
}

/** A stand-in for the proof system that names `version`, a folder of
 * standard modules that is there and the solvers `config` prints. */
function standIn(version: string, config: string): string {
  const dir = folder();
  const stdlib = join(dir, "stdlib");
  mkdirSync(stdlib);
  return program(
    join(dir, "tlapm"),
    `case "$1" in\n--version) echo '${version}' ;;\n--where) echo '${stdlib}' ;;\n--config) printf '%s\\n' ${config} ;;\nesac`,
  );
}

/** The lines the command prints in `dir` with `env`: it exits 0, says
 * nothing on standard error and leaves the project's files as they
 * were. */
async function lines(dir: string, env: Record<string, string | null>): Promise<string[]> {
  const before = filesOf(dir);
  const ran = await spex(dir, ["guard", "tools"], { env });
  assert.equal(ran.stderr, "");
  assert.equal(ran.code, 0, ran.stdout);
  assert.deepEqual(filesOf(dir), before, "the project's files are as they were");
  assert.ok(ran.stdout.endsWith("\n"));
  return ran.stdout.slice(0, -1).split("\n");
}

const posix = process.platform !== "win32";

describe("spex guard tools", { concurrency: 3 }, () => {
  it("says how a run would find the machine's Java, the jar and the proof system", async () => {
    const dir = await project({}, { approve: false });
    const proof =
      tools.proof.kind === "found"
        ? [
            `Proof system: ${tools.proof.version}, from SPEX_TLAPM`,
            `  its solvers: ${tools.proof.solvers.length === 0 ? "it names none" : tools.proof.solvers.join(", ")}`,
          ]
        : [`Proof system: none \u2014 ${tools.proof.cause}`];
    assert.deepEqual(await lines(dir, {}), [
      `Java: ${tools.javaVersion}, ${tools.java === "java" ? "on the path" : "from JAVA_HOME"}`,
      tools.pinned ? "TLC: 2.19, the pinned copy, from SPEX_TLC_JAR" : "TLC: not the pinned copy, from SPEX_TLC_JAR",
      ...proof,
    ]);
    // It needs no project: a folder with no guards/ gives the same lines.
    const empty = folder();
    assert.deepEqual(await lines(empty, {}), await lines(dir, {}));
  });

  it("gives the cause a run would give where Java is not there or too old", async () => {
    const dir = folder();
    const none = await lines(dir, { PATH: folder(), JAVA_HOME: null, SPEX_TLAPM: null });
    assert.deepEqual(none, [`Java: none \u2014 Java was not found: ${NEEDS_JAVA}`, none[1], NO_PROOFS]);
    if (!posix) return;
    const old = await lines(dir, { JAVA_HOME: javaHome("1.8.0_292"), SPEX_TLAPM: null });
    assert.equal(old[0], `Java: none \u2014 Java 1.8.0_292 is too old: ${NEEDS_JAVA}`);
    const named = await lines(dir, { PATH: folder(), JAVA_HOME: javaHome("17.0.2"), SPEX_TLAPM: null });
    assert.equal(named[0], "Java: 17.0.2, from JAVA_HOME");
  });

  it("says whether the jar is the pinned copy, there or still to download, and downloads none", async () => {
    const dir = folder();
    const missing = join(folder(), "missing.jar");
    const other = join(folder(), "other.jar");
    writeFileSync(other, "not the pinned jar");
    const home = folder();
    const tlc = async (env: Record<string, string | null>): Promise<string> => (await lines(dir, { SPEX_TLAPM: null, SPEX_HOME: home, ...env }))[1]!;
    assert.equal(
      await tlc({ SPEX_TLC_JAR: missing }),
      `TLC: none \u2014 SPEX_TLC_JAR names ${missing}, which is no file \u2014 set it to a tla2tools.jar, or unset it for Spex to download TLC 2.19`,
    );
    assert.equal(await tlc({ SPEX_TLC_JAR: other }), "TLC: not the pinned copy, from SPEX_TLC_JAR");
    assert.equal(await tlc({ SPEX_TLC_JAR: null }), "TLC: 2.19, not downloaded yet \u2014 spex verify downloads it where it first needs TLC");
    assert.deepEqual(readdirSync(home), [], "nothing is fetched and the home is left as it was");
    if (!tools.pinned) return;
    assert.equal(await tlc({ SPEX_TLC_JAR: tools.jar }), "TLC: 2.19, the pinned copy, from SPEX_TLC_JAR");
    mkdirSync(join(home, "tools"));
    copyFileSync(tools.jar, join(home, "tools", "tla2tools-1.7.4.jar"));
    assert.equal(await tlc({ SPEX_TLC_JAR: null }), "TLC: 2.19, the pinned copy, in the Spex home");
    // A copy with other bytes is one a run would download again.
    writeFileSync(join(home, "tools", "tla2tools-1.7.4.jar"), "other bytes");
    assert.equal(await tlc({ SPEX_TLC_JAR: null }), "TLC: 2.19, not downloaded yet \u2014 spex verify downloads it where it first needs TLC");
    assert.ok(existsSync(join(home, "tools", "tla2tools-1.7.4.jar")));
  });

  // An administrator reads a file whatever its mode says.
  const reads = !posix || process.getuid?.() === 0;
  it("says what the system said of a jar that cannot be read, the other lines as they were", { skip: reads }, async () => {
    const dir = folder();
    const named = join(folder(), "named.jar");
    const home = folder();
    mkdirSync(join(home, "tools"));
    const kept = join(home, "tools", "tla2tools-1.7.4.jar");
    for (const jar of [named, kept]) {
      writeFileSync(jar, "a jar");
      chmodSync(jar, 0o000);
    }
    try {
      const usual = await lines(dir, { SPEX_TLAPM: null, SPEX_HOME: folder(), SPEX_TLC_JAR: null });
      const cases: [jar: string, env: Record<string, string | null>][] = [
        [named, { SPEX_HOME: folder(), SPEX_TLC_JAR: named }],
        [kept, { SPEX_HOME: home, SPEX_TLC_JAR: null }],
      ];
      for (const [jar, env] of cases) {
        const said = await lines(dir, { SPEX_TLAPM: null, ...env });
        assert.equal(said[1], `TLC: none \u2014 EACCES: permission denied, open '${jar}'`);
        assert.deepEqual([said[0], ...said.slice(2)], [usual[0], ...usual.slice(2)], "Java and the proof system are told as without it");
      }
    } finally {
      for (const jar of [named, kept]) chmodSync(jar, 0o644);
    }
  });

  it("gives the proof system SPEX_TLAPM names with its solvers, or the cause a run would give", async () => {
    const dir = folder();
    const proof = async (value: string | null): Promise<string[]> => (await lines(dir, { SPEX_TLAPM: value })).slice(2);
    assert.deepEqual(await proof(null), [NO_PROOFS]);
    assert.deepEqual(await proof("   "), [NO_PROOFS]);
    const missing = join(folder(), "tlapm");
    assert.deepEqual(await proof(missing), [`Proof system: none \u2014 SPEX_TLAPM names ${missing}, which is no file \u2014 set it to a tlapm executable`]);
    if (!posix) return;
    assert.deepEqual(await proof(standIn("1.6.0-test", `'Zenon version == "0.8.4"' 'SMT version == "z3"' 'Z3 version == "4.8"'`)), [
      "Proof system: 1.6.0-test, from SPEX_TLAPM",
      "  its solvers: Zenon (0.8.4), Z3 (4.8)",
    ]);
    assert.deepEqual(await proof(standIn("1.6.0-test", "'nothing of solvers'")), ["Proof system: 1.6.0-test, from SPEX_TLAPM", "  its solvers: it names none"]);
    const broken = program(join(folder(), "tlapm"), "exit 3");
    assert.deepEqual(await proof(broken), [
      `Proof system: none \u2014 SPEX_TLAPM (${broken}) does not run as tlapm: --version ended with status 3 \u2014 set SPEX_TLAPM to a tlapm executable`,
    ]);
  });

  it("refuses a word after the command and an unknown option with the usage line", async () => {
    const dir = folder();
    for (const [word, cause] of [
      ["java", "unexpected argument java"],
      ["--fetch", "unknown option --fetch"],
    ] as const) {
      const ran = await spex(dir, ["guard", "tools", word]);
      assert.equal(ran.code, 1, word);
      assert.equal(ran.stdout, "", word);
      assert.equal(ran.stderr, `spex guard tools: ${cause}\n${USAGE}\n`);
    }
  });
});
