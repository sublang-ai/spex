<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What an agent changed

The [tests](revisions.test.mjs) use the [lock fixture](../../../src/guards/guards-fixture.test.ts) and its [second guard and agent stand-in](../../../src/guards/guards-agent-fixture.test.ts).
The second guard, `gate-2`, has its own copy of the lock's code under `gate/`, its own binding and its own kept fault.
Before the tests, Spex approves both guards and checks the lock guard once, without `--revise` and with no `SPEX_AGENT`, which writes its check record.
The probe then drops that record's `faults` part, as after a trial of the kept faults that fell short: a run that checks the guard and writes no `code` part anew writes no `faults` part either [guards-76](../../../specs/packages/guards.md#guards-76), so a `faults` part it dropped would leave the record not committed and keep every such run from being published, whatever the agent did.
Each test then copies that project, commits a change to the lock's code since the check record, and runs `spex verify --revise lock-9 lock-9` once with `SPEX_AGENT` naming a stand-in that makes the test's changes and commits them.
Only the lock guard is named in the run, always twice; the run checks it once and calls the stand-in once, for it.
Naming it twice lets a second check of the guard show in the same run, where a change the stand-in made for the first block is already part of what the second starts from.

## Events

| Event | Who performs it | What the probe reads, and when |
| --- | --- | --- |
| `inspect` | Spex, in [`bringInStep`](../../../src/guards/agent.ts), takes its picture of the project and tests which of the guard's kept faults apply before it runs the command | Before the run, the [probe](probe.mjs) checks the same patch with `git apply --check`, apart from Spex. The one setup in which it does not apply moves a context line of the lock's code and leaves the lock's behavior as it was. |
| `revise` | The stand-in, the agent's command: it writes and commits the test's changes, and for `sign` runs the copy's built `spex approve`. For a repaired kept fault it also commits the check record the agent's own run would leave: the record a plain `spex verify lock-9`, without `--revise`, writes on a copy of the project with the stand-in's other changes made and committed, a late change held off for that run | After the run, the probe compares the files and `HEAD` before the run with those the stand-in noted when it returned, by file digests and by `git diff --name-only` between the two commits, so that a change seen only in the commit counts. Each spec change in this fixture changes one known approved item. Where the stand-in committed a record, the probe also checks that the run left it as committed, or put back the record as it was before the command where a change the agent may not make kept the guard from passing [guards-76](../../../specs/packages/guards.md#guards-76), so that no change to the record keeps the run from being published on its own. |
| `finish` | Spex, at the run's end: `settleLate` then `broughtReasons` and `notFit` in [`verify`](../../../src/guards/commands.ts) | The probe reads the pass count the run printed and the exit status `verify` returned, separately; `passes` is whether any block of the guard ends `Passes`, a count other than `0` as the run names no other guard, and `fit` is exit `3`. Once the records are written it also checks that the count agrees with the guard's last line, that it is of one block and that the stand-in was called once, so that a run that breaks one of these is still judged. A change made at a second call would be read as `late`. `late` is whether a protected path of either guard differs, in the working folder or by a commit, between what the stand-in left and the run's end. |

The late change is made by the lock's binding module, which a test with `late` extends before the fixture is committed: when Spex first loads it to validate the lock's code, after the command returned, it appends a line to `lock-9`'s approval record, which stays uncommitted, or appends a line to the lock's code and commits it.
It is no process the stand-in started, so it stands in for one; Spex attributes what differs at the run's end to the last command all the same.
A run whose command already stopped the guard's checks, by changing code or a kept fault that applied, never loads the module, so no test combines those with a late change.

## Parties the code calls

- Git: the commit trees `HEAD` names, the paths a commit changed, and whether a path is committed.
- The stand-in: what it changes, and its status, always 0 here.
- The inner run's TLC and proof system, through the [test hook](tools.mjs): within one test process it hands back the answer an earlier call gave for equal inputs, the lock guard's vocabulary, events, case steps, translations, proofs and the call's own arguments, sequences and record book included for a judgment. The first call of each kind runs the real tool. The hook decides nothing about the agent: every run still loads the project, runs the command, compares the pictures, checks the approval and decides both verdicts. It replaces `./tlc.js` for `commands.js` and `./checks.js` and `./proofs.js` for `verify.js` by module resolution, so a new import from those modules there must be added to it.
- `verify` runs in the test's process, on the copy's build, so that the hook applies; its output is captured from `process.stdout`.

## The code declared

| File | Why the rule depends on it |
| --- | --- |
| `src/guards/agent.ts` | The pictures, what a command did (`judge`), the kept faults that applied, what an agent may not change (`prohibited`), late changes (`since`), the reasons a revised guard does not pass, by its own command's changes and by another block's, and `notFit` |
| `src/guards/head.ts` | The tree `HEAD` names and whether a path is committed |
| `src/guards/commands.ts` | Which guards a run checks, each once; the run's end: late changes settled, the reasons added, the count and the exit status |
| `src/guards/verify.ts` | Bringing the guard in step, stopping it for rows one to three, the approval as the agent left it, the reason for another guard's change and whether a guard's report passes |
| `src/guards/report.ts` | The guard's last line and the count line the probe reads |
| `src/guards/approval.ts` | The approval record's path and how its digests are compared |
| `src/guards/items.ts` | The items read from the working folder and from a commit's file |
| `src/guards/files.ts` | Every guard's declaration, guard file and items, read for the rows |
| `src/guards/patch.ts` | Whether a kept fault's patch applies |

## guards-82

[The rule](../../../specs/packages/guards.md#guards-81) is about the two verdicts at the run's end, so the effect is read there and nowhere else.
Using the stand-in's notes and Git, not Spex's list of revisions, lets a change Spex missed count against the verdicts.
Each kept fault changes one decision: a row left out of what keeps a run from being published (`code-unbarred`, `own-fault-unbarred`, `approvals-unbarred`), an approval judged by the working text alone (`working-text-only`), another guard's change counted only where it is its approval record (`records-only`), the agent's matching approval record accepted (`trust-matching-record`), or a late change left out of the guard's revisions (`early-snapshot`).
`checked-again` alone changes two places, the two that keep a guard named twice from passing after a change the agent may not make: the run checks each named guard once, and at its end a block does not pass for such a change a command made at another block of the guard.
With either in place no block passes, so only the two together can show the breach.
[`guards-agent-repeats`](../../../src/guards/guards-agent-repeats.integration.test.ts) covers each kind of such a change with the guard named twice, another guard's kept fault among them.

The 32 tests record 32 sequences of three records.
They reach 48 of the model's 194 steps: each kind of change alone, several two- and three-change combinations, and both kinds of late change. The other combinations the model allows are claimed by the model and not tested on the code.

Outside the model, so no step of this guard checks them; where the rule bars them, it does so by its wording alone:

- a change, addition or removal of another guard's kept fault, and the removal of a kept fault of this guard that applied, both of which the rule bars, and a kept fault of this guard added, which it does not;
- a change to another guard's check record, which keeps a run from being published by [guards-65](../../../specs/packages/guards.md#guards-65) and not by the rule;
- a late change to a kept fault or an approved item;
- a check record holding a `faults` part before the run, which a run that writes no `code` part anew drops, so that the record is a change not committed and keeps the run from being published by [guards-65](../../../specs/packages/guards.md#guards-65) and not by the rule;
- a command that fails, could not start or is stopped, and several commands in one run, the guard item naming one command that ends with status 0;
- a change made and undone in both the working folder and the commit before Spex compares them, concurrent writers and file aliases;
- a guard that cannot be read, and unrelated uncommitted changes.

In the model but driven by no test, and so claimed by the model alone:

- a file of the code, an item's file or an approval record added or removed, which the model counts as a change, and the approval record of this guard removed;
- a late change after a command that stopped the guard's checks, and a late change by a process the command itself started, which the binding module stands in for.

The integration suite covers several of these by their exact lines in [guards-69](../../../specs/packages/guards.md#guards-69).
The tests assume successful local file and Git operations and a stand-in that ends with status 0.

## Sinks

`sinks` names `bringInStep(`, the call in [`verify.ts`](../../../src/guards/verify.ts) that runs an agent's command for a guard, and `notFit(`, the call in [`commands.ts`](../../../src/guards/commands.ts) that decides whether the run is fit to publish; [`agent.ts`](../../../src/guards/agent.ts) defines both.
No file of `src` outside the code above holds either, so nothing is held apart.
