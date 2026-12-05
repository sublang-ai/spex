<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-220: Tags Own Release Versions

## Status

Accepted (2026-11-03) on the owner's request.
Amends [DR-040](040-source-only-app-releases.md), [DR-087](087-beta-app-releases.md), [DR-184](184-native-desktop-tag-packages.md), [DR-199](199-release-gated-full-validation.md).
Amended by [DR-246](246-remove-groups-and-team-servers-from-the-clients.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

The owner asked for app and npm releases without version-only PRs.
Requiring source manifests and dated changelog headings to match each new tag creates a release-only PR even when no business code changes.
Tag workflows already own validation, native packaging and publication, but source/version mismatch currently prevents them from doing that work.

## Decision

Derive shell and lock versions from the app tag before install, then validate exact native and archived versions. Publish the verified native downloads and tagged source instructions. The first release uses the last app release from spex as its predecessor. Branch dispatch has no publication effects.

## Consequences

A maintainer selects an intended pushed revision and unused tag; no source version bump, version-only PR or merge-parent shape is needed.
Real feature changes retain the repository's review rules, and local smoke/release gates retain their existing scopes.
A fresh source checkout can reproduce the released version by running the preparation helper before installation.
A new npm version requires a new tag; a partially completed publication is diagnosed rather than silently overwritten.
