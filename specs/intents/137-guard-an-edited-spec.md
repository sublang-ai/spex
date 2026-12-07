<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-137: Guard an Edited Spec

## Status

In progress (2026-12-03).

## Intent

Protect, on every change, the rule that an install never overwrites or removes a placed spec the reader has edited, with a second guard on Spex itself under [DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md) and [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md).

## Deliverables

- [x] The rule as a behavior item of its own, split from the item that says how an install places a spec, which cites it [[environments-57](../packages/environments.md#environments-57)].
- [x] The guard item with its cases [[environments-58](../packages/environments.md#environments-58)], and under `guards/` the `placed-spec` binding and the guard's folder with its guard file, translations, proofs and kept faults.
- [x] The first guard's translations and proofs drafted again from the changed item it cites, its cases and kept fault as they were and its binding's lock entries as the resolver writes them.
- [x] A file blocking a placement leaving the package's standing copy, its entry in the placement record and other specs' links to it as they were, in the item that places a spec [[environments-41](../packages/environments.md#environments-41)], the first guard's rule [[environments-55](../packages/environments.md#environments-55)] and the installer, and the `placed-spec` binding's package a path source.
- [x] A standing copy read as one package's, the one its marker line names before the one the record names, a folder or a link read as no copy, and an install that cannot read what the placement rests on failing before it writes [[environments-67](../packages/environments.md#environments-67)], in the items, the decision record and the installer.
- [ ] Both guards' approval records, written with `spex approve` at the owner's word and by no agent on its own.

## Tasks

1. The items, the binding's declaration and the guard file; the translations of both guards by independent drafters, compared by TLC, and their proofs; the module and the kept faults for the new guard; `spex lint` clean and `spex verify` reporting both guards short of approval alone.

## Verification

- `spex lint` clean.
- `spex verify` reports, for each of the two guards, every translation allowing each permitted case and forbidding each forbidden case, the translations in agreement, their proofs accepted, **Model proved, code tested** on today's code and every kept fault caught.
- Until `spex approve` has run at the owner's word, neither guard passes, for want of approval alone; after it, `spex verify` exits `0`.
