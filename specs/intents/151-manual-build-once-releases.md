<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-151: Manual, build-once releases and minimal pull request checks

## Status

Implementation complete (2026-12-22).
Independent review and delivery remain pending.

## Intent

Make the workflows, scripts, tests and guides do what [DR-199](../decisions/199-release-gated-full-validation.md) and [DR-220](../decisions/220-tags-own-release-versions.md) decide.
A pull request runs only the minimal checks: the build, the spec lint, the script tests, the CLI tests and each guard the change affects, through the guard's scope of code or its own files.
The guard tool's own integration tests run on a pull request only when the change reaches that tool.
A release is started by hand, builds once, checks that package in full and only then tags and publishes it.
The specs were settled in `ae3a5788` and `13e930ec`, before this record.
They left the CLI tests and the guards out of a pull request's checks because the request did, and task 3 corrects them.

## Deliverables

- [x] The project's own package request is at format 2 with `sublang/playbooks` 21.0.0, in its own commit.
- [x] Every pull request runs the minimal checks under the unchanged name `checks`, the CLI tests and the guards its change affects among them [[release-34](../packages/release.md#release-34)] [[release-43](../packages/release.md#release-43)] [[release-44](../packages/release.md#release-44)] [[release-65](../packages/release.md#release-65)].
- [x] One definition of the full checks serves a release and a manual start of the CI workflow, building the package once [[release-34](../packages/release.md#release-34)] [[release-48](../packages/release.md#release-48)].
- [x] `release.yml` starts only by hand and tags and publishes only the package its full checks passed on [[release-8](../packages/release.md#release-8)] [[release-18](../packages/release.md#release-18)].
- [x] The guides describe the new checks and releases ([DR-263](../decisions/263-documentation-follows-the-source.md)).
- [x] The full checks have passed on GitHub, on every supported platform, for this change.

## Tasks

If a task shows a spec to be wrong or incomplete, correct the spec in the same commit.

1. [x] Commit the owner's pending changes to `spex.yaml` and `spex.lock` as they stand, with nothing else but this record's progress.
2. [x] Let the installed-package tests take a given archive.
   - `scripts/cli-smoke.mjs` and `installPackedCli` in `src/testing/packed-cli.test.ts` install the archive they are given and pack one only without it [[release-20](../packages/release.md#release-20)] [[release-34](../packages/release.md#release-34)].
   - Cover the smoke's half as [[release-62](../packages/release.md#release-62)] asks.
3. [x] Separate the full checks from the pull request's checks.
   - Correct the specs first: a pull request runs the CLI tests and each guard whose scope of code the change affects ([DR-199](../decisions/199-release-gated-full-validation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-264](../decisions/264-checks-for-skills-and-documentation.md), [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)).
   - Skill Atlas in Chromium moves to the full checks, since the agreed list of a pull request's checks does not hold it.
   - Add a reusable workflow for the full checks: one build, then the platform matrix and the Linux-only checks on its archive [[release-34](../packages/release.md#release-34)] [[release-49](../packages/release.md#release-49)].
   - Add `npm run verify:affected`, which selects the guards [[release-65](../packages/release.md#release-65)], and use `npm run test:affected` for the CLI tests [[release-43](../packages/release.md#release-43)].
   - Reduce `ci.yml` to the unconditional `checks` job, with a manual start that also calls the full checks [[release-44](../packages/release.md#release-44)] [[release-48](../packages/release.md#release-48)].
   - Point the validation in `release.yml` at the full checks, so that it keeps working until task 4.
   - Remove `scripts/guard-records.mjs` with its tests and the pull request mode of `scripts/ci-scope.mjs` [[release-63](../packages/release.md#release-63)].
   - Bring the audits up to [[release-33](../packages/release.md#release-33)] and [[release-47](../packages/release.md#release-47)].
   - Boss then added a guard's own files, such as its model, translations, proofs, binding, kept faults or records, to what selects the guard.
     Settle that in the specs, `npm run verify:affected` and its tests, in a second commit [[release-65](../packages/release.md#release-65)].
4. [x] Start releases by hand.
   - Rewrite `release.yml` in place for the commit, version and migration outcome it is given, with the tag, npm and GitHub steps after the full checks [[release-8](../packages/release.md#release-8)] [[release-11](../packages/release.md#release-11)] [[release-19](../packages/release.md#release-19)] [[release-55](../packages/release.md#release-55)].
   - Have the version, notes and archive scripts take a version and refuse one already used, without needing its tag [[release-16](../packages/release.md#release-16)].
   - Remove the pushed-tag trigger and the trial tag.
   - Bring the tests up to [[release-28](../packages/release.md#release-28)], [[release-45](../packages/release.md#release-45)], [[release-46](../packages/release.md#release-46)], [[release-54](../packages/release.md#release-54)] and [[release-59](../packages/release.md#release-59)], running the workflow's own shell steps against scratch repositories and stand-ins for `npm` and `gh`.
5. [x] Update the documentation.
   - Rewrite `docs/releases/tag-driven-publishing.md` under a name that fits, with its links, and `docs/release-smoke.md`.
   - Correct what `README.md`, `docs/guards.md` and `docs/guard-candidates/reference.md` say of this repository's CI, keeping the advice to other projects.
   - Note in `CHANGELOG.md` what a CLI user can notice.
6. [x] Prove the full checks on GitHub and close this record.
   - Push the branch and start the CI workflow by hand on it, as Verification describes.
   - Fix what fails. Where a fix needs GitHub to test it, try it on a temporary branch and delete that branch afterwards.
   - Run every check under Verification, then record the results here and complete the deliverables.

## Obligations

| The request asks for | Where it is met |
| --- | --- |
| Minimal pull request checks, with the CLI tests and each guard whose scope of code the change affects | Task 3 |
| The same `spex verify` for a guard whose own files the change touches, decided first and in one commit of its own | Task 3, its second commit |
| The guard tool's own integration tests on a pull request only when the change reaches that tool | Task 3 |
| One manual release for a commit on `main` and a version, building once and checking that package on every platform before the tag, npm and GitHub | Tasks 2, 3 and 4 |
| A pushed tag starts nothing, and a failed check leaves no tag and publishes nothing | Task 4 |
| The release covers what pull requests skip, the full verification of every guard and the other platforms among it | Task 3, proved in task 6 |
| `release.yml` and the required check names stay, and no repository setting changes | Tasks 3 and 4 |
| Specs settled first | `ae3a5788` and `13e930ec`, corrected in task 3 |
| Documentation | Task 5 |
| `spex.yaml` and `spex.lock` in a separate commit | Task 1 |
| Only affected tests locally, full suites on CI | Verification |
| No tag, release run or publication | Every task, confirmed in task 6 |
| One pull request, merged when its checks pass, without an attribution footer | Delivery |

## Verification

Use Node 22, as CI does.

### After every task

```sh
npm run build
node dist/cli.js lint
npx --yes -p node@22 -c 'npm run test:scripts'
```

### Task 1

Copy `spex.yaml` and `spex.lock` into an empty Git repository outside the project.
Run `node <project>/dist/cli.js install` there with `SPEX_HOME` naming an empty folder.
It exits 0 and leaves both files unchanged.

### Task 2

```sh
npx --yes -p node@22 -c 'npm run test:affected'
```

- Pack the build once, then run the smoke and one installed-package suite, `dist/package-build.integration.test.js`, with that archive given. Both pass and pack nothing.
- Run `npm run smoke` without an archive. It passes.

### Task 3

```sh
npx --yes -p node@22 -c 'npm run test:affected'
npx --yes -p node@22 -c 'npm run verify:affected'
```

- Neither runs the guard tool's own tests nor a guard here, since this change reaches neither that tool nor a guard's code or files.
- In a copy of the repository outside the project, commit a comment in `src/lib/environment/agent-folders.ts`, which only the guard `environments-77` names as its code, and run `npm run verify:affected` with Java and the proof system.
  It verifies that guard alone, and it passes.
- In another such copy, commit a comment in one of that guard's translations and run it again.
  It verifies that guard alone, checking its model and proofs afresh, and it passes.
- In such a copy, pack the build and unpack the archive and the compiled tests over a checkout without a build, as the full checks do.
  `spex lint` and an installed-package suite pass there.

### Task 4

```sh
npx --yes -p node@22 -c 'node --test scripts/release-*.test.mjs'
```

- In a copy of the repository outside the project, run the `package` job's own steps with an unused version, `8.1.0-beta.1`.
  The archive carries that version, and only the root version in `package.json` and `package-lock.json` changes.
- In that copy, `npm publish --dry-run` accepts the archive with the workflow's own path and flags, `--provenance` aside.
- `node scripts/release-notes.mjs notes` refuses 8.0.0 and prepares notes for 8.1.0 from what GitHub and npm really hold, writing nothing to either.

### Task 5

- Every link in the changed guides leads to a file and heading that exist, and nothing outside this record names the old release guide.
- `gh workflow run --help` and the workflows' own inputs accept the documented commands, which are not run.
- In a copy of the repository outside the project, the documented steps to build a version and to smoke a given archive work as written.

### Before the push in task 6

```sh
npm run prepush
```

This needs Java 11 or later.
Where the machine has none, put one on `PATH` for the run from a folder outside the project.

### On GitHub in task 6

```sh
git push -u origin release-on-manual-start
gh workflow run ci.yml --repo sublang-ai/spex --ref release-on-manual-start
gh run list --repo sublang-ai/spex --workflow ci.yml --event workflow_dispatch --branch release-on-manual-start
gh run watch <run> --repo sublang-ai/spex --exit-status
```

- Every job succeeds and none is skipped: the pull request's checks, the single build, the CLI suite on Linux and macOS with Node 22 and 24 and on Windows with Node 22, Skill Atlas in Chromium on Linux and macOS, the script tests, `spex verify --full` and the installed smoke.
- The logs show the suites and the smoke installing the archive of that single build.
- The files the run tested are those of the final commit, apart from this record.

### Nothing released

- `git ls-remote --tags origin` lists the same tags as before this work, the newest CLI tag being `cli-v8.0.0`.
- `gh run list --repo sublang-ai/spex --workflow release.yml` shows no run newer than 51005515473.
- npm's newest `@sublang/spex` version is 8.0.0.

### Results of task 6

Run on `2cded9af`, whose files are those of the final commit apart from this record.

| Check | Result |
| --- | --- |
| Tasks 1 to 5, every procedure above, on clean copies with Node 22 | All pass. Script tests: 264. Affected CLI tests: 684, with 6 skipped by platform. Each of the two changed copies verifies `environments-77` alone, and it passes. |
| `npm run prepush` | 13 of 13 guards pass, clean. |
| [CI run 51116609807](https://github.com/sublang-ai/spex/actions/runs/51116609807), started by hand | All ten jobs succeed and none is skipped. |
| One build | The seven jobs that use the archive record the same digest for it, `9568ce8c`: one uploads it and six download it. The CLI suites and the smoke name that archive. |
| Nothing released | The same tags, no release run newer than 51005515473 and npm at 8.0.0. |

- The three macOS jobs passed on the run's third attempt.
  In the first two GitHub had no macOS machine free, so they never started; the other seven passed on the first and were not repeated.
- `npm run prepush` rewrites the check records of `environments-71` and `environments-73`, which were already behind the code on `main`.
  They are left as they are, since this change does not reach those guards.

### Delivery

These steps follow the tasks and are not part of them.

- An independent review covers the whole diff from the merge base with `main`.
- One pull request to `sublang-ai/spex` targets `main`, carries no attribution footer and merges when `checks` and `artifact-policy` pass on its head.
- If a later commit changes what the full checks run or test, start the CI workflow again and have it pass before the merge.
