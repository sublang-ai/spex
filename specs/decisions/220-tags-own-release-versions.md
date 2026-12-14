<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-220: Tags Own Release Versions

## Status

Accepted (2026-11-03); revised (2026-12-14).
Amends [DR-199](199-release-gated-full-validation.md).
Amended by [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

Requiring a source version bump and a dated changelog heading for each release would force a pull request just to publish already reviewed code.
Validation and packaging need the same version even when the checkout carries a development version.

## Decision

Derive the CLI version from an unused stable or numbered beta tag ([DR-056](056-release-naming.md), [DR-255](255-two-repositories-spex-and-spex-ide.md)).
Before installation, prepare only the root manifest and its lockfile entry identically for validation and packaging.
Never commit or push the generated metadata.
Publish the exact archive checked for that tag.
A branch dispatch uses a local candidate tag and retains the checked artifacts without publishing.
Generate notes when the exact version has no release text, counting from the preceding published stable release for a stable tag so intervening beta changes are included.

## Consequences

A maintainer can choose an eligible pushed revision regardless of its merge parents and reproduce the release version from a fresh checkout.
An existing release or npm version blocks publication, so a partial publication requires investigation.
