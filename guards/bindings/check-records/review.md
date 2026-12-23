<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the check record tests observe

The [tests](runs.test.mjs) follow successive calls to [`checkGuard`](../../../src/guards/verify.ts) on the [lock fixture](../../../src/guards/guards-fixture.test.ts).
Each sequence starts in a fresh directory without a check record, and an earlier record always comes from a preceding call in the same sequence.
The fixture omits its module and fault, so a run can earn a `model` part without approval or code validation.
The tests import the copy's build and fixture by relative paths; their only outside tools are Java and TLC.
The fixture's sources, [`guards-fixture.test.ts`](../../../src/guards/guards-fixture.test.ts), whose texts make the editions the probe prepares and digests, and [`guards-record-fixture.test.ts`](../../../src/guards/guards-record-fixture.test.ts), whose `recordOf` and `mapDigest` work out `recorded`, are probes the declaration names beside the two in this folder.

| Event | Who acts | What the probe prepares or observes |
| --- | --- | --- |
| `begin(files, full)` | The [probe](probe.mjs) puts the edition `files` of one model file on disk and reads it back, then calls `checkGuard` with `full`. | Spex reads the record and compares the files as they stand; nothing is observed. |
| `load(files)` | The [test hooks](tools.mjs) place the edition `files` just before the real [`loadGuard`](../../../src/guards/files.ts) reads it, and check, after it returns, that it read that edition. | `skipped`: whether `checkGuard` asked the model adapter for the step table alone, compared with the report's `notRunAgain`, the form checks, the case and comparison calls and whether proofs were asked for. |
| `finish(files, outcome)` | The hooks place the edition `files` right after the load returns, before `checkGuard` resumes; the stand-ins give the tool `outcome`, outcome 0 by one of its causes: the comparison stopped, the translations differing, a case not as marked, the case check stopped, or, on a full search, the rule applying at no step of the model, the rule broken on it or the search stopped. | `recorded`: after `checkGuard` returns, the probe reads `checked.json` with the suite's [`recordOf`](../../../src/guards/guards-record-fixture.test.ts) and names the edition whose digest its `model` part holds. The probe digests both editions itself, from the fixture's text, all three item texts included; an unknown digest stays a distinct value. |

Each param is an input the probe chooses; each effect is read from what `checkGuard` did or wrote, never from what a case expects.
The record is read only at return, so a write that is later undone inside one call would not be seen; `keepRecord` writes once, at the end.

## guards-80

[The rule](../../../specs/packages/guards.md#guards-79) is about which model files a check record names as checked.
The two edits bracket the load without depending on how fast the process runs: one just before `loadGuard` reads the files, one just after it returns.
The matrix of [runs.test.mjs](runs.test.mjs) varies the second proof file over no record, a record of either edition, full and ordinary runs, every placement of an edit and the tool outcomes, outcome 0 once for each of its seven causes.
Four longer sequences vary, one at a time, the second translation, the guard file, the declaration and the cited item.

`skipped` is kept as an observed effect of `load` because what a run records depends on it: a run that takes steps 4, 5 and 9 from the record keeps the record's own `model` part.
Whether a run should skip is not this rule's concern; the model only says what the code does there.

| Kept fault | Defect | Forbidden cases it reproduces |
| --- | --- | --- |
| [later-read](../../guards-80/faults/later-read.patch) | the start digest taken by reading the files again after the load, so an edit just after the load is digested as if loaded | an edit inherits the result |
| [partial-check](../../guards-80/faults/partial-check.patch) | a completed model search counted for the record whatever the comparison, the cases and the proofs found | an unproved rule counts, a failed check counts |
| [proofs-ignored](../../guards-80/faults/proofs-ignored.patch) | a run counted as established without its proofs being accepted | an unproved rule counts |
| [cases-ignored](../../guards-80/faults/cases-ignored.patch) | a case not as marked counted as passing, so the run goes on to the proofs and counts as established | a failed check counts |
| [applied-ignored](../../guards-80/faults/applied-ignored.patch) | a model on which the rule applies at no step counted as checked, both where the run decides on the proofs and where it counts as established | a failed check counts |
| [differ-ignored](../../guards-80/faults/differ-ignored.patch) | translations that differ counted as agreeing, in both places | a failed check counts |
| [broken-ignored](../../guards-80/faults/broken-ignored.patch) | a model on which the rule is broken counted as checked, in both places | a failed check counts |
| [unfinished-ignored](../../guards-80/faults/unfinished-ignored.patch) | a model search that stopped counted as checked, in both places | a failed check counts |

## Stand-ins

Only the copy's `verify.js` sees the test hooks, through a module resolve hook on its imports of `./files.js`, `./checks.js` and `./proofs.js`.
The real `loadGuard` runs between the two edits.
The model adapter runs the real TLC once, on the fixture's first translation, and serves that step table to every later call: no edit changes the first translation or the declared vocabulary.
On a full search whose outcome 0 has one of the model's causes, it serves instead the table with the rule applying at no step, a model on which the rule is broken, or a search that stopped.
For the rest, stand-ins give each translation's form as correct, the cases as marked, failing or stopped, the comparison in agreement, differing or stopped, and the proofs accepted or refused.
No stand-in supplies a digest, a record, a skip decision or whether the run established the model part: those are the code's.

## Not driven

- The CLI entry in [`commands.ts`](../../../src/guards/commands.ts): the tests call `checkGuard` directly, so the run-wide setup, the order of guards and the report printing are not exercised here.
- The real form check, case check, comparison and proof adapters, and a translation whose form is refused at step 4: a breach in how a real tool's refusal becomes `established` inside them would go unseen, and a refused form, which makes the guard `Cannot be checked` and leaves its record as it was, is in no sequence; the [CLI integration suites](../../../src/guards/guards-record-load.integration.test.ts) exercise those with real tools.
- A guard with one translation, which has no comparison: the fixture always has two.
- A run whose code refutes the model, where Spex may skip the proofs and must then write no `model` part of its own: the fixture has no module, so no sequence reaches it. The [CLI suite](../../../src/guards/guards-code.integration.test.ts) asserts the record of such a run.
- Runs with no proof system, with a different Spex version in the record, or with a record that cannot be read.
- Runs with `--revise`, which call the agent `SPEX_AGENT` names, and records an agent's command wrote.
- Several guards in one run, and other writers of the record during a run.
- Edits while TLC or the proof system runs, or between the end of the checks and the record write: the edit just after the load reaches the same comparison, since `keepRecord` digests the files only once, after every check.
- Failed reads or writes of files and of the record.

## Sinks

`sinks` names `writeRecord(`, the one call by which [`verify.ts`](../../../src/guards/verify.ts) writes a guard's check record through [`record.ts`](../../../src/guards/record.ts).
No file of `src` outside the code above holds it, so nothing is held apart.
