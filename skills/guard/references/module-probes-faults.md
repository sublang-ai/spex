<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The module, probes, kept faults and review note

The forms of what Step 5 of the skill writes, as `spex verify` reads them: a binding's module and probes, a guard's kept faults and the binding's review note.
The examples come from the worked guard of [formats.md](formats.md), `environments-56`, and, for probes, from the made-up lock of [translation-form.md](translation-form.md#an-example).

## Contents

- [The module: binding.mjs](#the-module-bindingmjs)
- [The probes](#the-probes)
- [Kept faults](#kept-faults)
- [The binding's review note](#the-bindings-review-note)

## The module: binding.mjs

Use the module when it can reach the relevant states through a real interface and observe a breach when the rule applies.
For a rule about a final result, read the actual return value or resource after the call. Prepare inputs through their real producer or check the fields the call relies on against that producer.

The example's module, `guards/bindings/installs/binding.mjs`, in outline, without the two helpers that write a package's release and read whose copy stands:

```js
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// The code under test, as the binding's command built it in the copy.
import { exportEnvironment } from '../../../dist/lib/environment/exports.js';

const PACKAGES = ['acme/kit', 'mid/kit', 'zeta/kit'];

// A fresh state for one sequence: an empty project under the OS temp folder.
export function start() {
  const root = mkdtempSync(join(tmpdir(), 'spex-guard-installs-'));
  mkdirSync(join(root, 'specs', 'packages'), { recursive: true });
  mkdirSync(join(root, '.git'));
  return { root };
}

// One function for each declared event: cause it, return what was observed.
export const events = {
  async install({ root }, { selected, providing }) {
    const packages = {};
    for (const name of PACKAGES) {
      rmSync(join(root, '.spex', 'packages', ...name.split('/')), { recursive: true, force: true });
      // `release` is a helper, not shown: it writes one package's release.
      if (selected.includes(name)) packages[name] = release(root, name, providing.includes(name));
    }
    const report = await exportEnvironment({
      root,
      lock: { format: 2, requests: '0'.repeat(64), packages },
      workingFolder: root,
      userHome: null,
      agents: [],
    });
    return {
      // `standing` is a helper, not shown: whose copy stands at the path.
      standing: standing(root),
      blocked: report.specs.filter((spec) => spec.state === 'blocked').map((spec) => spec.name),
    };
  },
};

// Optional; always called after a sequence.
export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
```

| Export | Called |
| --- | --- |
| `start()` | before each sequence, to return a fresh state of the module's own for that sequence |
| `events.<event>(state, params)` | to cause one declared event with its params, and return the effect observed |
| `stop(state)` | where exported, after each sequence, however it ended |

- The module is the one way a binding drives the code: a JavaScript module that Node loads from the copy.
- Each function may return at once or as a promise.
- An event function is given params in declared values, and returns an object with every declared effect field, each a value of its type. An event that declares no effect field may return nothing.
- The module runs from the copy, so it reaches the project's code by relative path alone.
- Every sequence starts from a fresh state. A run causes each permitted and forbidden case, then each step of the model after a shortest sequence to its state, and causes some sequences more than once: keep nothing between sequences outside what `start` returns, and let nothing depend on the clock, a random number or the order of a folder's listing.
- What the code does next must depend only on the events caused since `start`. Each step of the model is tried from one sequence, and another sequence to the same state of the model is taken to give the same effect.
- Where the behavior depends on a clock or a restart, make that an event the module causes.
- The commands and the copy's process are given the OS temp-folder variables pointing inside the copy's own fresh folder, so what the module leaves under the OS temp folder goes with the copy.
- The module reports what the code did. It never holds what should have happened.
- A **failing binding** is a binding's folder with no `binding.mjs` and a declaration with no `tests` (`no binding.mjs and no tests`), a declaration that names no `files`, a copy that cannot be made, a command that cannot start or ends with a non-zero status, a module that does not load, a missing `start` or event function, a `stop` that is no function, a function that throws, a returned value that is not the declared effect, or a process that ends before every sequence was caused. It makes the result `Inconclusive` and never counts as catching a kept fault. A path its cause names inside the copy is printed relative to the copy, as `src/lock.mjs`, never with the copy's own temporary folder.

### An outside action during a call

Spex awaits each event handler before starting the next.
The `installs` module above reads the file after `exportEnvironment` returns.
Suppose a different project's async `install(file, confirm)` already awaits confirmation after staging.
It must preserve a file another writer creates before confirmation.
Let the module control the existing `confirm` argument.
Never add a hook to project code.

1. `stage` saves the install promise and a release function in the sequence's state. Wait for the staging signal or the call to settle, whichever comes first. At the signal return `{ status: 'paused' }` with the install still pending. Return a modeled failure as a declared effect, here `full` for `ENOSPC`. Let an unexpected error throw as a failing binding.
2. `create` writes the other writer's bytes to the destination and reads them back while the install is paused.
3. `finish` releases the wait, awaits the install and reads the destination to see whose bytes remain.
4. In `stop(state)`, release any pending call and wait for it to settle, ignoring its rejection during cleanup. This applies even if a handler failed or the sequence ended after `stage`.

For a control, Spex drives `stage` then `finish` if that is the shortest path it picks for the step ending in `finish`.
If the rule and model allow that sequence but Spex misses it, add a permitted case with the person.

In this `binding.mjs` sketch, imports and synchronous file helpers are omitted.
`freshDestination` gives a path in a new temporary folder and `cleanUp` removes that folder.
`createIfAbsent` returns whether it created the file.
`readBack` reads the actual contents or returns `null` if absent.

```js
export function start() {
  return { file: freshDestination() };
}

export const events = {
  async stage(s) {
    const staged = Promise.withResolvers();
    const go = Promise.withResolvers();
    s.release = () => go.resolve(true);
    s.call = install(s.file, () => {
      staged.resolve('paused');
      return go.promise;
    }).then(() => 'done', error => {
      if (error.code === 'ENOSPC') return 'full';
      throw error;
    });
    return { status: await Promise.race([staged.promise, s.call]) };
  },
  create(s) {
    const created = createIfAbsent(s.file, 'outside');
    return { created, contents: readBack(s.file) };
  },
  async finish(s) {
    s.release();
    const status = await s.call;
    return { status, contents: readBack(s.file) };
  },
};

export async function stop(s) {
  s.release?.();
  if (s.call) await Promise.allSettled([s.call]);
  cleanUp(s.file);
}
```

A timer cannot establish this order.
If the implementation chooses the order, run a real test with a controllable dependency and use probes to record the order in which the actions take effect.

## The probes

Use **probes** for effects whose timing or order the implementation controls, or histories the project's tests reach that the module cannot reproduce faithfully.
Record the effect where it becomes observable, including any modeled refusal or failure. To cover every writer to a resource, record the relevant changes in the order they take effect and identify any path that can bypass the observation.
A probe is a small file in the code's language, compiled or loaded only in tests, that writes one line for each event the code completes.
Every file whose code writes a line or works out what one holds is a probe, and the declaration names each: a helper the tests call to cause an event and record it is one.
A test that only calls the probes, with the values each event is caused with, is none; a test that gives a probe what the code returned, or causes an event other than through a probe, is one.
So keep the code's instance inside the helper, and the tests stay free to change.

Where the binding has probes, trace each recorded field through the files the probe imports directly or indirectly and the callers that pass observed values to the probe.
Stop at the code under test. A value the product computes is the effect you observe.
Every source file listed under `probes` must be compiled or loaded only in tests.
Never list a file the product loads. Spex excludes probes from the code the rule depends on.

Suppose the lock probe below imports `dist/observe.js` to compute `queue` from `lock.waiting.length` on `leave`.
If the build compiles that helper from `test/observe.ts`, list `test/observe.ts` under `probes` and make sure `files` includes it or its folder.
If a test calls `take` and passes its return value to the probe as `granted`, list that test too.
A test that only calls the probe with `who` stays out of `probes`.

`spex verify` runs the project's tests on the copy with the probes on, reads the lines they wrote and has TLC walk each **sequence of records** through the model.
Use both the module and probes when the project's tests supply additional histories of the same events and effects.
The module drives the cases and model steps. TLC checks each sequence from its own start and the report identifies its source.

| `binding.mjs` | `tests` | The binding has | Permitted cases are seen |
| --- | --- | --- | --- |
| yes | no | a module | through the module |
| no | yes | probes | in a sequence of the tests that opens with the case |
| yes | yes | both | through the module |
| no | no | neither | a failing binding, `no binding.mjs and no tests` |

Check whether two actions could count toward the same case.
For example, if a probe records both editing a file and replacing its folder as `put` with the same params, either sequence can open with the steps of a replacement case.
If the rule or case distinguishes these actions, use separate events such as `edit` and `replace` or a param that identifies the actual action.
Check that an edit alone can neither satisfy a permitted replacement case nor reproduce a forbidden one on a kept fault's copy.
To add an event or param, return to Step 2 to revise the declaration and have all translations drafted again in Step 3.

### The three lines

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

| Key | In | Value |
| --- | --- | --- |
| `spex` | every line | `"start"`, `"record"` or `"end"` |
| `seq` | every line | the sequence: a string of 1 to 200 characters, the same on all its lines and on no other sequence's line in the same file |
| `n` | every line | the line's place: `0` on the start, `1` on the first record, one more on each record after it, and one more than the last record's on the end |
| `test` | a start, optional | a string for people: the test that made the fresh start |
| `event` | a record | a declared event's name |
| `params` | a record | a value for every declared param and no other; may be left out where the event declares none |
| `effect` | a record | a value for every declared effect field and no other; may be left out where the event declares none |

- A line holds no other key, and keys may stand in any order.
- The order of lines in a file is not read: `seq` and `n` alone place a line.
- A value is written as in [Types and values](formats.md#types-and-values), but a value of a `values` set may be any string that can be a value, not only a declared one: printable ASCII, not empty, no space at either end, and none of `none`, `true` and `false`. A whole number stays in its declared range.
- A start stands where a test makes the code fresh, in the state the model starts in; the end in the test's tear-down.

### Where the lines go

| Question | Answer |
| --- | --- |
| Where | the folder `SPEX_RECORDS` names: an absolute path, empty when the tests start, which every process the tests start inherits |
| When a probe is on | when `SPEX_RECORDS` is set and not empty; otherwise it writes nothing, so the project's own runs of its tests are as before |
| Which file | one for each process, directly in that folder, named `<name>.jsonl`; `<pid>.jsonl` is the usual one |
| How | each line appended whole by one write: one JSON object, UTF-8, ended by LF |
| Tests that run at once in one process | they share the file; the probe keeps one counter for each sequence, and guards counter and write with one lock where the language runs threads |
| Two processes | each has its own file, and each may number its sequences from 1: a sequence is one `seq` of one file |

### A sequence, and when it is whole

A **sequence** is the lines of one file that share a `seq`.
It is **whole** where place 0 holds its one start, its highest place its one end, and every place between one record that is not refused.
A sequence that is not whole is named in the report with why, as `place 2 is missing` or `it has no end`; its records before the first gap are judged, none where it has no start, and the result is `Inconclusive` unless a higher one was found.
A line that cannot be read, or that does not match the declaration, is **refused**, named by its file and line ([results.md](results.md#why-a-result-is-inconclusive)); it spoils its own sequence from its place on, and no other.
Name a sequence by its test: the report names it as `"<test>" (<file>, seq "<seq>")`.

### A probe in ten lines

In JavaScript, the probe of the binding below:

```js
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const folder = process.env.SPEX_RECORDS;
const places = new Map();
export function line(spex, seq, rest = {}) {
  if (!folder) return;
  const n = (places.get(seq) ?? -1) + 1;
  places.set(seq, n);
  appendFileSync(join(folder, `${process.pid}.jsonl`), `${JSON.stringify({ spex, seq, n, ...rest })}\n`);
}
```

In Python, where tests may run in threads:

```python
import json, os, threading
_dir, _lock, _n = os.environ.get("SPEX_RECORDS"), threading.Lock(), {}
def line(kind, seq, **rest):
    if not _dir: return
    with _lock:
        _n[seq] = n = _n.get(seq, -1) + 1
        with open(os.path.join(_dir, "%d.jsonl" % os.getpid()), "a", encoding="utf-8") as f:
            f.write(json.dumps({"spex": kind, "seq": seq, "n": n, **rest}) + "\n")
```

Each is called as `line("start", seq, test=…)`, `line("record", seq, event=…, params=…, effect=…)` and `line("end", seq)`, the JavaScript one with an object for the rest.
The same lock written in Python, with this probe in `py/probe.py`, `files: [py]` and `tests: [python3, py/test_lock.py]`, passes the same guard as the JavaScript one below.

### A binding with probes alone

The made-up lock of [A translation](translation-form.md#a-translation), checked through the project's tests by a second guard item, `lock-10`, which reads as `lock-9` does but for `through the project's tests`, on the binding `lock-tests`.
Its declaration, `guards/bindings/lock-tests/binding.yaml`, holds the same `values` and `events` as the binding `lock`, then:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

`test/lock-probe.mjs` is the ten-line probe above.
`test/probed.mjs` gives each test a fresh lock whose takes and leaves are one sequence, reading each effect from the lock itself:

```js
import { create, leave, take } from "../src/lock.mjs";
import { line } from "./lock-probe.mjs";

let sequences = 0;

// A fresh lock for the test t: its takes and leaves are one sequence.
export function probed(t) {
  const lock = create();
  const seq = String(++sequences);
  line("start", seq, { test: t.name });
  t.after(() => line("end", seq));
  return {
    take(who) {
      const granted = take(lock, who);
      line("record", seq, { event: "take", params: { who }, effect: { granted, holder: lock.holder, waiting: [...lock.waiting] } });
      return granted;
    },
    leave(who) {
      leave(lock);
      line("record", seq, { event: "leave", params: { who }, effect: { holder: lock.holder, queue: lock.waiting.length } });
      return lock.holder;
    },
  };
}
```

The project's tests, `test/lock.test.mjs`, one for each permitted case and one more:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { probed } from "./probed.mjs";

test("a second taker waits", (t) => {
  const lock = probed(t);
  assert.equal(lock.take("ann"), true);
  assert.equal(lock.take("bob"), false);
});

test("the first waiting user is next", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("cy");
  lock.take("bob");
  assert.equal(lock.leave("ann"), "bob");
});

test("a lock left free", (t) => {
  const lock = probed(t);
  lock.take("bob");
  lock.leave("bob");
  assert.equal(lock.take("cy"), true);
});
```

- The first two tests each open with a permitted case's steps, so each case is seen. A case the tests reach only in the middle of a sequence is not seen.
The first test also opens with the forbidden case's steps, so on the copy with the kept fault `grants-twice` it reproduces that case ([Kept faults](#kept-faults)).
- Both files take part in writing the lines, so both are probes: a kept fault may change neither. A kept fault that changed `test/probed.mjs` alone could have the tests report a take as granted while the lock refuses it.
- `test/probed.mjs` holds the lock, so a test can cause an event only through it, and `test/lock.test.mjs` is no probe.
- The tests' own code, `test/lock.test.mjs`, may change freely: the report's counts say how much of the model the tests reach.
- The probe changes nothing the lock does and holds no expected outcome.

## Kept faults

A kept fault is a unified diff as `git diff` writes it, in `guards/<guard>/faults/<name>.patch`.
A guard needs a kept fault for every forbidden case: one that **reproduces** the case, so that on its copy the code does what the case says must never happen and the rule forbids it there. One fault may reproduce several forbidden cases.

- Its paths are from the root. Each path it names is a file of the code the rule depends on: one of the binding's `files` or under one of them, and, where the declaration names `code`, one of its paths or under one, with no `node_modules` or `.git` part, and no probe, by its path, through a link or by a name that differs only in case: a kept fault plants a defect in the code a run copies, never in the binding, a probe or an installed dependency.
- Any other path is an error when the guard loads: `Cannot be checked — guards/<guard>/faults/<name>.patch: <path> is not among the binding's files`, `… <path> is not among the code the rule depends on`, or, for a probe, `… <path> is a probe of the binding; a kept fault changes the code, never the binding`.
- It changes text files that exist. A patch that is no unified diff, that adds, removes or renames a file, or whose hunk has more lines than its header's counts say, is an error when the guard loads, naming the file and, unless it holds no change at all, the line.
- Text before the first `diff --git` or `--- ` line is its description, for people; the report names a kept fault by its file's name.
- `spex` applies it itself, without Git, to a copy: each hunk at the line it states, else at the nearest place where its context lines and removed lines match, the earlier of two equally near. Applying it never writes to a file outside the copy.

The example has three kept faults, one for each forbidden case: `first-by-org.patch`, `every-claimant-blocked.patch` and `unselected-reported-blocked.patch`. `guards/environments-56/faults/first-by-org.patch` restores a defect the project once had, and reproduces the case "a later arrival takes the path":

```diff
Restores the behavior before 6000e8c: the path goes to the first package by <org>, even over a standing copy.

diff --git a/src/lib/environment/exports.ts b/src/lib/environment/exports.ts
--- a/src/lib/environment/exports.ts
+++ b/src/lib/environment/exports.ts
@@ -663,18 +663,10 @@
     if (!held.has(path) && standingMarker(root, path)?.name === name) held.set(path, name);
   }
 
-  // 1. The basename's claim: the package whose copy stands at the path,
-  //    else the first in name order.
-  const standsFor = (source: SpecSource): boolean => {
-    const path = placedSpecPath(source.id);
-    const digest = digestOf(path);
-    if (digest === null || digest === NOT_A_FILE) return false;
-    return previous[source.name]?.path === path || standingMarker(root, path)?.name === source.name;
-  };
-  const claimants = [...ordered].sort((a, b) => Number(standsFor(b)) - Number(standsFor(a)) || byName(a, b));
+  // 1. The basename's claim: the first in name order.
   const claims = new Map<string, SpecSource>();
   const blocked = new Set<string>();
-  for (const source of claimants) {
+  for (const source of ordered) {
     const path = placedSpecPath(source.id);
     if (claims.has(path) || held.has(path)) blocked.add(source.name);
     else claims.set(path, source);
```

Plant or restore defects only on copies.
Never change the project's own code to make a fault reproducible.

1. Make independent copies of the files outside the project. Edit only the copies.
2. Compare each original with its edited copy. Save the unified diff in `guards/<guard>/faults/<name>.patch`, using `--- a/<path>` and `+++ b/<path>` with the same project-relative path.
3. Put the description before the diff.

To restore a past defect that commit `<fix>` corrected: `git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > guards/<guard>/faults/<name>.patch`, then add the description.
The two prefix options make the patch read the same under any Git setting.
Where the clone does not hold that commit, as a shallow clone may not, or the patch no longer applies to today's code, plant the same defect on a copy as above.
A patch that applies at other lines than it states needs no change.
Without Git, write the diff by hand in the form above.

Prefer one defect. Try removing each independent change and check whether the fault still reproduces its cases and tests the intended observation.
For example, two checks may independently reject the same duplicate grant. If both must fail, explain why in the patch description.
Catching the combination shows the observation detects the combined failure. It says nothing about either change in isolation.

A kept fault must leave the code building and the binding working: it changes what the code does, not whether it runs.
It must make the code give an effect the rule forbids, with the declared values, at a step of the model or of a case, or at a record the tests write.
A kept fault that only makes the code differ from the model, in a way the rule does not forbid, is not caught.
On each copy Spex checks the sequence the module causes for the forbidden case and every test sequence that opens with its steps.
Every step must give the values of all the fields it states, and TLC must say `"forbidden"` at the case's last step under every translation that judges the sequence.
If the project's own code does this, the report says `the code as it stands does this` and names the first such sequence. No fault gets credit for that case.
Otherwise the report names each fault that reproduces the case through a violation absent from the project's own code, with its first such sequence, or says `reproduced by no kept fault` (see [results.md](results.md#kept-faults-and-forbidden-cases)).
Where a rule holds throughout a call and a breach can disappear before return, choose a fault that breaks the rule during the call and restores the expected state before return. Locate the forbidden intermediate effect in the sequence that caught it.

## The binding's review note

At Step 5, write or reuse `guards/bindings/<binding>/review.md`. Name the actor and source of each declared event, including outside actions that prepare state. Name each party the code calls and what the model takes from it. Identify where and when the test reads the actual effect and why that observation can expose a breach. Put any guard-specific reason under that guard's name in the shared note.
Trace each `Effect` and `After` branch to the code and each rule operator to its clause. Show which distinctions the model needs to expose a plausible wrong decision.
Under the guard's name, give each entry of the account its place or the reason it is left out, each path folded into another what is kept or what shows nothing is lost, and each open entry or difference, as [the account](account.md#record-it-in-the-review-note) says.

List untested paths separately from paths the observation cannot see.
Suppose the CLI and a background job both call `save`.
Tests through the CLI alone may reach every model step while leaving the background job untested.
A probe on `save` could see a write from either caller, but a recovery routine that writes directly to the file bypasses the probe even if the tests run it.

For a rule about every call, show where the paths through different entry points meet before the effect. Account for every writer, paths that bypass the observation and what prevents overlapping calls if they cannot happen.
Name the source of each param and when it is read. For example, record the reply a service actually sent and observe a subsequent attempt separately. Let `After` carry the reply forward where the rule depends on it.
To claim no write during an attempt, show what began and ended that attempt and how you observed all writes throughout. Consecutive record numbers cannot reveal a write that never reached the probe.

Keep the note current when the mapping changes. Independent Drafters receive only their usual inputs. For a binding without a note, write it. The CLI needs no note to load or check a guard.
