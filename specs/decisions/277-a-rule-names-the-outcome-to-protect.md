<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-277: A Rule Names the Outcome to Protect

## Status

Accepted (2026-12-30); revised (2026-12-30).
Amends [DR-261](261-a-skill-proposes-the-rules-to-guard.md), [DR-262](262-mining-rules-from-project-evidence.md), [DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md).

## Context

Of 59 claims challenged in [Spex's account reviews](../../docs/guard-candidates/account-reviews.md), 31 depended on a reading of the rule.
For example, must a registry client check the issuer of a token found in the right slot?
Other claims have a clear answer even where the guard misses the history.
The [placement driver](../../guards/bindings/skill-placements/review.md) missed a personal folder arriving after the last ownership check, though the rule protects it throughout placement [[environments-76](../packages/environments.md#environments-76)].

In Fineract, a lock and a version check left open whether the sum included both overlapping credits [[1]].
With a rule counting each incoming transfer once, all 12 drafts across four versions of the spec could express the overlap, against 0 of 3 with the original wording in a different round [[10]].
The study rule was written knowing the defect, and no guard was finished from those drafts [[10]].

### What verification teams chose to check

| Study | Properties checked | Question for a project |
| --- | --- | --- |
| Microsoft CCF consensus [[2]] [[3]] | Committed logs agree up to the shorter one's end across nodes. Each node preserves its committed prefix across steps. Both properties also have proofs and witnesses in the Lean model [[4]]. | Can two views disagree, or can one lose an earlier result even as its index grows? |
| CCF client histories [[11]] [[12]] | Each committed read-write transaction observes every committed read-write transaction whose initial response preceded its request. Within a term a committed status implies commitment at every earlier reported index. | What does an answer entitle the caller to rely on later? |
| Amazon S3 ShardStore [[5]] | Sequential calls agree with an executable reference model. After a crash, writes reported persistent survive unless superseded by a later persistent write. After a clean shutdown every operation's dependency must report persistence. Concurrent histories are tested for linearizability. | When is each result owed, and what can still be lost then? |
| S3 Express One Zone [[6]] | Transaction histories must be serializable. At most one worker may hold a partition at any time. Exactly one healthy worker must hold it once the system settles. | Which outcomes are forbidden even during recovery, and which only at completion? |

CCF separately checked whether a committed read-only transaction also observes those earlier writes on a service with multiple nodes [[13]].
A 12-step counterexample showed an old leader serving a stale read [[2]].
The team kept that behavior, judging serializability sufficient for most applications [[2]].
Checking recorded consensus executions against the model also showed that the model itself needed correction.
After the team changed how it represented committable indices, simulation exposed a faulty fix that had passed tests [[2]].
The S3 studies report tests of the server, including sampled schedules with the public Shuttle checker [[7]].
In the separate public Mountpoint client, the reference model makes a directory hide a same-named file and the tests compare the visible tree after each operation, including creating local `a` then putting remote `a/b` [[8]] [[9]].

## Decision

### Compare an outcome with the words that promise it

For every consequential operation, `guard-candidates` infers what a person stands to lose independently of the wording, even where every route has a spec.
The code can suggest a requirement but cannot settle intent.
Use the questions above in the existing search for histories, including a call allowed to fail but forbidden to return a wrong answer.
A guard needs a breach observable in a finite history ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
A false report of completion qualifies even where eventual completion itself cannot be established.

Keep one inventory and ranking ([DR-261](261-a-skill-proposes-the-rules-to-guard.md)).
For finalists and alternates, match the forbidden outcome to the exact words and try to separate them in both directions.
Report missing, conflicting or inadequate wording and the choices it leaves in **Specs to settle**, without ranking the readings.
An implementation at odds with a clear requirement is a possible defect.

With or without that report, `guard` settles the outcome with the person in the rule and its cases before modeling ([DR-257](257-the-model-follows-the-code.md)).
Before the independent account the lead may consult only the wording questions and illustrative cases in the candidate study.
The study's observations of the code and proposed faults wait until afterwards ([DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md)).

### Identify who owes each promise

Both skills search the project and standalone specs for the outside party's contract [[agent-skills-33](../packages/agent-skills.md#agent-skills-33)].
Who must act determines whose promise it is, wherever the item is stored.
Check the contract's scope against the version, configuration and use on each path.
For example, a database may serialize writers while letting a transaction sum rows from a snapshot taken before the wait.
Ask separately whether the project meets the preconditions and whether it keeps its own promise under every outcome still allowed.

Where the rule's meaning depends on a contract, cite the applicable behavior item directly in the rule once placed in the project's specs [[guards-2](../packages/guards.md#guards-2)].
Where only the implementation relies on it, keep the source and limits in the account and the justification in the review note.
A promise unconfirmed for the path rules out no history.

## Consequences

Discovery can recommend guarding an outcome before the person has settled its wording.
The search for losses covers the whole scope, with the closer comparison of wording confined to finalists and alternates.
Neither skill needs to install a package or change the guard format.

## References

[1]: https://github.com/sublang-ai/fineract/blob/75f98d3f0e493c84ed9c5b40feb83e2078c343bf/docs/guard-selection/boundary.md#L23-L57 "Fineract — Which behavior must go into the model"
[2]: https://www.usenix.org/system/files/nsdi25-howard.pdf "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework, §§4–7"
[3]: https://github.com/microsoft/CCF/blob/ccf-6.0.0/tla/consensus/MCccfraft.cfg#L64-L94 "CCF 6.0.0 — Properties and invariants checked by TLC"
[4]: https://github.com/microsoft/CCF/blob/a2dadfb243f05667b5700b8cdb756eb12018e8bc/lean/consensus/Consensus/Properties.lean#L29-L87 "CCF — Committed log theorems and witnesses"
[5]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Bornholt et al. — ShardStore, §§3–6"
[6]: https://www.amazon.science/publications/validating-a-high-performance-cloud-object-store-with-lightweight-formal-methods "Fernando et al. — Validating a High-Performance Cloud Object Store with Lightweight Formal Methods, §§5–6"
[7]: https://github.com/awslabs/shuttle/blob/401a2b83305807e6d8ea8e46a7fb518d4c6fc272/shuttle/src/lib.rs#L36-L48 "Shuttle — Randomized scheduling and replay"
[8]: https://github.com/awslabs/mountpoint-s3/blob/4b2ad68e7c6eb638494c63f3b8873d3e64c5a80e/mountpoint-s3-fs/tests/reftests/reference.rs#L364-L377 "Mountpoint — Directory precedence in the reference model"
[9]: https://github.com/awslabs/mountpoint-s3/blob/4b2ad68e7c6eb638494c63f3b8873d3e64c5a80e/mountpoint-s3-fs/tests/reftests/harness.rs#L267-L1386 "Mountpoint — Tree comparison and regression_put_shadowing_new_local_file"
[10]: https://github.com/sublang-ai/fineract/blob/75f98d3f0e493c84ed9c5b40feb83e2078c343bf/docs/guard-selection/boundary.md#L471-L486 "Fineract — Overlapping credits, trial design and limits"
[11]: https://github.com/microsoft/CCF/blob/ccf-6.0.0/tla/consistency/ExternalHistoryInvars.tla#L81-L151 "CCF 6.0.0 — Commitment and observation invariants"
[12]: https://github.com/microsoft/CCF/blob/ccf-6.0.0/tla/consistency/MCMultiNodeReads.cfg#L17-L30 "CCF 6.0.0 — Multi-node checks"
[13]: https://github.com/microsoft/CCF/blob/ccf-6.0.0/tla/consistency/MCMultiNodeReadsNotLinearizable.cfg#L16-L17 "CCF 6.0.0 — Separate check of read-only observations"
