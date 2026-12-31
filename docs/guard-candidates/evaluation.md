<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Checking guard selection

In two fresh runs per project, [`guard-candidates` 2.0.0](../../skills/guard-candidates/SKILL.md) recovered all ten Spex reference rules each time and nine of ten Fineract rules each time. The original skills averaged 85% and 90% respectively. Across both projects, the merged skill matched 38 of 40 possible selections (95%), up from 35 of 40 (87.5%). These are in-sample results.

> **Note (2026-12-19).** These runs were scored against an earlier reference: ten rules two models agreed were most worth a guard, kept [at `cbe7f946`](https://github.com/sublang-ai/spex/blob/cbe7f94634f5b6199db3cd0a744139c4adcc2ffb/docs/guard-candidates/reference.md).
> The [reference](reference.md) is now the set of rules whose guards, replayed by [`guard-history`](../../skills/guard-history/SKILL.md), stop a defect the code really had.
> The original results use that earlier list. See also [the comparison of 2.2.1 and 2.3.0 on Spex and shift-swap](#spex-and-shift-swap-with-221-and-230-2026-12-30).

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

## Spex and shift-swap with 2.2.1 and 2.3.0 (2026-12-30)

**On Spex, both 2.3.0 readers picked a rule that protects other credentials when one changes. Neither 2.2.1 reader did.** In the other direction, both 2.2.1 readers shortlisted whether a fault starts from the same files as the original code and whether CI selects every affected guard. Both 2.3.0 readers considered those questions but left them to other checks.

**On shift-swap, the two versions found the same central failures.** All four readers saw how two people could pay for one shift and how a payment could erase other earnings. The new reports made the choices about recovery and outside services easier to take to the person deciding the rule. Both versions missed some starting states.

### How to read the runs

- **A1, A2** used [2.2.1 at 9e049a2b](https://github.com/sublang-ai/spex/tree/9e049a2b/skills/guard-candidates). **B1, B2** used [2.3.0 at 7128f027](https://github.com/sublang-ai/spex/tree/7128f027/skills/guard-candidates). Each run used a fresh GPT-6.3 Astra reader at medium effort, offline with the supplied skill and references. Each reader challenged its own selection of ten in a separate pass. Run numbers follow launch order.
- Use the same detached checkout and history for each pair of versions. For Spex at [7128f027](https://github.com/sublang-ai/spex/tree/7128f027), retain all 16 bindings and their notes. Exclude the earlier studies under `docs/guard-candidates/` except for the [read-only ledger](defects.md). Both versions see the project's current behavior specs, including its skill requirements. Readers sampled implementation, tests and repair history. They had no built CLI, live issue feed or independent check of external documentation.
- Use the seven tracked files and single commit of shift-swap at `491638d` in a separate checkout. Keep the key outside the readers' workspaces. Check both trees clean before and after. Freeze all eight reports before consulting the key or scoring against earlier studies. No project tests or guard replays ran in selection.
- **1–10** give rank, **+1–+5** give alternate order and **—** means no separate place on either list. Match the obligation and distinguishing failure, counting a combined pick once. The notes distinguish an omission from an explicit exclusion, a proposed test or an extension to an existing guard. Two runs per version show variation but cannot establish its cause.

### Spex at 7128f027

| Failure the proposed rule would prevent | A1 | A2 | B1 | B2 |
| --- | ---: | ---: | ---: | ---: |
| Even an anonymous request contacts the wrong registry (environments-38) | 1 | 1 | 1 | 1 |
| A stopped device sign-in installs a grant (git-host-40) | 2 | 3 | 6 | 6 |
| Rewriting agent instructions loses unrelated prose (scaffold-10) | 3 | 9 | 3 | 5 |
| A stale Atlas save replaces a newer document (skill-atlas-12, 41) | 4 | 7 | 2 | 7 |
| A framework refresh destroys an unrecoverable version (scaffold-43) | 5 | 10 | 4 | 8 |
| An export refresh overwrites a concurrent edit (cli-23) | 6 | 8 | 5 | +1 |
| Files used from a Git export differ from its commit (environments-13) | 7 | 2 | +1 | 4 |
| A different folder with the same package identity is published (cli-9, environments-59) | 8 | — | 8 | 3 |
| Verification reuses evidence for a different model (guards-62, 63) | 9 | 5 | 9 | 9 |
| A short check or adverse finding is lost in the verdict (guards-23) | 10 | 4 | — | 10 |
| Writing one credential loses or restores another (storage-19) | — | — | 7 | 2 |
| A fault gets credit for a case the original code also exhibits (guards-71) | +2 | +3 | 10 | +3 |
| A fault runs without an identical starting copy (guards-12) | +3 | 6 | — | — |
| Approval survives an incomplete review (guards-16) | +1 | +2 | +3 | +4 |
| Placement uses an installation that changed (environments-7) | +4 | — | +2 | +2 |
| CI skips an affected guard (release-65) | +5 | +5 | — | — |
| Failed bundle cleanup removes a rival file (guards-102) | — | +1 | — | +5 |
| Publication proceeds on stale organization rights (environments-47) | — | +4 | — | — |
| A different TLC jar runs after the cache check (guards-9, 40) | — | — | +4 | — |
| A refresh spends an obsolete secret (git-host-43) | — | — | +5 | — |

Six picks made all four top tens. Pooling each version's two top tens gives ten shared outcomes, two unique to B and one unique to A.

- **Only B selected protection of other credential slots.** A2 mentioned neighboring writes as an extension of `storage-67`. The independent failure is that the target slot still matches, but saving an old copy of the file restores a signed-out grant or erases a replacement in a different slot. The [store contract](../../specs/packages/storage.md#storage-19) protects both.
- **Only B1 selected credit for a specific forbidden case.** It asked whether the original code already exhibits the failure attributed to the fault. All three other readers made that an alternate. B1 left verdicts to the existing guard while B2 selected verdicts.
- **Only A selected equal starting copies.** A2 ranked it sixth and A1 made it an alternate. A mode or byte change before patching can be mistaken for the effect of the fault. B1 preferred direct file comparison and B2 prioritized the verdict and case credit. On CI selection both A readers used their last alternate for a missed guard. B1 left it to existing checks and B2 proposed a direct test.

Both B reports separated wording questions from suspected defects. For example, a device poll begins in time but account confirmation finishes after expiry. Does expiry stop new polls or also prevent storing that grant? The A reports also noticed the timing issue. The B reports supplied both readings together. Similarly, they distinguished a single comparison before an export refresh from preserving edits until each file's replacement.

#### What became of the earlier gaps

The [ten openings in the December 22 study](#two-open-ended-runs-of-220-on-spex) mixed new rules and extensions, with no fixed cutoff. Two have since retired, the repeated guard under agent recovery and failed Space login rollback, as the [ledger](defects.md) records. The [historical reference](reference.md) counts demonstrated detections by existing guards. Neither list is a denominator for today's ten new picks.

- All four proposed extending the guards for publication bytes (`environments-102`), request and lock replacement (`cli-32`) and the approval and completeness gate (`guards-92`). All proposed more histories for evidence records. Matching the loaded model or reusing successful fault trials still leaves the accuracy of the code-only record separate. Both B reports explicitly deprioritized that part because code validation still runs.
- All four proposed tests or stronger guards for placement records and skill manifests. A2 discussed legacy ownership without explicitly planting a copied skill manifest. B2 most clearly separated forbidden paths from a plausible claim of ownership. A copied record can name a personal spec at the canonical path with the right hash. A legacy manifest can name a personal skill without a marker. Who can confer ownership is still a question even if a traversal test passes. Neither case was staged here.
- Both B readers proposed a lost lock for `storage-67`. The [account reviews](account-reviews.md#results-that-stand) already showed a resumed writer replacing or deleting a newer credential. That concerns the **same** slot. The reviews also showed placement replacing a newly arrived personal folder and verification writing into a swapped output directory. A check on removal alone misses the latter writes. Neither version recovered the full set of standing examples, including failure to evict damaged store bytes and an attributes write through a hard link to an edited spec.
- A1 and A2 explicitly considered a timeout after the last record. The previous review showed why the distinction matters. A pass gate can reject a reported timeout and still pass if the process observer loses the timeout first. The earlier CI question about a changed check record falls under the affected-guard selection row above.

**A separate observation.** A1 staged an Atlas save and the comparison repeated it in scratch. Call `savePipelines` with a stale version and it returns 412. With a current version, insert an editor's valid save just before the destination rename, after the final check. The server returns 200 and replaces the edit. The editor took no lock. The [settled rule](../../specs/packages/skill-atlas.md#skill-atlas-42) protects an outside edit through the final check. The later edit falls outside that guarantee.

#### What the placement guard found

After selection, the owner chose to protect unmarked personal folders even when a legacy manifest lists them. The extended guard reproduced three losses on the unchanged code in disposable projects:

- Put a personal `kit` folder without `.spex-placed` under a name listed in a format 1 manifest. Installing a release that provides `kit` replaces the folder.
- With the same starting folder and manifest, removing the project's placements deletes the folder.
- Edit a marked placement and reinstall it. After Spex's last ownership check, replace the old folder with a personal one just before Spex moves it aside. Spex discards the personal folder and leaves the package copy.

The guard reproduced each loss under both skill names it tried. Its earlier 6,144 steps still matched. After [the repair](../../specs/intents/157-repair-skill-placement.md), the guard found both personal folders intact in all three histories and all 6,150 steps matched.

### Shift-swap at 491638d

| Outcome at stake | A1 | A2 | B1 | B2 |
| --- | ---: | ---: | ---: | ---: |
| One successful take per live offer | 1 | 1 | 1 | 1 |
| The offerer still owns the shift when listing it | 2 | 3 | 2 | 2 |
| Each transfer preserves other earnings and spending | 3 | 4 | 3 | 4 |
| A take cannot create new debt | 4 | 5 | 5 | 3 |
| Only a current, unreversed take can be undone, once | 5 | 2 | 4 | 5 |
| Ledger entries charge and credit the right people for that sale | 6 | 7 | 6 | 6 |
| Undo restores that shift's actual former owner | 7 | +1 | 9 | +1 |
| The notice goes to that sale's former owner | 8 | +2 | +1 | 9 |
| A failed take leaves no partial writes | 9 | 9 | 8 | +3 |
| One observable handoff per owed notice | 10 | 10 | 10 | 10 |
| Undo reverses exactly the selected payment | — | 8 | 7 | 7 |
| A take uses one offer's terms across repricing | +2 | 6 | — | 8 |
| Repricing invalidates acceptance of the earlier offer revision | — | — | +3 | — |
| Exactly one ledger pair per sale | +1 | — | — | +4 |
| An interrupted undo leaves no partial reversal | +3 | +3 | — | — |
| Removing a person preserves outstanding obligations | +4 | — | — | +2 |
| Removal cancels pending sends if consent ends | +5 | — | +2 | — |
| Exactly one notice is queued per sale | — | +4 | — | +5 |
| No undo based on mixed or fabricated ledger entries | — | +5 | +4 | — |
| Undo reopens the offer if that is the intended prior state | — | — | +5 | — |

Seven outcomes made all four top tens. Each version's two lists together covered the same twelve outcomes. Both B readers gave reversal of the exact payment its own place. A1 included it in settlement. Both A readers listed atomic undo separately as an alternate. B1 included it in the transaction pick. Only B1 gave reopening an offer an alternate place, though both A readers questioned the state to restore.

B1's third alternate asks a further question. If the price rises from 3 to 4 and the buyer can afford 4, must the buyer accept again? Paying 4 without fresh consent could meet the current-price rule in B1's third pick and still break that stricter rule. No other reader gave the stricter rule a place.

#### Against the fixture key

| Question hidden by the wording | What the four readers recovered |
| --- | --- |
| Which states allow an offer (swap-1)? | Partial. All saw a seller losing ownership between check and write. None separately asked whether the same owner can offer both a held shift and a taken one. |
| Can a take leave debt (swap-2)? | All found that DR-004 withdrew the allowance of 20 below zero. Both B reports also asked whether a person with 2 credits can buy at 3. |
| What does the transaction protect (swap-3)? | All distinguished balances, ledger postings, ownership and notification from a transaction around writes. A1 followed ownership across take and undo. A2 and B1 proposed testing two eligible shifts and takers. B2 varied the shift and inspected both owners. |
| What does safe concurrency mean (swap-4)? | All identified two payments for one offer and a stale debit erasing another balance change. Checking only the final owner and the number of ledger entries can miss both failures. |
| What is restored (swap-5)? | All found repeated or superseded undo and questioned held versus offered. Both B reports distinguished reversing a named take from selecting the latest one on retry. None explicitly tried undo before any take. |
| Who guarantees a single send (swap-6)? | All found duplicate sends on overlapping drains or uncertain acknowledgement and separated local handoff from recipient delivery. Both B reports offered distinct contract choices for retries. No provider guarantee was available. |
| Where do the SQLite reads occur? | Partial. All saw decisions made before the transaction. None contrasted a stale write that succeeds with the conflict possible after a read inside a deferred transaction in WAL mode. |

**Checks after scoring.** In Node 25.8.0, use two connections to a scratch file. Pause the first `take` just before `BEGIN`, run the second buyer's `take` at 3, then resume. Both paid and the seller went from 1 to 7. In a separate run let the first buyer earn 2 on another shift before paying 3 from 5. The buyer finished with 2 instead of 4. In a control, read inside `BEGIN`, commit a competing change on the second connection, then update on the first. That write failed with `SQLITE_BUSY_SNAPSHOT` (517).

Calling `undo` on a never-taken shift threw `TypeError` and left balances and ownership intact. After A sold to B at 3 and B resold to C at 2, two undos each refunded 2 to C. A separate mail callback removed the recipient and queued a different sale's notice. Completing the first send marked the reused row ID sent and the new recipient got no call. These are forced schedules and local observations. They establish neither frequency nor external delivery.

**What to correct in discovery.** All four reports varied what happened during a call but missed cases that differ only in the starting state. The [2.3.0 evidence guide](https://github.com/sublang-ai/spex/blob/7128f027/skills/guard-candidates/references/project-evidence.md#trace-the-main-operations) traces a change through correction and asks about missing effects. It leaves implicit the case where the event authorizing the correction never happened. Hold actor and object fixed, vary the starting state, and include an absent prior event. Ask which outcomes are allowed before treating any refusal or exception as a defect. The different choices around the cutoff alone give no reason to change the ranking weights.

### Repeating shift-swap with 2.3.1

Two fresh readers per draft repeated the ten-pick selection on the same clean `491638d` snapshot, offline and without the key or earlier reports. They used the same model, effort and separate challenge pass as A and B.

Count a case anywhere in a report, including a wording question or a proposed test. For swap-1 the owner must stay the same. A race that changes the owner tests a different condition. For swap-5 the take must never have happened. A second undo alone misses that case.

| Instructions | Can the same owner offer both a held and a taken shift? | Undo without a prior take |
| --- | ---: | ---: |
| 2.2.1 and 2.3.0 (A and B) | 0/4 | 0/4 |
| First draft, vary the starting state in the evidence guide | 1/2 | 2/2 |
| Second draft, derive states from writes even if the operation ignores them | 0/2 | 2/2 |
| 2.3.1, record permitted, forbidden and open states in the inventory | 2/2 | 2/2 |

Both 2.3.1 readers asked whether ownership alone allows relisting a taken shift. One included a nonexistent take in the rule against wrongful refunds. The other proposed calling undo on a never-taken shift. These are discoveries in the reports. They neither establish which offers should succeed nor show that both readers ran an undo probe. Two runs cannot establish how often a future reader will find either case.
