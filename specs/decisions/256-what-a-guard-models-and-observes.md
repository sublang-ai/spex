<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-256: What a Guard Models and Observes

## Status

Accepted (2026-12-08); revised (2026-12-23).
Amends [DR-244](244-a-guard-is-checked-on-the-implementation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md).
Amended by [DR-257](257-the-model-follows-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-265](265-checks-follow-what-a-change-can-affect.md), [DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md).

## Context

A reviewer needs to know who chose the operations and where the tests observed their effects.
Checking a lock's holder only on return cannot reveal that two callers briefly held it together.
Observing grants and releases in the order they take effect can expose the overlap.

## Decision

### What to observe

Start with what the rule protects and when, including between calls or throughout a call.
Keep the smallest set of steps and state that distinguishes a permitted execution from a violation, including outside actions that change what the software should do next, forgetting no difference that [DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md) has it keep.
Give each event, param and effect field a case that needs it, approved or, for a difference [DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md) has the model keep, proposed and not yet approved.
Where several checks in the code protect the rule, include a moment at which each is the only one left, since an earlier check otherwise hides the loss of a later one.
Describe them in product terms so renaming a function or rewriting a test leaves the model usable.
Before settling events under [DR-257](257-the-model-follows-the-code.md), compare a proposed driver with the project's tests and locate where each could reveal a breach.
Reaching every model step can still miss a history, a code path or an effect on a resource a fixture replaces.

### Choosing evidence

Once the translations agree, choose the binding's evidence [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].

- Use a driver (binding module) when it can set up relevant states, call a real interface with representative inputs and measure the protected result on completion.
  For an input prepared by a test, use its real producer or check the fields the operation uses against that producer.
- Use test-only probes where ordinary tests reach histories a driver cannot reproduce faithfully or the code chooses an action or order the rule depends on.
  Record each relevant event where its effect becomes observable, including refusals and failures the model distinguishes.
- Keep the driver's cases and model steps and add probes where tests can faithfully expose a distinct risk through the same events and effects.
  A different writer or a real commit can add evidence even for the same inputs.
  Add a longer generated or integration test sequence when it exercises a specific risk beyond the driver's shortest paths.

Identify each sequence's source and record each event with its actual inputs and the effect observed on the code or resource, independently of the expected outcome.
A request alone never establishes that the change took effect.
When the rule depends on the order in which overlapping operations take effect, preserve that order.
For a claim about every change, observe every relevant writer at a common point or cover all such paths.
Test the observation with a kept fault on a copy.
Where a rule must hold throughout a call and a breach can be hidden on return, break it mid-call, restore the expected state before return and identify the forbidden intermediate effect in the sequence that caught it.

### Reviewing and strengthening the evidence

When choosing evidence, write one short shared `review.md` per binding ([DR-252](252-a-guard-is-kept-beside-the-code.md)), adding a missing note at the next revision of any guard using it.
Keep it current with the mapping to the code so reviewers can check it, with guard-specific reasons under each guard's name.
Record the tests considered and what each source adds or why one suffices.
For probes, identify an observed test sequence and its relevant effects in the check because combined counts cannot show that contribution.
For each event name the actor and point to the code or outside action.
Say what state a setup event prepares, and for each measured effect identify what the test reads, where and when.
Name each party the code calls whose behavior the model assumes and state the assumption.
Explain how the observation can expose a breach and how coverage of all writers, where claimed, is enforced or examined.
Separate known paths the tests miss from those the observation cannot see and limit the claim accordingly.
Give each entry of the account of the behavior around the rule its place, and say what the guard leaves open ([DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md)).

When asked to strengthen a guard, resume it in place [[agent-skills-21](../packages/agent-skills.md#agent-skills-21)].
The request itself changes neither the pass rule ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)) nor what the person approves ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
When adding evidence alone, check what the guard already covers and retain the evidence it has.
If the person requires probes, supply an observed test sequence or explain why the request remains unmet even if the driver passes.

Review the note with the change.

## Consequences

All three choices use the same TLC replay of recorded events ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
Reviewers can distinguish the rule proved from the effects checked and the assumptions made.
A passing trace supports the claim only for the execution observed.
Numbering probe records consecutively exposes gaps but cannot reveal events that never reached the recorder.
Even two recorders on identical inputs cannot reveal an event both missed.
The CLI can approve and verify a guard even if its binding lacks the drafting note ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
