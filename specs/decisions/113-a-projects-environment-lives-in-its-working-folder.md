<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-113: A Project's Environment Lives in Its Working Folder

## Status

Accepted (2026-10-29).
Amends [DR-103](103-the-home-and-its-groups.md), [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-246](246-remove-groups-and-team-servers-from-the-clients.md), [DR-251](251-installs-copy-from-the-store.md).

## Context

- [DR-104](104-spec-package-format-and-client-environments.md) placed every environment, `spex.yaml` with `spex.lock`, in the spex repository, synced with the sessions and intents, on the rule of [DR-103](103-the-home-and-its-groups.md) and [DR-104](104-spec-package-format-and-client-environments.md) that nothing is committed with the code.
- The owner asked whether best practice keeps a project's manifest and lock under the home or in the working folder beside its spec packages.
- Every package manager keeps its manifest and lock with the code: Cargo tracks `Cargo.lock` in a new package so every build resolves alike [[1]], and npm commits `package-lock.json` for the same reason [[2]]; the agents' project-level skill folders live in the repository as well.
- An environment is the code's configuration: it says which skills and playbooks work on this code at this commit, and that differs by branch, is reviewed with the code, and is needed wherever the code is checked out.
- A record is not: a session or an intent is about the code, has its own audience and no branch, and is read without the code; that is why records left the working folder.
- Kept apart from the code, a project's environment drifts: one environment stands across every branch; a path source inside the working folder is pinned from a manifest outside it; a change in what the project installs is reviewed with no code change; a clone of the code, or a job built from it, cannot find what to install.

## Decision

The core pairs a project with the environment in its working folder, migrates legacy project state once and exposes local and synchronized state separately.

### In the working folder

- Spex writes the two files at the working folder's root and touches the code's Git for nothing: it stages, commits and ignores nothing; the reader commits them, and the specs an install places ([DR-174](174-what-a-package-provides-is-placed.md)), with the code as any file, and Spex pushes nothing to the code ([DR-103](103-the-home-and-its-groups.md)).
- Where the reader does not commit them — the code is one they cannot push, one they keep clean, or no repository at all — this project's environment is this device's, and Spex says so where it lists the environment.
- An uncommitted environment is as safe as any untracked file; committing it is the protection.
- What the working folder holds at each use is the environment: a branch switch, a pull or a hand edit that changes the two files is a changed environment, installed from the lock as a lock a sync applied was, and a lock whose digest no longer matches its manifest is stale as before.
- A path source is a folder inside the working folder by a path relative to the working folder's root, where the manifest is, so the manifest and the sources it names are versioned together and a branch carries both.

### What stays

- The store under the home and `cache/` stand; the installed files lie under the working folder's own `.spex/`, which ignores itself ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)), and the exports into the agents' folders are listed in the working folder's `.git/info/exclude`.
- The lock's rules, resolution, the registry and Git sources, authoring and publishing stand.
- The global environment, in the global records repository, still holds what you add for yourself, exported into your agents' home folders.

### Migration

- On the first start after the upgrade, Spex moves each project's `spex.yaml` and `spex.lock` from its clone into its working folder where the folder holds none; where the folder already holds a `spex.yaml`, the folder's stands and the clone's copy is dropped.
- The removal from the clone is a local change the next sync carries to the host.
- A project whose working folder is missing on this device keeps the clone's copy until the folder is found, when its move runs.
- It runs once per project under the root lease and leaves a receipt; the installed files are not touched.
- A device that syncs the removal before upgrading finds the project's environment gone until it upgrades, so every device upgrades together, the coordinated upgrade [DR-108](108-the-root-lease-names-the-machine.md) asks of a shared store.

## Consequences

- Acceptance checks: a new project's working folder holding the two files and its clone none; a working folder paired while holding a committed environment installed from it with nothing written; a branch switch that changes the lock installed; a path source and its manifest on one branch; an environment the reader does not commit listed as this device's; the global environment synced as one unit; a two-project home migrated with each project's files moved, the folder's copy winning, and the clone's removal pushed.
- What the reader sees: `spex.yaml` and `spex.lock` in the code's root and in its reviews; "Spec packages changed" in a Sync tab wherever a clone still holds the two files, the global records' own or a project's not yet migrated; "Not committed with the code" on the Playbooks surface where it applies.

## References

[1]: https://doc.rust-lang.org/cargo/faq.html#why-have-cargolock-in-version-control "Cargo FAQ: why have Cargo.lock in version control"
[2]: https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json "npm: package-lock.json is intended to be committed into source repositories"
