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
Suggest only names in a successful reply.
Default an untouched Org field to the first in name order and leave it empty without a reply or with an empty list.
On a registry or account change, refresh suggestions and untouched defaults and ignore late replies for the old selection.
Preserve manual entries and never rename an existing package, manifest, folder or released identity automatically.

Check the org against the registry’s current list on each signed-in preview and each upload.
Only a listed `name` counts, regardless of provider or namespace path.
Distinguish a denial, including an empty list, from an unreadable answer or an expired grant.
Refuse the signed-in preview or upload in all three cases.
The registry has final say even after a successful check.

Allow authoring, a one-shot compile and offline export without a grant.
Without sign-in, allow a local preview but refuse an upload.
Mark rights as unchecked on export and on a signed-out preview.
Direct authors to `<origin>/account/orgs?scope=registry` for that registry in authoring, export and publication guidance.

## Consequences

Authors can prepare a package offline and check its name before release.
A successful preview gives no right to a later upload.
