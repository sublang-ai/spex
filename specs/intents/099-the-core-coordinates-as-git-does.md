<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-099: The Core Coordinates as Git Does

## Status

Completed.
[PR #102](https://github.com/sublang-ai/spex/pull/102) verified the artifact and apply admissions, read-only session-store opens on published Playbook 17.7.0, and writes versioned against current files.
[PR #296](https://github.com/sublang-ai/spex/pull/296) delivered the working-folder paths with green CI.
Its integration cases verify concurrent environment changes, refusal of an overtaken lock or install, and a failed Add that names its completed writes, preserves them and succeeds on retry.

## Intent

Remove the core's gatekeeping over operations and keep to Git's rules: one process per home, a version check at the instant of each write, append-only records under their session's lease, a sync that commits what is on disk and refuses a replacement its pre-write check finds changed since Save, and an interface that reads files.
How the core admits a message to a runtime and how the interface orders its own replies are outside it; DR-111's two in-process admissions stay within it.
The decision is [DR-111](../decisions/111-the-core-coordinates-as-git-does.md); this record carries its delivery.

## Deliverables

- [x] DR-111 accepted with the inventory of every gate, reservation, claim, blocker and in-memory holder and its disposition.
- [x] The sync's apply writes each unit under the version it read, with a session's lease taken for that instant; a refused write leaves no merge commit, the sync saves and merges again or stops for a retry, and a unit changed on both sides is a choice.
- [x] The authoring manager reads session files for its picture and treats the recorded instance as the version of a write to the session's own files.
- [x] Every "busy" refusal of a command because a sync, check, join, move, removal, compile, install or enabling runs is gone from the core, the protocol and the interface; a session lease's refusal, the runtime's own admission of messages and the clone's own machine — a duplicate Space operation joining, a Sync following its Check — stay; a stale write is refused as "changed meanwhile, retry".
- [x] DR-111's in-process admissions: a duplicate compiler or packaging job over one artifact destination refused naming the work running, an apply refused under this core's own active authoring turn, and a turn and a compile reported apart — implemented and verified.
- [x] Spex's Playbook floor `^17.7.0` and a lock regenerated from the public registry.
- [x] The environment's requests, lock and installs are versioned writes, each prepared privately and published by its own rename, with no queue blocking repository operations; a command that fails after some of its writes reports what it did and undoes nothing, as verified on the working-folder files of [DR-113](../decisions/113-a-projects-environment-lives-in-its-working-folder.md) in [PR #296](https://github.com/sublang-ai/spex/pull/296).
- [x] The race suites assert no loss and surfaced conflicts under concurrent writers, replacing the gate tests.

## Tasks

1. Record DR-111 with the inventory and the amended spec items' list.
2. Rewrite the sync's apply step: versioned unit writes, the lease taken for the instant of a session's write, whole-unit choices; amend space-15, space-19, space-20, space-31, space-32, space-33, storage-14 and storage-21.
3. Replace the authoring manager's live mirror with file-derived reads versioned by the recorded instance; amend core-service-96, core-service-97, playbook-library-55 to -57, -61 to -65, -67, -68, -70, -74, -75, -96, -97, storage-5, storage-15, storage-23, media-4, media-18, approvals-1 and approvals-7.
4. Remove the sync machine's write gate, the admission table's blockers, the dispatch gate and the removal gate; amend space-11, space-21, space-31, projects-10 and the interface's busy states.
5. Make environment writes versioned and privately prepared, on the files where [DR-113](../decisions/113-a-projects-environment-lives-in-its-working-folder.md) puts them and after that record's delivery; amend environments-7, -14, -15 and the enabling path in playbook-library-69.
6. Replace the gate suites with concurrent-writer suites across space, authoring, environments and projects.

## Verification

The plan called for each task’s focused checks and `spex lint`, followed by an integrated core build and full core, UI and browser checks.
The concurrent-writer cases were designed to fail on the old gate and pass with versioned writes.
The review also checked that a concurrent repository operation alone cannot refuse a command, while the gates for duplicate artifact jobs and applying an active authoring unit remain.
The working-folder implementation and its integration results are recorded in [PR #296](https://github.com/sublang-ai/spex/pull/296).
