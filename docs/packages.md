<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spec packages from the command line

A spec package holds specs with the skills and playbooks made from them.
The package commands act on the folder you run them in. They need no
running Spex app. The behavior is specified in
[cli](../specs/packages/cli.md) and
[environments](../specs/packages/environments.md).

## Use and publish packages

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
stays as it is, and the command says it left that skill out. Each
folder Spex places holds a `.spex-placed` file, and the next install
writes that folder again over any edit; to keep a skill of your own
under its name, remove the folder and put yours in its place. A copy of
a placed folder that keeps its `.spex-placed` file is still taken as
Spex's, so leave that file out of a folder you mean to keep.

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

`spex scaffold` and `spex lint` are described in
[Scaffolding and linting specs](specs.md), `spex verify` and
`spex approve` in [Guards](guards.md).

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
