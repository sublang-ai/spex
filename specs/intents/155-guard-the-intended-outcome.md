<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-155: Guard the Intended Outcome

## Status

Implementation complete (2026-12-30).
The study and decision landed on the branch in `a86371d2`, corrected in `c8792357`.
`guard-candidates` 2.3.0 and `guard` 7.1.0 apply the decision in both languages.
Independent review of the full change and delivery remain pending.

## Intent

Help a person choose and guard an outcome even when a project's specs are misleading or describe only a mechanism.
Apply [DR-277](../decisions/277-a-rule-names-the-outcome-to-protect.md) in the two existing skills, keeping the project's obligations distinct from the promises of systems it uses.
Add or change no guard or outside contract package here.
PR #603 supplies examples of standalone contracts.

## Deliverables

- [x] The decision records the properties studied in Microsoft CCF and Amazon S3 with sources, and the evidence from Spex and Fineract.
- [x] Task 1. `guard-candidates` finds outcomes independently of spec coverage, uses the study's questions and reports wording to settle separately from possible defects.
- [x] Task 2. `guard` settles the intended outcome with the person before modeling and preserves the independent account of what the code does.
- [x] Tasks 1 and 2. Both skills find project and standalone specs and respect the limits of each outside guarantee [[agent-skills-33](../packages/agent-skills.md#agent-skills-33)].

## Tasks

1. [x] Update `skills/guard-candidates/` and its evidence guidance.
   - Use the study's questions to find observable breaches, including during recovery and at completion. Keep one ranking, challenge the wording for finalists and alternates in both directions, and separate **Specs to settle** from implementation histories and faults [[agent-skills-17](../packages/agent-skills.md#agent-skills-17)].
   - Check the project's use of outside contracts and the outcomes they leave possible [[agent-skills-19](../packages/agent-skills.md#agent-skills-19)]. Extend the discovery and report checks [[agent-skills-18](../packages/agent-skills.md#agent-skills-18)] [[agent-skills-20](../packages/agent-skills.md#agent-skills-20)].
2. [x] Update `skills/guard/`, including the Reader prompt and account guidance.
   - Challenge the rule with or without a candidate report, settle conflicting cases and cite only applicable project items [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
   - Check the contract on each path, retain alternatives it cannot exclude and take up the study's implementation histories and faults only after the account [[agent-skills-29](../packages/agent-skills.md#agent-skills-29)] [[agent-skills-30](../packages/agent-skills.md#agent-skills-30)]. Extend the drafting checks [[agent-skills-14](../packages/agent-skills.md#agent-skills-14)].

In each commit keep the cited specs in sync, update the skill's `zh-CN` translations and digests [[agent-skills-10](../packages/agent-skills.md#agent-skills-10)], raise its minor version [[agent-skills-12](../packages/agent-skills.md#agent-skills-12)] and update only affected user guidance [[documentation-2](../packages/documentation.md#documentation-2)] and the changelog [[release-3](../packages/release.md#release-3)].

## Verification

- Run `spex lint` and `node --test scripts/skill-atlas.test.mjs` on the final candidate. Require both to pass, including the bilingual skill checks, version comparisons and translation digests.
- Walk both languages through a publisher whose spec requires atomic replacement. A rival writes after the publisher reads. Check that discovery raises preservation of the rival's write as a question, that drafting asks which outcome is intended and that atomic replacement alone cannot rule out the intervening write.
- Inspect `git diff --name-status origin/main...HEAD` and run `git diff --check origin/main...HEAD`. Confirm the full change includes the decision and its correction, with no guard or outside package changes.

Before delivery, require a clean independent review of the full change from the merge base with `origin/main` (initially `9e049a2b`) and passing checks on the final evaluated revision.
Deliver by pull request to `sublang-ai/spex` on `main` and merge on green.
