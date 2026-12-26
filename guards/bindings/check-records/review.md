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

### What the [account](account.md) adds

This revision changes nothing the guard checks. Both translations judge the edition left at `finish` against all editions a run loaded, checked and proved, even those no longer in the record.

#### Outstanding

- A refused form ends the turn without saving. A failed check that reaches the save can remove an earlier record. The guard cannot tell whether a turn that stops at loading, setup, checking, listing steps, judging code or parsing proofs gives credit without completing steps 4, 5 and 9.
- With one translation there is no comparison. The guard leaves unchecked whether that translation alone passed all the required checks and proofs before its edition was recorded.
- A code violation, difference or failed case can defer proofs. The guard misses whether step 9 actually ran and succeeded, including when full mode or a match at load calls for proofs despite the finding and even after a preliminary mismatch.
- Separate reads can see different items, bindings or directory entries. The guard misses whether the digest names exactly what the tools checked when selections change within a reading, including changes by another guard or a command.
- An unavailable preliminary digest prevents reuse. An unavailable closing digest can leave the opening model or none, and an unexpected closing error can stop the save. Missing tool versions can bypass even that fallback. Which edition gets credit, if any, is unchecked on these paths.
- An unreadable, incompatible or externally supplied record, including one with a bad sibling part, can change what is taken as checked. The guard cannot tell whether an outside entry carried forward or reused was ever earned.
- Approval, code and fault results can change whether a record is rewritten with a model part. The guard misses whether that write carries only earned evidence.
- A competing writer can change the record between the opening read, the reread for removal and the save. The final digest alone cannot distinguish a write from unchanged text, removal, failure or interruption. It misses what each writer publishes and what a later run can take from it.

#### Gaps in the evidence

- The probe supplies the outcome. One TLC table and stand-ins for forms, cases, comparison, search failures and proofs do not show how real tools give those answers. Even for fresh outcome 2 the hook does not require a proof call. It always supplies a prover.
- Only the second proof gets the full matrix. No edit changes the first translation (which judges the model), its proof (which need not prove agreement), the guard item or the rule. The tests do not vary the timing of later edits, exercise real adapters that might reopen files or observe rewrites preserving other parts.
- No approved case covers a refused form, one translation, proof deferral or its overrides, unavailable measurements, outside records or competing writers. The matrix also tries fresh failure or proof refusal after success, which no case names. In “a previous entry survives” both editions have earned credit by the end. There is no forbidden counterpart naming an unearned third edition.
- The CLI suites are outside [this binding's tests](binding.yaml). They include form refusal and a single translation without checking the saved model digest there. Without a prover, [`recorded()`](../../../src/guards/guards-record-fixture.test.ts) can supply an earlier record itself.

#### Questions for the person

- **(as read, no run has shown it)** May we assume the opening model is true, as [DR-260](../../../specs/decisions/260-a-guard-keeps-a-record-of-what-was-checked.md#trust) discusses? Suppose someone supplies a valid format-2 record for A that no run earned. A full run checks and proves B, then the files change. [`keepRecord`](../../../src/guards/verify.ts) falls back to A. If different formatting or another part makes [`writeRecord`](../../../src/guards/record.ts) rewrite it, a later ordinary run on A can reuse it. Does that rewrite count as giving A unearned credit?
- **(as read, no run has shown it)** Which writes count under guards-79, completed writes only, readable intermediate records too, or also readable contents left after failure or interruption?
- **(as read, no run has shown it)** Where may the guard take a tool's answer on trust, and how far must it check how Spex generates statements and interprets TLC, parser and prover results?

#### Where the entries fall

“In the model” describes what the translations hold today. Parts marked outstanding still belong in the model. The storage outcome marked open below depends on what the filesystem allows.

| Entries | In the model | Outstanding |
| --- | --- | --- |
| H1, O2, I2, R2 | `rec` starts absent and names the edition from an earlier turn, independently of the history of successful checks. Digest equality stands for identity. | The record's origin, format, kind, validity as a whole, other parts and separate opening and standing reads. Version strings do not decide reuse. |
| H2, I3, I4, I5, I6 | `files` names one complete edition at each reading. | Which IDs and citations resolve, normalized item text, binding and case selection, file labels and membership, translation order, matching proofs and failed lookups. |
| H5, O3, O4, O6, O18, O19 | `begin` compares, `load` confirms or cancels reuse, `finish` keeps a reused edition, records fresh success on equality, falls back on mismatch or drops the model on fresh failure. | Failed or mixed readings, decisions to stop before saving and the version and proof decisions below. |
| O1, I1, T1 | Each turn starts afresh for the same guard in ordinary or full mode. | Shared tools, different names reaching the same files and intervening turns on shared inputs. |
| O30, O31, O32, O33 | Through O1, the mode and succession of turns. | The callers themselves are not driven. Changes between calls matter where they affect the next reading. |
| H3, O7, O27 | The fixture can earn a model without approval. | Approval read errors and approval's effect on saving other parts. |
| O7, O8, R3, R4 | Forms pass on fresh checks. Tool answers enter through `outcome`. | Setup, form and parser failures, missing tools and unavailable versions. [TLC version extraction](../../../src/guards/tlc.ts) can return null. Whether a successful supported run ever lacks it is unknown. |
| O9, O10, O11, T2 | Outcome 0 groups the seven causes above. Outcomes 1 and 2 require successful checks. | One translation, errors that prevent saving and which versions the parallel jobs supply. |
| O12, O13 | `skipped` keeps earlier credit. A broken search stays unsuccessful even after listing steps again. | A listing timeout can still reach the save. An uncheckable listing can end the turn first. |
| O14, O17, R5 | On fresh success at step 5, outcomes 1 and 2 distinguish refusal from acceptance. | Code findings, deferral and both overrides, failures of commands or judgment, edits and proof operations that stop the turn. |
| H4, O5, O15, O16, O20 | No accompanying parts in the fixture. | Whether copied code and trials earn, retain or lose parts, change inputs or stop the turn. O20 shares O19's closing reading even on failure. |
| O21, O22, R1, T3, T4 | `recorded` gives the edition or absence after successful I/O by one writer. | Separate calls, inspections, equal text, link removal, deletion, actual writes and failures. The opening record supplies fallback even when the standing record used for removal has changed. |
| O24, R6 | Turns finish in order. | Interruption before or during a save and what later calls observe. Child termination and copy removal are attempts ([processes.ts](../../../src/guards/processes.ts), [copy.ts](../../../src/guards/copy.ts)). |
| T5, T6 | Edits at the two boundaries above. | Shared paths, independent commands and jobs. Pull request cancellation does not order their reads and writes. |

**Open — R1, O22, O24, T4.** The separate inspections and direct write give no promise about exactly which bytes another process can read during overlapping writes or after interruption. The guard cannot exclude a later run taking unearned evidence from those bytes.

#### Paths that share a step

- O30 and O31 share O1's ordinary `begin`. The affected-guard selector reads the tree, including records, to choose names. The pre-push script builds, lints and selects scope. Neither hands its readings to `checkGuard`. O32 reaches O1 with `full` after setup and script tests. O33 reaches O1 twice on its own fixture, full after approval and ordinary after applying a fault. Its intervening report, bundle and status reads supply no verification result. Each call reads its own record. Earlier writes and shared inputs still matter under T1 and T5.
- O3 and O19 share O4's measurement, at different times. Each starts with item hashes and a binding already selected, then rereads the definition, declaration and directories. O6 instead hashes the bytes it loaded. An edit between those reads can change the binding or translation set. A mixture can itself be what a run checked. One edition per step hides any difference between the files measured and those checked within that step.
- O8's jobs and then O9, O10 and O11 use retained texts in separate folders. [`together`](../../../src/guards/verify.ts) waits for each group and takes errors in input order. With versions and results fixed, completion order adds nothing. The seven failures share 0 only where the turn reaches the save without fresh credit. O12 lists on reuse and O13 after a broken search. Neither listing earns credit.
- O14 and O16 share the copy and command path. A trial applies its patch first. Only the project's findings enter O17's deferral decision. In particular, if O3 sees B but O6 loads opening A, O17 can still run despite a finding. A missing prover shares refusal for a first run that reaches the save. A parser that cannot start does not.
- An O14 or O16 command and an editor can share the post-load edit only if the same bytes reach every later read and neither changes the record or another decision. A change after the closing read cannot affect that comparison, but can affect the next turn. Another writer between O2 and O21 or O22 cannot be folded into an edit of the model files.

#### Left out

- H3, O27, R5 — Approval wording, review presentation, human diligence and unrelated coverage do not enter `established`. Approval writes its own file. Shared targets remain under T5.
- H4, O5, O15, O16, O20 — Individual code hashes, copy modes, fault names and reproduction counts do not decide steps 4, 5 and 9 once their effects on execution and accompanying parts are accounted for.
- O1, I1, T1, O30, O31, O32, O33, T5, T6 — Argument errors and setup that stop before a turn make no check-record decision. Independent guard order, job names, selection, installation assertions and later commands supply no result to that turn.
- O18, O23 — Wording, counts, notices, printing and exit status cannot change the completed save.
- O24, R6 — Signal numbers and cleanup diagnostics do not decide credit.
- O25, O26 — The read command prints the library's status. Its shared index and comparisons neither reserve the record nor feed verification.
- O28, O29 — The drafter's declaration reread and the prover's full load feed separate bundles. Neither carries evidence into a check.

#### Evidence outside the binding

The [load](../../../src/guards/guards-record-load.integration.test.ts) and [closing](../../../src/guards/guards-record-closing.integration.test.ts) tests edit a proof or cited item after reading it, restore earlier contents or make the closing read fail. The [code tests](../../../src/guards/guards-code.integration.test.ts) cover deferral and full mode. The [record tests](../../../src/guards/guards-record-form.integration.test.ts) include invalid parts, no prover, links, a competing write and changes during a trial. The [form](../../../src/guards/guards-cannot.integration.test.ts) and [single translation](../../../src/guards/guards-pass.integration.test.ts) checks observe the report. None of these tests supplies a sequence to this guard.

#### Earlier defects

The [defect ledger](../../../docs/guard-candidates/defects.md) and [reference list](../../../docs/guard-candidates/reference.md) place the post-load edit here. The two cases and `later-read` above keep that history. The replay at `b7b60b50` predates changes to the declaration, hooks, translations and fixtures.
The earlier edit between comparison and loading is visible in `skipped`. A wrong skip alone differs from the model. The rule judges the recorded edition.
Format 1 and a cited item changed during a preceding guard are outside these sequences, though the [model](../../../src/guards/guards-record-model.integration.test.ts) and [reuse](../../../src/guards/guards-record-reuse.integration.test.ts) suites stage them. The [study](../../../docs/guard-candidates/evaluation.md) also identifies records supplied by others, the trust question above.
A copied file differing from disk, a file named `__proto__` and a link leading back out of `guards/` concern code and fault digests. Here only their effects on the turn and the parts written with the model matter.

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
- Several guards in one run, and other writers of the record during a run.
- Edits while TLC or the proof system runs, or between the end of the checks and the record write: the edit just after the load reaches the same comparison, since `keepRecord` digests the files only once, after every check.
- Failed reads or writes of files and of the record.

## Sinks

`sinks` names `writeRecord(`, the one call by which [`verify.ts`](../../../src/guards/verify.ts) writes a guard's check record through [`record.ts`](../../../src/guards/record.ts).
No file of `src` outside the code above holds it, so nothing is held apart.
