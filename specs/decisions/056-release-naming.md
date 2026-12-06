<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-056: Release Naming

## Status

Accepted (2026-09-09).

## Context

App release titles repeat the channel (`Spex app app-v0.1.0`), while CLI titles such as `v3.0.0` omit it.
Both channels need a consistent identity without breaking published source references.

## Decision

Use cli-v<version> for new tags and Spex CLI v<version> for release titles. Preserve published tags and URLs, including legacy v<version> tags. The npm name is @sublang/spex.

## Consequences

Titles identify the product and channel once, while tag names identify the channel without repeating the product name.
The CLI publishing workflow adopts the new prefix without republishing any npm version.
