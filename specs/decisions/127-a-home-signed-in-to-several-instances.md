<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-127: A Home Signed In to Several Instances

## Status

Accepted (2026-10-20); revised (2026-12-14).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-168](168-independent-package-registry.md), [DR-216](216-registry-and-space-accounts-stay-apart.md).

## Context

One home can hold accounts at several Spex Space instances.
Two instances can have the same account name or share the Git system behind them.
Even a repository ID can coincide across Git systems.
Neither the name, the ID nor the Git address identifies the instance.

## Decision

Use Spex Space as the product name independent of the domain where an instance runs.
Identify each instance by its canonical origin and keep its account and credentials separate from every other instance’s.
Use repository paths relative to that instance, leaving the backing Git group and service identity out of the person’s keys.
Within a known instance, a remote URL can help match a clone to a repository.
The CLI hides network remotes when displaying Git package sources because it cannot tell which ones reveal a Space’s storage.

At home creation, record the origin from a nonempty `SPEX_HOST_URL` or default to `https://spex.sublang.ai`.
Use the stored origins thereafter because they identify existing connections and placements.
The default instance is the first listed, or the creation origin if the list is empty.

Prefix an instance’s keys with its `@host` folder, appending `_<port>` for a nondefault port and always for HTTP.
The `@` distinguishes the folder from ordinary path segments, and an allowed host contains no `_`.
Since the folder omits the scheme, refuse a new origin whose folder matches a listed instance’s.

While the home retains an entry for an origin, it admits a Space sign-in there only for the recorded account ID, even after sign-out.
Refuse to forget an instance while it is signed in.
Keep the last Git address the Space reported, including its base path but without credentials, query or fragment, across sign-out and sign-in.
Advance `home.yaml` to format 3 on first saving that address.
Keep `signedOut` a boolean so readers that validate that field can still read the retained account.

## Consequences

Changing the creation setting cannot redirect an existing home.
A Space sign-in confers no publishing grant ([DR-216](216-registry-and-space-accounts-stay-apart.md)) and cannot substitute a different registry for a locked source ([DR-168](168-independent-package-registry.md)).
