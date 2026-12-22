<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Publishing the CLI

You release a commit on `main` by starting the **Release** workflow by hand.
It builds the package once, runs the [full checks](#full-checks) on it and, only if all of them pass, creates the tag and publishes that same package to npm and GitHub.
Pushing a tag at a commit that contains this workflow starts nothing.
Never push a `cli-v` tag at an older commit: its own workflow still publishes on a pushed tag.

## Before you start

- **Commit:** choose a commit on `main` that contains this workflow and the artifact policy. It needs no version bump, no version-only pull request and no earlier CI run. Bring a fix for an older line through `main` first.
- **Version:** choose `X.Y.Z`, which npm serves as `latest`, or `X.Y.Z-beta.N`, which goes out under `next` as a GitHub prerelease. A breaking change to the executable or a declared export takes a new major version. A beta first is optional, for consumers who want to try the release early. The release does not wait on `sublang-ai/spex-ide` or any other consumer: each adopts the new major on its own schedule.
- **Migration:** run the live migration smoke of the [release checks](../release-smoke.md) and keep its outcome in a sentence.
- **Notes:** write a changelog section for the exact version if you want your own release notes. Without one, the workflow lists the commits since the last published release, for a stable version since the last stable one.

## Start the release

Give the full SHA of the commit, the version and the migration outcome:

```sh
git fetch origin main
gh workflow run release.yml --repo sublang-ai/spex --ref main \
  -f commit="$(git rev-parse origin/main)" \
  -f version=X.Y.Z \
  -f migration="Passed with <agent and model>."
```

The commit has to be the one the run is on, because npm's provenance names that commit as the source.
`--ref main` therefore releases the newest commit of `main`.
For an earlier one, push a branch that points at it, give that branch to `--ref`, and delete the branch once the release is out.

The workflow then takes these steps, each only after the one before has succeeded:

1. Check the request, the commit's signature and the prepared notes. A version that already has a tag, a GitHub release, even a draft, or an npm version is refused.
2. Run the full checks.
3. Create the tag `cli-v<version>` at the commit, with the migration outcome in its message.
4. Publish the checked package to npm.
5. Create the GitHub release with that package attached.

## If a step fails

- **Before the tag:** no tag exists and nothing is published. Fix the cause on `main` and start again with the same version. If the cause was temporary, such as a network error, rerun the failed jobs of the run.
- **Creating the tag:** GitHub may refuse it if the workflow files on `main` have changed since the commit. Nothing is published then. Release a newer commit.
- **After the tag:** rerun the failed jobs. They take the same package and repeat nothing that succeeded. The version cannot be started anew.
- **npm took the package but its step failed:** a rerun fails because npm never takes a version twice. Create the GitHub release by hand for the existing tag, from the artifacts of the run:

  ```sh
  gh run download <run> --repo sublang-ai/spex -n packed-cli -n release-notes
  gh release create cli-vX.Y.Z packed-cli/sublang-spex-X.Y.Z.tgz --repo sublang-ai/spex \
    --verify-tag --title "Spex CLI vX.Y.Z" --notes-file release-notes/release-notes.md
  ```

  For a beta, add `--prerelease`.

## Full checks

The full checks cover everything a pull request checks and everything it skips:

- the CLI suite on Linux and macOS with Node 22 and 24, and on Windows with Node 22, against the packed files
- Skill Atlas in Chromium on Linux and macOS
- on Linux, the script tests, `spex verify --full` on every guard and the [installed smoke](../release-smoke.md)

To run them on a branch without releasing, start the CI workflow by hand:

```sh
gh workflow run ci.yml --repo sublang-ai/spex --ref <branch>
```

It creates no tag and publishes nothing.
A release accepts no such run in place of its own checks.

To build a version in a temporary checkout, run:

```sh
node scripts/release-version.mjs prepare --version=X.Y.Z-beta.N
npm ci
npm run build
```

Keep the changed `package.json` and `package-lock.json` out of your commits.

## GitHub settings

- Require signed commits on repository branches. Once the artifact workflow is on `main` and has reported a status on a PR, require pull requests, `checks` and `artifact-policy` on `main`, with GitHub Actions as the source for the checks. Leave the up-to-date requirement off.
- Set the default merge commit message to the pull request title. Where GitHub permits a customized merge message, apply the same attribution rules to any edits. [Configuring merge commits](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/configuring-commit-merging-for-pull-requests)
- Keep the workflow file name `release.yml`: npm's trusted publisher is bound to it.
- Protect stable published tags against updates and deletions, including historical stable tags where applicable. Leave their creation open, because the release workflow creates them. Exclude prerelease tag patterns so they remain repairable when no stable release relies on their source. Keep published npm references intact.
- Apply the same signed-commit, tag and artifact rules in each repository that ships independently. Reuse `scripts/artifact-policy.mjs` in the existing trusted policy and release workflows where possible. Keep a single artifact gate per repository.

GitHub reruns the artifact check when a pull request title or description changes. Open pull requests into `main` sharing a head SHA share a status, so the check reads all their titles and descriptions. If a failing sibling is closed, rerun the check on the remaining PR. Complete metadata edits before requesting auto-merge because the recheck is asynchronous. The local merge script also reads and checks current text immediately before merging. GitHub can accept another edit between that read and the merge, or after the merge. [Workflow triggers](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), [Ruleset options](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

When GitHub delivers a release publication or edit event to the workflow, the release-text audit reads the current metadata. Run **Artifact Policy** on `main` with the release ID to audit an old release on demand. Publications made with `GITHUB_TOKEN` are covered by the prepublication check because those events do not start another workflow. [Triggering workflows from a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)

## Local commit-message check

For branches pushed before opening a PR, call the same checker from the repository's existing `commit-msg` hook or add it to a local hook. The hook checks the message on the machine creating the commit, while GitHub's signature rule covers branch pushes and the artifact status checks pull request admission. GitHub-created merge commits use the merge settings above.

```sh
#!/bin/sh
exec node "$(git rev-parse --show-toplevel)/scripts/artifact-policy.mjs" commit-message "$1"
```
