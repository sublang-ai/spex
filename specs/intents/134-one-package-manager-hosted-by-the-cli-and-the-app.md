<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-134: One Package Manager, Hosted by the CLI and the App

## Status

Completed. The [public package manual](https://github.com/sublang-ai/spex.space/pull/54) merged and [CLI 5.0.0](https://github.com/sublang-ai/spex/releases/tag/cli-v5.0.0) was published on 2026-11-03.

## Intent

Make the `spex` command line the package manager, complete without a running app, and have the app's core host the same library: top-level `add`, `remove`, `install`, `update`, `list`, `search`, `new`, `publish`, `login`, `logout` and `whoami`; environments complete in their folder under `.spex/`; the Space an environment names; packages under development at `spex-packages/<org>/<pkg>/` published by name; the attached client, the endpoint file and the `project`, `auth` and `package` groups gone, under [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md).

## Deliverables

- [x] DR-165, the `cli` spec package, and the amended `environments`, `playbook-library`, `storage`, `core-service`, `server-shell` and `space` packages, with the superseded records and `attached-cli` removed [[1]] [[2]].
- [x] The package-manager library moved into `packages/cli` and exported from `@sublang/spex`, the core importing it, the agent table as library data with the core's parity test, the stand-in registry moved with it [[3]] [[4]] [[5]].
- [x] Environments complete in their folder: installs under `<root>/.spex/`, `.spex/.gitignore`, the former clone trees removed at the next install, `space` in `spex.yaml` and written at pairing, engine preparation at use [[2]] [[6]] [[7]] [[environments-11](../packages/environments.md#environments-11)] [[environments-9](../packages/environments.md#environments-9)].
- [x] The command line's verbs with their integration suites against the stand-in registry and host, the attached client, endpoint file and old groups removed [[8]] [[9]] [[10]] [[11]].
- [x] `spex-packages/<org>/<pkg>/` in the authoring session, the Add-from-folder placeholder, Publish by name on the Enable tab and the environment rows, and the browser journeys [[environments-10](../packages/environments.md#environments-10)] [[playbook-library-70](../packages/playbook-library.md#playbook-library-70)] [[playbook-library-93](../packages/playbook-library.md#playbook-library-93)].
- [x] The getting-started guide, the CLI README and both changelogs.
- [x] Public Space package manual merged and CLI 5.0.0 released.

## Tasks

1. Specs: DR-165, `cli.md`, the amendments and removals, `spex lint` clean.
2. Library: move `packages/core/src/environment/`, the versioned-file and origin helpers, the registry client, the sign-in client and credential store and the home's instance entries into `packages/cli/src/lib/`, export them from `@sublang/spex`, make the core depend on the workspace package, static agent table with the parity test, stand-in registry moved; every suite green.
3. Environments in their folder: `.spex/` layout, `.gitignore`, migration of former clone trees, `space` field and pairing write, engine preparation at use, `environment.publish` by name; the core's suites and journeys green.
4. The command line: the verbs, their output and exit codes, the removal of the attached client and endpoint file and of the core's hello marker; `cli-15` to `cli-19` green.
5. The IDE: `spex-packages/<org>/<pkg>/` in authoring and Add from folder, Publish by name; UI tests and journeys green.
6. Docs and changelogs; then, after the review, the public manual and CLI 5.0.0 prepared, tagged and published.

## Verification

- `spex lint` clean after each spec change.
- `npm test` across workspaces and `npm run e2e` green on the branch; CI green on each pull request before merge.
- The packed CLI walked on a scratch home against the stand-in registry and host by its integration suites; `spex search`, `spex add` and `spex install` walked against the public Space from a fresh `npx @sublang/spex@5.0.0` once it is released.

## References

[1]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-1 "Spex cli-1"
[2]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-26 "Spex environments-26"
[3]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-14 "Spex cli-14"
[4]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-16 "Spex environments-16"
[5]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-18 "Spex environments-18"
[6]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-7 "Spex environments-7"
[7]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-2 "Spex environments-2"
[8]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-2 "Spex cli-2"
[9]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-9 "Spex cli-9"
[10]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-10 "Spex cli-10"
[11]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/cli.md#cli-15 "Spex cli-15"
