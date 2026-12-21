<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Publishing the CLI

A push of a `cli-vX.Y.Z` tag publishes the inspected `@sublang/spex` tarball to npm under `latest`. A numbered `cli-vX.Y.Z-beta.N` publishes under `next` and creates a GitHub prerelease. A manual dispatch of the release workflow validates an unused candidate tag without publishing it.

Prepare the [CLI release checks](../release-smoke.md). The workflow derives the root package and lockfile versions from the tag before running the full CLI matrix. It uses the changelog's exact-version section, or generates notes from published ancestors. Stable CLI notes compare with the previous stable CLI. A GitHub release or npm version already present stops publication.

Select a source commit reachable from protected `main` that already contains the artifact gate. A tag on an older revision runs the workflow from that revision and can miss the gate. Bring old-line fixes through protected history with the gate before tagging a new public release. The workflow checks the source signature and the exact prepared notes. Put AI attribution only in commit trailers using the actual model and role. [Git workflow](../../specs/packages/git.md), [Workflow triggers](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)

A breaking change to the executable or a declared export takes a new major version. A beta first is optional, for consumers who want to try the release early. The stable tag can name any commit on `main`; the release's full validation checks that exact tree. The release does not wait on `sublang-ai/spex-ide` or any other consumer: each adopts the new major on its own schedule.

To check a version in a temporary checkout, run:

```sh
node scripts/release-version.mjs prepare --tag=cli-vX.Y.Z-beta.N
npm ci
npm run build
```

## GitHub settings

- Require signed commits on repository branches. Once the artifact workflow is on `main` and has reported a status on a PR, require pull requests, `checks` and `artifact-policy` on `main`, with GitHub Actions as the source for the checks. Leave the up-to-date requirement off.
- Set the default merge commit message to the pull request title. Where GitHub permits a customized merge message, apply the same attribution rules to any edits. [Configuring merge commits](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/configuring-commit-merging-for-pull-requests)
- Protect stable published tags against updates and deletions, including historical stable tags where applicable. Exclude prerelease tag patterns so they remain repairable when no stable release relies on their source. Keep published npm references intact.
- Apply the same signed-commit, tag and artifact rules in each repository that ships independently. Reuse `scripts/artifact-policy.mjs` in the existing trusted policy and release workflows where possible. Keep a single artifact gate per repository.

GitHub reruns the artifact check when a pull request title or description changes. Open pull requests into `main` sharing a head SHA share a status, so the check reads all their titles and descriptions. If a failing sibling is closed, rerun the check on the remaining PR. Complete metadata edits before requesting auto-merge because the recheck is asynchronous. The local merge script also reads and checks current text immediately before merging. GitHub can accept another edit between that read and the merge, or after the merge. [Workflow triggers](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), [Ruleset options](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

When GitHub delivers a release publication or edit event to the workflow, the release-text audit reads the current metadata. Run **Artifact Policy** on `main` with the release ID to audit an old release on demand. Publications made with `GITHUB_TOKEN` are covered by the prepublication check because those events do not start another workflow. [Triggering workflows from a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)

## Local commit-message check

For branches pushed before opening a PR, call the same checker from the repository's existing `commit-msg` hook or add it to a local hook. The hook checks the message on the machine creating the commit, while GitHub's signature rule covers branch pushes and the artifact status checks pull request admission. GitHub-created merge commits use the merge settings above.

```sh
#!/bin/sh
exec node "$(git rev-parse --show-toplevel)/scripts/artifact-policy.mjs" commit-message "$1"
```
