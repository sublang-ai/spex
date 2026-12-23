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

## Stand-ins

Only the copy's `verify.js` sees the test hooks, through a module resolve hook on its imports of `./files.js`, `./copy.js`, `./checks.js` and `./proofs.js`.
Stand-ins report every check of the model as successful: each translation's form, the cases, the comparison and the proofs.
The model's step table comes from one real TLC run on the first translation, which no edit touches.
The records of a copy are judged by real TLC the first time they are seen; a later copy whose sequences are the same gets the same answer.
No stand-in supplies a digest, a record, a decision to take the kept faults or a reason the guard does not pass.

## Not driven

- The CLI entry in [`commands.ts`](../../../src/guards/commands.ts), several guards in one run, and runs with `--revise`.
- An edit between the load and the first copy, edits of two inputs in one sequence, and an edit undone before the run ends.
- An edit of an item, a file added or removed, and a probe outside the binding's folder.
- A guard with no kept fault or several, a binding with tests, and a real binding's `commands`.
- A run whose model check or proofs fail, or whose first copy cannot be made.
- A record of another Spex version, one that cannot be read, and failed reads or writes of files and of the record.
- A write of the record undone inside one call: the probe reads it only at return, and `keepRecord` writes once.

## Sinks

`sinks` names `writeRecord(`, the one call by which [`verify.ts`](../../../src/guards/verify.ts) writes a guard's check record through [`record.ts`](../../../src/guards/record.ts).
No file of `src` outside the code the declaration names holds it, so nothing is held apart.
