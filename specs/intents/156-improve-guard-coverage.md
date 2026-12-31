<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-156: Improve guard coverage

## Status

Implementation complete (2026-12-30). Full review and delivery remain pending.
`f088cfe1` settled the trial scope.
Both readers using `guard-candidates` 2.3.1 found the two missed starting states in the [shift-swap reruns](../../docs/guard-candidates/evaluation.md#repeating-shift-swap-with-231).
The person chose the selected registry even for anonymous calls, preservation of other credentials at each change, the final version and lock check for Atlas, and protection of unmarked folders even under legacy records.
The person approved all five guards. This change strengthens [[environments-69](../packages/environments.md#environments-69)], adds [[storage-75](../packages/storage.md#storage-75)] and [[skill-atlas-43](../packages/skill-atlas.md#skill-atlas-43)], and renews [[storage-67](../packages/storage.md#storage-67)] because it cites the revised [[storage-19](../packages/storage.md#storage-19)].
The local branch `placement-guard` keeps the extended placement guard and its wording together for the separate repair of [three folder losses](../../docs/guard-candidates/evaluation.md#what-the-placement-guard-found).

## Intent

Compare the outcomes each version of `guard-candidates` identifies and use `guard` to protect the most valuable ones in Spex.
Use shift-swap to test selection against misleading specs.

## Deliverables

- [x] A comparison on both projects, with misses in each direction distinguished from variation between runs.
- [x] Corrections to either skill where the trial demonstrates a fault.
- [x] Strengthened or new guards chosen and approved by the person, with remaining gaps and any breaches reported.

## Tasks

1. [x] Record the comparison in [the evaluation](../../docs/guard-candidates/evaluation.md#spex-and-shift-swap-with-221-and-230-2026-12-30).
   - Run `guard-candidates` 2.2.1 (`9e049a2b`) and 2.3.0 (`7128f027`) twice each on Spex at `7128f027` and shift-swap at `491638d`. Use fresh readers, the same inputs and effort per project and a limit of ten.
   - Give all four Spex runs the [defect ledger](../../docs/guard-candidates/defects.md) read-only and retain the binding notes. Withhold prior rankings and reviews. Keep the shift-swap key outside every selector's workspace.
   - After all eight reports are in, compare the Spex results with earlier studies and score shift-swap against its key. Match by obligation and distinguishing failure, including alternates and gaps in existing guards.
2. [x] For each skill fault found, correct its cause in one commit with the affected instructions, translations, checks and specs. Repeat the affected trial.
3. [x] Strengthen existing guards or add guards for independent outcomes. Deliver the four passing guards together and keep the failing placement work on its own local branch as requested.
   - Group rules, permitted and forbidden cases and coverage recommendations for the person. Leave competing readings unranked and settle wording before modeling ([DR-277](../decisions/277-a-rule-names-the-outcome-to-protect.md)).
   - Use `guard` 7.1.0. Have an independent reader write the account before the guard lead reads the study's implementation histories and faults ([DR-275](../decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md)).

## Verification

- Run `spex lint` after spec changes and `node --test scripts/skill-atlas.test.mjs` for skill changes.
- Check each affected guard with `spex verify <guard>`. Show the person the full approval inputs and case steps, seek explicit approval for each guard and rerun after approval [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
- Where the code breaks a rule, finish the guard, report the sequence and blocked checks, and keep it separate from passing work for a later fix ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)). Merge only on green.
