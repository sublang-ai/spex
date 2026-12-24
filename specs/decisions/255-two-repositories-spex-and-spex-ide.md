<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-255: Two Repositories, spex and spex-ide

## Status

Accepted (2026-12-05); revised (2026-12-24).
Amends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-199](199-release-gated-full-validation.md), [DR-220](220-tags-own-release-versions.md), [DR-253](253-a-test-file-that-outlives-its-tests-fails-by-name.md).
Amended by [DR-272](272-accounts-are-registry-accounts.md).

## Context

The IDE needs a service for sessions, records and a connected interface.
The package manager works from files, Git and registry access alone.
The IDE can depend on that library without making every CLI installation carry the backend and engine.

The products need independent validation and release schedules.
The packaged app must identify the exact published CLI it carries, which a local workspace version cannot guarantee.

## Decision

### The boundary

- `spex` owns the executable and library in the root `@sublang/spex` package, its scaffold, guards and skills. Functions that work on specs, guards, packages or accounts with files and Git belong here.
- `spex-ide` owns the core, interface, desktop and server shells, journeys and demo. Reading, writing or syncing a home’s records and the spec view’s reader belong with the connected interface.
- `@sublang/spex` never depends on the core. The existing CLI commands stay usable without an agent runtime or provider setup.
- Commands that draft specs or suggest guards using agents also belong in `spex`. They may need Cligent or Playbook. Choose how to carry those dependencies when needed, resolving the cycle first if using Playbook, which itself depends on `@sublang/spex`.

### The repositories and their history

- Both repositories preserve the shared history through the division without rewriting it. `spex-ide` retains the `app-v*` tags.
- `spex` keeps its name, tags, published releases and npm source address. Its single root package ships `scaffold/` directly.
- App releases publish from `spex-ide`. Its first app release takes the last one published in `spex` as the starting point for its notes.
- An issue belongs in the repository its subject is in.

### The contract between them

- The IDE consumes the same library as the CLI ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)). It takes `@sublang/spex` from npm at a declared version range, locked with its integrity value.
  Its committed files name no workspace link, path, Git address or tarball for it.
  The registry-only gate checks that the core, both shells and the browser journeys resolve the same version from the npm registry with matching integrity at every resolved path.
  Playbook's and the compiler's own copies are theirs, and the gate does not count them.
- The public surface of `@sublang/spex` is its executable and its declared exports; a change that breaks either is a major version.
- The two also meet in a project's folder, where the one library runs at two versions.
  `spex.yaml` and `spex.lock` are the package inputs they share, and a version refuses one whose format is newer than it knows.
  What either leaves under `.spex/` and in `specs/`, the other takes by its contents, never by which host wrote it: an install keeps a tree whose record and files match the lock and replaces any other [[environments-7](../packages/environments.md#environments-7)], and a placed spec is its package's or the project's by its bytes and the placement record [[environments-41](../packages/environments.md#environments-41)].
- Neither repository names a file of the other by path.
  The CLI's `testing` export supplies the stand-in registry and the exit guard ([DR-253](253-a-test-file-that-outlives-its-tests-fails-by-name.md)) that the core's test runner preloads from the installed package.
- Each shell names as its scaffold command the installed `@sublang/spex` entry on its own executable.
  The installed package always carries its built entry, so nothing runs the registry's `npx`: with no entry found, creating a project is refused naming the package.
- `spex-ide` checks that the versions of Playbook, Cligent, slc and the agent SDKs it ships agree.

### Releasing and adopting

- Each repository versions its own releases, the CLI when a release is started ([DR-220](220-tags-own-release-versions.md)). The CLI's tags are `cli-v*` and the app's are `app-v*`.
- A numbered CLI beta (`X.Y.Z-beta.N`) publishes under `next` on npm and as a GitHub prerelease. A stable CLI release publishes under `latest`.
- An adoption pull request in `spex-ide` updates the version range, lock and spec references. Its checks resolve every cited item at the adopted tag.
- A breaking CLI release takes a new major version. A beta before it is optional, and a stable release may take any commit on `main` that passes the release's full checks ([DR-199](199-release-gated-full-validation.md)).
- The CLI's release never waits on `spex-ide`. The IDE validates an adoption with its own full checks, journeys and packaged desktop included, and moves to a stable CLI release when it is ready.
- A stable app release locks a stable CLI release. A beta app release may lock a CLI prerelease.
- For joint development, `spex-ide` can install a locally packed CLI tarball without saving it.

### Checks

- Each repository protects its own `main` behind one `checks` result and merges on green.
- The CLI's one package follows [DR-199](199-release-gated-full-validation.md) for pull requests and releases. Its TLC cache belongs here ([DR-228](228-ci-keeps-its-downloads.md)).
- `spex-ide` selects suites by affected workspace and lints documentation-only changes with the installed CLI. It runs its own full validation before an app release.
- A test goes with the side whose rule it checks.
  That the core holds no copy of the library, and that the example's `meta.md` matches the scaffold's, are checked in `spex-ide` against the installed package.
- The Skill Atlas page's browser tests go with the skill to `spex`, with a browser as a development dependency only.

### Specs

- Each repository has its own `specs/` tree, with `meta.md` taken from the scaffold, which `spex` owns.
- Each repository owns the specs of the code it implements. `spex` keeps `cli`, `lint`, `scaffold`, `guards`, `agent-skills` and `skill-atlas`, and `spex-ide` keeps app-specific packages. A library behavior belongs in `spex` whichever host uses it.
- `environments`, `git-host` and `storage` retain their names and item IDs across the split. Each item lives in only one repository. Where a requirement spans both sides, the ID stays with its subject and the other side gets a separate requirement.
- Only the repository holding the larger share of a divided package allocates new items there. The other keeps its items and adds later requirements in its own packages. Neither reuses an ID held by the other.
- `git`, `licensing` and `release` state conventions of a project: each repository holds them, with the items that apply to it, and numbers its later items on its own, as any two projects do.
- Specs reference one way, as the code depends: a `spex-ide` item may reference a `spex` item; no `spex` item references `spex-ide`.
- Such a reference is a numbered external reference [[meta-19](../meta.md#meta-19)] to the item's anchor in the `spex` repository at the tag of the adopted release, the form the specs already use for items of Playbook and Cligent.
- Each repository keeps of every earlier decision what is in force there.
  A record that concerns only the other side is removed; one that concerns both is rewritten to what applies.
  Numbers up to this record's are never reused in either repository; each numbers its later records from 256, and a later number names a decision in its own repository only.
- This record is kept in both.
- The one guard binds CLI code and stays in `spex`.
  A person approves it again in each change that alters what its approval records.

### Declined

- **The core in `spex`.**
  It would put the app's backend and the whole engine under the CLI and separate Playbook from the compiler and shells that must agree with it.
- **A records package in `spex`.**
  Without the command line reaching records, nothing there would use it, and extracting it is larger than the division itself.
- **Placing the CLI's specs in `spex-ide` as installed spec packages.**
  A divided package's name would clash with its placed copy, and the external reference is already how the specs name another project's items.
- **A separate library package beneath the CLI.**
  One package with declared exports already serves both hosts.
- **Gating the stable CLI release on an IDE adoption.**
  It made the core's release depend on the IDE's pull requests and CI, against the one-way dependency, and held every other consumer to one consumer's schedule.
  The major version announces a break; each consumer adopts it on its own schedule.
- **Requiring a stable release to name a published beta's commit.**
  No versioning standard requires it, and it held fixes merged after the last beta back from a stable release until another beta.
  The full checks of the exact commit and package already cover what is published.

## Consequences

- A change spanning the repositories lands in `spex` first and reaches `spex-ide` by adoption of a published version. The packaged app carries that version.
- A library phrase added in `spex` needs its translation in `spex-ide` when that release is adopted; the app's build refuses the adoption until it is there.
- The spec format has readers in both repositories: the CLI's lint and the spec view's reader.
  A change to the format reaches the app by a CLI release and an adoption.
