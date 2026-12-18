<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-142: Checks Follow What a Change Can Affect

## Status

In progress (2026-12-18). Task 1 is drafted and awaits review.

## Intent

Make the specs, the CLI, the guard skill, the guide and this repository's checks do what [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md) decides.

## Deliverables

- [ ] The decision is reviewed and accepted, and the packages agree with it throughout.
- [ ] `spex verify` takes `--in-step`, calls no agent without it, records and compares the `faults` digest, and refuses a guard whose sink stands outside its listed code.
- [ ] The guard skill, its translations and the guide follow, with the skill's version raised.
- [ ] Pre-push and CI follow, and this repository's guards are approved again with their check records committed.

## Tasks

1. Record the decision, amend the decisions it changes, and state the behavior in `guards`, `release`, `cli` and `agent-skills` with the map.
2. Finish the packages: the report lines and examples of the `guards` report item, the verification rows that still describe a run that tries every kept fault, and the `agent-skills` verification of the sink duty.
3. Implement `--in-step` and its refusals, and remove the call on a plain run, with the tests the specs name.
4. Implement the `faults` digest, the skipped kept faults and their report lines, with the tests the specs name.
5. Implement `sinks` and `apart`, with the tests the specs name.
6. Update the guard skill and its translations with its version, the guide and the README.
7. Update the pre-push check, the CI workflow and their script tests, and declare sinks in this repository's bindings where one fits.
8. Have a person approve the guards whose items changed, and commit the check records a full run writes.

## Verification

- `npm run build`, `npm test` and `node dist/cli.js lint` pass after each task from 3.
- `node dist/cli.js verify --full` passes on this repository's guards after task 8, and `node dist/cli.js verify` then tries no kept fault and writes no record.
- `node --test scripts/*.test.mjs` passes after task 7.
