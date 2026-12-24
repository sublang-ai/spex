<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-216: Registry and Space Accounts Stay Apart

## Status

Accepted (2026-11-03); revised (2026-12-24).
Amends [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-168](168-independent-package-registry.md), [DR-200](200-publishing-names-need-registry-authority.md).
Amended by [DR-273](273-accounts-are-registry-accounts.md).

## Context

A home can hold a sign-in that an earlier version stored for a Space at a registry’s origin ([DR-168](168-independent-package-registry.md)).
An address alone cannot say which account supplied a grant.
A publisher may also need a different destination for one release without moving the project’s dependencies.

## Decision

### Choosing the registry

Use `registry` in `spex.yaml` for resolution, search, account context and publication, defaulting to `https://spex.sublang.ai`.
Record the public default in new manifests and apply it on reading a missing field without rewriting the file.
Neither a sign-in nor the `space` an earlier version wrote chooses a registry or changes an explicit choice.
Changing the registry leaves locked sources intact ([DR-168](168-independent-package-registry.md)).

For `spex publish`, including `--dry-run`, use `--registry <url>` if given, then the project’s registry, then the public default.
The override lasts for that invocation alone, leaving the manifest, dependency sources and IDE publication unchanged.
Use the selected origin for the registry grant, authorization and sign-in guidance.
Offline export points to the registry its printed publish commands will use.
[DR-200](200-publishing-names-need-registry-authority.md) governs suggested names, rights checks and claim links.

### Keeping accounts separate

Key registry credentials by purpose and canonical origin.
An entry keyed by an origin alone is a Space grant an earlier version stored, which no registry request, refresh or sign-out uses or changes ([DR-273](273-accounts-are-registry-accounts.md)).
Keep registry account metadata apart from the Space entries in `home.yaml`.
Use only a grant for the registry being contacted or anonymous access for registry requests, including reads for older locks.

Default `spex login`, `spex logout` and `spex whoami` to the selected registry, and use `--registry` to name another.

## Consequences

A stored Space sign-in cannot grant publishing rights.
A private package in an older lock may require a separate sign-in at its recorded registry.
