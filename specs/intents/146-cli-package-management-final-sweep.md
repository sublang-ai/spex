<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-146: CLI package management for 8.0.1

## Status

Planned (2026-12-20).
The decision in `ff7d345b` and its review fix in `d0b79a6d` are on `cli-package-fixes-8-0-1`.
Implementation, independent review of the complete change and delivery remain pending.

## Intent

Resolve the 54 findings in `../.spex-rsi/e2e/findings-final-spex.md` with the smallest compatible changes to the CLI, shared package manager and documentation.
Keep the patch compatible with the executable, exported library and package formats in [DR-266](../decisions/266-spec-package-format-3.md).
Preserve unrelated work and leave the registry implementation, releases and tags alone.

## Deliverables

- [ ] Baseline evidence for every finding and subcase, identifying what pull requests #505 and #509 fixed or changed (task 1).
- [ ] The high-severity resolver correction with both graph regressions (task 2).
- [ ] All 17 medium findings accounted for, including install integrity and the upgrade path (tasks 3–10).
- [ ] All 36 low findings accounted for, including fallback, export source selection and recovery advice (tasks 11–25).
- [ ] Final evidence for each disposition, corresponding spec, regression test and affected documentation on the delivery candidate (task 25).

## Tasks

Each numbered task is one commit.
In tasks 2–25, use the baseline to distinguish remaining defects from behavior already corrected or required by design.
Reconcile the affected behavior and verification items before coding against a changed requirement, add or identify an integration regression for each finding, and update affected examples and instructions with the correction ([DR-263](../decisions/263-documentation-follows-the-source.md)).
Exercise the relevant cases and their remedies, mark progress here and record each ID's disposition, correction location or evidence for unchanged behavior, spec item, test, commands and results in the task commit.
Keep a separate disposition for each ID even where one fix covers several reports.

1. [ ] Replay the entire report on unchanged `ce080fb7` in severity order before fixes. Record the result per ID here, including partial changes and differences from the reported `7f4c878a` build. Trace changes to #505 and #509 through their diffs and tests. The reported build already contains #505.

### High

2. [ ] F26 — Eliminate the default search cutoff and prune impossible choices without losing the highest solution or the real conflict. Cover both graphs, all requirers, cycles, version eligibility and the explicit library limit [[environments-5](../packages/environments.md#environments-5)] [[environments-20](../packages/environments.md#environments-20)] [[cli-13](../packages/cli.md#cli-13)].

### Medium

3. [ ] F01, F02, F35 — Check translation structure, item identity and citation targets through export, publication and consumer lint. Handle leading byte order marks in original and translated specs without changing published bytes [[environments-1](../packages/environments.md#environments-1)] [[environments-41](../packages/environments.md#environments-41)].
4. [ ] F17, F27 — Check lock completeness, dependency ranges and parents before replacement. Cover inspection, preservation of installed and placed files, and repair by update [[environments-7](../packages/environments.md#environments-7)] [[environments-64](../packages/environments.md#environments-64)].
5. [ ] F18, F19 — Prevent requests and remedies that point into the managed tree. Diagnose blocked placement paths and restore failed edits without overwriting concurrent changes [[cli-2](../packages/cli.md#cli-2)].
6. [ ] F28, F51 — Report Git commit and version moves and actual skill placements and removals on update, including unchanged versions [[cli-5](../packages/cli.md#cli-5)].
7. [ ] F48, F49 — Allow account commands and registry discovery during a format 1 upgrade while preserving required review of package inputs. Link actionable upgrade guidance [[cli-25](../packages/cli.md#cli-25)] [[environments-80](../packages/environments.md#environments-80)].
8. [ ] F03, F04 — Diagnose malformed skill YAML before asking for descriptions and mismatched manifest identity before derived layout errors [[cli-23](../packages/cli.md#cli-23)] [[cli-9](../packages/cli.md#cli-9)].
9. [ ] F50 — Explain what the saved requirement permits in update, list and the package guide. Exercise both zero-major caret boundaries and the command to change the request [[environments-4](../packages/environments.md#environments-4)].
10. [ ] F43, F46, F47 — Verify the README and package and upgrade guides against the published compatible CLI and actual registry formats. Cover discovery, migration, republication and the limits of sharing a project across client versions [[documentation-5](../packages/documentation.md#documentation-5)].

### Low

11. [ ] F08, F06, F12 — Apply [DR-174](../decisions/174-what-a-package-provides-is-placed.md) to equivalent and competing sources, explicit placements and repeated skill folders. Check marker removal and unchanged inputs on refusal [[cli-26](../packages/cli.md#cli-26)].
12. [ ] F16, F07, F11, F37 — Address missing skill descriptions, Markdown in inferred descriptions, basename advice and translation ID differences on refresh [[cli-23](../packages/cli.md#cli-23)].
13. [ ] F30 — Report skipped releases on dependency-only index `404 not_found` and verify the exact add offered after bare add fails. Keep `403 forbidden` terminal, even with a usable older release ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [[cli-13](../packages/cli.md#cli-13)]).
14. [ ] F29, F31 — Show conflict origins and requiring chains, point to the correct request or folder and test suggestions against the requested line, prereleases and the complete graph [[cli-18](../packages/cli.md#cli-18)].
15. [ ] F09, F10, F15 — Compare publication preview and upload for YAML tags, version length, build metadata and unavailable dependencies. Explain exact matching and what citations imply without inferring dependencies [[cli-9](../packages/cli.md#cli-9)] [[environments-42](../packages/environments.md#environments-42)].
16. [ ] F13, F14, F54 — Clarify publication source selection, empty folders, path requests, mistaken arguments and how to raise a version after refresh or a duplicate refusal [[cli-9](../packages/cli.md#cli-9)].
17. [ ] F20, F21, F53 — Identify the colliding alias and show how to take a waiting spec while preserving local edits [[cli-6](../packages/cli.md#cli-6)].
18. [ ] F23, F57 — Report actual repairs and placements in add, install and list, including the first placement after scaffolding [[environments-92](../packages/environments.md#environments-92)].
19. [ ] F24, F33, F52 — Explain downgrades, yanked replacements and incidental moves across commands. Distinguish newly locked packages from edits to requests [[cli-5](../packages/cli.md#cli-5)].
20. [ ] F25, F32, F34 — Correct guidance for the project root, a leading `@`, dependency-only removal and a package argument to update [[cli-13](../packages/cli.md#cli-13)].
21. [ ] F22, F36 — Check the upgrade advice against actual selections, aliases and sources. Replace placeholders and jargon and show when to migrate a path source [[cli-25](../packages/cli.md#cli-25)].
22. [ ] F38, F42 — Diagnose unreadable requests, locks and migration inputs by path. Prevent a directory named `spex.yaml` from silently selecting a parent project [[cli-1](../packages/cli.md#cli-1)].
23. [ ] F39, F40 — Cover missing, empty and invalid migration arguments, displayed destinations and the treatment of manifest comments [[cli-24](../packages/cli.md#cli-24)].
24. [ ] F58, F61 — Distinguish unexpected server replies from connection failures and local sign-out from confirmed remote revocation [[cli-11](../packages/cli.md#cli-11)] [[cli-13](../packages/cli.md#cli-13)].
25. [ ] F56 — Correct the misplaced beta note, reconcile the changelog and guides with the patch, and complete the verification below. Account for all 54 IDs and subcases, including the baseline differences, in the final report.

## Verification

Read the report and `../.spex-rsi/e2e/RECIPE.md` in place.
Treat the entire supplied E2E tree as read-only.
Use `export SPEX_HOME="$(mktemp -d)"` and separate fresh project, cookie and fixture directories outside the checkout and E2E tree.
Never use the real `~/.spex` or the harness's homes, work folders or reset scripts.
Use the running registry at `http://127.0.0.1:8799`, fresh package names and the recipe's sign-in flow with scratch paths.
Set the consumer project's registry before any network command and keep service failure fixtures local.
Remove each scratch clone under `/private/tmp` as soon as its checks finish and clean up the other scratch directories.

Run `npm run build` on the isolated baseline and on the candidate.
Use `node <absolute-build-path>/dist/cli.js` for the report's `spex` commands.
Replay the reported cases in severity order, recording revision, exit status, stdout, stderr and relevant before and after files.
Follow suggested remedies, check refusals preserve the affected state and compare documentation procedures with the same revision [[documentation-5](../packages/documentation.md#documentation-5)].
Match every ID and subcase to baseline evidence, its task's disposition and passing regression evidence.
Reuse results only while both the check and its inputs match.

Run `spex lint` after spec edits, `npm run test:affected` on the built candidate [[release-43](../packages/release.md#release-43)] and `npm run prepush` before pushing [[release-35](../packages/release.md#release-35)].
Do not run the full suite locally.
Record the tested revision and results, rerunning checks affected by any later correction.

### Review and delivery after implementation

Require clean independent review of the full diff from the merge base with `sublang-ai/spex` main through the candidate and passing evidence for all required checks at the final evaluated revision.
The planned base `ce080fb7` already includes the branch's starting commit `73c3fae4`.
Include the decision and its review fix in that review and in the single pull request to `main`.
Use signed commits with real versioned model credits [[git-4](../packages/git.md#git-4)] and keep AI footers and session links and IDs out of commits and the pull request [[git-7](../packages/git.md#git-7)].
Report each finding's disposition and the effects of #505 and #509 in the pull request.
Merge when `checks` and `artifact-policy` pass on the reviewed head ([DR-145](../decisions/145-merge-on-green.md)).
These review and delivery milestones remain separate from the numbered tasks.
Do not release or tag.
