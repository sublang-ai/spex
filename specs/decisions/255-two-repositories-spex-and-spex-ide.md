<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-255: Two Repositories, spex and spex-ide

## Status

Accepted (2026-12-05).
Amends [DR-002](002-desktop-app-architecture.md), [DR-096](096-the-app-supplies-the-scaffold.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-167](167-the-compiler-shares-the-apps-engine.md), [DR-185](185-the-suites-a-change-reaches.md), [DR-199](199-release-gated-full-validation.md), [DR-220](220-tags-own-release-versions.md), [DR-253](253-a-test-file-that-outlives-its-tests-fails-by-name.md).

## Context

The owner asked to divide this repository in two: `spex`, holding every function of Spex that works from the command line, guards included, and `spex-ide`, holding the graphical interface.
The owner also decided that both repositories hold the history up to the division, that reaching a home's records and the Space sync from the command line is not a goal, and that `@sublang/spex` may depend on Cligent, or on Playbook, where a function needs it.

Measured on the tree of 2026-12-05:

- The code depends one way.
  The core, the shells and the journeys import seven exports of `@sublang/spex` (`environment`, `files`, `git-host`, `home-file`, `instance`, `words`, `testing`) and run its executable to scaffold a project; nothing in `packages/cli` imports the core, the interface or a shell.
- `@sublang/spex` is the lowest layer of the stack: Playbook and slc both depend on it, and it depends on neither, nor on Cligent.
  Its runtime dependencies are `yaml`, four Markdown parsing packages and `@openclaw/fs-safe`.
- The core is the interface's backend, not a library.
  Its entry is the service with its WebSocket protocol; 14 of its 54 modules, 3,400 of 41,800 lines, are free of the service, the sessions and the engine, and nothing but the interface, the shells and the journeys consumes it.
- One repository couples the two release channels where they share nothing.
  A change to the CLI runs every suite of the app, the CLI's release validation builds every workspace, and the packaged app carries the workspace's build of the CLI under whatever version its source holds: 5.0.0 while `cli-v6.0.0` is published.
- The two sides do change together: of the last 300 commits, 56 touched the CLI and 27 of those also touched the core, the interface or a shell.
- The specs divide by package as the code does: 6 packages specify the CLI side, 17 the app side, 3 state the conventions every project keeps, and 3 (`environments`, `git-host`, `storage`) specify one function hosted on both sides.
  Only 5 citations run from an app-side package to a CLI-side one, and none the other way.
- Their items do not divide so yet.
  The CLI-side packages cite the three shared ones 47 times, and some of the items they cite state the shared behavior as the core's: `cli-6` relies on `environments-14`, the reply to `environment.get`, and `cli-10` on `git-host-3`, a sign-in on the server shell.
  `cli-19` asserts a rule of the core's own sources.

## Decision

### The boundary

The division is today's package line: `spex` keeps the published `@sublang/spex` package, and `spex-ide` takes everything that depends on the core.

| Repository | Holds |
| --- | --- |
| `spex` | `packages/cli` (the `spex` executable and the library), `scaffold/`, `guards/`, `skills/` |
| `spex-ide` | `packages/core`, `packages/ui`, `apps/desktop`, `apps/server`, `e2e`, `demo/` |

- No module moves across that line for the division.
  The home's records, the Space sync and the spec view's reader of the spec tree stay in the core.
- A later function belongs in `spex` where it works on specs, guards, packages or accounts with files and Git, and in `spex-ide` where it reads or writes a home's records or serves a connected interface.
- `@sublang/spex` never depends on the core.
- The verbs it has today need no agent runtime and no provider set up, and stay so.
  The verbs that draft specs or suggest guards with an agent belong to `spex`.
  What they depend on, and how the package carries it, is decided with the first of them; a dependency on Playbook is a cycle to resolve there, because Playbook depends on `@sublang/spex`.

### The repositories and their history

- The existing repository stays `spex`: it keeps its name, its tags, its releases and the npm package's source address.
- `spex-ide` starts as a complete copy of this repository's history, with the `app-v*` tags.
- Each repository then removes the other's files by ordinary commits; no history is rewritten in either.
- In `spex` the package moves to the repository's root, as one package with no workspaces; the scaffold ships from `scaffold/` with no staged copy.
- Releases already published stay where they are; new app releases publish from `spex-ide`.
  The first of those takes as its predecessor the last app release published from `spex`, so its notes list the changes since that one.
- Open pull requests are merged or closed before the division, and open issues move to the repository their subject is in.

### The contract between them

- `spex-ide` takes `@sublang/spex` from the npm registry at a declared version range, locked with its integrity value.
  Its committed files name no workspace link, path, Git address or tarball for it.
  The registry-only gate checks the copy the core and the shells resolve: one version, from the npm registry.
  Playbook's and the compiler's own copies are theirs, and the gate does not count them.
- The public surface of `@sublang/spex` is its executable and its declared exports; a change that breaks either is a major version.
- The two also meet in a project's folder, where the one library runs at two versions.
  `spex.yaml` and `spex.lock` are the package inputs they share, and a version refuses one whose format is newer than it knows.
  What either leaves under `.spex/` and in `specs/`, the other takes by its contents, never by which host wrote it: an install keeps a tree whose record and files match the lock and replaces any other [[1]], and a placed spec is its package's or the project's by its bytes and the placement record [[2]].
- Neither repository names a file of the other by path.
  What the app's tests need from the CLI ships in its `testing` export: the stand-in registry and the test runners' exit guard.
- Each shell names as its scaffold command the installed `@sublang/spex` entry on its own executable.
  The installed package always carries its built entry, so nothing runs the registry's `npx`: with no entry found, creating a project is refused naming the package.
- The engine gate of [DR-167](167-the-compiler-shares-the-apps-engine.md) goes with `spex-ide`, which holds the Playbook, Cligent, slc and agent SDKs it checks.

### Releasing and adopting

- `spex` keeps the `cli-v*` channel and `spex-ide` the `app-v*` channel, each deriving its version from its tag.
- The CLI gains prereleases: a `cli-vX.Y.Z-beta.N` tag publishes to npm under the `next` tag, never `latest`, and as a GitHub pre-release.
  A stable release's notes list the changes since the stable release before it, whatever prereleases lie between.
- `spex-ide` adopts a CLI release by a pull request that changes its range and lock and moves its spec references to that release's tag, whose checks find every item they name there.
- A CLI release that breaks the executable or an export is published first as a prerelease.
  `spex-ide` adopts that on a pull request that passes the app's full validation, because a pull request's selected checks run neither the journeys nor the packaged desktop.
  The stable tag then names the commit that prerelease named.
- A stable app release locks a stable CLI release; a beta app release may lock a prerelease.
- For work on both at once, `spex-ide` installs a tarball packed from a `spex` checkout without saving it.

### Checks

- Each repository protects its own `main` behind one `checks` result and merges on green.
- `spex` has one package, so every pull request builds it and runs its tests, the spec lint and `spex verify`; its full validation is the platform matrix before a CLI release.
- `spex-ide` keeps the selection of the suites a change reaches, among its own workspaces; documentation alone runs the spec lint of the installed CLI.
- The cache of the pinned TLC jar stays with `spex`; the Electron and dugite caches go with `spex-ide`.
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
- Those new items take their IDs in this repository before the division, where one tree allocates them.
  After it, a divided package takes new items in one repository only, the one holding more of its items; the other keeps the items it has and states a later requirement of that subject in a package of its own.
- `git`, `licensing` and `release` state conventions of a project: each repository holds them, with the items that apply to it, and numbers its later items on its own, as any two projects do.
- Specs reference one way, as the code depends: a `spex-ide` item may reference a `spex` item; no `spex` item references `spex-ide`.
- Such a reference is a numbered external reference [[meta-19](../meta.md#meta-19)] to the item's anchor in the `spex` repository at the tag of the adopted release, the form the specs already use for items of Playbook and Cligent.
- Each repository keeps of every earlier decision what is in force there.
  A record that concerns only the other side is removed; one that concerns both is rewritten to what applies.
  Numbers up to this record's are never reused in either repository; each numbers its later records from 256, and a later number names a decision in its own repository only.
- This record is kept in both.
- The one guard binds CLI code and stays in `spex`.
  A person approves it again in each change that alters what its approval records: where step 1 rewords the items it checks, and at step 5, where its binding and its kept fault name the new paths.
- Intent records under way are finished or closed before the division.

### Order

1. In this repository, remove every path by which one side names a file of the other, and rewrite the spec items so that each states one side's requirement and none that `spex` keeps cites one that `spex-ide` keeps; a person approves the guard again where that rewords its items.
2. Prove the boundary.
   From a tree without `packages/cli`, against a packed `@sublang/spex` tarball, the app side builds, passes its suites and a browser journey, creates a project from each shell and launches the packaged desktop.
   Each side's spec tree, cut from the one tree with its own map, passes the spec lint on its own.
3. Publish that CLI release.
4. Copy the history to `spex-ide`, remove the CLI side there, leaving the spec tree and the decision records that are its own, and adopt the published release.
5. In `spex`, remove the app side, leaving the spec tree and the decision records that are its own, move the package to the root and approve the guard again.

### Declined

- **The core in `spex`.**
  It would put the app's backend and the whole engine under the CLI, divide three times as many spec items between the repositories, and split Playbook from slc and the shells that must agree with it.
- **A records package in `spex`.**
  Without the command line reaching records, nothing there would use it, and extracting it is larger than the division itself.
- **Placing the CLI's specs in `spex-ide` as installed spec packages.**
  A divided package's name would clash with its placed copy, and the external reference is already how the specs name another project's items.
- **A separate library package beneath the CLI.**
  One package with declared exports already serves both hosts.

### Effect on earlier decisions

- [DR-002](002-desktop-app-architecture.md): the npm-workspaces repository holding both release channels becomes two repositories; the three layers and the one protocol stand.
- [DR-096](096-the-app-supplies-the-scaffold.md): the scaffold command is the installed package's entry, not the checkout's own build, and the fallback to the registry's `npx` ends with the unbuilt checkout it served.
- [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md): the core imports the library from the registry package, not from the workspace; one library and two hosts stand.
- [DR-167](167-the-compiler-shares-the-apps-engine.md): the app's own `@sublang/spex` joins the runtime inputs that must come from the registry; Playbook's and the compiler's own copies stay their own.
- [DR-185](185-the-suites-a-change-reaches.md) and [DR-199](199-release-gated-full-validation.md): the selection, the documentation rule and each channel's full validation apply per repository as above.
- [DR-220](220-tags-own-release-versions.md): each repository prepares its one channel's version from its tag, and the CLI channel admits prerelease tags.
- [DR-253](253-a-test-file-that-outlives-its-tests-fails-by-name.md): the core's runner preloads the exit guard from the installed package.

## Consequences

- A change that needs both sides lands twice: in `spex` with a release or a prerelease, then in `spex-ide` by adoption.
  About three in ten of the recent commits to the core were of this kind.
- The executable and the library's exports become a contract kept by version, with one consumer to prove each break against before it is stable.
- A CLI change no longer runs the app's suites, and a CLI release builds no workspace of the app.
- The packaged app carries one published CLI, named by its version.
- A library phrase added in `spex` needs its translation in `spex-ide` when that release is adopted; the app's build refuses the adoption until it is there.
- The spec format has readers in both repositories: the CLI's lint and the spec view's reader.
  A change to the format reaches the app by a CLI release and an adoption.
- The app's earlier release pages stay in `spex`; the signing credentials, the branch protection and the caches are set up again in `spex-ide`.

## References

[1]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-7 "Spex environments-7"
[2]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-41 "Spex environments-41"
