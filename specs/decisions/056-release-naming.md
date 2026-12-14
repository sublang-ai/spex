<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-056: Release Naming

## Status

Accepted (2026-09-09); revised (2026-12-14).

## Context

A version alone, such as `v3.0.0`, leaves the release channel unclear.
Published source references must keep working.

## Decision

Use `cli-v<version>` for new tags and `Spex CLI v<version>` for release titles.
Preserve published tags and URLs, including legacy `v<version>` tags.
The npm name is `@sublang/spex`.

## Consequences

Titles identify the product and channel once, while tag names identify the channel without repeating the product name.
