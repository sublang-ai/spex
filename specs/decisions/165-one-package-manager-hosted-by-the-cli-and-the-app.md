<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-165: One Package Manager, Hosted by the CLI and the App

## Status

Accepted (2026-10-29); revised (2026-12-14).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-124](124-skills-reach-every-agent.md), [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-130](130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md).
Amended by [DR-168](168-independent-package-registry.md), [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-251](251-installs-copy-from-the-store.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md).

## Context

A project’s packages describe the tools that go with one version of its code.
A session or intent can be read without that checkout and has its own audience.
Keeping the environment with those synced records would give all branches the same tools, separate reviews of code and packages, and leave a clone or CI job without the inputs to install them.
Keeping the requests and lock beside the code lets each checkout reproduce the reviewed choice, as in Cargo [[1]] and npm [[2]].

Package operations need files, Git and registry access, but no running IDE or project registration.
Pulling in an agent runtime just to learn its skill folders would make a fresh CLI installation depend on the agents’ SDKs.

## Decision

The CLI and IDE use one SDK-free package manager in `@sublang/spex`.
Its public surface is the executable and the declared exports, including library modules, test fixtures, scaffold assets and `package.json`.
Installation prepares files.
A host supplies its engine and any preparation that engine needs, such as bundling a playbook again.

### An environment is complete in its folder

A project’s root is its working folder.
The CLI looks upward from the current folder for the nearest eligible root holding `spex.yaml`, then falls back to the Git work tree’s top level or, outside Git, the current folder.
It refuses an ineligible fallback [[cli-1](../packages/cli.md#cli-1)].
The global environment has its own root in the global records clone.
Resolve path sources relative to and inside their environment’s root so each checkout uses its own files.

- The reader commits `spex.yaml`, `spex.lock` and any placed project specs with the code. Until both inputs are committed the environment is local to that device.
- Each root’s `.spex/` holds installed files, generated skills and install and placement records. Its own `.gitignore` keeps these private to that checkout, including in the global clone.
- Both hosts read the files at each use so a branch switch, pull, hand edit or write by the other host takes effect at the next operation.
- Installs copy verified bytes from the home’s store ([DR-251](251-installs-copy-from-the-store.md)).

### The commands

Beside `scaffold`, `lint`, `verify` ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)) and `approve` ([DR-252](252-a-guard-is-kept-beside-the-code.md)), which keep their own contracts, `spex` offers top-level verbs on the environment of the current folder, needing no project registered anywhere:

| Verb | Meaning |
| --- | --- |
| `add <org>/<pkg>[@<requirement>]`, `add <org>/<pkg> --path <folder>` | record a request and install it; without a requirement, a caret at the newest version the registry lists |
| `remove <org>/<pkg>` (`rm`) | drop any requested package, including `sublang/playbooks`, and install what remains |
| `install` (`i`) | materialize the lock, resolving first where it is missing or stale |
| `update` | resolve again from `spex.yaml` and install |
| `list` (`ls`), `search <query>` | read the environment; search the registry |
| `export <org>/<pkg>` | build `spex-packages/<org>/<pkg>/` from the project's own files ([DR-174](174-what-a-package-provides-is-placed.md)) |
| `publish [<org>/<pkg>] [--dry-run]` | publish that package's folder to the environment's registry |
| `login`, `logout`, `whoami` [`--registry <origin>` \| `--space <origin>`] | sign this device in at a registry or a Space by the device flow, sign it out, say who is signed in where ([DR-168](168-independent-package-registry.md)) |

`add` changes the request, while `install` uses the project’s existing requests.
Develop, export and publish a package in the same folder, `spex-packages/<org>/<pkg>/` under the root.
Using the full name keeps packages from different organizations apart.

A host can supply a local seed for `sublang/playbooks` so it works offline.
A host preparing a fresh project manifest starts without that request.
The seed supplies files independently of the project’s requests, so a project that adds the package can remove it like any other.

### The environment's Space

`spex.yaml` may name its Space as `space: <origin>`; an environment's Space is that, else the home's default Space.
The Space selects the preferred credential broker for Git sources; the registry, the orgs a person may publish to and the publish destination follow the environment's registry ([DR-168](168-independent-package-registry.md)).

### Coordination

The CLI takes no root lease.
It writes environment files under their versions, publishes exports whole and serializes each read-modify-write operation on `home.yaml` or the credential file ([DR-111](111-the-core-coordinates-as-git-does.md)).

## References

[1]: https://doc.rust-lang.org/cargo/faq.html#why-have-cargolock-in-version-control "Cargo FAQ: why have Cargo.lock in version control"
[2]: https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json "npm: package-lock.json is intended to be committed into source repositories"
