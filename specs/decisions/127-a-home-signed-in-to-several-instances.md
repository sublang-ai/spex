<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-127: A Home Signed In to Several Instances

## Status

Accepted (2026-10-20) on the owner's direction.
Amends [DR-120](120-the-instance-is-the-space.md).
Amended by [DR-150](150-spex-space-product-and-destination.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-168](168-independent-package-registry.md), [DR-216](216-registry-and-space-accounts-stay-apart.md).

## Context

- The owner's direction: a person may hold records at more than one Space instance — the internal and the production instance today, an instance at JiHu GitLab [[1]] tomorrow — and must not need a home per instance.
- A home recorded one instance when it was created and used it alone thereafter; the credential store already kept one app token per instance URL.
- Keys and folders are paths in the instance ([DR-120](120-the-instance-is-the-space.md)). Two instances may both hold an account `acme`, and two instances may wrap one Git system and share its Git origin, as the internal and the production instance do, so that both list the repositories of a person's namespace there under one id, while two Git systems mint ids that collide.
- A clone recorded one remote, `origin`, and one id, and only a clone the host created or joined recorded an id.
- A key segment is spelled as the host spells a path — letters, digits, `.`, `_` and `-` — so `@` begins no segment of a path the host answers; at GitLab it is in no path, name or login either [[2]].
- A DNS host name holds no `_`.
- The core learns an instance's Git origin from a read of it and holds it for the run alone.
- Spex read the host only at sign-in, on Refresh and before a sync (the “The Home and Its Records Repositories” decision), so after a restart on a signed-in home Space read "Not read yet" until the reader pressed Refresh.
- When the host refused the device's token, Spex signed the device out and showed the card of a home never signed in, hiding that the host ended the sign-in and as whom.
- `home.yaml` marks an instance signed out with a boolean that every Spex reading the file validates, so a richer value would make an older Spex refuse the home.

## Decision

Key Space credentials and account metadata by canonical origin. Multiple origins coexist without changing credentials on another origin.

## Consequences

Consumers can use this behavior through the public package.

## References

[1]: https://github.com/sublang-ai/spex-pub/blob/main/specs/decisions/028-a-second-instance-at-jihu-gitlab.md "spex.pub DR-028 (proposed): A Second Instance at JiHu GitLab"
[2]: https://docs.gitlab.com/user/reserved_names/ "GitLab: reserved project and group names — the characters a name, a path and a username may hold"
