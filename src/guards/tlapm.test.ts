// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the proof system. Finding it
 * through SPEX_TLAPM, with stand-in programs; and reading what it
 * printed, on text tlapm printed for proofs proved, failed, omitted
 * and missing.
 * guards-40, guards-46, guards-47, guards-49
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TLAPM_PINS, findProofSystem, solversOf, tlapmArgs, tlapmEnv, tlapmVerdict } from "./tlapm.js";

let dir = "";

before(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-tlapm-")));
});

after(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true });
});

/** What the trial build of tlapm (e4d66f4) prints on standard output
 * for `--config`, its folders moved under /opt/tlaps and its PATH
 * shortened: four solvers found, five not, and the SMT line naming the
 * solver it takes by default. */
const CONFIG = `-------------------- tlapm configuration --------------------
version == "e4d66f4"
built_with == "OCaml 5.5.2"
tlapm_executable == "/opt/tlaps/tlapm/bin/ld.so"
max_threads == 4
library_path == "/opt/tlaps/tlapm/lib/tlapm/stdlib"
search_path == << "/opt/tlaps/tlapm/lib/tlapm/stdlib" >>
Isabelle == "PATH='/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin'; export ISABELLE_HOME='/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install'; export ML_HOME='/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install/poly'; '/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install/poly/poly' --eval 'PolyML.SaveState.loadHierarchy [\\"/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install/heaps/Pure\\", \\"/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install/heaps/TLA+\\", \\"/opt/tlaps/tlapm/lib/tlapm/backends/Isabelle-install/heaps/Options\\"]' --eval \\"(use_thy $file_ml; writeln \\\\\\"((TLAPS SUCCESS))\\\\\\")\\" </dev/null"
Isabelle version == "Isabelle2025"
zenon == "PATH='/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin'; zenon -p0 -x tla -oisar -max-time 1d \\"$file\\""
zenon version == "zenon version 0.8.4 [a268] 2017-11-14"
Executable "cvc4" not found in this PATH:
/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin

Executable "yices" not found in this PATH:
/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin

Z3 == "PATH='/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin'; z3 -smt2 -v:0 AUTO_CONFIG=false smt.MBQI=true \\"$file\\""
Z3 version == "Z3 version 4.8.9 - 64 bit"
Executable "veriT" not found in this PATH:
/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin

SMT == "PATH='/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin'; z3 -smt2 -v:0 AUTO_CONFIG=false smt.MBQI=true \\"$file\\""
SMT version == "Z3 version 4.8.9 - 64 bit"
Executable "SPASS" not found in this PATH:
/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin

Executable "zipperposition" not found in this PATH:
/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin

LS4 == "PATH='/opt/tlaps/tlapm/lib/tlapm/backends/bin:/usr/bin:/bin'; ptl_to_trp -i $file | ls4"
LS4 version == "unknown"
flatten_obligations == TRUE
normalize == TRUE
=============================================================
`;

/** The solvers the trial build names, in its order. */
const TRIAL_SOLVERS = [
  "Isabelle (Isabelle2025)",
  "zenon (zenon version 0.8.4 [a268] 2017-11-14)",
  "Z3 (Z3 version 4.8.9 - 64 bit)",
  "LS4 (unknown)",
];

/** A program that answers as tlapm does to `--version` and `--where`. */
function standIn(name: string, body: string): string {
  const file = join(dir, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}

const MODULES = ["a_proofs", "SpexProved_a"];

const PROVED = `(* created new "cache/a_proofs.tlaps/a_proofs.thy" *)
(* fingerprints written in "cache/a_proofs.tlaps/fingerprints" *)
File "./a_proofs.tla", line 1, character 1 to line 12, character 4:
[INFO]: All 6 obligations proved.
(* created new "cache/SpexProved_a.tlaps/SpexProved_a.thy" *)
File "./SpexProved_a.tla", line 1, character 1 to line 5, character 4:
[INFO]: All 2 obligations proved.
`;

describe("tlapm: finding the proof system", () => {
  it("finds none without SPEX_TLAPM, since no release is pinned, and says what to set", () => {
    assert.deepEqual(TLAPM_PINS, {});
    assert.deepEqual(findProofSystem({}), { kind: "none", cause: "no proof system: set SPEX_TLAPM to a tlapm executable" });
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: "  " }), { kind: "none", cause: "no proof system: set SPEX_TLAPM to a tlapm executable" });
  });

  it("uses the file SPEX_TLAPM names, as no pinned copy, with the version and the standard modules it names", { skip: process.platform === "win32" }, () => {
    const stdlib = join(dir, "stdlib");
    mkdirSync(stdlib, { recursive: true });
    const program = standIn("tlapm", `case "$1" in --version) echo "e4d66f4";; --where) echo "${stdlib}";; *) exit 2;; esac`);
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: program }), {
      kind: "found",
      program,
      version: "e4d66f4",
      stdlib,
      solvers: [],
      pinned: false,
      variable: "SPEX_TLAPM",
    });
  });

  it("names the solvers the proof system lists for --config, and none where that option fails", { skip: process.platform === "win32" }, () => {
    const stdlib = join(dir, "stdlib");
    mkdirSync(stdlib, { recursive: true });
    const config = join(dir, "config.txt");
    writeFileSync(config, CONFIG);
    const program = standIn(
      "tlapm-config",
      `case "$1" in --version) echo "e4d66f4";; --where) echo "${stdlib}";; --config) cat "${config}";; *) exit 2;; esac`,
    );
    const found = findProofSystem({ SPEX_TLAPM: program });
    assert.equal(found.kind, "found");
    assert.deepEqual(found.kind === "found" ? found.solvers : null, TRIAL_SOLVERS);
    const failing = standIn(
      "tlapm-noconfig",
      `case "$1" in --version) echo "e4d66f4";; --where) echo "${stdlib}";; --config) cat "${config}"; exit 3;; *) exit 2;; esac`,
    );
    const none = findProofSystem({ SPEX_TLAPM: failing });
    assert.deepEqual(none.kind === "found" ? none.solvers : null, [], "a --config that fails names no solver, though it printed some");
  });

  it("says what is wrong with the file SPEX_TLAPM names", { skip: process.platform === "win32" }, () => {
    const missing = join(dir, "no-such-tlapm");
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: missing }), {
      kind: "none",
      cause: `SPEX_TLAPM names ${missing}, which is no file — set it to a tlapm executable`,
    });
    const failing = standIn("failing", 'echo "no such option" >&2; exit 4');
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: failing }), {
      kind: "none",
      cause: `SPEX_TLAPM (${failing}) does not run as tlapm: --version ended with status 4: no such option — set SPEX_TLAPM to a tlapm executable`,
    });
    const ended = standIn("ended", 'echo "out of memory" >&2; kill -9 $$');
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: ended }), {
      kind: "none",
      cause: `SPEX_TLAPM (${ended}) does not run as tlapm: --version was ended before it finished: out of memory — set SPEX_TLAPM to a tlapm executable`,
    });
    const nowhere = standIn("nowhere", 'case "$1" in --version) echo "1.0";; --where) echo "/no/such/folder";; esac');
    assert.deepEqual(findProofSystem({ SPEX_TLAPM: nowhere }), {
      kind: "none",
      cause: `SPEX_TLAPM (${nowhere}) names /no/such/folder as its standard modules, which is no folder — set SPEX_TLAPM to a tlapm executable`,
    });
  });

  it("shows how discovery failed before the last line of a stack", { skip: process.platform === "win32" }, () => {
    const limit = "🧪".repeat(240);
    const cases = [
      ["--version", "  \r\n cause \r\ntrace\r\n last\t\r\n \r\n", ": cause … last"],
      ["--where", " \n \t\n", ""],
      ["--where", " same\ntrace\n same ", ": same"],
      ["--version", `${limit}\nend`, `: ${limit} … end`],
      ["--version", `${limit}a\n${limit}b`, `: ${"🧪".repeat(239)}… … ${limit}b`],
      ["--where", `${limit}a\n${limit}a`, `: ${limit}a`],
    ];
    for (const [option, message, diagnostic] of cases) {
      const bySignal = option === "--where";
      const program = standIn("discovery", `if [ "$1" != "${option}" ]; then echo 1.0; exit 0; fi
printf '%s' '${message}' >&2
${bySignal ? "kill -9 $$" : "exit 3"}`);
      const ended = bySignal ? "was ended before it finished" : "ended with status 3";
      assert.deepEqual(findProofSystem({ SPEX_TLAPM: program }), {
        kind: "none",
        cause: `SPEX_TLAPM (${program}) does not run as tlapm: ${option} ${ended}${diagnostic} — set SPEX_TLAPM to a tlapm executable`,
      });
    }
  });

  it("runs with fixed options and without the variables through which tlapm takes options", () => {
    assert.deepEqual(tlapmArgs("a_proofs", "SpexProved_a"), ["--strict", "--cache-dir", "cache", "a_proofs.tla", "SpexProved_a.tla"]);
    assert.deepEqual(tlapmEnv({ PATH: "/bin", TLAPM_CACHE_DIR: "/x", TLAPM_SMT_SOLVER: "z3", HOME: "/h" }), { PATH: "/bin", HOME: "/h" });
  });
});

describe("tlapm: the solvers it names", () => {
  it("reads each solver with its version from what --config prints, in order, without SMT and without a repeat", () => {
    assert.deepEqual(solversOf(CONFIG), TRIAL_SOLVERS);
    assert.deepEqual(solversOf(CONFIG.replace(/\n/g, "\r\n")), TRIAL_SOLVERS, "CRLF line ends alike");
    assert.deepEqual(solversOf(`${CONFIG}Z3 version == "Z3 version 4.8.9 - 64 bit"\n`), TRIAL_SOLVERS, "a solver named twice is named once");
  });

  it("names none in text that lists no solver's version", () => {
    assert.deepEqual(solversOf(""), []);
    const bare = CONFIG.split("\n").filter((line) => !/ version == /.test(line) || line.startsWith("SMT ")).join("\n");
    assert.ok(bare.includes('SMT version == "Z3 version 4.8.9 - 64 bit"'), "the SMT line stays");
    assert.deepEqual(solversOf(bare), [], "the SMT line alone names none, nor does tlapm's own version line");
  });
});

describe("tlapm: reading what it printed", () => {
  it("takes every obligation of every module proved, one obligation in the singular", () => {
    assert.deepEqual(tlapmVerdict(PROVED, 0, MODULES), { kind: "proved" });
    assert.deepEqual(tlapmVerdict(PROVED.replace("All 2 obligations proved.", "All 1 obligation proved."), 0, MODULES), { kind: "proved" });
  });

  it("takes a module's span wherever its MODULE line starts: after comment lines, or indented", () => {
    // Two comment lines before the MODULE line: tlapm's span starts at line 3.
    const later = PROVED.replace('File "./a_proofs.tla", line 1, character 1 to line 12, character 4:', 'File "./a_proofs.tla", line 3, character 1 to line 14, character 4:');
    assert.ok(later.includes("line 3, character 1 to line 14"));
    assert.deepEqual(tlapmVerdict(later, 0, MODULES), { kind: "proved" });
    // A MODULE line indented by two spaces: its span starts at character 3.
    const indented = PROVED.replace('File "./a_proofs.tla", line 1, character 1 to line 12, character 4:', 'File "./a_proofs.tla", line 1, character 3 to line 12, character 4:');
    assert.ok(indented.includes("line 1, character 3 to line 12"));
    assert.deepEqual(tlapmVerdict(indented, 0, MODULES), { kind: "proved" });
  });

  it("refuses a run that did not report a module, or reported none of its obligations, or ended otherwise", () => {
    const one = PROVED.slice(0, PROVED.indexOf('(* created new "cache/SpexProved_a'));
    assert.deepEqual(tlapmVerdict(one, 0, MODULES), {
      kind: "not proved",
      what: "said",
      place: null,
      words: "it did not report every obligation of SpexProved_a proved",
    });
    assert.equal(tlapmVerdict(PROVED.replace("All 6 obligations", "All 0 obligations"), 0, MODULES).kind, "not proved");
    assert.deepEqual(tlapmVerdict(PROVED, 3, MODULES), {
      kind: "not proved",
      what: "said",
      place: null,
      words: "it ended with status 3: [INFO]: All 2 obligations proved.",
    });
  });

  it("names the words of a run that ended badly, not the lines of its stack, and a run a signal ended", () => {
    const stack = [
      "(* loading fingerprints *)",
      "Fatal error: exception Not_found",
      'Raised at Stdlib__Hashtbl.find in file "hashtbl.ml", line 544, characters 13-28',
      'Called from Tlapm.main in file "tlapm.ml", line 9, characters 2-10',
      'Re-raised at Tlapm.main in file "tlapm.ml", line 12, characters 4-11',
      "(* done *)",
      "",
    ].join("\n");
    assert.deepEqual(tlapmVerdict(stack, 2, MODULES), {
      kind: "not proved",
      what: "said",
      place: null,
      words: "it ended with status 2: Fatal error: exception Not_found",
    });
    assert.deepEqual(tlapmVerdict(stack, null, MODULES), {
      kind: "not proved",
      what: "said",
      place: null,
      words: "it was ended before it finished: Fatal error: exception Not_found",
    });
  });

  it("names the place of a step it could not prove", () => {
    const failed = `Zenon error: exhausted search space without finding a proof
File "./a_proofs.tla", line 10, characters 21-22:
[ERROR]: Could not prove or check:
           ASSUME NEW CONSTANT Missing
           PROVE  RuleAt(state)
File "./a_proofs.tla", line 1, character 1 to line 12, character 4:
[ERROR]: 1/5 obligations failed.
There were backend errors processing module \`"a_proofs"\`.
File "./SpexProved_a.tla", line 1, character 1 to line 5, character 4:
[INFO]: All 2 obligations proved.
`;
    assert.deepEqual(tlapmVerdict(failed, 10, MODULES), {
      kind: "not proved",
      what: "failed",
      place: { module: "a_proofs", line: 10, col: 21 },
      words: "Could not prove or check:",
    });
  });

  it("refuses a proof omitted or missing though every obligation it had was proved", () => {
    const omitted = `Omitted proof at File "./a_proofs.tla", line 10, characters 21-27
File "./a_proofs.tla", line 1, character 1 to line 12, character 4:
[ERROR]: Proof incomplete in module "a_proofs": 0 missing, 1 omitted proof step(s).
File "./a_proofs.tla", line 1, character 1 to line 12, character 4:
[INFO]: All 4 obligations proved.
File "./SpexProved_a.tla", line 1, character 1 to line 5, character 4:
[INFO]: All 2 obligations proved.
`;
    assert.deepEqual(tlapmVerdict(omitted, 11, MODULES), {
      kind: "not proved",
      what: "omitted",
      place: { module: "a_proofs", line: 10, col: 21 },
      words: 'Omitted proof at File "./a_proofs.tla", line 10, characters 21-27',
    });
    const missing = omitted
      .replace('Omitted proof at File "./a_proofs.tla", line 10, characters 21-27', 'Missing proof at File "./a_proofs.tla", line 9, character 39')
      .replace("0 missing, 1 omitted", "1 missing, 0 omitted");
    assert.deepEqual(tlapmVerdict(missing, 11, MODULES), {
      kind: "not proved",
      what: "missing",
      place: { module: "a_proofs", line: 9, col: 39 },
      words: 'Missing proof at File "./a_proofs.tla", line 9, character 39',
    });
    // Even with exit status 0, such a line refuses.
    assert.equal(tlapmVerdict(`${PROVED}[ERROR]: something\n`, 0, MODULES).kind, "not proved");
    assert.equal(tlapmVerdict(`Proof incomplete\n${PROVED}`, 0, MODULES).kind, "not proved");
  });
});
