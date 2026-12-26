// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-243, DR-244 and DR-252: what the integration
 * suites share. They run the built CLI, with real TLC on the
 * machine's Java, in a made-up fixture project written to a temp
 * folder: a lock one user holds while others wait, which refuses a
 * take by a user already waiting and never queues a user twice, of
 * plain `.mjs` files, its items under `specs/packages/`, and a guard on it with
 * two translations, their proofs, one kept fault and an approval.
 * Each scenario changes one thing and runs in a folder of its own.
 *
 * The proofs are checked by the proof system that `SPEX_TLAPM` names
 * for the run of the tests. Where it names none, no download is
 * tried: every scenario then expects the proofs not accepted for
 * want of a proof system, in place of accepted (`PROVED`).
 *
 * The suites are several files, so that each stays well inside the
 * time the runner gives one file (`scripts/run-tests.cjs`) on a slow
 * runner too. This file holds no test: it is named as one so that it
 * stays out of the published package.
 */

import { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TLC_PIN, findTools, type Tools } from "./tlc.js";
import { findProofSystem } from "./tlapm.js";

export const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CLI = join(PACKAGE, "dist", "cli.js");
export const SPEX_VERSION = (JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")) as { version: string }).version;

export const GUARD = "lock-9";
export const HEADING = "Protect critical behavior on every change";

// ---------------------------------------------------------------
// The fixture project
// ---------------------------------------------------------------

export const SPDX = `<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
`;

export const STATEMENT =
  "While a user holds the lock, when another user takes it, the lock shall stay with its holder, refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.";
export const STATEMENT_SAID = STATEMENT.replace("[[lock-4](#lock-4)]", "[lock-4]");

export const WAITS = "a second taker waits";
export const GETS = "a second taker gets the lock";
export const NEXT = "the first waiting user is next";

export const SPEC = `${SPDX}
# lock: A Lock One User Holds

## Intent

This package defines a lock that one user holds while others wait.

## External Behavior

### lock-3

${STATEMENT}

### lock-4

When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.

## Verification

### lock-9

When \`spex verify\` checks the lock, it shall find that a held lock stays with its holder [[lock-3](#lock-3)], reading the rule by these cases:

- permitted — ${WAITS}: ann takes the free lock and gets it, and bob takes it;
  the lock is refused, stays with ann, and bob waits;
- forbidden — ${GETS}: the same two takes, ending with the lock granted;
- permitted — ${NEXT}: ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits.
`;

export const CODE = `const ORDER = ["ann", "bob", "cy"];

export function create() {
  return { holder: null, waiting: [] };
}

export function take(lock, who) {
  if (lock.holder === null) {
    lock.holder = who;
    return true;
  }
  if (!lock.waiting.includes(who)) lock.waiting.push(who);
  return false;
}

export function leave(lock) {
  lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  lock.holder = lock.waiting.shift() ?? null;
}
`;

export const BINDING_YAML = `format: 1
values:
  user:
    declared: [ann, bob, cy]
    order: text
events:
  take:
    params: { who: user }
    effect: { granted: bool, holder: user?, waiting: set of user }
  leave:
    params: { who: user }
    effect: { holder: user?, queue: 0..2 }
  reset: {}
files:
  - src
`;

export const BINDING_MJS = `import { create, leave, take } from "../../../src/lock.mjs";

export function start() {
  return { lock: create() };
}

export const events = {
  take(state, { who }) {
    const granted = take(state.lock, who);
    // A set may come back in any order.
    return { granted, holder: state.lock.holder, waiting: [...state.lock.waiting].reverse() };
  },
  async leave(state) {
    leave(state.lock);
    return { holder: state.lock.holder, queue: state.lock.waiting.length };
  },
  reset(state) {
    state.lock = create();
  },
};
`;

// Only the unpatched lock holds the runner in its exit handler, after
// it has written every observation and the completion line.
export const SLOW_EXIT = BINDING_MJS + `
import { readFileSync } from "node:fs";
if (readFileSync(new URL("../../../src/lock.mjs", import.meta.url), "utf8") === ${JSON.stringify(CODE)}) {
  process.once("exit", () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000));
}
`;

export const GUARD_YAML = `format: 1
binding: lock
limits: { seconds: 60 }
cases:
  - case: ${GETS}
    steps:
      - { event: take, params: { who: ann } }
      - { event: take, params: { who: bob }, effect: { granted: true } }
  - case: ${WAITS}
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
      - { event: take, params: { who: bob }, effect: { granted: false, holder: ann, waiting: [bob] } }
  - case: ${NEXT}
    steps:
      - { event: take, params: { who: ann } }
      - { event: take, params: { who: cy } }
      - { event: take, params: { who: bob } }
      - { event: leave, params: { who: ann }, effect: { holder: bob, queue: 1 } }
`;

/** A translation whose state is a record. */
export const TRANSLATION_A = `---- MODULE a ----
EXTENDS Declaration, Naturals, FiniteSets

\\* The model's state: who holds the lock, and who waits for it.
Start == [holder |-> Missing, waiting |-> {}]

\\* The holder does not take the lock again; anyone else may, a waiting user among them. Only the holder leaves.
Legal(s, e) ==
  CASE e.event = "take"  -> e.who # s.holder
    [] e.event = "leave" -> e.who = s.holder
    [] e.event = "reset" -> TRUE

After(s, e) ==
  CASE e.event = "take" ->
         IF s.holder = Missing
         THEN [holder |-> e.who, waiting |-> {}]
         ELSE [holder |-> s.holder, waiting |-> s.waiting \\cup {e.who}]
    \\* lock-4
    [] e.event = "leave" ->
         IF s.waiting = {}
         THEN [holder |-> Missing, waiting |-> {}]
         ELSE [holder |-> UserFirst(s.waiting), waiting |-> s.waiting \\ {UserFirst(s.waiting)}]
    [] e.event = "reset" -> Start

Effect(s, e) ==
  CASE e.event = "take" ->
         [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting]
    [] e.event = "leave" ->
         [holder |-> After(s, e).holder, queue |-> Cardinality(After(s, e).waiting)]
    [] e.event = "reset" -> <<>>

\\* lock-3, clause by clause.
When(e) == e.event = "take"
While(s, e) == s.holder # Missing /\\ s.holder # e.who
Shall(s, e, f) == ~f.granted /\\ f.holder = s.holder /\\ e.who \\in f.waiting
====
`;

/** The same items written otherwise: its state is a pair. */
export const TRANSLATION_B = `---- MODULE b ----
EXTENDS Declaration

\\* The model's state: the holder or Missing, then the users waiting.
Start == <<Missing, {}>>

Holder(s) == s[1]
Waiting(s) == s[2]

Legal(s, e) ==
  IF e.event = "take" THEN e.who # Holder(s)
  ELSE IF e.event = "leave" THEN e.who = Holder(s)
  ELSE TRUE

After(s, e) ==
  IF e.event = "take"
  THEN (IF Holder(s) = Missing THEN <<e.who, {}>> ELSE <<Holder(s), Waiting(s) \\cup {e.who}>>)
  ELSE IF e.event = "leave"
  THEN (IF Waiting(s) = {} THEN <<Missing, {}>>
        ELSE <<UserFirst(Waiting(s)), Waiting(s) \\ {UserFirst(Waiting(s))}>>)
  ELSE Start

Effect(s, e) ==
  LET n == After(s, e) IN
  IF e.event = "take" THEN [granted |-> Holder(s) = Missing, holder |-> n[1], waiting |-> n[2]]
  ELSE IF e.event = "leave" THEN [holder |-> n[1], queue |-> Cardinality(n[2])]
  ELSE <<>>

When(e) == e.event = "take"
While(s, e) == Holder(s) # Missing /\\ Holder(s) # e.who
Shall(s, e, f) == ~f.granted /\\ f.holder = Holder(s) /\\ e.who \\in f.waiting
====
`;

/** The proofs of translation a: the rule holds of its model's effect
 * in every state, so no invariant is needed. */
export const PROOF_A = `---- MODULE a_proofs ----
\\* The proofs of translation a: its model keeps the rule, for any users.
EXTENDS SpexStatements_a, TLAPS

\\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \\A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
`;

/** The proofs of translation b: its model keeps the rule, and its pair
 * holds what a's record holds along every run of the two. */
export const PROOF_B = `---- MODULE b_proofs ----
\\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \\A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After, T!Holder, T!Waiting

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\\* a's record and b's pair hold the same holder and the same users waiting.
Same(x, y) == x.holder = y[1] /\\ x.waiting = y[2]

\\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \\in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. F!UserFirst(x.waiting) = T!UserFirst(y[2]) BY Zenon DEF Same, F!UserFirst, T!UserFirst
<1>2. CASE e.event = "take" BY <1>2 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>3. CASE e.event = "leave" BY <1>1, <1>3 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>4. CASE e.event = "reset" BY <1>4 DEF Same, F!After, T!After, F!Start, T!Start
<1> QED BY <1>2, <1>3, <1>4 DEF Events

\\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \\in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1, Zenon DEF Same, Events, F!Effect, T!Effect, T!Holder, F!Cardinality, T!Cardinality
<1> QED BY <1>1 DEF AgreeAt, Same, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                   F!Shall, T!Shall, T!Holder, T!Waiting

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
`;

/** A defect the rule forbids: a take of a held lock is granted. */
export const FAULT = `A take of a held lock is granted.

diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -10,7 +10,7 @@
     return true;
   }
   if (!lock.waiting.includes(who)) lock.waiting.push(who);
-  return false;
+  return true;
 }

 export function leave(lock) {
`;

/** A defect the forbidden case does not reach: a waiting user's take is
 * granted while another user waits. */
export const WAITING_FAULT = `A waiting user's take is granted while another user waits.

diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -10,7 +10,7 @@
     return true;
   }
-  if (!lock.waiting.includes(who)) lock.waiting.push(who);
+  if (!lock.waiting.includes(who)) lock.waiting.push(who); else if (lock.waiting.length === 2) return true;
   return false;
 }

 export function leave(lock) {
`;

/** A defect the rule does not forbid: the lock passes to the last
 * waiting user. */
export const OTHER_FAULT = `The lock passes to the last waiting user.

diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -15,5 +15,5 @@

 export function leave(lock) {
   lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
-  lock.holder = lock.waiting.shift() ?? null;
+  lock.holder = lock.waiting.pop() ?? null;
 }
`;

export const SRC = "src/lock.mjs";
export const BINDING = "guards/bindings/lock";
export const DECLARATION = `${BINDING}/binding.yaml`;
export const MODULE = `${BINDING}/binding.mjs`;
export const TRANSLATIONS = `guards/${GUARD}/translations`;
export const A = `${TRANSLATIONS}/a.tla`;
export const B = `${TRANSLATIONS}/b.tla`;
export const PROOFS = `guards/${GUARD}/proofs`;
export const PROOF_A_FILE = `${PROOFS}/a_proofs.tla`;
export const PROOF_B_FILE = `${PROOFS}/b_proofs.tla`;
export const FAULT_FILE = `guards/${GUARD}/faults/grants-twice.patch`;
export const OTHER_FAULT_FILE = `guards/${GUARD}/faults/last-waiting.patch`;
export const GUARD_FILE = `guards/${GUARD}/guard.yaml`;
export const APPROVAL = `guards/${GUARD}/approval.json`;
export const RECORD = `guards/${GUARD}/checked.json`;
export const RECORD_FORMAT = 2;
/** The line of a run that wrote the guard's check record (guards-76). */
export const RECORD_WRITTEN = `  Check record: written, commit ${RECORD}`;
export const SPEC_FILE = "specs/packages/lock.md";

export const FILES: Readonly<Record<string, string>> = {
  [SPEC_FILE]: SPEC,
  [SRC]: CODE,
  [DECLARATION]: BINDING_YAML,
  [MODULE]: BINDING_MJS,
  [A]: TRANSLATION_A,
  [B]: TRANSLATION_B,
  [PROOF_A_FILE]: PROOF_A,
  [PROOF_B_FILE]: PROOF_B,
  [GUARD_FILE]: GUARD_YAML,
  [FAULT_FILE]: FAULT,
};

/** The model, worked out by hand. A state is the holder and the set
 * of the other users waiting: the free lock, and for each of three
 * holders the four sets of the other two: 13 states. From the free
 * lock 3 takes and a reset are legal. From each of the 12 held states
 * the takes of the 2 other users, a waiting one among them, the
 * holder's leave and the reset: 48. In all 52 steps. The rule applies
 * at a take of a held lock: 12 x 2 = 24. */
export const STATES = 13;
export const STEPS = 52;
export const APPLIED = 24;

export const CASES_OK = "  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case";
export const AGREE = "  Translations against each other: 2 translations, in agreement at every step TLC reached";
export const MODEL_OK = `  On the model: TLC ${TLC_PIN.version} checked every state the model of translation a reaches: ${STATES} states, ${STEPS} steps; the rule applied at ${APPLIED} steps`;
export const CODE_OK = `  On the code: ${STEPS} steps tested, each after a shortest sequence from a fresh start: each gave the model's effect`;
export const CASES_ON_CODE = "    the 2 permitted cases went as their steps state";
/** The records of the fixture's module, worked out by hand. Each of
 * the 52 steps comes after a shortest sequence: from the free lock 4
 * steps of 1 record; from a held lock with no one waiting 3 x 4 steps
 * of 2 records; with one waiting 6 x 4 steps of 3 records; with two
 * waiting 3 x 4 steps of 4 records: 4 + 24 + 72 + 48 = 148 records,
 * and 156 in 55 sequences with the three cases' 2, 2 and 4, the
 * forbidden case caused too. The rule applies at a take of a held
 * lock: 6 + 36 + 30 = 72 in the model's sequences, 1, 1 and 2 in the
 * cases: 76. Every step is reached. */
export const RECORDS_OK = `    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached ${STEPS} of the model's ${STEPS} steps`;
export const PASSED = "  Result: Rule proved, code validated";

/** The proof system the tests run with: the one `SPEX_TLAPM` names,
 * or why there is none. */
export const PROOF_SYSTEM = findProofSystem();
/** Whether the run of the tests has a proof system, so that the
 * fixture's proofs are accepted. Without one they are not, and a
 * guard that would pass is Inconclusive. */
export const PROVED = PROOF_SYSTEM.kind === "found";
/** Why the proofs are not accepted where the run has no proof system. */
export const NO_PROOF_SYSTEM = PROOF_SYSTEM.kind === "none" ? PROOF_SYSTEM.cause : "";
/** The proof system as the report names it. */
export const PROOF_VERSION = PROOF_SYSTEM.kind === "found" ? PROOF_SYSTEM.version : "";
/** The proofs line of the fixture as it is. */
export const PROOFS_OK = PROVED
  ? `  Proofs: accepted — the proof system ${PROOF_VERSION} proved, for any values, that each model keeps the rule and b agrees with a`
  : `  Proofs: not accepted — ${NO_PROOF_SYSTEM}`;
/** The fixture's result: Rule proved, code validated where there is a
 * proof system, else Inconclusive for want of one. */
export const RESULT_OK = PROVED ? PASSED : "  Result: Inconclusive";
/** What the result line has under it, before what it assumes, where
 * nothing else leaves the checks short: the proofs not accepted, where
 * the run has no proof system. */
export const PROOFS_CAUSE: readonly string[] = PROVED ? [] : [`    the proofs were not accepted: ${NO_PROOF_SYSTEM}`];
/** Why a guard that would pass does not, for want of a proof system. */
export const NOT_PROVED: readonly string[] = PROVED ? [] : ["the result is Inconclusive"];
export const ASSUMES = [
  "    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model",
  "             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault",
  "             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files",
  "             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII",
  `             the proof system${PROVED ? ` ${PROOF_VERSION}` : ""} and its solvers are sound: not checked`,
  "             the module reports every event truly and in order: checked in part, by each kept fault",
  "             the tests reach the behavior that matters: not checked; the module tries each step of the model once",
];
/** The proof system in the versions line. */
export const PROOF_NAMED = PROVED ? `the proof system ${PROOF_VERSION} (SPEX_TLAPM)` : "no proof system";
/** The solvers the proof system names, as `tlapm --config` prints
 * them, each with its version. */
export const PROOF_SOLVERS: readonly string[] = PROOF_SYSTEM.kind === "found" ? PROOF_SYSTEM.solvers : [];
/** The line under the versions line that names the solvers, where the
 * run has a proof system; none where it has none. */
export const SOLVERS: readonly string[] = PROVED
  ? [`    its solvers: ${PROOF_SOLVERS.length === 0 ? "it names none" : PROOF_SOLVERS.join(", ")}`]
  : [];
export const LIMITS = "    limits: 60 seconds for each run of a tool and each command";
export const FAULT_CAUGHT = [
  `  Kept fault grants-twice: caught at step 2 of the permitted case "${WAITS}"`,
  "    1. take who=ann -> granted=true holder=ann waiting={}",
  "    2. take who=bob",
  "       the model gives granted=false holder=ann waiting={bob}",
  "       the code gave   granted=true holder=ann waiting={bob}",
  "       forbidden by the rule",
];
/** The forbidden case, reproduced by the kept fault in the module's
 * sequence of it (guards-71). */
export const REPRODUCED = [
  `  Forbidden case "${GETS}": reproduced by kept fault grants-twice`,
  `    grants-twice: the module, the forbidden case "${GETS}"`,
];
/** The forbidden case where no kept fault reproduced it. */
export const NOT_REPRODUCED = `  Forbidden case "${GETS}": reproduced by no kept fault`;
/** The reason that follows from it. */
export const NOT_REPRODUCED_REASON = `forbidden case "${GETS}" reproduced by no kept fault`;

/** What a scenario changes: a path's new text, or null to remove it. */
export type Change = Record<string, string | null>;

export let scratch = "";
export let template = "";
export let tools: Tools;
let made = 0;

/** `stderr` is what a run printed there but the lines that say where it
 * is, which `progress` holds (guards-93). */
export type Ran = { code: number | null; stdout: string; stderr: string; progress: string[] };

/** A line that says where a run is. */
const PROGRESS = /^\S+ \(\d+ of \d+\): .*\n/gm;

/** Run the built CLI in `cwd` with a temp folder of its own and the
 * jar the suite found, and check that the run left nothing in that
 * temp folder. `env` holds further variables; one set to null is
 * taken away. */
export function spex(cwd: string, args: string[], options: { node?: string[]; env?: Record<string, string | null> } = {}): Promise<Ran> {
  const temp = mkdtempSync(join(scratch, "tmp-"));
  const env: NodeJS.ProcessEnv = { ...process.env, SPEX_TLC_JAR: tools.jar, TMPDIR: temp, TMP: temp, TEMP: temp };
  // The whole report, whatever the suite is run with (guards-95).
  delete env.SPEX_REPORT;
  for (const [name, value] of Object.entries(options.env ?? {})) {
    if (value === null) delete env[name];
    else env[name] = value;
  }
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, [...(options.node ?? []), CLI, ...args], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", failed);
    child.on("close", (code) => {
      try {
        assert.deepEqual(readdirSync(temp), [], `spex ${args.join(" ")} leaves no folder under the OS temp folder`);
        done({ code, stdout, stderr: stderr.replace(PROGRESS, ""), progress: (stderr.match(PROGRESS) ?? []).map((line) => line.trimEnd()) });
      } catch (error) {
        failed(error);
      }
    });
  });
}

export function write(dir: string, path: string, text: string | null): void {
  const file = join(dir, ...path.split("/"));
  if (text === null) {
    rmSync(file, { recursive: true, force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function read(dir: string, path: string): string {
  return readFileSync(join(dir, ...path.split("/")), "utf8");
}

/** A fresh copy of the fixture project with `change` made, approved
 * through the CLI unless told otherwise. */
export async function project(change: Change = {}, options: { approve?: boolean } = {}): Promise<string> {
  made += 1;
  const dir = join(scratch, `project-${made}`);
  cpSync(template, dir, { recursive: true });
  for (const [path, text] of Object.entries(change)) write(dir, path, text);
  if (options.approve !== false) {
    const approved = await spex(dir, ["approve", GUARD]);
    assert.equal(approved.code, 0, `the fixture's guard is approved: ${approved.stderr}`);
  }
  return dir;
}

/** `text` with `from` replaced by `to`; `from` must be there. */
export function swap(text: string, from: string, to: string): string {
  assert.ok(text.includes(from), `the fixture holds ${JSON.stringify(from)}`);
  return text.replace(from, () => to);
}

/** Every file under `dir` with the digest of its bytes; with
 * `records` false, every one but a guard's check record, the one file
 * `spex verify` writes in the project (guards-28). */
export function filesOf(dir: string, options: { records?: boolean } = {}): Record<string, string> {
  const found: Record<string, string> = {};
  const walk = (folder: string, prefix: string): void => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      const at = `${prefix}${name}`;
      if (options.records === false && /^guards\/[^/]+\/checked\.json$/.test(at)) continue;
      if (statSync(path).isDirectory()) walk(path, `${at}/`);
      else found[at] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk(dir, "");
  return found;
}

/** A guard's block of a report: from its first line to the blank line
 * after it. */
export function block(stdout: string): string[] {
  const lines = stdout.split("\n");
  const start = lines.findIndex((line) => line === GUARD || line.startsWith(`${GUARD} — `));
  assert.ok(start >= 0, `the report has a block for ${GUARD}:\n${stdout}`);
  const end = lines.indexOf("", start);
  return lines.slice(start, end < 0 ? undefined : end);
}

/** The lines under the line that starts with `opening`: those that
 * stand deeper. */
export function under(lines: string[], opening: string): string[] {
  const at = lines.findIndex((line) => line.startsWith(opening));
  assert.ok(at >= 0, `the block holds ${JSON.stringify(opening)}:\n${lines.join("\n")}`);
  const depth = lines[at].length - lines[at].trimStart().length;
  const found: string[] = [];
  for (const next of lines.slice(at + 1)) {
    if (next.length - next.trimStart().length <= depth) break;
    found.push(next);
  }
  return found;
}

export function lineOf(lines: string[], opening: string): string {
  const found = lines.find((line) => line.startsWith(opening));
  assert.ok(found !== undefined, `the block holds ${JSON.stringify(opening)}:\n${lines.join("\n")}`);
  return found;
}

/** Verify the fixture with `change` made and return the run and the
 * guard's block. The run leaves the project's files as they were. */
export async function verified(
  change: Change = {},
  options: { approve?: boolean; args?: string[]; env?: Record<string, string | null> } = {},
): Promise<Ran & { dir: string; lines: string[] }> {
  const dir = await project(change, options);
  const files = filesOf(dir, { records: false });
  const ran = await spex(dir, ["verify", ...(options.args ?? [])], { env: options.env });
  assert.deepEqual(filesOf(dir, { records: false }), files, "the project holds the same files with the same bytes but the check record");
  return { ...ran, dir, lines: block(ran.stdout) };
}

/** The time limits a scenario that waits for one is tried with. The
 * first is short, so the suite stays quick. The second is tried only
 * where a run that was not to reach the limit was stopped at the
 * first, as on a slow runner; it leaves a file whose scenarios wait
 * for the limit twice well inside the time the runner gives a file. */
export const SHORT_LIMITS = [12, 30];

/** Verify the fixture with the change made for a time limit, where
 * only what the scenario is about is to reach it. A report with a
 * line that `other` matches shows another run stopped at the limit:
 * the scenario is then tried with the longer one. */
export async function withinLimit(
  change: (seconds: number) => Change,
  other: RegExp,
): Promise<{ ran: Awaited<ReturnType<typeof verified>>; seconds: number; elapsed: number }> {
  for (const seconds of SHORT_LIMITS) {
    // The time of the run that is returned alone: one tried before it
    // with the shorter limit is no part of what the scenario shows.
    const started = Date.now();
    const ran = await verified(change(seconds));
    if (seconds === SHORT_LIMITS.at(-1) || !ran.lines.some((line) => other.test(line))) return { ran, seconds, elapsed: Date.now() - started };
  }
  throw new Error("no time limit to try");
}

/** Verify the fixture with `change` made, where it cannot be checked,
 * and return the lines under its name. */
export async function cannot(change: Change, env?: Record<string, string | null>): Promise<string[]> {
  const ran = await verified(change, { approve: false, env });
  assert.equal(ran.lines[0], GUARD, `a guard that cannot be checked prints its name alone: ${ran.stdout}`);
  assert.ok(ran.lines[1].startsWith("  Cannot be checked — "), ran.stdout);
  assert.ok(!ran.lines.some((line) => /Approval|Result|Passes|Does not pass/.test(line)), `and no result: ${ran.stdout}`);
  assert.equal(ran.code, 1, "a guard that cannot be checked exits 1");
  assert.ok(ran.stdout.endsWith("\n0 of 1 guards pass.\n"), "such a guard does not pass");
  return ran.lines.slice(1);
}

/** Whether no process of this number runs any more. */
export function gone(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return true;
  }
  if (existsSync("/proc/self/stat")) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      return stat.charAt(stat.lastIndexOf(") ") + 2) === "Z";
    } catch {
      return true;
    }
  }
  try {
    return execFileSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).trim().startsWith("Z");
  } catch {
    return true;
  }
}

/** Set the fixture up for the file's tests, and take it away after
 * them. Call once, at the top of a test file. */
export function useFixture(): void {
  before(async () => {
    // Real TLC on the machine's Java: without them the suite fails here, by name.
    try {
      tools = await findTools();
    } catch (error) {
      throw new Error(`the guards integration suites run real TLC and need Java and tla2tools.jar: ${(error as Error).message}`);
    }
    scratch = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-suite-")));
    template = join(scratch, "template");
    for (const [path, text] of Object.entries(FILES)) write(template, path, text);
  });

  after(() => {
    if (scratch !== "") rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });
}

/** What a run shows where the proofs are not accepted for `reason`:
 * the proofs line, the code tested all the same, the result
 * Inconclusive with the reason under it and no sequence, and the
 * guard not passing. Without a proof system the reason is that one,
 * unless `env` names a stand-in for it. */
export async function notAccepted(change: Change, reason: string, env?: Record<string, string | null>): Promise<void> {
  const ran = await verified(change, { env });
  const said = PROVED || env?.SPEX_TLAPM ? reason : NO_PROOF_SYSTEM;
  assert.equal(lineOf(ran.lines, "  Proofs:"), `  Proofs: not accepted — ${said}`, ran.stdout);
  assert.deepEqual(under(ran.lines, "  Proofs:"), [], "a proof that is not accepted prints no sequence");
  assert.equal(lineOf(ran.lines, "  On the code:"), CODE_OK, "the code is tested all the same");
  assert.equal(lineOf(ran.lines, "    the 2 permitted"), CASES_ON_CODE);
  assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
  assert.equal(under(ran.lines, "  Result:")[0], `    the proofs were not accepted: ${said}`);
  assert.equal(ran.lines.at(-1), "  Does not pass — the result is Inconclusive");
  assert.equal(ran.code, 1);
}

/** An empty Git configuration file in the suite's folder. It stands in
 * for the null device, which Git for Windows cannot read as its global
 * configuration (`unable to access '\\.\nul'`). */
export function emptyGitConfig(): string {
  const file = join(scratch, "empty.gitconfig");
  if (!existsSync(file)) writeFileSync(file, "");
  return file;
}

/** The environment of the suite's own Git commands: author and
 * committer set here, no configuration of the user or the system read,
 * so that no hook, template or signing key of the machine takes part. */
function gitEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: emptyGitConfig(),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Spex Suite",
    GIT_AUTHOR_EMAIL: "suite@example.invalid",
    GIT_COMMITTER_NAME: "Spex Suite",
    GIT_COMMITTER_EMAIL: "suite@example.invalid",
  };
}

/** Run Git in `dir` as the suite does, signing nothing, and return
 * what it printed. */
export function git(dir: string, args: string[]): string {
  return execFileSync("git", ["-c", "commit.gpgsign=false", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: gitEnv(),
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Commit everything in `dir` that Git does not ignore. */
export function commitAll(dir: string, message: string): void {
  git(dir, ["add", "-A"]);
  // Detached maintenance can remove .git/objects/maintenance.lock
  // between filesOf's directory listing and its stat of that entry.
  git(dir, ["-c", "maintenance.auto=false", "commit", "-q", "--allow-empty", "-m", message]);
}

/** Make `dir` a Git repository of its own and commit what it holds. */
export function repository(dir: string): void {
  git(dir, ["init", "-q"]);
  commitAll(dir, "the fixture");
}
