<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-263: Documentation Follows the Source

## Status

Accepted (2026-12-15).

## Context

A developer reading `main` can install a published CLI that predates the features in the guide.
Describing only what both versions support can hide a guarantee that the code in the checkout enforces.

## Decision

Keep user documentation with the behavior it describes.
Documentation on `main` describes `main`, and each release tag preserves the documentation for that release.
Update affected instructions and examples in the same pull request as the behavior change.
Review them against that revision before merging.

When a documented workflow needs unreleased behavior, put a short notice at its entry point with a way to run a matching build.
Keep migration advice in the upgrade guide.

## Consequences

Readers can follow one version of a workflow from setup through its expected result.
Reviewers check the installation path as well as the feature.
A release can make a temporary notice obsolete even when the feature itself stays the same.
