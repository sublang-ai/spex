<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-104: Spec Package Format and Client Environments

## Status

Accepted (2026-10-04); revised (2026-10-06).
Amends [DR-015](015-reference-content.md), [DR-036](036-file-state-store.md), [DR-037](037-playbook-12-adoption.md), [DR-045](045-unified-session-storage.md), [DR-058](058-chat-assisted-playbook-authoring.md), [DR-059](059-issue-delivery-through-dev.md), [DR-081](081-the-app-supplies-the-compiler.md).
Amended by [DR-113](113-a-projects-environment-lives-in-its-working-folder.md), [DR-124](124-skills-reach-every-agent.md), [DR-125](125-your-own-groups-path-sources-live-in-its-clone.md), [DR-151](151-publish-local-spec-packages.md), [DR-152](152-install-a-known-package.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-174](174-what-a-package-provides-is-placed.md), [DR-176](176-global-playbooks-and-a-placed-playbook-runs.md), [DR-241](241-reviewable-builtin-gears.md), [DR-246](246-remove-groups-and-team-servers-from-the-clients.md), [DR-251](251-installs-copy-from-the-store.md).

## Context

- Spex decides the spec package format and the environments; spex.pub, the registry, keeps the dependency declaration it checks [[8]] and its interface [[9]], and takes the format in its own decision record [[11]].
- This record builds on [DR-103](103-the-home-and-its-groups.md), which defines the home's global and project records and the working folders.
- Spex's work forms one pipeline. Source material, such as a description or an intent, becomes a spec in the GEARS form [[meta-6](../meta.md#meta-6)]. A spec becomes skills, playbooks and applets, which are browser-server applications. Each phase is optional.
- The purpose: you install any subset of this, in the language you want, for one project or for yourself, and every clone of a project gets the same tools.
- The Agent Skills specification [[1]] fixes a skill folder's layout. Playbooks and applets have native layouts. The spec package format holds each in its own layout instead of restating it.
- Spex copies four things from package managers: Cargo keeps requests apart from the exact lock [[4]]; a Cargo dependency comes from a registry, a local path or a Git repository [[5]]; npm installs a package with the packages it depends on [[10]]; and pnpm keeps each distinct file once in one store [[6]].

## Decision

The core uses the installed package manager for environments in working folders and the global environment. It seeds and prepares built-in playbooks, serves environment state, exposes package authoring and makes installed artifacts available to the engine.

### Playbooks

- Compiling is authoring. `slc`, the playbook compiler, runs in an authoring session, a session that writes the spec package, in the working folder that holds it, and writes the compiled files beside the playbook's text. The registry never compiles.
- A placed playbook runs wherever its environment reaches; a `playbooks.<id>` entry in the config a session runs with names the player for each role, and a role no entry binds is played by `dev.<role>` ([DR-176](176-global-playbooks-and-a-placed-playbook-runs.md)). Spex hands the launcher each placed playbook's module location at launch and writes no path into a shared file.
- The built-in playbooks are a spec package the app ships. The app seeds its files into the store and requests it once in the global environment when the home is made ([DR-176](176-global-playbooks-and-a-placed-playbook-runs.md)), so the built-in playbooks work offline from the first start. The lock pins its version like any other; an app update changes no environment by itself, except that startup advances the global environment's registry-sourced built-ins to the release the app ships ([DR-241](241-reviewable-builtin-gears.md)).

## Consequences

- The Playbooks surface becomes a view over environments: what each installs, the player for each role, and authoring.
- Acceptance checks: a whole spec file published and installed unchanged; a translation chosen by the environment's language and a fallback recorded; what a playbook requires installed with it, and an unresolvable dependency reported before running; the same lock installed on two devices; a stale lock after changed requests or a changed path-source manifest; a path source missing on a device reported; two working folders of one project each running their own path source; a Git source at a commit; conflicting version requirements named; a generated skill running the exact playbook in the project's working folder; the built-in spec package working offline; a skill and a playbook of one name refused in one environment until one is aliased; compile, request and launch in one flow.
- spex.pub's DR-017 [[11]] retires the `mode` of its DR-013 [[8]] and validates the one-file spec, the language folders, and the playbook and applet kinds.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[4]: https://doc.rust-lang.org/cargo/guide/cargo-toml-vs-cargo-lock.html "Cargo.toml vs Cargo.lock"
[5]: https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html "Cargo: specifying dependencies from registries, paths and Git repositories"
[6]: https://pnpm.io/motivation "pnpm: Motivation"
[8]: https://github.com/sublang-ai/spex-pub/blob/main/specs/decisions/013-package-dependencies-compose-include.md "spex.pub DR-013: Package Dependencies with Compose and Include"
[9]: https://github.com/sublang-ai/spex-pub/blob/main/specs/decisions/016-registry-interface-for-format-2.md "spex.pub DR-016: Registry Interface for Format 2"
[10]: https://docs.npmjs.com/cli/v11/commands/npm-install/ "npm install: a package's declared dependencies are installed with it, and a folder is installed in place"
[11]: https://github.com/sublang-ai/spex-pub/blob/main/specs/decisions/017-format-2-releases-at-the-registry.md "spex.pub DR-017: Format 2 Releases at the Registry"
