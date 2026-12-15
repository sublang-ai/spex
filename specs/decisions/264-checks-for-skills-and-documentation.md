<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-264: Checks for Skills and Documentation

## Status

Accepted (2026-12-15).
Amends [DR-145](145-merge-on-green.md), [DR-199](199-release-gated-full-validation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md).

## Context

Skill authors need feedback on versions, translations and what Skill Atlas displays.
Running the CLI suite and verifying every guard delays that feedback.
Some Markdown files supply scaffold fixtures or guard inputs, so the file extension alone cannot decide which checks to run.

## Decision

Keep `checks` and `artifact-policy` required on every pull request to `main`.
Select work within CI so that even a documentation change gets a `checks` result.
Use the same narrow list of paths before a push and in CI [[release-63](../packages/release.md#release-63)].
Require a complete comparison and use the standard checks whenever the scope is uncertain.

For eligible changes run the build, spec lint and script tests, including the skill checks ([DR-249](249-a-skills-version-rises-with-its-content.md)), without repository guard verification.
In CI also exercise Skill Atlas in Chromium and omit the CLI suite for those pull requests.
For other pull requests run the two suites in parallel.
Keep manual and release validation independent of changed paths.

## Consequences

A new dependency on an eligible file in a guard or CLI test calls for reviewing the list.
Parallel verification costs an additional runner on ordinary pull requests.
