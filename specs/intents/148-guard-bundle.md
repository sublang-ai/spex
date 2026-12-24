<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-148: `spex guard bundle`

## Status

Implementation complete (2026-12-22).
Review and delivery remain pending.

## Intent

Have Spex write what the agents drafting a guard read, so that the `guard` skill stops restating rules Spex already applies.
This is the first of three commands under `spex guard`; reading guards as JSON and checking the tools follow in records of their own.

## Deliverables

- [x] `spex guard bundle <guard> <folder>` writes the drafters' bundle and prints one digest of its facts [[guards-100](../packages/guards.md#guards-100)].
- [x] `spex guard bundle --provers <guard> <folder>` writes the provers' bundle [[guards-101](../packages/guards.md#guards-101)].
- [x] The command checks nothing, writes only in a new or empty folder outside the project and refuses the rest [[guards-102](../packages/guards.md#guards-102)].
- [x] `spex guard` and its help follow the usage [[cli-21](../packages/cli.md#cli-21)] [[cli-30](../packages/cli.md#cli-30)].
- [x] The `guard` skill takes both bundles from the command in both languages [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
- [x] The installed smoke checks the command [[release-61](../packages/release.md#release-61)].

## Tasks

1. [x] Record [DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md), specify and implement the command with its integration tests, and document it in `docs/guards.md` and the changelog.
   Change no file a guard of this repository binds, and no item one approves.
2. [x] Have the `guard` skill use the command in `SKILL.md`, its prompts and references, in both languages, at version 5.0.0, with the atlas test and the quickstart's note.
3. [x] Check the command in the installed smoke and its guide.

## Verification

```sh
npm run build
node dist/cli.js lint
SPEX_TLAPM=<tlapm> node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  dist/guards/guards-bundle.integration.test.js dist/cli.integration.test.js
node --test scripts/skill-atlas.test.mjs
node dist/cli.js verify
```

- With `SPEX_TLAPM` set, the bundle tests compare the provers' statements and the drafters' `Declaration.tla` with what `spex verify --output` leaves, byte for byte, and the code files' digest with the check record's.
- `spex verify` reports every guard of this repository as before the change, with no check record rewritten.
- Draft one guard end to end with the changed skill, from the bundles alone, and record the result here.

### Results

On macOS with Node 24.21, Java 21 and the proof system `290e5f0`.

- Build and lint passed. With npm 11, `npm run test:affected` ran every test file: 1587 of 1596 tests passed, 9 were skipped and none failed, the 5 bundle tests among them. `npm run test:scripts` passed all 266.
- With npm 12, `npm pack ships the manifests, agent prompts, and seeds` fails, as it does without this change.
- `spex verify` passed 13 of 13 guards. The four guards over `src/guards/` matched the model, code and fault digests of their check records, so no file they bind changed.
- The installed smoke passed on npm 11, the provers' bundle holding the statements its kept run left.
- Both bundles of each of the 13 guards were written in about 0.6 seconds a run. For all 13 the provers' `statements/` and the drafters' `Declaration.tla` are the files `spex verify --full --keep` left, as `--output` was then named, byte for byte, a run that took 33 seconds for `guards-89` alone and over 14 minutes for six guards.
- `spex verify --full` passed the six guards it ran whole, the four over `src/guards/` among them, changing only the proof system's version in their records, which were restored.
- `guards/lock-9` of the documented lock example was drafted again from the bundles: two drafters given the drafters' bundle and the form of a translation, then two provers given the provers' bundle and the form of a proof file.
  `spex verify lock-9` then found the cases allowed and forbidden under both translations, the translations in agreement, 25 states and 124 steps on the model, the proofs accepted, the code giving the model's effect at all 124 steps and the kept fault caught, with `Result: Rule proved, code validated` and only the approval missing.
  The digest of the facts was the same before and after the draft.
  The form of a translation shows this example's own translation, so the run shows the bundles carrying a draft through, not how hard the drafting is.
