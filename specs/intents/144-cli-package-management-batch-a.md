<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-144: CLI package management, batch A

## Status

Completed (2026-12-19).

## Intent

Resolve the 24 batch A findings in the Spex CLI, starting with loss of the author's original spec.
Read `../.spex-rsi/e2e/findings-spex-A.md` relative to the checkout in full, in place, and keep it outside the repository.
Use the smallest fix for each defect, retain and explain behavior the specs require, and keep the resolver's selection rules.
Add no command or option unless a finding cannot be fixed without one.
Leave the registry, releases, tags, versions, the checkout's `.claude/` and the real `~/.spex` alone.

## Deliverables

- [x] A result for every reproduction on the unchanged CLI, with the evidence for each disposition (task 1).
- [x] Priorities 1–5 covered by fixes, regression tests, specs and user guidance (tasks 2–8).
- [x] Resolution and lock failures explained with a recovery that works, and yanks visible to consumers (tasks 9–13).
- [x] Request changes, empty installs, folder skills and language choices covered (tasks 14–17).
- [x] All delivered findings checked against the candidate, with any remaining work named (task 17 or the first delivery after task 8).

## Tasks

Each numbered task is one commit.
For each fix, reconcile the affected behavior and verification in `specs/packages/cli.md` and `environments.md`, add integration coverage and update the affected README, guides and help in the same task.
Keep the usage block and its verbatim tests in step [[cli-21](../packages/cli.md#cli-21)].
Record each finding's correction or evidence for keeping the behavior, including the checks run, in its commit.

1. [x] Reproduce all 24 findings before changing code. Record concise results by ID here, including any difference from the report and the governing spec for behavior kept by design.
2. [x] E34 — Skip Spex placements when finding the author's original on refresh. If absent, report it and preserve the exported spec [[cli-23](../packages/cli.md#cli-23)]. Check marker handling against `lint.md` [[lint-9](../packages/lint.md#lint-9)] and update affected items and tests.
   The packed CLI and both scratch replays preserved the original and its language [[cli-26](../packages/cli.md#cli-26)].
   Export reuses the existing placement marker [[environments-41](../packages/environments.md#environments-41)] and lint's first-line parser, leaving the map exemption unchanged [[lint-9](../packages/lint.md#lint-9)].
3. [x] E40 — Handle an unwritable project and an unwritable spec destination. Leave the prior request and lock intact on these failed adds, preserve concurrent edits and name the file and remedy on add, install and remove.
   Both permission replays preserved the input bytes and all four retries succeeded after restoring write access [[cli-18](../packages/cli.md#cli-18)].
   The spec placement failure left the committed package tree in place [[environments-7](../packages/environments.md#environments-7)].
4. [x] E55 — Report an overtaken package swap or placement as a conflict naming the changed file or folder [[environments-7](../packages/environments.md#environments-7)]. Keep the winning installation intact.
   One pair and 15 triples produced 19 successes and 28 conflicts naming `.spex/packages` [[cli-18](../packages/cli.md#cli-18)].
   Every round and retry matched a single install, including both skill ownership records, with no staged or obsolete trees left behind [[environments-21](../packages/environments.md#environments-21)].
5. [x] E35 — Render each search result on one line without emitting publisher-controlled terminal controls. Preserve the query and ordinary text.
   The packed CLI and the scratch replay kept each package and its versions together, removed terminal controls and preserved ordinary Unicode text and spacing [[cli-15](../packages/cli.md#cli-15)].
   The registry received the unchanged query without a limit [[environments-81](../packages/environments.md#environments-81)].
6. [x] E17 — Give a working refresh path after a skill's declared name changes. Exercise implicit refresh and explicit `--skill` and preserve the old entry.
   Both refusals left the project and export unchanged. Restoring the name refreshed the existing skill. Exporting the renamed folder added the new skill to `main` and kept the old skill and its companions intact [[cli-26](../packages/cli.md#cli-26)].
7. [x] E18 — Reject invalid UTF-8 in `meta.yaml` locally during both publish preview and publication, identifying the file and encoding before upload.
   Both commands refused the lone `0xE9` without contacting the registry or changing project files. Saving the same description as UTF-8 allowed preview and publication [[cli-16](../packages/cli.md#cli-16)].
   The release reader checked the bytes even in a comment and accepted a correctly encoded U+FFFD [[environments-19](../packages/environments.md#environments-19)].
8. [x] E01, E61 — Report adding a transitive package directly, changing a requirement including a prerelease, and removing an unlocked request even when selected versions stay put. Reserve “Nothing changed.” for a true no-op.
   E01 reported the new direct request and the caret at 1.1.0. E61 reported the caret at 1.2.0-beta.1. Both kept the selected versions and updated the request digest. Repeating either caret left the files untouched [[cli-15](../packages/cli.md#cli-15)].
   Removing an unlocked request changed only `spex.yaml`. Removing a direct request still needed by another package named that package [[cli-3](../packages/cli.md#cli-3)]. A repeated add reported a lock refresh, reinstall or placement repair when needed [[cli-2](../packages/cli.md#cli-2)].
9. [x] E05, E46, E67, E56 (versions) — Distinguish missing exact versions, unmatched ranges, prereleases and yanked-only choices, direct or transitive. Show usable candidates where available and distinguish command arguments from saved requests.
   E05 and the version cases of E56 now use the original index to explain the failed requirement and name the requiring package for a dependency [[environments-20](../packages/environments.md#environments-20)].
   E46 attributed the version to the add argument. E67 showed actual prerelease and yanked pins. With empty and warm stores, all 52 refusals left the project unchanged and all 52 corrections succeeded [[cli-18](../packages/cli.md#cli-18)].
10. [x] E06, E07, E13 — Group real conflicts by package with each requirer's version and requirement. Identify the parent of a missing dependency, including folder sources, and name the package and valid form for malformed requests.
    E06 grouped three candidate requirements under one dependency, retaining the release behind each. E07 kept the registry's answer and identified the requiring release [[environments-20](../packages/environments.md#environments-20)], pointing to the manifest for a folder.
    E13 named the package and showed version examples or a corrected mapping. All 14 refusals left the project untouched and all 14 corrections worked [[cli-18](../packages/cli.md#cli-18)].
11. [x] E56 (placement) — Explain skill collisions and bad aliases separately from version conflicts. Name both providers and how to alias the skill, or list the public paths an alias may target.
    The collision named both providers of `co-check`. Aliasing the saved provider let the add succeed. For the private helper, install listed the two public paths and accepted either a corrected key or removal of the alias [[cli-18](../packages/cli.md#cli-18)].
    All five refusals preserved the project. The two version messages stayed unchanged, and the corrected placements kept the selected releases [[environments-20](../packages/environments.md#environments-20)].
12. [x] E57, E11 — Explain a yank and its reason when available on add, install, list and update, including keeping or moving off a locked version. Preserve exact and locked use and range exclusion [[environments-5](../packages/environments.md#environments-5)].
    E57 showed the yank and reason on list and the next locked install without an install request to the registry. Update preserved the project and named active 1.0.0. Setting that version in `spex.yaml` let update succeed [[cli-13](../packages/cli.md#cli-13)].
    E11 warned on exact add, warm and cold install, an unchanged exact update and a dependency moving from 1.2.0 to 1.1.0. Bare add named the yanked release and reason. All 12 replay commands gave the expected result [[cli-18](../packages/cli.md#cli-18)].
13. [x] E08, E59, E10 — Distinguish a missing locked version from a missing package and identify lock versus registry digests and inventory differences. Give consistent recovery in install and list without recommending an install that must fail.
    E08 named the unavailable locked version on a registry refusal and the conflicting manifest version with stored files. E59 gave the same cause and recovery in list and install for each case [[cli-13](../packages/cli.md#cli-13)].
    E10 labeled both digests and identified files missing on either side, including an omitted README with a cached inventory [[environments-21](../packages/environments.md#environments-21)]. In 56 replay commands, 16 refusals preserved the project and update repaired all eight locks. Restoring the lock from Git also worked for all five edits tested [[cli-18](../packages/cli.md#cli-18)].
14. [x] E04 — Show the old and new requirements on bare re-add across majors, keeping the caret write [[cli-2](../packages/cli.md#cli-2)].
    Re-adding `de-org/a` reported `^1.0.0 → ^2.0.0` in `spex.yaml` separately from `1.1.0 → 2.0.0` installed. Both dependencies stayed locked. Repeating the bare add printed `Nothing changed.` and rewrote nothing [[cli-15](../packages/cli.md#cli-15)].
15. [x] E62 — Avoid creating empty agent folders and remove empty placement manifests after the last skill leaves. Preserve user files and required lock, install and line-ending records.
    An empty install made neither agent folder. Removing the last skill dropped both manifests and kept the reader's files, lock, install record and LF rules. Repeating each install rewrote nothing [[cli-15](../packages/cli.md#cli-15)]. A playbook alone needed only Claude Code's folder. An earlier empty manifest was removed once [[environments-22](../packages/environments.md#environments-22)].
16. [x] E70 — Explain in the guide and command help that agents see copied skills and how to refresh them with `spex install` after editing a live folder.
    The package guide and `spex add --help` give the refresh command, and install help names the copies [[cli-21](../packages/cli.md#cli-21)]. After a `SKILL.md` edit, list showed the previous placement. Install refreshed all three copies without changing the requests or lock. A repeat rewrote nothing [[cli-15](../packages/cli.md#cli-15)].
17. [x] E36 — Show the chosen spec language or original on add, install, update and list. Explain fallback and available tags while retaining exact tag matching [[environments-82](../packages/environments.md#environments-82)]. Complete the candidate checks and record the dispositions.
    The packed CLI reported the release's tag spelling on a whole match. Changing only the preference could switch the text at the same version. Until the copy was refreshed, list gave the install command [[cli-15](../packages/cli.md#cli-15)].
    A partial match in either direction kept the original and named the available tags. A matching original or no preference needed no warning [[environments-88](../packages/environments.md#environments-88)].
    The full candidate replay covered all 24 findings. The dispositions in tasks 2–16 held, including the caret rewrite and the exclusion of yanked versions from ranges. No batch A finding remains.

### Task 1 baseline

Built the unchanged CLI from `fb35b94` with Node 25.8.0 and ran it in fresh projects with scratch homes, local folders and the test registry on loopback.
Exit codes exclude fixture setup.
Outside E40 and E55, commands that exited 1 left project files unchanged.

| Finding | Exit | Observation |
| --- | --- | --- |
| E34 | 0 | Refresh read `specs/packages/rx.md` and copied the placement marker into the exported original in both runs. With `zh-Hans` it also replaced the English body with Chinese. The manifest still said `en` and both dry runs passed. |
| E40 | 1 | In a read-only project, add, install and remove exposed `EACCES`, temporary paths and retry advice without changing files. With only `specs/` read-only, add failed the same way but changed both `spex.yaml` and `spex.lock` and installed the package without its spec placement. |
| E55 | 0, 1 | Two concurrent installs both passed. In 15 rounds of three, 33 succeeded, 9 exposed `ENOTEMPTY` and staging paths on rename, and 3 reported conflicts. None reported `ENOENT`. Four rounds left empty agent manifests beside placed skills [[environments-78](../packages/environments.md#environments-78)], including one with three successes. Another left a staged skills tree. |
| E35 | 0 | Search returned three raw escapes, a bell, a newline splitting the description and a tab. No project files changed. |
| E17 | 1 | After renaming the skill in its frontmatter, both refresh and the suggested explicit `--skill` gave the same refusal and left the export untouched. |
| E18 | 0 | Publish preview listed the files despite byte `0xE9` before a newline in the manifest description. Strict UTF-8 decoding rejected it. The preview made no edits or uploads. |
| E01 | 0 | Promotion and a same-version caret rewrite changed both request and lock. Removing an unlocked request changed only `spex.yaml`. All printed “Nothing changed.” as did a genuine no-op. The reported `^1.0.0` selected 1.1.0 and announced it, so the same-version case used `^1.1.0`. |
| E61 | 0 | Switching from exact `1.2.0-beta.1` to its caret kept the version, changed both files and printed “Nothing changed.” |
| E05 | 1 | A missing version, an unmatched range, prereleases alone and yanked matches alone all gave “no version fits every package” with a warm or empty store, including failing dependencies. |
| E46 | 1 | Add attributed the unsaved `9.9.9` argument to `spex.yaml` and offered “change or remove one”. |
| E06 | 1 | A real conflict repeated the dependency for three candidate requirements without naming the requirer's versions. |
| E07 | 1 | Add, install and update named the missing dependency without its parent, version or requirement for both registry and folder parents. The parent was also missing when signed in. |
| E13 | 1 | Install omitted the package for `>=1.0.0` and called a scalar request “not a mapping” without giving the accepted form. |
| E56 | 1, 0 | Missing versions, yanked matches, a skill collision and an alias outside `main` all got the version-conflict heading and the same advice. Valid aliases resolved both placement errors. |
| E67 | 1 | Bare add called both prerelease-only and all-yanked packages unreleased, offering a placeholder without candidates. |
| E08 | 1 | With a nonexistent version in the lock, install reported a missing or private package with an empty store and a version or `main` mismatch with a warm store. Neither named the locked version. |
| E59 | 0, 1 | With installed files retained, list reported “not installed” and advised install after a digest or version edit. Install failed repeatedly. Update repaired both locks and exited 0. |
| E10 | 1, 0 | A changed skill digest and an extra locked file missing from the release produced repeatable inventory errors ending in retry with either store. The message called the lock digest “expected” without naming its source. Update restored the lock. Omitting the README from the lock instead passed warm and failed cold. |
| E57 | 0, 1 | After a yank, list, locked install and exact add gave no warning. Update with no eligible version gave the generic conflict and left the lock intact. Keep range exclusion [[environments-5](../packages/environments.md#environments-5)]. |
| E11 | 0, 1 | A pre-yank dependency lock downgraded from 1.2.0 to 1.1.0 on update, with no reason. Exact add and locked reinstall also omitted the yank. Bare add with every version yanked failed as “no released version”. Keep exact and locked use [[environments-5](../packages/environments.md#environments-5)]. |
| E04 | 0 | Bare re-add announced the selected version change but silently rewrote `^1.0.0` to `^2.0.0` and replaced the lock. Retain the caret write [[cli-2](../packages/cli.md#cli-2)]. |
| E62 | 0 | Empty install created both agent folders with empty export manifests. Removing the last skill left both manifests. Keep the lock, install record and LF rules [[cli-4](../packages/cli.md#cli-4)] [[environments-7](../packages/environments.md#environments-7)] [[environments-44](../packages/environments.md#environments-44)]. |
| E70 | 0 | After a folder edit, list showed the skill as placed without guidance. Install refreshed all three stale copies. Keep live sources and copied placements [[environments-7](../packages/environments.md#environments-7)] [[environments-8](../packages/environments.md#environments-8)]. |
| E36 | 0 | A folder release placed `zh-Hans`, then the original after an update left only other Chinese tags. Requesting `zh` with only `zh-Hans` also placed the original. Add, install, update and list omitted the choice. Retain whole-tag matching [[environments-82](../packages/environments.md#environments-82)]. |

## Verification

From the checkout root, set `export SPEX_HOME="$(mktemp -d)"` before any check and use separate scratch projects and a disposable loopback registry as in `src/package-commands.integration.test.ts`.
Build with `npm run build` and use the absolute path to `dist/cli.js` with Node for the report's `spex`.
On the starting source at `fb35b94cb3e77f695d97a226cbd4f679c569e8dd`, replay each report procedure with fresh paths and equivalent fixtures, recording exit status, output and file changes by ID.
On the candidate, replay the delivered cases and compare the results with the task outcomes.

- Compare original bytes and language metadata after refresh with and without a translation. Compare request and lock bytes before and after both permission failures.
- Run 15 rounds of three simultaneous installs, starting each round without installed files or placements. Check the final files and every exit. Inspect captured search output for escapes, bells and forged rows.
- Try the suggested recoveries on the failing fixtures. Check that errors omit runtime text and staging paths and recommend retry only when it can help [[cli-13](../packages/cli.md#cli-13)].
- Test missing versions and mismatches with warm and empty stores. Yank a fixture after locking it and exercise both a downgrade to an eligible version and no eligible version.
- Compare the documented commands and results with the build, including unchanged selection rules, true no-ops, removal of the last skill, a folder edit followed by install and a language preference with only partial matches.

Run `spex lint` with the checkout's CLI after spec changes and `npm test` on the built candidate, including the packed CLI, verbatim usage and environment suites.
Run `npm run prepush` before pushing and include any affected guard checks and records, leaving any required owner approval to the owner.

### Delivery

Target one pull request to `sublang-ai/spex` on `main` without an issue.
If the full batch is too large, complete the candidate checks for tasks 2–8 first and list the remaining IDs without closing their tasks.
Explain the retained behavior in the pull request.
Keep commits and pull request text free of session references and AI footers, with actual model IDs only in the required commit credits [[git-4](../packages/git.md#git-4)].
Require clean independent review of the full change from the merge base with `main` through the candidate, including any authorized work present at branch creation, and passing evidence for all required checks at the final evaluated revision.
Merge only on green.
