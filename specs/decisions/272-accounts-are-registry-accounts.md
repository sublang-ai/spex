<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-272: Accounts Are Registry Accounts

## Status

Accepted (2026-12-24).
Amends [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-168](168-independent-package-registry.md), [DR-200](200-publishing-names-need-registry-authority.md), [DR-216](216-registry-and-space-accounts-stay-apart.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

A project's records now go to a Git repository the reader owns, reached with their own Git access.
No Space holds them, so nothing is left for a Space account to do.
Existing homes still list Spaces and may hold their sign-ins, existing projects name one in `spex.yaml`, and an IDE at an earlier version of the library can share the same home.

## Decision

- `spex login`, `spex logout` and `spex whoami` act on a registry account alone, and `--space` is an unknown option.
- The library signs in to a registry alone and offers no Space request, type or credential. It still names the registry scope in every authorization request, because a service may read an omitted scope as something else.
- Leave a credential an earlier version stored for a Space where it is, and never send, refresh or remove it. Removing it at `spex logout` would sign the person out of an IDE that still uses it, without telling the Space.
- Read `home.yaml` with the Spaces it lists and write each entry back as read. Add, change and remove none.
- Accept any `space` in `spex.yaml` and ignore it. Never write or require it, and leave it in place when editing the file. Refusing it would break existing projects, and stripping it would make their locks stale.
- Removing these exports and options is a breaking change and takes a new major version ([DR-255](255-two-repositories-spex-and-spex-ide.md)).

## Consequences

An IDE that signs in to a Space keeps an earlier major version of the library until it stops.
To end a stored Space sign-in, a person signs out with the version that made it or revokes the device at the Space.
