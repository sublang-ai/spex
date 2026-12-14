<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-243: Guards Protect Critical Behavior on Every Change

## Status

Accepted (2026-11-25); revised (2026-12-14).
Amends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-257](257-the-model-follows-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

Agents can change code faster than people can review it.
A project needs a few critical rules of its specs to stay true of its code on every change.

A proof about code itself needs a formal model of the language or the machine the code runs on, and a verifier built on it, as the proofs of compiled binaries in [[1]] have.
Few languages have both in a state a team can rely on.
For most code there is none, or a young one: a verifier for annotated TypeScript proves a translation of the code, and its authors advise testing beside it [[2]].
Nor will a team rewrite or restructure working code to suit a prover; it accepts at most annotations and code compiled only into tests.

A guard therefore asks nothing of the code's language.
The rule is proved on a small model of the behavior, the real code is validated against that model, and a result names each part.
The code only has to be callable from a test, or able to report what it did.
Teams that guard production systems by checking a model and validating the real code against it set this apart from full verification, as lightweight formal methods [[3]] or smart casual verification [[4]].
They state its limit plainly: “A theorem about a model is not a theorem about the C++ implementation” [[5]].

A project's specs already hold the two things a guard needs.
A behavior item states one requirement.
A test item, in the same package's Verification section, says how that requirement is tested.

This record and the two beside it follow one guard as their example: the first guard, which is on Spex's own code.
Two installed packages may each provide a spec named `kit`, and only one copy can stand at `specs/packages/kit.md`.
The rule is that the copy already standing there keeps the path.

Considered and declined:

- calling a result “verified”, or any one-word verdict: only the rule is proved on the model and the code is only validated against it, and a verdict would hide which is which and how far each reached;
- a new kind of item for a rule or for a case: a reader of the specs already knows behavior items and test items, and a guard's cases are read in one test item;
- the typed form of a case in its item: events and their effects are for the guard's author, and a reader of the spec judges a case in plain words;
- several rules under one guard: a failure would not say which rule broke, and a person would approve cases without knowing which rule each belongs to.

## Decision

`spex verify` extends the command line of [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
This record decides what a guard is, what a person approves, and what a result and a pass mean.
[DR-244](244-a-guard-is-checked-on-the-implementation.md) decides how a guard is checked, and [DR-252](252-a-guard-is-kept-beside-the-code.md) where one is kept.

### What a guard is

A **guard** is a test item that `spex verify` carries out, together with the files under `guards/<its ID>/` that say how.
The item is the **guard item**.
It stands in a package's Verification section, beside the test items that hand-written tests carry out.
It cites one behavior item of the same package, the **rule**, which is what the guard checks.
A guard is named by its guard item's ID.

The guard item holds a list of **cases**.
A case is one short story in plain words, marked `permitted` or `forbidden`: something the code does and the rule allows, or something the code must never do.
In specs written in Chinese the marks may be `允许` and `禁止`, with Chinese punctuation, and are read as the same two kinds.
A permitted case may sit where the rule does not apply; the code must still do what the case states.
Every guard has at least one permitted case and one forbidden case.

The first guard is the item `environments-56`, and its rule is the item `environments-55`.
Of its six cases three are permitted, such as “a later arrival is blocked”, and three forbidden, such as “a later arrival takes the path”.

An item holding several requirements is split before it is guarded, so the guard's one citation says exactly what is protected; the first guard's rule was split this way.
A guard's other files are kept under `guards/` ([DR-252](252-a-guard-is-kept-beside-the-code.md)) and checked as [DR-244](244-a-guard-is-checked-on-the-implementation.md) decides.
Its model says what the code does, as far as the rule depends on it, and the rule's three operators say only what the rule's item says ([DR-257](257-the-model-follows-the-code.md)).

### What a person approves

A person approves a guard's meaning by reading its cases, and `spex approve` records the approval ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
The approval covers the rule and the cases: the guard item, the rule and the items those cite directly, and nothing else of a guard.
The tools check each of its other files in place of an approval ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
The items' words and the code can each be read in more than one way.
Where TLC finds two translations to disagree at the declared values, Spex prints the shortest sequence of events that tells them apart with the one question its last step puts ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
A question about the item is the person's to answer, and one about the code is settled by reading the code ([DR-257](257-the-model-follows-the-code.md)).
Where they agree at those values and the proof of their agreement is not accepted, there is no sequence to print and the result is Inconclusive, unless one that stands above it was found.
A person also approves the removal of a guard.

### A guard must catch a fault

A guard that cannot fail protects nothing.
Each guard therefore has at least one **kept fault**: a small change to the code the rule depends on that plants a defect, or restores a past one, that breaks the rule.
On every run Spex applies each kept fault to a copy of the code.
A defect already in the code can break the rule on every copy and make even an unrelated fault look caught.
Only a violation absent from the project's own run catches a fault.
Spex compares the events, params and observed effects from a fresh start through the offending record, since different tests can show the same violation and the same test can show different ones.
Every forbidden case of the guard item must also be **reproduced** by a kept fault: on that fault's copy, the case's steps are seen on the code as a permitted case's are, and end in an effect the rule forbids.
A forbidden case's steps are therefore the steps a kept fault's copy takes to the forbidden effect.
Where a module causes them, they are caused on the copy of the code as well: the steps before its last must go as stated, and the record of its last is judged as any record, so the code passes the case where it gives the model's effect there, breaks the rule where it gives an effect the rule forbids, and differs from the model where it gives another.
A test sequence that opens with the case can show it on either copy, even where a module also runs.
The code and a fault's copy can take different steps in the same test, so the code need not open such a sequence.
Where the code as it stands does what a forbidden case says, the report names that case and its first witness, even if another violation came first.
No fault gets credit for that case, and the violation already rules out a pass.
A kept fault is evidence only that the guard can catch that fault.
A kept fault that no longer applies to the code needs a replacement, and only such a fault is replaced ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
An agent may make that replacement, so the approved forbidden cases fix how strong the kept faults must be, and a person still approves only the rule and the cases.

### What runs on a change

`spex verify` checks every guard on every change, locally and in CI, and runs on each guard what a change since its check record can affect ([DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).
It validates the code in tests alone: nothing of a guard runs in production.
Spex calls no language model to check, judge or report, and adds nothing random.
The one place an agent runs is the step that brings a guard in step with a change to its code that does not already revise the guard, where the project names an agent ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
A guard the agent revised does not pass in that run: the next run checks the revision as committed.
Where no agent runs, the same approved items, guard files, code, check records and versions give the same result wherever the code gives the same records, through the module and in the project's tests, and those tests end the same way, unless a tool reaches a time limit.
Where the code or a project's own tests do not repeat, the records or the way the tests end can differ between runs, and the result with them.
It keeps no result, so no result can be out of date: a guard's check record names the files the tools checked by their digests, and stands for no file that changed since ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).

Five things decide a guard's result.

| What | Who approves a change to it |
| --- | --- |
| The guard item, the rule and the items those cite | A person |
| The guard file with each case's steps, the translations, the kept faults and the binding's files, its probes among them | No one: a run checks them wherever a change can affect them |
| The proofs | No one: every run that checks the model checks them |
| The project's code and its tests, with the records the tests give | No one |
| The versions of Spex, Node, Java and the TLA+ tools | No one |

A guard cannot pass while a change that needs approval has none.
The rest needs none, because a run checks again what a change can affect: the model and the proofs wherever the change touches the code or the model, and the code with every kept fault on every run.
Where a run takes the model check and the proofs from a guard's check record, its result rests on the record for them, and says so.

### What a result means

Spex gives no one-word verdict on the code and never prints “verified” or “valid”.
It presents guards as “protect critical behavior on every change”, names each guard with the rule it checks, and reports what was proved and what was validated.
Each result names the versions it ran on, the code revision and the digest of the files it copied, the time limit, how many records of the code were matched and how many were not judged, at how many the rule applied, and how much of the model the records reached.

| Result | What it establishes |
| --- | --- |
| Rule broken on the model | A sequence exists after which the model, which says what the code does, gives an effect the rule forbids. |
| Violated on the code | In a test, the code did what the rule forbids. |
| Code differs from the model | In a test, the code did what the model does not give, without breaking the rule. |
| Case failed | A case, caused or recorded on the code, did not go as its steps state, the last step of a forbidden case aside. |
| Inconclusive | The check could not settle, as when time ran out, the translations differ, a proof is not accepted, a binding failed, a sequence of records is not whole, a permitted case was not seen on the code, the rule applied in no record, or the agent that brought the guard in step changed what it may not or did not end well. |
| Rule proved, code validated | The rule is proved on the model for any values, from the declaration's assumptions alone. Every permitted case went as stated on the code, every forbidden case a module caused up to its last step, and every record of what the code did in its tests is what the model gives. |

Spex reports one result for a guard: of the rows it found, the one nearest the top.
Rule proved, code validated is not a proof about the code: the code can still break the rule in a run no test made.

A guard passes only when all of these hold.

- Its approval is current.
- Every translation allows each permitted case and forbids each forbidden case.
- It has two translations or more, and they agree.
- Its result is **Rule proved, code validated**.
- It has at least one kept fault, and it catches every one.
- Every forbidden case is reproduced by a kept fault.
- No agent's command that brought it in step revised a file in this run, and a run in which any agent's command did so fails ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).

The cases catch a translation that misreads what they show, and only the comparison of translations drafted independently finds a misreading that no case shows.
Translations one agent drafted alone say so in their first line ([DR-252](252-a-guard-is-kept-beside-the-code.md)), and their comparison finds less.
A rule broken on the model, a violation or a difference is printed with the sequence of events that reaches it.

## Consequences

A project in any language can start with one approval, billing or entitlement rule, without complete specs, an IDE, a running Spex app or an account.
A reader of the specs meets nothing new: a guard item is a test item and a case is an entry in its list.
What a guard says about the code is only as wide as the tests that produced its records.
A record of each violation, and a way to close one, follow later.

## References

[1]: https://www.anthropic.com/research/formal-verification "Anthropic — LLMs are making formal software verification feasible at a much larger scale"
[2]: https://midspiral.com/blog/lemmascript-a-verification-toolchain-for-typescript/ "Amin — LemmaScript: A Verification Toolchain for TypeScript via Dafny"
[3]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Bornholt et al. — Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3"
[4]: https://www.usenix.org/conference/nsdi25/presentation/howard "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework"
[5]: https://github.com/microsoft/CCF/blob/main/doc/architecture/verification.rst "Microsoft CCF — Formal Verification and Trace Validation"
