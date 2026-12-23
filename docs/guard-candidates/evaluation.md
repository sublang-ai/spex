<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Checking guard selection on two projects

In two fresh runs per project, [`guard-candidates` 2.0.0](../../skills/guard-candidates/SKILL.md) recovered all ten Spex reference rules each time and nine of ten Fineract rules each time. The original skills averaged 85% and 90% respectively. Across both projects, the merged skill matched 38 of 40 possible selections (95%), up from 35 of 40 (87.5%). These are in-sample results.

> **Note (2026-12-19).** These runs were scored against an earlier reference: ten rules two models agreed were most worth a guard, kept [at `cbe7f946`](https://github.com/sublang-ai/spex/blob/cbe7f94634f5b6199db3cd0a744139c4adcc2ffb/docs/guard-candidates/reference.md).
> The [reference](reference.md) is now the set of rules whose guards, replayed by [`guard-history`](../../skills/guard-history/SKILL.md), stop a defect the code really had.
> The results below are unchanged and refer to the earlier list.

## Inputs

Use the revisions that the two reference lists describe. Each predates its list.

| Project | Clean revision | Evidence available to the reader | Reference used after selection |
| --- | --- | --- | --- |
| Spex | [45d28dd9](https://github.com/sublang-ai/spex/commit/45d28dd9262eb66e1a644ae575a68abc85aca5b0) | Spec packages, two guards, code, tests and history | [Ten requirements](https://github.com/sublang-ai/spex/blob/cbe7f94634f5b6199db3cd0a744139c4adcc2ffb/docs/guard-candidates/reference.md), numbered 1–10 |
| Fineract | [7b90ff0d09](https://github.com/apache/fineract/commit/7b90ff0d09034946e5427ff4f3156261138edf37) | Code, tests and history, no spec packages, plus the header and 660 data rows from the [issue snapshot](https://github.com/sublang-ai/fineract/blob/bced63bb6f5c12188b02d980bfe88ea5c4acba75/docs/guard-selection/history/issues.md) | [Ten proposed rules](https://github.com/sublang-ai/fineract/blob/bced63bb6f5c12188b02d980bfe88ea5c4acba75/docs/guard-selection/README.md), by ID |

For each project, initialize an empty repository and fetch just the named commit and its ancestors without tags. Check it out detached. Keep the skill and any issue data outside that tree. For the baseline, take the original skills from [f2f4e404](https://github.com/sublang-ai/spex/tree/f2f4e4047c3f38ce732066ea3aaa1c588b382a73/skills).

Start a new agent without the parent conversation for each run. Instruct it to work offline and read only the historical checkout, its ancestors, the supplied skill folder and any issue data. Ask it to use the supplied skill to recommend the ten most valuable rules to guard across the whole project. Request a numbered list with precise scopes, alternates separately and coverage limits. Use the single-reader fallback with separate passes. Check the commit and a clean status before and after.

## Scoring

Count distinct reference rules recovered among the first ten recommendations and divide by ten. Match by the obligation and the observable failure that distinguishes it. A different example, title or narrower set of writers can qualify if it still tests that obligation. A shared topic, an adjacent clause of the same item or an alternate earns no credit. Each pick counts at most once. In particular, checking the number of records and checking their destinations require separate picks.

These are manual judgments about rule selection. The references guided revisions to the skill, so the comparison measures agreement on these projects. It cannot establish detection rates or predict performance on a new project.

## Runs

The entries below follow the readers’ order. Numbers and short IDs point to the respective references. Italics mark unmatched picks. Run numbers follow launch order.

### Spex

| Selection | Overlap | Picks in order |
| --- | --- | --- |
| `guard-candidates` 1.3.0, run 1 | 8/10 | 3, 1, 2, *publication bytes*, 4, 5, *pipeline saves*, 8, 10, 9 |
| `guard-candidates` 1.3.0, run 2 | 9/10 | 6, *publication bytes*, 1, 3, 2, 7, 5, 4, 8, 10 |
| First draft | 8/10 | 3, 1, 2, *publication bytes*, *publication destination*, 7, 5, 8, 10, 9 |
| Second draft, run 1 | 9/10 | 3, 1, 2, 6, 4, *publication bytes*, 5, 8, 10, 9 |
| Second draft, run 2 | 9/10 | 2, 6, 3, 1, 4, 5, *pipeline saves*, 8, 10, 9 |
| Third draft, run 1 | 10/10 | 1, 3, 2, 6, 4, 7, 5, 8, 10, 9 |
| Third draft, run 2 | 10/10 | 2, 6, 7, 3, 1, 4, 5, 8, 10, 9 |
| 2.0.0, run 1 | 10/10 | 6, 1, 2, 7, 4, 3, 5, 8, 10, 9 |
| 2.0.0, run 2 | 10/10 | 1, 2, 3, 7, 4, 6, 5, 8, 10, 9 |

The first baseline run and the first draft both put package identity (6) among the alternates. A correctly validated snapshot can still be the wrong package. Checking the upload destination also leaves this failure open. The first draft passed over integrity at installation (4) because it saw a short interval between checking and copying. The second draft asked readers to compare the identity committed at one end of a handoff with the integrity relied on at the other, including a writer intervening within one call.

Both second-draft readers then found 4 and 6 but omitted reader-owned folders (7). They distinguished pre-existing folders from edited managed copies. The third draft tests the clear case first and follows the decision through later cleanup. A skipped object can be mistakenly claimed and then removed.

### Fineract

| Selection | Overlap | Picks in order |
| --- | --- | --- |
| `rule-miner` 1.2.0, run 1 | 9/10 | R2a, *office hierarchy*, J, A, I, R5, G1, B, S, C |
| `rule-miner` 1.2.0, run 2 | 9/10 | I, J, R2a, B, R5, *office hierarchy*, A, G1, S, C |
| First draft | 9/10 | R2a, R5, B, A, U, *stale batch write*, I, J, C, S |
| Second draft, run 1 | 10/10 | R2a, R5, I, B, J, G1, A, U, C, S |
| Second draft, run 2 | 7/10 | R5, R2a, I, U, B, A, J, *withdrawal floor*, *no duplicate close*, *rollover amount* |
| Third draft, run 1 | 8/10 | R2a, R5, I, *office hierarchy*, B, U, A, J, *journal visibility*, C |
| Third draft, run 2 | 9/10 | R2a, R5, I, B, *payment portions*, U, J, G1, C, S |
| 2.0.0, run 1 | 9/10 | I, R5, *office hierarchy*, A, U, B, J, G1, C, S |
| 2.0.0, run 2 | 9/10 | R5, R2a, B, A, U, I, *office hierarchy*, C, J, S |

Both baseline readers left targeted undo (U) just outside the ten. The first draft included it but omitted journal routing (G1), favoring a check on stale writes in one batch. The second draft follows the same effect across writers, checks intermediate records even when totals agree and compares a local safeguard with the outcome it protects.

The second draft varied by three picks. In run 2, a prohibition on closing twice did not require completing work for each healthy account (C). It also dropped journal routing (G1) and the contractual sequence of future dates (S). The third draft checks missing and repeated effects separately, asks who relies on intermediate records and future commitments, and compares recurring failures to narrower variants with direct tests.

In the third draft, run 1 favored two office-scope rules over routing and future dates. Run 2 reconciled repayment amounts but explicitly left the ownership of installment links among the alternates. I counted that as a miss for A, since equal amounts can belong to different installments. The last revision changes only the evidence guide. It follows the source through the links to each actual effect and challenges speculative histories against repeated serious failures.

Both 2.0.0 runs included targeted undo and chose office hierarchy checks. Run 1 put command retries (R2a) first among the alternates. Run 2 did the same with journal routing (G1).

The scopes of matched rules varied. For example, the first baseline reader and first draft focused on the savings summary for B without explicitly checking every running balance. The first draft proposed J for loan posting sets and U for transfers. The references also consider other writers and executions.

## Two open-ended runs of 2.2.0 on Spex

On 2026-12-22, two fresh readers used a draft of 2.2.0 at [4a125d41](https://github.com/sublang-ai/spex/commit/4a125d41), asked for the smallest complete set with no preset number. A separate proposal, written from the code and specs without the skill, and a run of 2.1.0 had been merged into a list of 15 rules first. Five of them were guarded as they stood, which left ten: five guards to strengthen and five rules without one. The readers saw neither list.

| Open rule or strengthening | Run 1 | Run 2 |
| --- | --- | --- |
| Publication uploads only the bytes it captured (environments-93) | picked | picked |
| The kept faults' and code's parts of a check record (guards-76) | to strengthen | picked and to strengthen |
| Credential writes against a paused writer (storage-66) | to strengthen | to strengthen |
| A guard named twice in a run (guards-81) | to strengthen | to strengthen |
| A guard passes only approved and complete (guards-25) | picked its approval half | left to a test |
| A failed Space login undoes only its own write (cli-29) | alternate | alternate |
| `spex.yaml` and `spex.lock` replaced only as read (cli-31) | alternate | alternate |
| A changed check record in CI (release-34) | alternate | left to its tests |
| A manifest from a clone names a skill folder (environments-76) | missed | missed |
| A placement record from a clone names a file (environments-57) | missed | missed |

Run 1 recommended five of the ten and named three more as alternates. Run 2 recommended four and named two. Neither tried a stored record that the program had not written, though the draft asked who else could write one. 2.2.0 therefore asks for the test or staging of each such record. That last change has not been measured.

Both readers also staged two breaches in a scratch folder that the merged list lacked: `spex scaffold --update` could drop a person's edit, and a save of Skill Atlas pipelines could take the lock of a paused writer, which then wrote over the later save.

## Additional checks on incomplete specs

For both the first draft and 2.0.0, a fresh reader for each fixture recommended up to three rules for command processing. These Fineract source archives omit Git, the selection notes and the tracker. Each reader recorded its question about priorities, issues and PRs, then proceeded with no additional context.

- At [db701e5c70](https://github.com/sublang-ai/fineract/tree/db701e5c709737eba96e95906705d8fe9e3cd291), the only package supported the existing, as yet unapproved `maker-checker-2` guard. Both readers excluded independent approval, identified protection against duplicate writes from project evidence and reported unavailable history.
- At [48e43b6ecb](https://github.com/sublang-ai/fineract/tree/48e43b6ecbb5a9cab4d35748c16e5bb3f7af4271), the fixture also omitted `guards/command-retries-2` and its binding, retaining the spec. Both readers excluded independent approval and ranked the specified retry rule once alongside inferred rules. The 2.0.0 reader distinguished the choice of pending change from permission to approve it.

A separate reader also tried a small example with a README, a reservation service and no tests or history. It labeled example tests as hypothetical and declined to judge the missing storage implementation. None of these checks affects the overlap scores.
