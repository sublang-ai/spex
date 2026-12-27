<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-154: Guards Account for the Behavior Around Their Rules

## Status

Done (2026-12-27).
The `guard` skill and its items are changed, one guard is finished under the change, and every other guard is reviewed against its account.

## Intent

Have a guard's model hold the behavior around its rule that can break the rule, and tell the person what it leaves unchecked.
Guards drafted again on repaired defects missed them where the model had folded away a step, a second matching record or another operation in progress.
[DR-275](../decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md) settles the design.

Review each other guard against a fresh account before rebuilding anything in it, and rebuild only what the comparison calls for.

## Deliverables

- [x] The `guard` skill has an account written before the declaration, places every entry and validates each difference kept [[agent-skills-29](../packages/agent-skills.md#agent-skills-29)] [[agent-skills-30](../packages/agent-skills.md#agent-skills-30)] [[agent-skills-31](../packages/agent-skills.md#agent-skills-31)] [[agent-skills-32](../packages/agent-skills.md#agent-skills-32)].
- [x] The skill proposes wording for an unstated requirement and cases for differences the model keeps [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
- [x] One guard finished with the changed skill fails on the revision of its code that holds a repaired defect and passes on the repaired one.
- [x] Each existing guard of this repository has an account and a review note that places its entries.

## Tasks

1. [x] Change the skill, its translations, its items and tests, and the guides.
2. [x] Finish one guard with the changed skill on a rule whose repaired defect the earlier guard missed, and replay it on the defective and the repaired revision.
   - Correct the skill where the run shows it wrong or unclear, and measure a changed instruction before keeping it.
3. [x] Review this repository's guards against their accounts, one binding per commit, each in a commit apart from any change to the code, starting with `scaffold-41`.
4. [x] Withdraw the separate package guidance and update the skill, tests and guides so that what applies across projects travels in the rule and the guard item's cases.

## Verification

- `spex lint` and `node --test scripts/*.test.mjs` pass.
- The guard of task 2 reports the defect on the defective revision and `Rule proved, code validated` on the repaired one.
- `spex verify` passes for each guard revised in task 3.
