<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-265: Checks Follow What a Change Can Affect

## Status

Accepted (2026-12-18); revised (2026-12-22).
Amends [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

Three problems with `spex verify` as it stood:

| Problem | What happened |
| --- | --- |
| Kept faults repeat | A plain run reused the model check and proofs from the check record but tried every kept fault again, which took most of the run. |
| A variable calls the agent | `SPEX_AGENT` both named an agent and asked for it, so a shell that set it in advance turned a check into a run that edits files and does not pass. |
| Unlisted code is unseen | Code that performs a guarded effect outside the code a binding lists writes no record line, so no check on the code could find it. |

## Decision

Every condition that selects a check is a comparison a tool makes.
An agent writes a guard and never decides what a run checks.

### 1. Only `--revise` calls the agent

- `SPEX_AGENT` names the agent's command and asks for nothing.
- `spex verify --revise` asks for a guard to be brought in step under [DR-258](258-a-guard-keeps-in-step-with-the-code.md); a run without it calls no agent.
- Spex refuses `--revise` where `--full` is given or `SPEX_AGENT` holds no command.
- `SPEX_AGENT` is still removed from the agent's own environment, so that no `spex verify` the agent runs, of this version or an earlier one, calls an agent in turn.

### 2. Kept faults are reused from the check record

The check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)) gains a `faults` part holding one digest of:

- the model digest and the code digest;
- the binding's folder and its probes;
- the guard's kept faults.

A plain run skips the kept faults where that digest is as recorded, and says so.

Including the model and code digests keeps a change, or a merge of two changes, from reusing the evidence for a combination of model and code that was never tried.

What a run does to the part:

| The run | The `faults` part |
| --- | --- |
| Tried every kept fault and earned a fresh `code` part ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)) | Written anew |
| Reused the kept faults from the record | Kept as it is |
| Otherwise, as where a trial failed or its inputs changed during the run | Removed |

Decided alongside:

- The kept faults are counted on the guard as it stands, whatever the record holds.
- `format` stays 2: the model evidence stays compatible, and an earlier CLI refuses the new key with or without a new number.
- The project's code is still validated against the model on every run, because that result also depends on files and tools no digest in the record covers.
- No wider digest enters the record: one over all the files a run copies would change in every guard with almost every code change and put concurrent changes in conflict.

### 3. A binding names its sinks

A sink is a text by which the project's code reaches the guarded effect, such as the name of the function that performs it.

- A binding may name `sinks`, and under `apart` the paths that may hold a sink without being code the rule depends on, such as a test of the sink.
- A guard cannot be checked while a file a run copies holds a sink's text, unless the file is code the rule depends on, is a probe, lies under `guards/` or is listed under `apart`.
- The match is on text, not syntax, so the check serves any language.

Listing a matched file under `code` widens what is guarded, while `apart` and a dropped sink narrow the search.
So an agent that brings a guard in step keeps every sink and explains each path under `apart` in the binding's review note, for a reviewer to read.

The `guard` skill places a probe at the sink where it can, so that each caller a test runs is observed ([DR-256](256-what-a-guard-models-and-observes.md)).

### 4. A pull request checks the guards it affects

A pull request affects a guard where either of these differs from the base's, in the bytes of a file or in which files there are:

- the guard's own files, such as its model, translations, proofs, binding, kept faults or records;
- its scope of code, which is the code its rule depends on, as its binding names it.

On a pull request this repository runs the same `spex verify` on each guard it affects, a new guard among them, and leaves the full verification to the full checks ([DR-199](199-release-gated-full-validation.md)) [[release-65](../packages/release.md#release-65)].

Compare with the base and not with the guard's check record, because an author who checks a change also commits the record that matches it.

## Consequences

Gaps that remain:

| Gap | What bounds it |
| --- | --- |
| A plain run takes a committed check record on trust, though only its author's machine may have produced it. | `--full` reuses no record, and every release of this repository runs it ([DR-199](199-release-gated-full-validation.md)). |
| A pull request that changes only a guard's items, or code outside its scope, does not run that guard. | `spex verify` before the push and `--full` at a release run every guard ([DR-252](252-a-guard-is-kept-beside-the-code.md)). |
| A kept fault's result also depends on tests and helpers outside the digests, so a change there can stop a fault being caught. | Found at the next `--full`, which every release runs. |
| Code that reaches the effect without a sink's text, or that no test runs, stays unseen. | A project's own linter can forbid the first. |
| A sink's text in a comment or a string is matched too. | Settled by listing the file under `code` or `apart`. |
| A change that leaves a stale record makes later plain runs repeat the checks it would have saved. | Ends when a later change commits the record. |
| The proof system stays a rolling build ([DR-252](252-a-guard-is-kept-beside-the-code.md)), so a new build can first fail at a release with no change to a guard. | Not bounded here. |
