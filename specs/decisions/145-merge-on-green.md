<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-145: Merge on Green

## Status

Accepted (2026-10-23); revised (2026-12-22).
Amended by [DR-199](199-release-gated-full-validation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-264](264-checks-for-skills-and-documentation.md).

## Context

A broken `main` can turn every open pull request red.
When several branches land together, requiring each to catch up with every merge can keep invalidating successful checks.
Running superseded heads delays the result that matters.

## Decision

- Require signed commits and protect `main` with the CI `checks` result ([DR-199](199-release-gated-full-validation.md)) and an independent `artifact-policy` result on the pull request head.
- Request auto-merge when ready. Create the merge commit as soon as both checks pass, even if `main` has advanced. Resolve conflicts on the branch and check the new head.
- Where branch protection is unavailable, `npm run merge-on-green` waits for the latest results on that head and rechecks the pull request text before merging.
- Allow AI attribution footers in a pull request description. The description enters no commit or release, and agent tools add such a footer on every edit, so rejecting it blocks merges without protecting history. Titles, which become merge commit messages, and the rest of the description keep the release notes' rules.
- Run CI once per pull request head. A new head cancels its predecessor's run alone. Check introduced commits and current pull request text separately so metadata edits leave CI running.
- Keep a base branch while any pull request targets it. Deleting it can close the dependent pull requests.
- Before pushing, check for conflict markers, lint the specs, build the package, run the script tests or check the guards according to [DR-264](264-checks-for-skills-and-documentation.md) and type-check the browser tests.
- Keep suites deterministic across platforms and load. Compare listings in a defined order, wait for events without assuming timing, check where tool calls go without counting them, and keep a scripted fault active through the call under test.
- Offer `npm run test:linux` with CI's Node and Git versions to reproduce platform differences before pushing.

## Consequences

The repository operator enables signature enforcement, both required checks and auto-merge.
A fix for a broken `main` passes the same gate as any other change.
