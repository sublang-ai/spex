<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-265: Checks Follow What a Change Can Affect

## Status

Accepted (2026-12-18).
Amends [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

A plain `spex verify` reuses the model check and proofs, which take a few minutes for this repository's guards, and repeats every kept fault, which takes most of a run.
Setting `SPEX_AGENT` both names an agent and asks for it, so a variable set in advance turns a check into a run that edits files and cannot pass.
A pull request can commit a check record that no machine but its author's produced.
Code that performs a guarded effect outside the code a binding lists leaves no record, so no check on the code can find it.

## Decision

Every condition that selects a check is a comparison a tool makes.
An agent writes a guard and never decides what a run checks.

### Calling the agent

`SPEX_AGENT` names the agent's command and asks for nothing.
`spex verify --revise` asks for a guard to be brought in step under [DR-258](258-a-guard-keeps-in-step-with-the-code.md), and a run without it calls no agent.
Refuse `--revise` with `--full`, or without an agent named.
Keep removing `SPEX_AGENT` from the agent's environment, so that no `spex verify` it runs, of this version or an earlier one, can call an agent.

### Reusing kept faults

Add a `faults` part to the check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)): one digest of the model digest, the code digest, the binding's folder, its probes and the guard's kept faults.
Skip the kept faults where that digest is as recorded.
Bind the part to the model and code it was earned on, so that no later change to either, and no merge of two changes, leaves it standing for a combination never tried.
Write it only from a run that tried every kept fault and may record the code digest ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)), keep it where a run skipped them, and otherwise remove it, as where a trial fell short or its inputs changed during the run.
Count the kept faults on the guard as it stands, whatever the record holds.
Keep `format` 2, since the model evidence stays compatible and an earlier CLI refuses the new key either way.
Always validate the project's code against the model, whatever the record holds, because that result also depends on files and tools no digest in the record covers.
Keep wider digests out of the record: one over all a run copies would change in every guard with almost every code change and put concurrent changes in conflict.

### Sinks

A binding may name `sinks`, the texts by which the project's code reaches the guarded effect, and `apart`, the paths that may hold them without being code the rule depends on, such as a test of the sink.
A guard cannot be checked while a file of the binding's `files` outside that code, the probes, `guards/` and `apart` holds a sink's text.
Match text, not syntax, so the check serves any language.
Listing a matched file under `code` only widens what is guarded, while `apart` and a dropped sink narrow the search, so an agent that brings a guard in step drops no sink and says in the binding's review note why each path under `apart` stands there, for a reviewer to read.
The `guard` skill places a probe at the sink where it can, so that each caller a test runs is observed ([DR-256](256-what-a-guard-models-and-observes.md)).

### This repository

On a pull request, run `spex verify --full` on each guard whose check record the pull request adds, changes or removes, on every guard where that comparison is uncertain, and plain `spex verify` on the others.
Start each full run without the committed record and fail the check unless the record it writes holds the parts and digests of the one the pull request commits, since a full run judges the files and not what the record claims of them.
A removed record needs no such comparison.
A record on `main` is then one CI established, or one that fails to match and is not used.

## Consequences

A kept fault's result also depends on tests and helpers outside the digests, so a change there that stops a fault being caught is found at the next `--full`, which every release runs.
Code that reaches the effect without a sink's text, or that no test runs, stays unseen; a project's own linter can forbid the first.
A sink's text in a comment or a string is matched too, and is settled by listing the file under `code` or `apart`.
A pull request that leaves a stale record repeats the checks it would have skipped until a later change commits the record.
The proof system stays a rolling build ([DR-252](252-a-guard-is-kept-beside-the-code.md)), so a new build can first fail at a release with no change to a guard.
