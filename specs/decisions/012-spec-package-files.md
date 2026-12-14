<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-012: One-File Spec Packages

## Status

Accepted (2026-07-14); revised (2026-12-14).
Amended by [DR-022](022-prompt-based-migration.md), [DR-046](046-decision-record-evolution.md), [DR-174](174-what-a-package-provides-is-placed.md).

## Context

Splitting a package’s behavior and verification across files makes readers consult several places and invites drift.
Review alone can miss broken anchors, duplicate IDs and layout errors.

## Decision

Keep each spec package in one file under `specs/packages/` ([DR-000](000-spec-structure-format.md)), with its behavior and verification together [[meta-30](../meta.md#meta-30)].
Use `spex lint` to check the layout, IDs and citations.
The CLI test suite requires that check to pass on Spex’s own specs.
When the layout changes, repair citations to moved targets even in historical intent records, because dead links mislead readers and fail lint.

Meta items evolve in place while their roles stay the same so citations keep their meaning.
Only published item IDs are permanently bound to their concerns [[meta-12](../meta.md#meta-12)].

## Consequences

One read covers what the package does, how it works and how it is checked.
A reader can follow a published item anchor as the framework evolves.
