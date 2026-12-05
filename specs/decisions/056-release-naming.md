<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-056: Release Naming

## Status

Accepted (2026-09-09).
Amends [DR-002](002-desktop-app-architecture.md).
Amended by [DR-087](087-beta-app-releases.md).

## Context

App release titles repeat the channel (`Spex app app-v0.1.0`), while CLI titles such as `v3.0.0` omit it.
Both channels need a consistent identity without breaking published source references.

## Decision

Use app-v<version> for new tags and Spex App v<version> for release titles. Mark numbered betas as prereleases. Preserve prior release URLs and tag targets.

## Consequences

Titles identify the product and channel once, while tag names identify the channel without repeating the product name.
