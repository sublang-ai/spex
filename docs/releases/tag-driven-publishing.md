<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Publishing the CLI

A push of a `cli-vX.Y.Z` tag publishes the inspected `@sublang/spex` tarball to npm under `latest`. A numbered `cli-vX.Y.Z-beta.N` publishes under `next` and creates a GitHub prerelease. A manual dispatch of the release workflow validates an unused candidate tag without publishing it.

Prepare the [CLI release checks](../release-smoke.md). The workflow derives the root package and lockfile versions from the tag before running the full CLI matrix. It uses the changelog's exact-version section, or generates notes from published ancestors. Stable CLI notes compare with the previous stable CLI. A GitHub release or npm version already present stops publication.

Publication requires a source commit reachable from protected `main`. The workflow checks its GitHub signature and the exact prepared release notes. Put AI attribution only in commit trailers using the actual model and role. [Git workflow](../../specs/packages/git.md)

A breaking change to the executable or a declared export takes a new major version. Publish its beta first. Adopt the exact registry beta in a pull request in `sublang-ai/spex-ide`, run its full workflow on the final PR head, then merge that adoption. The stable CLI tag must name the same source commit as the tested beta.

To check a version in a temporary checkout, run:

```sh
node scripts/release-version.mjs prepare --tag=cli-vX.Y.Z-beta.N
npm ci
npm run build
```

## GitHub settings

- Require signed commits on repository branches. Require `checks` and `artifact-policy` on `main`, with GitHub Actions as the source for the checks. Leave the up-to-date requirement off.
- Protect stable published tags against updates and deletions, including historical stable tags where applicable. Exclude prerelease tag patterns so they remain repairable when no stable release relies on their source. Keep published npm references intact.
- Apply the same signed-commit, tag and artifact rules in each repository that ships independently. Reuse `scripts/artifact-policy.mjs`, the Artifact Policy workflow and the release preparation step that checks the notes file.

GitHub reruns the artifact check when a pull request title or description changes. The status belongs to the commit and the recheck is asynchronous, so complete metadata edits before requesting auto-merge. The local merge script also reads and checks current text immediately before merging. GitHub can accept another edit between that read and the merge, or after the merge. [Workflow triggers](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), [Ruleset options](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

When GitHub delivers a release publication or edit event to the workflow, the release-text audit reads the current metadata. Run **Artifact Policy** on `main` with the release ID to audit an old release on demand. Publications made with `GITHUB_TOKEN` are covered by the prepublication check because those events do not start another workflow. [Triggering workflows from a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
