<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-202: Registry Guidance Keeps Account Scope

## Status

Accepted (2026-11-02).
Amends [DR-200](200-publishing-names-need-registry-authority.md).

## Context

The owner asked that package and Space accounts be kept apart and their visitor guidance corrected.
A registry and a Space can share an origin while keeping separate accounts.
The unscoped `/account/orgs` destination can open the Space account or a package-management handoff, even when the author is already signed in to the registry.
That detour obscures which account grants publishing rights.

## Decision

Use the registry-scoped account and organization management URL in CLI publishing guidance. Keep registry authentication and publication destinations independent of Space affiliation.

This decision amends [DR-200](200-publishing-names-need-registry-authority.md) in the namespace-management destination used by authoring, export and publication guidance.

## Consequences

An author reaches the relevant account directly even when the origin also provides a Space.
