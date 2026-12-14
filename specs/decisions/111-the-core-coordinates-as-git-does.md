<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-111: The Core Coordinates as Git Does

## Status

Accepted (2026-10-10); revised (2026-12-14).

## Context

A package operation can take long enough for another host, an editor or Git to change its inputs.
An in-memory reservation cannot protect a checkout against another process or survive a restart.
Blocking every writer for the duration also prevents unrelated work.
Git limits coordination to publishing a change [[1]] and refuses to overwrite a conflicting edit [[2]].

## Decision

Read shared files at use and prepare replacements privately.
Check the version relied on immediately before publishing a replacement atomically.
A creation depends on the path still being absent.
If an input changed meanwhile, preserve the other writer’s work and surface the conflict for a choice or retry.

Serialize a read, change and write that must preserve other changes to the same file.
Keep that coordination local to the update so unrelated work can proceed.
For example, a credential update must preserve other slots and refuse a concurrent change to its own slot.

The IDE core owns the running IDE.
It coordinates the writers it starts because concurrent compiler or packaging jobs can interleave their outputs in one folder and a sync can overwrite an active authoring turn’s transcript.

## Consequences

A command operating on files needs no lease over the whole home.

## References

[1]: https://git-scm.com/docs/git-update-ref "git-update-ref: refs are updated through a lock file held for the instant of the write"
[2]: https://git-scm.com/docs/git-merge#_pre_merge_checks "git-merge, pre-merge checks: a merge refuses to overwrite local changes rather than stopping their writers"
