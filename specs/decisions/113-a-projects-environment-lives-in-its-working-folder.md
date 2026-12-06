<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-113: A Project's Environment Lives in Its Working Folder

## Status

Accepted (2026-10-29).
Amends [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-251](251-installs-copy-from-the-store.md).

## Context

- [DR-104](104-spec-package-format-and-client-environments.md) placed every environment, `spex.yaml` with `spex.lock`, in the spex repository, synced with the sessions and intents, on the rule of the “The Home and Its Records Repositories” decision and [DR-104](104-spec-package-format-and-client-environments.md) that nothing is committed with the code.
- The owner asked whether best practice keeps a project's manifest and lock under the home or in the working folder beside its spec packages.
- Every package manager keeps its manifest and lock with the code: Cargo tracks `Cargo.lock` in a new package so every build resolves alike [[1]], and npm commits `package-lock.json` for the same reason [[2]]; the agents' project-level skill folders live in the repository as well.
- An environment is the code's configuration: it says which skills and playbooks work on this code at this commit, and that differs by branch, is reviewed with the code, and is needed wherever the code is checked out.
- A record is not: a session or an intent is about the code, has its own audience and no branch, and is read without the code; that is why records left the working folder.
- Kept apart from the code, a project's environment drifts: one environment stands across every branch; a path source inside the working folder is pinned from a manifest outside it; a change in what the project installs is reviewed with no code change; a clone of the code, or a job built from it, cannot find what to install.

## Decision

Resolve paths from the environment’s working folder and keep manifest, lock, installed state and placed files there. An external edit is observed by the next operation.

## Consequences

- Acceptance checks: a new project's working folder holding the two files and its clone none; a working folder paired while holding a committed environment installed from it with nothing written; a branch switch that changes the lock installed; a path source and its manifest on one branch; an environment the reader does not commit listed as this device's; the global environment synced as one unit; a two-project home migrated with each project's files moved, the folder's copy winning, and the clone's removal pushed.
- What the reader sees: `spex.yaml` and `spex.lock` in the code's root and in its reviews; "Spec packages changed" in a Sync tab wherever a clone still holds the two files, the global records' own or a project's not yet migrated; "Not committed with the code" on the Playbooks surface where it applies.

## References

[1]: https://doc.rust-lang.org/cargo/faq.html#why-have-cargolock-in-version-control "Cargo FAQ: why have Cargo.lock in version control"
[2]: https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json "npm: package-lock.json is intended to be committed into source repositories"
