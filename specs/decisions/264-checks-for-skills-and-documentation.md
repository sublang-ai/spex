<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-264: Checks for Skills and Documentation

## Status

Accepted (2026-12-15); revised (2026-12-22).
Amends [DR-145](145-merge-on-green.md), [DR-252](252-a-guard-is-kept-beside-the-code.md).

## Context

Skill authors need feedback on versions, translations and what Skill Atlas displays.
Verifying every guard before each push delays that feedback.
Some Markdown files supply scaffold fixtures or guard inputs, so the file extension alone cannot decide which checks to run.

## Decision

Before a push, reduce the checks only for a narrow list of skill and documentation paths [[release-63](../packages/release.md#release-63)].
Require a complete comparison and use the standard checks whenever the scope is uncertain.
For eligible changes run the script tests, including the skill checks ([DR-249](249-a-skills-version-rises-with-its-content.md)), in place of the repository's guards.
Do not reduce the checks this way in CI, where every pull request runs the CLI tests and the guards whose code it affects, and a release runs everything ([DR-199](199-release-gated-full-validation.md)).

## Consequences

A new dependency on an eligible file in a guard calls for reviewing the list.
