<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-165: One Package Manager, Hosted by the CLI and the App

## Status

Accepted (2026-10-29).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-113](113-a-projects-environment-lives-in-its-working-folder.md), [DR-124](124-skills-reach-every-agent.md), [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-130](130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md).
Amended by [DR-168](168-independent-package-registry.md), [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-176](176-global-playbooks-and-a-placed-playbook-runs.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-251](251-installs-copy-from-the-store.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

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

Keep one SDK-free package manager in the published @sublang/spex. Its executable operates on the selected folder, and its declared exports supply consumers with library modules, scaffold assets and test fixtures. An install prepares files, while engine preparation belongs to a host.

### The commands

Beside `scaffold`, `lint`, `verify` ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)) and `approve` ([DR-252](252-a-guard-is-kept-beside-the-code.md)), which keep their own contracts, `spex` offers top-level verbs on the environment of the current folder, needing no project registered anywhere:

| Verb | Meaning |
| --- | --- |
| `add <org>/<pkg>[@<requirement>]`, `add <org>/<pkg> --path <folder>` | record a request and install it; without a requirement, a caret at the newest version the registry lists |
| `remove <org>/<pkg>` (`rm`) | drop a request and install what remains |
| `install` (`i`) | materialize the lock, resolving first where it is missing or stale |
| `update` | resolve again from `spex.yaml` and install |
| `list` (`ls`), `search <query>` | read the environment; search the registry |
| `export <org>/<pkg>` | build `spex-packages/<org>/<pkg>/` from the project's own files ([DR-174](174-what-a-package-provides-is-placed.md)) |
| `publish [<org>/<pkg>] [--dry-run]` | publish that package's folder to the environment's registry |
| `login`, `logout`, `whoami` [`--registry <origin>` \| `--space <origin>`] | sign this device in at a registry or a Space by the device flow, sign it out, say who is signed in where ([DR-168](168-independent-package-registry.md)) |

`add` and `install` are two verbs with two meanings, never aliases of each other; `scaffold` keeps seeding `specs/` in place.
The `project`, `auth` and `package` command groups, `--server`, `SPEX_SERVER_URL` and the endpoint file go away.

### An environment is complete in its folder

An environment is its root folder's `spex.yaml` and `spex.lock` and, under `<root>/.spex/`, the installed files, the generated skills and the install record; `.spex/` carries its own `.gitignore` ignoring everything in it, so the reader commits the two files and never the installed tree.
A project's root is its working folder; the global environment's root is the global records clone, where `.spex/` is likewise ignored and never synced.
The environment root of a command line invocation is the nearest folder, the current one included, holding `spex.yaml`, else the Git work tree's top level, else the current folder.
The store under the home remains a cache of verified bytes that an install copies from ([DR-251](251-installs-copy-from-the-store.md)).

### The environment's Space

`spex.yaml` may name its Space as `space: <origin>`; an environment's Space is that, else the home's default Space.
The Space selects the preferred credential broker for Git sources; the registry, the orgs a person may publish to and the publish destination follow the environment's registry ([DR-168](168-independent-package-registry.md)).

### Coordination

The CLI takes no root lease: it writes the environment's files under their versions, bytes into the store once by digest, exports whole, and `home.yaml` and the credential file, read, changed and written in one step.
Both hosts read an environment from its files at each use, so what one wrote the other sees at its next use.

## Consequences

- `@sublang/spex` declares its exports: the library's modules, `testing`, the scaffold's files by path and `package.json`; any other deep import, such as `dist/`, stops resolving.
- The getting-started guide, the CLI's README and the manual at the public Space describe the new verbs.
