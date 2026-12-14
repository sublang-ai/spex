<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-200: Publishing Names Need Registry Authority

## Status

Accepted (2026-11-02); revised (2026-12-14).
Amends [DR-168](168-independent-package-registry.md), [DR-174](174-what-a-package-provides-is-placed.md).
Amended by [DR-216](216-registry-and-space-accounts-stay-apart.md).

## Context

A local username says nothing about who may publish under that name.
Using it as a default can put an unavailable name in a manifest, folder and release before the author learns of the conflict.
Where a Space and registry share an origin, `/account/orgs` can open the Space account or send authors through package management before they reach the registry account.

## Decision

Use one list of authorized namespaces from the registry account selected under [DR-216](216-registry-and-space-accounts-stay-apart.md) for both personal and organization names.
Suggest every name in a successful reply and no others.
Preserve a manual entry and otherwise use the package’s explicit Org if it differs from `local`.
Only when neither applies, default the Org field to the first name in sorted order or leave it empty if the list is empty or unavailable.
On a registry or account change, refresh suggestions and defaults and ignore late replies for the old selection.
Never rename an existing package, manifest, folder or released identity automatically.

Check the org against the registry’s current list on each signed-in preview and each upload.
Only a listed `name` counts, regardless of provider or namespace path.
Distinguish a denial, including an empty list, from an unreadable answer or an expired or revoked grant.
Refuse the signed-in preview or upload in all three cases.
The registry has final say even after a successful check.

Allow authoring without a publishing Org or a registry grant.
A one-shot compile also needs no grant.
Offline `spex export` requires `<org>/<pkg>` but no grant.
Without sign-in, allow a local preview but refuse an upload.
Mark rights as unchecked on export and on a signed-out preview.
When giving guidance on claiming a name, direct authors to `<origin>/account/orgs?scope=registry` at the selected registry.
Give that guidance on successful export and when the requested org is absent from the registry’s list.

## Consequences

Authors can prepare a package offline and check its name before release.
A successful preview gives no right to a later upload.
