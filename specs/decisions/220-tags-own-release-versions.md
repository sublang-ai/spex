<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-220: A Release Sets Its Version

## Status

Accepted (2026-11-03); revised (2026-12-22).
Amends [DR-199](199-release-gated-full-validation.md).
Amended by [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

Requiring a source version bump and a dated changelog heading for each release would force a pull request just to publish already reviewed code.
Validation and packaging need the same version even when the checkout carries a development version.

## Decision

Take the CLI version from the person who starts the release, stable or a numbered beta, and refuse one that already has a tag, a GitHub release or an npm version.
Before installation, prepare only the root manifest and its lockfile entry with it.
Never commit or push the generated metadata.
Create the version's tag ([DR-056](056-release-naming.md)) as a result of the release, once its full checks have passed ([DR-199](199-release-gated-full-validation.md)).
Generate notes when the exact version has no release text, counting from the preceding published stable release for a stable version so intervening beta changes are included.

## Consequences

A maintainer can release a commit on `main` regardless of its merge parents and reproduce the release version from a fresh checkout.
A tag created this way names a commit that passed every check.
A version that is partly published cannot be started again, so a partial publication requires investigation.
