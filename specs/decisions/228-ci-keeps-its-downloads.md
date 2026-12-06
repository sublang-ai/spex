<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-228: CI Keeps Its Downloads

## Status

Accepted (2026-11-09); revised (2026-11-27).
Amends [DR-199](199-release-gated-full-validation.md).

## Context

- GitHub's release-asset timeouts of 2026-11-08 failed the required checks of pull requests whose tests all passed.
- Every install downloads dugite's Git, and the jobs running Electron download it, from GitHub releases without authentication; during the timeouts five jobs failed on those downloads, and reruns failed the same way.
- A pull request restores only caches saved under its own merge ref or under `main`.
  Since CI runs on no push to `main` ([DR-199](199-release-gated-full-validation.md)), `main` holds no current caches, each pull request saves its own copies, and the repository's caches exceed their 10 GB limit and are evicted.
- The classifier job saved npm's cache without installing, so every Linux install restored an empty cache under its key.

## Decision

Restore the digest-verified pinned TLC jar by OS and release along with npm’s install cache. The main cache seed fills these downloads without running validation.

## Consequences

- A pull request's first run restores the archives and the TLC jar seeded under `main`, so a release-asset outage fails only installs whose locked versions were never seeded, and only checks of guards whose pinned jar was never seeded.
- A cache unused for seven days expires; until the seed runs again, runs download as before.
- Each change of the lockfile or of the TLC pin on `main` costs a few short seed jobs; validation scope, the merge gate and release validation are unchanged.
