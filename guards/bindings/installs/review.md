<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the installs binding observes

The [binding declaration](binding.yaml) names one event. The [driver](binding.mjs) runs each sequence in a fresh project and has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(selected, providing)` | The driver writes each selected package's release under `.spex/packages/` with its lock entry, a release providing the spec `kit` or only a skill, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `standing()` reads `specs/packages/kit.md`: the package its first line names, refused unless the body under that line is the same package's spec. `blocked` is the names of the specs the call's own report gives the state `blocked`. |

## environments-56

The rule speaks of whose copy stands at the path and of the packages an install reports blocked there. Both are read after the install from what it left: the file's bytes and the report it returned, never from what the driver asked for. A copy taken over by another package, or removed, shows in `standing`. A package reported blocked that should not be, the standing one or one not selected, shows in `blocked`.

The driver reads the path only once the call has returned. An install that wrote another package's copy and put the standing one back before returning would not be seen. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts): it writes the lock and the installed releases itself, as the resolver would, so what the model takes from the resolver is that a lock holds exactly the selected packages, each with the release files it lists.
