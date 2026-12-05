<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-165: One Package Manager, Hosted by the CLI and the App

## Status

Accepted (2026-10-29).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-113](113-a-projects-environment-lives-in-its-working-folder.md), [DR-124](124-skills-reach-every-agent.md), [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-130](130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md), [DR-151](151-publish-local-spec-packages.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md).
Amended by [DR-168](168-independent-package-registry.md), [DR-170](170-space-is-written-at-every-pairing.md), [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-176](176-global-playbooks-and-a-placed-playbook-runs.md), [DR-241](241-reviewable-builtin-gears.md), [DR-246](246-remove-groups-and-team-servers-from-the-clients.md), [DR-251](251-installs-copy-from-the-store.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

This decision replaces the attached CLI decided on 2026-10-27 and the `package init` and endpoint-file decisions of 2026-10-29, whose records the owner had removed from the tree; Git history keeps them.
The package manager — the release format, requests and lock, resolution, the content-addressed store, installs, exports, the registry client and publishing — was written as a module of the app's core, and the `spex` command line reached it only by attaching to a running app over its WebSocket endpoint.
So `spex package add` and `spex package publish` needed the IDE open, a project registered in the IDE, and an endpoint file to find it; `package init` alone worked offline.
A project's environment had moved to its working folder (DR-113, proposed), but its installed files still lay under the project's records clone in the home, found through the pairing the IDE records, so the environment was not usable without that registration.
The folder a package is developed in was keyed by its name alone, `spex-packages/<name>/`, although a package is named `<org>/<pkg>` everywhere else.
The owner's direction is the one npm and cargo follow: the command line is the package manager, complete on its own, and the app uses the same code; a dependency is named with `add` and the manifest is materialized with `install`; commands are top-level verbs; the folder a package is made in is the folder it is published from.
What the core needs for packages — files, versions, an HTTP client, a sign-in — fits a library; what needs a running core is sessions and the Space sync, which packages do not touch.
Cligent, which publishes the agents' skill folders, carries the agent SDKs as peer dependencies, so a command line that depended on it would pull every agent SDK into a fresh `npx`.
The app's engine, which installed playbook artifacts link to, is the app's alone.

## Decision

The core imports the declared exports of @sublang/spex from its integrity-locked npm installation. It owns orchestration, progress, broadcasts, interface wording and engine preparation.

### What the app keeps for itself

Engine preparation: the app prepares each installed playbook artifact's folder to run on its engine at its own installs and at each use that hands the launcher module locations, so a playbook the CLI installed runs; the CLI installs files and prepares nothing.
The built-in spec package is the app's seed, requested once in the global environment ([DR-176](176-global-playbooks-and-a-placed-playbook-runs.md)) and advanced to the release the app ships at startup ([DR-241](241-reviewable-builtin-gears.md)).
The agent folder table is the library's own data, and a test of the core checks it against Cligent's native-skill support, so the CLI carries no agent SDK.

## Consequences

- The core imports the library from the published package and keeps its orchestration, progress, broadcasts and words.
- `@sublang/spex` declares its exports: the library's modules, `testing`, the scaffold's files by path and `package.json`; any other deep import, such as `dist/`, stops resolving.
- Existing homes migrate by use: the app's next install of an environment writes `.spex/` at its root and removes the former `<clone>/packages/` and `<clone>/skills/`.
- The authoring session's folder, the IDE's Add-from-folder placeholder and the browser journeys follow `spex-packages/<org>/<pkg>/`.
