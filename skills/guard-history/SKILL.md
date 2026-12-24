---
name: guard-history
description: Shows which past defects of a project a Spex guard would have stopped. Finds repaired defects in the commit history, issues and pull requests, then checks the guard as it stands today against the code of the commit that introduced each defect and against a commit without it. Use when asked whether a guard earns its keep, which real bugs a guard would have prevented, to back a guard with history, or to prune guards and guard candidates that stop no known defect. Changes nothing in the project but a defect ledger it is asked to update. Use guard-candidates to choose rules and guard to draft one.
license: Apache-2.0
compatibility: Requires Git with the project's history (2.45 or newer in a partial clone), Node 22.15 or newer, tar, and the spex command with verify --output and Java 11 or later, one identified version for every replay of a comparison. A committed check record that matches the guard's model supplies the model check and the proofs; a fresh proof check needs TLAPM via SPEX_TLAPM, as do a binding's tests that check proofs themselves. Issue and pull request history needs the host's CLI, such as gh.
metadata:
  author: sublang-ai
  version: "2.0.1"
---

<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard history

Find the past defects a guard would have stopped, and show it by running the guard on the code that had them.

A **guard** protects one **rule** on every change. `spex verify` proves the rule on a small model and validates the project's code against that model. A **past defect** is a fault that committed code once had and a later change repaired. A guard **would have stopped** it if, checked on the commit that introduced the defect, the guard finds the code doing what the rule forbids, while on a commit without the defect it validates the code.

The check uses the guard as it stands today. Its model is already checked and proved and its check record says so, so a **replay** only builds the past code and validates it against the model, with no model check, no proof and no kept fault. A replay takes about as long as the binding's own build and tests, often under a minute.

Work from the project root. Change no file of the project but a defect ledger the person asks you to update, make no branch or worktree and never run `spex approve`. Everything a replay writes goes to a folder outside the project.

## Input

Take one guard by its ID, several, or every guard under `guards/`. Take any defects the person names, as commits, issues or pull requests, and any bound on the history to read. For a rule with no guard yet, do Step 2 from the rule's words and the code it depends on, report the defects found as **not yet checked**, and stop: only a drafted guard can be replayed.

## Step 1. Read the guard

Read `guards/<guard>/guard.yaml`, the guard item of that ID in the specs with its cases, the rule it cites, the binding's `binding.yaml` and `review.md`, the module or the probes with their tests, and the kept faults. Note:

- each forbidden case and the effect that must never happen;
- the files under `code`, and the names and paths they had earlier (`git log --follow`);
- what the module or the probes call in the code, and the exact call at which a probe causes an outside event. A past commit must offer the same calls to be driven;
- what the review note says the binding does not observe. A defect on such a path cannot be shown;
- each kept fault whose description names a fix it restores.

Then replay the guard on today's commit, with the [replay script](scripts/replay.mjs).

```sh
node <skill>/scripts/replay.mjs --guard <guard> --at HEAD --output <folder>/today
```

Go on only if it prints `Result: Rule proved, code validated`. A guard that fails today is the person's to settle first with `guard`. Use the script here and not `spex verify` in the project, which may write the guard's check record. `--at HEAD` checks the committed code, without uncommitted changes to it.

## Step 2. Find the past defects

Follow [Finding past defects](references/finding-defects.md). Where the person names a defect ledger that `guard-candidates` wrote, start from its rows for this rule as that reference says, and search only what it has not covered. For each defect record the **fix**, the **introducing commit**, the events that reached the wrong effect, the forbidden case or clause of the rule it broke, and whether the defect came with the commit that first added the behavior.

Keep a defect only if all of these hold. Set the others aside with one line each.

- Production code changed. A change to tests, documents or specs alone repairs no defect.
- The old code allowed what this exact rule forbids. A refusal of something permitted is the opposite direction.
- The old code broke what the project meant at the time. Where the specs or the decisions of that day required the old effect, the repair changed the intent: record it as a **change of intent**, apart from the defects. Words that were silent or general on the case required nothing. Where one item of the day forbade the effect and another laid down its cause, the effect was a defect: count it and report the conflict.
- The operation the rule names existed. A defect repaired before any commit carried that operation, as in another program that shared the library, was never this rule's. Restore it if that is useful, report it apart and leave it out of the count.
- The binding observes the effect. Where the rule's words forbid the old effect but the binding's tests or module cannot reach the trigger, set the defect aside as **out of reach** and report the missing history for `guard` to add. It needs no replay: both commits would validate and show nothing.

Judge by the rule's words as they stand today. A ledger may attribute a defect to words since moved to another rule: set it aside for that rule.

Count a defect once, with its regression test, backports, copies on other branches and follow-ups. One fix can repair several effects: judge each by these tests on its own, with its own introducing commit.

A change of intent may still be replayed for the record, since the person may judge the old intent differently. Report such a replay apart and give it no credit.

## Step 3. Replay each defect

Run the script on a commit **with** the defect and on a **control** without it, each in its own new folder outside the project.

| Pair | With the defect | Control |
| --- | --- | --- |
| Before its fix | the fix's parent | the fix |
| At its commit | the introducing commit | its parent, or the fix where the defect came with the behavior |

```sh
node <skill>/scripts/replay.mjs --guard <guard> --at <fix>~1 --output <folder>/before-fix
node <skill>/scripts/replay.mjs --guard <guard> --at <fix> --output <folder>/fix
node <skill>/scripts/replay.mjs --guard <guard> --at <introducing commit> --output <folder>/introduced
node <skill>/scripts/replay.mjs --guard <guard> --at <introducing commit>~1 --output <folder>/parent
```

Run the pair before the fix first: it is the cheapest sign of whether the guard sees the defect at all. Then always try the pair at the introducing commit, which shows the guard at the moment the defect entered, and leave it out only where that commit cannot be driven, saying why. A miss before the fix does not excuse it: an earlier form of the defect may still be caught. The behavior here is the step that gives the wrong effect, as a rollback a partial fix first added: where the parent has no such step, the fix is the control, even where the parent fails for another defect. Where the defect came with the behavior, both pairs share the fix as their control and one run of it serves both. Read ancestry, not dates, to tell a parent.

Where others may change the project meanwhile, clone it once outside the project and run every replay of the comparison from that clone, so that all of them check one revision of the guard. For a binding that runs in under a minute, a replay is cheaper than reading: run the introducing commit's parent early, since it exposes a wrong introducing commit at once.

Read what else each commit of a pair changes. A fix that also changes other behavior on the trigger's path is a weaker control: say so.

The script exports the commit's tree, lays today's `specs/`, guard, binding and probes over it from the working folder, leaves the kept faults behind and runs `spex verify --output` there, with no agent to call. It prints the guard's result with its reasons, the sequence of each finding, each forbidden case the code carried out and where the printed report is. It reads the guard's report file, `report.json`, which `spex verify` leaves only where `spex verify --help` lists `--output`: with an older CLI the script stops before it makes the tree. Give `--spex` the command where `spex` is not on the path, as `--spex "npx @sublang/spex@<version>"` with the version the project uses. The script prints the version it ran: every replay of a comparison must show the same one.

These lines of a replay are expected and no finding:

- `Does not pass` and `reproduced by no kept fault`, since the kept faults were left behind. Only the result counts.
- `The code changed since this guard last passed: …`, or `Not brought in step: --revise is not given` from an older CLI, since past code differs from the code the record holds.

`Model check and proofs: checked here` is a finding about the replay: the check record was missing, unreadable or no longer matched the model, which an adapter can cause. The proofs then need `SPEX_TLAPM`. Without it a run can still report a violation, a difference or a failed case on the code, but never `Rule proved, code validated`.

A past tree often keeps the code elsewhere, lacks a file or offers other calls. [Fitting a past tree](references/fitting-a-tree.md) gives the allowed ways in order, from moving paths to an adapter, and their limits. Use the same fitting for both commits of a pair and for a later control wherever each needs one, and say so where one needed none or another. Where no past tree can be driven within those limits, that reference shows how to restore the defect on today's code as the guard's one kept fault.

One replay at a time is fastest for a binding with long tests; more than two at once rarely saves time.

## Step 4. Read the results

Judge each defect by its own sequence, never by the result line alone. A tree can hold several defects, one fix can repair several, and the result line belongs to whichever the run met first.

A defect is **carried out** on a tree where one sequence there is the incident of Step 2: the test or the module step that produced it sets up the defect's own conditions, takes its route and makes any outside change at its moment; every record before the wrong effect gives the model's effect; and the record of the wrong effect is judged forbidden by the rule, under every translation where their agreement is not proved. Records after it do not matter. A defect can show earlier in its sequence by another forbidden effect of its own, as a secret revoked before it is lost: that counts, and the report names the case really shown and what then went unjudged. An event staged by a mechanism the tree lacks, as a lock it never takes, shows nothing of that tree: give no credit for it. Where even the plainest permitted case fails on a tree, suspect the set-up first: drive the module or the test by hand there and read what the past command said. The script prints the first finding's sequence, or for a kept fault not caught the first that left the model's effect, and names the sequence of each forbidden case the code carried out; `node <skill>/scripts/replay.mjs --read <folder>/before-fix --sequence <number, name or case label>` prints any other of a finished replay, each record with how it was judged, without running it again. A wrong effect that follows an earlier difference in its sequence was never judged, so it shows nothing itself, whatever that earlier difference shows. A violation that matches no named forbidden case still counts: name the clause of the rule.

Recorded events can be the same for different incidents, since a binding maps several concrete situations to one event. Read the test or the driver step behind the sequence on each tree, and say what it really did there.

A commit is a **control** for a defect where the run reports `Rule proved, code validated` and the same incident, by the same test or step with the same conditions and timing, is present there and ends in the model's effect. A control that never reaches the trigger shows nothing either.

A confirmed violation stands even where the tests then fail: a test that asserts the right effect fails on the very defect. The run reports `Violated on the code` in that case, and the failed assertion is worth a line beside it.

| On the commit with the defect | On the other commit | The defect is |
| --- | --- | --- |
| carried out on the introducing commit | a control | **stopped at its commit** |
| carried out on the fix's parent | the fix, a control | **stopped before its fix** |
| its sequence first differs at the wrong effect, judged a difference from the model and not forbidden | a control | **flagged**, at its commit or before its fix |
| carried out | no control: the other commit fails for another reason, or lacks the sequence | **seen**, at its commit or before its fix, with what the other commit reported |
| the incident present and every record of it matched | any | **not stopped** |
| today's code with the fix reversed: the fault's trial carries the defect out, and no sequence of today's code without the patch is judged forbidden at the same records | | **caught when restored** |
| today's code with the fix reversed: the incident present in the trial and every record of it matched | | **not stopped** |
| anything else | | **not shown**, with what each run reported |

**Flagged** is for a defect the rule's own words forbid. A difference that shows another rule's defect is worth a line as **noticed**, with no credit here. Where the guard's records cannot tell one defect from another behind the same incident, say so beside both. Where a partial repair left a narrower form of a defect, that form is a defect of its own, introduced by the partial repair where the project's words then forbade it.

Where the fix is the control of a pair and cannot serve because the guard finds something else on it, another defect or an effect its day still meant, the nearest later commit that descends from the fix and is a control may take its place. A guard strengthened since often validates only from one commit on, so look once for the earliest commit that validates and try it for every such defect whose fix it descends from. Name it and each commit between that changes the binding's `code` on the incident's path, with what each changes and how many others touch `code`, and give the outcome as stopped **against a later control**. Nothing stands in for an introducing commit's parent.

An unreached trigger, a build that failed, tests that failed before the incident was recorded and judged, a fault not tried or a patch that did not apply shows nothing about the guard: that is **not shown**, with its cause. A defect can hold several outcomes. Report the strongest, in the table's order, with the others beside it.

Never edit the guard, a case or a probe to turn a result. Where a replay shows the guard missing a defect its rule forbids, or a wrong effect that matches no forbidden case, that is a finding about the guard: report it for `guard` to add as a case or a test.

## Step 5. Report

Give, for each guard, in this order:

- the rule in plain words and the guard's result today;
- each defect **stopped at its commit**, with its fix, its introducing commit, the commit compared, the forbidden case the code carried out or the clause of the rule where no case names it, and the step of the wrong effect in plain words;
- each defect **stopped before its fix**, **flagged**, **seen**, **caught when restored**, **not stopped** and **not shown**, each with its commits, its control or why there is none, and why its introducing commit was not replayed;
- the defects set aside in Step 2, one line each, those **out of reach** first, with what a direct run of the old code showed where you made one, which earns no credit, then each **change of intent**;
- what was searched: the paths and their earlier names, the range of history, the issue and pull request sources, and what was not available;
- every fitting used, with each adapter's whole difference;
- for each defect, whether the guard, or the event, value or kept fault that shows it, was written after the fix. A kept fault written from the fix is caught almost by construction. A replay on the past tree is the independent evidence, so give it before what the kept fault shows.

Where the person asked for the ledger to be updated, write in each defect's `Checked` column the guard, the commit whose guard, binding and probes were replayed, the outcome and the commits replayed, which for a restored fault is today's commit. With the outcome, name each file the replay carried. Write an outcome only from replays whose script printed no uncommitted file. Otherwise leave the row as it was and say why: committing the person's work is not yours to do. Add a row for each defect the ledger lacked, and change nothing else in it.

Close with one line for each guard: how many past defects it would have stopped at their commits, how many more before their fixes, how many more it flagged, how many more it saw without a control, and how many more it catches only when restored. Say plainly when the count is zero. A guard that stops no past defect can still protect against a serious loss, and a defect out of its reach is a reason to strengthen it, not to forget the defect; whether to keep the guard is the person's decision.

`Rule proved, code validated` on a past commit is no proof about that code, and a replay shows only what the binding's tests or module reach on that tree. Claim nothing beyond the reports.

## Customizing

Edit `references/finding-defects.md` to change where defects are looked for and which count, and `references/fitting-a-tree.md` to change how far a past tree may be fitted.
