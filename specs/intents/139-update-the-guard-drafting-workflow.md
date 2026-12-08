<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-139: Update the Guard Drafting Workflow

## Status

Proposed (2026-12-08), pending acceptance of [DR-256](../decisions/256-what-a-guard-models-and-observes.md).

## Intent

Give guard authors and reviewers the same guidance on choosing evidence and finding where each modeled event is observed.

## Deliverables

- [ ] The drafting requirements and their verification reflect [DR-256](../decisions/256-what-a-guard-models-and-observes.md).
- [ ] The shipped guard skill, its reference, their Chinese translations, the user guide and the skill-atlas test all use those requirements.

## Tasks

1. In the acceptance commit, retire the two “Used where” recommendations in [DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), update the binding's files and its drafting and approval guidance in [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), and record the amendments as [DR-046](../decisions/046-decision-record-evolution.md) specifies. Update steps 5 and 6 in [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)] and their assertions in [[agent-skills-14](../packages/agent-skills.md#agent-skills-14)] in that commit.
2. Apply the evidence criteria, the guidance on choosing kept faults for temporary breaches, and the binding-note instructions to `skills/guard/SKILL.md`, its `references/formats.md` and `docs/guards.md`. Update the skill's `zh-CN` files and digests [[agent-skills-10](../packages/agent-skills.md#agent-skills-10)], raise its version [[agent-skills-12](../packages/agent-skills.md#agent-skills-12)], and replace the one-process assertion in `scripts/skill-atlas.test.mjs`.

## Verification

- `spex lint` passes on the accepted records and affected specs.
- `node --test scripts/skill-atlas.test.mjs` passes. The guard-skill assertions cover choosing evidence according to when a breach is observable, using a driver and probes together, writing or reusing the note at step 5, and supplying a missing note for an existing binding before its next guard approval.
- The skill test also checks the instructions for a rule that forbids even a temporary breach. They tell the author to choose a kept fault that causes the breach and restores the expected state before return, then identify the forbidden intermediate effect in the recorded sequence.
- In the user guide, a reader can find where a binding records its observations and distinguish a final-result check from a probe that can see a violation during a call.
