<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-149: `spex guard read`

## Status

Implementation complete (2026-12-22).
Review and delivery remain pending.

## Intent

Have Spex print the guards of a project as its library reads them, so that the `guard` skill finds the guards a change touches wherever the CLI runs, without importing the library or inspecting files by hand.
This is the second of three commands under `spex guard`, after `spex guard bundle`; checking the tools follows in a record of its own.

## Deliverables

- [x] `spex guard read` prints what `readGuards` returns for the current folder, as JSON, and exits `0` whatever the entries hold [[guards-94](../packages/guards.md#guards-94)].
- [x] The usage and the help of `spex guard` name it [[cli-21](../packages/cli.md#cli-21)].
- [x] The `guard` skill inspects the guards with the command in both languages [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
- [x] The installed smoke checks the command [[release-61](../packages/release.md#release-61)].

## Tasks

1. [x] Extend [DR-268](../decisions/268-spex-gives-the-agents-what-it-derives.md) and point [DR-259](../decisions/259-guard-relationships-are-read-not-marked.md) at it, specify and implement the command with its integration tests, and document it in `docs/guards.md` and the changelog.
   Change no file a guard of this repository binds, and no item one approves.
2. [x] Have the `guard` skill use the command in `SKILL.md` and its prerequisites, in both languages, at version 3.16.0, with the atlas test and the quickstart's note.
3. [x] Check the command in the installed smoke and its guide.

## Verification

```sh
npm run build
node dist/cli.js lint
node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  dist/guards/guards-read-command.integration.test.js dist/cli.integration.test.js
node --test scripts/skill-atlas.test.mjs
node dist/cli.js verify
```

- The read tests compare the command's output with what the built package's `readGuards` returns for the same folder, byte for byte.
- `spex verify` reports every guard of this repository as before the change, with no check record rewritten.
