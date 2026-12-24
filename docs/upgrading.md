<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Upgrading from an earlier release

The [changelog](../CHANGELOG.md) lists every change of each release.

## Spec package format 3

Format 3 needs Spex 8 or later. Run `npm install -g @sublang/spex` and check `spex --version`.

**Upgrade the team together.** Before sharing the new files, update the CLI on developer machines and in CI, and use a compatible IDE.
Package releases use format 3, while the project's `spex.yaml` and `spex.lock` both use format 2.
Spex 7.0.0 and 8.0.0-beta.3 refuse either upgraded project file.

The Spex Space registry switched to format 3 only and removed earlier releases.
An old lock cannot download those files again, and an earlier client cannot install their format 3 replacements.
If an old client failed to add an exact version, check `spex.yaml` for a request it may have left behind.
If a dependency has no compatible release, ask its publisher to [migrate and republish](#convert-a-release-folder) at a new version.
An older client can still use a separate, unconverted project with its original folder or Git sources if all dependencies remain available.

### Convert a release folder

Pass the format 2 release folder as the source. The converter reads its `meta.yaml` and copies the release into a new folder.
It needs no environment, network or Spex home.
Passing a file or a format 1 release fails. A format 3 release needs no migration.
Give both paths, relative to the directory where you run the command or absolute.
Choose a destination outside `spex-packages/` so `spex publish` won't discover the copy as a second package.

```sh
spex migrate spex-packages/my-org/toolkit review/toolkit
```

The source is unchanged. The destination must not exist or be inside the source.
The report shows the destination as you entered it.
The copy keeps the package's identity and version. It rewrites the manifest and preserves the bytes and executable flags of the files it moves.
The converter skips Git metadata, `node_modules/`, `.DS_Store` and [excluded compiler output](../specs/packages/environments.md#environments-1).

| Format 2 | Format 3 |
| --- | --- |
| `specs/<language>/<pkg>.md` | `spec/<pkg>.md` for the original, `spec/<pkg>.<tag>.md` for translations |
| `skills/<language>/<id>/` | `skills/<id>/` |
| `playbooks/<language>/<id>/` | `playbooks/<id>/` |
| `applets/<id>/` | unchanged |
| `artifacts` and `provides` | explicit public paths in `main` |

Review the reported `main` list, every path mapping and the removed metadata.
The report includes unchanged paths. Removed metadata is printed as YAML and warnings go to standard error.
If the original `meta.yaml` contains comments, Spex warns that the rewrite drops them.
Copy any comments you need into `review/toolkit/meta.yaml` before replacing the original.
The converter preserves the prior public entries, with support entries outside `main`.
It rewrites no embedded references and runs no release code.
Fix references to old paths in text, scripts and compiled modules before using the copy.

Conversion refuses source artifacts or `sources/`, multiple language folders for a skill or playbook, unaccounted files, an empty public list and invalid or colliding paths.
Those releases need an author's review to produce a valid format 3 folder.
A refusal changes no source and leaves no partial destination.

After review, move the original folder somewhere safe outside `spex-packages/`, then move `review/toolkit` to `spex-packages/my-org/toolkit`.
If you use a path request instead, set its `path` in `spex.yaml` to the reviewed folder.
For a Git source, choose a revision containing the migrated release.
Before republishing, raise `version` in the copy's `meta.yaml`, for example from `0.1.0` to `0.1.1`.
Published versions and checksums stay immutable. Sign in to the project's registry and check the preview before uploading.
If the project still uses format 1 requests, [review and convert them](#review-requests-and-replace-the-old-lock) first or publish from a separate format 2 project.

```sh
spex login
spex publish my-org/toolkit --dry-run
spex publish my-org/toolkit
```

### Review requests and replace the old lock

Format 3 installs every package and dependency whole and exposes each one's `main` entries.
An old per-entry selection could therefore add commands or adopt a spec as project law if discarded without review.
Commands that use the package requests refuse format 1 and any remaining `select` until you review them.

**No packages yet?** A project whose `spex.yaml` says `packages: {}` and whose `spex.lock` is missing or lists no package has nothing to review.
With a Spex later than 9.0.0, run `spex update` once. With 9.0.0 or earlier, first set `format: 2` in `spex.yaml` by hand, then run it.
The later release changes the format number in `spex.yaml`, keeps the rest of the file as you wrote it and writes a format 2 `spex.lock`:

```text
Brought spex.yaml and spex.lock to format 2
Up to date
```

If your project commits these files, commit both. Then skip the steps below. The other package commands change nothing and tell you to run `spex update`.
This shortcut needs an ordinary UTF-8 `spex.yaml` with no other error. If either file is a link, or `spex.yaml` has an invalid field, set `format: 2` yourself and correct what Spex reports.

You can run `spex login`, `spex whoami`, `spex logout` and `spex search <query>` before editing `spex.yaml`.
They use its `registry` setting or the public registry if you omit it, leaving requests and the lock untouched.
Search lists compatible versions of public packages. For a private package, sign in and check the versions with its publisher.

1. Run `spex list` for review instructions. With format 1 or a remaining `select`, it exits 1 without changing files or looking up versions.
   Review every package in format 1, or just those with `select` in format 2. Find the format 3 release you want to use.
   - **Registry** — Open the package link, choose a version and open its `meta.yaml`.
   - **Local folder** — If its `meta.yaml` says `format: 2`, [convert the folder](#convert-a-release-folder) from the project root and review the new copy.
   - **Git** — Choose a revision containing a format 3 release. Read `meta.yaml` in the repository's requested subfolder if it has one.
2. Review what `main` in each `meta.yaml` adds, including public entries from dependencies.
   If a request has `select`, compare it with `main` before removing `select`, even for an empty selection.
3. If an alias key still uses an old entry name, replace it with the corresponding public path.
   For example, if the package exposes `skills/greet`, change `alias: {greet: hello}` to `alias: {skills/greet: hello}`.
   A `spec` alias names only the global spec skill and leaves project spec paths unchanged.
4. Change any incompatible registry requirement, folder path or Git revision to use the release you reviewed.
5. If `spex.yaml` still says `format: 1`, set `format: 2`. Run `spex update` explicitly.
   A successful resolution replaces the format 1 lock with a format 2 lock and installs the packages. A failed resolution preserves the old lock.
   Check the reported skill placements and removals against your review, especially skills the old selection excluded. Run `spex list` to see all installed skills and their agent folders.
6. Review and commit `spex.yaml`, `spex.lock` and the placed specs with your code.
   A fresh clone can then run `spex install` without resolving again.

Do not change the old lock's format number by hand.
`add`, `remove`, `install` and `list` refuse a format 1 lock even after requests have been reviewed.
Search and default version selection omit incompatible registry releases.
An exact incompatible version, or a range with no compatible match, requires a compatible publication from its author.

The IDE must apply the same review to its global environment, including requests it created itself, and explicitly update it through the shared library.
The CLI does not manage environments inside the Spex home.
A format 2 built-in seed must be replaced by a format 3 seed.
When installing a current lock, an unavailable compatible seed falls back to the locked registry release.
If neither source serves the built-in release, it is left uninstalled while the other packages install.

## Guard check records

Earlier versions could record a file edited during verification as proved even though the proof covered the previous contents.
Spex therefore rechecks each format 1 `guards/<guard>/checked.json` once, even if its digests match.

Use Spex 8 or later, which writes format 2 guard records.
[Set up TLAPM](guards.md#what-spex-verify-needs), run `spex verify` and commit the resulting records after the guards pass.
Changing the format alone requires no new approval.
Do not edit the format number by hand.

## Scaffolding a project

Earlier versions of `spex scaffold` added an Apache-2.0 `LICENSE` if the project had no file named `LICENSE`.
If your setup relied on this, supply your own license file when creating a project.
For existing projects, review any previously generated `LICENSE` and the header format in `specs/packages/licensing.md`.
Upgrading leaves both an existing license and a customized header format in place.

## From rule-miner

`guard-candidates` 2.0.0 replaces `rule-miner` and works with or without specs.
You can upgrade the skill independently of the Spex CLI.

1. Save any changes you made to `rule-miner/references/ranking.md`.
2. In the same project, run `npx skills add sublang-ai/spex --skill guard-candidates`.
   If you installed `rule-miner` globally, add `-g` to both the install and removal commands.
3. Apply your saved preferences to the new skill's [ranking guide](../skills/guard-candidates/references/ranking.md).
4. Replace `rule-miner` with `guard-candidates` in saved prompts and workflows, then run `npx skills remove rule-miner`.

Ask your agent to [find rules to guard](../README.md#find-rules-to-guard).
It checks the available specs, guards and project evidence before recommending rules.

## From 9.0.0

- **Breaking:** `spex verify` calls no agent. Drop `--revise`: it is an
  unknown option now, and the run exits `1`. Drop `SPEX_AGENT` too:
  nothing reads it.
- Remove the CI job that brought guards in step, and anything else that
  waits for exit status `3`: no run ends with it any more. Keep the job
  that runs `spex verify`.
- Ask your agent instead. Where only a guard's code changed and the guard
  no longer fits it, the report says so and what to ask for. See
  [Bringing a guard in step](guards.md#bringing-a-guard-in-step).
- If you ran the agent unattended, start it yourself, outside Spex, for
  each guard whose model is as last checked and whose code is not. This
  lists them, with [jq](https://jqlang.org/):

  ```sh
  spex guard read | jq -r '.[] | select(.checked.model == "same" and .checked.code == "changed") | .name'
  ```

  Run `spex verify` first: a guard that passes on the changed code drops
  off the list. One whose result is `Violated on the code` stays on it:
  look at that code before you start an agent. Spex no longer checks
  what the agent changed, so
  [read its commit](guards.md#review-the-revision) before you merge.
- If a Git source in your `spex.lock` holds a compiled playbook's
  `<id>.playbook/build-manifest.json`, or the `package.json` the playbook
  engine writes beside it, update every Spex that shares the lock
  together, CI and the Spex app included. `spex install` keeps a current
  lock as it is. `spex update`, or any change to `spex.yaml`, now locks
  the source without those two files, which name folders of the machine
  that compiled. Spex 9.0.0 and earlier then refuse the lock wherever
  they must fetch the source. Or remove both files from the repository,
  keep them out of Git and run `spex update`, moving `rev` first where
  it names a commit or tag: every version reads that lock.
- `spex publish` and `spex migrate` leave those two files out as well.
  The engine's `package.json` gave the modules in `<id>.playbook/` their
  module type. If you publish a playbook whose readers load those modules
  directly, not the bundled `<id>.registry.mjs`, add a `package.json`
  holding `{ "type": "module" }` at `playbooks/<id>/` in your release.
  Without it they fail in a project whose own `package.json` says
  `"type": "commonjs"`.
- A playbook engine that checks the compiler's build record refuses an
  installed playbook's `<id>.mjs` until it is compiled again. Load its
  registry module instead.
- Upgrade Spex and the `guard` skill together, the skill with
  `npx skills update`. Copies from 3.12.0 to 5.0.3 look for `--revise`
  and stop without it. `guard` 6.0.0 needs the `spex guard` commands,
  which Spex 9.0.0 does not have, and stops without them. If
  `spex guard --help` fails, keep `guard` 4.0.0, which works with Spex
  9.0.0, or
  [use the CLI and skill from one checkout](guard-quickstart.md#use-a-source-checkout).
- **Breaking:** `spex login`, `logout` and `whoami` act on a registry
  account alone, and `--space` is refused as an unknown option. Remove
  it from scripts. No command replaces it: the CLI has no Space account.
  Registry sign-ins, `spex.yaml` and `spex.lock` stay as they are, so
  you needn't sign in or resolve again.
- `space` in `spex.yaml` is ignored, and `spex` no longer writes it.
  Leave it or remove it. Removing it changes the file, so run
  `spex install` afterwards.
- A Space sign-in stored in your Spex home stays there unused, because a
  Spex app sharing the home may still use it. To end it, sign out in
  that app, or run `spex logout --space <url>` with Spex 9 before you
  upgrade.
- If you import `@sublang/spex/git-host`, `home-file` or `environment`,
  the [changelog](../CHANGELOG.md) lists the exports that are gone.

## From 8.x

- Write `spex verify --output <folder>` where you wrote `--keep <folder>`,
  which is refused. A program that read the printed report can read
  [`report.json`](guards.md#keeping-a-runs-files) there instead.
- Run `npx skills update` if you installed the `guard` or `guard-history`
  skill. `guard` 4.0.0 and `guard-history` 2.0.0 need Spex 9.0.0 or later,
  and earlier versions of them use `--keep`. The update takes the newest
  `guard`: read [From 9.0.0](#from-900) before you run it.
- Update every Spex that uses the same Spex home. Processes sharing it no
  longer sign you out by refreshing the same sign-in at once, but only
  where each has this fix.
- If an agent folder, `specs`, `specs/packages` or `.gitattributes` in
  your project is a link that leads out of the project, Spex no longer
  places anything through it. See [what to do](packages.md#spexyaml-and-spexlock).
- Library consumers: a versioned write and `updateHomeFile()` may throw
  `FileBusyError` (code `file_busy`) from `@sublang/spex/files` where
  another process holds the file. Nothing was changed, and the write may
  be tried again.
- Library consumers: `moduleLocations()` in `@sublang/spex/environment`
  now lists a project playbook whose files are missing, with
  `present: false`. Its `version` is `null` for a Git source.
- Library consumers: what [From 7.x](#from-7x) says of `withRefreshLock`,
  of `assertWritable` and of `CredentialsBusy` in a call that refreshes a
  sign-in applies from 8.x too.

## From 7.x

The refresh lock below, with `withRefreshLock` and `assertWritable`, needs Spex 9.0.0 or later.

- Library consumers: `GitHostClient.signOutRefused` in
  `@sublang/spex/git-host` takes the credential pair a registry call
  presented, from the new `accessCredential()`, in place of its access
  secret alone. Keep the pair from `accessCredential()` with each call
  and pass that pair when the registry refuses it.
- A credential write may now throw `CredentialsBusy` (code
  `credentials_busy`) where another process holds the credential file
  for longer than a second; nothing was changed, and the write may be
  tried again. A call that needs a refresh, or that the service refused,
  may throw it too, where another process keeps that sign-in's refresh
  lock for 45 seconds. Its message says so where the service had already
  renewed or revoked the sign-in and only the file could not be changed.
- Library consumers: a `CredentialStore` of your own keeps working. If
  several processes share it, give it `withRefreshLock` so that they
  take turns to refresh, as they do with `fileCredentialStore()`. Give
  it `assertWritable` too if its writes can throw `CredentialsBusy`, so
  that Spex renews no sign-in it cannot save.
- Library consumers: `install()` in `@sublang/spex/environment`, handed
  no `registries`, no longer asks its `registry` about a package the
  lock records from another registry. Hand `registries` that map each
  locked source to the registry its lock records and any you trust in
  its place, as `installRegistryOrder()` gives them.
- Each skill folder an install places in `.claude/skills/` or
  `.agents/skills/` now holds a `.spex-placed` file, and the agent
  folder's `.spex-exports.json` is written with `format: 2`. The next
  install removes an empty manifest left by an earlier version. A folder
  counts as Spex's only while it holds that file and the manifest names
  it; any other folder there is yours and is left as it is. Folders an
  earlier release placed, under a manifest of `format: 1`, are still
  Spex's and are marked at the next install. A tool that compares a
  placed folder with its source file by file passes over
  `.spex-placed`, and one that reads `.spex-exports.json` accepts
  `format: 2`, or uses `placedSkills()` from `@sublang/spex/environment`.

## From 6.x

Spex 7.0 adds guards (`spex verify`, `spex approve`) and needs Node.js
22.15 or later.

- Installed packages are copies, no longer hard links into the Spex
  home. A folder an earlier release installed into is reinstalled once
  at its next `spex install`, `add`, `update` or `remove`, downloading
  nothing the home's store already holds.
- `spex scaffold --update` brings the decision-record rules meta-35,
  meta-36 and meta-37 into an existing `specs/` tree.
- Library consumers: `@sublang/spex/git-host` drops group and member
  operations, team-server discovery, tickets and seat sign-in, and the
  `@sublang/spex/environment` store drops `storeKey` and the
  `executable` argument of `has`, `put` and `pathOf`.

## From a pre-release source build

If your source build used `spex new`, use `spex export <org>/<pkg>` in its
place. It builds the folder by copying your files and can be run again
to refresh it. It adds nothing to `spex.yaml` and has no `--move`.
Before reusing a folder `spex new` made, follow the
[format 3 migration steps](#spec-package-format-3). A skill `--move` took
into it is edited there, since `spex export` refreshes a skill only from
a folder of yours.

Your next install places each package's spec in
`specs/packages/<pkg>.md`, where the folder holds `specs/`, in place of
its `<org>-<pkg>` skill; commit the new files. A skill that only
supports a playbook is no longer placed for your agents.

## From 4.x

Spex 5.0 replaces the commands that attached to a running app with
top-level commands that need no app:

| 4.x | 5.0 |
| --- | --- |
| `spex package init <org>/<name> ...` | `spex export <org>/<pkg> ...`, building `spex-packages/<org>/<pkg>/` from your files |
| `spex package add <org>/<pkg> --version <requirement>` | `spex add <org>/<pkg>@<version>` |
| `spex package add <org>/<pkg> --path <folder>` | `spex add <org>/<pkg> --path <folder>` |
| `spex package install` | `spex install` |
| `spex package resolve` | `spex update` |
| `spex package remove <org>/<pkg>` | `spex remove <org>/<pkg>` |
| `spex package search <query>` | `spex search <query>` |
| `spex package status` | `spex list` |
| `spex package publish <folder> [--dry-run]` | `spex publish <org>/<pkg> [--dry-run]` |
| `spex auth login --instance <origin>` | `spex login --registry <url>`, for a registry account |
| `spex auth status` | `spex whoami --registry <url>` |
| none | `spex logout` |
| `spex project add <folder>`, `spex project list` | none: no project needs adding |
| `--server`, `SPEX_SERVER_URL`, `--project`, `--timeout` | none: no app is needed |

The package commands now run inside the CLI on the folder's own files,
and the Spex app runs the same code. `spex.yaml` and `spex.lock` stand
at the top of the project folder, with the installed files under
`.spex/`; the two files an earlier app kept in a project's records move
into its project folder at the app's next start.

- A `spex.yaml` without `registry` uses the public registry for search,
  resolution and publishing. Name another package service in `registry`
  or use `spex publish --registry <url>` for one publication.
- `spex whoami` shows the registry account.
- `spex.lock` keeps each package's registry, version and checksum as
  recorded. An install downloads only from the registry it records,
  never from another registry you signed in to.
- A sign-in 4.x saved never counts at a registry: run `spex login --registry <url>` once for
  private packages and publishing.

A folder `spex package init` made at `spex-packages/<name>/` needs
[format 3 migration and review](#spec-package-format-3) before publication.
It publishes by name while `spex.yaml` adds it from its reviewed path. Exit code
`2` is gone. Deep imports such as `@sublang/spex/dist/cli.js` are no
longer importable; the `exports` of `package.json` name its modules.

## From 2.x

Spex 3.0 makes intent records disposable planning artifacts: no other
spec may cite or name an IR, and `specs/map.md` indexes decisions and
packages only. Run `spex scaffold --update`, remove intent rows from a
customized map and references to IRs from other specs, then reconcile
until `spex lint` passes.

## From 1.x

Spex 2.0 tightens the packages-only law introduced in 1.0. Run
`spex scaffold --update`, review the refreshed law and printed merge prompt,
then reconcile your packages until `spex lint` passes. In particular,
every package now requires Verification of its own behavior, behavior
citations from Verification stay inside that package, DR citations
use their exact IDs, and every item-bearing basename is tree-wide unique.

## From 0.x

A tree scaffolded by a spex 0.x release carries the older structural
generation of the law. Spex 2.0 and later use the following structure:

| | Previous generations (spex 0.x) | Packages generation (spex 2.0+) |
| --- | --- | --- |
| Layout | `specs/user`/`dev`/`test`, later `packages/` + `compositions/` | `packages/` only — composition is a package pattern |
| Cross-package behavior | binding and scenario items in composition files | behavior items binding inline to peers' External Behavior |
| Item IDs | ALLCAPS short form (`AUTH-3`) | lowercase file basename (`github-login-3`) |
| Item citations | `[AUTH-3](auth.md#auth-3)` | enclosed: `[[github-login-3](github-login.md#github-login-3)]` |
| Intent records | Goal, Deliverables, Tasks, Acceptance criteria | Status, Intent, Deliverables, Tasks, Verification |

The CLI detects but does not restructure a legacy tree:

- `spex scaffold --update` still refreshes the spex-owned law files, leaves all legacy content untouched, and prints a self-contained migration prompt instead of the ordinary update prompt when it recognizes a legacy generation.
- Plain `spex scaffold` refuses a tree with a legacy directory — it writes nothing and points at `--update` — so two generations never entangle.
- `spex lint` reports legacy directories as errors pointing the same way.

The structural migration itself — items reclassify, compositions fold into packages, intents get rewritten — is judgment work, not a script.
Give the printed prompt to any capable AI agent, let it loop until `spex lint` passes, and review the resulting diff.
