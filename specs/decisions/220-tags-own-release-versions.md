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

- Amends [DR-040](040-source-only-app-releases.md), [DR-087](087-beta-app-releases.md) and [DR-184](184-native-desktop-tag-packages.md) in version and notes preparation, and [DR-199](199-release-gated-full-validation.md) only in deterministic metadata preparation before full validation.
- Each repository derives its release version from its own channel tag, `app-vX.Y.Z[-beta.N]` or `cli-vX.Y.Z[-beta.N]`. The CLI publishes betas under npm’s `next` tag and marks them as GitHub prereleases.
- Before installation, prepare only the releasing package manifests and matching lockfile versions. Preserve dependencies and development defaults in Git. Do not commit or push the generated version metadata.
- Validate and package the same tagged source plus that deterministic version metadata. Preserve full channel validation, OIDC/provenance, both native builds, strict packaged compilation and signed/notarized Mac distribution.
- Prefer existing exact-version curated notes. Generate notes from published same-channel ancestors with source and comparison links. For a stable CLI release start at the preceding stable release. For the first app release from `spex-ide`, use the last release published from `spex`. Exclude drafts, unpublished tags and stale unreleased notes. Describe first and empty ranges explicitly.
- Inspect the actual npm tarball, archived app manifest and native installer/app metadata against the tag, publishing the exact checked tarball and downloads.
- Allow explicit branch dispatch to exercise the same build/validation jobs using a runner-local candidate tag, retaining artifacts without publishing or pushing tags; publication effects require an actual channel-tag push.
- Refuse existing releases/npm versions and failed registry lookups. Never overwrite published versions or mutate old tags.
- Remove the live beta.26 exception and merge-parent/PR-status guard from future release workflows; preserve its historical record and tag's workflow.
- Internal CI directory apps explicitly disable distribution signing; published Mac packages keep strict signing and notarization.

## Consequences

A maintainer selects an intended pushed revision and unused tag; no source version bump, version-only PR or merge-parent shape is needed.
Real feature changes retain the repository's review rules, and local smoke/release gates retain their existing scopes.
A fresh source checkout can reproduce the released version by running the preparation helper before installation.
A new npm version requires a new tag; a partially completed publication is diagnosed rather than silently overwritten.
