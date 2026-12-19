<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-144: CLI package management, batch A

## Status

Planned (2026-12-19).

## Intent

Resolve the 24 batch A findings in the Spex CLI, starting with loss of the author's original spec.
Read `../.spex-rsi/e2e/findings-spex-A.md` relative to the checkout in full, in place, and keep it outside the repository.
Use the smallest fix for each defect, retain and explain behavior the specs require, and keep the resolver's selection rules.
Add no command or option unless a finding cannot be fixed without one.
Leave the registry, releases, tags, versions, the checkout's `.claude/` and the real `~/.spex` alone.

## Deliverables

- [ ] A result for every reproduction on the unchanged CLI, with the evidence for each disposition (task 1).
- [ ] Priorities 1–5 covered by fixes, regression tests, specs and user guidance (tasks 2–8).
- [ ] Resolution and lock failures explained with a recovery that works, and yanks visible to consumers (tasks 9–13).
- [ ] Request changes, empty installs, folder skills and language choices covered (tasks 14–17).
- [ ] All delivered findings checked against the candidate, with any remaining work named (task 17 or the first delivery after task 8).

## Tasks

Each numbered task is one commit.
For each fix, reconcile the affected behavior and verification in `specs/packages/cli.md` and `environments.md`, add integration coverage and update the affected README, guides and help in the same task.
Keep the usage block and its verbatim tests in step [[cli-21](../packages/cli.md#cli-21)].
Record each finding's correction or evidence for keeping the behavior, including the checks run, in its commit.

1. [ ] Reproduce all 24 findings before changing code. Record concise results by ID here, including any difference from the report and the governing spec for behavior kept by design.
2. [ ] E34 — Skip Spex placements when finding the author's original on refresh. If absent, report it and preserve the exported spec [[cli-23](../packages/cli.md#cli-23)]. Check marker handling against `lint.md` [[lint-9](../packages/lint.md#lint-9)] and update affected items and tests.
3. [ ] E40 — Handle an unwritable project and an unwritable spec destination. Leave the prior request and lock intact on these failed adds, preserve concurrent edits and name the file and remedy on add, install and remove.
4. [ ] E55 — Report an overtaken package swap or placement as a conflict naming the changed file or folder [[environments-7](../packages/environments.md#environments-7)]. Keep the winning installation intact.
5. [ ] E35 — Render each search result on one line without emitting publisher-controlled terminal controls. Preserve the query and ordinary text.
6. [ ] E17 — Give a working refresh path after a skill's declared name changes. Exercise implicit refresh and explicit `--skill` and preserve the old entry.
7. [ ] E18 — Reject invalid UTF-8 in `meta.yaml` locally during both publish preview and publication, identifying the file and encoding before upload.
8. [ ] E01, E61 — Report adding a transitive package directly, changing a requirement including a prerelease, and removing an unlocked request even when selected versions stay put. Reserve “Nothing changed.” for a true no-op.
9. [ ] E05, E46, E67, E56 (versions) — Distinguish missing exact versions, unmatched ranges, prereleases and yanked-only choices, direct or transitive. Show usable candidates where available and distinguish command arguments from saved requests.
10. [ ] E06, E07, E13 — Group real conflicts by package with each requirer's version and requirement. Identify the parent of a missing dependency, including folder sources, and name the package and valid form for malformed requests.
11. [ ] E56 (placement) — Explain skill collisions and bad aliases separately from version conflicts. Name both providers and how to alias the skill, or list the public paths an alias may target.
12. [ ] E57, E11 — Explain a yank and its reason when available on add, install, list and update, including keeping or moving off a locked version. Preserve exact and locked use and range exclusion [[environments-5](../packages/environments.md#environments-5)].
13. [ ] E08, E59, E10 — Distinguish a missing locked version from a missing package and identify lock versus registry digests and inventory differences. Give consistent recovery in install and list without recommending an install that must fail.
14. [ ] E04 — Show the old and new requirements on bare re-add across majors, keeping the caret write [[cli-2](../packages/cli.md#cli-2)].
15. [ ] E62 — Avoid creating empty agent folders and remove empty placement manifests after the last skill leaves. Preserve user files and required lock, install and line-ending records.
16. [ ] E70 — Explain in the guide and command help that agents see copied skills and how to refresh them with `spex install` after editing a live folder.
17. [ ] E36 — Show the chosen spec language or original on add, install, update and list. Explain fallback and available tags while retaining exact tag matching [[environments-82](../packages/environments.md#environments-82)]. Complete the candidate checks and record the dispositions.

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
