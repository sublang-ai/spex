<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-145: CLI package management, batch B

## Status

Implementation complete (2026-12-20).
Independent review and delivery pending.

## Intent

Make the Spex CLI's package messages and reports accurate and give readers a next step that works.
Cover all 25 findings in `../.spex-rsi/e2e/findings-spex-B.md` and the two follow-ups from review of pull request #505.
Use the smallest correction for each defect, with no redesign or new option.
Retain behavior required by design and explain each such case in the report.

## Deliverables

- [x] Evidence for all 25 findings on the unchanged batch A revision, identifying cases already fixed or changed (task 1).
- [x] Actionable YAML, request, manifest, export and publication diagnostics (tasks 2–8).
- [x] Usable migration reports, command suggestions and version advice, including R1 (tasks 9–12).
- [x] Accurate removal, placement, link and account messages (tasks 13–16).
- [x] The guide and changelog corrections from R3 and a verified disposition for every finding and follow-up (task 17).

## Tasks

Each task is one commit.
For each defect, reconcile the affected behavior and verification items before changing the code, add a regression test and update affected instructions in the same task [[documentation-2](../packages/documentation.md#documentation-2)].
Check each message against [[cli-13](../packages/cli.md#cli-13)].
Change the usage block only if a finding requires it, together with its verbatim test [[cli-21](../packages/cli.md#cli-21)] [[cli-15](../packages/cli.md#cli-15)].
Record by ID the correction's location, spec item and test, or evidence that the behavior already holds or is intentional, with the commands and results in the task commit.

1. [x] Replay every finding and subcase before any fixes on `2f3e3561a334d8167aa65c5ddc0002eb67feb1e7`. Record the baseline here by ID, including partial fixes, differences from the report and intermittent results.
2. [x] E26, E42, E65 — Give one useful YAML diagnosis with file and location or repeated key across export, publish, migration, requests and locks. Check the denied write separately for a temporary path or runtime text [[cli-18](../packages/cli.md#cli-18)].
   The shared reader in `src/lib/environment/yaml.ts` located all nine syntax refusals in the replay, including the repeated `license` key [[cli-13](../packages/cli.md#cli-13)].
   Only those nine stderr messages changed across 13 commands. Batch A's denied-write advice still named `spex.yaml` without a temporary path, and the retry succeeded after restoring write access.
3. [x] E41, E66 — Distinguish unreadable input from invalid requests. Show what to write for an empty file, absent or quoted format, missing or empty packages, scalar request, trailing registry slash and malformed language. Keep the request rules [[environments-2](../packages/environments.md#environments-2)].
   All nine reported inputs still refused without writes, and `spex list` accepted all nine corrections [[cli-18](../packages/cli.md#cli-18)].
   The messages retain batch A's scalar version and reserve read errors for unreadable files and broken YAML [[cli-13](../packages/cli.md#cli-13)].
4. [x] E27, E50 — Distinguish a missing manifest, absent `format`, quoted `"3"`, formats 1 and 4, and missing or numeric `version` such as `1.0`. Identify invalid translation tags, duplicates and reuse of the original language separately [[environments-1](../packages/environments.md#environments-1)].
   Export and publication now identify the affected file and preserve the spelling of numeric versions. Quoting `"1.0"` still omits the patch number. A full version and distinct `zh-CN` and `zh-Hans` translations passed preview [[cli-18](../packages/cli.md#cli-18)].
   The inventory test identified both filenames for a case-only duplicate even on a filesystem that folds case [[environments-19](../packages/environments.md#environments-19)].
5. [x] E22, E23 — Name the original spec on first export, report each problem once and expose structural errors even without a description. Exercise malformed, empty and binary inputs before any write [[cli-23](../packages/cli.md#cli-23)].
   First export now names the supplied `--spec` file and reports the bad heading and duplicate ID once each. The three malformed inputs gave the same structural causes with and without `--description`, leaving the project unchanged. A valid spec with an empty Intent exported after the description was supplied [[cli-26](../packages/cli.md#cli-26)].
6. [x] E29, E30 — Explain a retained language on refresh [[cli-23](../packages/cli.md#cli-23)]. Cover invalid versus absent skill names, an empty precreated destination, manual playbook and applet entry, valid `main` paths and retired dependency `mode` without internal record numbers [[environments-1](../packages/environments.md#environments-1)].
   Refresh now reports the original's retained tag or its absence. First export accepts an empty folder, protects existing contents, distinguishes missing and invalid skill names and shows where to add manual entries [[cli-26](../packages/cli.md#cli-26)].
   Export and publication preview show the four `main` forms and how to replace `mode` with a direct requirement [[environments-19](../packages/environments.md#environments-19)] [[cli-18](../packages/cli.md#cli-18)].
7. [x] E20, E21 — Distinguish a missing requested path from a missing default folder [[cli-9](../packages/cli.md#cli-9)]. Give a working identity correction on export and publish, accounting for the folder's location [[environments-74](../packages/environments.md#environments-74)].
   Publication now advises path repair or removal for a missing requested folder. Export explains when that request would select another folder [[cli-23](../packages/cli.md#cli-23)]. Both path repair and removal allowed preview of the export [[cli-16](../packages/cli.md#cli-16)].
   Identity refusals name the fields to correct and offer a folder move or request key change where it would select the release [[cli-13](../packages/cli.md#cli-13)]. Moving the release allowed refresh and preview under the manifest name [[cli-26](../packages/cli.md#cli-26)].
8. [x] E19 — Show file sizes and totals. Explain that preview covers local validation and the existing rights check [[cli-9](../packages/cli.md#cli-9)], leaving registry limits and duplicate-version checks to upload. Preserve registry error codes, give the archive limit when known and cover early 413 responses without masking malformed replies [[environments-89](../packages/environments.md#environments-89)].
   Preview lists captured bytes and the file count before packaging. Its scope and the registry's `artifact_unreadable` and `spec_file_too_large` codes remain intentional [[cli-16](../packages/cli.md#cli-16)].
   The intermittent unreadable 413 recurred on the task 7 build. Upload now requests an uncompressed reply and reports the registry's byte limit when supplied. Malformed replies remain protocol errors [[environments-90](../packages/environments.md#environments-90)] [[cli-18](../packages/cli.md#cli-18)].
9. [x] E43 — Keep the migration refusals for formats 3 and 1 and file inputs. Name the supplied path and actual cause without secondary layout errors or a partial destination [[cli-24](../packages/cli.md#cli-24)].
   Migration now stops at the folder or format issue before checking an inapplicable layout [[environments-85](../packages/environments.md#environments-85)]. The CLI says format 3 needs no migration and directs format 1 and file inputs to a format 2 release folder [[cli-27](../packages/cli.md#cli-27)].
10. [x] E44 — Keep every path mapping and make removed metadata readable [[environments-79](../packages/environments.md#environments-79)]. Send warnings to stderr and explain review, replacement or path change and republication at a new version. Correct the sibling-copy publish advice and use a destination outside package discovery in `docs/upgrading.md` [[documentation-4](../packages/documentation.md#documentation-4)].
   The report keeps unchanged mappings by design and prints removed metadata as block YAML [[cli-24](../packages/cli.md#cli-24)] [[cli-27](../packages/cli.md#cli-27)]. Publication now advises review and replacement when the manifest's name selects a matching format 2 sibling [[cli-13](../packages/cli.md#cli-13)] [[cli-16](../packages/cli.md#cli-16)].
11. [x] E47 — Suggest the existing command for `instal`, `serach` and `ADD`, and the version flag for `version` and `-v`. Keep unknown inputs as refusals and check supported version forms [[cli-21](../packages/cli.md#cli-21)].
   The CLI suggests a single close command or the version flag without executing it [[cli-30](../packages/cli.md#cli-30)]. Ambiguous and unrelated inputs still point to help. The packed checks cover these refusals and both working version flags [[cli-15](../packages/cli.md#cli-15)].
12. [x] R1 — In `src/commands/versions.ts`, trial-resolve a suggested pin even for the sole request. On failure omit the pin and refer to other requests only when present [[cli-13](../packages/cli.md#cli-13)]. Add one case where the sole request's candidate has an unsatisfiable dependency [[cli-18](../packages/cli.md#cli-18)].
   Batch A suggested a release whose dependency was unavailable. Add and update now list that release without recommending it or mentioning other requests. The packed case supplies the missing dependency and follows the resulting pin.
13. [x] E68, E73 — Distinguish a missing request file, malformed or versioned name and unrequested package for `remove` and `rm` [[cli-3](../packages/cli.md#cli-3)]. Remove the request's own comment, preserve other keys, order and comments and leave `packages: {}` after the last removal [[environments-65](../packages/environments.md#environments-65)].
   Both defects remained on batch A. E68 now removes the first request's note with its key and keeps the mapping's own notes through either removal order [[environments-63](../packages/environments.md#environments-63)]. E73 retains the typed command and the list hint for an unrequested package. Both spellings give separate remedies for the other three cases before writing or contacting the registry [[cli-15](../packages/cli.md#cli-15)].
14. [x] E63, E71 — Report a deleted or yet-to-be-placed spec, including in a fresh clone, and give the install step after scaffolding [[cli-6](../packages/cli.md#cli-6)] [[environments-64](../packages/environments.md#environments-64)]. Give path repair or removal advice for a missing folder on list and install.
   Batch A already gave the closing install hint in fresh clones with cold and warm caches. E63 now shows the missing spec there and after deletion, with no language or link claims until placement. List and install distinguish a missing source folder from a missing manifest and give both remedies [[cli-13](../packages/cli.md#cli-13)]. E71 names both steps in the original hint. List shows the spec pending after scaffold and install places it [[cli-15](../packages/cli.md#cli-15)].
15. [x] E64, E72 — Name the actual blocking file or provider and give a remedy for blocked placements and waiting links. Distinguish an absent package from an already locked provider on install and list [[cli-6](../packages/cli.md#cli-6)] [[environments-92](../packages/environments.md#environments-92)].
   Both remained on batch A. E64 keeps add advice for absent packages. For locked ones, install and list explain what keeps the spec out and distinguish a competing request from a dependency. E72 identifies the file occupying the folder path. The packed CLI tests follow both remedies through to the restored link or placed spec [[cli-15](../packages/cli.md#cli-15)].
16. [x] E88, E89 — Retain the explicit registry or Space and origin on retry after denial or expiry [[cli-10](../packages/cli.md#cli-10)]. Clarify logout for an unknown Space versus a known signed-out account and compare registry logout [[cli-11](../packages/cli.md#cli-11)]. Preserve separate grants and service display names [[cli-22](../packages/cli.md#cli-22)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).
   Both remained on batch A. E88 keeps the target and any `--force` on retry. E89 retains the tested refusal for an unlisted Space and explains which address and home to check. A listed Space and a registry already signed out still succeed. The guide explains the different names at one address, and the packed CLI checks both purposes [[cli-17](../packages/cli.md#cli-17)].
17. [x] R3 — Qualify the unavailable-language warning in `docs/packages.md` so `add` covers the named package [[cli-2](../packages/cli.md#cli-2)] and `update` retains its scope [[cli-5](../packages/cli.md#cli-5)]. Add one Unreleased line in `CHANGELOG.md` describing the additive fields, checking the optionality of `SpecPlacement.choice` and `ExportReport.changed` against the exported types. Verify the entire candidate and record all dispositions here.
   With two originals in place, re-adding either package warned for that package alone. Update warned for both. The guide and packed two-package case now agree [[cli-15](../packages/cli.md#cli-15)].
   The built declarations confirm that `SpecPlacement.choice` and `blockedBy` are optional, `pending` is an inspection state and `ExportReport.changed` is a required boolean [[environments-92](../packages/environments.md#environments-92)].

### Task 1 baseline

Built the unchanged batch A revision with Node 25.8.0 and ran Spex 5.0.0 in scratch projects and homes against the local registry.
The completed runs including controls comprise 183 CLI invocations, 80 exiting 0 and 103 exiting 1.
No refusal changed project files.
Batch A corrected parts of E65 and E66, leaving work in every finding.
The extra guidance seen in E44 and E63 predates batch A.
The `npm run test:affected` preflight exited 1 with a missing script on both the baseline and the planning branch.

| ID | Exit | Observation |
| --- | --- | --- |
| E19 | 0, 1 | All signed-in previews listed paths without sizes, totals or upload caveats. Upload caught a duplicate, 3,000 extra files, 25 MiB expanded and a 300 KiB README. Of 15 oversized uploads, 14 gave no figure for the archive limit and one returned an invalid HTTP 503 response. The reported unreadable 413 did not recur. Keep preview scope and registry codes [[cli-9](../packages/cli.md#cli-9)] [[environments-89](../packages/environments.md#environments-89)]. |
| E20 | 1, 0 | Missing requested and default folders both suggested export. Export succeeded but preview failed again until the request pointed to the export. |
| E21 | 1, 0 | Both identity refusals suggested the other name. Publish then found no folder and export asked for a skill or spec. Moving the folder let preview pass. |
| E22 | 1 | First export blamed the absent release and a staged path for the bad heading, repeating the duplicate ID twice. The corrected source exported successfully. |
| E23 | 1 | Malformed, empty and binary specs all prompted for a description. Supplying one exposed the missing sections. |
| E26 | 1 | Both export and publish repeated the YAML parser's sentences for bad indentation and a duplicate license key without locating the error. |
| E27 | 1 | Missing format, quoted `"3"`, 4 and 1 got the same mapping error. Missing and numeric `1.0` versions appeared as `null` and `1`. The missing manifest message named it twice. |
| E29 | 0 | Refresh with `fr` silently kept `en` and changed no file. Description and license flags produced a notice. Keep the original tag [[cli-23](../packages/cli.md#cli-23)]. |
| E30 | 1 | Invalid and missing skill names got the same cause. An empty destination blocked first export. Neither `--playbook` nor `--applet` explained manual entry. Invalid `main` lacked allowed forms and retired `mode` cited an internal decision. |
| E41 | 1 | Parsed requests still read as unreadable. Absent format appeared as `null`, absent packages as a mapping error, quoted format as unsupported, and neither the trailing slash nor `zh_CN` got a correction. Keep the refusals [[environments-2](../packages/environments.md#environments-2)]. |
| E42 | 1 | An open map at list, tab indentation at search and a malformed migration manifest exposed parser wording without line numbers. |
| E43 | 1 | Format 3 drew seven secondary layout errors, format 1 got the awkward format comparison and a file drew both an absolute path and a missing-manifest error. Keep refusal without a destination [[cli-24](../packages/cli.md#cli-24)]. |
| E44 | 0, 1 | Migration kept the source intact and printed all 12 mappings (five unchanged), raw removed metadata and both warnings on stdout without the replacement step. A larger applet printed 4,000 identity rows. Keep the mappings and metadata [[environments-79](../packages/environments.md#environments-79)]. Bare preview listed both siblings and did give the publish syntax. The copy suggested changing identity, while the original correctly advised replacement or a path change. |
| E47 | 1, 0 | All five spellings pointed only to help. Both `-V` and `--version` printed 5.0.0. |
| E50 | 1 | Reusing original `en` and malformed `zh_CN` both produced “invalid or repeated” and called the folder invalid. A distinct `zh-Hans` translation passed. |
| E63 | 0 | List omitted the spec after deletion and in a fresh clone. Only the clone got the closing install hint. Install placed both copies. A missing path gave “files missing” at list and the path at install without repair advice. |
| E64 | 0 | Install and list both suggested adding already installed `co-org/co-rules` 1.1.0, blocked by `co-amy/co-rules`. A genuinely absent provider got the same advice. |
| E65 | 1 | Broken lock and request YAML still leaked parser text. Batch A (`936fc6b1`) fixed the denied write. In a read-only project add named `spex.yaml` and the remedy, omitted the temporary path and preserved request and lock bytes [[cli-18](../packages/cli.md#cli-18)]. |
| E66 | 1 | Batch A (`6e0abad7`) already showed the scalar request as `{version: ^0.1.0}` [[environments-2](../packages/environments.md#environments-2)]. The unreadable-file prefix, empty file, empty `packages:` and trailing slash still need guidance. |
| E68 | 0 | Both aliases left the removed comment above a separate `{}` or the next request. Other keys and comments survived and list parsed the result. |
| E71 | 0 | Add suggested scaffold alone. Scaffold omitted install and list omitted the spec. Install then placed it. |
| E72 | 0 | Add, list and install blamed an existing `co-rules.md`. The actual blocker was a regular file at `specs/packages`, preserved byte for byte. |
| E73 | 1 | Both aliases kept the typed prefix but treated no file, malformed and versioned names like a valid unrequested name. Neither created a file. |
| E88 | 1 | With another project default, denial and expiry dropped the explicit target for both purposes. Used live registry denial and a controlled loopback service for Space denial and both expiries. |
| E89 | 0, 1 | In a fresh home registry logout succeeded and unknown Space logout refused. After sign-in and logout both repeated logouts succeeded, using the controlled service for Space sign-in. The registry descriptor and unlisted Space host explain the different names in `whoami` [[cli-22](../packages/cli.md#cli-22)]. |

### Task 17 results

Fresh runs of all 25 findings, R1 and R3 confirmed the dispositions above.
The baseline ran 391 commands (249 successes and 142 refusals), the candidate 417 (272 successes and 145 refusals), including 26 extra account checks.
Refusals preserved project files.
The one changed exit in matched cases was the empty export folder in E30, which now succeeds.
The upload checks included a recorded 413 followed by a successful smaller upload.
E50 used the release inventory for a pair of filenames differing only in case on a case-folding host.
All 4,049 mappings per build and the removed metadata in five migration reports matched.
The corrected examples, recovery commands and eight account retries succeeded.

The placement rule and its approved cases remain unchanged.
The reporting detail belongs with the placement result [[environments-92](../packages/environments.md#environments-92)] and command advice [[cli-6](../packages/cli.md#cli-6)].
The kept faults for placement and publication exercise the same forbidden cases against the current code [[environments-56](../packages/environments.md#environments-56)] [[environments-75](../packages/environments.md#environments-75)].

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
Task 17 restored the local command removed in `c6fee762` [[release-43](../packages/release.md#release-43)].
Run `npm run test:scripts` to check selection.
Run `npm run prepush` before pushing [[release-35](../packages/release.md#release-35)].

### Delivery

Keep `.gitattributes`, `spex.yaml`, `spex.lock`, `spex-packages/` and ignored workspace files out of every commit.
Make no release, tag or version bump.
Use actual model IDs in commit credits [[git-4](../packages/git.md#git-4)] and keep commits and the pull request free of AI footers and session references.
Deliver one pull request to `sublang-ai/spex` on `main`, reporting the batch A differences and behavior retained by design.
Require clean independent review of the entire change from the merge base with `main` through the candidate, including any authorized work present at branch creation.
Require passing evidence for every requested and recorded check at the final evaluated revision and merge only when `checks` and `artifact-policy` pass on that head ([DR-145](../decisions/145-merge-on-green.md)).
