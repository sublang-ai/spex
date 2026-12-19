<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Ranking criteria

Use the same order with or without history. Compare loss, escape, fit and fault as in steps 4 and 5. Use the evidence below to resolve close comparisons.

## Weigh evidence and reach

Within one kind of harm, a rule that past defects prove comes before a rule of comparable loss with none found in a searched history. A decision repaired in several independent changes is likely to break again. A decision that as many changes over as long a time left unrepaired has not been seen to break, which is weaker evidence than a repair and none at all where the search was sampled. A serious harm keeps its first pick even where that rule has no past defect. Under a thin history, as the skill's step 2 calls it, a past defect decides only between rules that are otherwise equal.

High official priority and recurrence across independent fixes raise a rule’s priority. Weigh the next tier separately when the patch demonstrates serious consequences. A partial sample cannot establish defect rates. Leave unavailable evidence unknown.

A shared control can fail across every operation it mediates. Even one confirmed failure there can outweigh several on a local boundary or optional variant. Ask how far damage propagates. Include people and systems that rely on intermediate records or future obligations, even when today's total is correct. For comparable losses, bring recurring high-priority failures across workflows to the cutoff before an isolated variant with a decisive direct test. Try a short history that exposes the error before rejecting a complex domain as too large to model.

## Questions along a trace

- **Authority.** Who can complete the action and on whose prior decision? Vary the actor, timing and applicable exceptions.
- **Reconciliation.** What independent history explains each stored result? Trace the parts through their links to the records they changed. Check the expected set, amounts, destinations and leftovers even when totals agree.
- **Completion.** Interrupt work after committing an effect but before saving the result, then retry. Can overlapping workers repeat some work or report success with a healthy item still missing?
- **Correction.** Undo one of two similar executions. Do all its dependent effects disappear while unrelated work survives? Rebuild part of a plan. Does it preserve the agreed sequence?

## Weigh tests and changes

Repeated assertions in independent workflows support reach. Repeated changes to the deciding logic suggest regression risk. Both are clues. File counts alone cannot establish risk, coverage or usage. Retain critical quiet paths.

For close calls ask what a guard adds. Prefer a relation across separately checked effects or a failure window reached only through mocks over a local boundary already distinguished in committed state. Keep shared obligations in view when one route has a good test but other writers or orderings remain open. Sparse tests alone imply little.

## Challenge the cutoff

Use only questions the project supports. Compare the best omission with the weakest selection on reach, independent failures and what remains hard to test. Reconsider a swap driven by one unusually active area. Would the choice survive setting aside one fix with its tests and edits? Avoid quotas and padding.
