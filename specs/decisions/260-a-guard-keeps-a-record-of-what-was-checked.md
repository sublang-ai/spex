<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-260: A Guard Keeps a Record of What Was Checked

## Status

Accepted (2026-12-11); revised (2026-12-17).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md).
Amended by [DR-265](265-checks-follow-what-a-change-can-affect.md).

## Context

The model check and proofs depend on the model inputs and tools, so changes to the code alone need not repeat that work.
A base revision, even an automatically selected merge base, cannot establish which files passed without assumptions about branch protection and past checks.
Users cannot be expected to remember which revision passed.
Local caches differ across machines and start empty in CI, while a revision key would repeat proofs for identical models on different branches.
Reusing a whole guard result would require accounting for every installed dependency and tool.

## Decision

### What the record means

Commit `guards/<guard>/checked.json` with the change so every machine can compare content without naming a revision.
Its optional parts hold only digests and versions, so identical evidence gives identical bytes.
The `model` digest covers the items subject to approval, the guard file, the binding declaration, the translations and the proof files.
Record which versions of Spex, TLC and the proof system produced the evidence.
A CLI release can change unrelated commands while different development builds can share a version.
Use the check record's `format` to identify compatible evidence.
Require format 2 because a format 1 writer could record the digest of an edit made after it loaded the model for checking.
Bump it when changes to generated statements, model checks, proof acceptance or the trial of kept faults invalidate earlier evidence, even if the JSON fields stay the same.
The `code` digest covers paths and bytes of the code the rule depends on, read through links as copied ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
The `faults` digest covers the model and code digests, the binding's folder, its probes and the guard's kept faults ([DR-265](265-checks-follow-what-a-change-can-affect.md)).

### Choosing the checks

At each guard's turn `spex verify` compares the working files and freshly read items with the record.
A change touches the model unless a readable record holds the current model digest.
It touches the code only if the record has a code digest and the code fails to match it.
Use the first applicable row for each guard, subject to the prerequisites in [DR-244](244-a-guard-is-checked-on-the-implementation.md) [[guards-63](../packages/guards.md#guards-63)].

| Condition | Checks |
| --- | --- |
| `--full` or an agent command in this run already changed this guard's model files, code or check record | Run all checks without calling an agent. |
| Model touched, whether or not code changed | Run all checks without an agent, reporting when the change already revises both code and model. |
| Code touched, model not, and `--revise` given | Bring the guard in step under [DR-258](258-a-guard-keeps-in-step-with-the-code.md), then run all checks unless refused. |
| Code touched, model not, and no `--revise` | Report that the guard was not brought in step and reuse the model check and proofs. |
| Neither touched | Reuse the model check and proofs, and the kept faults too where the `faults` digest matches. |

Reread the items when loading the guard.
If the model files and items actually loaded fail to match the recorded digest, run any omitted checks without reconsidering the agent decision.
When reusing evidence, take the findings on cases, agreement, the model and proofs from the record for the result and pass decision.
Say what was reused and disclose that the result assumes the record is true.
On reuse omit the translation form check, the case, agreement and model checks without the code, and the proof check.
Still load the guard, count its translations, compare approval and validate the code, requiring Java and TLC.
Try each kept fault too unless the `faults` digest, taken again of what was loaded and copied, matches the record.
TLC still lists the first translation's model steps without checking the rule, and an incomplete listing prevents validation and fault trials.

### Recording the evidence

After checking a guard in either mode, write its check record only if its bytes change [[guards-76](../packages/guards.md#guards-76)].
Leave the record alone if the guard could not be checked or checking stopped on refusal of an agent's work.
Keep a reused model part unchanged.
Record fresh model evidence only when every applicable form, case, agreement and model check in [DR-244](244-a-guard-is-checked-on-the-implementation.md) succeeds and all proofs are accepted.
This can hold with one translation even though the guard cannot pass ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
Omit the model part if the fresh checks fall short.
Record the code digest if the guard passes or would pass but for being brought in step in this run.
Otherwise keep the previous code digest to detect changes since that evidence.
Record the `faults` digest on the same condition where the kept faults were tried, keep it where they were skipped and otherwise remove it, as also where its readings fail or disagree.

Record new evidence only for the model actually loaded or the code copied before the build, with matching digests at load and at the end of the checks.
If those readings fail or disagree for an otherwise earned part, retain its value from before any agent command in the run, if any.
Remove a readable record when it loses its last part.
Report changes to the record and failures to make them, leaving the result and exit status unaffected by write failures.
Spex writes before assessing a revision for publication under [DR-258](258-a-guard-keeps-in-step-with-the-code.md), so a difference from the agent's commit counts as an uncommitted change.

### Trust

Anyone who can commit can supply a record, and a signature using a key on the checking machine would not protect against its operator.
Trust reused evidence only as far as the commit that supplied it.
Run `spex verify --full` before merging changes whose records the project cannot trust, before releases and when changing how TLC or the proof system is installed or pinned.
Run it periodically too, because a proof build can change under an unchanged guard.
See [DR-252](252-a-guard-is-kept-beside-the-code.md) for this repository's policy.

## Consequences

A teammate can reuse accepted proofs across compatible Spex releases without an installed proof system.
Where merging revisions of a model leaves a record conflict, resolve the inputs and run `spex verify` on the merged tree.
Whether to entrust checks and records to a service to avoid repeated full runs remains open.
