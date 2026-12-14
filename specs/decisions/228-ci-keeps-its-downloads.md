<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-228: CI Keeps Its Downloads

## Status

Accepted (2026-11-09); revised (2026-12-14).
Amends [DR-199](199-release-gated-full-validation.md).

## Context

A pull request can reuse caches from its own merge ref and from `main`.
Validation does not run on pushes to `main` ([DR-199](199-release-gated-full-validation.md)), so relying on validation alone duplicates downloads across branches and leaves new ones exposed to outages.

## Decision

Seed the shared downloads on `main` for each supported OS when the lockfile, TLC pin or cache tooling changes, or on request, without running validation.
Only jobs that install dependencies save npm's cache.
Cache the pinned TLC jar by OS and release and fetch it on a miss.
Check the digest of a restored or downloaded jar before use and discard any invalid copy.

## Consequences

A new pull request can reuse verified downloads on its first run.
An expired or missing cache costs a download and never changes which checks run.
