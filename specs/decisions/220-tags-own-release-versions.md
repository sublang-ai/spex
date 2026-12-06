<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-220: Tags Own Release Versions

## Status

Accepted (2026-11-03) on the owner's request.
Amends [DR-199](199-release-gated-full-validation.md).
Amended by [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

The owner asked for app and npm releases without version-only PRs.
Requiring source manifests and dated changelog headings to match each new tag creates a release-only PR even when no business code changes.
Tag workflows already own validation, native packaging and publication, but source/version mismatch currently prevents them from doing that work.

## Decision

Derive the CLI version from its stable or numbered beta tag.
Prepare the root manifest and lock before install and publish the exact checked archive.
Do not commit or push the generated version metadata.
A beta publishes under next.
Stable generated notes span the preceding stable release.
Branch dispatch retains artifacts without publication.

## Consequences

A maintainer selects an intended pushed revision and unused tag; no source version bump, version-only PR or merge-parent shape is needed.
Real feature changes retain the repository's review rules, and local smoke/release gates retain their existing scopes.
A fresh source checkout can reproduce the released version by running the preparation helper before installation.
A new npm version requires a new tag; a partially completed publication is diagnosed rather than silently overwritten.
