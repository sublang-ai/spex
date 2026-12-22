<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-153: User documentation for the released Spex 8.0.0

## Status

Implementation complete (2026-12-22).
Independent review and delivery remain pending.

## Intent

npm serves `@sublang/spex` 8.0.0 as `latest`, but `README.md`, `docs/packages.md` and `docs/upgrading.md` still ask for `^8.0.0-beta.4` or a source build.
The code published as 8.0.0 is the code on `main` at `cf2ff25e`, so no documented workflow needs an unreleased build and the notices are obsolete ([DR-263](../decisions/263-documentation-follows-the-source.md)).

## Deliverables

- [x] The three guides install the stable release and describe it without beta or source-build conditions [[documentation-1](../packages/documentation.md#documentation-1)] [[documentation-3](../packages/documentation.md#documentation-3)].
- [x] The upgrade guide keeps its migration steps from earlier releases [[documentation-4](../packages/documentation.md#documentation-4)].

## Tasks

1. [x] Update the three guides in one commit, shortening them where a condition goes.
   - `README.md`, "Use spec packages": the default install gives Spex 8. Drop the beta range, the 7.x default and the pointer to a source revision.
   - `docs/packages.md`: the same under "Install the package CLI", keeping that heading and the need for a registry that supports format 3.
     State search and sign-in before conversion and the translation checks as plain behavior.
   - `docs/upgrading.md`: the same under "Spec package format 3" and "Guard check records".
     Drop what only 8.0.0-beta.4 did and its workaround, and state the rest as plain behavior.
   - Record the results below and complete this record.

## Obligations

| The request asks for | Where it is met |
| --- | --- |
| The three guides point to the stable release | Task 1 |
| What held only before it is corrected or removed | Task 1 |
| Historical records stay as they are | Task 1 leaves `docs/guard-candidates/defects.md`, the release preparation records and `CHANGELOG.md` alone |
| Documentation only, kept short | Task 1, confirmed under Verification |
| Only the local checks a documentation change needs | Verification |
| One pull request to `main`, merged when its checks pass, without an attribution footer | Delivery |
| No tag, release or publication | Every step |

These passages stay because they still hold:

- What Spex 7.0.0 and 8.0.0-beta.3 refuse, and the steps from a pre-release source build, are advice for people upgrading from those versions.
- "Use a source checkout" in `docs/guard-quickstart.md` is for following `main`, which can move ahead of npm again.

`CHANGELOG.md` still lists under `[Unreleased]` fixes that shipped in 8.0.0.
Existing sections of released versions remain unchanged [[release-5](../packages/release.md#release-5)], so moving them is left to the owner.

## Verification

Use Node 22, as CI does.

### Repository checks

```sh
npm run build
node dist/cli.js lint
npx --yes -p node@22 -c 'npm run test:scripts'
npx --no-install tsc --project browser
git diff --check cf2ff25e
git diff --name-only cf2ff25e
```

- All pass, and the last lists only the three guides and this record.
- These are the reduced checks for documentation ([DR-264](../decisions/264-checks-for-skills-and-documentation.md)) [[release-35](../packages/release.md#release-35)].
  `npm run prepush` would verify every guard because this record is outside the eligible paths [[release-63](../packages/release.md#release-63)].
  The request limits local runs to what documentation needs, so the guards are left to the pull request's `checks`.

### Wording

```sh
grep -nEi 'beta\.4|7\.x|unreleased|this (source )?revision' README.md docs/packages.md docs/upgrading.md
```

- It prints only the heading "From 7.x".
- Every relative link in the changed passages, and every link to a heading in them, leads to a file and heading that exist.

### The published release

Work in new folders outside the project, with `SPEX_HOME` naming an empty one.

- `npm view @sublang/spex dist-tags.latest` prints 8.0.0.
- Unpack `npm pack @sublang/spex@8.0.0`. Every file in its `dist/` and `scaffold/` is identical to the one built here.
- Install with the documented command, adding `--prefix <folder>`. `spex --version` prints `spex 8.0.0`.
- From the README's link to the package guide, run search, add and list with a public package, `sublang/code`, in an empty Git repository. All exit 0 [[documentation-5](../packages/documentation.md#documentation-5)].
- In a project whose `spex.yaml` holds `format: 1` and a request, `spex search code` and `spex whoami` exit 0. `spex list` prints review instructions and exits 1. The file is unchanged.
- Run `spex migrate` on a format 2 folder with one skill and a comment in `meta.yaml`.
  It exits 0, prints the removed metadata as YAML on standard output and warns on standard error that comments were dropped.

### Results

Run on the final files on macOS, with Node 22 for the script tests.

| Check | Result |
| --- | --- |
| Repository checks | All pass, with 264 script tests. Only the three guides and this record differ from `cf2ff25e`. |
| Wording | Only the heading "From 7.x" is left. Every relative link in the three guides resolves. |
| The published release | Every procedure passes with 8.0.0 from npm. |

### Delivery

These steps follow the task and are not part of it.

- An independent review covers the whole diff from the merge base with `main`.
- One pull request to `sublang-ai/spex` targets `main`, carries no attribution footer and merges when `checks` and `artifact-policy` pass on its head.
