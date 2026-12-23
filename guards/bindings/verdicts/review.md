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

`short` is what the test sets up, and after each run the [stand-ins](tools.mjs) work it out again from what they and TLC answered, never from the report.
The test fails, and records no such step, where the two differ: a condition counts only where its check was made in this run and found it not to hold.
So a run that stops at its cases is `[cases]` alone: the result is then `Inconclusive` and no kept fault is tried, but no check of the result, of the kept faults or of the forbidden cases found anything.

| Condition | How it falls short |
| --- | --- |
| `cases` | a forbidden case allowed, a permitted case refused, the check stopped |
| `agreement` | the translations differ, their comparison stopped |
| `result` | the proofs not accepted; the rule broken on the model, applying at no step of it, or the model's search stopped; the code giving another effect than the model, or one the rule forbids; the judging of its records stopped; the project's tests ending with status 1 |
| `caught` | a second kept fault that breaks nothing the rule forbids, or one whose records TLC is stopped at |
| `reproduced` | in place of the kept fault, one that breaks the rule elsewhere than at the forbidden case, or one that breaks it nowhere |

A stopped check of cases is a failed one ([guards-20](../../../specs/packages/guards.md#guards-20)), and translations not compared are not in agreement ([guards-39](../../../specs/packages/guards.md#guards-39)).

## guards-92

[The rule](../../../specs/packages/guards.md#guards-25) is that a guard passes only approved and with every check complete.
What a person approved is known to the probe from the events alone; the approval record is never read for a param or an effect.

- The histories cover the steps of every case and longer ones: approving again after a change, during one and with nothing changed, and words that come back.
- Each cause falls short alone, on an approved guard in its first run, and, where a run that takes the model's checks from the record can meet it, after a run that passed.
- Fifteen combinations fall short together, the cases, the comparison and the model at once, and the result, the kept faults and the forbidden cases at once.
- The matrix takes no approval or one of either wording, either wording standing, no change or either wording during the run, `--full` or not, and a first run or one after a check record of the words it loads, each with nothing short and with one condition short, the causes taken in turn, failing tests of the project aside.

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

## Stand-ins

Only the copy's `commands.js` and `verify.js` see them, through a module resolve hook on their imports of `./tlc.js`, `./checks.js` and `./proofs.js`.

- The form of the translations is given as correct; the cases, the comparison and the proofs are given as clean or as the test says; the proof system is given as found.
- The model's steps come from one real run of TLC, with the rule broken on it, applying nowhere or its search stopped where the test says so.
- The copies are real: Spex copies the project, applies the patch and runs the module, and the project's tests where it has them. TLC judges each distinct sequence of records once in the process and the same records get the same answer again; a judging that is stopped is given.

No stand-in supplies the approval comparison, a digest, a record, the result, a reason or the verdict: those are the code's.

## Not driven

- The real check of a translation's form, of the cases, of the comparison and of the proofs: a failure one of them hides would go unseen.
- Runs with `--revise`: what an agent's command changed, and the reasons it adds to a guard.
- A guard with one translation or no kept fault, two conditions that hold in every sequence here. Ordinary tests hold them: [`guards-pass`](../../../src/guards/guards-pass.integration.test.ts) for either, and [`guards-record-faults`](../../../src/guards/guards-record-faults.integration.test.ts) for a guard whose kept faults were all removed under a check record that still matches.
- A guard that cannot be checked.
- A change of the guard item, its cases or a cited item, an item added or gone, and an approval record that cannot be read, is a link or is edited by hand.
- A change of the words while this guard itself is checked, after it is loaded, and two commands running at once.
- A binding that fails or is stopped at the time limit, and a kept fault whose patch does not apply.
- The printed count of guards that pass, and a status other than 0 over a guard that passes.

## Sinks

The declaration names none.
The verdict is a list of reasons left empty, which no one call stands for: `reasons.push(` also stands in files of `src` that are about other things, and it withholds a pass where it stands.
The approval record is written through `prepareApproval(` alone, which only [`commands.ts`](../../../src/guards/commands.ts) calls, but its [unit test](../../../src/guards/approval.test.ts) calls it too, so it could be a sink only with that test under `apart`.
