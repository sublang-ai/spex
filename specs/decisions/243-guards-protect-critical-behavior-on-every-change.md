<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-243: Guards Protect Critical Behavior on Every Change

## Status

Accepted (2026-11-25); revised (2026-12-23).
Amends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-257](257-the-model-follows-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

Agents can change code faster than people can review it, yet a few critical rules must hold on every change.
Direct proofs require a dependable model of the language or machine and a verifier built on it, as in the binary proofs in [[1]].
Few languages offer both, and even the authors of a verifier that proves a translation of annotated TypeScript recommend testing alongside it [[2]].
Teams can call working code from a test or have it report what it did, without restructuring it to suit a prover.
Teams call checking a model and validating code against it lightweight formal methods [[3]] or smart casual verification [[4]] because “A theorem about a model is not a theorem about the C++ implementation” [[5]].

## Decision

Extend the CLI ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)) with `spex verify` to protect critical behavior on every change.
Check all guards by default or just those named [[guards-17](../packages/guards.md#guards-17)].
Use the spec's familiar behavior and test items.
A **guard** consists of a test item in Verification (the **guard item**) and the files that say how to carry it out ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
Name the guard by its guard item's ID and have that item cite exactly one behavior item in the same file as the **rule**.
Split a broader requirement first so a failure identifies the rule and the person reviewing the cases knows which rule they cover.
Give the reader at least one permitted case and one forbidden case in plain words, leaving typed steps to the guard file.
A permitted case describes what the code is to do and the rule allows, and a forbidden one describes what the code must never do, whatever the code does today.
Read English and Chinese case markers alike [[guards-37](../packages/guards.md#guards-37)].
A permitted case must go as stated even where the rule does not apply.
For approval and removal of a guard, follow [DR-258](258-a-guard-keeps-in-step-with-the-code.md).

### Evidence and result

Keep the command name `verify` and the term formal verification, but never print “verified” or “valid” of a guard or the code.
Give no one-word verdict on the code.
Such a verdict would conceal how far each kind of evidence reaches, so name each part in the terms practitioners use [[6]] [[4]].
TLC **checks** the model at the declared values.
The proof system **proves** the rule on the model for any values allowed by the declaration.
TLC **validates** the code against the model only on records from tests ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).

Spex draws nothing at random and calls no language model to check, judge or report ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
With no agent and the same items, guard and binding files, code, check record and versions, results repeat if observations and test outcomes repeat and no tool or solver times out.
Take prior evidence only as [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md) permits.
Report what each guard proved and validated, naming its rule and, where available, the assumptions behind the result ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
Include versions, revision, copy digest, time limit, records matched and unjudged, rule applications and model coverage where available [[guards-26](../packages/guards.md#guards-26)].
Show the sequence for a model breach, code violation or difference.
What this record and [DR-244](244-a-guard-is-checked-on-the-implementation.md) have a report say is in the whole report.
At a terminal, print a short one by default: for each guard its result and, where it does not pass, why and what the person can do, every line as the whole report has it [[guards-95](../packages/guards.md#guards-95)].
Programs and agents read a pipe or a file, so give them the whole report unless they ask for the short one.
A run can take minutes, so say on standard error which guard and step it is at, and keep standard output for the report [[guards-93](../packages/guards.md#guards-93)].
A guard that cannot be checked cannot pass.
An unexpected error while checking one guard leaves it unchecked and the others still run.

Report the first applicable result in this order [[guards-23](../packages/guards.md#guards-23)].

1. **Violated on the code** when the code gave a forbidden effect in a test.
2. **Code differs from the model** for an illegal event or an unexpected effect the rule allows, except where a case comparison takes precedence over that effect difference ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
3. **Rule broken on the model** when TLC finds a reachable forbidden effect on the model.
4. **Case failed** for a mismatch in a field the case compares.
5. **Inconclusive** when the checks cannot settle, including insufficient evidence, disagreement, an unaccepted proof, binding failure, a failed or refused agent command or a timeout.
6. **Rule proved, code validated** when the model checks and proofs hold and the observed code meets the validation conditions of [DR-244](244-a-guard-is-checked-on-the-implementation.md).

What the code did comes first, because a breach on the model alone can be a misreading of the code.
Where TLC finds the rule broken on the model or a case not as marked, still validate the code if the check of cases ended, the translations agree or there is one, and the rule applies at some step of the model, so that Spex and not the agent says whether the code does it.

### Passing a guard

A guard that cannot fail protects nothing.
A **kept fault** is a small patch that plants or restores a breach on a copy.
Catching it establishes only that the guard can catch that fault.
Because an agent may replace an inapplicable fault without separate approval ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)), the approved forbidden cases determine what the faults must still expose.
Require all of these conditions [[guards-25](../packages/guards.md#guards-25)].

- The person's approval is current.
- There are at least two translations and all agree.
- Every translation allows every permitted case and forbids every forbidden case.
- The result is **Rule proved, code validated**.
- There is at least one kept fault and the guard catches each one.
- Each forbidden case the code does not itself carry out is reproduced by at least one kept fault as defined in [DR-244](244-a-guard-is-checked-on-the-implementation.md).
- No agent bringing this guard in step revised a project file in the run.

The command succeeds only if every guard it checks passes and no such agent revised a project file, since a later command can change files an earlier check read.

## Consequences

A project in any language can start with one critical rule without complete specs, an app or an account.
Tests can miss a breach on a path they never exercise.

## References

[1]: https://www.anthropic.com/research/formal-verification "Anthropic — LLMs are making formal software verification feasible at a much larger scale"
[2]: https://midspiral.com/blog/lemmascript-a-verification-toolchain-for-typescript/ "Amin — LemmaScript: A Verification Toolchain for TypeScript via Dafny"
[3]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Bornholt et al. — Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3"
[4]: https://www.usenix.org/conference/nsdi25/presentation/howard "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework"
[5]: https://github.com/microsoft/CCF/blob/main/doc/architecture/verification.rst "Microsoft CCF — Formal Verification and Trace Validation"
[6]: https://arxiv.org/abs/2404.16075 "Cirstea et al. — Validating Traces of Distributed Programs Against TLA+ Specifications"
