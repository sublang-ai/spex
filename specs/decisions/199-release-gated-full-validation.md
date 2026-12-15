<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-199: Full Validation Gates Publication

## Status

Accepted (2026-11-02); revised (2026-12-14).
Amends [DR-145](145-merge-on-green.md).
Amended by [DR-220](220-tags-own-release-versions.md), [DR-228](228-ci-keeps-its-downloads.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md), [DR-264](264-checks-for-skills-and-documentation.md).

## Context

The CLI is one package and even Markdown can be test input, as in scaffold fixtures.
Running the whole platform matrix on every change delays merges, yet a passing pull request cannot establish that the tree prepared for publication works on every supported platform.
Tests in a checkout can miss files omitted from a package, and a scripted test cannot show whether an agent can follow a migration prompt.

## Decision

On every pull request to `main`, build the package, lint its specs and run the checks selected under [DR-264](264-checks-for-skills-and-documentation.md).
Report one `checks` result to the merge gate ([DR-145](145-merge-on-green.md)), successful only if selection and every selected job succeed.

Reserve the full platform matrix for publication and explicit requests.
Neither a push to `main` nor a schedule triggers validation.
Publication depends directly on a fresh full run across the supported platforms and Node versions on the exact tagged tree prepared for release ([DR-220](220-tags-own-release-versions.md)).

For stable and beta releases, exercise fresh installs and upgrades through the packed CLI installed in an isolated prefix.
Separately, have a real coding agent migrate a legacy project using the installed CLI's prompt ([DR-022](022-prompt-based-migration.md)) and record the outcome with the tag.

## Consequences

Platform regressions can reach `main` but block publication.
The installed CLI can be tested without disturbing the developer's working tree.
