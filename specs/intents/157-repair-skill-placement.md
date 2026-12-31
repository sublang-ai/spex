<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-157: Repair Skill Placement

## Status

Both tasks complete (2026-12-30).
The starting point combines `338a3764` with `placement-guard` at `ce83c3ed`, which carries the approved wording, cases and binding and reproduces the [three losses](../../docs/guard-candidates/evaluation.md#what-the-placement-guard-found).
The repair in `48afb403` left both `kit` and `tool` intact in each of the three histories.
Both translations and their proofs now agree with the repair. The [check record](../../guards/environments-77/checked.json) covers the model, code and seven faults.
Delivery to `sublang-ai/spex` through a pull request to `main` remains pending.
Merge only after clean independent review of the full diff from the merge base, passing evidence for the final revision and green CI.

## Intent

Keep the reader's skill folder intact in all three histories with the smallest repair that passes [[environments-77](../packages/environments.md#environments-77)].
Keep the approved rule and cases as they stand and ask the owner if either must change.

## Deliverables

- [x] Task 1. A format 1 name alone authorizes neither replacement on install nor removal of an unmarked folder [[environments-78](../packages/environments.md#environments-78)].
- [x] Task 1. The reader's substitute survives even when it arrives after the last ownership check just before the old folder moves aside [[environments-76](../packages/environments.md#environments-76)].
- [x] Task 2. The guard passes with all 23 cases, exercises all three histories under both skill names and runs reliably within its limit.

## Tasks

1. [x] Repair ownership checks and replacement in `src/lib/environment/exports.ts` against the wording already in `ce83c3ed`.
   Replace the obsolete format 1 migration expectation in `exports.test.ts`, exercise the two legacy paths independently and cover substitution at the rename [[environments-22](../packages/environments.md#environments-22)].
   Correct the format 1 advice in [the upgrade guide](../../docs/upgrading.md#from-7x).
2. [x] Resume the guard separately from the code change ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)).
   Bring the account, binding and independent translations in step with the repair, retain applicable faults and cover every forbidden case, including by undoing the repair on a copy.
   Complete the proofs and commit the resulting check record.
   A fault copy reached the 600-second limit under load.
   If timing threatens CI, speed up the guard without losing a case or weakening the observations.

## Verification

Run only the affected checks locally and leave the rest to CI.

- Run `spex lint` after spec edits.
- Run `npm run build`, then `node --test --import=@sublang/spex/testing/exit-guard --test-name-pattern='^environments-(22|76|78):' dist/lib/environment/exports.test.js dist/lib/environment/placement.integration.test.js`.
  Check that each reader tree remains byte for byte, that the rename substitution ran, and that edited marked placements still refresh and can be removed.
  Compare the upgrade advice with these results.
- Compare the four cited environment items and `guards/environments-77/approval.json` with `ce83c3ed`.
  Confirm all 13 permitted and 10 forbidden cases remain.
- With Java and the proof system available, run `out=$(mktemp -d) && time spex verify --output "$out" environments-77`.
  Require exit 0 and `Rule proved, code validated` [[guards-25](../packages/guards.md#guards-25)].
  Inspect the report and retained runs for both names in all three histories, every kept fault caught and all ten forbidden cases reproduced.
  Record timing and check for truncated fault runs against the 600-second limit.

The timed run returned `Rule proved, code validated` in 20 min 10 s.
All 6,150 modeled steps matched, all 13 permitted cases ran as stated and the seven faults reproduced all ten forbidden cases.
The [binding](../../guards/bindings/skill-placements/review.md) skips durable flush waits only during disposable installs.
Each copy completed all 6,173 sequences. The longest fault replay took about 154 seconds including overhead.
