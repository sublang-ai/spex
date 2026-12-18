<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-265: Checks Follow What a Change Can Affect

## Status

Accepted (2026-12-18).
Amends [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

Four problems with `spex verify` as it stood:

| Problem | What happened |
| --- | --- |
| Kept faults repeat | A plain run reused the model check and proofs from the check record but tried every kept fault again, which took most of the run. |
| A variable calls the agent | `SPEX_AGENT` both named an agent and asked for it, so a shell that set it in advance turned a check into a run that edits files and does not pass. |
| A record is taken on trust | A pull request could commit a check record that no machine but its author's produced. |
| Unlisted code is unseen | Code that performs a guarded effect outside the code a binding lists writes no record line, so no check on the code could find it. |

## Decision

Every condition that selects a check is a comparison a tool makes.
An agent writes a guard and never decides what a run checks.

### 1. Only `--revise` calls the agent

- `SPEX_AGENT` names the agent's command and asks for nothing.
- `spex verify --revise` asks for a guard to be brought in step under [DR-258](258-a-guard-keeps-in-step-with-the-code.md); a run without it calls no agent.
- `--revise` is refused with `--full`, and where `SPEX_AGENT` names no agent.
- `SPEX_AGENT` is still removed from the agent's own environment, so that no `spex verify` the agent runs, of this version or an earlier one, calls an agent in turn.

### 2. Kept faults are reused from the check record

The check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)) gains a `faults` part holding one digest of:

- the model digest and the code digest;
- the binding's folder and its probes;
- the guard's kept faults.

A plain run skips the kept faults where that digest is as recorded, and says so.

The model and code digests are inside it so that the evidence belongs to one combination.
A later change to the model or the code, or a merge of two changes, then gives another digest, and the kept faults are tried again.

What a run does to the part:

| The run | The `faults` part |
| --- | --- |
| Tried every kept fault, and may record the code digest ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)) | Written anew |
| Skipped the kept faults | Kept as it is |
| Any other, as where a trial fell short or its inputs changed during the run | Removed |

Decided alongside:

- The kept faults are counted on the guard as it stands, whatever the record holds.
- `format` stays 2: the model evidence stays compatible, and an earlier CLI refuses the new key with or without a new number.
- The project's code is still validated against the model on every run, because that result also depends on files and tools no digest in the record covers.
- No wider digest enters the record: one over all the files a run copies would change in every guard with almost every code change and put concurrent changes in conflict.

### 3. A binding names its sinks

A sink is a text by which the project's code reaches the guarded effect, such as the name of the function that performs it.

- A binding may name `sinks`, and under `apart` the paths that may hold a sink without being code the rule depends on, such as a test of the sink.
- A guard cannot be checked while a sink's text stands in a file of the binding's `files` that is none of: code the rule depends on, a probe, a file under `guards/`, a path under `apart`.
- The match is on text, not syntax, so the check serves any language.

Listing a matched file under `code` widens what is guarded, while `apart` and a dropped sink narrow the search.
So an agent that brings a guard in step drops no sink, and says in the binding's review note why each path under `apart` stands there, for a reviewer to read.

The `guard` skill places a probe at the sink where it can, so that each caller a test runs is observed ([DR-256](256-what-a-guard-models-and-observes.md)).

### 4. This repository's CI reproduces changed records

On a pull request:

| Guard | Run |
| --- | --- |
| Its check record is added, changed or removed by the pull request | `spex verify --full` |
| Every guard, where that comparison is uncertain | `spex verify --full` |
| The others | `spex verify` |

- Each full run starts without the committed record, since it judges the files and not what a record claims of them.
- The check fails unless the record the run writes holds the parts and digests of the one the pull request commits.
- A removed record needs no such comparison.

A record that reaches `main` is then one CI reproduced.
A record that does not match its files is not used by any run ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).

## Consequences

Gaps that remain:

| Gap | What bounds it |
| --- | --- |
| A kept fault's result also depends on tests and helpers outside the digests, so a change there can stop a fault being caught. | Found at the next `--full`, which every release runs. |
| Code that reaches the effect without a sink's text, or that no test runs, stays unseen. | A project's own linter can forbid the first. |
| A sink's text in a comment or a string is matched too. | Settled by listing the file under `code` or `apart`. |
| A pull request that leaves a stale record repeats the checks it would have skipped. | Ends when a later change commits the record. |
| The proof system stays a rolling build ([DR-252](252-a-guard-is-kept-beside-the-code.md)), so a new build can first fail at a release with no change to a guard. | Not bounded here. |
