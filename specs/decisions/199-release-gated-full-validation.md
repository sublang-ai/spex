<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-199: Full Validation Gates Publication

## Status

Accepted (2026-11-02); revised (2026-12-22).
Amends [DR-145](145-merge-on-green.md).
Amended by [DR-220](220-tags-own-release-versions.md), [DR-228](228-ci-keeps-its-downloads.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

Running the whole CLI suite on a pull request takes over half an hour, most of it in the guard tool's own integration tests, yet cannot establish that the package works on every supported platform.
A release has to check that anyway.
Where pushing a tag starts the release, a failed check leaves the tag behind, so finding out first takes a trial tag and a second full run.
Tests in a checkout can miss files omitted from a package, and a scripted test cannot show whether an agent can follow a migration prompt.

## Decision

### Pull requests

On every pull request to `main` run only the build, the spec lint, the script tests, the CLI tests and each guard whose scope of code the change affects ([DR-265](265-checks-follow-what-a-change-can-affect.md)).
Run the guard tool's own integration tests only when the change reaches that tool [[release-43](../packages/release.md#release-43)].
Keep the skill checks among the script tests because merging ships the skills ([DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md)) and only a comparison with `main` shows that a changed skill's version rose ([DR-249](249-a-skills-version-rises-with-its-content.md)).
Report them as the one `checks` result of the merge gate ([DR-145](145-merge-on-green.md)).
Leave the full verification of every guard, the other platforms and everything else to the full checks.

### Full checks

Define the full checks once, covering everything a pull request skips and everything it runs.
Build and pack the package once and check the commit and that package on every supported platform.
Run them for a release, or on a branch when a maintainer asks, which publishes nothing.
Neither a push to `main` nor a schedule runs them.

### Releases

A maintainer starts a release by hand for a commit on `main` and a version ([DR-220](220-tags-own-release-versions.md)); nothing else starts one.
Require the commit to be the one the run itself is on, because npm's provenance names that commit as the source.
Only after every full check has passed, create the tag, then publish the package that was checked to npm and GitHub.
Create the tag first because it claims the version and can be removed, while npm never takes a version twice.
Accept no earlier run in place of the release's own checks.

Exercise fresh installs and upgrades through the packed CLI installed in an isolated prefix.
Before starting a release, have a real coding agent migrate a legacy project using the installed CLI's prompt ([DR-022](022-prompt-based-migration.md)).
Give the outcome when starting the release, which records it with the tag.

## Consequences

- A regression that these checks do not reach, such as one on another platform, can reach `main` unless the author's local checks find it, but it cannot be published.
- A failed check leaves no tag and nothing published, so the same version can be released once `main` is repaired.
- A publication step that fails after the checks can be run again with the same package. If npm accepted the package while the step reported a failure, a person has to finish the release.
- GitHub may refuse to let the workflow tag a commit if the workflow files on `main` have changed since. Nothing is published then, and a newer commit can be released.
- A commit from before this decision keeps its own release workflow, so a `cli-v` tag pushed there still starts a release.
