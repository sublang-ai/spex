<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-257: The Model Follows the Code

## Status

Accepted (2026-12-10); revised (2026-12-12).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-244](244-a-guard-is-checked-on-the-implementation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md).

## Context

A guard's model said what the items require each event to give, and its translations were drafted before any drafter read the code.
That keeps a model from following a fault in the code [[1]], but it leaves the model checker little to find.
A model drawn from the items alone has the steps the items name, and the items seldom name where a call can stop halfway or where two calls can interleave.
A shop's `pay` shows it: the items say that an order is charged at most once, and the code asks whether the order is paid, charges it, and marks it paid, three steps another request can run between and any of which can fail.
The breach the rule fears lies between those steps, and only a model that has them can reach it.

The rule and the cases already keep the model honest.
A person approves them, and they come from the specs and never from the code.
A model that follows a fault in the code then breaks the rule or a case, and TLC prints the shortest sequence that shows it.

Considered and declined:

- two models, one from the items and one from the code: the comparison of the two is the comparison of the code with the rule, which one model and the rule already make;
- one event for a whole call wherever the items speak of the call: a call that reads or changes shared state more than once is not one step, and a model that takes it as one cannot show two calls interleaving;
- an effect the model leaves open among several: a translation would no longer give one answer at a step, and the comparison of translations and the judging of a record both rest on that one answer.

## Decision

### The model says what the code does

A guard's **model** is what the code does, as far as the rule depends on it.
Its drafters read the code the binding declares, with the specs as their reference.
The rule's three operators still say only what the rule's item says, clause by clause, and the cases are still the item's.
A translation is therefore two readings in one file: of the rule's item, and of the code.

The model's events are the steps the code takes that the rule depends on: each place where the code reads or changes something the rule speaks of, or something that decides what it does next.
A call that takes several such steps is several events, and each event names the call it belongs to where calls can overlap, so that the model's state holds which step each call takes next.
An event's effect is the one thing the code does at that step.
Where a step can end in more than one way and the code does not choose which, as a write that fails, the way it ended is a param of the event.
TLC then tries every way each step can end, since it tries every declared value of every param.

An event at which the rule can apply is legal wherever the rule's Where and While clauses can hold, whatever the code decided, or left out, before it, and what the code decided shows in the event's effect, as that nothing was published.
`Legal` says what cannot happen at all, never what the code declines to do: where the code decides in one step and acts in another, the act stays legal after either decision and its effect says whether the code acted.
Otherwise code that skips its decision would give an event the model finds not legal, a difference from the model and never a breach, and no forbidden case could end there.
The cases hold this: a forbidden case's last step must be legal with the rule applying, and a kept fault must reproduce the case as an effect the rule forbids, so a model that makes the act not legal fails its cases.

What the model takes from a party the code calls, as that a payment gateway charges once for one key, is written in the model as that party's behavior.
The binding's review note names each such party and what the model takes from it ([DR-256](256-what-a-guard-models-and-observes.md)).

### The order of drafting

The rule and the cases are written and settled with the person first, from the specs.
The code is read next, and the binding's declaration is written from it.
Independent agents, two at the least, then each draft a translation from the items, the declaration and the declared code, none seeing another's.
Where TLC finds the translations to differ, the question its distinguishing sequence puts is about the code where the model's answers differ.
Where the rule's answers differ, the two translations are read first, since `While` reads the model's state: where their rule operators say the same of the item and the answers differ through the state an earlier step left, the question is about the code, and only where the operators themselves read the item differently is it about the item.
The person settles a question about the item, as a case or a reworded item.
A question about the code is settled by reading the code and correcting the facts the drafters share.
The binding's declaration names any missing event, input or file.
Where the missing fact is where to look, a `values` or `events` comment points to the decisive branch in the code.
That comment names only where to read, never what the code does there or which answer is right.
Comments defining fields may explain their meaning but must not give away the answer either.
The drafters read the code independently.
The `guard` skill gives them no answer of its own, no earlier translations and no account of how those translations answered.

After either settlement the skill returns to drafting as described below.
No translation is edited to agree.

### What TLC and the proof system find

TLC checks the model against the rule, at the declared values.
A sequence it finds is the result **Rule broken on the model**: the code, as modeled, can do what the rule forbids.
This result takes precedence over every other result.
The skill reads the sequence against the code and the item to tell whether the code breaks the rule, the model misreads the code or the rule operators misread the item.
Where the code is wrong, it needs a fix apart from the guard.
Only while drafting and at the person's request may the skill make that fix ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
The rule's item and the cases are not changed to suit the code.

The proof system proves, for any values, that every translation's model keeps the rule and that every other translation agrees with the first.
The code is then validated against the model as [DR-244](244-a-guard-is-checked-on-the-implementation.md) decides.

### When to redraft

Agreement among translations can conceal a shared misreading, even one first seen in **Code differs from the model** or **Case failed**.
Before redrafting for a misreading of the code, the skill names the lines the model contradicts and explains what the code does at that step.
It checks the declaration for the same gaps as for a difference between translations and corrects any it finds.
For a misreading of the rule, it names the words of the item that `When`, `While` or `Shall` contradicts and explains how the operator differs.
The item stands unchanged.
The skill keeps both readings out of the drafters' inputs.

Each time the skill needs new translations for a guard, fresh drafters draft them all independently.
After the first draft or a draft from changed inputs, the skill allows at most one redraft of all translations while the inputs stay the same, whatever the reason.
What counts is a change in the facts the drafters receive, including the words of the items and cases, the declaration and the declared code itself.
If another redraft on those inputs would be needed, the skill keeps the drafts and stops drafting.
It reports to the person what it found, including any sequence and unresolved question, and what it read in the code or the item.
Repeated drafts from the same facts could agree by chance and hide a breach.

### The words of a result

Spex names what it does by the names the three steps have among those who practice them [[2]] [[3]].

| Step | Word |
| --- | --- |
| TLC searches the model at the declared values | the model is **checked** |
| The proof system proves the statements for any values | the rule is **proved** on the model |
| TLC judges the records of the code against the model | the code is **validated** against the model |

The passing result is **Rule proved, code validated**.
Spex gives no one-word verdict on the code and never prints “verified” or “valid” of a guard or of the code: validated says that the runs the tests made are runs of the model, and no more.
“Verify” stays the command's name, and formal verification the name of the approach.

## Consequences

- TLC finds a breach in the code's own logic before any test runs, with the shortest sequence to it, where before it found only items that contradict each other.
- A model changes when the code's steps change, and the items do not. [DR-258](258-a-guard-keeps-in-step-with-the-code.md) decides who changes it and what a person then approves.
- Translations no longer catch a misreading of the items by being drafted without the code. The cases, the rule's proof and the agreement of independent drafters remain, and a model that misreads the code fails when the code is validated against it.
- A model with a step for each read and write has more states than one with a step for each call, and its events overlap in time, so its binding more often needs probes that record events in the order they took effect.
- A guard written under the earlier rule stays as it is until its model is next drafted.

## References

[1]: https://arxiv.org/abs/2610.32053 "Wang et al. — Are LLM-Generated Formal Specifications Faithful to Their Requirements?"
[2]: https://arxiv.org/abs/2404.16075 "Cirstea et al. — Validating Traces of Distributed Programs Against TLA+ Specifications"
[3]: https://www.usenix.org/conference/nsdi25/presentation/howard "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework"
