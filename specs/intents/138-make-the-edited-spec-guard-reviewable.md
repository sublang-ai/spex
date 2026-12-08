<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-138: Make the Edited-Spec Guard Reviewable

## Status

In progress (2026-12-08). The revised guard reached `Model proved, code tested` and awaits renewed owner approval.

## Intent

Make the promise in [[environments-57](../packages/environments.md#environments-57)] easier to read and the evidence from its guard [[environments-58](../packages/environments.md#environments-58)] easier to judge.
The guard tests the contents of one placed file after the package library returns.

## Deliverables

- [x] A wording change that keeps the same state condition, install trigger and byte-for-byte guarantee.
- [x] A short review note for the `placed-spec` binding and representative local-package locks produced by the resolver.
- [ ] Fresh translations, proofs and owner approval for the revised guard.

## Tasks

1. Use the proposed wording below, then have independent drafters translate the item and complete its proofs following [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].

   > While the bytes of a file at `specs/packages/<pkg>.md` do not match the derivation this install would place there and its SHA-256 does not match the hash last saved for that path in the placement record [[environments-41](../packages/environments.md#environments-41)], when an install runs in the project's environment, the package manager shall leave the file in place and unchanged, whether or not the lock includes the package, its release provides the spec, or a placement record exists ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

2. Keep the driver at `exportEnvironment()`. Obtain local fixture locks from the real resolver for versions 1 and 2, each with and without a provided spec, and retain the case where the lock holds no package. The driver and the CLI already resolve these path sources from the same project root. Calling the exporter directly keeps lock preparation separate from the operation under test.
3. Write `guards/bindings/placed-spec/review.md` with the event mapping below and both limits on the install observation. A write or deletion followed by restoration of the original bytes before return is invisible to the driver. Calling the exporter directly also bypasses the CLI's `settle()` in [src/commands/settle.ts](../../src/commands/settle.ts), which installs the packages and chooses the lock passed to the exporter. Check the note against the code and run the guard on those inputs.
4. At the owner’s request, renew the approval for the reviewed inputs and record the passing result.

| Model event | Who performs it | Evidence |
| --- | --- | --- |
| `install(holds, providing)` | Spex runs `exportEnvironment()` in `src/lib/environment/exports.ts` with the prepared lock. | After the call returns, `observe()` in [binding.mjs](../../guards/bindings/placed-spec/binding.mjs) reads `specs/packages/kit.md`. When the edit must survive, a missing file or any difference from the exact bytes the driver wrote reveals a breach. |
| `write(to)` | The driver creates or replaces the file with known bytes, as a project user could. | This prepares the next call. The event returns no observation. |
| `forget()` | The driver removes `.spex/placed.json`, as when a clone retains the project files without the local placement record. | This prepares the next call. The event returns no observation. |

## Verification

- `spex lint` passes. All three translations agree on when the rule applies, including package removal, a release dropping its spec, and a missing placement record.
- `spex verify environments-58` checks the 10 permitted and 6 forbidden cases against the translations, accepts the proofs and matches the driver’s observations on the real code. The overwrite and deletion faults each produce a forbidden result.
- The note distinguishes the user's known edit from release baselines learned from clean installs.
- After the owner authorizes `spex approve environments-58`, `spex verify environments-58` passes with the new approval.
