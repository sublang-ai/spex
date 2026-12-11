<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-141: The Check Record

## Status

Completed (2026-12-11). The guard skill ships it in version `3.1.0`.

## Intent

Make the CLI, the guard skill, the guide and this repository's checks and guards do what [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md) decided: each guard keeps a check record of what the tools established of it, `spex verify` takes from it and writes it, and `--since` is gone.

## Deliverables

- [x] The specs state the check record, what a run takes from it and writes, `--full`, and no base.
- [x] `spex verify` reads, compares and writes `guards/<guard>/checked.json`, takes `--full`, and no longer takes `--since`.
- [x] The agent is called on a plain run, without `SPEX_AGENT` in its environment, and the record counts among what it may and may not change.
- [x] The guard skill, its translations, the guide, the pre-push check and CI follow, and this repository's guards keep a committed check record.

## Tasks

1. Bring the decisions, the packages, the map and this record in line with the decision.
2. Implement the record, its digests, what a run takes and writes, `--full`, the agent's text, environment and settling, and remove `--since` with the code only it used, with the tests the specs name.
3. Update the guide, the guard skill and its translations with its version, the CI workflow and the pre-push check, and commit the check records of this repository's guards that the built CLI writes.

## Verification

- `npm run build`, `npm test` and `node dist/cli.js lint` pass after each task.
- `node dist/cli.js verify --full` passes on this repository's guards after task 3, with Java, the pinned TLC and the proof system, and `node dist/cli.js verify` then writes no record.
- `node --test scripts/*.test.mjs` passes after task 3.
