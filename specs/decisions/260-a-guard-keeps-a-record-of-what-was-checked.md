<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-260: A Guard Keeps a Record of What Was Checked

## Status

Accepted (2026-12-11); revised (2026-12-14).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md).

## Context

TLC's search of the model and the proof system's run read the translations and their proofs alone, so a change that leaves those as they were has nothing new to find there ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
To leave them out, a run was given a base: a revision whose tree had passed its checks.
A person had to know that revision and name it, and the run rested on something no tool could check: that the base had passed.
The usual base, the merge base with the main branch, holds only where that branch is protected by checks that every merged tree passed.
A tool cannot ask its user to remember which revision passed, nor assume how a project's branches are kept.

Considered and declined:

- a base chosen for the user, such as the merge base with the branch a branch tracks: it names the revision for the person and keeps every assumption about it;
- a record kept outside the project, in the user's cache folder: a CI machine starts with none, and a teammate's machine holds another;
- a record of a revision that passed: a revision says nothing of the files that were checked, and two branches that hold the same model would each prove it again;
- a record that Spex signs: a key kept on the machine that runs the check protects nothing from whoever runs it.

## Decision

### The check record

Each guard keeps a **check record**, `guards/<guard>/checked.json`, a tracked file that `spex verify` writes and a person commits with the change.
It says what the tools last established of the guard, by the content they read and not by a revision:

| Part | Says | Written |
| --- | --- | --- |
| `model` | The digest of the **model**: the items a person approves, the guard file, the binding's declaration, the translations and the proof files. With it, the versions of Spex, TLC and the proof system that checked and proved it. | Where the cases hold under every translation, the translations agree, TLC checked the model and found the rule kept and applying, and the proofs are accepted. |
| `code` | The digest of the files of the code the rule depends on. | Where the guard passes. |

The record holds digests and versions and nothing else: no time, no machine and no revision, so that two runs that find the same write the same bytes, and a run that finds what the record says changes no file.
A `model` part a run finds no longer true is removed; a `code` part stays until the guard passes again, so that the change since it is still found.
A part is written of the files the tools read: one whose files changed while the guard was checked is not written anew.

### What a run takes from it

`spex verify` reads the record of each guard and compares it with the guard as it stands.

| The record | What runs |
| --- | --- |
| Its `model` part holds the model's digest and this version of Spex | The model is not checked and the proofs are not run again. The code is validated against the model, on the code and on each kept fault. |
| It does not | Everything runs. |

The recorded versions of TLC and the proof system identify the tools that ran but do not decide reuse.
Where the model is as the record holds it and the code is not, the change touches the code and not the model: the agent `SPEX_AGENT` names brings the guard in step, as [DR-258](258-a-guard-keeps-in-step-with-the-code.md) decides, and where none is named everything but the model check and the proofs runs on the guard as it stands.
Where neither is as the record holds it, the change already revises the guard and no agent is called.
A guard with no record, or whose record cannot be read, has everything run and no agent called.

A result that takes the model check and the proofs from the record says so, and counts among what it assumes that the record is true.
`spex verify --full` takes nothing from any record: every step runs on every guard, and the records are written as after any run.

A run no longer takes a base to choose its steps.
`--since` is removed, with the lines that named what was approved and which case steps changed since a revision: the diff of a change shows both.

### Who may write it

The record is a file in the repository, so whoever can commit can write one, as with the approval record.
It is evidence that a tool ran only as far as the project trusts its commits.

- A run in which an agent's command changed a guard's model, code or check record takes nothing from that guard's record: every step runs on it, and Spex writes the record it finds.
- A record an agent committed that differs from the one Spex then writes leaves an uncommitted change, so the run is not fit to publish ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)); an agent therefore runs `spex verify` itself and commits the record it leaves.
- This repository trusts committed records for `spex verify` before a push and on every pull request. Release validation runs `spex verify --full` on the prepared tree so that publication depends on a fresh model check and proof for every guard.
- A project that cannot trust the records in a proposed change runs `spex verify --full` before merging it.
- A service that runs the checks and keeps their records, for projects that want that guarantee without the cost of a full run on every change, is left to a later decision.

### What Spex writes

`spex verify` writes, in the project, the check record of each guard it checked, and only where its content changes; it still writes no result, copy or generated file there, and commits and stages nothing.
A record that cannot be written is told in the guard's block and changes no result.

## Consequences

- A person names no revision: `spex verify` alone runs what the change calls for, on a developer's machine and in CI alike.
- The first run on a guard, and the first after an upgrade of Spex, runs everything.
- A teammate who pulls a change with its record does not prove the model again, and a machine with no proof system can still find the rule proved, by the record.
- Two branches that change one guard's model each write its record, and their merge conflicts in it; running `spex verify` on the merged tree writes the record again.
- A record that is not committed costs time, not soundness: the next run on another machine checks and proves the model again.
- A check that takes from a record is as sound as the commit that holds it. A full run rests on no record.
