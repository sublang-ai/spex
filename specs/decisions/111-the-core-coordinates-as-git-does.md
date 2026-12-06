<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-111: The Core Coordinates as Git Does

## Status

Accepted (2026-10-10).

## Context

- Five review rounds found one class of defect: a fact checked once in memory and lost across an await, a restart or a reconnect, so that a sync applied under a running turn, an enabling committed for a session that had left, a removal deleted a clone while authoring ran, a waiting creation adopted the wrong repository.
  Each round closed the instances found by adding a gate, a blocker, a reservation, a claim or a guard, and the next round found the gaps between them.
- The core, since the “The Space Surface” decision, appoints itself gatekeeper over operations: while a sync, check, join, move or removal runs, every write beneath the clone is refused `busy`; a sync is admitted only while no turn, compile, enabling or foreign lease stands; the gate is set before the admission checks so nothing slips between check and act.
  Every such gate is a fact held in memory for the length of an operation, and every await inside the operation is a place where the fact can go stale.
- Git lets other processes work in one repository without any of this [[1]] [[2]]: an editor, a build or a long script writes the working tree while `git commit` or `git merge` runs, independent of it.
  A ref or index write takes a lock file held for its publication, and a merge checks the working tree before it writes.
  Where these find a race, Git refuses and asks the person to retry — "index.lock exists", "your local changes would be overwritten by merge".
  Its commands read the repository rather than a live picture of it.
- Playbooks writing session records are editors in a Git repository.
  Git does not care, and the core need not either, except at the instant a sync would rewrite a file an agent is appending to — which Git answers by checking before it writes and refusing a changed file, not by stopping the agent.
- Parts of the core already work Git's way: the root lease admits one process per home (the “The Root Lease Names the Machine” decision); the spec editor writes under a digest token and is refused on a mismatch ; a session's records are an append-only file ; a sync compares units and lets the reader choose where both sides changed.
  The archived review rounds also gave an authoring session a recorded instance that every command of it names, a version in Git's shape; this record keeps that shape and drops the gates built around it.
  The rest is the gatekeeper.
- Two writers that this core itself starts would still undercut each other: overlapping compiler or packaging jobs interleave one artifact folder's outputs, and an apply taking the host's side of an authoring unit replaces the transcript this core's turn appends to, an authoring unit having no lease.

## Decision

Read shared files at use and replace them atomically. Serialize updates that must preserve concurrent changes and leave ownership of a running IDE to its core.

## Consequences

- The code loses the sync machine's write gate, the dispatch gate and `spaceBlocker`, the reservations and host claims, the environment queue's blocking of repository operations, and the authoring manager's live mirror; the inventory in `docs/gatekeeper-inventory.md` lists every holder with its disposition.
- The order of change: the sync's apply first, since it is the one writer that rewrites files others hold; then the authoring mirror; then the gates, whose removal is safe once every write beneath them is versioned; then the environment's writes.
- What the reader sees: "changed meanwhile, retry" where "busy" stood, and progress where a refusal stood; no command's write waits for an operation to finish.
- Tests change from holding an operation and asserting a refusal to running writers concurrently and asserting that nothing is lost and every real divergence surfaces as a choice or a retry.

## References

[1]: https://git-scm.com/docs/git-update-ref "git-update-ref: refs are updated through a lock file held for the instant of the write"
[2]: https://git-scm.com/docs/git-merge#_pre_merge_checks "git-merge, pre-merge checks: a merge refuses to overwrite local changes rather than stopping their writers"
