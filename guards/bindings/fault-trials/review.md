<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the kept fault trial tests observe

The [tests](runs.test.mjs) follow successive calls to [`checkGuard`](../../../src/guards/verify.ts) on the [lock fixture](../../../src/guards/guards-fixture.test.ts), with its module and its one kept fault.
Each sequence starts in a fresh directory without a check record, and an earlier record always comes from a preceding call in the same sequence.
Every call copies the lock's code and runs its module in a process of its own, and does the same with the kept fault applied unless it takes that fault from the record.
The fixture files [`guards-fixture.test.ts`](../../../src/guards/guards-fixture.test.ts), whose texts make the editions, and [`guards-record-fixture.test.ts`](../../../src/guards/guards-record-fixture.test.ts), whose `recordOf` reads the record and whose `mapDigest` digests a map, are probes the declaration names beside the two in this folder.

One run is one event, `verify`, written after `checkGuard` returns.

| Field | Who acts | What the probe prepares or observes |
| --- | --- | --- |
| `full` | The [probe](probe.mjs) calls `checkGuard` with it. | |
| `compared` | The probe puts this edition of one input on disk before the call. | `checkGuard` reads the record and compares the files as they stand. |
| `loaded` | The [test hooks](tools.mjs) place this edition just before the real [`loadGuard`](../../../src/guards/files.ts) reads the files. | The probe checks that the guard loaded it and, for a file every copy holds, that the copy holds it. |
| `left` | The hooks place this edition as soon as the real [`makeCopy`](../../../src/guards/copy.ts) returns the first copy. | The probe checks that it is still there when the call has returned. |
| `found` | The probe installs a version of the package `turnstile`, which the lock's code imports, and puts the approval record there or takes it away. | The probe compares the report's reasons with `found`. A run that takes the kept fault from the record shows only the reasons that do not depend on it. |
| `taken` | | The report's `faultsNotRunAgain`, checked against the copies made: one where it is true, two where it is false. |
| `recorded` | | The edition whose digest the `faults` part of `checked.json` holds. The probe digests both editions itself, from the texts, as [guards-75](../../../specs/packages/guards.md#guards-75) says; an unknown digest stays a distinct value. |

Installed packages and the approval record are not among the kept faults' inputs, so `found` varies while the edition stays the same.

| `found` | Cause | What the lock does |
| --- | --- | --- |
| 0 | `uncaught` | The kept fault changes nothing. |
| 0 | `unreproduced` | The kept fault grants a held lock to the third user only: caught, but never by the forbidden case. |
| 0 | `failing` | The module fails on the kept fault's copy. |
| 0 | `moved` | A file every copy holds is edited after the first copy, so the kept fault's copy is refused. |
| 1 | `unapproved` | There is no approval record. |
| 1 | `differs` | The lock passes to the last waiting user, with or without the kept fault: not the model's effect, and nothing the rule forbids. |
| 2 | `passes` | The guard passes. |

## guards-91

[The rule](../../../specs/packages/guards.md#guards-90) is about which inputs count as tried with success.
Its two decisions are where `check` sets `faultsTaken` and where `keepRecord` writes the `faults` part, both in `verify.ts`.
What they compare comes from `loadGuard` in `files.ts`, the copied code's digest in `copy.ts` and the digests in `record.ts`.

The matrix of [runs.test.mjs](runs.test.mjs) edits a comment of the kept fault over no record or a record of either edition, full and ordinary runs, every placement of the edit and every `found`.
Smaller sets cover the other causes, longer histories, and an edit to the second translation, the second proof file, the guard file, the declaration, the module, the lock's code and two more code files, one at a time.
The two are code whose edit an earlier Spex did not count (fixed in `195da6bb`), each present only in the sequences that edit it:

- `__proto__` at the root, which the declaration then names under `files`;
- `src/shared/extra.mjs`, which stands in `lib/` and is reached by a link in `src` to a folder under `guards/`, not the binding's own, and a link in that folder that leads out again.

A digest that leaves such a file out stands for both editions, so an edit could be taken as tried.
The first run that records one already breaks the rule: the digest is of neither edition, so of no inputs that run tried.
TLC judges a sequence no further than that record.

An edit of a file every copy holds, made between the copies, has the kept fault's copy refused, so there `found` is 0.
For such an edit with every trial successful, the hooks place `left` after the last copy, in a full run, which always makes one for the kept fault.

The report says the records reach 153 of the model's 384 steps.
Between runs the code keeps only the record, which holds no edition, `original` or `edited`, and the tests reach each of these three with every one of the 48 values of the params, 144 in all.
Each of the other 231 steps differs from a reached one only in the editions tried before, a history the model keeps to judge the rule and the code does not have.

| Kept fault | Defect | Forbidden cases it reproduces |
| --- | --- | --- |
| [compared-only](../../guards-91/faults/compared-only.patch) | the kept faults taken because the record matched at the comparison, whatever was then loaded and copied | an edit is taken as tried |
| [closing-digest](../../guards-91/faults/closing-digest.patch) | the digest recorded as the files stand at the end, without holding it to the one loaded and copied | an edit is recorded as tried |
| [ran-is-enough](../../guards-91/faults/ran-is-enough.patch) | the part written wherever the trials ran, whether or not each kept fault was caught | a trial that fell short counts |
| [caught-is-enough](../../guards-91/faults/caught-is-enough.patch) | the part written where every kept fault was caught, though one forbidden case is reproduced by none | a trial that fell short counts |

### What the [account](account.md) adds

This revision changes nothing the guard checks. Both translations remember which editions one run tried with success. They check what a run takes and leaves, given what it found.

#### Outstanding

- The first model and code comparisons and the fresh readings for the faults digest can disagree. The guard misses which inputs qualify for reuse after an intervening edit or failed read.
- A listing, a link's destination or a file can change during a walk. Separate reads can put together inputs that never stood together. The guard misses whether the digest taken or left names all and only the inputs tried.
- Code can be A at loading, B in the project copy and A again at closing. Reuse compares the copy, while a new record needs all three to agree. One `loaded` leaves both decisions unchecked where they differ.
- A failed copy gives no digest. Failed preparation after copying can still allow reuse. The guard misses whether a run takes faults without a usable copy.
- Each fault gets another copy. A change of bytes or permissions, even outside the faults digest, can affect just one trial. The guard misses whether every patch applied to the same starting state and ran on the inputs credited.
- Given `found`, the guard cannot tell whether one run really caught every fault and reproduced every forbidden case. Partial execution, disputed judgments, violations already on the project and a catch without a case witness can change that answer.
- Approval, model checks, step listing and proofs can prevent validation or a new record. A load, setup or judgment error or a signal can stop the turn before saving. The guard misses when earlier credit survives instead of being dropped.
- Closing can reuse an earlier closing read or its failure, read a different binding and still measure code under the loaded one. One `left` misses which inputs get fresh credit then.
- A record can be unreadable, incompatible or missing one part, or its parts can disagree. The guard misses which prior findings a run takes or carries forward then.
- Two turns can read different opening records and save in either order. Comparison, link removal, deletion and writing can fail or another writer can intervene. The guard misses what each leaves and what the next run can take.

#### Questions for the person

- **(as read, no run has shown it)** Does guards-90 assume the record is true, as ordinary reuse does ([DR-265](../../../specs/decisions/265-checks-follow-what-a-change-can-affect.md))? The [zero-fault test](../../../src/guards/guards-record-faults.integration.test.ts#L184-L195) supplies a matching digest after removing the patch and expects reuse despite the guard failing for lack of a fault. Must Spex refuse credit where no run earned that digest?
- **(as read, no run has shown it)** One earlier success still counts in both translations. After a full retry falls short, must [guards-76](../../../specs/packages/guards.md#guards-76) keep a later run from taking that earlier evidence even if an older invocation writes it back last, or the save fails and leaves it in place?

#### Gaps in the evidence

- The tests miss external probes, item and citation edits, additions, removals and renames that still load, narrower code selections, excluded helpers, probe aliases and changed link destinations. They use one version and one guard directly. The [probe edit](../../../src/guards/guards-record-faults.integration.test.ts#L123-L147) and [item edit during another guard](../../../src/guards/guards-record-reuse.integration.test.ts#L57-L74) are CLI tests outside this binding.
- The hooks edit at copy return, before the trial result is known. The fixture supplies `found` and checks broad reasons before writing the event. It does not independently observe each trial, violation or label. It misses mixed results across faults and cases, real preparation and test commands, and the checks supplied by stand-ins below.
- No approved case names either incomplete first digest above, reuse despite another reason against passing, or the refusal between copies. The cases also leave out restored edits between measurements, separate trial credit, stops before saving, outside records and competing or failed saves.

#### Where the entries fall

The middle column says what the model holds today. The last column belongs in the model and remains outstanding. Only the storage question below is open.

| Entries | In the model | Outstanding |
| --- | --- | --- |
| H1, I1–I3 | One guard and two complete editions that load | Root, guard and binding selected, item and case lookup, named files and their destinations, membership, approval and failed lookup |
| H2, R2 | Equal editions have equal digests | Which labelled bytes each measurement includes, unavailable digests and the separate comparison of copy states |
| H3, O2 | No record at first, then the faults edition or none | Opening and standing parts, format and readability. An error testing existence counts as absence, an error inspecting type again can escape (`record.ts:133–166`). |
| H4, O3 | `full`, `compared` and the match against the record | Separate eligibility checks, another model and code reading for the candidate, cancellation at load |
| H5, O8 | `loaded` includes the project copy | Copy availability, actual bytes, agreement with loaded binding and probes, modes, state and project observations |
| H6, O15 | `found` separates a short trial, success with another reason against passing and a pass | Individual findings, coverage by label, proof acceptance, model established and whether the run reaches the save |
| O1, T1 | Successive turns and their mode | Order of distinct guards, fresh reads after a preceding guard and shared tools |
| O4, O5 | Each edition loads | Separate core and strict loads, parsed patches, sink checks, approval read and setup failures |
| O6, O7 | Model work assumed successful | Fresh checks or listing alone, whether steps are available and which translations judge |
| O9, O10, R4, R6 | Only their contribution to `found` | Commands, module and test results, timeouts, children left running, readable prefixes and interrupted work |
| O11, O14, I5 | Only their contribution to `found` | Certain judgments, normalized prefixes, project witnesses, case openings, stated effects and witnesses by fault |
| O12 | `taken` needs an ordinary run and the same edition recorded, compared and loaded | Which copied digest survives preparation and matches the candidate |
| O13, I4 | A refused copy or failed trial can give `found = 0` | Each copy's state, the matching hunk location chosen, patch failure or no change and the resulting trial |
| O16 | Keep a taken part, write anew on a pass with `loaded = left`, otherwise drop it | Carried and fresh parts, closing readings and failures shared between parts, proposed contents |
| O17, O18 | `recorded` at return | Standing contents, unchanged text, removal, replacement, errors and what remains readable |
| O19 | No interruption | Stop before saving with earlier effects still in place |
| O21 | Missing approval can give `found = 1` | Which item digests were fixed before review and which approval the turn reads |
| T2, T5, R1 | Edits before loading or after the combined load and copy | Individual filesystem answers and changes between them, shared destinations and the interval between link inspection and opening |
| T3 | Turns finish in order | Separate callers, private opening reads and competing changes to one record |
| T4 | Different runs can have different findings for the same edition | Concurrent approval, shared files and dependencies changed by other programs during a turn |
| R3 | `tried` remembers success even after the record changes. Full mode bypasses reuse. | A matching part supplied without earlier success, separately from one earned by a run |
| R5 | Successful model checks and the aggregate finding | Missing, failed, incomplete and conflicting tool replies that affect validation, credit or saving |

**Open for T2, T5 and R1 together.** Which partial or mixed records can a reader actually get during competing or interrupted writes? The account gives no guarantee of a stable view or atomic replacement. Whether a readable mixture can give unearned credit on disk or on reuse remains unchecked.

#### Paths that share work

Source names below and in the table are under `src/guards/` unless qualified.

- **O24–O26, R7 left out as separate starts.** The affected check compares trees and passes selected names to O1. Pre-push can skip verification or run all guards ordinarily. CI reaches O1 through selection or the full workflow, which release also uses. Even through the selector the CLI receives no earlier comparison as evidence. Keep the actual tree, names, mode and any overlapping writes at O1 (`scripts/affected-guards.mjs:53–71`, `scripts/prepush.sh:18–33`, `.github/workflows/ci.yml:48–54`, `.github/workflows/full-checks.yml:147–148`, `.github/workflows/release.yml:84`).
- **O20 left out.** Reporting follows the record decision. It supplies nothing to the next check. Repeated names are skipped, and a later guard shares the tools but starts its own reads after the earlier guard's work (`commands.ts:150–157, 221–225, 252–265`). An edit during that work can already affect `compared`.
- **O22, O23 left out.** The command prints the library's comparisons. Even the shared item index and O2 read stay with inspection. Neither supplies a later check with a value or takes a lock for it (`read.ts:27–41`, `src/lib/guards.ts:232–263, 291–314`).
- **O27, O28 left out.** Drafting rereads the declaration and gathers code. Proof drafting loads patches and gathers statements. Both write the separate bundle only. Neither load fixes what verification will read (`bundle.ts:297–373`).
- Full and ordinary approval share O21's write. The review can take time after the inputs are fixed. Keep those inputs and when the write becomes visible to O5 (`commands.ts:337–351`, `verify.ts:1433–1442`).
- Ordinary and full turns share O5. Only the ordinary comparison can supply a candidate. O4 failure there allows a fresh attempt, strict load failure stops the turn, and closing remembers a failed core read. O6 and O7 both need steps, but reuse skips fresh proofs and only the first translation judges (`verify.ts:1373–1448, 1524–1543, 1641–1658, 1725–1733, 1842–1849`).
- Tests alone enter O10 directly after preparation. With both methods a module interruption suppresses tests. A module alone supplies no test sequences. Keep what completed before a stop. A command that fails to start supplies no test output (`verify.ts:640–675`, `processes.ts:214–215, 241–245`).
- O13 repeats O8 for each fault. Only the project copy measures code. Each fault compares the unpatched state with the project's, then applies its own changes before preparation. A failed preparation retains the copy digest (`verify.ts:538–588, 1761–1767, 1784–1808`). A change undone before closing can still have refused one copy.
- Both copies go through assessment. A certain new violation in a completed prefix can catch a fault even on a model walk. Only a matching case sequence or test opening with the stated effects can earn the label. An inherited prefix earns neither, and a project witness bars fault credit for the label (`verify.ts:1113–1120, 1192–1215`).
- O16 takes carried parts from the opening O2 read. The standing read decides whether O18 can remove a record. O17 compares current text again and can overwrite a later save. Reuse carries faults even on a nonpassing run. Fresh credit needs agreement of loaded, copied and closing code and the closing faults digest (`verify.ts:1472–1482, 1517–1565`, `record.ts:331–364`).

#### Past defects

The [study](../../../docs/guard-candidates/defects.md#L73-L75) reports both omissions above caught at introduction and before repair, against the repair. The sequences came after the fix. Judgment stopped at the first wrong record, before the recorded reuse. None of the four kept faults omits a file.

- The two agreeing project reads around a different copy (`9dedc8e6`), no project copy (`56e7ca70`) and differing modes (`e188d5db`, in part `8d718087`) remain outstanding. For differing bytes (`97f3fb9e`), `moved` shows the refusal only.
- Credit for a project violation (`48384910`) is hidden in `found`. The model edit after comparison (`b5be31f2`) fits the edition change. An older record format (`6fda1ffc`) is outstanding. An item edit during the preceding guard (`c75822d4`) lacks CLI evidence here. The [selection study](../../../docs/guard-candidates/evaluation.md#L94) left the outside record in the first question untried.

In the account's “Where read”, ranges running past the end of a file stop in this tree at `copy.ts:371`, `runner.ts:214`, `patch.ts:267`, `proofs.ts:573`, `commands.ts:358`, `approval.ts:155` and `src/lib/guards.ts:314`.

## Stand-ins

Only the copy's `verify.js` sees the test hooks, through a module resolve hook on its imports of `./files.js`, `./copy.js`, `./checks.js` and `./proofs.js`.
Stand-ins report every check of the model as successful: each translation's form, the cases, the comparison and the proofs.
The model's step table comes from one real TLC run on the first translation, which no edit touches.
The records of a copy are judged by real TLC the first time they are seen; a later copy whose sequences are the same gets the same answer.
No stand-in supplies a digest, a record, a decision to take the kept faults or a reason the guard does not pass.

## Not driven

- The CLI entry in [`commands.ts`](../../../src/guards/commands.ts), and several guards in one run.
- An edit between the load and the first copy, edits of two inputs in one sequence, and an edit undone before the run ends.
- An edit of an item, a file added or removed, and a probe outside the binding's folder.
- A guard with no kept fault or several, a binding with tests, and a real binding's `commands`.
- A run whose model check or proofs fail, or whose first copy cannot be made.
- A record of another Spex version, one that cannot be read, and failed reads or writes of files and of the record.
- A write of the record undone inside one call: the probe reads it only at return, and `keepRecord` writes once.

## Sinks

`sinks` names `writeRecord(`, the one call by which [`verify.ts`](../../../src/guards/verify.ts) writes a guard's check record through [`record.ts`](../../../src/guards/record.ts).
No file of `src` outside the code the declaration names holds it, so nothing is held apart.
