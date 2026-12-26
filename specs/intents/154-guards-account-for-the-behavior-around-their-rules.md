<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-154: Guards Account for the Behavior Around Their Rules

## Status

The `guard` skill and its items are changed, and one guard is finished under the change (2026-12-25).
The other guards are being reviewed in stages.

## Intent

Have a guard's model hold the behavior around its rule that can break the rule, and tell the person what it leaves unchecked.
Guards drafted again on repaired defects missed them where the model had folded away a step, a second matching record or another operation in progress.
[DR-275](../decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md) and [DR-276](../decisions/276-guard-notes-travel-as-a-skill-of-the-package.md) settle the design.

Review each other guard against a fresh account before rebuilding anything in it, and rebuild only what the comparison calls for.

## Deliverables

- [x] The `guard` skill has an account written before the declaration, places every entry and validates each difference kept [[agent-skills-29](../packages/agent-skills.md#agent-skills-29)] [[agent-skills-30](../packages/agent-skills.md#agent-skills-30)] [[agent-skills-31](../packages/agent-skills.md#agent-skills-31)] [[agent-skills-32](../packages/agent-skills.md#agent-skills-32)].
- [x] The skill reads a package's guard note and writes one on request [[agent-skills-33](../packages/agent-skills.md#agent-skills-33)] [[agent-skills-34](../packages/agent-skills.md#agent-skills-34)].
- [x] One guard finished with the changed skill fails on the revision of its code that holds a repaired defect and passes on the repaired one.
- [ ] Each existing guard of this repository has an account and a review note that places its entries.
- [ ] One published package carries a guard note that a second project's `guard` run reads.
  A package on a stand-in registry has shown it, and none is published.

## Tasks

1. [x] Change the skill, its translations, its items and tests, and the guides.
2. [x] Finish one guard with the changed skill on a rule whose repaired defect the earlier guard missed, and replay it on the defective and the repaired revision.
   - Correct the skill where the run shows it wrong or unclear, and measure a changed instruction before keeping it.
3. [ ] Review this repository's guards against their accounts, one binding per commit, each in a commit apart from any change to the code, starting with `scaffold-41`.
4. [ ] Write a guard note for one guarded rule of a published package, publish it, and read it from a second project.

## Verification

- `spex lint` and `node --test scripts/*.test.mjs` pass.
- The guard of task 2 reports the defect on the defective revision and `Rule proved, code validated` on the repaired one.
- `spex verify` passes for each guard revised in task 3.
