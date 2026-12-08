<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the placed-spec binding observes

The [binding declaration](binding.yaml) names three events. The [driver](binding.mjs) runs each sequence in a fresh project.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(holds, providing)` | The driver prepares the selected local release and its lock, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `observe()` reads the bytes of `specs/packages/kit.md`. It distinguishes a known release copy, either user-written text, a file with other bytes, and a missing file. |
| `write(to)` | The driver acts as a project user and writes one of two known byte sequences to that path. | This sets up the next install with an edited placed copy or a file wholly the user's own. The event reports no effect. |
| `forget()` | The driver removes `.spex/placed.json`, as when a clone has the project files without the local placement record. | This sets up an install without the record and leaves the file at the path alone. The event reports no effect. |

## environments-58

When [environments-57](../../../specs/packages/environments.md#environments-57) requires the file to survive, the driver knows the exact bytes it wrote. A missing file or any byte difference after return exposes a breach. The release copies come from separate clean installs of each version. The known user-written bytes supply an independent reference for preservation.

If the exporter overwrites or removes the file and restores its bytes before returning, the read sees only the restored file. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts), which installs packages and chooses the lock passed to the exporter. The [package resolver](../../../src/lib/environment/resolve.ts) supplies the driver's lock for the direct library call.
