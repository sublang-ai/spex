<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-168: An Independent Package Registry

## Status

Accepted (2026-10-30).
Amends [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-151](151-publish-local-spec-packages.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-173](173-the-registry-is-no-face-of-a-space.md), [DR-188](188-registry-sign-in-opens-the-browser.md), [DR-200](200-publishing-names-need-registry-authority.md), [DR-216](216-registry-and-space-accounts-stay-apart.md), [DR-246](246-remove-groups-and-team-servers-from-the-clients.md).

## Context

The owner directed that package management and Space management be separated, preserving existing accounts and records.
The package manager is already one library used by the standalone CLI and IDE.
However, an environment's `space` also selected its registry, publishing destination, account and credential.
Registry failures could sign out the Space, and origin-only credential slots cannot represent independent registry and Space grants at the same URL.
The owner requires one public default registry, isolated Spaces and independent package permissions.

## Decision

The IDE orchestrates registry sign-in, previews and publication against the registry selected for the environment. Its Space accounts and placement origin remain independent.

## Consequences

Compatibility registry reads remain served at old origins until their data and client migration are verified; authenticated reads are never redirected across origins.
Integration and live acceptance cover independent same-origin sign-in, refresh and sign-out; anonymous public installs; private installation and publication; manifests without `registry`; two Spaces using one registry; and directory discovery.
