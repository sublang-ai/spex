<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-258: A Guard Keeps in Step with the Code

## Status

Accepted (2026-12-10).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md).

## Context

A guard's model follows the code ([DR-257](257-the-model-follows-the-code.md)), so a change to the code's steps leaves the model behind.
Agents change code many times a day.
If a person had to approve the model, the binding and the probes again each time, the guard would be dropped, or approved unread.
If nobody brought the model up to date, the guard would fail on a change that broke nothing, or pass on records that no longer show what the code does.

Two things were also paid for on every change that most changes cannot affect: TLC's search of the model and the proof system's run depend on the translations and their proofs alone, and neither reads the code.

Considered and declined:

- a language model inside the check: what a guard establishes must not rest on an agent's judgement, so an agent may revise a guard's files and Spex, TLC and the proof system alone judge them;
- an agent's SDK in the command line: the package manager stays free of one ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)), and a project already has an agent it runs by a command;
- a stored result that says the model was checked and proved: a file an agent can write is no evidence that a tool ran, where the base revision of a change has passed the project's own checks;
- an agent that may change the code a rule depends on while it brings the guard in step: a guard could then be made to pass by changing what it guards;
- Spex committing what an agent revised: a commit is the project's act, and a review must see it.

## Decision

### What a person approves

A person approves the rule and the cases: the guard item, the rule and the items those cite directly.
`spex approve` records their digests and no other.
It still prints each case's steps under its plain words, so a person can see how the guard reads a case.
The checks establish that the steps the guard file gives for a case are allowed or forbidden by every translation and, where the case is permitted, seen on the code, and where it is forbidden, reproduced by a kept fault.
That those steps say what the case's words say is the drafting agent's reading, which `spex approve` prints and no tool checks afterwards; with a base, every run names each case whose steps changed since the base.
A run compares an approval record's digests with the items and cannot tell who approved them: a run that sees an agent write the record refuses it, and every run of a change from a base names what was approved since it, so the review of the change holds it, and where a project wants one, a rule of its repository on who may change approval records.

Nothing else of a guard needs a person's approval: the guard file, the translations, the proofs, the kept faults, the binding and its probes.
Each of them is checked by `spex verify` instead.

| File | What holds it |
| --- | --- |
| A case's steps | TLC checks them under every translation, each permitted case must be seen on the code as its steps state, and each forbidden case must be reproduced by a kept fault, its steps being those the fault's copy takes. A module also causes a forbidden case's steps on the code, its last step judged as any record. That they say what the case's words say rests on the drafting agent's reading. |
| A translation | The cases, the comparison of translations, the proof of the rule, and the code validated against the model. |
| A proof | The proof system, with Spex's check of what a proof may rest on. |
| The binding and its probes | Every kept fault must be caught through them, and a sequence that is not whole leaves the code not validated, though a violation among the records of it that TLC judges still counts. |
| A kept fault | It changes only the code the rule depends on, and is caught only by an effect the rule forbids. Every forbidden case must be reproduced by a kept fault, its steps seen on the fault's copy and ending in an effect the rule forbids. |

### The code a rule depends on

A binding's declaration names, among the files a run copies, **the code the rule depends on**: the files that hold the steps the model follows.
Where it names none, every copied file but a probe is taken.
A kept fault changes those files and no other.

### A change, and what runs on it

`spex verify` takes a **base**: a revision of the project whose tree passed its checks.
A project whose main branch can hold a merged tree that was never checked, as where a branch need not be up to date, checks each merged tree or runs the checks that gate a merge with no base.
A **change** is everything that differs between the base and the working folder.
A change **touches the code** of a guard where it changes, adds or removes a file of the code its rule depends on.
It **touches the model** where it changes an approved item, the guard file, a translation, a proof file or the binding's declaration.
Whatever cannot be shown to hold the bytes the base holds at its path counts as touched, whether or not Git tracks or ignores it, and a link is read by what it leads to, as the copy reads it, touching where that lies outside the project or cannot be compared with the base.

| The change | What runs |
| --- | --- |
| Touches the code and not the model | An agent brings the guard in step, where one is named. The model is then checked, the rule proved and the code validated. |
| Touches the code and the model | The guard was already revised in this change, so no agent is called. The model is checked, the rule proved and the code validated. |
| Touches the model and not the code | The model is checked, the rule proved and the code validated. |
| Touches neither | The code is validated against the model, on the code and on each kept fault. The model is not checked and the proofs are not run again. |

A change that touches both was revised by a person or by an agent's earlier commit, so an agent that revised the model is not called again for the same change.
The last row rests on the base: what TLC and the proof system found there holds of files that have not changed since.
A result that rests on it says so and names the base.
Without a base everything runs and no agent is called, as when a guard is first drafted.
Where a change touches what installs or fixes the version of Spex, TLC or the proof system, a project's CI runs `spex verify` with no base, since what a base found under other tools says nothing of these.
A project also runs it that way from time to time, since the proof system's build can change under an unchanged guard ([DR-252](252-a-guard-is-kept-beside-the-code.md)).

### Bringing a guard in step

The project names its agent by a command, in the environment variable `SPEX_AGENT`.
Spex runs that command in the working folder and gives it, as text, the guard to bring in step, the files of the change that touch its code, the `guard` skill to follow, and that it commits what it revises.
The agent reads the changed code and revises what the change requires: the declaration, the case steps, the translations and their proofs, the module, the probes and the project's tests.
It replaces a kept fault of that guard only where the fault's patch no longer applies, and the kept faults must still reproduce every forbidden case; it changes no kept fault of another guard, whether its patch applies or not.

When the command ends, Spex checks what it did before it checks the guard.

| What the agent did | Spex |
| --- | --- |
| Changed a file of the code any guard's rule depends on | The guard is not checked: the result is Inconclusive. |
| Changed or removed a kept fault of the guard whose patch still applied, or any kept fault of another guard | The same, the cause saying which. |
| Changed an approved item of any guard | That guard is not approved, and cannot pass until a person approves it. |
| Wrote or removed any guard's approval record | The same: an approval is a person's act. |

Spex then checks the guard as revised, and the report lists each file the agent revised.
The agent commits what it revised; Spex commits and stages nothing.
What the command did is what differs, among the change's files and every file a guard of the project loads, copies or runs, whatever guards the run names and whatever Git ignores, between the working folder before and after it, and between the commit `HEAD` named before it and the one it names after, so that a commit shows though the command restored the working file.
A guard the agent revised does not pass in that run, and the run fails, since a guard checked earlier in it may have read a file a later command revised; the report names each revised file not committed.
The run that checks the agent's commit names no agent, and every step runs there on the guard as it stands: its block says `Not brought in step again: the change already revises the guard.` where the commit revised the model, and `Not brought in step: SPEX_AGENT names no agent.` otherwise.
Where the changed code can do what the rule forbids, the agent still revises the model to say what the changed code does, changes neither the code, the rule nor a case, and bends no translation to keep the rule: TLC finds Rule broken on the model, prints the sequence, and the person decides.

Where no agent is named, a change that touches the code and not the model runs everything on the guard as it stands and says that the guard was not brought in step.
The guard passes or fails by what the tools find.

### In CI

A project runs `spex verify` with the base of each change after its lint and tests, with Java, the proof system and, where it has one, its agent, which commits to the change's branch.
It fails where a validated run breaks the rule, where the code no longer matches the model, where a rule or a case changed without a person's approval, or where an agent revised a guard.
`spex verify` exits `3`, a status of its own, where an agent revised a guard and the revision is fit to publish, so that the commit the job pushes holds every revision an agent made, whether it passes being the next run's to find: no agent changed what it may not, of any guard, or failed, every file an agent revised is committed, whatever Git ignores, the working folder holds no other uncommitted change among the files Git does not ignore, and Spex could read every guard of the project.
Otherwise the report says why the run is not fit to publish, and its last line says not to publish the agent's commits.
The job pushes the agent's commits only at that status; at any other failing status it pushes nothing, and a person reads the report.
The result that counts is then that of a run on a clean checkout of the pushed commit, from the same base and with no agent named, where lint and tests run again on what the agent revised.

## Consequences

- A person reads the rule and the cases once, and again only when they change. A change to the code asks nothing of them while the rule holds.
- What an agent revises shows in the change's diff, and the checks do not depend on who wrote a file.
- A weaker binding or kept fault is not stopped by an approval. The limits above and the review of the change stand in its place: a kept fault is replaced only when it cannot apply, must still be caught by a forbidden effect, and is bounded by the approved forbidden cases, each of which the kept faults must still reproduce.
- A passing result belongs to a commit that no agent changed while it was checked.
- A check with a base is only as sound as the base: a base that never passed carries a model that was never checked.
- Forbidden cases that state different effects of the same steps cannot be reproduced by one fault that does the same each time, so such a guard needs a kept fault for each; this repository's two guards have fewer and do not pass until the rest are planted ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
- A run that calls an agent is not repeatable, and a run without one is, as before.
- A guard in a project with no agent named works as it did, less the approval of its other files.
- This repository's own pull-request and release checks name no agent and run `spex verify` with no base, since a pull request merges on its head's checks while `main` may have moved, `main` runs no validation and the checker is in the tree; a guard that needs revising is revised before the push.
