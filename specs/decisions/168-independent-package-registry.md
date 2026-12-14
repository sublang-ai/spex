<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-168: An Independent Package Registry

## Status

Accepted (2026-10-30); revised (2026-12-14).
Amends [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-200](200-publishing-names-need-registry-authority.md), [DR-216](216-registry-and-space-accounts-stay-apart.md).

## Context

A project can use the same packages in several Spaces.
Even at one origin, access to the project’s records says nothing about who may download a private release or publish under its name.
Identical bytes at two registries do not transfer ownership of a namespace or permission to use it.

## Decision

A Space holds records.
A registry supplies immutable package releases and controls namespace ownership, private reads and publication.
Keep `registry` independent of `space` in `spex.yaml` and select the service and grant by purpose ([DR-216](216-registry-and-space-accounts-stay-apart.md)).

Read the registry descriptor and Space directory without credentials.
A directory entry grants no trust to receive credentials.
Read the sign-in providers from the descriptor.
The canonical registry authenticates through GitHub.com or GitLab.com.
Never forward credentials across origins on a redirect.

Allow anonymous public reads.
Private reads and publication require the registry’s own grant and current permission.
Use the registry’s authorized namespaces, with provider metadata where supplied, for publishing names ([DR-200](200-publishing-names-need-registry-authority.md)).

When resolving again to the same version and checksum, keep the registry origin recorded in the lock.
For registry downloads during installation, ask only that origin or one the host explicitly trusts in its place.
For those downloads verify the locked version, checksum and file digests without changing the recorded source.

## Consequences

Neither the current registry choice nor a list of signed-in Spaces supplies a fallback when the locked registry refuses a release.
