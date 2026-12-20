<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-165: One Package Manager, Hosted by the CLI and the App

## Status

Accepted (2026-10-29); revised (2026-12-19).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-124](124-skills-reach-every-agent.md), [DR-127](127-a-home-signed-in-to-several-instances.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md).
Amended by [DR-168](168-independent-package-registry.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-251](251-installs-copy-from-the-store.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-255](255-two-repositories-spex-and-spex-ide.md), [DR-266](266-spec-package-format-3.md).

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
For environment commands the CLI looks upward from the current folder for the nearest eligible root holding `spex.yaml`, then falls back to the Git work tree’s top level or, outside Git, the current folder.
It refuses an ineligible fallback [[cli-1](../packages/cli.md#cli-1)].
The global environment has its own root in the global records clone.
Resolve path sources relative to and inside their environment’s root so each checkout uses its own files.

- The reader commits `spex.yaml`, `spex.lock` and any placed project specs with the code.
  Until both inputs are committed the environment is local to that device.
- Each root’s `.spex/` holds installed files, generated skills and install and placement records.
  Its own `.gitignore` keeps these private to that checkout, including in the global clone.
- Both hosts read the files at each use so a branch switch, pull, hand edit or write by the other host takes effect at the next operation.
- Installs copy verified bytes from the home’s store ([DR-251](251-installs-copy-from-the-store.md)).

### The commands

A new user should be able to ask for help before there is a project or a home.
Usage, help and version output require no environment access.
The CLI offers top-level verbs for the current folder.
Use the same action names and familiar words as the IDE’s Packages tab so switching hosts needs no new vocabulary.
For example, say `update` and show what was added, installed, changed or removed.
The list describes the folder’s files as they stand, including edited specs and pending versions.
For releases locked from the project's registry, list asks that registry about yanks and checks its records for discrepancies that would prevent installation.
It falls back to cached information when available.
These reads do not determine what is installed or change project files.

| Verb | Meaning |
| --- | --- |
| `add <org>/<pkg>[@<requirement>]`, `add <org>/<pkg> --path <folder>` | record a request and install it, using a caret at the newest compatible stable version when no requirement is given |
| `remove <org>/<pkg>` (`rm`) | drop any requested package, including `sublang/playbooks`, and install what remains |
| `install` (`i`) | materialize the current lock, resolving first if it is missing or stale and refusing an incompatible format |
| `update` | resolve again from current requests and install, replacing an old lock only after successful resolution |
| `list` (`ls`), `search <query>` | read the environment or search the registry, respectively |
| `export <org>/<pkg>` | build `spex-packages/<org>/<pkg>/` from the project's own files ([DR-174](174-what-a-package-provides-is-placed.md)) |
| `migrate <source> <destination>` | copy a legacy release into the current format without overwriting, under [DR-266](266-spec-package-format-3.md) |
| `publish [<org>/<pkg>] [--registry <url>] [--dry-run]` | publish or preview that folder at the selected registry ([DR-216](216-registry-and-space-accounts-stay-apart.md)) |
| `login`, `logout`, `whoami` [`--registry <origin>` \| `--space <origin>`] | sign this device in at a registry or a Space by the device flow, sign it out, say who is signed in where ([DR-216](216-registry-and-space-accounts-stay-apart.md)) |

`add` changes the request, while `install` uses the project’s existing requests.
Develop, export and publish a package in the same folder, `spex-packages/<org>/<pkg>/` under the root.
Using the full name keeps packages from different organizations apart.

A host that supplies built-in playbooks requests `sublang/playbooks` when it creates the global environment.
Projects can use those global playbooks, so a fresh project needs no request of its own.
If a project adds the package, it can remove that request like any other.

When an environment’s lock selects `sublang/playbooks` from a registry, the installer first tries the device’s seed for missing files so installation can work offline.
The seed must match the locked version and every locked file’s digest.

`scaffold` and `lint` have their own contracts, as do `verify` ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)) and `approve` ([DR-252](252-a-guard-is-kept-beside-the-code.md)).

### Naming the service

For Git sources use the credential the caller supplies for the repository, falling back to the device’s Git credentials.
When brokering a Git credential through a Space, prefer the one named by `space` in `spex.yaml`, or the home’s default Space if omitted.
Package sources and publishing authority are independent of that choice ([DR-168](168-independent-package-registry.md)).
A registry and a Space can share an origin, so name each by its own display name, from the registry descriptor or the Space’s entry in the home respectively.
Fall back to the origin’s host when the name is unknown.
Describe a failure in the words of the help, naming the affected service or file and what to do next where there is a remedy.

### Coordination

The CLI takes no root lease.
It writes environment files under their versions, publishes exports whole and serializes each read-modify-write operation on `home.yaml` or the credential file ([DR-111](111-the-core-coordinates-as-git-does.md)).

## Consequences

A clone can install from committed files without access to the author’s synced records.
The IDE can use the same operations through the package’s declared exports.
Consumers cannot rely on deep imports from `dist/`.

## References

[1]: https://doc.rust-lang.org/cargo/faq.html#why-have-cargolock-in-version-control "Cargo FAQ: why have Cargo.lock in version control"
[2]: https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json "npm: package-lock.json is intended to be committed into source repositories"
