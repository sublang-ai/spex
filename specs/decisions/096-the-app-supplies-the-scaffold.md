<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-096: The App Supplies the Scaffold

## Status

Accepted (2026-10-01).
Amends [DR-006](006-projects-and-forge.md), [DR-024](024-app-supplied-agent-runtimes.md), [DR-081](081-the-app-supplies-the-compiler.md).
Amended by [DR-100](100-new-project-specs-follow-the-readers-language.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

- The palette's create flow scaffolded through `npx --yes @sublang/spex`: the core fell back to it because neither shell passed a scaffold command, though the checkout carries `packages/cli` and `npm run build` builds it before either shell starts.
- So a project received whatever the registry served at that moment, not the CLI the app ships; a fix in the app's CLI reached the palette only after a separate npm release; offline or behind a slow registry, Create failed or hung on the fetch; the first Create on a machine paid an unannounced download.
- Both shells already hand the core their own executable and the module directories above their own module as the compile runtime, and the workspace links `@sublang/spex` into the root `node_modules` the way it links the compiler's package.

## Decision

- Amends [DR-006](006-projects-and-forge.md) in the create flow’s scaffold step.
- Amends [DR-006](006-projects-and-forge.md) in the create flow's scaffold step: the `@sublang/spex` scaffold CLI it names is the checkout's own copy, the registry's only where none is built.
- Each shell names the installed `@sublang/spex` executable entry, resolved over its own module directories to its real file, on its own executable — Electron as Node through `ELECTRON_RUN_AS_NODE=1`, the server’s Node bare.
- The scaffold CLI spawns no agent, so no preload drops the variable as the compiler's does.
- If the entry is missing, project creation with scaffolding is refused naming `@sublang/spex`. A failed scaffold names the command and its output.
- Both shells declare the published package as a dependency and resolve the same installation as the core.

## Consequences

- Create works offline and uses the CLI version locked by the app.
- The fresh-install smoke creates a scaffolded project through the server shell with the registry unreachable, so a server shell that stopped naming its CLI fails the smoke; the desktop's own test suite asserts the scaffold command the desktop resolves.
- The core's command runner accepts the variables a command runs under; nothing else in its contract changes.
