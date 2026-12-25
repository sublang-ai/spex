<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Later changes

What to do after each change, for [Later changes](../SKILL.md#later-changes) in the skill.

- When an item of the guard changes, including an item either the guard item or rule cites directly, or an input is added or removed, review the changes with the person. Where the change alters what the rule speaks of, first [keep the account in step](account.md#keep-it-in-step) and place its entries again, as in Step 2. Draft the translations and their proofs again, from Step 3, before you ask for approval again.
- When a translation changes, its own proof file, and where it is the first in name order every other proof file, may no longer be accepted: check the code as in Step 5, then have them written again as in Step 6.
- When the code the rule depends on changes and the checks fall short for it, the person can ask you to bring the guard in step, as [Bringing a guard in step](../SKILL.md#bringing-a-guard-in-step) says. A guard that has never passed because Spex found the rule broken is finished instead: resume it at Step 2 as [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken) says, and correct its binding and kept faults as Step 5 says, since no run may have tried them.
- A change to a probe, a translation, a kept fault or the binding alone needs no new approval.
  Run `spex verify <guard>`. With probes, use `--output` to [check the contribution](evidence.md#check-the-contribution) of each test the review note relies on, even when the driver reaches every model step.
  After changing a test or a helper outside the recorded digests, run `spex verify --full <guard>` so that the kept faults are tried afresh.
