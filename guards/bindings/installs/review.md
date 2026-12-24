<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the installs binding observes

The [binding declaration](binding.yaml) names one event. The [driver](binding.mjs) runs each sequence in a fresh project and has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(selected, providing)` | The driver writes each selected package's whole format 3 release under `.spex/packages/` with its format 2 lock entry, a release listing `spec` or only a skill in `main`, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `standing()` reads `specs/packages/kit.md`: the package its first line names, refused unless the body under that line is the same package's spec. `blocked` is the names of the specs the call's own report gives the state `blocked`. |

## environments-56

The rule speaks of whose copy stands at the path and of the packages an install reports blocked there. Both are read after the install from what it left: the file's bytes and the report it returned, never from what the driver asked for. A copy taken over by another package, or removed, shows in `standing`. A package reported blocked that should not be, the standing one or one not selected, shows in `blocked`.

The driver reads the path only once the call has returned. An install that wrote another package's copy and put the standing one back before returning would not be seen. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts): it writes current format 2 requests and their matching lock, the installed releases and a format 3 install record from production `installRecord()` itself, as resolution and installation would, so what the model takes from the resolver is that a lock holds exactly the selected packages, each with the release files it lists.

## The code the rule depends on

The declaration's `code` names three files of `src/lib/environment/` and `src/lib/files.ts`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` decides which package's copy stands at a path and which packages are reported blocked there, and writes the file. Every kept fault patches it. |
| [`marker.ts`](../../../src/lib/environment/marker.ts) | The first line of a placed copy names its package. The install reads it to tell whose copy stands, and `standing()` reads the same line. |
| [`placed-record.ts`](../../../src/lib/environment/placed-record.ts) | The placement record says which package placed the file at a path. The install reads it to decide whether a copy is a package's own. |
| [`files.ts`](../../../src/lib/files.ts) | `sha256()` gives the hash the placement record saves for a path, and `readVersioned()` and `writeVersionedBytes()` read and write the placed file itself. |

The shared current-package reader in [`current.ts`](../../../src/lib/environment/current.ts) admits these releases by their installed files and the record from [`install-record.ts`](../../../src/lib/environment/install-record.ts). Release 2.0.0 retains `spec/kit.md` as installed support, with only its skill listed in `main`, so dropping public provision exercises the same leaving behavior as before.

Everything else the call reaches is input the model takes as given, as the sections above say: the release files and lock the driver writes, how a manifest says what a release provides and the rewriting of citations inside a copy.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install does is still found.

## Sinks

`sinks` names `placedSpecPath`, the function in [`exports.ts`](../../../src/lib/environment/exports.ts) that gives the path of a package's placed spec, from which every placement and replacement at that path starts, and `removeUnchanged(`, the function in the same file by which a copy leaves.
A removal does not always start with `placedSpecPath`: a copy no longer placed for its package leaves from the path its previous record names, passed to `removeUnchanged(` directly.
No file of `src` outside the code above holds either, so nothing is held apart.
