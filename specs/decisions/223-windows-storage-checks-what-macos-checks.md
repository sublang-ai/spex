<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-223: Windows Storage Checks What macOS Checks

## Status

Accepted (2026-11-04); revised (2026-12-14).

## Context

A Windows project folder can inherit permissions for other users, and another tool can add read access to a home.
Requiring every folder to remain private would then block ordinary package writes or prevent Spex from using the home.
An extra reader can see a secret but cannot change a file with read access alone.

## Decision

Create `local/` and files designated owner-only with private permissions from the start.
On POSIX use `0700` for that directory and `0600` for those files.
On Windows protect them and the home’s root at creation with a descriptor granting only the current user, LocalSystem and built-in Administrators, regardless of the parent.

Spex promises no other entry owner-only protection.
Admit existing entries despite wider permissions.
Do not check their permissions at startup, before a write or before creating or migrating configuration or storage.

Apply the private-storage check only where a spec item calls for it because the operation relies on the entry’s integrity.
On POSIX require the current user as owner and no group or other permission bits.
On Windows require one of the three principals above as owner and refuse any grant allowing another principal to change the entry, its contents, its descriptor or its owner.
Additional grants limited to read, execute and synchronize rights do not by themselves fail the Windows check.
If ownership or permissions cannot be read in full, the check fails.

Write the environment’s files, including those under `.spex/`, as ordinary files of their folder.
For `spex.yaml`, `spex.lock` and placement records, keep an existing file’s mode and give a new file inherited permissions on Windows or mode `0644` on POSIX.
Preserve atomic and versioned writes.

## Consequences

An ordinary project folder need not meet the private-storage check.
Private creation cannot keep another tool from later granting read access to stored tokens.
