<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-150: `spex guard tools`

## Status

Implementation complete (2026-12-22).
Review and delivery remain pending.

## Intent

Have Spex say how `spex verify` would find Java, TLC and the proof system, so that the `guard` skill's early look at its tools is the run's own lookup and no longer a second account of it.
This is the third of three commands under `spex guard`, after `spex guard bundle` and `spex guard read`.

## Deliverables

- [x] `spex guard tools` prints a line for Java, for TLC and for the proof system, each as a run would find it or with a run's cause, downloads nothing and exits `0` whatever it finds [[guards-96](../packages/guards.md#guards-96)].
- [x] The usage and the help of `spex guard` name it [[cli-21](../packages/cli.md#cli-21)].
- [x] The `guard` skill's prerequisites ask the command about Java and the proof system in both languages [[agent-skills-27](../packages/agent-skills.md#agent-skills-27)].
- [x] The installed smoke checks the command [[release-61](../packages/release.md#release-61)].

## Tasks

1. [x] Extend [DR-268](../decisions/268-spex-gives-the-agents-what-it-derives.md) and amend [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), specify and implement the command with its integration tests, and document it in `docs/guards.md` and the changelog.
   Look for the jar with the code a run downloads it with, and change no file a guard of this repository binds.
2. [x] Have the `guard` skill's prerequisites use the command, in both languages, at version 3.17.0, with the atlas test and the quickstart's note.
3. [x] Check the command in the installed smoke and its guide.

## Verification

```sh
npm run build
node dist/cli.js lint
SPEX_TLAPM=<tlapm> node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  dist/guards/guards-tools-command.integration.test.js dist/guards/tlc.test.js dist/cli.integration.test.js
node --test scripts/skill-atlas.test.mjs
node dist/cli.js verify
```

- The tools tests compare the command's lines with the suite's own lookup of the machine's tools, and try each cause with stand-ins for Java and the proof system.
- `spex verify` reports every guard of this repository as before the change, with no check record rewritten.

### Results

On macOS with Node 24.21, Java 21 and the proof system `290e5f0`.

- Build and lint passed. With npm 11, `npm run test:affected` ran every test file: 1597 of 1606 tests passed, 9 were skipped and none failed, the 5 tools tests among them. `npm run test:scripts` passed all 266.
- The tools tests passed with `SPEX_TLAPM` set and without it.
- `spex guard read` in this repository gave the four guards over `src/guards/` as `same` for the model, the code and the kept faults, so no file they bind changed.
- `spex verify` passed 13 of 13 guards.
- The installed smoke passed on npm 11, the proof system's line naming `SPEX_TLAPM`.
- The command took 0.44 seconds with the proof system and 0.14 without, most of it the three runs of `tlapm`.
