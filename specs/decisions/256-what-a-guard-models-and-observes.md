<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-256: What a Guard Models and Observes

## Status

Proposed (2026-12-08).
Amends [DR-244](244-a-guard-is-checked-on-the-implementation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md).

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
At step 5 of guard drafting, when the author first reads the implementation, choose evidence that can reveal a breach at the moment the rule applies [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
The criteria below replace the two recommendations in the “Used where” column under “The binding connects Spex to the code” in [DR-244](244-a-guard-is-checked-on-the-implementation.md).

| Evidence | When it supports the rule |
| --- | --- |
| Driver (binding module) | The driver can establish the relevant modeled states, call a real interface with representative inputs, and measure the protected result when the operation has completed. If an input is prepared by the test, use its real producer or check the fields the operation relies on against that producer. |
| Test-only probes | A real test reaches histories a driver cannot reproduce faithfully, or the implementation chooses an action or order that matters to the rule. A probe records each relevant event where its effect becomes observable, including a refusal or failure when the model distinguishes it. |
| Both | The driver exercises the permitted cases and reachable model steps at the declared values. Probes supply additional histories from ordinary tests of the same operations and effects. Replay each sequence from its own start and identify its source. |

For each step in a sequence, record the event, its actual inputs and the observed effect.
TLC replays the sequence from the model’s starting state and reports the first record the model cannot explain [[guards-55](../packages/guards.md#guards-55)].
Read an effect from the running code or the resource it changed, independently of the expected outcome.
A request to change something does not establish that the change took effect.
A claim about every change to a resource requires an observation point through which every relevant writer passes, or observations covering all such paths.
Record how that condition is enforced or examined, and limit the claim where a writer can bypass it.
For overlapping operations, preserve the order in which they took effect when the rule depends on that order.
Consecutive trace numbers expose a gap in a recorded sequence but cannot reveal an event that never reached the recorder [[guards-50](../packages/guards.md#guards-50)] [[guards-52](../packages/guards.md#guards-52)].

Test the chosen observation with a kept fault in a copy of the implementation [[guards-11](../packages/guards.md#guards-11)].
When the rule must hold throughout a call and the final state can hide a breach, choose a fault that breaks the rule during the call and restores the expected state before return.
For that fault, identify the forbidden intermediate effect in the recorded sequence that caught it [[guards-24](../packages/guards.md#guards-24)].

### Make the choice reviewable

At step 5 of the drafting workflow in [DR-252](252-a-guard-is-kept-beside-the-code.md), the author writes one short note per binding at `guards/bindings/<name>/review.md`.
If an existing binding has no note, the author prepares one for review before the next approval of any guard that uses it.
For each declared event, name who performs it and point to the code that performs it or the outside action it represents.
For an event with a measured effect, point to where the test reads it and say what it reads and when.
For an event that only prepares state, say what it prepares.
Explain why the observation can reveal a breach of the rule and identify any relevant path it cannot see.
Guards sharing a binding reuse the same `review.md`, with any reason specific to one guard recorded under that guard's name.
Update the note when the mapping changes so the person approving the guard can check it against the source.
Independent model drafters receive only the inputs specified in [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].

## Consequences

- A reviewer can say which property was proved on the model, which effects were checked on the code, and which assumptions remain. A passing trace supports that claim for the executions observed.
- The note is a drafting requirement. The CLI can still approve and verify a guard whose binding has never had one. When a note is present, approval lists its path. Adding, editing or removing it changes the approval inputs for every guard using that binding [[guards-14](../packages/guards.md#guards-14)] [[guards-16](../packages/guards.md#guards-16)].
- The existing TLC replay and test-only record format serve all three modes. Add a longer generated or integration-test history when it exercises a specific risk beyond the driver's shortest paths. Running two recorders on identical inputs alone cannot expose an event both missed.
