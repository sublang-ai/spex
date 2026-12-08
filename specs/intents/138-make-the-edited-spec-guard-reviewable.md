<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-138: Make the Edited-Spec Guard Reviewable

## Status

Proposed (2026-12-08), pending review of [DR-256](../decisions/256-what-a-guard-models-and-observes.md).

## Intent

Make the promise in [[environments-57](../packages/environments.md#environments-57)] easier to read and the evidence from its guard [[environments-58](../packages/environments.md#environments-58)] easier to judge.
The guard tests the contents of one placed file after the package library returns.

## Deliverables

- [ ] A wording change that keeps the same state condition, install trigger and byte-for-byte guarantee.
- [ ] A short review note for the `placed-spec` binding and representative local-package locks produced by the resolver.
- [ ] Fresh translations, proofs and owner approval for the revised guard.

## Tasks

1. Use the proposed wording below, then have independent drafters translate the item and complete its proofs following [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].

   > While the bytes of a file at `specs/packages/<pkg>.md` match neither the spec this install would place there nor the contents last recorded for that path [[environments-41](../packages/environments.md#environments-41)], when an install runs in the project’s environment, the package manager shall leave the file in place and unchanged ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

   A package that has left or has stopped providing a spec supplies no new copy to match. A missing placement entry supplies no recorded contents to match. If neither matches, the file stays.
2. Keep the driver at `exportEnvironment()`. Obtain local fixture locks from the real resolver for versions 1 and 2, each with and without a provided spec, and retain the case where the lock holds no package. The driver and the CLI already resolve these path sources from the same project root. Calling the exporter directly keeps lock preparation separate from the operation under test.
3. Add the binding review note with the event mapping below. Check it against the real call and file reads and run the guard on those inputs.
4. At the owner’s request, renew the approval for the reviewed inputs and record the passing result.

| Model event | Who performs it | Evidence |
| --- | --- | --- |
| `install(holds, providing)` | Spex runs `exportEnvironment()` in `src/lib/environment/exports.ts` with the prepared lock. | On return, the driver reads `specs/packages/kit.md`. It compares the bytes with the known edit and the generated release copies, and distinguishes a missing file from an unexpected file. |
| `write(to)` | The driver creates or replaces the file with known bytes, as a project user could. | This prepares the next call. The event returns no observation. |
| `forget()` | The driver removes `.spex/placed.json`, as when a clone retains the project files without the local placement record. | This prepares the next call. The event returns no observation. |

## Verification

- `spex lint` passes. All three translations agree on when the rule applies, including package removal, a release dropping its spec, and a missing placement record.
- `spex verify environments-58` checks the 10 permitted and 6 forbidden cases against the translations, accepts the proofs and matches the driver’s observations on the real code. The overwrite and deletion faults each produce a forbidden result.
- The review distinguishes the user’s known edit from release baselines learned from clean installs. A read after return cannot reveal a deletion followed by restoration during the call.
- After the owner authorizes `spex approve environments-58`, `spex verify environments-58` passes with the new approval.
