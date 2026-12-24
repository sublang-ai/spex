<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-127: A Home Signed In to Several Instances

## Status

Accepted (2026-10-20); revised (2026-12-24).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-168](168-independent-package-registry.md), [DR-216](216-registry-and-space-accounts-stay-apart.md), [DR-272](272-accounts-are-registry-accounts.md).

## Context

One home can list accounts at several Spex Space instances, recorded by the versions that signed in to them.
Two instances can have the same account name or share the Git system behind them.
Even a repository ID can coincide across Git systems.
Neither the name, the ID nor the Git address identifies the instance.

## Decision

Use Spex Space as the product name independent of the domain where an instance runs.
Identify each instance by its canonical origin and keep its entry separate from every other instance’s.
Use repository paths relative to that instance, leaving the backing Git group and service identity out of the person’s keys.
Within a known instance, a remote URL can help match a clone to a repository.
The CLI hides network remotes when displaying Git package sources because an address can hold a credential or name a private host.

At home creation, record the origin from a nonempty `SPEX_HOST_URL` or default to `https://spex.sublang.ai`.
Use the stored origins thereafter because they identify existing connections and placements.
The default instance is the first listed, or the creation origin if the list is empty.

Prefix an instance’s keys with its `@host` folder, appending `_<port>` for a nondefault port and always for HTTP.
The `@` distinguishes the folder from ordinary path segments, and an allowed host contains no `_`.
Since the folder omits the scheme, refuse a home listing two origins with one folder.

Read `home.yaml` in format 2 and in format 3, which adds the Git address an instance reported.
Keep every listed instance as it was read ([DR-272](272-accounts-are-registry-accounts.md)).

## Consequences

Changing the creation setting cannot redirect an existing home.
A listed instance confers no publishing grant ([DR-216](216-registry-and-space-accounts-stay-apart.md)) and cannot substitute a different registry for a locked source ([DR-168](168-independent-package-registry.md)).
