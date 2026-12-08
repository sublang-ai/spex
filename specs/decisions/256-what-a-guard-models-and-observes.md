<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-256: What a Guard Models and Observes

## Status

Proposed (2026-12-08).
Amends [DR-244](244-a-guard-is-checked-on-the-implementation.md).

## Context

A guard proves a rule about a model and tests the implementation against it [[guards-23](../packages/guards.md#guards-23)].
A passing trace is hard to interpret unless a reviewer knows who chose the operations and where their effects were observed.
For example, checking the holder of a lock when a request returns cannot reveal that two callers briefly held it at once.

## Decision

### Choose operations from the rule

Name the protected behavior first, including when it must hold.
Model the smallest set of operations and state that distinguish a permitted execution from a violation.
Include outside actions when they change what the software should do next.
Keep those facts in product terms so the same model applies when a function is renamed or a test is rewritten.
The rule states the guarantee, its guard item gives the cases, and the binding declaration defines the events, inputs and observable effects [[guards-2](../packages/guards.md#guards-2)] [[guards-3](../packages/guards.md#guards-3)].

For a promise about the result of a call, one model event can cover the whole call.
For a promise that must hold between calls or throughout a call, model the changes that could break it.
For the lock example, observing actual grants and releases in the order they take effect can reveal an overlapping grant that a final holder check misses.

### Connect the model to the running code

Declare the events, inputs and effects before drafting the independent translations.
Choose how to drive or observe those events at step 5 of guard drafting, when the author first reads the implementation [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
Today that step selects the module if one process can cause every event and selects probes otherwise.
Use the criteria below to choose an observation that can reveal a breach at the moment the rule applies.
[DR-252](252-a-guard-is-kept-beside-the-code.md) already supports all three modes.

| Evidence | When it supports the rule |
| --- | --- |
| Driver (binding module) | The driver can establish the relevant modeled states, call a real interface with representative inputs, and measure the protected result when the operation has completed. If an input is prepared by the test, use its real producer or check the fields the operation relies on against that producer. |
| Test-only probes | A real test reaches histories a driver cannot reproduce faithfully, or the implementation chooses an action or order that matters to the rule. A probe records each relevant event where its effect becomes observable, including a refusal or failure when the model distinguishes it. |
| Both | The driver exercises the permitted cases and reachable model steps at the declared values. Probes supply additional histories from ordinary tests of the same operations and effects. Replay each sequence from its own start and identify its source. |

In either mode, record the event, its actual inputs and the observed effect.
TLC replays the sequence from the model’s starting state and reports the first record the model cannot explain [[guards-55](../packages/guards.md#guards-55)].
Read an effect from the running code or the resource it changed, independently of the expected outcome.
A request to change something does not establish that the change took effect.
A claim about every change to a resource requires an observation point through which every relevant writer passes, or observations covering all such paths.
Record how that condition is enforced or examined, and limit the claim where a writer can bypass it.
For overlapping operations, preserve the order in which they took effect when the rule depends on that order.
Consecutive trace numbers expose a gap in a recorded sequence but cannot reveal an event that never reached the recorder [[guards-50](../packages/guards.md#guards-50)] [[guards-52](../packages/guards.md#guards-52)].

### Make the choice reviewable

At review, the author points to the declaration, module or probes that show who performs each declared event, where it takes effect, and what the test measures and when.
Identify outside actions that only prepare state and explain why the chosen observation would expose a breach.
Where the source needs explanation, the author may add a short `review.md` alongside the binding declaration and link to it in the review.
The note stays outside the inputs given to independent model drafters.
Guards on the same binding can share the event mapping and give their own reasons for relying on an observation.
The reviewer judges whether the evidence supports the rule.

## Consequences

- A reviewer can say which property was proved on the model, which effects were checked on the code, and which assumptions remain. A passing trace supports that claim for the executions observed.
- A guard can be approved and pass verification without a note. If a note is added, its path is listed at approval like any other binding file. Adding, editing or removing it changes the approval inputs for each guard using that binding [[guards-14](../packages/guards.md#guards-14)] [[guards-16](../packages/guards.md#guards-16)].
- On acceptance, update the binding-choice table in [DR-244](244-a-guard-is-checked-on-the-implementation.md), step 5 in [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)] and its verification in [[agent-skills-14](../packages/agent-skills.md#agent-skills-14)] together, following [DR-046](046-decision-record-evolution.md). Carry the same criteria into the shipped guard skill, its reference guide and translations, its skill-atlas test, and the user guide.
- The existing TLC replay and test-only record format serve all three modes. Add a longer generated or integration-test history when it exercises a specific risk beyond the driver's shortest paths. Running two recorders on identical inputs alone cannot expose an event both missed.
- Include a kept fault whose effect the observation should reveal [[guards-24](../packages/guards.md#guards-24)]. For a promise that holds throughout a call, a fault that breaks it and restores the expected state before return tests whether the probe observes the critical step.
