<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-150: Spex Space Product and Destination

## Status

Accepted (2026-10-25) on the owner's naming direction.
Amends [DR-120](120-the-instance-is-the-space.md), [DR-127](127-a-home-signed-in-to-several-instances.md).

## Context

The public server product needs a name independent of its domain.
Its IDE destination covers sign-in, personal projects and synchronization.
An existing home's origin is part of the identity of its connections and stored placements.

## Decision

Use https://spex.sublang.ai as the default origin when creating the home, overridable at that moment by SPEX_HOST_URL. Stored origins govern later access.

## Consequences

The product name remains stable when hosting changes.
Space names the destination without conflating it with a deployment.
Existing installations are not silently redirected or migrated by a branding update.
