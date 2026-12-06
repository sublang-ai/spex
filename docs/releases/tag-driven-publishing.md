<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Publishing the CLI

A push of a `cli-vX.Y.Z` tag publishes the inspected `@sublang/spex` tarball to npm under `latest`. A numbered `cli-vX.Y.Z-beta.N` publishes under `next` and creates a GitHub prerelease. A manual dispatch of the release workflow validates an unused candidate tag without publishing it.

Prepare the [CLI release checks](../release-smoke.md). The workflow derives the root package and lockfile versions from the tag before running the full CLI matrix. It uses the changelog's exact-version section, or generates notes from published ancestors. Stable CLI notes compare with the previous stable CLI. A GitHub release or npm version already present stops publication.

A breaking change to the executable or a declared export takes a new major version. Publish its beta first. Adopt the exact registry beta in a pull request in `sublang-ai/spex-ide`, run its full workflow on the final PR head, then merge that adoption. The stable CLI tag must name the same source commit as the tested beta.

To check a version in a temporary checkout, run:

```sh
node scripts/release-version.mjs prepare --tag=cli-vX.Y.Z-beta.N
npm ci
npm run build
```
