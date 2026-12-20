<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-145: CLI package management, batch B

## Status

In progress (2026-12-19).

## Intent

Make the Spex CLI's package messages and reports accurate and give readers a next step that works.
Cover all 25 findings in `../.spex-rsi/e2e/findings-spex-B.md` and the two follow-ups from review of pull request #505.
Use the smallest correction for each defect, with no redesign or new option.
Retain behavior required by design and explain each such case in the report.

## Deliverables

- [ ] Evidence for all 25 findings on the unchanged batch A revision, identifying cases already fixed or changed (task 1).
- [ ] Actionable YAML, request, manifest, export and publication diagnostics (tasks 2–8).
- [ ] Usable migration reports, command suggestions and version advice, including R1 (tasks 9–12).
- [ ] Accurate removal, placement, link and account messages (tasks 13–16).
- [ ] The guide and changelog corrections from R3 and a verified disposition for every finding and follow-up (task 17).

## Tasks

Each task is one commit.
For each defect, reconcile the affected behavior and verification items before changing the code, add a regression test and update affected instructions in the same task [[documentation-2](../packages/documentation.md#documentation-2)].
Check each message against [[cli-13](../packages/cli.md#cli-13)].
Change the usage block only if a finding requires it, together with its verbatim test [[cli-21](../packages/cli.md#cli-21)] [[cli-15](../packages/cli.md#cli-15)].
Record by ID the correction's location, spec item and test, or evidence that the behavior already holds or is intentional, with the commands and results in the task commit.

1. [ ] Replay every finding and subcase before any fixes on `2f3e3561a334d8167aa65c5ddc0002eb67feb1e7`. Record the baseline here by ID, including partial fixes, differences from the report and intermittent results.
2. [ ] E26, E42, E65 — Give one useful YAML diagnosis with file and location or repeated key across export, publish, migration, requests and locks. Check the denied write separately for a temporary path or runtime text [[cli-18](../packages/cli.md#cli-18)].
3. [ ] E41, E66 — Distinguish unreadable input from invalid requests. Show what to write for an empty file, absent or quoted format, missing or empty packages, scalar request, trailing registry slash and malformed language. Keep the request rules [[environments-2](../packages/environments.md#environments-2)].
4. [ ] E27, E50 — Distinguish a missing manifest, absent `format`, quoted `"3"`, formats 1 and 4, and missing or numeric `version` such as `1.0`. Identify invalid translation tags, duplicates and reuse of the original language separately [[environments-1](../packages/environments.md#environments-1)].
5. [ ] E22, E23 — Name the original spec on first export, report each problem once and expose structural errors even without a description. Exercise malformed, empty and binary inputs before any write [[cli-23](../packages/cli.md#cli-23)].
6. [ ] E29, E30 — Explain a retained language on refresh [[cli-23](../packages/cli.md#cli-23)]. Cover invalid versus absent skill names, an empty precreated destination, manual playbook and applet entry, valid `main` paths and retired dependency `mode` without internal record numbers [[environments-1](../packages/environments.md#environments-1)].
7. [ ] E20, E21 — Distinguish a missing requested path from a missing default folder [[cli-9](../packages/cli.md#cli-9)]. Give a working identity correction on export and publish, accounting for the folder's location [[environments-74](../packages/environments.md#environments-74)].
8. [ ] E19 — Show file sizes and totals. Explain that preview covers local validation and the existing rights check [[cli-9](../packages/cli.md#cli-9)], leaving registry limits and duplicate-version checks to upload. Preserve registry error codes, give the archive limit when known and cover early 413 responses without masking malformed replies [[environments-89](../packages/environments.md#environments-89)].
9. [ ] E43 — Keep the migration refusals for formats 3 and 1 and file inputs. Name the supplied path and actual cause without secondary layout errors or a partial destination [[cli-24](../packages/cli.md#cli-24)].
10. [ ] E44 — Keep every path mapping and make removed metadata readable [[environments-79](../packages/environments.md#environments-79)]. Send warnings to stderr and explain review, replacement or path change and republication at a new version. Correct the sibling-copy publish advice and use a destination outside package discovery in `docs/upgrading.md` [[documentation-4](../packages/documentation.md#documentation-4)].
11. [ ] E47 — Suggest the existing command for `instal`, `serach` and `ADD`, and the version flag for `version` and `-v`. Keep unknown inputs as refusals and check supported version forms [[cli-21](../packages/cli.md#cli-21)].
12. [ ] R1 — In `src/commands/versions.ts`, trial-resolve a suggested pin even for the sole request. On failure omit the pin and refer to other requests only when present [[cli-13](../packages/cli.md#cli-13)]. Add one case where the sole request's candidate has an unsatisfiable dependency [[cli-18](../packages/cli.md#cli-18)].
13. [ ] E68, E73 — Distinguish a missing request file, malformed or versioned name and unrequested package for `remove` and `rm` [[cli-3](../packages/cli.md#cli-3)]. Remove the request's own comment, preserve other keys, order and comments and leave `packages: {}` after the last removal [[environments-65](../packages/environments.md#environments-65)].
14. [ ] E63, E71 — Report a deleted or yet-to-be-placed spec, including in a fresh clone, and give the install step after scaffolding [[cli-6](../packages/cli.md#cli-6)] [[environments-64](../packages/environments.md#environments-64)]. Give path repair or removal advice for a missing folder on list and install.
15. [ ] E64, E72 — Name the actual blocking file or provider and give a remedy for blocked placements and waiting links. Distinguish an absent package from an already locked provider on install and list [[cli-6](../packages/cli.md#cli-6)] [[environments-41](../packages/environments.md#environments-41)].
16. [ ] E88, E89 — Retain the explicit registry or Space and origin on retry after denial or expiry [[cli-10](../packages/cli.md#cli-10)]. Clarify logout for an unknown Space versus a known signed-out account and compare registry logout [[cli-11](../packages/cli.md#cli-11)]. Preserve separate grants and service display names [[cli-22](../packages/cli.md#cli-22)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).
17. [ ] R3 — Qualify the unavailable-language warning in `docs/packages.md` so `add` covers the named package [[cli-2](../packages/cli.md#cli-2)] and `update` retains its scope [[cli-5](../packages/cli.md#cli-5)]. Add one Unreleased line in `CHANGELOG.md` describing the additive fields, checking the optionality of `SpecPlacement.choice` and `ExportReport.changed` against the exported types. Verify the entire candidate and record all dispositions here.

## Verification

Use `../.spex-rsi/e2e/RECIPE.md` and the findings in place, read-only.
Before checks, set `export SPEX_HOME="$(mktemp -d)"` and create separate scratch projects and cookie storage outside the checkout and the harness.
Never use the real `~/.spex`, the recipe's homes or work folders, or scripts that write there.
Use the running registry at `http://127.0.0.1:8799`, the recipe's sign-in flow and equivalent fixtures with fresh names.
Point consumer requests at loopback before network operations.

Run `npm run build` at the baseline and candidate revisions and use Node with the absolute path to that build's `dist/cli.js` for the report's `spex`.
Replay the report procedures on both builds with fresh fixtures, capturing exit status, stdout, stderr and relevant file changes.
Compare each result with the tasks above, follow the corrected advice and check that refusals preserve the affected files.

- Compare preview and upload for excess entries, compressed and expanded size, Markdown size and a duplicate publication. Exercise a valid early 413 response and a malformed reply separately in integration tests.
- Check write denial without elevated file permissions. Compare removals with one and two commented requests. Follow scaffold through install and check deleted, blocked and missing-folder cases.
- Inspect the migration source and destination, both streams and every mapping. Run bare and named publication previews with the old sibling example, then follow the corrected guide through review and replacement.
- Deny a device code at an explicit target different from the project default. Exercise expiry for both purposes with a controlled service fixture. Compare logout and `whoami` in fresh and previously signed-in homes.
- Check that the failing sole-request trial offers no unusable pin or reference to other requests. Compare the guide with `add` and `update` when two packages lack the preferred language, and verify the changelog against the build [[documentation-5](../packages/documentation.md#documentation-5)].

Run `spex lint` with the checkout's CLI after spec edits and `npm run test:affected` on the built candidate, keeping the full suite off the local run.
Commit `c6fee762` removed the `test:affected` script.
Resolve that gap before completing task 17 and record the actual command and result.
Run `npm run prepush` before pushing [[release-35](../packages/release.md#release-35)].

### Delivery

Keep `.gitattributes`, `spex.yaml`, `spex.lock`, `spex-packages/` and ignored workspace files out of every commit.
Make no release, tag or version bump.
Use actual model IDs in commit credits [[git-4](../packages/git.md#git-4)] and keep commits and the pull request free of AI footers and session references.
Deliver one pull request to `sublang-ai/spex` on `main`, reporting the batch A differences and behavior retained by design.
Require clean independent review of the entire change from the merge base with `main` through the candidate, including any authorized work present at branch creation.
Require passing evidence for every requested and recorded check at the final evaluated revision and merge only when `checks` and `artifact-policy` pass on that head ([DR-145](../decisions/145-merge-on-green.md)).
