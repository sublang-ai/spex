<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-265: Checks Follow What a Change Can Affect

## Status

Proposed (2026-12-18).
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
`spex verify --in-step` asks for a guard to be brought in step under [DR-258](258-a-guard-keeps-in-step-with-the-code.md), and a run without it calls no agent.
Refuse `--in-step` with `--full`, or without an agent named.

### Reusing kept faults

Add a `faults` part to the check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)): one digest of the binding's folder, its probes and the guard's kept faults.
Skip the kept faults where the model, the code the rule depends on and that digest are all as recorded.
Always validate the project's code against the model, whatever the record holds, because that result also depends on files and tools no digest in the record covers.
Keep wider digests out of the record: one over all a run copies would change in every guard with almost every code change and put concurrent changes in conflict.

### Sinks

A binding may name `sinks`, the texts by which the project's code reaches the guarded effect, and `apart`, the paths that may hold them without being code the rule depends on, such as a test of the sink.
A guard cannot be checked while a copied file outside that code, the probes and `apart` holds a sink's text.
Match text, not syntax, so the check serves any language; listing a matched file only widens what is guarded.
The `guard` skill places a probe at the sink where it can, so that each caller a test runs is observed ([DR-256](256-what-a-guard-models-and-observes.md)).

### This repository

On a pull request, run `spex verify --full` on each guard whose check record the pull request adds, changes or removes, and plain `spex verify` on the others.
A record on `main` is then one CI established, or one that fails to match and is not used.

## Consequences

A kept fault's result also depends on tests and helpers outside the digests, so a change there that stops a fault being caught is found at the next `--full`, which every release runs.
Code that reaches the effect without a sink's text, or that no test runs, stays unseen; a project's own linter can forbid the first.
A sink's text in a comment or a string is matched too, and is settled by listing the file under `code` or `apart`.
A pull request that leaves a stale record repeats the checks it would have skipped until a later change commits the record.
The proof system stays a rolling build ([DR-252](252-a-guard-is-kept-beside-the-code.md)), so a new build can first fail at a release with no change to a guard.
