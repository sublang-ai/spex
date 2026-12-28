<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The module, kept faults and review note

The forms of what Step 5 of the skill writes, as `spex verify` reads them, and the rules for writing it: a binding's module, a guard's kept faults and the binding's review note.
The probes, for a binding that has them, are in [probes.md](probes.md).
The examples come from the worked guard of [formats.md](formats.md), `environments-56`.

## Contents

- [The module: binding.mjs](#the-module-bindingmjs)
- [How the cases are seen](#how-the-cases-are-seen)
- [Kept faults](#kept-faults)
- [The binding's review note](#the-bindings-review-note)

## The module: binding.mjs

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

## How the cases are seen

A module drives the cases and the steps of the model.
Where the binding has probes, `spex verify` runs the project's tests on the copy with the probes on and reads the lines they wrote.
TLC walks each **sequence of records** through the model from the sequence's own start, and the report identifies its source.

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

To report that something did not happen, observe the whole of an actual, bounded attempt at every point the effect could occur.
For example, an empty queue when a refused request returns does not show that no notification was sent: a consumer may already have taken it.

## Kept faults

A kept fault is a unified diff as `git diff` writes it, in `guards/<guard>/faults/<name>.patch`.
A guard needs a kept fault for every forbidden case: one that **reproduces** the case, so that on its copy the code does what the case says must never happen and the rule forbids it there. One fault may reproduce several forbidden cases.

A kept fault must leave the code building and the binding working: it changes what the code does, not whether it runs.
It must make the code give an effect the rule forbids, with the declared values, at a step of the model or of a case, or at a record the tests write.
A kept fault that only makes the code differ from the model, in a way the rule does not forbid, is not caught.
On each copy Spex checks the sequence the module causes for the forbidden case and every test sequence that opens with its steps.
Every step must give the values of all the fields it states, and TLC must say `"forbidden"` at the case's last step under every translation that judges the sequence.
If the project's own code does this, the report says `the code as it stands does this` and names the first such sequence. No fault gets credit for that case.
Otherwise the report names each fault that reproduces the case through a violation absent from the project's own code, with its first such sequence, or says `reproduced by no kept fault` (see [results.md](results.md#kept-faults-and-forbidden-cases)).

The patch itself:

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

To plant a defect:

1. Make independent copies of the files outside the project. Edit only the copies.
2. Compare each original with its edited copy. Save the unified diff in `guards/<guard>/faults/<name>.patch`, using `--- a/<path>` and `+++ b/<path>` with the same project-relative path.
3. Put the description before the diff.

To restore a past defect that commit `<fix>` corrected: `git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > guards/<guard>/faults/<name>.patch`, then add the description.
The two prefix options make the patch read the same under any Git setting.
Where the clone does not hold that commit, as a shallow clone may not, or the patch no longer applies to today's code, plant the same defect on a copy as above.
A patch that applies at other lines than it states needs no change.
Without Git, write the diff by hand in the form above.

## The binding's review note

The note is `guards/bindings/<binding>/review.md`. For each declared event, identify who performs it, point to the implementation or outside action, and name the source of each param and when it is read. For setup, say what it prepares. Name each party the code calls and what the model takes from it. For an observation, say what the test reads, where and when it reads it and why it can reveal a breach. Put any guard-specific reason under that guard's name in this shared note.
Trace each `Effect` and `After` branch to the implementation and `When`, `While` and `Shall` to the item. Say which distinctions the model preserves and name a plausible wrong decision each observation would expose.
Under the guard's name, give each entry of the account its place or the reason it is left out, each path folded into another what is kept or what shows nothing is lost, and each open entry or difference, as [the account](account.md#record-it-in-the-review-note) says.
Say why each path under `apart` holds a sink and is no code the rule depends on.

Keep two lists: the known relevant paths the tests did not exercise, and the paths the observation cannot see.
Suppose the CLI and a background job both call `save`.
Tests through the CLI alone may reach every model step while leaving the background job untested.
A probe on `save` could see a write from either caller, but a recovery routine that writes directly to the file bypasses the probe even if the tests run it.
With probes alone, account for the steps of the model the tests do not reach: those the code cannot bring about, those that differ only in history the code does not keep, and those left untried.

Show where the paths through different entry points meet before the effect, any paths that bypass the observation and what enforces serialization where claimed. For a rule about every call, account for every writer.
For a claim about every change to a resource, explain how you checked that the observation covers all relevant writers. Record any paths that can bypass it and limit the claim accordingly.
For a param that is a reply, record the one a service actually sent and observe a subsequent attempt separately. Let `After` carry the reply forward where the rule depends on it.
To claim that something, such as a write, did not happen during an attempt, show what began and ended that attempt and how you observed the whole of it.

If an existing binding lacks a note, write it. Independent Drafters receive only their usual inputs. The CLI needs no note to load or check a guard.
