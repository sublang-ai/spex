<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-143: Spec Package Format 3

## Status

In progress (2026-12-18).

## Intent

Bring the shared package manager and CLI to [DR-266](../decisions/266-spec-package-format-3.md) with a migration path for authors and consumers.

## Deliverables

- [x] Reviewed decision, differences from the proposal, current decisions and package contracts.
- [ ] Format 3 library and commands, offline conversion and registry fixtures.
- [ ] Migrated repository inputs and guides, with any unavailable upstream release identified.
- [ ] Integration evidence and guards in step with the change.

## Tasks

1. Record the decision and reconcile the affected specs and their verification items.
2. Implement release validation and offline migration with folder fixtures.
3. Switch resolution, registry reads, requests, locks and installs together with the stand-in registry and built-in sources.
4. Update placement, library inspection and host lookups with integration coverage.
5. Update the package commands, packed CLI tests and guides.
6. Migrate repository fixtures and the project environment when its compatible playbook source is available.
7. Align guard bindings and kept faults, obtain renewed approvals for changed inputs and record the checks.

## Verification

- Run `spex lint`, the build, the library integration suites and the packed CLI flows with scratch homes.
- Exercise release migration, mixed registry versions, an upgrade from old inputs and a fresh checkout installing the lock.
- Verify the affected guards in full and run the repository checks on the delivery revision.
