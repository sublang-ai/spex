<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-253: A Test File That Outlives Its Tests Fails by Name

## Status

Accepted (2026-11-26); revised (2026-12-14).
Amended by [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

Forcing a test file to exit can lose results queued for the runner and hide open resources.
On Node 22 and 24 a final failing test could lose its name and assertion even though the run failed.
A per-test timeout alone ends a lingering file on Node 22 but can leave Node 24 waiting indefinitely.

## Decision

Let each file report its results and exit normally.
Keep a timeout for running tests and preload the CLI's published exit guard to bound cleanup separately.
If a process still runs 60 seconds after its tests finish, fail it by file name and report the kinds of resources holding it open.

## Consequences

The same limit applies to a slow closing hook and to a leaked resource.
The report identifies the resource types but cannot say where the file opened them.
