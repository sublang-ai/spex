<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-146: CLI package management for 8.0.1

## Status

Implementation completed (2026-12-21).
Task 1 established the baseline for all 54 findings.
Task 2 corrected F26 and verified both dependency graphs.
Task 3 corrected F01, F02 and F35 and verified publication and placement in both languages.
Task 4 corrected F17 and F27 and verified refusal and repair of incomplete or inconsistent locks.
Task 5 corrected F18 and F19 and verified managed folder refusals, placement recovery and preservation of concurrent edits.
Task 6 corrected F28 and F51 and verified Git moves and skill changes, including explicit updates from format 1.
Task 7 corrected F48 and F49 and verified sign-in, discovery and required package review during upgrades.
Task 8 corrected F03 and F04 and verified the reported files, identities and remedies on export and publication.
Task 9 corrected F50 and verified both zero-major caret limits and the command to change the request.
Task 10 corrected F43, F46 and F47 and verified published setup, migration and team compatibility.
Task 11 corrected F08, F06 and F12 and verified export source selection, placement cleanup and repeated skill arguments.
Task 12 corrected F16, F07, F11 and F37 and verified skill warnings, inferred descriptions, spec naming and translation repairs.
Task 13 corrected F30 and verified dependency fallback warnings, exact add recovery and terminal access denials.
Task 14 corrected F29 and F31 and verified conflict origins, requiring chains and exact version advice.
Task 15 corrected F09, F10 and F15 and verified publication checks, build metadata advice and citation and dependency notices.
Task 16 corrected F13, F14 and F54 and verified publication source selection, named previews and version repairs.
Task 17 corrected F20, F21 and F53 and verified alias repairs and adoption of waiting specs while keeping local edits.
Task 18 corrected F23 and F57 and verified package, skill and spec repair reports.
Task 19 corrected F24, F33 and F52 and verified version moves, yank explanations and first-lock reports.
Task 20 corrected F25, F32 and F34 and verified the suggested add, remove and update commands.
Task 21 corrected F22 and completed F36, verifying request review and upgrades from registry, local and Git sources.
Task 22 completed F38 and corrected F42, verifying read failures and project selection from child folders.
Task 23 corrected F39 and F40 and verified migration arguments, destination spelling and warnings about discarded comments.
Task 24 corrected F58 and F61 and verified account errors and sign-out with and without confirmed revocation.
Task 25 corrected F56 and verified the full set of findings.
The decision in `ff7d345b` and its review fix in `d0b79a6d` are on `cli-package-fixes-8-0-1`.
Independent review found issues after task 25.
A clean review of the corrected change and delivery remain pending.

## Intent

Resolve the 54 findings in `../.spex-rsi/e2e/findings-final-spex.md` with the smallest compatible changes to the CLI, shared package manager and documentation.
Keep the patch compatible with the executable, exported library and package formats in [DR-266](../decisions/266-spec-package-format-3.md).
Preserve unrelated work and leave the registry implementation, releases and tags alone.

## Deliverables

- [x] Baseline evidence for every finding and subcase, identifying what pull requests #505 and #509 fixed or changed (task 1).
- [x] The high-severity resolver correction with both graph regressions (task 2).
- [x] All 17 medium findings accounted for, including install integrity and the upgrade path (tasks 3–10).
- [x] All 36 low findings accounted for, including fallback, export source selection and recovery advice (tasks 11–25).
- [x] Final evidence for each disposition, corresponding spec, regression test and affected documentation on the delivery candidate (task 25).

## Tasks

Each numbered task is one commit.
In tasks 2–25, use the baseline to distinguish remaining defects from behavior already corrected or required by design.
Reconcile the affected behavior and verification items before coding against a changed requirement, add or identify an integration regression for each finding, and update affected examples and instructions with the correction ([DR-263](../decisions/263-documentation-follows-the-source.md)).
Exercise the relevant cases and their remedies, mark progress here and record each ID's disposition, correction location or evidence for unchanged behavior, spec item, test, commands and results in the task commit.
Keep a separate disposition for each ID even where one fix covers several reports.

1. [x] Replay the entire report on unchanged `ce080fb7` in severity order before fixes. Record the result per ID here, including partial changes and differences from the reported `7f4c878a` build. Trace changes to #505 and #509 through their diffs and tests. The reported build already contains #505.

### High

2. [x] F26 — Eliminate the default search cutoff and prune impossible choices without losing the highest solution or the real conflict. Cover both graphs, all requirers, cycles, version eligibility and the explicit library limit [[environments-5](../packages/environments.md#environments-5)] [[environments-20](../packages/environments.md#environments-20)] [[cli-13](../packages/cli.md#cli-13)].

### Medium

3. [x] F01, F02, F35 — Check translation structure, item identity and citation targets through export, publication and consumer lint [[environments-94](../packages/environments.md#environments-94)]. Handle leading byte order marks in original and translated specs without changing published bytes [[environments-1](../packages/environments.md#environments-1)] [[environments-41](../packages/environments.md#environments-41)].
4. [x] F17, F27 — Check lock completeness, dependency ranges and parents before replacement. Cover inspection, preservation of installed and placed files, and repair by update [[environments-7](../packages/environments.md#environments-7)] [[environments-64](../packages/environments.md#environments-64)].
5. [x] F18, F19 — Prevent requests and remedies that point into the managed tree. Diagnose blocked placement paths and restore failed edits without overwriting concurrent changes [[cli-2](../packages/cli.md#cli-2)].
6. [x] F28, F51 — Report Git commit and version moves and actual skill placements and removals on update, including unchanged versions [[cli-5](../packages/cli.md#cli-5)].
7. [x] F48, F49 — Allow account commands and registry discovery during a format 1 upgrade while preserving required review of package inputs. Link actionable upgrade guidance [[cli-25](../packages/cli.md#cli-25)] [[environments-80](../packages/environments.md#environments-80)].
8. [x] F03, F04 — Diagnose malformed skill YAML before asking for descriptions and mismatched manifest identity before derived layout errors [[cli-23](../packages/cli.md#cli-23)] [[cli-9](../packages/cli.md#cli-9)].
9. [x] F50 — Explain what the saved requirement permits in update, list and the package guide. Exercise both zero-major caret boundaries and the command to change the request [[environments-4](../packages/environments.md#environments-4)].
10. [x] F43, F46, F47 — Verify the README and package and upgrade guides against the published compatible CLI and actual registry formats. Cover discovery, migration, republication and the limits of sharing a project across client versions [[documentation-5](../packages/documentation.md#documentation-5)].

### Low

11. [x] F08, F06, F12 — Apply [DR-174](../decisions/174-what-a-package-provides-is-placed.md) to equivalent and competing sources, explicit placements and repeated skill folders. Check marker removal and unchanged inputs on refusal [[cli-26](../packages/cli.md#cli-26)].
12. [x] F16, F07, F11, F37 — Address missing skill descriptions, Markdown in inferred descriptions, basename advice and translation ID differences on refresh [[cli-23](../packages/cli.md#cli-23)].
13. [x] F30 — Report skipped releases on dependency-only index `404 not_found` and verify the exact add offered after bare add fails. Keep `403 forbidden` terminal, even with a usable older release ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [[cli-13](../packages/cli.md#cli-13)]).
14. [x] F29, F31 — Show conflict origins and requiring chains, point to the correct request or folder and test suggestions against the requested line, prereleases and the complete graph [[cli-18](../packages/cli.md#cli-18)].
15. [x] F09, F10, F15 — Compare publication preview and upload for YAML tags, version length, build metadata and unavailable dependencies. Explain exact matching and what citations imply without inferring dependencies [[cli-9](../packages/cli.md#cli-9)] [[environments-42](../packages/environments.md#environments-42)].
16. [x] F13, F14, F54 — Clarify publication source selection, empty folders, path requests, mistaken arguments and how to raise a version after refresh or a duplicate refusal [[cli-9](../packages/cli.md#cli-9)].
17. [x] F20, F21, F53 — Identify the colliding alias and show how to take a waiting spec while preserving local edits [[cli-6](../packages/cli.md#cli-6)].
18. [x] F23, F57 — Report actual repairs and placements in add, install and list, including the first placement after scaffolding [[environments-92](../packages/environments.md#environments-92)].
19. [x] F24, F33, F52 — Explain downgrades, yanked replacements and incidental moves across commands. Distinguish newly locked packages from edits to requests [[cli-5](../packages/cli.md#cli-5)].
20. [x] F25, F32, F34 — Correct guidance for the project root, a leading `@`, dependency-only removal and a package argument to update [[cli-13](../packages/cli.md#cli-13)].
21. [x] F22, F36 — Check the upgrade advice against actual selections, aliases and sources. Replace placeholders and jargon and show when to migrate a path source [[cli-25](../packages/cli.md#cli-25)].
22. [x] F38, F42 — Diagnose unreadable requests, locks and migration inputs by path. Prevent a directory named `spex.yaml` from silently selecting a parent project [[cli-1](../packages/cli.md#cli-1)].
23. [x] F39, F40 — Cover missing, empty and invalid migration arguments, displayed destinations and the treatment of manifest comments [[cli-24](../packages/cli.md#cli-24)].
24. [x] F58, F61 — Distinguish unexpected server replies from connection failures and local sign-out from confirmed remote revocation [[cli-11](../packages/cli.md#cli-11)] [[cli-13](../packages/cli.md#cli-13)].
25. [x] F56 — Correct the misplaced beta note, reconcile the changelog and guides with the patch, and complete the verification below. Account for all 54 IDs and subcases, including the baseline differences, in the final report.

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

### Task 1 baseline at `ce080fb7`

The report used `7f4c878a`, already downstream of #505 (`2f3e3561`).
Checked ancestry and compared both merge diffs and the report-to-main diff, including #509 through `73c3fae4`.
Built a clean `git archive ce080fb7` with `npm run build` and ran its `dist/cli.js` against `http://127.0.0.1:8799` in the order below.
Used fresh registry accounts, package names, homes and projects, a local Git source and loopback failure fixtures.
Compared command exits, both output streams and project, placement and credential state before and after the relevant steps.
The supplied report and recipe were read in place.

Each row records the remaining observation and any changed behavior or counterexample.
Commands exited 0 unless marked otherwise.
Messages summarize standard output on success and standard error on refusal, with warnings identified separately.
Refusals left the relevant project inputs intact unless indicated.
Preview means `publish --dry-run`.
Successful workarounds below were tested on the baseline.

#### High severity

| ID | Replay and controls |
| --- | --- |
| F26 | Both six-by-six graphs reached the 20,000-trial limit. Both adds exited 1 with the same “in time” message, an empty request map and no lock. Pinning n1–n6 to 1.0.0 installed w 1.0.0 and z 2.0.0. The impossible variant omitted the z conflict between m1–m6 (^1) and w (^2). The search limit is unchanged across both batches. |

#### Medium severity

| ID | Replay and controls |
| --- | --- |
| F01 | Wrong translated H1 and missing sections each passed refresh, preview, upload and add. Consumer lint exited 1 for each. Bad originals failed export and preview (1). Corrected translations passed consumer lint. |
| F02 | Missing self item 9 passed export, preview and upload but failed author and consumer lint (1). A mismatched label and anchor failed export (1). Missing peer item 77 was rewritten and published. Consumer lint passed while the link waited, then failed (1) after adding the target. Valid self and behavior-section peer targets passed. |
| F17 | Removing rules from kit's lock left list claiming installation. Install deleted rules and its placed spec while leaving the truncated lock. The suggested bare add conflicted (1) because rules 2 did not fit kit's ^1. Update restored the dependency and spec. |
| F18 | A name mismatch (1) suggested the managed rules folder. Following that hint saved the path and deleted the source. List showed missing files. Install still succeeded with #509's better missing-folder advice. A registry add restored it. |
| F19 | A file at `.claude` and a dangling `specs/packages` link produced raw ENOTDIR and ENOENT respectively. Add and retry both exited 1. The edited requests, lock and installed tree remained. #509's list can show a pending spec. Moving the blockers allowed install to finish. |
| F27 | Install accepted missing c after deleting `.spex`, incompatible c 2.0.0 with either b or no recorded parent, and compatible c with the wrong parent a. List called the resulting packages installed. The missing case deleted the placed c spec. Update restored c 1.2.0 and parent b. |
| F28 | A local Git move from 1.0.0 to 1.1.0 updated the lock and files but reported only c 1.2.0 → 2.0.0. Another commit at 1.1.0 changed the skill and lock while update said “Up to date” and “Updated spex.lock”. List showed the new commit. |
| F35 | Original and translated BOMs survived export and publication. Placement put each BOM after the marker. Consumer lint failed on the heading (1). Original author lint blamed a citation (1) and translation author lint passed. Removing the BOM and republishing fixed both. |
| F48 | Format 1 blocked login, logout and whoami (1), even whoami with no packages. #509 replaced library errors with upgrade guidance. Home and project were unchanged. Explicit registry login and whoami worked. |
| F03 | #509 now checks the skill before the package description. With and without `--description`, malformed YAML failed (1) at the right SKILL.md but blamed a missing file or name mismatch. Correct YAML exported and previewed. |
| F04 | A wrong manifest name still caused layout, language and missing-main errors on preview (1). Export of that mismatch and preview with a wrong org gave identity errors (1) with better #509 remedies. Correct identity previewed. |
| F43 | `README.md` still lacks a package-guide link and command examples. `docs/packages.md` line 14 requires a checkout. Search, add and list worked with the baseline build. Task 10 checks the compatible published version before changing that advice. |
| F46 | The same checkout requirement remains in `docs/upgrading.md` lines 10 and 89. Its accuracy depends on release availability. No npm distribution tag was assumed. |
| F47 | `docs/upgrading.md` line 13 and `CHANGELOG.md` line 82 still recommend older clients without team guidance. Cached 7.0.0 and 8.0.0-beta.3 each refused exact and bare adds of a format 3 release and install of a format 2 project (1). Both exact failures wrote a request. #509's migrate, review, raise version, replace, preview and republish procedure worked through consumer add. |
| F49 | Format 1 list, search, export and preview refused (1) with “reader-chosen”, a literal `<version>` and no guide. Changing only the format exposed an alias error (1). #509 names `spex.yaml` but omits the package. Reviewed public-path aliases and current-format discovery worked. |
| F50 | Update correctly held `^0.1.0` at 0.1.0 and said “Up to date”. List omitted available 0.2.0 and 0.2.1. Bare add saved `^0.2.1`. The caret example in `docs/packages.md` only covers 1.x. |
| F51 | Path and registry updates added beta and removed alpha in both agent folders without naming either change. Both historical clients installed only selected alpha. After migration, replacing the folder and dropping select, update silently placed beta and list showed both. |

#### Low severity

| ID | Replay and controls |
| --- | --- |
| F08 | Equal originals refreshed. With differing copies, refresh silently shipped STALE from `specs/f08.md`. Explicit `--spec specs/packages/f08.md` restored the intended content. |
| F16 | Missing descriptions first prompted for a package description (1). Supplying it let an undescribed skill export, publish and install without warning. Adding the skill description also passed. |
| F30 | Range add chose 1.0.0 silently despite 1.1.0's missing dependency. Update and unrelated add/remove stayed silent. After removal, bare add named the dependency and requirer (1) but omitted the working exact 1.0.0 add. |
| F06 | Explicitly exporting placed inputs across namespaces gave no placement warning. Preview listed `.spex-placed`. Upload and add produced two spec markers crediting different packages. Original sources exported cleanly. #505's discovery filter does not cover explicit inputs. |
| F07 | Export flattened a decision link in the spec but left raw relative Markdown in the inferred manifest description, README, search and registry page. Explicit plain text worked. |
| F09 | #509 added preview sizes and upload caveats. Preview still passed both `!!binary` and a 306-byte version. Upload rejected the tag and called the long version invalid SemVer (1 each). Corrected releases passed. |
| F10 | Both 0.3.0+b1 and +b2 published without a precedence warning. Range add selected +b2. Exact +b1 changed the request but kept +b2 in the lock and list. Ignoring build metadata is intentional and unexplained. |
| F11 | Export claimed base items already used the other prefix (1). Renaming the file alone failed (1) with #509's better heading and ID diagnostics. Matching the package to base worked. |
| F12 | Repeating one skill folder, spelling it two ways and passing two different folders with the same skill name all gave the same two-skills error (1). One argument succeeded. |
| F13 | Unnamed preview ignored the sole path request (1) and counted an empty sibling beside a valid release (1). Naming the package worked in both cases. Removing the empty folder restored inference. |
| F14 | A versioned name and folder paths with and without `./` received only package-name grammar (1). The plain name previewed. |
| F15 | Export rewrote a peer link and left dependencies empty without explanation. Consumer add reported a waiting link. Adding the published target worked. A declared absent dependency passed preview and upload, blocked add (1), then resolved after publication. |
| F20 | Skill and playbook alias collisions both failed install (1) and suggested renaming the original provider. Those changes worked but left the conflicting user alias unexplained. |
| F21 | Registry re-add, list and install preserved local edits and showed 2.0.0 waiting without adoption steps. Saving the edits elsewhere, removing the placed file and installing adopted 2.0.0. |
| F22 | A format 1 request without select or alias still got the whole checklist (1). A format 2 selection also got “reader-chosen” and a placeholder URL (1). Reviewing main and converting the request worked. |
| F23 | Re-add restored a deleted skill or spec with only “Updated package placements”. List missed the absent Claude copy and install restored it under “Already installed”. Store-only deletion and a stale or missing lock also said “Already installed”. Damaging one installed skill produced “Installed” even for untouched rules. |
| F24 | Bare re-add described 2.1.0-beta.1 → 2.0.0 as “Updated”. Stale-lock install replaced yanked 1.0.1 with 1.0.0 and warned about the old version without connecting the two. |
| F25 | Root path, leading `@`, dependency removal and scoped update all failed (1) with “leads out”, an empty name, an absent request and an unexpected argument respectively. A child path, plain name, removing the parent and exact add or plain update worked. |
| F29 | Internal xy and folder conflicts pointed at `spex.yaml` (1). Only a missing local dependency pointed at `loc/meta.yaml`. Fixing that manifest worked. Chained absence omitted the root, exact and bare diamond conflicts omitted r, bare add attributed its inferred caret to the user and six m1 releases repeated one requirement (all 1). |
| F31 | `~1.3.0`, `~2.1.0` and `^3.0.0` all failed (1) suggesting 2.0.0. That pin, 1.2.0 and 2.1.0-rc.1 all installed separately. #509 suppressed an unusable sole-request pin in the missing-dependency control. |
| F32 | Removing b required only by a failed (1) without naming a. List showed the parent. Removing a removed a, b and c. |
| F33 | Remove moved yk 1.2.0 → 1.1.0 without the yank reason that update displayed. Adding tl moved c 1.2.0 → 1.1.5 without explaining tl's `~1.1.0`. |
| F34 | Update with a package failed (1) with usage alone. Exact add made c direct and plain update worked. |
| F36 | Format 1 list and install (1) described “reader-chosen” registry, folder and Git sources. The migrate hint appeared only on format 2 update (1). Migrating and changing the path worked. |
| F37 | After adding item 3 only to the original, #509 named the retained translation directly (1) but omitted the ID difference. Matching the translation restored refresh and preview. |
| F38 | #509 fixed unreadable `spex.yaml` guidance (list 1). Unreadable empty and populated locks still exposed raw absolute EACCES (install and list 1). An unreadable SKILL.md gave a generic copy failure (1) with no destination left. Restoring permissions cleared all three. |
| F39 | No arguments and source alone both reported both operands missing (1). Empty destination appeared to exist, empty source meant cwd and a nonexistent source appeared to lack a release (1 each). Success still printed an absolute destination before #509's relative review step. |
| F40 | Migration dropped both leading and inline manifest comments silently and preserved the source. #509 now shows removed metadata as YAML and sends other warnings to stderr. |
| F42 | A child `spex.yaml` directory made list select the parent. Both registry and path adds wrote the parent's requests and lock. A regular child manifest restored child selection. |
| F52 | Update with existing requests and no lock wrote the lock and said “Added” without editing requests. Install on an equivalent project said “Installed”. |
| F53 | Path update and list preserved edits and reported 0.2.0 waiting without instructions. Saving edits, removing the placed copy and installing adopted 0.2.0. |
| F54 | Refresh kept published 0.1.0 and suggested publication. Preview mentioned #509's upload-only duplicate check. Duplicate upload (1) omitted where to raise the version. Editing `meta.yaml` to 0.1.1 allowed upload and consumer add. |
| F56 | The beta.2 sentence still interrupts Unreleased fixes at `CHANGELOG.md` line 182. It also appears at line 82 in tag `cli-v8.0.0-beta.3`. |
| F57 | #509 suggests scaffold then install and list now identifies pending specs. First install after scaffold created the spec under “Already installed”, identical to a repeat. Deleting the spec and reinstalling did the same. |
| F58 | Static HTTP 501 on login was described like a closed port. On HTTP 404, login and stored whoami gave “no answer” while search and add identified an invalid HTTP response (all 1). |
| F61 | Logout against a closed port reported success and deleted the copied credential with no revocation warning. Whoami using the original test grant still succeeded. |

#### Batch evidence

No whole finding was closed between the reported build and this baseline.
The task rows describe the open cases even where an earlier change fixed a subcase or the observed behavior is intentional.
The following integration tests under `src/` identify the coverage checked against each diff.

| Batch and commits | Coverage and remaining boundary |
| --- | --- |
| #505 `9914334b`, `53569b96`, `936fc6b1` | `package-commands.integration.test.ts` checks skipping placed specs, repeated-add repair summaries and rollback on denied writes. Discovery still chooses the first original and the two F19 path failures bypass rollback. |
| #505 `d7dbe27b`, `62afcfaa`, `21b65dd9`, `3d0029c2` | `package-registry.integration.test.ts` covers locked file inventories, saved-provider aliases, unavailable versions and yank notices on update. These checks leave dependency closure, alias origin and incidental moves open. |
| #509 `52083ce7`, `9f608454`, `e74b7c32`, `3d785d96` | `package-commands.integration.test.ts` covers validation before description, identity advice, retained translation paths and preview caveats. See F03, F04, F09, F11, F37 and F54. |
| #509 `42a7f66a`, `bc1a07ff`, `2ef48ac3` | The same file checks pending specs, missing sources, blocked placements and removal syntax. F18, F19 and F57 gained guidance. Dependency-only removal in F25 and F32 still omits the parent. |
| #509 `4a8e8ebc`, `73c3fae4`, `1f9a8be4` | `package-registry.integration.test.ts` checks unreadable requests and sole-request pins. Request diagnostics reach account commands via `auth-target.ts`. The lock reader, legacy gate and pin ranking remain distinct (F31, F38, F42, F48, F49). |
| #509 `498a1069`, `efefadd1`, `c36e5693`, `1e4567f4` | `package-upgrade.integration.test.ts` checks migration source errors, output and legacy refusals. `registry-purpose.integration.test.ts` covers ordinary account operations. Improved migration steps and sign-in retry targets leave F36, F38–F40, F47, F58 and F61 open. |

### Task 2 result for F26

The resolver in `src/lib/environment/resolve.ts` rules out combinations whose shared dependency cannot satisfy all parents.
The search has no default cutoff and retains the optional library limit.
The integration tests in `resolve.integration.test.ts` cover both name orders and a later exact pin for a yanked release.
The CLI in `src/commands/settle.ts` names the initiating add and directs dependency conflicts to the requiring releases [[cli-18](../packages/cli.md#cli-18)].
The local registry replay installed the same nine versions as the pinned control and refused the impossible add without writes, naming all 37 requiring releases.

### Task 3 results for release specs

Neither #505 nor #509 corrected these failures at `ce080fb7`.
The local registry replay and the packed CLI tests in `package-commands.integration.test.ts` exercised the following cases [[cli-26](../packages/cli.md#cli-26)].

| Finding | Correction and evidence |
| --- | --- |
| F01 | `release.ts` checks each translation's title and sections on export and publication [[environments-94](../packages/environments.md#environments-94)] and compares item IDs on every read [[environments-1](../packages/environments.md#environments-1)]. Refresh, preview and upload refused a wrong identifier and missing sections by path without writes. The corrected Chinese spec passed consumer lint. |
| F02 | The authoring check rejects a missing same-file item by ID [[environments-94](../packages/environments.md#environments-94)]. `export.ts` and `citations.ts` warn for a missing local peer item while keeping its address and leaving dependencies alone [[environments-42](../packages/environments.md#environments-42)]. After correcting the ID, the link waited until the peer was added and lint passed before and after. |
| F35 | `markdown.ts` supplies the same text to lint and citation rewriting [[lint-10](../packages/lint.md#lint-10)]. Original and translated files retained their leading byte order marks through publication. Exported original and placed text omitted them. Author and consumer lint passed in both languages. |

### Task 4 results for locked installations

Both failures remained at `ce080fb7` after #505 and #509.
The shared check in `src/lib/environment/requirements.ts` compares requests and verified manifests with the lock before reuse or replacement [[environments-7](../packages/environments.md#environments-7)].
The integration cases in `environment-contract.integration.test.ts` and `package-registry.integration.test.ts` cover inspection, refusal and repair [[environments-21](../packages/environments.md#environments-21)] [[cli-18](../packages/cli.md#cli-18)].

| Finding | Correction and evidence |
| --- | --- |
| F17 | Removing rules from kit's lock now stops install before any removal. List explains the missing dependency without suggesting a bare add [[cli-6](../packages/cli.md#cli-6)]. The local registry replay preserved both an untouched and an edited placed spec. Update restored rules 1.1.0. |
| F27 | With cold and warm stores, install refused missing c, c 2.0.0 outside b's range with or without b recorded, and c 1.2.0 with a recorded instead of b. Inspection withheld installed status along the affected chain using local evidence [[environments-64](../packages/environments.md#environments-64)]. Update restored c 1.2.0 with b as parent. Each repaired lock installed again unchanged. |

### Task 5 results for project folders and placement failures

Both failures remained at `ce080fb7`.
The integration cases in `package-registry.integration.test.ts`, `package-commands.integration.test.ts` and `environment-contract.integration.test.ts` check the two refusals and recovery [[cli-18](../packages/cli.md#cli-18)] [[environments-21](../packages/environments.md#environments-21)].

| Finding | Correction and evidence |
| --- | --- |
| F18 | #509 improved missing-folder advice after the source was already gone. The check in `source-path.ts` now excludes managed folders and link targets [[environments-2](../packages/environments.md#environments-2)] before `add` suggests a name [[cli-2](../packages/cli.md#cli-2)]. Both reported adds left the registry installation intact. A redirected source also failed on lock reuse and publication preview. |
| F19 | #505 covered denied writes and #509 reported pending specs. Neither handled these obstacles. In `settle.ts` and `list.ts` the CLI now names the file or broken link and explains recovery [[cli-13](../packages/cli.md#cli-13)] [[cli-6](../packages/cli.md#cli-6)]. Failed edits restored earlier inputs or absence and kept concurrent edits. Moving each blocker allowed the failed command to succeed [[cli-2](../packages/cli.md#cli-2)]. |

### Task 6 results for update reports

Neither #505 nor #509 corrected these omissions at `ce080fb7`.
The package and upgrade guides explain the reports from `spex update` [[cli-5](../packages/cli.md#cli-5)].

| Finding | Correction and evidence |
| --- | --- |
| F28 | `settle.ts` reads the old Git version from a verified manifest before replacement. `update.ts` names both commits, including at one version. The local Git replay showed 1.0.0 → 1.1.0 separately from the dependency's 1.2.0 → 2.0.0 and then a second move at 1.1.0. `package-registry.integration.test.ts` also checks a fresh checkout, a commit with identical files and a repeat [[cli-18](../packages/cli.md#cli-18)]. |
| F51 | `exports.ts` reports actual agent writes and removals [[environments-92](../packages/environments.md#environments-92)] for `update.ts` to group by skill. Folder and registry updates named beta's placement and alpha's removal in both folders. Explicit updates after migration from 7.0.0 and the 8.0.0-beta.3 tag named the newly adopted beta. The package command, upgrade and placement tests cover repairs, untouched, missing and reader-owned copies and quiet repeats [[cli-15](../packages/cli.md#cli-15)] [[cli-28](../packages/cli.md#cli-28)] [[environments-22](../packages/environments.md#environments-22)]. |

### Task 7 results for registry access during upgrades

The replay on `ce080fb7` confirmed both omissions after #505 and #509.
The package and upgrade guides now explain which commands work before package review [[cli-1](../packages/cli.md#cli-1)].

| Finding | Correction and evidence |
| --- | --- |
| F48 | #509 replaced internal errors with upgrade advice but still blocked default account commands. `auth-target.ts` and `environment.ts` use the registry setting from `requests.ts` [[environments-38](../packages/environments.md#environments-38)]. Login, account status and logout worked from root and nested folders with empty and populated format 1 requests. `registry-purpose.integration.test.ts` checks that requests, lock and Space credentials stay unchanged [[cli-17](../packages/cli.md#cli-17)]. |
| F49 | #509 identified the request file but omitted the package on invalid aliases. `search.ts` now uses the same settings reader. Search found the same versions as in format 2. List, export and preview still refused without writes, with a guide link and folder migration advice in `environment.ts`. `requests.ts` names the package and key. Migration, review, a public-path alias and explicit update placed `hello` in both folders. `package-upgrade.integration.test.ts` and `requests-lock.integration.test.ts` check discovery, diagnostics and preserved inputs [[cli-28](../packages/cli.md#cli-28)] [[environments-87](../packages/environments.md#environments-87)]. |

### Task 8 results for skill YAML and package identity

The replay on `ce080fb7` confirmed both remaining defects after #505 and #509.
The package guide explains the corrections and `package-commands.integration.test.ts` covers both refusals and retries.

| Finding | Correction and evidence |
| --- | --- |
| F03 | #509 checked skills before asking for a description but still blamed a missing file or a different name. Export and release validation now read the same YAML front matter in `format.ts` [[environments-1](../packages/environments.md#environments-1)]. With and without `--description`, export and refresh identified the unclosed `[` in `s4/SKILL.md` at line 3, column 14. Repair allowed export and preview. Tests include discovery, duplicate keys and malformed release copies before upload [[cli-23](../packages/cli.md#cli-23)] [[cli-26](../packages/cli.md#cli-26)]. |
| F04 | #509 improved identity remedies for export and a wrong org. Preview of a wrong name still blamed the language, spec path and main entry. `release.ts` now keeps the valid manifest identity with layout errors so `publish.ts` reports the mismatch alone [[cli-9](../packages/cli.md#cli-9)] [[cli-13](../packages/cli.md#cli-13)]. Both named and inferred previews succeeded after correcting the manifest. Tests verify no writes or registry calls on initial refusal and no upload if either identity field changes during the rights check [[cli-16](../packages/cli.md#cli-16)]. |

### Task 9 results for zero-major caret requests

F50 remained on `ce080fb7`.
Pull request #505 added separate lock repair reporting and #509 adjusted spec reporting.
Neither explained why `^0.1.0` stayed at 0.1.0 when the registry also listed 0.2.0 and 0.2.1.

The existing matching rule [[environments-4](../packages/environments.md#environments-4)] was correct.
`versions.ts` now uses the same upper limit as `semver.ts` and the same release choice as a bare add [[cli-2](../packages/cli.md#cli-2)].
Update reuses the resolution index [[cli-5](../packages/cli.md#cli-5)] and list keeps the limit visible even when the index is unavailable [[cli-6](../packages/cli.md#cli-6)].
Both named 0.2.1 outside the range in the replay.
Running `spex add fu-ann/my-package` saved `^0.2.1` and selected 0.2.1.
The package guide and `package-registry.integration.test.ts` cover the next minor for `^0.1.0` and the next patch for `^0.0.3` [[cli-18](../packages/cli.md#cli-18)].

### Task 10 results for package setup and upgrades

All three gaps remained on `ce080fb7`.
Pull request #505 clarified empty placement manifests and #509 improved migration, review and replacement instructions.
Neither covered the published installation or the limits of sharing upgraded projects.
The documented workflows were checked against the local format 3 registry [[documentation-5](../packages/documentation.md#documentation-5)].

| Finding | Correction and evidence |
| --- | --- |
| F43 | The README links search, add and list to the package guide [[documentation-6](../packages/documentation.md#documentation-6)]. On main, the published beta.4 and the candidate, search found `fu-org/greet`, add and list showed 0.1.0 and a teammate installed from the shared files [[cli-15](../packages/cli.md#cli-15)]. |
| F46 | The package and upgrade guides give npm setup and distinguish fixes that still need this revision [[documentation-3](../packages/documentation.md#documentation-3)]. The default installed 7.0.0. The published 8.0.0-beta.4 supports format 3 but needs a separate project for search during a format 1 upgrade. The candidate searched in place. Both required review before install [[cli-28](../packages/cli.md#cli-28)]. |
| F47 | The upgrade guide and changelog explain removed downloads, republication and upgrading the team together [[documentation-4](../packages/documentation.md#documentation-4)]. Both 7.0.0 and 8.0.0-beta.3 refused bare and exact registry adds and rejected the upgraded requests and lock independently. On beta.4 and the candidate, migration preserved the source, the reviewed copy published as 0.1.1 after preview, and an anonymous consumer installed it [[cli-27](../packages/cli.md#cli-27)] [[cli-28](../packages/cli.md#cli-28)]. |

### Task 11 results for export sources

All three remained on `ce080fb7`.
Pull request #505 filtered placed specs during discovery.
Pull request #509 improved validation and source diagnostics.
Neither resolved competing originals, explicit placements or repeated skill arguments.
The package guide and `package-commands.integration.test.ts` cover each correction in `export.ts` [[cli-23](../packages/cli.md#cli-23)] [[cli-26](../packages/cli.md#cli-26)].

| Finding | Correction and evidence |
| --- | --- |
| F08 | Main picked the first path in sort order. Refresh now skips links and placements, accepts equivalent copies and refuses differences before writing. Both filename orders named every path and `--spec`. Tests also changed relative citation targets and warnings, skill bytes and executable flags. Each refusal preserved the project and both selection flags worked. |
| F06 | Explicit placements warn with the source and known package. `citations.ts` removes leading markers [[environments-42](../packages/environments.md#environments-42)] and skill export omits only the root marker. Preview retained the nested file. After local publication under another org, a fresh consumer saw one marker crediting that org, down from two on main. The sources stayed unchanged. |
| F12 | On first export and refresh, repeated spellings of one folder now ask for it once. Distinct folders sharing a name report both arguments and that name. All six replay refusals preserved the project. Passing one folder or assigning distinct names succeeded. |

### Task 12 results for export descriptions and spec diagnostics

All four remained on `ce080fb7`.
Pull request #505 filtered placed specs.
Pull request #509 improved validation order, heading and ID diagnostics and the path shown for a retained translation.
The package guide and four packed CLI regressions in `package-commands.integration.test.ts` cover the remedies on export and publication [[cli-23](../packages/cli.md#cli-23)] [[cli-9](../packages/cli.md#cli-9)] [[cli-26](../packages/cli.md#cli-26)].

| Finding | Correction and evidence |
| --- | --- |
| F16 | A package description let an undescribed skill ship silently. Export and publication now use `environment.ts` to warn about missing or blank descriptions on the actual skills, including retained copies. Preview and upload still accept the package. The repaired skill installed without a warning. |
| F07 | `export.ts` takes visible text from the Intent paragraph. The decision link became its label in the manifest, generated README, search and registry listing. The source and an explicit description kept their Markdown. |
| F11 | Renaming the file alone still left the wrong heading and IDs. `export.ts` now explains all three names and offers a matching export for a valid source. That command succeeded unchanged. |
| F37 | `release.ts` compares the original and translated ID sets [[environments-1](../packages/environments.md#environments-1)]. Refresh and preview name both files and list missing and extra IDs. Missing, extra and combined differences preserved the release. Correcting the translation allowed refresh and preview. The release folder regression checks both differences [[environments-19](../packages/environments.md#environments-19)]. |

### Task 13 results for missing dependencies

F30 remained on `ce080fb7`.
Pull request #505 identified the requiring releases on refusal.
Pull request #509 checked suggested pins even for a single request.
Neither reported successful fallback or suggested a working pin after a dependency index refusal.

- `resolve.ts` keeps the dependency index's `404 not_found` answer and reports each higher release skipped for it once, outside the lock [[environments-5](../packages/environments.md#environments-5)]. The resolver integration test revisits the same branch and checks direct, credential, provider and chosen release failures preserve the lock [[environments-20](../packages/environments.md#environments-20)].
- In signed-in and signed-out projects, range add, update and unrelated add and remove all selected `1.0.0`. Only the candidate warned about `1.1.0` each time. After removal, bare add preserved both projects and offered the exact `1.0.0` add, which installed successfully. `settle.ts` reports the fallback and `versions.ts` checks pins with all other requests in place [[cli-2](../packages/cli.md#cli-2)] [[cli-13](../packages/cli.md#cli-13)].
- A `403 forbidden` still stops resolution. `environment.ts` advises checking access. The packed command and registry regressions check refusals without a downgrade, an alternative version or writes, and cover excluded and conflicting pins [[cli-18](../packages/cli.md#cli-18)]. The package guide explains the range and exact add remedies.

### Task 14 results for conflicts and version advice

Both findings remained on `ce080fb7`.
Pull request #505 grouped conflicts and reported requiring releases.
Pull request #509 checked a suggested pin even for a sole request.
Task 2 had already identified an initiating add for internal conflicts.
The package guide and the packed command and registry tests cover both corrections [[cli-13](../packages/cli.md#cli-13)] [[cli-18](../packages/cli.md#cli-18)].

| Finding | Correction and evidence |
| --- | --- |
| F29 | `resolve.ts` traces indirect requirements and checks remaining branches after failure. Resolver tests cover both diamond branches and a missing leaf [[environments-5](../packages/environments.md#environments-5)] [[environments-20](../packages/environments.md#environments-20)]. `settle.ts`, `environment.ts` and `versions.ts` now show the request, distinguish an inferred caret, group all six `m1` releases and direct the reader to the publisher of `xy`, the `missb` request or `loc/meta.yaml`. The local missing-dependency control already named the manifest. Fixing the folder worked for add and install. Both diamond refusals named `l` and `r` and the exact correction installed. |
| F31 | `versions.ts` ranks pins separately from the version listing and checks each proposed correction with the other requests intact. Main suggested `2.0.0` for all three ranges. The candidate's suggestions for `~1.3.0`, `~2.1.0` and `^3.0.0` installed `1.2.0`, the labeled `2.1.0-rc.1` prerelease and the labeled change of major to `2.0.0`. A competing request ruled out the preferred pin and the next compatible release installed with the alias preserved. |

### Task 15 results for publication and citations

All three findings remained on `ce080fb7`.
Pull request #505 changed add reporting and export source discovery.
Pull request #509 improved YAML diagnostics and preview sizes and explained upload-only checks.
The package guide now covers the following cases.

| Finding | Correction and evidence |
| --- | --- |
| F09 | The publication readers in `release.ts` and `archive.ts` enforce core YAML tags in manifests and skill front matter and the 256-byte version limit [[environments-95](../packages/environments.md#environments-95)] [[environments-96](../packages/environments.md#environments-96)]. Both commands refused `!!binary` and a 306-byte version locally without writes or registry requests. The repaired tag and a 256-byte version published. Packed library and CLI tests include a nested tag, a 257-byte version and a tagged skill [[environments-63](../packages/environments.md#environments-63)] [[cli-16](../packages/cli.md#cli-16)]. |
| F10 | Signed-in preview and upload in `publish.ts` warned that `0.3.0+b2` ties `0.3.0+b1` [[cli-9](../packages/cli.md#cli-9)]. The range selected `+b2`. Exact add saved `+b1` and `settle.ts` explained why the lock and list kept `+b2` [[cli-2](../packages/cli.md#cli-2)]. Matching still ignores build metadata [[environments-4](../packages/environments.md#environments-4)]. The packed test also covers the opposite index order [[cli-16](../packages/cli.md#cli-16)]. |
| F15 | `export.ts` named the cited peer without fetching it or changing dependencies [[cli-23](../packages/cli.md#cli-23)] [[environments-42](../packages/environments.md#environments-42)]. Adding the peer restored the waiting link. In `publish.ts`, signed-in preview and upload warned about the unlisted dependency and still succeeded. Consumer add refused without writes and worked after the dependency was published. Tests cover authored dependencies, missing matches and failed index checks [[cli-26](../packages/cli.md#cli-26)] [[cli-16](../packages/cli.md#cli-16)]. |

### Task 16 results for publication sources and versions

All three findings remained on `ce080fb7`.
Pull request #505 changed export source discovery.
Pull request #509 added path repair guidance and explained upload-only duplicate checks.
The package guide now covers name selection, previews and raising the version.

| Finding | Correction and evidence |
| --- | --- |
| F13 | In `publish.ts`, unnamed preview ignored the empty sibling and inferred the sole folder with a manifest. With only a path request it refused locally and gave a working named preview. The packed test also checks that a path request overrides an inferred folder [[cli-9](../packages/cli.md#cli-9)] [[cli-16](../packages/cli.md#cli-16)]. |
| F14 | In `publish.ts`, a versioned name and both spellings of the export path refused without writes or registry requests, identified the manifest and showed the working named preview. Packed tests cover a registry override and the path change needed when another folder takes precedence [[cli-9](../packages/cli.md#cli-9)] [[cli-16](../packages/cli.md#cli-16)]. |
| F54 | Refresh in `export.ts` kept 0.1.0 and explained when to raise it before both commands [[cli-23](../packages/cli.md#cli-23)] [[cli-26](../packages/cli.md#cli-26)]. Preview still succeeded. Duplicate uploads from an export and a requested folder named the selected manifest and `version` in `environment.ts` [[cli-13](../packages/cli.md#cli-13)] [[cli-18](../packages/cli.md#cli-18)]. Raising each to 0.1.1 allowed preview, upload and a fresh exact add [[cli-16](../packages/cli.md#cli-16)]. |

### Task 17 results for aliases and edited specs

All three findings remained on `ce080fb7`.
Pull request #505 preferred a saved provider for collision advice.
Pull request #509 improved blocked and pending placement reports.
Neither identified the alias causing a collision or explained how to take a waiting spec.
The package guide now covers both repairs.

| Finding | Correction and evidence |
| --- | --- |
| F20 | The collision report in `settle.ts` identifies each alias to the conflicting name and suggests changing it first [[cli-13](../packages/cli.md#cli-13)]. Both the skill and same-package playbook collisions refused without project changes. Changing only the offending mapping placed both names [[cli-18](../packages/cli.md#cli-18)]. |
| F21 | After registry re-add from 1.1.0 to 2.0.0, the shared spec report in `settle.ts` named the edited file and explained how to take 2.0.0 on add, list and install [[cli-6](../packages/cli.md#cli-6)]. Moving it outside `specs/` and running `spex install` placed the new copy and preserved the saved edits [[cli-15](../packages/cli.md#cli-15)]. |
| F53 | Folder update from 0.1.0 to 0.2.0, list and install gave the same guidance [[cli-5](../packages/cli.md#cli-5)] [[cli-6](../packages/cli.md#cli-6)]. The same steps preserved the edits and placed 0.2.0. The packed test also checks that the report warns first if moving the file would hand the path to another package [[cli-15](../packages/cli.md#cli-15)]. |

### Task 18 results for repairs and placements

Both findings remained on `ce080fb7`.
Pull request #505 reported repairs on repeat add in general terms.
Pull request #509 explained how to place a pending spec.
Neither distinguished the files just placed from those already present.
The package guide now explains that distinction.

| Finding | Correction and evidence |
| --- | --- |
| F23 | In `settle.ts` and `install.ts`, repeat add and install report the affected skills and agent folders and the spec paths written, including dependencies [[cli-2](../packages/cli.md#cli-2)] [[cli-4](../packages/cli.md#cli-4)]. List named the missing Claude copy beside the intact Agents copy and suggested `spex install` without writing [[cli-6](../packages/cli.md#cli-6)]. Deleting an installed kit file now reports installation of kit alone. Store-only deletion and a stale or missing lock already left both packages marked installed on main and still do [[cli-15](../packages/cli.md#cli-15)]. |
| F57 | After scaffold and again after deletion, `install.ts` reported the spec path as placed while the package stayed installed [[cli-4](../packages/cli.md#cli-4)]. A repeat showed its location without claiming a write. The packed tests also cover a fresh clone and verify unchanged files on repeat [[cli-15](../packages/cli.md#cli-15)]. |

### Task 19 results for version changes

All three findings remained on `ce080fb7`.
Pull request #505 added yank warnings on update and install but skipped remove and kept the old warning separate from the replacement.
Pull request #509 changed advice and placement reports.
Neither changed the direction labels or distinguished a new lock entry on update.
The package guide now explains these reports.

| Finding | Correction and evidence |
| --- | --- |
| F24 | The shared report in `settle.ts` labels 2.1.0-beta.1 → 2.0.0 a downgrade on bare add [[cli-2](../packages/cli.md#cli-2)]. On stale install, `install.ts` reports 1.0.1 → 1.0.0 with the old yank and its reason once [[cli-4](../packages/cli.md#cli-4)]. A repeat with a current lock makes no notice request [[cli-18](../packages/cli.md#cli-18)]. |
| F33 | `versions.ts` separates replaced yanks from warnings for selected releases. Removing another request explained the same 1.2.0 → 1.1.0 downgrade as update [[cli-3](../packages/cli.md#cli-3)] [[cli-5](../packages/cli.md#cli-5)]. Adding tl named its `~1.1.0` requirement for c's move from 1.2.0 to 1.1.5. Removing tl explained the new resolution and restored 1.2.0. Tests cover add, remove, update and an unavailable yank reason [[cli-13](../packages/cli.md#cli-13)] [[cli-18](../packages/cli.md#cli-18)]. |
| F52 | `update.ts` and `settle.ts` report `Locked` for new entries, including dependencies [[cli-5](../packages/cli.md#cli-5)]. With identical existing requests and no lock, update and install wrote identical locks without editing `spex.yaml`. Install reported `Installed` [[cli-4](../packages/cli.md#cli-4)] [[cli-15](../packages/cli.md#cli-15)]. |

### Task 20 results for package command corrections

All four refusals remained on `ce080fb7`.
Pull request #505 improved reporting and version advice.
Pull request #509 improved removal of malformed or versioned names and guidance for a missing file.
Neither explained these cases.
The package guide covers each correction.
The command tests check exit 1, the diagnostic on standard error alone, unchanged project files and no registry calls [[cli-13](../packages/cli.md#cli-13)] [[cli-15](../packages/cli.md#cli-15)].

| Finding | Correction and evidence |
| --- | --- |
| F25 | `add.ts` identifies the project root even through a link and quotes the whole argument with a leading `@`. A subfolder worked, including `--path .` from inside it. Dropping the prefix kept the supplied version [[cli-2](../packages/cli.md#cli-2)]. The dependency and update cases share the corrections for F32 and F34. |
| F32 | `remove.ts` traces the current lock from a dependency through its parents to the direct requests for both `remove` and `rm` [[cli-3](../packages/cli.md#cli-3)]. Removing a dropped b and c when a alone needed them. With a and d, both were named and b and c stayed until d was also removed. A stale lock gave no removal advice based on old parents. |
| F34 | `update.ts` explains that update takes no name. Plain update moved b and c within range without editing the requests [[cli-5](../packages/cli.md#cli-5)]. An exact add made c a direct request at 1.0.0 and a repeat update kept it there [[cli-2](../packages/cli.md#cli-2)]. |

### Task 21 results for request review

Both findings remained on `ce080fb7`.
Pull request #505 changed request validation and #509 improved migration diagnostics.
Neither changed the request review steps.
Task 7 (`b7bdc651`) had already replaced “reader-chosen”, linked the guide and added conditional migration advice.
The package and upgrade guides now follow the source-specific steps below.
Packed CLI and library tests check the refusals without registry lookups or changes to the project [[cli-28](../packages/cli.md#cli-28)] [[environments-87](../packages/environments.md#environments-87)].

| Finding | Correction and evidence |
| --- | --- |
| F22 | `requests.ts` and `environment.ts` link the package page and call for edits only where a selection or obsolete alias key exists [[environments-80](../packages/environments.md#environments-80)] [[cli-13](../packages/cli.md#cli-13)]. Plain format 1 and format 2 with `select` both required review. Following the page to 1.0.0 and its `meta.yaml`, removing selections after comparison and changing `check` to `skills/check` where needed let explicit update replace the old lock and place the expected skills. |
| F36 | The same guidance names the local folder and explains when to run `spex migrate` from the root, review the copy and change the path. Git requests identify the revision and any subfolder [[cli-25](../packages/cli.md#cli-25)]. List and install preserved the mixed project. Migration kept the original intact and update locked the reviewed copy. A separate local Git replay locked the reviewed revision and subfolder and installed its skill. |

### Task 22 results for request review

Pull request #505 changed request validation.
Pull request #509 corrected the unreadable `spex.yaml` message and checked the migration manifest first.
On `ce080fb7`, neither batch covered lock read failures, nested migration inputs or a directory at the child manifest path.
The package guide now explains how to restore access and keep commands in the intended project.

| Finding | Correction and evidence |
| --- | --- |
| F38 | `environment.ts` and `list.ts` identify the blocked input and give the read remedy even on explicit update. `migrate.ts` names the entry within the supplied source and keeps copy failures distinct [[cli-13](../packages/cli.md#cli-13)] [[cli-24](../packages/cli.md#cli-24)]. Packed tests deny reads of each project file and a nested skill file and folder, check unchanged inputs and no partial copy, then restore access and retry [[cli-18](../packages/cli.md#cli-18)] [[cli-27](../packages/cli.md#cli-27)]. |
| F42 | `environment.ts` and `auth-target.ts` stop at a non-file in an eligible folder [[cli-1](../packages/cli.md#cli-1)]. From the child and a subfolder, list, both kinds of add, search and default account lookup refused before registry contact or edits. A regular manifest confined both adds to the child. The packed tests also distinguish file links from dangling links [[cli-15](../packages/cli.md#cli-15)]. |

### Task 23 results for request review

Both findings remained on `ce080fb7`.
Pull request #505 changed help text and terminal output but left migration and argument parsing unchanged.
Pull request #509 improved source and manifest diagnoses, printed removed metadata as YAML, moved warnings to standard error and added the review step.
The package and upgrade guides now explain how paths are resolved and when to copy comments.

| Finding | Correction and evidence |
| --- | --- |
| F39 | `run.ts` names only missing arguments. `commands/migrate.ts` rejects empty paths, distinguishes an absent source from a missing manifest and prints the supplied destination throughout [[cli-13](../packages/cli.md#cli-13)] [[cli-24](../packages/cli.md#cli-24)]. Packed tests cover both missing arguments, each empty argument, unchanged folders on refusal and relative and absolute destinations [[cli-27](../packages/cli.md#cli-27)]. |
| F40 | `lib/environment/migrate.ts` checks the document already parsed in `release.ts` and warns once to copy needed comments from the unchanged source [[environments-79](../packages/environments.md#environments-79)]. Library tests distinguish leading, inline, nested and trailing comments from literal hashes in scalar values [[environments-85](../packages/environments.md#environments-85)]. The packed CLI checks that the warning goes only to standard error [[cli-27](../packages/cli.md#cli-27)]. |

### Task 24 results for request review

Both findings reproduced on `ce080fb7` and `25dd4fde`.
Pull request #505 changed package reads.
Pull request #509 improved sign-in retry targets and refused logout for an unlisted Space.
Neither corrected these account reports.
The package guide explains the address, connection and device recovery steps.

| Finding | Correction and evidence |
| --- | --- |
| F58 | `lib/git-host.ts` checks device, token and account replies before retrying or clearing a sign-in [[git-host-31](../packages/git-host.md#git-host-31)]. Login and whoami now use the same HTTP status and version guidance as search and add, which already handled the static server correctly [[cli-13](../packages/cli.md#cli-13)]. Packed tests compare dropped connections, malformed replies and defined service errors [[cli-17](../packages/cli.md#cli-17)]. Bad refresh replies preserve the pair [[git-host-32](../packages/git-host.md#git-host-32)]. |
| F61 | `commands/logout.ts` reports remote sign-out only after a final HTTP 204. Unconfirmed revocation still clears the local sign-in and exits 1 with the selected service's device link [[cli-11](../packages/cli.md#cli-11)]. Packed tests cover a lost connection, refusal, unexpected HTTP 200, refresh followed by confirmation, separate registry and Space state and repeat logout [[cli-17](../packages/cli.md#cli-17)]. |

### Task 25 results for release notes and final verification

| Finding | Correction and evidence |
| --- | --- |
| F56 | The beta.2 sentence interrupted the fixes in both the beta.3 tag and `ce080fb7`. Neither #505 nor #509 removed it. The changelog keeps the beta qualifications with the affected fixes and separates package recovery, resolution, publication and sign-out from the tagged release. The repository changelog check in `scripts/release-notes.test.mjs` rejects detached beta qualifications [[release-6](../packages/release.md#release-6)] [[release-28](../packages/release.md#release-28)]. |

The 54 baseline rows and the dispositions above cover one high, 17 medium and 36 low findings.
The final check matched the report IDs to these tasks and their regression evidence, including the cases partly changed by earlier batches.
The replay used both resolver graphs, isolated registry, folder and Git projects, and local failure fixtures.
It checked successful remedies and preserved state on refusals, with the documented exception for local sign-out when revocation is unconfirmed.
The README, package guide and upgrade guide were checked with the published clients and the candidate [[documentation-5](../packages/documentation.md#documentation-5)].
The F09 checks for publication leave the approved rule for capturing a named release unchanged.
The placement guard distinguishes filtering a marker from an export copy from changing an agent folder.
Refreshed the publication and sign-out fault patches and checked that they still reproduce the forbidden cases [[environments-75](../packages/environments.md#environments-75)] [[storage-67](../packages/storage.md#storage-67)].
The final task commit records the tested tree, commands and results.

### Corrections from review of `18f46ff8`

- B1 keeps installation, path sources, archive reads and migration compatible with the tagged client. Export, preview and upload check translated structure and local item targets [[environments-94](../packages/environments.md#environments-94)]. The tests cover section links, both languages, missing peer targets and byte order marks.
- B2 records the requirements behind a conflict and jumps past unrelated choices [[environments-5](../packages/environments.md#environments-5)]. The deeper eight-parent graphs finish within 256 trials in both name orders. Tests cover the 49 conflicting releases, an exact pin closing a cycle and event loop progress on cached indexes [[environments-20](../packages/environments.md#environments-20)].
- B3 reports the higher parent that still fits the chosen requests and traces its missing indirect dependency through the intervening release [[cli-13](../packages/cli.md#cli-13)].
- B4 preserves retry and rate limit handling for temporary sign-in and account failures [[git-host-31](../packages/git-host.md#git-host-31)]. R5 distinguishes an absent Space credential from an unconfirmed revocation [[cli-11](../packages/cli.md#cli-11)].
- R6 incorporates `7eee1a5f`, separates the tagged 8.0.0 changes from unreleased fixes and gives an installable npm range starting at beta.4 [[documentation-3](../packages/documentation.md#documentation-3)].

The review correction commit records fresh verification, including comparison with exhaustive search on 21,000 graphs.
The original baseline and the dispositions of all 54 findings remain above.

### Review and delivery after implementation

Require clean independent review of the full diff from the merge base with `sublang-ai/spex` main through the candidate and passing evidence for all required checks at the final evaluated revision.
The planned base `ce080fb7` already includes the branch's starting commit `73c3fae4`.
Include the decision and its review fix in that review and in the single pull request to `main`.
Use signed commits with real versioned model credits [[git-4](../packages/git.md#git-4)] and keep AI footers and session links and IDs out of commits and the pull request [[git-7](../packages/git.md#git-7)].
Report each finding's disposition and the effects of #505 and #509 in the pull request.
Merge when `checks` and `artifact-policy` pass on the reviewed head ([DR-145](../decisions/145-merge-on-green.md)).
These review and delivery milestones remain separate from the numbered tasks.
Do not release or tag.
