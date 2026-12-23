<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-111: The Core Coordinates as Git Does

## Status

Accepted (2026-10-10); revised (2026-12-22).

## Context

A package operation can take long enough for another host, an editor or Git to change its inputs.
An in-memory reservation cannot protect a checkout against another process or survive a restart.
Blocking every writer for the duration also prevents unrelated work.
Git limits coordination to publishing a change [[1]] and refuses to overwrite a conflicting edit [[2]].
That is not enough for a secret that works once, such as a refresh secret, because two processes can send it before either publishes the answer.
A service may treat the second use as theft and revoke the device.

## Decision

Read shared files at use and prepare replacements privately.
Check the version relied on immediately before publishing a replacement atomically.
Hold a lock on the file for the check and the replacement alone, so no other Spex process publishes between them.
Never take that lock from a process still running on this machine, which would write from its earlier read once resumed.
A creation depends on the path still being absent.
If an input changed meanwhile, preserve the other writer’s work and surface the conflict for a choice or retry.

Serialize a read, change and write that must preserve other changes to the same file.
Keep that coordination local to the update so unrelated work can proceed.
For example, a credential update must preserve other slots and refuse a concurrent change to its own slot.

Serialize each exchange that spends a one-time secret from a shared file across every process using that file.
Hold a lock for that secret alone from reading it to storing the answer, leaving the file and its other secrets free.
A process that waited uses what the earlier exchange stored.
Removing a credential on a service’s refusal waits for the same lock because an exchange still in progress may have caused the refusal.

The IDE core owns the running IDE.
It coordinates the writers it starts because concurrent compiler or packaging jobs can interleave their outputs in one folder and a sync can overwrite an active authoring turn’s transcript.

## Consequences

A command operating on files needs no lease over the whole home.
Only processes running a version that takes the lock are protected from each other.
An exchange whose answer is lost before it is stored can still end the sign-in.

## References

[1]: https://git-scm.com/docs/git-update-ref "git-update-ref: refs are updated through a lock file held for the instant of the write"
[2]: https://git-scm.com/docs/git-merge#_pre_merge_checks "git-merge, pre-merge checks: a merge refuses to overwrite local changes rather than stopping their writers"
