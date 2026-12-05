<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-200: Publishing Names Need Registry Authority

## Status

Accepted (2026-11-02).
Amends [DR-168](168-independent-package-registry.md), [DR-174](174-what-a-package-provides-is-placed.md).
Amended by [DR-202](202-registry-guidance-keeps-account-scope.md), [DR-216](216-registry-and-space-accounts-stay-apart.md).

## Context

Issue #328 reported a publishing-name gap.
A suggested publishing name could come from the operating-system username, which says nothing about the account's authority at the package registry.
The authoring default could put that name into a manifest, folder and Git release before the author learned that the registry would refuse it.
Publication previews validated release files without checking the selected registry account's namespaces.

## Decision

Validate publishing authority over the package’s namespace against the environment’s registry account before publishing. Sign-in and namespace guidance name that registry.

- Successful namespace answers from the selected registry account alone establish suggested publishing destinations ([DR-216](216-registry-and-space-accounts-stay-apart.md)); personal and organization namespaces use the same client contract.
  A change of selected registry or account refreshes suggestions and untouched defaults, preserving manual names and ignoring former-account replies.

- Existing package names, manifests, folders and released identities are not renamed automatically.
  Registry-side personal claims do not grant a local username that belongs to someone else.

## Consequences

Authors can work offline and see the publishing constraint before their first release.
Integration coverage distinguishes authorized, denied, unavailable and unsigned previews and proves refused operations upload nothing.
