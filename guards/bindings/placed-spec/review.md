<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the placed-spec binding observes

The [binding declaration](binding.yaml) names three events. The [driver](binding.mjs) runs each sequence in a fresh project.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(holds, providing)` | The driver prepares the selected local release and its lock, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `observe()` reads the bytes of `specs/packages/kit.md`. It distinguishes a known release copy, either user-written text, a file with other bytes, and a missing file. |
| `write(to)` | The driver acts as a project user and writes one of two known byte sequences to that path. | This sets up the next install with an edited placed copy or a file wholly the user's own. The event reports no effect. |
| `forget()` | The driver removes `.spex/placed.json`, as when a clone has the project files without the local placement record. | This sets up an install without the record and leaves the file at the path alone. The event reports no effect. |

Each release is a format 3 live folder: `spec/kit.md` stays present while `main` provides either `spec` or `skills/acme-notes`. The driver writes format 2 requests before resolving them, so placement reads the same request bytes bound by the resulting lock. No artifact selection or translated path is involved.

## environments-58

When [environments-57](../../../specs/packages/environments.md#environments-57) requires the file to survive, the driver knows the exact bytes it wrote. A missing file or any byte difference after return exposes a breach. The release copies come from separate clean installs of each version. The known user-written bytes supply an independent reference for preservation.

If the exporter overwrites or removes the file and restores its bytes before returning, the read sees only the restored file. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts), which installs packages and chooses the lock passed to the exporter. The [package resolver](../../../src/lib/environment/resolve.ts) supplies the driver's lock for the direct library call.

## The code the rule depends on

The declaration's `code` names three files of `src/lib/environment/` and `src/lib/files.ts`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` decides whether to write, replace or remove the file at the path, by its bytes and the placement record. Every kept fault patches it. |
| [`marker.ts`](../../../src/lib/environment/marker.ts) | The first line of a placed copy names its package and version. The install reads it to tell a placed copy from the reader's file, as with `edited-copy`, which opens with that line. |
| [`placed-record.ts`](../../../src/lib/environment/placed-record.ts) | The placement record holds the hash last saved for the path, which the rule names. `forget()` removes it. |
| [`files.ts`](../../../src/lib/files.ts) | `sha256()` gives the hash last saved for the path, which the rule names, and `readVersioned()` and `writeVersionedBytes()` read and write the file the rule protects. |

The [package resolver](../../../src/lib/environment/resolve.ts), the request parser and the registry client only make the lock the driver passes in, which the model takes as given, as the section above says.
The same holds of how a manifest says what a release provides and the rewriting of citations inside a copy.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install does is still found.

## Sinks

`sinks` names `placedSpecPath`, the function in [`exports.ts`](../../../src/lib/environment/exports.ts) that gives the path of a package's placed spec, from which every placement and replacement at that path starts, and `removeUnchanged(`, the function in the same file by which a copy leaves.
A removal does not always start with `placedSpecPath`: a copy no longer placed for its package leaves from the path its previous record names, passed to `removeUnchanged(` directly.
No file of `src` outside the code above holds either, so nothing is held apart.
