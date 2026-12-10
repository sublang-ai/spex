<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-140: Guards That Follow the Code

## Status

In progress (2026-12-10).

## Intent

Make the CLI, the guard skill, the guide and this repository's guards do what [DR-257](../decisions/257-the-model-follows-the-code.md) and [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md) decided.

## Deliverables

- [ ] `spex verify` and `spex approve` print the new results and words, read the `code` key and approve the rule's and cases' items alone.
- [ ] A forbidden case is tried on the code through a module and reproduced by a kept fault.
- [ ] `spex verify --since <revision>` runs the steps a change calls for.
- [ ] The agent `SPEX_AGENT` names brings a guard in step, and a run fit to publish exits `3`.
- [ ] This repository's guards pass with a kept fault for every forbidden case.
- [ ] The guard skill, its translations, the guide and the pre-push check follow.

## Tasks

1. Rename the results and words, bring the usage in line, read the `code` key, hold a kept fault to the code, and approve the items alone.
2. Move the worked lock to the model that follows the code, cause forbidden cases through the module, compare the fields a case compares, find each forbidden case reproduced, and plant the kept faults this repository's guards lack.
3. Add `--since`: the change since a base, the steps it runs, the model's steps listed alone, and the lines on approvals and case steps.
4. Add the agent: its command, what it did, the rows that settle a guard, the lines on publishing and exit `3`.
5. Rewrite the guard skill and its references from the CLI's own output, translate them, raise the version, and update the guide and the pre-push check.

## Verification

- `npm run build`, `npm test` and `node dist/cli.js lint` pass after each task.
- `node dist/cli.js verify` passes on this repository's guards after task 2, with Java, the pinned TLC and the proof system.
- `node --test scripts/*.test.mjs` passes after task 5.
