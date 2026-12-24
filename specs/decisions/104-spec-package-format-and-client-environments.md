<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-104: Spec Package Format and Client Environments

## Status

Accepted (2026-10-04); revised (2026-12-20).
Amended by [DR-124](124-skills-reach-every-agent.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-251](251-installs-copy-from-the-store.md), [DR-266](266-spec-package-format-3.md), [DR-269](269-a-release-holds-nothing-of-the-compiling-machine.md).

## Context

Source material can lead to a spec in the GEARS form [[meta-6](../meta.md#meta-6)] and to skills, playbooks and applets.
Each step is optional.
A project commits its package requests in `spex.yaml` and the resolved versions in `spex.lock` so every clone can install the same tools.
Each person can make separate choices in the global environment.
Keeping content in its native layout lets its own tools read it, including Agent Skills [[1]].
Spex separates requests from exact versions as Cargo does [[4]], supports registry, path and Git sources [[5]], installs dependencies with their package as npm does [[7]] and caches distinct files once as pnpm does [[6]].

## Decision

The library validates releases and resolves requests into an exact lock from which each checkout can install the same packages.
The release layout and environment schemas follow [DR-266](266-spec-package-format-3.md).

### Release identity and portable files

- A spec package is named `<org>/<pkg>`, both lowercase kebab-case and at most 64 characters each.
- A release is the immutable files of one spec package at one Semantic Versioning 2.0.0 version [[2]].
- Paths are portable, with components of at most 255 bytes, no control characters, none of `/ \ : * ? " < > |`, no trailing dot or space and no Windows device name [[3]].
  Paths are unique after NFC and case folding.
  Links and special files are rejected.
- A release keeps, per file, its path, its bytes and one executable flag.
  Nothing else.
- A translated spec keeps the item ids of the original.
- Ship native dependencies in captured release files.
  Bundle any required content outside `node_modules/` because folder capture skips those directories [[environments-1](../packages/environments.md#environments-1)].
  The release includes everything an applet needs to be served as it stands.

### Dependencies

- A dependency names another spec package this one requires and which versions fit.
  Installing a spec package installs every spec package it requires.
- Installing supplies no credentials and authorizes nothing to run.
- A citation of another spec package's items is not a dependency.
  `dependencies` lists only what must be installed.

| Form | Example | Satisfied by |
| --- | --- | --- |
| exact | `1.2.3` | that version only |
| caret | `^1.2.3` | that version up to the next major, the next minor for major zero, or the next patch for major and minor zero |
| tilde | `~1.2.3` | that version up to the next minor |

Build metadata is ignored.
A prerelease satisfies a version requirement only when the requirement itself names a prerelease of the same `major.minor.patch`.

### Resolution

- The dependency graph holds the requested spec packages and everything they require, at any depth.
  A cycle is allowed and adds nothing.
- A solution gives every spec package one version so that every version requirement holds.
  Caret and tilde never pick a version its publisher yanked.
  An exact requirement or installing from the lock may.
  Nothing picks a version the registry's operator suppressed.
- Among solutions Spex takes the highest, comparing the versions of requested spec packages first, then the rest, each in name order.
  The search has no default limit on candidate trials.
- If the registry returns `404 not_found` for the index of a package required solely as a dependency, rule out the releases that need it and continue within the requests.
  Report each higher release passed over for that reason without claiming to know whether the package is missing or private.
  A failed index read for a direct request or any other index error stops resolution.
  In particular, `403 forbidden` can reflect a failed credential check, so choosing an older release could change the lock on a temporary loss of access.
- When no solution exists, Spex reports the version requirements in conflict before anything runs.
  For an unavailable dependency give the registry's answer and the releases requiring it.
- Installing from a valid existing lock takes what the lock says and resolves nothing.
- A lock is stale when its request digest no longer matches `spex.yaml`, or a present path source no longer matches the locked package, version, dependencies or `main`, or lacks an entry named there.
  Installing from a stale lock installs and places nothing new, leaves the previous files in place and requires resolution.
- A direct request fixes that package's source for everything that requires it.
  Every other package comes from the registry.

### Installing

- For registry and Git sources, install the release files, checking portable paths and each file's SHA-256 against the lock.
  The digest comes from the registry's file list or the Git tree at the locked commit.
  Use the verified store under the home as [DR-251](251-installs-copy-from-the-store.md) decides.
  Installation runs no package code.
- A path source uses its files where they are, as path dependencies do in Cargo [[5]] and npm [[7]].
  It copies nothing into `.spex/packages/`.
  Each working folder runs its own files, and a device lacking the folder reports it missing.
- `cache/` holds disposable archives and metadata.
  Registry credentials live in `local/credentials.yaml`.
- An environment changes atomically.
  The new installed files are complete before they replace the old ones.
- A locked registry release is fetched only from its recorded origin or an origin the host explicitly trusts in its place ([DR-168](168-independent-package-registry.md)).

### Placement

Install every package whole and place only the entries it provides through `main`, as [DR-174](174-what-a-package-provides-is-placed.md) and [DR-266](266-spec-package-format-3.md) decide.
An aliased skill has its `name` rewritten only in the placed copy to match its folder name [[1]].
The rewrite leaves the verified files in the release and store unchanged.

### Format policy

A breaking change raises `format`.
A compatible addition uses an `x-` prefixed manifest field, which a reader ignores.
A reader refuses an unknown format, skipping incompatible versions in a mixed registry index.
The registry API version is independent of the release format and stays at `/api/v1` under [DR-266](266-spec-package-format-3.md).

### Publishing

- A package under development is a release folder at `spex-packages/<org>/<pkg>/` in the environment's root ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
  Publishing uploads its release files as they stand, after the same checks the registry makes.
  A working folder may hold any number of packages under development.
- The registry checks shape and references only.
  It never compiles, converts, translates or runs content.
  Whether a translation says what its original says, and the content of specs, skills, playbooks and applets, are the publisher's responsibility.
- To share before publishing, request the package by Git from its repository at a commit or publish a prerelease to a private namespace at the registry.

## Consequences

A lock fixes package versions across devices.
A path dependency still uses the checkout's own files, so two branches can run different work in progress under the same path.
A missing or hidden dependency of a newer release need not prevent an unrelated request from resolving again with an older release.
Finding the highest solution or establishing a conflict can take time on a graph with many alternatives.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
[3]: https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file "Naming Files, Paths, and Namespaces"
[4]: https://doc.rust-lang.org/cargo/guide/cargo-toml-vs-cargo-lock.html "Cargo.toml vs Cargo.lock"
[5]: https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html "Cargo dependencies from registries, paths and Git repositories"
[6]: https://pnpm.io/motivation "pnpm motivation"
[7]: https://docs.npmjs.com/cli/v11/commands/npm-install/ "npm install"
