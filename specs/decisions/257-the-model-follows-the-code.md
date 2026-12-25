<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-257: The Model Follows the Code

## Status

Accepted (2026-12-10); revised (2026-12-23).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-244](244-a-guard-is-checked-on-the-implementation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md).
Amended by [DR-270](270-spex-gives-the-agents-what-it-derives.md), [DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md).

## Context

Drafting from items alone avoids copying a fault from the code [[1]] but can hide failures and interleavings.
A shop promises to charge an order at most once.
Another call can intervene between checking payment, charging and marking the order paid, and any step can fail.
Comparing a second model drawn from the items would duplicate the comparison with the rule.
The rule and cases can expose a fault the model follows because they come from the specs alone.

## Decision

### Two readings in each translation

Read the declared code against the specs and model what it does wherever the rule depends on it, including every legal step outside the rule's application.
Read only the rule's item for `When`, `While` and `Shall`, clause by clause [[guards-7](../packages/guards.md#guards-7)].
Make each step that reads or changes what the rule concerns or what determines the next action a distinct event, even within a call.
Where calls can overlap, each event identifies its call so the state tracks each call's next step.
Give each legal step the one effect the code produces, since comparison and replay need a single answer.
Make an outcome beyond the code's control, such as a write failure, a parameter so TLC can explore every declared alternative.
Model each assumption about a party the code calls as that party's behavior, such as a gateway charging once per key ([DR-256](256-what-a-guard-models-and-observes.md)).

`Legal` excludes impossibilities, never a refusal.
An event the rule can govern stays legal wherever its Where and While clauses can hold, regardless of any earlier decision or omission.
Where decision and action are separate, keep the act legal after either decision and let its effect show whether the code acted.
Otherwise skipping a decision could appear only as a difference from the model, and no forbidden case could end there because its last step must be legal with the rule applying ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).

### Independent readings

Settle the rule and cases with the person from the specs alone, then read the code, with the account of the behavior around the rule ([DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md)), and declare the events, inputs, effects and relevant code before drafting translations.
Cases test particular readings, while independent translations can expose other differences over either the item or the code.
Start with two independent drafters by default, the minimum for comparison, or more if the person requests them up front.
Each extra reading costs a full draft and proof.
Never vote on a difference or drop a translation to save work.
Give each agent only the items, declaration, declaration in TLA+ and complete declared code, as `spex guard bundle` writes them ([DR-270](270-spex-gives-the-agents-what-it-derives.md)), and the translation form.
Show it no other draft, earlier translation, answer from the skill or account of previous answers.
Without subagents, draft in separate passes from those inputs alone and disclose the lack of independence in the report and a comment on each translation's first line so later readers see it.
Agreement then shows only that one agent read the inputs consistently.

### Settling differences

Read the translations behind TLC's distinguishing sequence [[guards-39](../packages/guards.md#guards-39)].
The code settles differences in model answers and, where the rule operators read the item alike, differences in rule answers caused by state an earlier step left, since `While` reads that state.
Only where rule operators read the item differently does the person settle the question by a case or rewording.
For a code question, correct missing events, inputs or files in the declaration.
Where the missing fact is where to look, point to the decisive branch in a `values` or `events` comment.
Name only where to read, never what happens or which answer is right.
Field definitions may explain meaning but must never reveal the answer either.
After either settlement redraft and compare again until agreement or the stop below.
Never edit a translation to agree.

For **Rule broken on the model** or a failed case, check only whether the model reads the code right and the rule operators read the item right.
Where both do, that translation stands and the finding is Spex's to report ([DR-252](252-a-guard-is-kept-beside-the-code.md)), unless the case and the item themselves disagree, which the person settles.
Never change the rule or cases to suit the code.
Agreement can hide a shared misreading even when **Code differs from the model** or **Case failed** reveals it first.
Before redrafting for a misreading of the code, cite the lines the model contradicts, explain what happens there and correct any declaration gaps as for a code question.
For misread rule operators, name the words of the unchanged item that `When`, `While` or `Shall` contradicts and explain the difference.
Keep both readings from the drafters.

### One redraft on unchanged facts

For each redraft have fresh drafters replace all translations under the same independence rules.
If misreadings behind case failures leave fewer than two translations, use at least three fresh drafters on the next permitted redraft so another failure can leave a pair.
After the first draft or a draft from changed facts, allow at most one redraft per guard on unchanged facts for any reason, since chance agreement could hide a breach.
Count changes in the facts the drafters receive by the digest `spex guard bundle` prints ([DR-270](270-spex-gives-the-agents-what-it-derives.md)): the wording of the items and cases, the declaration without its declared values and the declared code itself [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
If another redraft on those facts would be needed, keep the drafts, report the finding, any sequence and unresolved question and the reading of the code or item to the person, and stop drafting.
Leave existing guards drafted from the items alone in place until their models are next drafted.

## Consequences

At the declared values TLC can expose a modeled breach before tests run, with a shortest sequence to it.
Changes to relevant steps call for model changes without changing the items ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
Alongside cases, proof and independent comparison, validating the code can expose misreadings on the executions observed ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
Modeling individual reads and writes can add states, and overlapping calls more often require probes to preserve the order of effects.

## References

[1]: https://arxiv.org/abs/2610.32053 "Wang et al. — Are LLM-Generated Formal Specifications Faithful to Their Requirements?"
