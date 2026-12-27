<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the verdict tests observe

The [tests](runs.test.mjs) follow a person who edits, approves and checks one guard, through the real `approve` and `verify` of [`commands.ts`](../../../src/guards/commands.ts).
Each sequence starts in a fresh project in a temp folder: the [lock fixture](../../../src/guards/guards-fixture.test.ts) with its module, its two translations and its kept fault, no approval record and no check record.
Every record in it comes from an earlier event of the same sequence.

| Event | Who acts | What the probe prepares or observes |
| --- | --- | --- |
| `reword(to)` | The [probe](probe.mjs), as the person, writes the spec file with the rule's item in the wording `to`: `refuse the taker` or `decline the taker`. | Nothing is observed. |
| `approve(during)` | The real `spex approve` runs in the project. | With `during`, the probe changes the words inside the command's own write of the review to standard output, once what was printed holds the rule's standing words; it checks that the approval record is still as it was. Nothing is observed. |
| `verify(full, during, short)` | The real `spex verify` runs in the project: on the guard by its name, or with `during` on the whole project, whose second guard `bolt-2` comes first in name order. | With `during`, the words change while TLC checks the model of `bolt-2`, before anything of this guard is loaded. `passes` is true where the last line of the guard's block in the printed report is `Passes` and not `Does not pass` with its reasons, or where the command ends with status 0, which CI goes by. |

No timer places a change: both are made inside a call the command waits for.
A rule that is approved already is reviewed with `--full` where `during` is given, since only the whole review prints it then.

`short` is what the test sets up, and after each run the [stand-ins](tools.mjs) work it out again from what they, TLC and the copy's process reported, independently of the verdict.
The test fails, and records no such step, where the two differ: a condition counts only where its check was made in this run and found it not to hold.
So a run that stops at its cases is `[cases]` alone: the result is then `Inconclusive` and no kept fault is tried, but no check of the result, of the kept faults or of the forbidden cases found anything.

| Condition | How it falls short |
| --- | --- |
| `cases` | a forbidden case allowed, a permitted case refused, the check stopped |
| `agreement` | the translations differ, their comparison stopped |
| `result` | the proofs not accepted; the rule broken on the model, applying at no step of it, or the model's search stopped; the code giving another effect than the model, or one the rule forbids; the copy's process stopped at the limit after reporting completion; the judging of its records stopped; the project's tests ending with status 1 |
| `caught` | a second kept fault that breaks nothing the rule forbids, or one whose records TLC is stopped at |
| `reproduced` | in place of the kept fault, one that breaks the rule elsewhere than at the forbidden case, or one that breaks it nowhere |

A stopped check of cases is a failed one ([guards-20](../../../specs/packages/guards.md#guards-20)), and translations not compared are not in agreement ([guards-39](../../../specs/packages/guards.md#guards-39)).

## guards-92

[The rule](../../../specs/packages/guards.md#guards-25) is that a guard passes only approved and with every check complete.
What a person approved is known to the probe from the events alone; the approval record is never read for a param or an effect.

- The histories cover the steps of every case and longer ones: approving again after a change, during one and with nothing changed, and words that come back.
- Each cause falls short alone on an approved guard in its first run. After a run that passed, the tests repeat the causes still possible on model reuse, apart from the timeout after completion.
- Fifteen combinations fall short together, the cases, the comparison and the model at once, and the result, the kept faults and the forbidden cases at once.
- The matrix takes no approval or one of either wording, either wording standing, no change or either wording during the run, `--full` or not, and a first run or one after a check record of the words it loads, each with nothing short and with one condition short, the causes taken in turn, failing tests of the project and the timeout after completion aside.

The tests reach 116 of the model's 1182 steps, and the other steps are of these kinds:

- The code cannot bring them about: a run that stops at its cases tries no kept fault, so of the 32 sets of `short` only the 14 within the cases, the comparison and the result, or within the result, the kept faults and the forbidden cases, occur. The declaration asks for every set, so that the model takes nothing from the order of the checks.
- They are barred twice, by the approval and by a condition short. The matrix takes one condition for each.

On an approved guard the tests reach each of the 13 sets that occur and are not empty. With nothing short they reach all 36 combinations of approval, standing words, change and `--full`, each in a first run and after a check record.

| Kept fault | Defect | Forbidden cases it reproduces |
| --- | --- | --- |
| [recorded-approved](../../guards-92/faults/recorded-approved.patch) | the approval not asked for where the model's checks are taken from the check record | a check record stands in for approval |
| [labels-approved](../../guards-92/faults/labels-approved.patch) | an item with another digest than the approved one counted as approved | other words than those approved pass, words changed during a run pass, words nobody reviewed pass |
| [items-once](../../guards-92/faults/items-once.patch) | the items read once for all the guards of a run, as before c75822d4 | words changed during a run pass |
| [late-approval](../../guards-92/faults/late-approval.patch) | the approval record written from the items as they stand after the review | words nobody reviewed pass |
| [uncaught-passes](../../guards-92/faults/uncaught-passes.patch) | a kept fault tried and not caught no reason against the pass | an uncaught kept fault passes |
| [unreproduced-passes](../../guards-92/faults/unreproduced-passes.patch) | a forbidden case counted as reproduced where any kept fault was caught | an unreproduced case passes |
| [inconclusive-passes](../../guards-92/faults/inconclusive-passes.patch) | the result `Inconclusive` no reason against the pass | an incomplete result passes |
| [timeout-after-finish](../../guards-92/faults/timeout-after-finish.patch) | the timeout ignored once the runner wrote `finished` | an incomplete result passes |
| [differ-ignored](../../guards-92/faults/differ-ignored.patch) | translations that differ taken as agreeing, in all three places that hold the pass back | differing translations pass |
| [forbidden-unchecked](../../guards-92/faults/forbidden-unchecked.patch) | a forbidden case that a translation allows left out of the failed cases | a failed case check passes |

### The code the rule depends on

| File | Why the rule depends on it |
| --- | --- |
| [`verify.ts`](../../../src/guards/verify.ts) | `checkGuard` loads the guard, compares it with its approval record and decides what is taken from the check record; `check` gives the result and the reasons, and `passes` is that there is none. |
| [`commands.ts`](../../../src/guards/commands.ts) | `verify` runs the guards one after another and says what they share; `approve` loads the items, prints the review and then writes the record. |
| [`approval.ts`](../../../src/guards/approval.ts) | The digest of an item, the comparison with the record, and the record's text, fixed before the review is printed. |
| [`items.ts`](../../../src/guards/items.ts) | The text of the items as it is digested, read anew at each load. |
| [`record.ts`](../../../src/guards/record.ts) | What the check record holds and the digests by which a run takes checks from it. |

[`report.ts`](../../../src/guards/report.ts) prints the line `passes` is read from.
It is not among that code, so no kept fault can change it, but a line that said otherwise than the reasons would be recorded as printed.

### What the [account](account.md) adds to the review

Both translations keep the standing and approved words and take the five conditions in `short` from the run. They predict a pass for approved words with nothing short. The rule says only when a pass is allowed.

In `approved, the copy times out after reporting completion`, the lock's module waits in the exit handler on the project copy alone.
The [probe](tools.mjs) reads the real `runProcess` answer and the runner's file before returning that answer to the verifier.
It sees a timeout and one line per scheduled sequence followed by `finished`. The records match and the patched lock runs to exit and reproduces the forbidden take.
Only `result` falls short. The verifier keeps the observations and reports `Inconclusive` with the timeout.
With [timeout-after-finish](../../guards-92/faults/timeout-after-finish.patch) restored, the verifier overlooks that timeout, reports `Rule proved, code validated` and passes. The probe independently establishes why that result was unearned.
With [inconclusive-passes](../../guards-92/faults/inconclusive-passes.patch), the verifier reports `Inconclusive` and passes anyway.
Both reproduce “an incomplete result passes” because the probe records only whether the guard passes for the same `short = {result}`.

The [integration tests](../../../src/guards/guards-limits.integration.test.ts) also check what the verdict probe leaves out.
After completion the tests of a mixed binding still run and a violation in their records outranks the timeout. A completed fault copy keeps its step counts as the explanation for an uncaught fault.
A project runner that reports a binding failure and then times out leaves both causes.

#### Outstanding

- Approval of all inputs remains unchecked when the guard item, cases, direct citations or their membership change, when a record is malformed, linked or edited by hand, or when review or writing fails.
- Neither minimum is tested here. One translation must still prevent passage on model reuse, and no kept faults must still prevent it on fault reuse. The same counts matter on fresh checks.
- The guard cannot tell a check properly taken from the record from one wrongly skipped. That leaves cases, agreement and proofs unchecked on model reuse, and catches and reproduction on fault reuse.
- An edit between comparison and loading can change both approval and reuse. Changes after loading, between copies or before saving can change validation, which trials count or what a later run may take as checked. The model does not track those changes or the record left by a failed run.
- Taking `short` as given leaves unchecked whether every translation judged every case correctly, whether the translations agreed and whether the model, proofs and validation earned the passing result. A skipped check can leave `short` empty.
- Changes in binding paths, probes, setup, copied bytes or modes and patch applicability can affect validation and fault trials. The guard cannot tell whether each fault was tried and caught on a new violation or whether one sequence supplied every stated field for each forbidden case the project did not reproduce.
- Overlapping edits, approvals and checks, including writes by supplied programs, leave approval and the use of saved checks across calls unchecked.

**Questions for the person**

- **as read, no run has shown it** — When calls overlap, which reading of the items and approval should govern passage, which approval should stand if one writer decided to skip, and which checks may a later run rely on after competing replacements? See `approval.ts:141–153` and `verify.ts:1517–1519,1544–1565`.

#### Gaps in the evidence

- The probes see real edits, approval comparisons, copies, patches, lock behavior and a test exit of 1. The stand-ins supply form, case, agreement and proof answers, reuse one TLC model table and cache judgments. They cannot show real tool failures, missing proofs, a failed listing or a stop after earlier batches were judged. The real timeout covers the project copy on the host running the test. It says nothing about a stop before completion, a timeout on the patched copy or cleanup on other hosts.
- They miss failed setup, outside loads, early endings, survivors on macOS, Linux and Windows, repeats that differ, broken or absent records, unseen permitted cases, extra values and conflicting judgments. They do not establish every required invocation, trial or witness.
- The 116 steps reported above do not establish that only 14 sets can occur. A stopped case check prevents trials. Completed failures with agreement and a checked model with an application can still lead to an uncaught fault (`verify.ts:1713–1724,1796–1823`). The tests omit that pairing and sample only some combinations barred by both approval and `short`.
- The approved steps isolate single shortfalls. None names their combinations, either missing minimum, a full run or the choice between eligible and stale evidence. Reapproval and longer edit histories also go beyond the cases. The first two runs of `never approved, checked twice, then in full` do not themselves assert reuse. Other tests assert it separately (`runs.test.mjs:77–85,165–173`).
- The probe accepts the printed pass **or** status 0. Another guard's failure can hide a wrong count and output failure can change status. Neither the count nor the structured verdict is checked separately (`probe.mjs:206–211`, `commands.ts:239–268`, `report-json.ts:244–246`).

#### Where each entry belongs

“In the model” includes the work outstanding above. The middle column says what both translations keep today. TypeScript file names in this account review are relative to `src/guards/` unless a path is given.

| In the model | Kept today | Outstanding |
| --- | --- | --- |
| H1, O4, I2 | The rule's words at this guard's turn | Resolve each item once by ID, take the union of direct citations, compare texts and membership and pair ordered cases with their steps. Failed identification can prevent checking altogether (`files.ts:755–765,828–837`). |
| H2, I3 | No binding identity | Which binding, module, tests, paths, probes and patches were loaded, copied and digested, where a patch applies and whether it changes anything. |
| H3 | Both minima assumed | Count loaded translations and faults independently, identify the first judge, each proof and each trial (`verify.ts:1882–1892`). |
| H4, O5 | No approval, same or different words | Compare the separately read maps, including added and gone labels, unreadable records and validated but discarded legacy file labels (`approval.ts:59–78,96–135`). |
| O29 | Words loaded before review survive an edit during printing | Preparation can skip an identical write. Keep review completion, failure, actual replacement and the next read separate (`commands.ts:337–353`). |
| H5, O3, I4 | No check record in either translation | Read this guard's opening parts separately. Missing, malformed or incompatible evidence differs from a match. Missing code counts as unchanged, missing model prevents reuse, missing faults require trials when possible. |
| H6, O1, I1 | One target, an edit during an earlier turn and the full flag | Keep the project, name, preceding work and each turn's actual reads. Full mode bypasses reuse but still reads the opening record. |
| H7, O7–O12 | `cases`, `agreement` and part of `result` | Separate inability to check, completed failures, stops, absent comparison, disagreement, broken or unchecked model, no application and step listing. Which checks can follow depends on these answers. |
| H8, O13 | Copy outcomes only through `short` | Missing project copy, loaded versus copied binding and probes, copied code and equality of bytes and modes across copies (`verify.ts:538–563`). |
| O14 | Failure can contribute to `result` or a missed catch | Setup can fail or time out after a usable copy was made, or change what the module and tests see. |
| O15 | The module's effects and a timeout after `finished` through `result` | Missing or repeated observations, outside loads, driver errors and stops before completion. |
| O16 | A failed test can contribute to `result` | Test start, status, survivors, refused lines, sequence continuity, usable prefixes and additional values. |
| H9, O17–O18, I5 | Aggregate findings | Match scheduled positions and test streams to calls. Keep reach, repetition, applications, failed fields, missing answers and settled findings per sequence, even when another judge disagrees elsewhere. |
| O19 | No fault reuse decision | A preliminary match needs confirmation against loaded inputs and copied code. Changing just the project copy can force fresh trials (`verify.ts:1781–1787`). |
| O20–O21, I6 | `caught` and `reproduced` separately | Distinguish untried, ineffective and uncaught faults. Exclude whole violation prefixes already seen on the project. A new violation can catch a fault elsewhere. For each label keep the project's witness or the first eligible matching sequence per fault (`verify.ts:776–785,1195–1216`). |
| O22 | Proof refusal under `result` | Whether proofs were due, deferred, accepted, rejected or taken from a matching model (`verify.ts:1833–1850`). |
| H10, O23–O24 | Approval and `short` decide `passes` | Distinguish an unchecked guard from a checked refusal, derive the passing result and every independent reason against passage, and track fresh model evidence even on refusal (`verify.ts:415–417,1854–1908,1970–1977`). |
| O25–O26 | No state for the next record | Compare opening, loaded, copied and closing inputs. A refusal can retain old code and reused faults but earn no fresh fault evidence. Carry parts from the opening record, consider the standing record for removal and follow what survives a skipped or failed write. |
| T1 | Earlier guard before this one | Project before separate trials, proofs after trials and saving before publication. |
| T2 | Simultaneous shortfalls | Keep each answer or stop and any intervening change. Completion order alone drops out because all settle and answers are taken in input order (`verify.ts:1574–1577,1652–1674`). |
| T3–T4, R3 | Two timed edits | Keep separately timed reads, link and file observations, failures and replacements by distinct calls. A third call can read a different record from either writer's opening one. |
| T6 | No shared writes by programs | Setup, drivers or tests can change shared inputs, records or linked dependencies before a later read (`copy.ts:351–357`). |
| R1 | Declared meanings and the person's approval event | Keep the actual descriptions and decisions. Digest equality establishes neither identity nor understanding. |
| R2 | Equality of words | Use content identifiers and compatible parts. Producer versions alone do not decide reuse. The truth of reused evidence is assumed (`verify.ts:1943–1949`). |
| R4–R5 | Selected tool replies under `short` | Availability and actual TLC and proof outcomes, including incomplete exploration and missing proof system, separately from reuse. |
| R6–R7 | A real child stopped after completion under `result` | Other orders of child events and host visibility. Linux can also find marked processes outside the group. Windows cannot see survivors after normal exit (`specs/packages/guards.md:733–734`). |

#### Left out

| Entries | What shows it |
| --- | --- |
| O2, T5, O27 | Preparing and replacing retained output alone supplies no approval or checks. A refusal before checking leaves no checked verdict. Printing, counting and publishing consume the decision already made (`commands.ts:239–268`). Any write that changes a later input stays under T3–T6. |
| O6 | Discovery, caching and work folder mechanics add no choice once the tools actually available, their answers and inability to check are kept. The run shares the lookup (`commands.ts:222–224`). |
| O28 | The signal handler exits, so no later verdict in that invocation depends on cleanup (`commands.ts:206–220`). Surviving changes still matter to the next reader. |
| O30–O33, T6's readers | The status command prints the library read. Both bundles export material elsewhere. None reserves the inputs, writes approval or checks, or binds a later load (`src/lib/guards.ts:303–314`, `read.ts:27–41`, `bundle.ts:304–373`). |
| O34–O37, R8 | Once the actual project, inputs, tools, names, order and mode reach O1, routing and the caller's summary supply no verdict condition. The paths are compared below. |
| H6–H10, I5 | Progress, display names, trace shortening, revision, collision estimate, cause order and totals used only for display add no reason against passage. Counts used for completeness and application stay in (`verify.ts:1854–1908`). |

#### Open

- R3, T3–T4. The separate inspections and direct writes in `record.ts:331–364` and `approval.ts:141–153` give no guarantee of which intermediate bytes every host exposes during replacement or a crash. Approval and reuse on those readings remain unchecked. Ordinary interleavings and missing or malformed records are outstanding.
- R4–R7. The files cannot establish tool soundness, truthful and complete reporting by arbitrary programs or process visibility beyond the host limits. The case, agreement, result and fault checks depend on those answers and observations (`verify.ts:1298–1323`).

#### Paths that share a step

- O34–O37 each lead to O1. After the build, the non-documentation pre-push path runs all guards ordinarily. The affected check compares the base and runs selected names only. Manual and release checks run all in full. Replay uses one name in an exported tree after substitutions and record pruning, with retained output and optional full mode. An empty selection makes no check. A later summary cannot change the verdict, but changed files, tools and earlier turns must follow the actual invocation.
- O31 goes through O30. O32 reads the core and code, O33 loads the guard and generates proof statements. Neither export passes that reading to O4, which loads anew. A change following any of these reads is seen at the later load.
- First, full, changed and unchanged reviews share `approve`. They use the inputs prepared before output. An identical record and a successful rewrite leave the same approval only while nobody intervenes. A competing write after the decision to skip can stand. The edit in the review tests only which words are recorded.
- A named turn and a later turn share `verify`. The earlier guard's edit is kept in `during`. A cited item edited then or after O3 can change O5 and cancel model reuse at O4. A proof or item edited after loading can leave today's pass intact and change tomorrow's checks (`specs/packages/guards.md:2894–2897`).
- Ordinary and full checks share `verify`. Fresh exploration, listing on reuse and listing after a breach can give the same rows. Only reuse takes cases, agreement and proofs from the record. A second listing does not clear a breach. Even matching evidence supplies neither minimum.
- Project and fault copies share O13–O18. A missing project copy leaves no baseline. Each later copy must match before patching. One fault can reproduce a case while the next copy fails. An unmatched or unchanged patch counts as tried. Successful setup changes what runs next on that copy.
- Module cases, model rows and tests share O17. A module must reach its scheduled rows. With probes alone, permitted cases need test openings. With both, tests follow the module on the same copy. A broken stream can still supply a prefix and a later stop need not undo a catch in an earlier batch (`checks.ts:855–866`). Extra values can bring in other judges on fresh checks. A disputed sequence does not erase a settled one.
- O20 and O21 use the same judgments. A row can catch a fault without witnessing a case. For reproduction the case's own sequence precedes matching test openings. A project violation already bars passage even if another violation is new. The probe subtracts project prefixes but assumes one forbidden case in position two and treats every collection other than `records` as a fault (`tools.mjs:199–213`).
- All these checks meet at O23–O24. The five flags lose how a check fell short. A missing flag cannot distinguish success, omission and reuse. Two equal verdicts can leave different parts at O25–O26, so the next call can face different proof checks or trials.

#### Histories behind the guard

The [study](../../../docs/guard-candidates/reference.md) and [defect ledger](../../../docs/guard-candidates/defects.md) name the stale approval after an edit during another guard. The ledger reports that `guards-92` stopped it at `2181cf8f` and before the fix, against a later control. The rule edit and `items-once` keep that history. The ledger describes adapters and five histories on the introducing tree. This review did not repeat the replay. The cited-item edit and the separate stale reuse decision remain outstanding.

| Ledger entries by fix | What this guard sees |
| --- | --- |
| `629e1de2`, `b5be31f2`, `6fda1ffc`, `9dedc8e6`, `195da6bb` | No edit between comparison and load or after load, incompatible record, different validated bytes, or omitted digest input through `__proto__` or nested links. A bad digest found by `guards-91` does not show what the next verdict does with it. |
| `48384910` | The probe excludes inherited prefixes. Neither translation identifies a violation or a case. |
| `97f3fb9e`, `56e7ca70`, `e188d5db`, `a913696c`, `3328e04a` | No changed bytes, missing project copy, changed file or ancestor modes, or patch reaching a probe through a link. |
| `9d17712f` | Status 1 does not exercise a successful exit with writers still running. |
| `b6e0985f` | An unresolved citation stops strict loading (`items.ts:287–310`). A valid change of membership still needs an approval comparison. |
| `bad72065`, `07100e40` | The probe checks the old record during review. `late-approval` changes which words are saved. The tests stage neither historical output failure. |
| Former agent commands | The ledger records their removal. They supply no current verification path. |

As in the [candidate evaluation](../../../docs/guard-candidates/evaluation.md), the histories here lack a record supplied by another writer. The ordinary integration tests under `src/guards/` are outside this binding's test command. `guards-pass` and `guards-short` cover counts and fault outcomes. The `guards-record` tests cover changed inputs, replacement and reuse, including a staged match with no faults. The fixture can supply a record without a prover (`guards-record-fixture.test.ts:203–223`), which shows only how the record is used. `guards-commands` covers review output and record forms, `guards-breaches` covers inherited violations, and `guards-probes-values` and `guards-probes-left` cover disagreements and surviving processes. None extends the five files declared as code here.

## Stand-ins

Only the copy's `commands.js` and `verify.js` see them, through a module resolve hook on their imports of `./tlc.js`, `./checks.js` and `./proofs.js`. The same hook lets the probe observe calls from `verify.js` to `./processes.js`. The real process and timer run throughout.

- The form of the translations is given as correct; the cases, the comparison and the proofs are given as clean or as the test says; the proof system is given as found.
- The model's steps come from one real run of TLC, with the rule broken on it, applying nowhere or its search stopped where the test says so.
- The copies are real: Spex copies the project, applies the patch and runs the module, and the project's tests where it has them. TLC judges each distinct sequence of records once in the process and the same records get the same answer again; a judging that is stopped is given.

No stand-in supplies the approval comparison, a digest, a record, the result, a reason or the verdict: those are the code's.

## Not driven

- The real check of a translation's form, of the cases, of the comparison and of the proofs: a failure one of them hides would go unseen.
- A guard with one translation or no kept fault, two conditions that hold in every sequence here. Ordinary tests hold them: [`guards-pass`](../../../src/guards/guards-pass.integration.test.ts) for either, and [`guards-record-faults`](../../../src/guards/guards-record-faults.integration.test.ts) for a guard whose kept faults were all removed under a check record that still matches.
- A guard that cannot be checked.
- A change of the guard item, its cases or a cited item, an item added or gone, and an approval record that cannot be read, is a link or is edited by hand.
- A change of the words while this guard itself is checked, after it is loaded, and two commands running at once.
- A binding that fails or is stopped before completion, and a kept fault whose patch does not apply.
- The printed count of guards that pass, and a status other than 0 over a guard that passes.

## Sinks

The declaration names none.
The verdict is a list of reasons left empty, which no one call stands for: `reasons.push(` also stands in files of `src` that are about other things, and it withholds a pass where it stands.
The approval record is written through `prepareApproval(` alone, which only [`commands.ts`](../../../src/guards/commands.ts) calls, but its [unit test](../../../src/guards/approval.test.ts) calls it too, so it could be a sink only with that test under `apart`.
