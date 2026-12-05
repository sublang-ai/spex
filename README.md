<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

*The essential spec layer AI agents need to build software reliably.*

Scaffolds a `specs/` directory so AI coding agents can read and follow
your project's requirements and design. It also manages spec packages:
it adds, installs and publishes specs, skills and playbooks in a
folder, with no running app. And it checks guards, which protect a
critical behavior on every change. Requires Node.js 22.15 or later;
`spex verify` alone also needs Java 11 or later and the TLA+ proof
system.

The graphical interface is maintained in [spex-ide](https://github.com/sublang-ai/spex-ide). The [skills guide](docs/skills.md) describes the skills this repository ships.

## Install

Install Spex CLI with Node.js 22.15 or later:

```sh
npm install -g @sublang/spex
spex --version
```

This installs the CLI without building or starting the IDE. The package
commands below need no running app. To scaffold specs without installing
the CLI globally:

```sh
npx @sublang/spex scaffold
```

### Install current source CLI

For development, use Git and Node.js 22.15 or later. Build the CLI and
install its packaged artifact from a source checkout:

```sh
git clone --depth=1 https://github.com/sublang-ai/spex.git
cd spex
npm ci
npm run build
npm install --global "$(npm pack --silent)"
spex --version
```

Check `spex --version` and `spex export --help` before continuing with a
development build.

After building, run `npm test` for the CLI and its library, or `npm run test:scripts` for skills and release tooling. Run `npx playwright install chromium` followed by `npm run test:skill-atlas` to exercise the Skill Atlas page.

## Quick start

The package commands act on the folder you run them in. They need no
running Spex app.

Use published packages in a project:

```sh
cd my-project
spex search toolkit
spex add my-org/toolkit
spex list
git add spex.yaml spex.lock
```

`spex add` adds the newest version as `^<version>`. To choose the
version, write it after the name: `spex add my-org/toolkit@~1.2.0`.
After a clone, `spex install` installs what `spex.lock` records. Public
packages need no sign-in; private ones need `spex login` first. Put real
names in place of the examples.

Build a package from a skill you already have, then publish it. This
example assumes your project uses the public registry.

```sh
spex login --registry https://spex.sublang.ai
spex export my-org/my-skill --skill .claude/skills/my-skill
spex publish my-org/my-skill --dry-run
spex publish my-org/my-skill
```

The login command signs you in to the public registry with a code in
your browser. Open the address it prints and enter the code it shows.
`spex export`
builds `spex-packages/my-org/my-skill/` by copying the skill, which
stays in `.claude/skills/` for your agent; it adds nothing to
`spex.yaml`. After you edit the skill, `spex export my-org/my-skill`
refreshes the copy. The dry run shows the registry, the version and the
files, and publishes nothing. Replace `my-org` with a namespace your
registry account can use; check
[Your orgs](https://spex.sublang.ai/account/orgs?scope=registry) when using
Spex Space. You can publish under your personal namespace when it is
available after registry sign-in.

## spex.yaml and spex.lock

A folder's packages are listed in two files at its top, `spex.yaml` and
`spex.lock`, and installed under `.spex/`. Each package command acts on
the nearest folder holding `spex.yaml`, the current one included, else
the top level of the Git work tree, else the current folder.

| Path | Holds | In Git |
| --- | --- | --- |
| `spex.yaml` | the packages you add and the registry they come from | commit it |
| `spex.lock` | the exact version, source and file digests of every package installed | commit it |
| `.spex/` | the installed files and the skills made for your agents | ignored by its own `.gitignore` |
| `spex-packages/<org>/<pkg>/` | each package you develop here | commit it |
| `specs/packages/<pkg>.md` | the spec a package provides, placed in your `specs/` | commit it |
| `.gitattributes` | the lines keeping `spex.yaml`, `spex.lock` and placed specs at LF on every checkout | commit it |
| `.claude/skills/`, `.agents/skills/` | the skills placed for your agents | ignored through `.git/info/exclude` |

A `spex.yaml` looks like this:

```yaml
format: 1
registry: https://spex.sublang.ai
space: https://your-space.example
language: en
packages:
  my-org/toolkit:
    version: ^1.2.0
  my-org/my-skill:
    path: spex-packages/my-org/my-skill
```

- `registry` is where packages come from and the default destination
  for `spex publish`. A new `spex.yaml` names the public registry, Spex Space
  at `https://spex.sublang.ai`; that is also the default when `registry`
  is absent.
- `space`, optional, is the Space this project's records sync with. It
  changes nothing about where packages come from.
- `language`, optional, picks each package's files in that language
  where the package has them, else its original.
- Each package has one source: `version` from the registry, `path` for a
  folder in this project, used in place, or `git` with `rev` and an
  optional `path` for a Git repository.
- A version is exact (`1.2.3`), caret (`^1.2.3`: any 1.x from 1.2.3) or
  tilde (`~1.2.3`: any 1.2.x from 1.2.3).

To change the project registry, edit `registry` in `spex.yaml`, preserving
the other fields. `spex search` and `spex add` use that choice.
`spex publish --registry <url>` selects a destination for that command.
`spex login --registry <url>` signs in at an address without changing
the project's configuration.

`spex install` installs what `spex.lock` records, so every clone
installs the same files. It updates `spex.lock` first only where the
file is missing or out of date: `spex.yaml` changed since, or a folder
package's `meta.yaml` no longer matches it. `spex update` moves to the
newest versions `spex.yaml` allows, on purpose. Downloaded files are
checked against the digests in `spex.lock` and kept once in the home's
`store/`, then copied into `.spex/packages/`, as npm copies from its
cache, so a folder's installed files are its own.

Only what a package's `meta.yaml` `provides` is placed: a playbook's
source spec, or a skill the playbook requires, is installed but placed
nowhere. Installed skills reach every agent. Each one is placed in
`.claude/skills/<name>/` for Claude Code and `.agents/skills/<name>/` for
Codex, Gemini CLI, Kimi Code and OpenCode. A playbook's launch skill
goes to `.claude/skills/` only. A folder of yours under the same name
stays as it is, and the command says it left that skill out.

A package's spec is placed in your `specs/` as
`specs/packages/<pkg>.md`, its first line naming the package and
version, for you to commit with your code. Edit it and it is yours: Spex
leaves it standing and says which newer version waits. A file of that
name of your own keeps the spec out, and a folder without `specs/` gets
none until you run `spex scaffold`.

The Spex app reads the same files. Open the folder as a project in the
app, before or after you use the CLI, and its **Packages** tab shows the
same packages. What one writes, the other reads at its next use. Only
the app:

- runs an installed playbook in a session, with a default player for
  each role and choices on the **Playbooks** tab;
- prepares each installed playbook to run on its engine;
- holds the built-in playbooks, `sublang/playbooks`, which come with
  Spex as a global package. `spex install` uses a copy the app keeps in
  the same home, or a registry, where it can; otherwise it leaves them
  to the app and says so.

## Commands

The tables follow `spex --help`. `spex <command> --help` prints a
command's lines and every option it takes; `spex --version` prints the
installed version.

### Packages in this folder (spex.yaml, spex.lock, .spex/)

| Command | What it does |
| --- | --- |
| `spex add <org>/<pkg>[@<version>]` | Add a package (newest by default) |
| `spex add <org>/<pkg> --path <folder>` | Add a package from a folder in this project |
| `spex remove <org>/<pkg>`, alias `rm` | Remove a package |
| `spex install`, alias `i` | Install what `spex.lock` records |
| `spex update` | Update to the newest versions `spex.yaml` allows |
| `spex list`, alias `ls` | What is added, installed, and placed for your agents |
| `spex search <query>` | Find packages at the registry |

### Your packages

| Command | What it does |
| --- | --- |
| `spex export <org>/<pkg> [--spec <file>] [--skill <folder>]…` | Build it in `spex-packages/<org>/<pkg>/` from your files |
| `spex publish [<org>/<pkg>] [--registry <url>] [--dry-run]` | Publish it to the registry |

### Sign-in

| Command | What it does |
| --- | --- |
| `spex login [--registry <url> \| --space <url>]` | Sign in with a code in your browser |
| `spex logout [--registry <url> \| --space <url>]` | Sign out |
| `spex whoami [--registry <url> \| --space <url>]` | Who you are signed in as, and where |

### Specs

| Command | What it does |
| --- | --- |
| `spex scaffold [<path> \| --update]` | Start `specs/` and point your agents at it |
| `spex lint [<path>]` | Check `specs/` for structure, IDs and citations |

[Scaffolding specs](#scaffolding-specs) and [Linting](#linting) describe
them in full.

### Guards

| Command | What it does |
| --- | --- |
| `spex verify [--keep <folder>] [<guard>…]` | Check that each guard's protected behavior still holds; `--keep` leaves every file generated for TLC and the proof system, with its command lines, in a folder outside the project |
| `spex approve <guard>` | Record your approval of a guard's items and files |

[Guards](#guards-protect-critical-behavior-on-every-change) describes
them in full.

### `spex add`, `remove`, `update` and `list`

- `spex add <org>/<pkg>` adds the newest version the registry lists
  that is no prerelease, as `^<version>`; `@<version>` adds the one you
  write. `--path` adds a folder in this project instead, read in place.
  It installs and places what each package provides, a spec in
  `specs/packages/<pkg>.md`, and prints where each went, the spec's line
  as `spex list` reads it. A malformed name or version, a version and
  `--path` together, a folder outside this project or holding no
  `meta.yaml` of that package, and a package the registry does not list
  to you are each refused before anything is written.
- `spex remove` drops a package you added, with what only it needed,
  and refuses one `spex.yaml` does not list. The built-in playbooks
  cannot be removed: "sublang/playbooks comes with Spex".
- `spex update` updates every package at once and prints each one whose
  version changed. It takes no package name.
- `spex list` heads with the folder and the registry, then lists what
  is **Added** to `spex.yaml`, what is **Installed** with its version
  and source — from the registry, from a folder, from Git or built in —
  and the **Skills for agents** with the folders each is placed in. A
  last line says what to do: `Not installed yet — spex install` after a
  clone, or what changed with `spex update` once `spex.yaml` or a folder
  package changed. In a folder with no packages, it says so and names
  `spex add`.
- Beneath an installed package that provides a spec, `spex list` says
  where the spec stands, and each package its links wait for:

  ```text
  Installed
    my-org/rules    1.1.0  from the registry  installed
      spec edited in specs/ — left as yours, 1.1.0 waiting
    my-org/toolkit  1.2.0  from the registry  installed
      spec in specs/packages/toolkit.md
      2 links wait for my-org/base — spex add my-org/base
  ```

  One link reads `1 link waits`. A spec a file of yours keeps out reads
  `spec not placed — specs/ holds <pkg>.md already`, and one in a folder
  with no `specs/` reads `spec needs specs/ — spex scaffold`.

### `spex export`

- `<org>` and `<pkg>` are lowercase letters, digits and single hyphens,
  at most 64 characters each.
- It copies: your skill folders and your spec stay where they are, and
  nothing is added to `spex.yaml`.
- Each `--skill` folder needs a `SKILL.md` whose frontmatter `name` is an
  Agent Skills name. It lands at `skills/<language>/<name>/`.
- The `--spec` file must be named `<pkg>.md`. It lands at
  `specs/<language>/<pkg>.md`. A package holds at most one spec.
- The spec's citations are rewritten for the package: one of the spec of
  a package in `spex-packages/`, or of a spec this folder's install
  placed, becomes its address, `spex:<org>/<pkg>#<id>`; one of a spec of
  no package is dropped, its words kept; a decision record's link keeps
  its text. Each citation dropped or reduced is printed as a warning.
- `--language <tag>` sets `<language>`, else `en`.
- A first export writes `meta.yaml` at version `0.1.0`, with `provides`
  listing the kinds you gave. Its description is `--description <text>`,
  else the first skill's `description`, else the spec's first paragraph
  under its Intent heading. Its license is `--license <id>`, else `MIT`
  where the folder's `LICENSE` begins with "MIT License", else
  `Apache-2.0`. The folder's `LICENSE` is copied in, and a README made.
- Run again, it refreshes the spec and each skill from your files: the
  spec `<pkg>.md` wherever it stands under `specs/`, and each skill from
  a folder of its name in `.claude/skills/` or `.agents/skills/` that
  Spex did not place. `meta.yaml` stays as you left it; a `--skill` or
  `--spec` naming something new adds its entry. A playbook stays as it
  is, and anything not found is reported and left as it was.
- Every rule is checked before anything is written. A refusal writes
  nothing.
- Export works without signing in or contacting a registry. Its
  publishing-rights notice reminds you to check the namespace with the
  registry; creating a local package grants no right to publish it.

### `spex publish`

- With a name, it publishes the folder `spex.yaml` adds that package
  from, else `spex-packages/<org>/<pkg>/`. With no name, it publishes the
  one package under `spex-packages/`, and lists them where there are
  several.
- It uses `--registry <url>` if given, otherwise the `registry` in
  `spex.yaml`, or `https://spex.sublang.ai` if the project has no registry
  setting. Use the same flag for the dry run and upload when overriding
  the project registry. Sign in at the chosen registry with
  `spex login --registry <url>`.
- The org is the namespace before `/` in the package's name. At Spex
  Space, check [Your orgs](https://spex.sublang.ai/account/orgs?scope=registry)
  in your registry account. A valid, available sign-in name becomes your
  personal namespace automatically; you can also claim an organization
  you own.
- Packages are public by default. **Private packages** restricts a
  namespace's packages to its personal owner or organization members.
- A signed-in dry run and every publication check that the registry
  authorizes your account to publish under the namespace. An unsigned
  dry run still validates local files, and reports that publishing
  rights are unchecked.
- `meta.yaml` needs a `description` and a `license`.
- `--dry-run` prints `Publishing <org>/<pkg>@<version> to <registry>`
  and the files, and publishes nothing. A publish prints the same first
  line, then the package's page at the registry.
- A release never changes. Raise `version` in `meta.yaml` before you
  publish again.

## Signing in

A registry sign-in and a Space sign-in are separate, even at one
address: the first reads private packages and publishes, the second
syncs a project's records.

```sh
spex login
spex login --registry https://spex.sublang.ai
spex login --space https://your-space.example
spex whoami
spex logout --registry https://spex.sublang.ai
```

- With no flag, `login`, `logout` and `whoami` act on the registry
  `spex.yaml` names, or the public registry when it names none.
  `--registry <url>` or `--space <url>` picks another; the two cannot be
  combined.
- These sign-in commands leave the project registry setting alone.
  Edit `registry` in `spex.yaml` to change it, or pass `--registry <url>`
  to `spex publish` for one invocation.
- `spex login` signs in with a code in your browser: it prints an
  address and a code, and waits until you approve or deny there, or the
  code expires. Ctrl-C stops it and saves nothing.
- A sign-in you already have is reported and kept; `--force` replaces
  it. Signing in to a registry adds no Space.
- `spex whoami` prints only the selected registry account, with
  `@<login>` or `signed out`. Use `spex whoami --space <url>` to inspect
  a Space account separately; `(default)` marks the home's default Space.

  ```text
  Registry  Spex Space  @me
  ```

- `spex logout` signs out of the one it acts on. Signing out of a
  registry keeps your Space sign-ins, and signing out of a Space keeps
  your registry sign-in. A Space you signed out of stays listed as
  `signed out`.
- Public packages need no sign-in. Private packages and publishing need
  a registry sign-in on the computer running the command.
- A `<url>` is just the address, like `https://spex.sublang.ai`: the
  host, with a port where it is not the default, and no path. `http` is
  accepted only for a loopback address such as `localhost`.
- The home is `SPEX_HOME`, else `~/.spex`. The Spaces you signed in to
  are listed in its `home.yaml`; sign-ins are kept in
  `local/credentials.yaml`, readable by you alone. No command prints a
  token.

## Exit codes

The package commands exit with these codes. `scaffold`, `lint`,
`verify` and `approve` keep their own.

| Code | Meaning |
| --- | --- |
| `0` | the command succeeded |
| `1` | a refusal or a failure, its cause on standard error |
| `130` | interrupted, as by Ctrl-C |

A cause is one line naming the registry, the Space or the file by its
name, and ends in what to do where there is something to do:

```text
acme/secret: not at Spex Space, or private — spex login, then retry
Spex Space could not be reached — check the connection, then retry
my-org is not yours at Spex Space — claim it at https://spex.sublang.ai/account/orgs?scope=registry
sign-in expired at Spex Space — spex login
spex.lock is from a newer Spex — update Spex
```

An interrupted install leaves the last installed files and `spex.lock`
in place. An interrupted publish cannot take back a release the registry
already accepted.

## Limits

- The CLI acts on a project folder's packages. Global packages, available
  in every project of yours, are managed on **Playbooks** in the app.
- No command adds a Git source. A `git` package you write in `spex.yaml`
  by hand is installed as written. The Space `spex.yaml` names, else your
  default Space, lends its Git access to the repositories it holds while
  you are signed in there; other repositories use this computer's Git
  access. A registry sign-in gives no Git access.
- The built-in playbooks, `sublang/playbooks`, come with the Spex app as a
  global package, removable there like any other package.
  `spex install` installs them from the copy the app keeps in the same
  home, where there is one, or from the registry, else leaves them to
  the app.

## Scaffolding specs

```sh
spex scaffold
```

This creates:

- **`specs/`** — the spec tree and its law:
  - `specs/packages/` holds one file per spec package: a self-contained `## Intent`, the behavior its users may rely on (`## External Behavior`), implementation hidden from them (`## Internal Behavior`), and the tests of its own claims (`## Verification`) — one read covers one package.
    Behavior that emerges from several packages working together is itself a spec package citing the peers' External Behavior — there is no compositions directory.
  - `specs/decisions/` and `specs/intents/` hold decision records (DRs) and intent records (IRs); `specs/map.md` indexes decisions and packages and `specs/meta.md` is the spec of specs.
  - Two starter packages (`git.md`, `licensing.md`) and a sample intent record seed the tree.
- **`LICENSE`** — the verbatim Apache-2.0 text at the target root, written only when no `LICENSE` exists there.
- **Agent instruction files** — a managed section that tells coding
  agents to read relevant specs, settle conflicts in them first, and keep
  specs and code aligned: `CLAUDE.md` for Claude Code, `AGENTS.md` for
  Codex, Kimi Code, and OpenCode, and `GEMINI.md` for Gemini CLI.

See `specs/decisions/000-spec-structure-format.md` and `specs/meta.md` for the spec format and naming conventions.

Idempotency: rerunning `scaffold` is safe — authored specs and content
outside Spex's managed `## Specs (Source of Truth)` sections stay
untouched. Agent instruction files are reconciled as described below.
(`--update` edits more, mechanically; see below.)

### Agent instructions

Interactive scaffold and update runs infer the current instruction
targets and ask for a quick default-yes confirmation. If you have
changed agents, decline and select the agents you use now. A fresh
project defaults to all supported targets.

For a non-interactive run, or to select directly, pass agent names:

```sh
spex scaffold --agents=claude,codex
spex scaffold --update --agents=gemini,kimi
```

Supported names are `claude`, `codex`, `gemini`, `kimi`, and
`opencode`; `all` selects all of them. The selection is the desired
state: Spex adds or refreshes selected managed sections and removes its
managed section from deselected targets, preserving all other content.
An otherwise empty deselected instruction file is removed.

### Linting

Check the specs tree at any time:

```sh
spex lint
```

The linter validates the layout, package file sections and their order, item IDs — lowercase `<pack>-<N>` matching the file's basename, unique across the tree — citations (enclosed inline links like `[[pack-3](pack.md#pack-3)]` whose files and anchors exist), Verification items citing the behaviors they check, reference markers, record sections, and the `map.md` index.
Relationship-metadata lines like `Verifies:` are errors — the citations woven into an item's statement are the single source of its relationships.
Directories of previous spec generations (`specs/compositions/`, `specs/user/`, …) are errors pointing to `spex scaffold --update` for the migration prompt (see [Upgrading](#upgrading-from-an-earlier-release)).
Errors exit non-zero; warnings do not.

**Try it:** review the sample intent record `specs/intents/000-spdx-headers.md` and the header format the scaffold pinned in `licensing-9` of `specs/packages/licensing.md`, replacing any `<license>` or `<holder>` placeholder it left, then prompt your AI coding agent:

```text
Complete IR-000
```

### Localization

Specs are scaffolded in English by default. To scaffold in another language, pass `--lang`:

```sh
spex scaffold --lang zh
```

Chinese (`zh`) is currently bundled. Any file without a localized template falls back to English, so the tree is always complete. The chosen language is recorded in `specs/meta.md` and reused automatically on `spex scaffold --update`.

To switch an existing tree to another language:

```bash
spex scaffold --update --lang zh
```

This rewrites the bundled specs in the target language and prints a prompt you can hand an AI agent to translate the project's own specs; passing the language the tree already uses is just an ordinary update.

### Updating templates

When a new release ships updated templates, refresh them with:

```sh
spex scaffold --update
```

It runs from within a git repository and requires a clean `specs/` working tree, so every edit stays reviewable.

- Spex-authoritative *framework* files (`specs/meta.md` and the spec-format decision record) are refreshed unconditionally, including when they are absent. If you had modified one of these, `--update` warns and names it so you can reapply your changes from git history.
- Starter *seed* files (`map.md`, the sample intent record, the starter packages) are refreshed when you have not customized them, and written from the bundled template when they are absent. `licensing.md`, whose `licensing-9` the scaffold pins to your project, counts as customized and is kept. Customized starter files are kept as-is. Remove a starter file *after* `--update` if you do not want it.
- Agent instruction files are reconciled with the confirmed or explicit
  selection; a non-interactive run infers existing managed targets and
  defaults to all targets when none exist.
- Files outside the framework and seed sets and the supported agent
  instruction targets are never edited.

Review the changes with
`git diff -- specs CLAUDE.md AGENTS.md GEMINI.md` and run `spex lint`.
The command prints a per-file indicator for every framework and seed path, plus a copy-paste-ready prompt for your AI agent to reconcile citations and local extensions with the refreshed law.

## Guards: protect critical behavior on every change

A guard protects one behavior you cannot afford to break. A guard is a
test item that `spex verify` carries out, together with the files under
`guards/<its ID>/` that say how; other test items are carried out by
tests you write. Spex has no checking engine of its own for this: the
judging is done by TLA+ tools people already trust. TLC, the model
checker, checks a model of the rule at the values the guard declares;
the TLA+ proof system proves the rule on that model for any values; and
your code is then tested against the model, through a JavaScript module
that drives it or through probes that record what it does while your
own tests run. No agent and no language model takes part in a run and
nothing is drawn at random, so the same files, code and tool versions
give the same run wherever your code gives the same records, through
the module and in your tests, and your tests end the same way, unless a
tool reaches the time limit. It needs no app and no account.

The guard item cites one behavior item, the rule, and lists cases in
plain words, each marked permitted or forbidden: something the code does
and the rule allows, or something the code must never do. A permitted
case may show where the rule stops applying; what the code does there is
still tested as the case states it.

```markdown
#### environments-56

When `spex verify` checks installs into a project in which several packages provide a spec of one name, it shall find that the code keeps the rule that a standing copy keeps its path [[environments-55](#environments-55)] at every step it tries, reading the rule by these cases:

- permitted — a later arrival is blocked: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, both releases providing a `kit` spec; `zeta/kit`'s copy still stands and `acme/kit` alone is reported blocked;
- forbidden — a later arrival takes the path: the same two installs, ending with `acme/kit`'s copy standing and `zeta/kit` reported blocked;
- forbidden — the standing package is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and both packages reported blocked;
- forbidden — a package not selected is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and `acme/kit` and `mid/kit` reported blocked;
- permitted — a copy no longer selected leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` alone, each release providing a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked;
- permitted — a copy no longer provided leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, when only `acme/kit`'s release still provides a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked.
```

A guard is named by the ID of its guard item. Its items live in
`specs/` and its other files beside the code, all committed:

| Kept | Where |
| --- | --- |
| The rule, a behavior item, and the guard item with its cases | `specs/packages/<pkg>.md` |
| The guard file: its binding, its time limit and each case again as steps, each an event with its params and an effect | `guards/<guard>/guard.yaml` |
| The translations: each is the guard's items written in TLA+, one file holding the rule, clause by clause, and the model, which is what the items say each event gives | `guards/<guard>/translations/<name>.tla` |
| Each translation's proofs, which an agent writes and no person approves | `guards/<guard>/proofs/<name>_proofs.tla` |
| Each kept fault: a patch to files the binding copies that makes the code do what the rule forbids, which the guard must catch | `guards/<guard>/faults/` |
| The approval record | `guards/<guard>/approval.json` |
| A binding: its sets of values, each a mapping of a few declared values with, where the set is ordered, its order; the events it can cause in your code and the effects it can observe; and the JavaScript module that causes them, or the probes that record them, files of your tests in any language, with the command that runs your tests | `guards/bindings/<name>/`; each probe there or among the files the binding copies |

Every folder directly under `guards/` other than `bindings` is a guard.

```sh
spex verify                    # check every guard under guards/
spex verify environments-56    # check the guards you name
spex verify --keep ../kept     # also leave every file TLC ran on
spex approve environments-56   # record your approval
```

`spex verify` needs Java 11 or later, from `JAVA_HOME` or else the
`java` on your path; no other command does. It pins one TLC, TLC 2.19,
the `tla2tools.jar` of TLA+ tools v1.7.4. The first run downloads it
into the Spex home, `~/.spex` unless `SPEX_HOME` names another, and
keeps it only if its SHA-256 is the pinned one. Set `SPEX_TLC_JAR` to a
`tla2tools.jar` to use that file instead, as on a machine that cannot
reach the download; the report then says whether it is the pinned copy.
Without Java or the jar a guard is reported as `Cannot be checked`, with
what to install or set.

`spex verify` also needs the TLA+ proof system, TLAPM. Spex does not
download it: set `SPEX_TLAPM` to a `tlapm` executable, and the report
names its version and the solvers it runs. Without it the report reads
`Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`,
the result is `Inconclusive` and the guard does not pass;
the rest is still checked and your code is still tested.
Spex pins no release of TLAPM. Its maintainers publish a rolling build,
[1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre),
for Linux on x86-64 (glibc 2.42 or later) and macOS on Apple silicon,
and the TLA+ community's own checks use it, so that is the one to take.
A result can change when that build is replaced; it names the version.

Both commands read `specs/` and `guards/` at the top level of the Git
work tree, else in the current folder. `spex verify` writes nothing in
your project. For each guard it compares the items and files with the
approval record, and then:

Without your code, by TLC:

1. reads each translation alone, and prints every error of form with its
   file and, where it has one, its line and column;
2. checks that every translation allows each permitted case and forbids
   each forbidden case;
3. checks the translations side by side: at every step any of them
   reaches, they must answer alike on whether the event is legal, what
   it gives, whether the rule applies and which effects the rule
   forbids. A guard needs two translations or more for this: with one
   the run still goes on in full, the report says there is nothing to
   compare the translation with, and the guard does not pass;
4. checks the model of the first translation in name order: in every
   state the model reaches, for every legal event, the model's effect is
   one the binding declares and the rule does not forbid it. TLC ends
   only when no state is left, so this check is complete for that model
   and the declared values.

For any values, by the proof system:

5. checks each translation's proofs. Spex writes the statements: that
   the translation's model keeps the rule, `KeepsRule`, and, for every
   translation but the first, that it answers as the first does,
   `Agrees`. The proof file proves them as the theorems `RuleProved`
   and `AgreementProved`. It holds only printable ASCII characters,
   definitions of new names and theorems with their proofs, and no
   constant, variable, assumption or axiom of its own, so a proof rests
   only on what the declaration in TLA+ assumes of its sets, such as
   that an order is total. The proofs are accepted only where Spex's own
   reading of each file, TLC's parser and the proof system all agree,
   with every step proved and none left out. Proofs that are not
   accepted do not stop the tests on your code.

On a copy of the files the binding names, in a temporary folder, which
is testing:

6. through the module, where the binding has one, causes each permitted
   case's steps and compares each effect a step states, then causes
   every step of the model once: a fresh start, a shortest sequence to
   its state, then its event;
7. through the probes, where it has them, runs your tests with
   `SPEX_RECORDS` naming an empty folder, reads the lines the probes
   wrote there into sequences, finds each whole or not, and finds each
   permitted case at the opening of a sequence;
8. has TLC walk every sequence of records, the module's and the
   tests', from the model's start through the model, each no further
   than its first record that is not the model's: an effect the rule
   forbids, another effect, or an event the model does not find legal.
   The records after it are counted as not judged;
9. does 6 to 8 again on a copy with each kept fault, which is caught
   only where TLC finds a judged record whose effect the rule forbids.

A step is one event with its params and an effect: stated in a case,
given by the model, judged by the rule, observed on the code. An event
is legal where the event can happen in this state at all, as a refund
cannot before a charge. An event that is not legal is not tried on the
code; it is never a violation. The guard file sets one limit,
`limits.seconds`, which stops each run of a tool — TLC, TLC's parser or
the proof system — each of the binding's commands and its test
command, along with every process they started.

A translation is drafted from the items and the binding's declaration
alone, before its drafter sees your code, and two or more are drafted
independently. Where translations differ,
the report prints TLC's shortest sequence to the difference, with the
one question its last step puts and each translation's answer. That
sequence is not run on your code: the effects of its earlier steps are
the model's, on which the translations agree. You answer the one
question:

| Question | Your answer becomes |
| --- | --- |
| Is step n legal? | Legal: a permitted case that holds the step. Not legal: no case can show it, so the item is reworded |
| What must step n give? | You name the effect, and a permitted case states it. Where no item says it, the item is reworded too |
| Does the rule apply at step n? | It applies: a forbidden case that ends at the step. It does not: no case can show it, so the rule's item is reworded |
| Is this effect forbidden at step n? | Forbidden: a forbidden case. Permitted, and the model's effect: a permitted case. Permitted, and not the model's effect: no case can show it, so the rule's item is reworded |

Where a case can show your answer, the answer becomes a case; where
none can, the item is reworded to say it. Either way an item has
changed, and all the translations are then drafted again by fresh
drafters, from the changed items. No translation is edited to agree. Agreement shows that
the drafters read the items alike, not that the reading is right; the
cases and your approval carry that.

This is the report `spex verify` printed for the first guard of this
repository, `environments-56`, whose guard item is shown above. It ran
in a copy of the repository that is no Git repository, which is why its
revision line reads `no Git revision`, with `SPEX_TLAPM` naming a proof
system, and the guard was approved in that copy:

```text
Protect critical behavior on every change

environments-56 — checks the rule environments-55:
  While a package's copy stands at `specs/packages/<pkg>.md` [environments-41], with that package
  still selected and its release still providing the spec, when an install runs in a project's
  environment, the core shall leave that copy in place as that package's and report exactly the
  other selected packages whose releases provide a `<pkg>` spec as blocked at that path (DR-174).
  Approval: approved
  Cases, without the code: each of 3 translations allows the 3 permitted cases and forbids the 3 forbidden cases
  Translations against each other: 3 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 4 states, 256 steps; the rule applied at 48 steps
    TLC's own estimate of the chance it missed a state: 3.6E-15
  Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
  On the code: 256 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 3 permitted cases went as their steps state
    454 records in 259 sequences: 454 matched, 0 not judged; the rule applied at 49; they reached 256 of the model's 256 steps
  Result: Model proved, code tested
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system e4d66f4 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, copied files sha256 53bd929f4599
    limits: 300 seconds for each run of a tool and each command
  Kept fault first-by-org: caught at step 2 of the permitted case "a later arrival is blocked"
    1. install selected={zeta/kit} providing={zeta/kit} -> standing=zeta/kit blocked={}
    2. install selected={acme/kit, zeta/kit} providing={acme/kit, zeta/kit}
       the model gives standing=zeta/kit blocked={acme/kit}
       the code gave   standing=acme/kit blocked={zeta/kit}
       forbidden by the rule
  Passes

1 of 1 guards pass.
exit 0

real	0m33.066s
user	0m29.454s
sys	0m6.153s
```

Run without `SPEX_TLAPM`, the same guard reads
`Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`,
its result is `Inconclusive` with that reason under it, the versions
line names `no proof system` and has no `its solvers:` line under it,
and the guard's block ends `Does not pass — the result is Inconclusive`.
The tests on the code and the kept fault go as above.

In this repository itself the guard is approved: the owner's approval is
committed as `guards/environments-56/approval.json`, so the run here
ends the guard's block `Passes`, counts `1 of 1 guards pass.` and exits
`0`, or, without a proof system, ends it
`Does not pass — the result is Inconclusive` and exits `1`. A guard
with no approval record reads
`Approval: not approved — no approval record` instead, ends its block
`Does not pass — not approved`, or
`Does not pass — not approved; the result is Inconclusive` without a
proof system, counts `0 of 1 guards pass.` and exits `1`. The checks and
the result between those lines are as above.

A guard gets one result, the highest row found:

| Result | What it establishes |
| --- | --- |
| `Conflict in the items` | TLC found a sequence after which the items, as translated, require an effect the rule forbids. |
| `Violated on the code` | The code did what the rule forbids. The sequence that shows it is printed. |
| `Code differs from the model` | The code gave an effect the model does not give and the rule does not forbid. The rule was not seen broken, and the check cannot go on from there. |
| `Case failed` | A permitted case did not go on the code as its steps state. |
| `Inconclusive` | The check could not settle, as when time ran out, a case did not hold without your code, the translations differ, the rule applied at no step, a sequence did not repeat or was not whole, a permitted case was not seen, your tests failed, the binding failed, the translations judge a recorded sequence differently, or the proofs were not accepted. |
| `Model proved, code tested` | TLC checked every state the model reaches, complete for the declared values, and the model never gives an effect the rule forbids. The proofs were accepted, so the proof system proved, for any values, that each translation's model keeps the rule and that every other translation agrees with the first. On the code, every step of the model was caused once through the module, or every sequence your tests recorded was whole, every record was the model's, and every permitted case went as its steps state. |

Spex gives no one-word verdict on your code. `Model proved, code
tested` is two things. The model is proved: TLC checks it at the
declared values, and the proof system proves the rule on it for any
values. The code is tested: through the module every step of the model
is caused on your code once, nothing drawn at random; through the
probes your own tests choose what runs, and the report says how many of
the model's steps they reached. Spex does not explore your code's own
states, and your code can still break the rule in a run no test made.
The result rests on the `assumes` lines the report prints under it:

- the translations say what the items say, which the cases, the
  agreement of the translations and your approval check;
- the declaration says what the rule is about, with its sets as it
  states them, which only your approval checks;
- a proof rests on nothing beyond the declaration's assumptions, which
  Spex's own reading of the proof files checks;
- TLC and the proof system read a file alike, which is not checked;
  translations and proof files hold only printable ASCII, where the two
  are known to differ otherwise;
- the proof system and its solvers are sound, which is not checked: the
  report names each with its version;
- where the binding has probes and a `values` set with an order, values
  outside the declared ones are given to TLC in the declared order, by
  Spex's own sort: TLC checks only that no value stands twice;
- the module reports every event truly and in order, which each kept
  fault checks in part; for probes, the probes do, which each kept fault
  and each sequence being whole check in part;
- the tests reach the behavior that matters, which is not checked: the
  module tries each step of the model once, so code that keeps something
  the model does not could behave differently after a longer sequence;
  for probes alone, the result says how much of the model the records
  reached.

The translation says what the items mean; the cases you approved are
what tie it to the items' words. Where the same sequence gives another
effect when caused a second time through the module, the report says
so under the result, which is `Inconclusive` unless TLC found a record
that is not the model's.

Spex sees a project file loaded from outside the copy only in the main
thread of the check's process, not in worker threads, in processes
your code starts or in your tests. Where the binding fails, the cause names a file of the
copy by its path in the copy, so two runs print the same report.

A guard passes only when all of these hold:

- its approval is current;
- every translation allows each permitted case and forbids each
  forbidden case;
- it has two translations or more, and they agree;
- the result is `Model proved, code tested`;
- it has at least one kept fault, and every one is caught.

A guard with an error in its files, with no translation, or whose
guard item lacks a permitted or a forbidden case, is reported as
`Cannot be checked` and does not pass. `spex verify` exits `0` when
every guard it checked passes, `1` otherwise, and `130` when
interrupted, after it stops its processes and removes its temporary
folders.

`spex verify --keep <folder>` leaves, for each guard, the declaration
in TLA+ that Spex generates from the binding, the translations, the
TLA+ file and configuration of each run of TLC, TLC's output, the files
and output of each run of TLC's parser and the proof system on a proof
file, the exact command line of each run, and, where the binding has
probes, each file of lines your tests wrote, byte for byte, with
`sequences.txt`, which lists each sequence and whether it is whole.
TLC judges the records in runs of `records`, `records~2` and on, from a
generated `SpexRecords.tla` that holds each record as a TLA+ value, and
in `records@b` and on where another translation, `b`, judges them too.
Anyone can then run each step again
with the standard TLA+ tools, without Spex. The folder must lie outside
your project, whether or not Git ignores a folder inside it: a guard
copies the folders its binding names as they stand, and would test
kept output as code. If an earlier version left kept output in an
ignored folder of your project, move or remove it once. For a guard that has no translation
yet, the run needs no Java and leaves `spex-verify.txt` and the
declaration in TLA+, `Declaration.tla`, in `<folder>/<guard>/`, for the
drafters to write over.

`spex approve <guard>` prints the guard item's statement, the rule,
then each case with its steps, then the name of every other file and
item it records, and what changed since the last record. It then writes
`approval.json`, or leaves the file as it is where nothing changed. It
needs no Java. Commit the record, so an approval shows as a change in
review. After a change to an item, the
guard file, a translation, a kept fault or the binding, `spex verify`
names what changed and the guard cannot pass until you approve it again.
Changes to your code need no approval, nor do changes to your tests; a
change to a probe does.

Draft a guard with the `guard` skill
(`npx skills add sublang-ai/spex --skill guard`), then ask your agent to
guard a behavior; an agent also writes the proofs. Where a proof is not
accepted, declare more values so that TLC searches further, or have the
proof completed; no statement, assumption or translation is changed to
make a proof pass.

A binding's module is JavaScript, so it reaches only code such a module
can drive. For other code, and for behavior only your tests reach, a
binding has probes in place of the module: small files of your tests,
in your code's own language, that write one JSON line for each event
the code completes, and nothing where `SPEX_RECORDS` is not set. Every
file whose code writes a line or works out what one holds is a probe,
so a helper your tests call to cause an event and record it is one, and
no kept fault may change a probe. The binding's declaration names them
and the command that runs your tests:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

A probe writes a start where a test makes the code fresh, a record for
each event with its params and the effect the code gave, and an end in
the test's tear-down, each line with its sequence and its place:

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

Each process writes a file of its own, `<pid>.jsonl`, in that folder.
A permitted case is seen in a sequence of your tests that opens with
the case's steps. The report then counts what TLC found of the records,
as in

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 40 steps
```

and names a violation or a difference at a record of a named sequence.
Where the translations judge a recorded sequence differently, the
report prints that sequence to the record at which they part, with
each translation's answer there, and marks the line of counts, and
that of the steps tested, `as translation <t> judges them`: the first
translation's alone.
A sequence that is not whole, a line the probe wrote that does not match
the declaration, a permitted case no sequence opens with, and tests that
end with another status than `0` each leave the result `Inconclusive`
unless a higher one was found, with the cause under it. The tests' records are what was tested: the
result says nothing of a run your tests did not make. The `guard`
skill's `references/formats.md` gives a probe in ten lines in
JavaScript and in Python.

## Upgrading from an earlier release

### From a pre-release source build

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

### From 4.x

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

### From 2.x

Spex 3.0 makes intent records disposable planning artifacts: no other
spec may cite or name an IR, and `specs/map.md` indexes decisions and
packages only. Run `spex scaffold --update`, remove intent rows from a
customized map and references to IRs from other specs, then reconcile
until `spex lint` passes.

### From 1.x

Spex 2.0 tightens the packages-only law introduced in 1.0. Run
`spex scaffold --update`, review the refreshed law and printed merge prompt,
then reconcile your packages until `spex lint` passes. In particular,
every package now requires Verification of its own behavior, behavior
citations from Verification stay inside that package, DR citations
use their exact IDs, and every item-bearing basename is tree-wide unique.

### From 0.x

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

## Workflow

Spex does *not* enforce a heavyweight workflow.
We believe spec-driven development is a flexible combination of a few primitives.

1. **Make Decisions** — Discuss requirements, architecture, and design with AI agents. Let AI generate and review decision records in `specs/decisions/`.
2. **Record Intents** — Break down work into tasks with AI agents. Let AI generate and review intent records in `specs/intents/`.
3. **Agents Execute** — Let AI agents complete the tasks autonomously. They generate code and update `specs/packages/`.

Then loop back to the next decision or intent.

## Requirements

- Node.js 22.15 or later
- Git (optional, used for repo root detection)
- Java 11 or later, for `spex verify` only, which runs TLC; the first run downloads the TLC it pins
- The TLA+ proof system, for `spex verify` only: a `tlapm` executable named by `SPEX_TLAPM`, which Spex does not download; without it a guard's result is `Inconclusive`

## Contributing

We welcome contributions of all kinds. If you'd like to help:

- 🌟 Star our repo if you find spex useful.
- [Open an issue](https://github.com/sublang-ai/spex/issues) for bugs or feature requests.
- [Open a PR](https://github.com/sublang-ai/spex/pulls) for fixes or improvements.
- Discuss on [Discord](https://discord.gg/XxTPjNqy9g) for support or new ideas.

## License

[Apache-2.0](LICENSE)
