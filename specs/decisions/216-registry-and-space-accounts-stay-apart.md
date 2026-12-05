<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-216: Registry and Space Accounts Stay Apart

## Status

Accepted (2026-11-03) on the owner's direction.
Amends [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-168](168-independent-package-registry.md), [DR-173](173-the-registry-is-no-face-of-a-space.md), [DR-200](200-publishing-names-need-registry-authority.md).
Amended by [DR-218](218-write-a-playbook-before-publishing.md).

## Context

- The owner directed that package management, playbook authoring and publishing use only the registry account, and Space work only the Space account.
- Legacy manifests without `registry` still selected a Space's origin and credential for package operations.
- Authoring could suggest a Space namespace as a publishing Org, including while no registry account was signed in.
- Distinct sign-in controls cannot express independent accounts while defaults, suggestions or installation fallback still cross that boundary.

## Decision

Keep registry identity, namespace authority and publication separate from Space accounts, origins, project placement and synchronization.

- Every registry operation uses registry-purpose credentials or anonymous access, never a Space grant, including when the origins are equal and when reading an older lock.
  Signing in, refreshing or signing out either account changes no credential or account state of the other.

- Publication suggests only namespaces authorized by the selected registry account, the first by name as its untouched Org default, or an empty field without an answer; authoring and a one-shot compile need no namespace grant ([DR-218](218-write-a-playbook-before-publishing.md)).
  Account and registry changes refresh untouched fields; manually entered names and existing packages remain as they are.

- Existing manifests, credentials and package names are not rewritten merely because this rule changes.
  Explicit registry choices remain; exact installs retain the lock's source origin, version, checksum and file digests, requesting only that registry or an explicitly trusted mapping, with a registry grant where needed.
  Space placement never rehomes a package source, and matching bytes transfer no authority.
  Old private sources may require their own registry sign-in; choosing a different future package destination requires an explicit `registry` choice.

## Consequences

- New and legacy environments have the same registry-account boundary without losing their locked provenance or Space accounts.
- Offline authoring needs no Org; publication still requires fresh registry authorization.
