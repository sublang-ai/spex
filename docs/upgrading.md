<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Upgrading from an earlier release

The [changelog](../CHANGELOG.md) lists every change of each release.

## Guard check records

Earlier versions could record a file edited during verification as proved even though the proof covered the previous contents.
Spex therefore rechecks each format 1 `guards/<guard>/checked.json` once, even if its digests match.

Use a CLI that writes format 2, such as [a build from this checkout](guard-quickstart.md#use-a-source-checkout).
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

## From 7.x

- Library consumers: `GitHostClient.signOutRefused` in
  `@sublang/spex/git-host` takes the credential pair a registry call
  presented, from the new `accessCredential()`, in place of its access
  secret alone. Keep the pair from `accessCredential()` with each call
  and pass that pair when the registry refuses it.
- A credential write may now throw `CredentialsBusy` (code
  `credentials_busy`) where another process holds the credential file
  for longer than a second; nothing was changed, and the write may be
  tried again.
- Library consumers: `install()` in `@sublang/spex/environment`, handed
  no `registries`, no longer asks its `registry` about a package the
  lock records from another registry. Hand `registries` that map each
  locked source to the registry its lock records and any you trust in
  its place, as `installRegistryOrder()` gives them.
- Each skill folder an install places in `.claude/skills/` or
  `.agents/skills/` now holds a `.spex-placed` file, and the agent
  folder's `.spex-exports.json` is written with `format: 2`. A folder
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
to refresh it; it adds nothing to `spex.yaml` and has no `--move`.
A folder `spex new` made keeps working; a skill `--move` took into it is
edited there, since `spex export` refreshes a skill only from a folder
of yours.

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
| `spex auth login --instance <origin>` | `spex login --space <url>` |
| `spex auth status` | `spex whoami --space <url>` |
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
- `spex whoami` shows the registry account. Use
  `spex whoami --space <url>` for a Space account.
- `spex.lock` keeps each package's registry, version and checksum as
  recorded. An install downloads only from the registry it records,
  never from another Space you signed in to.
- A sign-in an earlier release saved stays a Space sign-in and never
  counts at a registry: run `spex login --registry <url>` once for
  private packages and publishing.

A folder `spex package init` made at `spex-packages/<name>/` still
publishes by name while `spex.yaml` adds it from that path. Exit code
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
