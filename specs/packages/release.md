<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# release: Release Workflow

## Intent

This spec defines release workflow rules for the project.

## External Behavior

### Versioning

#### release-1

The project shall follow Semantic Versioning [[1]]: `MAJOR.MINOR.PATCH` where MAJOR indicates breaking changes, MINOR indicates new features, and PATCH indicates bug fixes.

#### release-2

The version in the released CLI package's `package.json` shall equal the version its release was started for, injected during release preparation rather than requiring a version-only source commit [[release-16](#release-16)] ([DR-220](../decisions/220-tags-own-release-versions.md)).

### Changelog

#### release-3

All notable changes to a release channel shall be documented in that channel's `CHANGELOG.md` at the repository root following the Keep a Changelog [[2]] format.

#### release-4

When developing a release's changes, the developer/agent shall document notable changes in the channel's `[Unreleased]` section without requiring a new version-specific commit solely to publish [[release-5](#release-5)].

#### release-5

When assembling release notes, the release workflow shall use a non-empty exact-version changelog section if present, otherwise generate notes from commits since the most recently published same-channel ancestor release, linking the source commit and comparison range, without reusing `[Unreleased]` or treating draft releases and unpublished tags as release boundaries ([DR-220](../decisions/220-tags-own-release-versions.md)):

- a stable CLI release takes its changes since the preceding stable CLI release, including changes first published in an intervening beta;
- without a published ancestor it identifies the first release on that channel's history and its source commit;
- with no new source commits it explicitly reports the empty range;
- generated summaries omit source branch names from GitHub merge subjects;
- an exact-version section is optional, and existing historical sections remain unchanged.

#### release-6

Changelog entries shall appear under `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` and `Security` in that order, with any note about an affected beta kept within the entry for the fix it describes.

### Release Process

#### release-7

When a release publishes `@sublang/spex` to npm, the workflow shall publish it under `latest` for a version `MAJOR.MINOR.PATCH` and under `next` for `MAJOR.MINOR.PATCH-beta.N` ([DR-056](../decisions/056-release-naming.md), [DR-255](../decisions/255-two-repositories-spex-and-spex-ide.md)).

#### release-8

When a maintainer starts the release workflow by hand for a commit, a version and the outcome of the live migration smoke [[release-24](#release-24)], the workflow shall release that commit in the following order, each step only once the one before has succeeded ([DR-199](../decisions/199-release-gated-full-validation.md)):

1. Check the request [[release-16](#release-16)], then prepare the notes [[release-5](#release-5)] and check them with the source commit [[release-55](#release-55)].
2. Run the full checks, which build and pack the package once [[release-18](#release-18)].
3. Create the release tag [[release-19](#release-19)].
4. Publish the archive the full checks passed on to npm [[release-7](#release-7)].
5. Create the GitHub release with that archive [[release-11](#release-11)].

- No other event starts a release, a pushed tag included.
- Running a failed step from 3 on again takes the same archive and repeats no step that succeeded.

#### release-9

When the release workflow publishes to npm, it shall use the `--provenance` flag for supply chain security and authenticate via npm OIDC trusted publishing:

- provenance generates a signed attestation linking the package to its source repository and build;
- npm's trusted publisher is bound to the file name of the workflow a maintainer starts, so that workflow stays `.github/workflows/release.yml`;
- static npm tokens are not used.

#### release-10

When the release workflow publishes a scoped package, it shall use `--access public` to ensure public availability.

#### release-11

When the release workflow has published to npm, it shall create a GitHub release for the release tag [[release-19](#release-19)] with the prepared notes [[release-5](#release-5)], the published archive attached and the channel's title ([DR-056](../decisions/056-release-naming.md)):

- CLI: `Spex CLI vMAJOR.MINOR.PATCH` for a stable release, `Spex CLI vMAJOR.MINOR.PATCH-beta.N` for a GitHub prerelease.

#### release-55

When preparing a CLI release, the workflow shall pass the artifact policy on the source commit [[git-8](git.md#git-8)] and exact prepared notes before the full checks [[release-18](#release-18)]:

- Require the source to be the commit the workflow's own run is on, which npm's provenance names [[release-9](#release-9)], and to be reachable from protected `main`, where the repository admits commits through the pull-request gate [[release-29](#release-29)].
- Reject AI credits and prohibited agent-session links, metadata fields, and AI attribution footers in the notes [[git-7](git.md#git-7)].

#### release-56

When the release audit runs for a GitHub release, it shall check the current title and notes of a published release for the same prohibited material as prepared notes [[release-55](#release-55)] and report any failure on the workflow run:

- On a publication or edit event GitHub delivers, use the event's release ID.
- On a maintainer dispatch on the default branch, use the requested release ID.

#### release-57

When a regular public release has shipped, maintainers shall preserve its source commit and the published references to it, allowing repairs to release text and to prerelease history where no published stable reference is changed.

#### release-18

When a release has been prepared, its workflow shall run the full checks [[release-34](#release-34)] on the released commit with only the deterministic release-version preparation [[release-16](#release-16)], permitting the release tag and any publication only if every one of them succeeds ([DR-199](../decisions/199-release-gated-full-validation.md)):

- a failed, cancelled or skipped check leaves no tag and publishes nothing;
- no prior CI run, local result or pull-request result substitutes for them;
- what follows them builds and packs nothing and repeats no check.

#### release-19

When the full checks of a release have succeeded [[release-18](#release-18)], the workflow shall create the tag `cli-v<version>` at the released commit, for a stable version or a numbered beta [[release-7](#release-7)], with the given outcome of the live migration smoke [[release-24](#release-24)] in its message; historical `vMAJOR.MINOR.PATCH` CLI tags remain release-history evidence and their URLs stay valid.

#### release-48

When a maintainer starts the CI workflow by hand on a branch, it shall run the full checks [[release-34](#release-34)] on that branch's commit, creating no tag and publishing nothing.

### Package Hygiene

#### release-12

The released package's `package.json` shall keep the published tarball to runtime files and gate publishing on a green build:

- the `files` field excludes test files and build artifacts not required at runtime from the published tarball, keeping every module its `exports` field names;
- the `prepublishOnly` script builds and runs tests for standalone publication; the release workflow may bypass that lifecycle only to publish the archive its full checks have passed on [[release-18](#release-18)].

#### release-13

When the full checks pack the archive [[release-34](#release-34)], they shall verify that it contains no test files and no source files that are not required at runtime.

#### release-14

The published package shall include a `README.md` that documents what the tool does, how to install it, and how to use it, kept up to date with the current feature set before each release.

### Pre-release Checklist

#### release-15

When choosing what to release, the developer/agent shall select an intended commit on `main` that contains the release workflow [[release-8](#release-8)] and the artifact publication gate [[release-55](#release-55)], without requiring a version-only PR, merge commit or prior CI run for that commit ([DR-220](../decisions/220-tags-own-release-versions.md)):

- start the workflow on `main` for its newest commit, or on a branch that points at an earlier one.

#### release-16

When preparing a release or any job that installs, validates or builds its source, the release tooling shall take the version solely from the one the release was started for and set only the root package manifest and corresponding lockfile versions before installation, consistently across jobs ([DR-220](../decisions/220-tags-own-release-versions.md)):

- a version is `MAJOR.MINOR.PATCH` or `MAJOR.MINOR.PATCH-beta.N`;
- source versions remain development defaults; no dependency resolution, lifecycle hooks, source commits or write-back occurs;
- a malformed version and incomplete package metadata fail before preparation writes;
- an existing `cli-v` tag of the version, GitHub release, including a draft, or npm version blocks the release without overwriting it; lookup errors block the release;
- the packed archive must carry the version.

#### release-17

When preparing a release, the developer/agent shall verify that the tarball contains only production files (e.g., via `npm pack --dry-run`).

#### release-20

When the installed CLI smoke runs, it shall install the archive it is given, or without one the archive it packs after the build and the spec lint, into an isolated prefix and exercise the documented fresh and upgrading user journeys through its `spex` executable, retaining the scratch directory of a failed stage.

#### release-61

When the installed smoke runs [[release-20](#release-20)], it shall exercise the commands needed by the guard skill [[agent-skills-13](agent-skills.md#agent-skills-13)]:

- Check the installed `verify` help for `--full`, `--revise` and `--output`, the installed `guard bundle` help for `--provers` and the installed `guard` help for `guard read` and `guard tools` [[cli-21](cli.md#cli-21)].
- Run `spex guard tools` [[guards-106](guards.md#guards-106)] for its three tools' lines, the proof system's naming `SPEX_TLAPM` where that is set.
- With `SPEX_TLAPM` set, approve a fixture guard [[guards-16](guards.md#guards-16)], verify it by name in full with retained statements [[guards-41](guards.md#guards-41)], write its provers' bundle [[guards-101](guards.md#guards-101)], read it with `spex guard read` [[guards-104](guards.md#guards-104)], then verify it again on deliberately faulty code without `--revise` [[guards-17](guards.md#guards-17)].

#### release-24

When preparing to start a CLI release, the developer/agent shall run the live migration smoke (`npm run smoke:migration`) — a real coding agent migrating the bundled previous-generation fixture with the packed CLI's printed prompt ([DR-022](../decisions/022-prompt-based-migration.md)) — and give its outcome when starting the release, which records it with the tag [[release-19](#release-19)]:

- the run gates on `spex lint` clean, every fixture item surviving under its new id, intent-record checkbox states preserved, and no `compositions/` directory remaining;
- a provider-side failure may be retried or waived with the reason recorded;
- a failure of the CLI, the prompt-driven migration, or the gates blocks the release.

### Merging into Main

#### release-29

When a pull request into `main` is ready, the maintainer shall ask for a merge on green, and the repository shall merge it with a merge commit once its CI `checks` [[release-44](#release-44)] and `artifact-policy` [[release-58](#release-58)] results succeed on the pull request's head, requiring no re-run for a later move of `main` ([DR-145](../decisions/145-merge-on-green.md), [DR-199](../decisions/199-release-gated-full-validation.md)):

- the native signed-commit rule covers repository branches, and `main` requires both status checks without requiring the branch to be up to date;
- a base branch is never deleted while a pull request still targets it;
- a conflicting pull request merges only once the branch merges `main` and its checks pass again on that head;
- where the repository can hold no protection, `npm run merge-on-green -- <number>` requires the latest successful results for both checks on the head, ignores dedicated policy statuses from pull requests to other branches, and rechecks the current title and description immediately before merging that head [[release-58](#release-58)].
- after the other checks succeed, the local merge helper waits for a pending artifact status and retries a missing artifact status for up to ten one-minute polls.

#### release-58

When a pull request opens, reopens, receives a new head, is edited or closes, the artifact policy shall refresh the applicable head statuses against current open pull requests:

- Run trusted code from the default branch without executing pull-request code or rerunning package validation.
- For `main`, serialize updates to `artifact-policy` per head, including the prior head after a move and the existing head after a close or retarget, and evaluate every open pull request that currently shares that head and targets `main`.
- For other base branches use a pull-request-specific status for the open pull request.
- Check the applicable pull requests' current titles and descriptions for the same prohibited material as prepared notes [[release-55](#release-55)], except that a description may carry AI attribution footers ([DR-145](../decisions/145-merge-on-green.md)), and every introduced commit for allowed AI attribution [[git-4](git.md#git-4)] [[git-7](git.md#git-7)].
- Use the native signed-commit ruleset in public repositories [[release-29](#release-29)] and require GitHub verification of every introduced commit in private repositories [[git-8](git.md#git-8)].

### CI

#### release-64

Repository workflows and composite actions shall pin each external action and reusable workflow to its full commit SHA.

#### release-30

When a push reaches a pull request's branch, the CI workflow shall cancel the run of the head that push supersedes and run the new head once regardless of changed paths, while preserving explicitly requested runs ([DR-145](../decisions/145-merge-on-green.md), [DR-199](../decisions/199-release-gated-full-validation.md)).

#### release-63

When selecting checks for `npm run prepush`, the repository shall select reduced checks exactly for a complete, nonempty set of eligible changes and standard checks otherwise ([DR-264](../decisions/264-checks-for-skills-and-documentation.md)):

- Require a non-shallow checkout and compare `HEAD` with its unique merge base with local `origin/main`. Include staged, unstaged and nonignored untracked changes separately so one cannot hide another.
- Include additions, deletions and both sides of renames. Require nonexecutable regular files (Git mode `100644`) on each side where present.
- Eligible paths are `README.md`, `CHANGELOG.md`, `specs/map.md`, `specs/packages/agent-skills.md`, `scripts/skill-atlas.test.mjs`, `.svg` files directly in `docs/assets/`, and `.md` files directly in `specs/decisions/` or anywhere under `docs/` or `skills/`.
- Match case exactly. Each path component starts with an ASCII letter or digit and contains only ASCII letters, digits, periods, hyphens and underscores.
- Include `specs/packages/agent-skills.md` only if every guard has a readable committed approval record [[guards-15](guards.md#guards-15)] and none lists an item from that package as an input [[guards-14](guards.md#guards-14)].

#### release-34

When CI validates a pull request to `main` or runs the full checks, for a release [[release-18](#release-18)] or on request [[release-48](#release-48)], it shall run the checks of that invocation ([DR-199](../decisions/199-release-gated-full-validation.md)):

| Invocation | Where | Checks |
| --- | --- | --- |
| Pull request | Linux with Node 22 | Build the CLI, lint the specs and run `npm run test:scripts`, the CLI tests that `npm run test:affected` selects [[release-43](#release-43)] and the guards that `npm run verify:affected` selects [[release-65](#release-65)]. |
| Full checks | Once, before the others | Build the CLI, pack its archive and check the archive's contents [[release-13](#release-13)]. |
| Full checks | Linux and macOS with Node 22 and 24, Windows with Node 22 | Lint the specs and run the CLI suite (`npm test`) on the files of that archive, its tests of the installed package installing that archive. |
| Full checks | Linux and macOS with Node 22 | Exercise Skill Atlas in Chromium. |
| Full checks | Linux with Node 22 | Run `npm run test:scripts`, `spex verify --full`, which reuses no check record [[guards-63](guards.md#guards-63)], and the installed CLI smoke [[release-20](#release-20)] on that archive. |

- Run the guard checks [[guards-17](guards.md#guards-17)] with Java for TLC [[guards-9](guards.md#guards-9)] and without `--revise` [[guards-70](guards.md#guards-70)].
- Give the guard checks, the smoke and the CLI tests on Linux with Node 22 the configured proof system [[guards-47](guards.md#guards-47)].

#### release-44

When the CI workflow runs for a pull request or by hand, its `checks` job shall run without a condition and succeed only if every check of a pull request [[release-34](#release-34)] has run and succeeded ([DR-199](../decisions/199-release-gated-full-validation.md)).

#### release-35

When preparing to push, the developer/agent shall require `npm run prepush` to pass, rejecting conflict markers, building the package, running `spex lint` and the selected checks [[release-63](#release-63)], then type-checking the browser tests ([DR-145](../decisions/145-merge-on-green.md), [DR-264](../decisions/264-checks-for-skills-and-documentation.md)):

- For reduced checks run `npm run test:scripts` without fetching a proof system or verifying guards.
- For standard checks run `spex verify` without `--revise` [[guards-70](guards.md#guards-70)], reusing recorded evidence where permitted [[guards-62](guards.md#guards-62)] [[guards-63](guards.md#guards-63)]. Use the proof system `SPEX_TLAPM` names [[guards-47](guards.md#guards-47)] or, where it names none, the rolling build `scripts/proof-system.sh` keeps in the user's cache folder.
- the checks of several working folders share that folder and may run at once, so a fetch downloads and unpacks in folders of its own, names a build only once it is whole, and removes no build until a day after a newer one replaced it, fetches taking turns to name a build and to remove builds, a fetch in its turn naming its own build, where what it unpacked still stands whole, in place of the one named at that moment, which another fetch may have named since this one began, starting that build's day once its own is named, and removing no build that is named then, a turn never taken from the fetch that holds it however long it has stood, a fetch and every command of it ignoring the signals HUP, INT, QUIT and TERM from the making of its turn until it ends, the turn taken down as the fetch ends, and a fetch that has no turn after a minute ending with an error that names what holds it, with no build named and none removed but one it unpacked itself, a turn that still stands once the fetch that made it has ended, as where that fetch was killed outright, being for a person to remove, and only then, a fetch that is suspended going on with its turn when it is taken up again: a check that is proving keeps its proof system;
- a fetch that finds nothing newer in the release unpacks nothing and gives the build named when it has its turn, which another fetch may have named since this one began.

#### release-31

A suite shall be deterministic by construction ([DR-145](../decisions/145-merge-on-green.md)):

- an order it reads from Git's listings or from a directory listing is sorted on both sides of the comparison, or read from the source whose order its subject promises;
- a step is bounded by the event the behavior names, never by wall-clock time;
- a tool's calls are asserted by where they went, never by their exact count;
- a scripted fault outlasts every call that may consume it before the call under test.

#### release-32

When the developer/agent runs `npm run test:linux`, optionally passing the test command’s arguments, the repository shall run the CLI tests in a Linux container holding the CI runners' Node and Git versions and Java 21 over a copy of the working tree, keeping between runs npm's cache and the pinned TLC jar the CLI's tests of guards download [[guards-9](guards.md#guards-9)], so a difference between the developer's platform and the CI platform shows before a push ([DR-145](../decisions/145-merge-on-green.md)).

#### release-51

When the CLI's test suite runs through its runner, the runner shall report every result its test files produce and fail by name whatever does not finish, forcing no file's exit ([DR-253](../decisions/253-a-test-file-that-outlives-its-tests-fails-by-name.md)):

- a test still running at the runner's per-test timeout fails by its name;
- a file whose process still runs 60 seconds after its tests finished is ended and fails by its name, with the kinds of resource holding it open, on every supported Node version.

#### release-43

When `npm run test:affected` runs after a build, for a contributor or a pull request's checks [[release-34](#release-34)], the runner shall select tests by changes since the merge base with `origin/main`, including uncommitted and nonignored new files [[release-51](#release-51)]:

- Run every `*.test.js` under `dist/` outside `dist/guards/` on every change.
- Include the tests under `dist/guards/` exactly when a change touches `src/guards/`, `src/lib/`, `specs/packages/guards.md`, `src/cli.ts`, `src/commands/run.ts`, `src/commands/home.ts`, `src/lint.ts`, `src/resolve-base.ts`, `src/append-agent-specs.ts`, `src/copy-templates.ts`, `src/bundled-scaffold.ts`, `src/markdown.ts`, `package-lock.json`, which sets the parsers the guard tool runs, or `skills/guard-history/scripts/`, which one of those tests runs on the built CLI.

#### release-65

When `npm run verify:affected` runs after a build, for a contributor or a pull request's checks [[release-34](#release-34)], the repository shall run `spex verify` [[guards-17](guards.md#guards-17)], without `--full` or `--revise`, on exactly the guards of the working folder that the change since the merge base with `origin/main` affects ([DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)):

- The change affects a guard where the guard's own files or its scope of code differ from the merge base's, or cannot be read in either, as where the merge base has no such guard.
- A guard's own files are every file kept for it, its approval and check records among them: those of its folder and of its binding's folder, and its binding's probes [[guards-1](guards.md#guards-1)].
- Its scope of code is the code its rule depends on [[guards-3](guards.md#guards-3)], compared by the digest a check record takes of it [[guards-75](guards.md#guards-75)].
- Where it affects no guard, the command says so and succeeds without running `spex verify`.
- Where the merge base has a guard the working folder lacks, the command warns of its removal by name and its result stays as it is ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)).
- Where the merge base cannot be found or read, the command fails.

### CI Downloads

#### release-49

When a CI job [[release-34](#release-34)] runs the CLI tests, the installed smoke or guards, its workflow shall restore the pinned TLC jar from a cache keyed by OS and pinned release [[guards-9](guards.md#guards-9)], name a digest-verified copy in `SPEX_TLC_JAR`, remove an invalid cached copy and fetch the pinned release after a miss, reserving npm cache saves for jobs that install dependencies.

#### release-50

When a change to the lockfile, TLC pin or cache tooling reaches `main`, or a maintainer requests it on `main`, the cache seed shall restore and fill the npm and verified TLC caches [[release-49](#release-49)] on Linux, macOS and Windows without running tests; a request on another ref fails before installing.

### Breaking Changes

#### release-52

When a CLI change breaks the executable or a declared export, the release shall use a new major version, with no condition on a prior beta or on any consuming repository ([DR-255](../decisions/255-two-repositories-spex-and-spex-ide.md)).

## Verification

### Release Checks

#### release-23

When a release candidate tarball is inspected via `npm pack --dry-run`, the inspection shall find no test files and no source files that are not required at runtime in the file list, asserting the runtime-files hygiene of the `files` field [[release-12](#release-12)] and the full checks' verification of the archive [[release-13](#release-13)].

#### release-62

When the smoke runs with a given archive, it shall verify the CLI installed from it:

- The archive installed is the one given, and the smoke packs none [[release-20](#release-20)].
- The documented fresh and upgrading user journeys succeed through the installed `spex` [[release-20](#release-20)].
- `--full`, `--revise` and `--output` appear in the installed `verify` help, `--provers` in the installed `guard bundle` help, and `guard read` and `guard tools` in the installed `guard` help [[release-61](#release-61)].
- `spex guard tools` prints a line for Java, for TLC and for the proof system and, with the proof system configured, the proof system's line names `SPEX_TLAPM` [[release-61](#release-61)].
- With the proof system configured, the named guard passes, its proof statements and check record exist, the provers' bundle holds the same statements, `spex guard read` gives the guard as approved with each part of its check record `same`, and the same guard fails with `Violated on the code` after the fault is applied [[release-61](#release-61)].

### Release Workflow

#### release-28

When the release-notes integration suite runs, it shall check the repository changelog and the notes command against these cases:

- In the `Fixed` list of every changelog section, including `[Unreleased]`, each note about an affected beta stays with the entry it describes [[release-6](#release-6)].
- Run the command over isolated Git histories and published-release records to verify exact-version curated notes with pinned repository links, same-channel published ancestor commit ranges, exclusion of drafts/unpublished tags/unrelated branches and stale `[Unreleased]` text, empty ranges, first releases, omission of GitHub merge branch names and refusal of a version whose tag exists [[release-5](#release-5)] [[release-16](#release-16)], as well as channel titles, beta identity and npm distribution tags [[release-11](#release-11)] [[release-7](#release-7)].

### CLI Publication Coverage

#### release-54

When the release suite exercises CLI versions against publication fixtures, it shall verify the following outcomes:

- A numbered beta publishes under npm’s `next` tag as a GitHub prerelease, and a stable version publishes under `latest` as a regular release [[release-7](#release-7)] [[release-11](#release-11)].
- A breaking stable release passes with no published beta and without consulting any other repository [[release-52](#release-52)].

### Merge Gate

#### release-33

When the repository-system audit drives isolated workflow fixtures, it shall verify the merge gate and its local checks:

- Before a push, eligible skill and documentation changes, including README diagrams in `docs/assets/`, select reduced checks. Mixed changes, renames across the boundary, links, executable files, guard inputs and empty or uncertain comparisons select standard checks [[release-63](#release-63)].
- Every pull request gets the build, the spec lint, the script tests, `npm run test:affected`, `npm run verify:affected` and no other check, whatever it changes [[release-34](#release-34)].
- The full checks pack one archive, run the lint and the CLI suite on it across the platform matrix, exercise Skill Atlas in Chromium on Linux and macOS with Node 22, and run the script tests, `spex verify --full` without `--revise` and the installed smoke once on Linux with Node 22, covering every check of a pull request [[release-34](#release-34)].
- A newer head supersedes the old one [[release-30](#release-30)].
- The `checks` job, its steps and the full checks carry no condition or tolerance that lets a pull request's check be skipped or fail unnoticed [[release-44](#release-44)].
- Merge-on-green requires both gates, waits for a late or pending artifact result, and stops after bounded retries if it stays missing [[release-29](#release-29)].
- Every external `uses` reference in a workflow job, job step or composite action names a full commit SHA [[release-64](#release-64)].
- Cache seed and restore follow the pinned TLC digest [[release-49](#release-49)] [[release-50](#release-50)].
- A leaked test resource fails by file name [[release-51](#release-51)].
- In a checkout with CLI and guard tests, check local selection for command, shared and guard inputs, including new, staged and committed files [[release-43](#release-43)].
- In a checkout with guards, a change to a file of a guard's code, to any of its own files, whether its guard file, a translation, proof, kept fault or record, its binding's declaration or another file of that folder, or a probe, a new guard and code that cannot be read select that guard, whether committed or not. A change to any other file selects none, and no selection runs no `spex verify`. A removed guard is named in a warning. A failed `spex verify` or a missing merge base fails the command [[release-65](#release-65)].
- Pre-push includes committed, staged, unstaged and nonignored untracked changes in selection [[release-63](#release-63)] and keeps conflict, build, lint and browser type checks alongside either script tests without proof setup or plain `spex verify` without `--revise` [[release-35](#release-35)].
- The local Linux test command reproduces the CI environment [[release-32](#release-32)].

#### release-59

When the artifact policy integration suite exercises workflow entry points with GitHub fixtures, it shall verify that the trusted job covers every open main-targeting PR sharing the head even after the triggering PR moves, closes or retargets, checks all pages of the commit range and rejects unverified private-repository commits [[release-58](#release-58)], a description may carry an AI attribution footer that its title may not [[release-58](#release-58)], the local merge gate refuses prohibited description text added after a passing status [[release-29](#release-29)], the run's own commit, admitted ancestry, a checked source and prepared notes gate the full checks and publication [[release-55](#release-55)], and a prohibited footer in a published release is reported after an edit event or manual audit [[release-56](#release-56)].

#### release-60

When maintainers audit release repairs, the repository audit shall verify that each regular release's GitHub tag target and any recorded package provenance source SHA match the respective values recorded before the repair [[release-57](#release-57)].

#### release-45

When the repository-system audit reads the release workflow and the full checks it calls, the suite shall verify the path from the request to publication:

- A manual start with the commit, the version and the migration outcome is the only trigger [[release-8](#release-8)], and the workflow so started is `.github/workflows/release.yml` [[release-9](#release-9)].
- The full checks run on the run's own commit with identical metadata preparation [[release-16](#release-16)], without a mutable-ref override, a conditional bypass or polling of a prior run [[release-18](#release-18)].
- The tag depends on their success, npm on the tag and the GitHub release on npm [[release-8](#release-8)]. The tag names the released commit and carries the migration outcome [[release-19](#release-19)].
- The jobs after the checks build, pack and test nothing [[release-18](#release-18)]. They publish the archive the checks passed on, bypassing the standalone publication lifecycle [[release-12](#release-12)], and attach it to the GitHub release [[release-11](#release-11)].
- Publication to npm is public [[release-10](#release-10)], with provenance and through OIDC without an npm token [[release-9](#release-9)].

#### release-46

When release metadata and artifact checks run over isolated fixtures and the actual CLI tarball, the suite shall verify idempotent root manifest and lock preparation, unchanged dependencies, refusal of an invalid version and incomplete metadata, existing tags, releases and npm versions, lookup errors [[release-16](#release-16)] and the packed archive's version [[release-2](#release-2)] [[release-16](#release-16)].

#### release-47

When workflow audits inspect the CI workflow, the suite shall assert that a manual start calls the same full checks as a release and that no job it reaches can create a tag or publish [[release-48](#release-48)].

## References

[1]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
[2]: https://keepachangelog.com/en/1.1.0/ "Keep a Changelog 1.1.0"
