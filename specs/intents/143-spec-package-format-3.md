<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-143: Spec Package Format 3

## Status

In progress (2026-12-18).

## Intent

Bring the shared package manager and CLI to [DR-266](../decisions/266-spec-package-format-3.md) with a migration path for authors and consumers.

## Deliverables

- [x] Reviewed decision, differences from the proposal, current decisions and package contracts.
- [x] Format 3 release validation and offline folder conversion with integration fixtures.
- [x] Whole-package resolution and installation with format 2 requests and locks, the stand-in registry and built-in sources.
- [x] Format 3 placement, read-only inspection and public playbook and applet lookups.
- [x] Format 3 package commands, packed CLI coverage and guides for use and upgrades.
- [ ] Migrated repository inputs, with any unavailable upstream release identified.
- [ ] Integration evidence and guards in step with the change.

## Tasks

1. [x] Record the decision and reconcile the affected specs and their verification items.
2. [x] Implement release validation and offline migration with folder fixtures. Settle the three review corrections below in the specs.
3. [x] Switch resolution, registry reads, requests, locks and installs together with the stand-in registry and built-in sources.
4. [x] Update placement, library inspection and host lookups with integration coverage.
5. [x] Update the package commands, packed CLI tests and guides.
6. [ ] Migrate repository fixtures and the project environment when its compatible playbook source is available.
7. [ ] Align guard bindings and kept faults, obtain renewed approvals for changed inputs and record the checks.

## Verification

Use a scratch `SPEX_HOME` for every check.
For task 2 run `npm run build`, `node dist/cli.js lint` and `node scripts/run-tests.cjs '(release-folder|migrate)\.integration\.test\.js$'`.

For task 3 run `npm run build`, `node dist/cli.js lint` and `node scripts/run-tests.cjs '(lib.environment.|^registry-purpose\.|^lint\.|^package-(build|exports)\.).*test\.js$'`.
Check the library side of R15 in `registry.integration.test.ts`, R16 in `resolve.integration.test.ts` and R17 in `seed.integration.test.ts`.

For task 4 repeat the task 3 build, lint and test commands.
Check the multilingual registry, engine and live-folder cases in `placement.integration.test.ts`, including inspection of incompatible inputs and missing files.
Check inspection and module lookup through the installed package in `package-build.integration.test.ts`.

For task 5 run `npm run build`, `node dist/cli.js lint`, `npm run smoke` and `node scripts/run-tests.cjs '(lib.environment.|^registry-purpose\.|^lint\.|^package-).*test\.js$'`.
Check packed help, add, remove, install in a fresh clone, update, list, export, publication to the stand-in and interruption in `package-commands.integration.test.ts`.
Check the default search window and registry failures in `package-registry.integration.test.ts`, and offline migration and refusal before any request edit or lookup of a candidate in `package-upgrade.integration.test.ts`.
Compare the package and upgrade guides with these flows and the source build instructions.

Check the following corrections separately against the task 2 specs and again at delivery with the implementations from tasks 3 and 5:

- R15. Compare [[environments-18](../packages/environments.md#environments-18)] and [[environments-86](../packages/environments.md#environments-86)] with [[cli-13](../packages/cli.md#cli-13)] and [[cli-15](../packages/cli.md#cli-15)]. Check ordered default search without refill and the removal of unused limit and CLI error cases.
- R16. Check [[environments-80](../packages/environments.md#environments-80)] and [[cli-28](../packages/cli.md#cli-28)] for a reader-chosen candidate and a literal version placeholder without lookup.
- R17. Check [[environments-80](../packages/environments.md#environments-80)] and [[environments-87](../packages/environments.md#environments-87)] against the public seeding and installation calls, distinguishing rejection from locked fallback.

Run the remaining checks on the final delivery revision.

- Run `npm run build`, `node dist/cli.js lint` and `npm run test:integration`, including the library suites and packed CLI flows.
- Exercise release migration, mixed registry versions, an upgrade from old inputs and a fresh checkout installing the lock.
- Verify the affected guards in full and run the repository checks on the delivery revision.
