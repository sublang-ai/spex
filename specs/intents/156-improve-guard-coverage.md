<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-156: Improve guard coverage

## Status

Comparison and selection skill correction complete (2026-12-30).
`f088cfe1` settled the trial scope.
Both readers using `guard-candidates` 2.3.1 found the two missed starting states in the [shift-swap reruns](../../docs/guard-candidates/evaluation.md#repeating-shift-swap-with-231).
Rule choices, wording and guard approvals are pending.

## Intent

Compare the outcomes each version of `guard-candidates` identifies and use `guard` to protect the most valuable ones in Spex.
Use shift-swap to test selection against misleading specs.

## Deliverables

- [x] A comparison on both projects, with misses in each direction distinguished from variation between runs.
- [x] Corrections to either skill where the trial demonstrates a fault.
- [ ] Strengthened or new guards chosen and approved by the person, with remaining gaps and any breaches reported.

## Tasks

1. [x] Record the comparison in [the evaluation](../../docs/guard-candidates/evaluation.md#spex-and-shift-swap-with-221-and-230-2026-12-30).
   - Run `guard-candidates` 2.2.1 (`9e049a2b`) and 2.3.0 (`7128f027`) twice each on Spex at `7128f027` and shift-swap at `491638d`. Use fresh readers, the same inputs and effort per project and a limit of ten.
   - Give all four Spex runs the [defect ledger](../../docs/guard-candidates/defects.md) read-only and retain the binding notes. Withhold prior rankings and reviews. Keep the shift-swap key outside every selector's workspace.
   - After all eight reports are in, compare the Spex results with earlier studies and score shift-swap against its key. Match by obligation and distinguishing failure, including alternates and gaps in existing guards.
2. [x] For each skill fault found, correct its cause in one commit with the affected instructions, translations, checks and specs. Repeat the affected trial.
3. [ ] For each chosen rule, strengthen its guard in place or add a guard for an independent outcome, one commit per guard.
   - Group rules, permitted and forbidden cases and coverage recommendations for the person. Leave competing readings unranked and settle wording before modeling ([DR-277](../decisions/277-a-rule-names-the-outcome-to-protect.md)).
   - Use `guard` 7.1.0. Have an independent reader write the account before the guard lead reads the study's implementation histories and faults ([DR-275](../decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md)).

## Verification

- Run `spex lint` after spec changes and `node --test scripts/skill-atlas.test.mjs` for skill changes.
- Check each affected guard with `spex verify <guard>`. Show the person the full approval inputs and case steps, seek explicit approval for each guard and rerun after approval [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
- Where the code breaks a rule, finish the guard, report the sequence and blocked checks, and keep it separate from passing work for a later fix ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)). Merge only on green.
