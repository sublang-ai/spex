<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-120: The Instance Is the Space

## Status

Accepted (2026-10-12) on the owner's correction.
Amended by [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-150](150-spex-space-product-and-destination.md), [DR-172](172-surfaces-a-fresh-user-reads.md).

## Context

- A Space deployment, an **instance**, keeps everything its people make inside one group of its own, its container, on the Git system behind it, run by a service identity of its own; that system is its storage [[1]].
- An unreleased first draft of this record modelled the instance's own group in the client — its path in every key, its owner named in guidance — and so built the storage into the person's model.
- The owner's correction: a person sees the instance alone, by its URL; the Git system's top-level group is storage.
- The instance answers every repository path relative to its root, leaves its service identity out of every answer, and answers no page URL [[1]].

## Decision

Identify a Space by its origin. A registry and a Space have separate purposes and credentials even when their origins match.

## Consequences

- The stand-in host keeps no group of its own, answers paths in the instance, and hides a scripted service identity.

## References

[1]: https://github.com/sublang-ai/spex-pub/blob/main/specs/packages/host.md "spex.pub host package"
