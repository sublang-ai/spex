<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-096: The App Supplies the Scaffold

## Status

Accepted (2026-10-01).
Amends [DR-006](006-projects-and-forge.md), [DR-024](024-app-supplied-agent-runtimes.md), [DR-081](081-the-app-supplies-the-compiler.md).
Amended by [DR-100](100-new-project-specs-follow-the-readers-language.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

- The palette's create flow scaffolded through `npx --yes @sublang/spex`: the core fell back to it because neither shell passed a scaffold command, though the checkout carried `packages/cli` and its build produced a CLI before either shell started.
- So a project received whatever the registry served at that moment, independently of the CLI the app shipped; a fix in the app's CLI reached the palette only after a separate npm release; offline or behind a slow registry, Create failed or hung on the fetch; the first Create on a machine paid an unannounced download.
- At the time, both shells already passed the core their executable and module directories for compilation. The workspace linked the CLI and compiler into the root `node_modules`.

## Decision

- Amends [DR-024](024-app-supplied-agent-runtimes.md) and [DR-081](081-the-app-supplies-the-compiler.md) by adding the scaffold CLI to the compiler and agent SDKs supplied by the app.
- Amends [DR-006](006-projects-and-forge.md) so project creation uses the scaffold CLI supplied by the shell.
- Each shell names the installed `@sublang/spex` executable entry, resolved over its own module directories to its real file, on its own executable — Electron as Node through `ELECTRON_RUN_AS_NODE=1`, the server’s Node bare.
- The scaffold CLI spawns no agent, so no preload drops the variable as the compiler's does.
- If the entry is missing, project creation with scaffolding is refused naming `@sublang/spex`. A failed scaffold names the command and its output.
- Both shells declare the published package as a dependency and resolve the same release as the core, with matching version and registry integrity.

## Consequences

- Create works offline and uses the CLI version locked by the app.
- The fresh-install smoke creates a scaffolded project through the server shell with the registry unreachable, so a server shell that stopped naming its CLI fails the smoke; the desktop's own test suite asserts the scaffold command the desktop resolves.
- The core's command runner accepts the variables a command runs under; nothing else in its contract changes.
