<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-255: Two Repositories, spex and spex-ide

## Status

Accepted (2026-12-05); revised (2026-12-14).
Amends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-199](199-release-gated-full-validation.md), [DR-220](220-tags-own-release-versions.md), [DR-253](253-a-test-file-that-outlives-its-tests-fails-by-name.md).

## Context

The owner asked to divide the one repository in two: `spex`, holding every function of Spex that works from the command line, guards included, and `spex-ide`, holding the graphical interface.
The owner also decided that both repositories hold the history up to the division, that reaching a home's records and the Space sync from the command line is not a goal, and that `@sublang/spex` may depend on Cligent, or on Playbook, where a function needs it.

The products need independent validation and release schedules.
The packaged app must identify the exact published CLI it carries, which a local workspace version cannot guarantee.

Measured on the tree of 2026-12-05:

- The code depends one way.
  The core, the shells and the journeys import seven exports of `@sublang/spex` (`environment`, `files`, `git-host`, `home-file`, `instance`, `words`, `testing`) and run its executable to scaffold a project; nothing in `packages/cli` imports the core, the interface or a shell.
- `@sublang/spex` is the lowest layer of the stack: Playbook and slc both depend on it, and it depends on neither, nor on Cligent.
  Its runtime dependencies are `yaml`, four Markdown parsing packages and `@openclaw/fs-safe`.
- The core is the interface's backend, not a library.
  Its entry is the service with its WebSocket protocol; 14 of its 54 modules, 3,400 of 41,800 lines, are free of the service, the sessions and the engine, and nothing but the interface, the shells and the journeys consumes it.
- The specs divide by package as the code does: 6 packages specify the CLI side, 17 the app side, 3 state the conventions every project keeps, and 3 (`environments`, `git-host`, `storage`) specify one function hosted on both sides.
  Only 5 citations run from an app-side package to a CLI-side one, and none the other way.
- Their items do not divide so yet.
  The CLI-side packages cite the three shared ones 47 times, and some of the items they cite state the shared behavior as the core's: `cli-6` relies on `environments-14`, the reply to `environment.get`, and `cli-10` on `git-host-3`, a sign-in on the server shell.
  `cli-19` asserts a rule of the core's own sources.

## Decision

### The boundary

The division is the package line: `spex` keeps the published `@sublang/spex` package, and `spex-ide` takes everything that depends on the core.

| Repository | Holds |
| --- | --- |
| `spex` | the `@sublang/spex` package at its root (the `spex` executable and the library), with `scaffold/`, `guards/`, `skills/` |
| `spex-ide` | `packages/core`, `packages/ui`, `apps/desktop`, `apps/server`, `e2e`, `demo/` |

- No module moved across that line for the division.
  The home's records, the Space sync and the spec view's reader of the spec tree stay in the core.
- A later function belongs in `spex` where it works on specs, guards, packages or accounts with files and Git, and in `spex-ide` where it reads or writes a home's records or serves a connected interface.
- `@sublang/spex` never depends on the core.
- The verbs it has today need no agent runtime and no provider set up, and stay so.
  The verbs that draft specs or suggest guards with an agent belong to `spex`.
  What they depend on, and how the package carries it, is decided with the first of them; a dependency on Playbook is a cycle to resolve there, because Playbook depends on `@sublang/spex`.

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
- The engine gate of the “The Compiler Shares the App's Engine” decision goes with `spex-ide`, which holds the Playbook, Cligent, slc and agent SDKs it checks.

### Releasing and adopting

- Each repository derives its version from its own tags ([DR-220](220-tags-own-release-versions.md)). The CLI uses `cli-v*` and the app uses `app-v*`.
- A numbered CLI beta (`cli-vX.Y.Z-beta.N`) publishes under `next` on npm and as a GitHub prerelease. A stable CLI release publishes under `latest`.
- An adoption pull request in `spex-ide` updates the version range, lock and spec references. Its checks resolve every cited item at the adopted tag.
- A breaking CLI release needs a published beta first. Ordinary IDE pull request checks omit journeys and the packaged desktop, so require a merged adoption pull request whose final head passed full IDE validation with that exact beta. The stable CLI tag must name the beta's commit.
- A stable app release locks a stable CLI release. A beta app release may lock a CLI prerelease.
- For joint development, `spex-ide` can install a locally packed CLI tarball without saving it.

### Checks

- Each repository protects its own `main` behind one `checks` result and merges on green.
- The CLI's one package follows [DR-199](199-release-gated-full-validation.md) for pull requests and full release validation. Its TLC cache belongs here ([DR-228](228-ci-keeps-its-downloads.md)).
- `spex-ide` selects suites by affected workspace and lints documentation-only changes with the installed CLI. It runs its own full validation before an app release.
- A test goes with the side whose rule it checks.
  That the core holds no copy of the library, and that the example's `meta.md` matches the scaffold's, are checked in `spex-ide` against the installed package.
- The Skill Atlas page's browser tests go with the skill to `spex`, with a browser as a development dependency only.

### Specs

- Each repository has its own `specs/` tree, with `meta.md` taken from the scaffold, which `spex` owns.
- `spex` keeps `cli`, `lint`, `scaffold`, `guards`, `agent-skills` and `skill-atlas`; `spex-ide` keeps the 17 app-side packages.
- `environments`, `git-host` and `storage` are divided.
  Each keeps its name and its item IDs in both repositories; each item lives in one, with the code that implements it, and neither repository reuses an ID the other holds.
- A behavior the library implements is stated in `spex`, whichever host its item names today.
  An item of any package that states a requirement of each side keeps its ID on the side of its subject, and the other requirement becomes a new item on the other side.
- Those new items took their IDs before the division, where one tree allocated them.
  Since then a divided package takes new items in one repository only, the one holding more of its items; the other keeps the items it has and states a later requirement of that subject in a package of its own.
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
  It would put the app's backend and the whole engine under the CLI, divide three times as many spec items between the repositories, and split Playbook from slc and the shells that must agree with it.
- **A records package in `spex`.**
  Without the command line reaching records, nothing there would use it, and extracting it is larger than the division itself.
- **Placing the CLI's specs in `spex-ide` as installed spec packages.**
  A divided package's name would clash with its placed copy, and the external reference is already how the specs name another project's items.
- **A separate library package beneath the CLI.**
  One package with declared exports already serves both hosts.

## Consequences

- A change spanning the repositories lands in `spex` first and reaches `spex-ide` by adoption of a published version. The packaged app carries that version.
- A library phrase added in `spex` needs its translation in `spex-ide` when that release is adopted; the app's build refuses the adoption until it is there.
- The spec format has readers in both repositories: the CLI's lint and the spec view's reader.
  A change to the format reaches the app by a CLI release and an adoption.
