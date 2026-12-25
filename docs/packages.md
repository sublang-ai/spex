<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spec packages from the command line

A spec package holds an optional spec with skills, playbooks and applets.
The package commands act on the folder you run them in. They need no
running Spex app. The behavior is specified in
[cli](../specs/packages/cli.md) and
[environments](../specs/packages/environments.md).

## Install the package CLI

Use Node.js 22.15 or later. For an existing project, coordinate the
[upgrade](upgrading.md#spec-package-format-3) before changing its files.

Format 3 packages need Spex 8 or later:

```sh
npm install -g @sublang/spex
spex --version
```

Registry workflows need a registry and releases that support format 3.

Spex 8.0.0 can sign you out when several processes sharing a Spex home
refresh the same sign-in at once. 9.0.0 fixes this. Update every Spex that
uses the home.

## Use and publish packages

Use published packages in a project:

```sh
cd my-project
spex search toolkit
spex add my-org/toolkit
spex list
git add spex.yaml spex.lock
```

`spex search` prints one line per match with the package name, description
and compatible versions, newest first. It replaces tabs and line breaks
in descriptions with spaces and removes terminal escapes and other
control characters.

`spex add` adds the newest compatible stable version as `^<version>`.
To choose the version, use `spex add my-org/toolkit@~1.2.0`.
After a clone, `spex install` installs what `spex.lock` records. Public
packages need no sign-in. Private ones need `spex login` first. Put real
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
stays in `.claude/skills/` for your agent. It adds nothing to
`spex.yaml`. After you edit the skill, `spex export my-org/my-skill`
refreshes the copy. The dry run shows the registry, version, files and
sizes, and publishes nothing. Replace `my-org` with a namespace your
registry account can use. Check
[Your orgs](https://spex.sublang.ai/account/orgs?scope=registry) when using
Spex Space. You can publish under your personal namespace when it is
available after registry sign-in.

## spex.yaml and spex.lock

A folder's packages are listed in two files at its top, `spex.yaml` and
`spex.lock`, and installed under `.spex/`. Each package command acts on
the nearest eligible folder holding `spex.yaml`, the current one included,
else the top level of the Git work tree, else the current folder.
The user home itself and folders inside the Spex home are ineligible.

If `spex.yaml` is a directory or a dangling link, Spex stops there.
To keep working in that project, rename the entry and put a regular
`spex.yaml` file in its place. Removing the entry without replacing
it can make the next command use a parent project.

If Spex cannot read `spex.yaml` or `spex.lock`, check that the named
file is a regular file and restore read access. Even `spex update`
needs to read an existing lock before it can replace it.

| Path | Holds | In Git |
| --- | --- | --- |
| `spex.yaml` | the packages you add and the registry they come from | commit it |
| `spex.lock` | the exact version, source and file digests of every package installed | commit it |
| `.spex/` | the installed files and the skills made for your agents | ignored by its own `.gitignore` |
| `spex-packages/<org>/<pkg>/` | each package you develop here | commit it |
| `specs/packages/<pkg>.md` | the spec a package provides, placed in your `specs/` | commit it |
| `.gitattributes` | the lines keeping `spex.yaml`, `spex.lock` and placed specs at LF on every checkout | commit it |
| `.claude/skills/`, `.agents/skills/` | the skills placed for your agents | ignored through `.git/info/exclude` |

Commit the files marked "commit it" to share the project's packages.
Until you do, those packages are set up on this computer only.

When you open a project in the Spex app and its folder has no `spex.yaml`,
the app writes one with `packages: {}`. If you don't plan to use packages
in that project, you can leave it uncommitted, or delete it with its
`spex.lock`, `.spex/` and the three lines Spex added to `.gitattributes`.
`spex add` creates them again when you need them.

Both environment files use `format: 2`. Leave the number unquoted.
For an empty `spex.yaml`, put `format: 2` and `packages: {}` on separate lines.
This example assumes `my-org/toolkit` provides `skills/check` in its `main` list.

```yaml
format: 2
registry: https://spex.sublang.ai
language: en
packages:
  my-org/toolkit:
    version: ^1.2.0
    alias:
      skills/check: toolkit-check
  my-org/my-skill:
    path: spex-packages/my-org/my-skill
```

- `registry` is where packages come from and the default destination
  for `spex publish`. A new `spex.yaml` names the public registry, Spex Space
  at `https://spex.sublang.ai`; that is also the default when `registry`
  is absent. Write the address without a trailing slash.
- `space`, in a file an earlier version wrote, is ignored. You can leave
  it or remove it.
- `language`, optional, chooses spec text whose complete language tag
  matches without regard to case, falling back to the original spec.
  For example, `zh` and `zh-Hans` are different choices. When reporting
  a placed spec, `spex add`, `install`, `update` and `list` show the tag
  from the filename or `(original)`. If the preference matches neither
  a translation nor the original's declared language, Spex explains
  the fallback and names the available tags, for example
  `language zh-Hans unavailable — using original. This release offers zh, zh-CN, zh-TW.`
  If a change to the preference leaves the old text in place,
  `spex list` says `refresh with spex install` beside the path.
  Skills, playbooks and applets keep their native files.
- Each package has one source. Use `version` for the registry, `path`
  for a project folder outside `.spex/`, or `git` with `rev` and an
  optional `path` for a Git repository.
- `alias`, optional, maps a public path such as `skills/check` or
  `playbooks/review` to its placed name. Use a path the candidate release
  lists in `main`. A `spec` alias affects only a global spec skill.
  Aliases keep native ids and project spec filenames unchanged.
  Adding the same package again keeps its aliases.
- Under `packages`, put the requirement in a `version` field, as in
  `my-org/toolkit: {version: ^1.2.3}`. Spex names the package to
  correct if you omit the field or use an unsupported range.

| Requirement | Stable versions it allows |
| --- | --- |
| Exact `1.2.3` | Only `1.2.3` |
| Tilde `~1.2.3` | From `1.2.3` up to but excluding `1.3.0` |
| Caret `^1.2.3` | From `1.2.3` up to but excluding the next major, `2.0.0` |
| Caret `^0.1.0` | Patches in `0.1.x`, stopping before the next minor, `0.2.0` |
| Caret `^0.0.3` | Only `0.0.3`, stopping before the next patch, `0.0.4` |

To change the project registry, edit `registry` in `spex.yaml`, preserving
the other fields. `spex search` and `spex add` use that choice.
`spex publish --registry <url>` selects a destination for that command.
`spex login --registry <url>` signs in at an address without changing
the project's configuration.
During a [format 1 upgrade](upgrading.md#review-requests-and-replace-the-old-lock),
you can run `spex login`, `spex whoami`, `spex logout` and
`spex search <query>` with the project's registry before converting
the package requests.

Each request installs the entire package and all its dependencies.
Spex chooses one version of each package that satisfies every requirement.
It tries the highest versions first, giving direct requests priority over
dependencies and considering each group in package name order.
If a newer release's dependencies conflict, Spex can choose an older
release within your range.
Dependencies expose their `main` entries on the same terms as direct requests.
There is no per-entry selection.

If two entries place the same skill name, Spex names their packages
and paths. This can happen within one package when a playbook launcher
and a skill share a name. If Spex identifies a conflicting alias,
change that entry's value in `spex.yaml` to an unused name. For example,
if `playbooks/review: check` collides with `skills/check`, change it
to `playbooks/review: toolkit-review`.

Otherwise, give one path an unused name under its package's `alias`
map, as in the `skills/check` example above. To alias a dependency,
request it directly with its source and alias. Run `spex install`
after editing the file. If `spex add` failed, correct the package
already in `spex.yaml` and repeat the add.

If an alias points outside the chosen release's `main`, remove that
alias or use one of the public paths Spex lists. Applets and support
files cannot take aliases.

`spex.lock` records each package's source, dependents, public `main` paths
and every immutable file's digest and executable flag. Spex reads a path
package from its live folder and records no file inventory for it.
Agents use copies of its skills. After editing a skill in the source
folder, run `spex install` to refresh the copies in `.spex/skills/`,
`.agents/skills/` and `.claude/skills/`. Editing the skill text alone
leaves `spex.lock` unchanged.

`spex install` installs the locked releases and reads folder packages
from the current working tree. It updates `spex.lock` first only where the
format 2 lock is missing or stale because `spex.yaml` changed or a
folder package's `meta.yaml` no longer matches it. A format 1 lock needs
[review and an explicit update](upgrading.md#spec-package-format-3).
In a project with no packages yet, `spex update` alone brings both files
to format 2.
`spex update` moves to the newest versions `spex.yaml` allows, on purpose. Downloaded files are
checked against the digests in `spex.lock` and kept once in the home's
`store/`, then copied into `.spex/packages/`, as npm copies from its
cache, so a folder's installed files are its own.

`spex add` and `spex remove` resolve all requests again, so another
package can change version too. Spex labels a move to an older version
`Downgraded`. If a dependency requirement rules out the previous
version, the line names the package that requires the change. For
example, adding a package that needs the 1.1 line might print
`Downgraded my-org/tool 1.2.0 → 1.1.5 (my-org/kit requires ~1.1.0)`.
If Spex replaces a known yanked release, it shows the yank and any
publisher's reason beside the old and new versions. This also applies
to `spex update` and to `spex install` when it resolves a stale lock.

After a merge, a lock can still match `spex.yaml` yet lack a dependency,
select an incompatible version or list the wrong parents in `required-by`.
`spex install` checks the locked releases before replacing installed files
or placed copies. `spex list` reports disagreements it can verify locally
and shows the affected packages as `not installed`. Restore a known good
`spex.lock` from Git or run `spex update` and review the resulting lock.
You don't need to add a transitive dependency to `spex.yaml` to repair it.

If the registry hides the whole package, run `spex login` or ask its
owner for access. If it lists the package but the locked version
is gone, or the release record disagrees with
`spex.lock`, restore a known good lock from Git or run `spex update`
to pick versions allowed by `spex.yaml`. Review the resulting lock
before committing it. If the registry serves bytes that differ from
its own record, keep the lock and retry the download.

While replacing packages or placing files, Spex takes a temporary
lock at `.spex/packages.lock`. After a second of waiting, it reports
that the folder is busy. Let the other writer finish and retry.
Spex can reclaim a dead local writer's lock immediately. A leftover
lock with a reused process ID expires after ten minutes.
Spex also takes a brief lock beside `spex.yaml`, `spex.lock` or another
shared file while it replaces it, named like `spex.yaml.lock`. If another
process keeps it for more than a second, Spex names the busy file.
Spex takes over such a lock once its process has ended or this machine
has restarted, or after ten minutes if another machine left it.
If another install changed the files first, Spex reports the changed
path. Repeating `spex install` keeps matching packages and placements.
`Already installed` means that package's installed files matched.
Spex reports placement work separately. For example, if only the
Claude copy of a skill was missing, you might see
`Placed skill check in .claude/skills`.

Only the explicit paths in a package's `meta.yaml` `main` list are
placed or publicly discoverable. Support files and translations are
installed too. A support spec or skill omitted from `main` has no
placement. Public skills reach every agent. Each one is placed in
`.claude/skills/<name>/` for Claude Code and `.agents/skills/<name>/` for
Codex, Gemini CLI, Kimi Code and OpenCode. A playbook's launch skill
goes to `.claude/skills/` only. Spex creates an agent folder only when
it has a skill to place there. When the last placed skill leaves, Spex
removes that folder's `.spex-exports.json` and keeps your files. An empty
install still writes `spex.lock`, the install record under `.spex/` and
the LF rules in `.gitattributes` if missing.

Spex lists the folders it places in `.git/info/exclude` between two
marker lines. Keep your own entries outside them. Spex leaves those as
they are.

If you already have a folder with the skill's name, Spex leaves it
alone and tells you it skipped that skill in that agent folder. Each
folder Spex places holds a `.spex-placed` file, and the next install
writes that folder again over any edit. To keep a skill of your own
under its name, remove the folder and put yours in its place. A copy of
a placed folder that keeps its `.spex-placed` file is still taken as
Spex's, so leave that file out of a folder you mean to keep.

You can link one agent folder to another inside the project, such as
`.claude/skills` to `../.agents/skills`, and Spex places skills through
the link. If a link leads out of the project (the folder holding
`spex.yaml`), Spex changes nothing there, since a project you cloned
could carry one to any folder of yours. It names the link, places the
rest and exits with status 0. That holds for the agent folders, `specs`,
`specs/packages` and `.gitattributes`. Replace the link with a folder or
file, or remove it, then run `spex install`. If an earlier version
placed skills through such a link, they stay where they are, so remove
them yourself. Links in your own home, such as `~/.claude`, are followed
wherever they lead.

A spec listed in `main` is placed in your `specs/` as
`specs/packages/<pkg>.md`, its first line naming the package and
version, for you to commit with your code. A file of that name of
your own keeps the spec out. If your project has no `specs/`, run
`spex scaffold` to create it, then `spex install` to place the spec.
The install that writes the file says `Placed spec in specs/packages/<pkg>.md`.
Later installs show `spec in specs/packages/<pkg>.md` while it stays in place.

If you edit the placed file, Spex keeps your edits and reports any
version waiting to replace it. To take that version, first resolve
any competing claim Spex reports for the path. Move the edited file
to a safe location outside `specs/`, then run `spex install`. Compare
the newly placed copy with the saved file and reapply any edits
you want to keep.

The Spex app reads the same files. Open the folder as a project in the
app, before or after you use the CLI, and its **Packages** tab shows the
same packages when it uses a compatible package manager. What one
writes, the other reads at its next use. Only the app:

- runs an installed playbook in a session, with a default player for
  each role and choices on the **Playbooks** tab;
- prepares each installed playbook to run on its engine;
- holds the built-in playbooks, `sublang/playbooks`, which come with
  Spex as a global package. `spex install` uses a compatible copy in
  the same home or the locked registry release. If neither serves it,
  the package stays uninstalled and the command says so.

## Commands

The tables follow `spex --help`. `spex <command> --help` prints a
command's lines and every option it takes. Use `spex --version` or
`spex -V` to check the installed version. If you mistype a command,
Spex suggests a close match when it finds only one. For example,
`spex instal` suggests `install` and exits without installing anything.

### Packages in this folder (spex.yaml, spex.lock, .spex/)

| Command | What it does |
| --- | --- |
| `spex add <org>/<pkg>[@<version>]` | Add a package (newest compatible by default) |
| `spex add <org>/<pkg> --path <folder>` | Add a package from a folder in this project |
| `spex remove <org>/<pkg>`, alias `rm` | Remove a package |
| `spex install`, alias `i` | Install from `spex.lock` and refresh skill copies for agents |
| `spex update` | Update to the newest versions `spex.yaml` allows |
| `spex list`, alias `ls` | What is added, installed, and placed for your agents |
| `spex search <query>` | Find packages at the registry |

### Your packages

| Command | What it does |
| --- | --- |
| `spex export <org>/<pkg> [--spec <file>] [--skill <folder>]…` | Build it in `spex-packages/<org>/<pkg>/` from your files |
| `spex migrate <source> <destination>` | Copy a format 2 release into format 3 |
| `spex publish [<org>/<pkg>] [--registry <url>] [--dry-run]` | Publish it to the registry |

### Sign-in

| Command | What it does |
| --- | --- |
| `spex login [--registry <url>]` | Sign in to the registry with a code in your browser |
| `spex logout [--registry <url>]` | Sign out |
| `spex whoami [--registry <url>]` | Who you are signed in as, and where |

`spex scaffold` and `spex lint` are described in
[Scaffolding and linting specs](specs.md), `spex verify` and
`spex approve` in [Guards](guards.md).

### `spex add`, `remove`, `update` and `list`

- `spex add <org>/<pkg>` adds the newest readable format 3 version the
  registry lists that is stable, neither yanked nor suppressed, as
  `^<version>`. Running it again without a version can replace a saved
  requirement even across major versions. Spex shows the change in
  `spex.yaml` (for example, `^1.0.0 → ^2.0.0`) separately from the
  installed versions. Use `spex update` to stay within the saved
  requirement. Write the name without a leading `@`, as in
  `spex add my-org/toolkit`. Append `@<version>` to set the requirement.
  For a local package, give a subfolder of the project, for example
  `spex add my-org/toolkit --path packages/toolkit`. The project root
  itself cannot serve as the package folder. Keep your source outside
  `.spex/`. Installation can replace files inside `.spex/`,
  so Spex refuses even a link into that folder. Run `spex install`
  after editing its skills to refresh the copies agents use.
  `spex add` installs and places what each package provides, a spec in
  `specs/packages/<pkg>.md`, and prints where each went, the spec's line
  as `spex list` reads it. If you add a dependency directly or change
  a requirement without changing the installed version, Spex shows
  what it wrote to `spex.yaml`. Check both `spex.yaml` and `spex.lock`
  for changes to commit. A repeat names the packages it reinstalled,
  the skills and agent folders it changed and the spec paths it wrote,
  including those of dependencies. `Nothing changed.` means the
  project files already matched.
  A malformed name or version, a version and
  `--path` together, a folder outside this project or holding no
  `meta.yaml` of that package, and a package the registry does not list
  to you are each refused before anything is written.
  If a write is denied, a file blocks a skill folder,
  a folder stands where Spex keeps a file, a placed file can't be read,
  a broken link prevents creating `specs/packages`,
  or the installed folder or a file is busy, `add` or `remove` restores `spex.yaml`
  and `spex.lock`. It removes either file if it created it, leaves concurrent edits
  alone and names any file it could not restore. Installed packages
  may already be in place. Review any reported edits, close programs
  using the destination and check write access before retrying.
  Spex checks the requirements together, with no fixed limit on the
  number of versions it can try. A conflict can come from dependencies
  several steps away from the package you requested.
  If no version fits your request, Spex explains why and shows
  available versions. Even if you requested just one package, Spex
  suggests a version only after checking that its dependencies and
  any other requests resolve together.
  For a missing version or unmatched range, Spex looks first in the
  requested major and minor, then for a nearby stable release in the
  same major. For example, if `1.2.0` and `2.0.0` work but no release
  matches `~1.3.0`, Spex suggests `1.2.0`. If the only release on
  the `2.1` line is `2.1.0-rc.1`, a request for `~2.1.0` can lead to
  the suggestion `spex add my-org/toolkit@2.1.0-rc.1`. The range
  itself still excludes prereleases. Spex flags a suggestion that
  would change the major version.
  Build metadata after `+` has no effect on version matching.
  For example, `spex add my-org/toolkit@0.3.0+b1` can select
  `0.3.0+b2`. If the builds differ, Spex shows the exact request
  it saved in `spex.yaml` and the version it selected for `spex.lock`.
  If the registry can't find a dependency, it may be missing or private.
  Spex can still select an older release within your range. It warns
  about each newer release that otherwise fits your project, even on a
  later update. For an indirect dependency, the warning also names the
  package that requires it. If the dependency is private, run `spex login`
  and try again.
  An explicit access denial stops resolution. Check your access before
  retrying.
  For a prerelease, give its
  full version, for example `spex add my-org/toolkit@1.2.0-beta.1`. A bare add and
  ranges such as `^1.2.0` and `~1.2.0` skip yanked versions. An exact
  version or a lock can still select one. Spex warns you when it knows
  a release was yanked and includes the publisher's reason if available.
  Run `spex list` to refresh this information for releases from the
  project's registry. If a notice cannot be refreshed, Spex uses
  cached information. A locked install uses the version information it
  already has or needs to fetch files, so it can miss a recent yank.
  If another package requires the unavailable version, choose a
  release of that package with a compatible requirement or ask its
  publisher to update it.
- Use `spex remove <org>/<pkg>` or `spex rm <org>/<pkg>` without a
  version. Run `spex list` to check the names you added. Spex drops the
  package along with any dependencies only it needed. The request's
  comments leave with it, including the comment block directly above
  its name at the same indentation.
  You can remove only a direct request in `spex.yaml`. If you name a
  dependency, Spex uses a current lock to show which packages require
  it and which direct requests bring it in. Remove a request only if
  you no longer need it. A shared dependency stays until the last
  package that needs it is gone. Spex reports removing the
  request even if it was never locked. If the package stays installed
  as a dependency, Spex lists who still needs it. The built-in playbooks
  are removable like any other requested package.
- `spex update` updates every package at once and prints each version
  change. It leaves `spex.yaml` alone, except to bring a project with no
  packages [from format 1 to format 2](upgrading.md#review-requests-and-replace-the-old-lock).
  A line such as
  `Locked my-org/tool 1.2.0` means the package gained an entry in
  `spex.lock`, including when update creates the first lock.
  When a Git branch moves, Spex shows the old and new commit
  IDs even if the version stays the same. On a fresh checkout without
  the old Git manifest, it shows just the new version alongside the IDs.
  Spex also names each skill it placed, refreshed or removed and the
  agent folders that changed. If only one copy needed repair, you
  might see `Placed skill check in .agents/skills`.
  `Up to date` means no version, Git commit or skill placement changed
  under the saved requirements. A newer release can still exist.
  For example, a first export starts at `0.1.0`. If you added it as
  `^0.1.0`, both `spex update` and `spex list` show that the range stops
  before `0.2.0`. If the newest eligible stable release is `0.2.1`,
  run `spex add my-org/toolkit` to request `^0.2.1` for that package.
  To stay on the `0.1.x` line, keep the existing requirement.
  Spex separately reports `Updated spex.lock` for a lock repair and
  shows any spec rewritten at the same version, for example after a
  language change.
  When the requested language is unavailable, `spex add` warns only for
  the package you name. `spex update` warns for each affected package.
  Both warn even when the original is already in place.
  `spex update` takes no package name. To set one registry requirement,
  run a command such as `spex add my-org/toolkit@1.2.3`. This makes
  the package a direct request even if it was only a dependency.
  The version must satisfy the other packages that require it.
  If a publisher yanks a release,
  a range can move you back to an older version. If only yanked releases
  match, Spex lists active alternatives when available. Set a compatible
  version in `spex.yaml` and run `spex update` again.
- `spex list` heads with the folder and the registry, then lists what
  is **Added** to `spex.yaml`, what is **Installed** with its version
  and source — from the registry, from a folder, from Git or built in —
  and the **Skills for agents** with the folders each is placed in.
  For a zero-major caret under **Added**, Spex can also show a newer
  stable release outside the range. If the registry index is unavailable,
  the range limit still appears. A last line suggests `spex install` after a clone or `spex update`
  when `spex.yaml` changes or a folder's `meta.yaml` makes the lock
  stale. If an agent copy or its managed `SKILL.md` is missing,
  the skill list names the folder and suggests `spex install` to
  restore it. An edit to `SKILL.md` alone gives no update prompt.
  If Spex can already tell that the locked release cannot be
  installed, it explains why.
  When all files are stored, both commands check the stored manifest
  and any cached release record matching the lock's checksum. Spex
  can also install from a cached archive if a notice refresh fails.
  If a folder package is missing, restore the folder or correct its
  `path` in `spex.yaml`, then run `spex install`. If you no longer need
  it, run `spex remove <org>/<pkg>`.
  In a folder with no packages, it says so and names
  `spex add`.
- Beneath an installed package that provides a spec, `spex list` says
  where the spec stands, and each package its links wait for:

  ```text
  Installed
    my-org/rules    1.1.0  from the registry  installed
      spec edited in specs/ — left as yours, 1.1.0 waiting. To take it, move specs/packages/rules.md outside specs/, then run spex install
    my-org/toolkit  1.2.0  from the registry  installed
      spec in specs/packages/toolkit.md (original)
      2 links wait for my-org/base — spex add my-org/base
  ```

  One link reads `1 link waits`. The example suggests `spex add` because
  `my-org/base` is missing from the lock. If two packages claim the same
  path, `spex list` and `spex install` name the competing package. Remove
  it only if you no longer need it. If other packages require it, review
  those requests in `spex.yaml` first.

  If `.spex` or `.claude` is a file, move it aside so Spex can create
  its folder there. If `.spex` is a link, remove it or replace it with
  a folder. If a command says that a path is a folder, such as
  `.spex/.gitignore`, `.gitattributes` or `spex.lock.lock`, Spex keeps a
  file there, so move the folder aside. If `specs/packages` is a broken
  link, repair it or move the link aside. Then retry the failed command. If `add` restored your
  previous requests, repeat the `add` to save the new one.

  If a project file blocks placement, including a regular file at
  `specs/packages`, the command succeeds with `spec not placed`.
  Move the named file outside `specs/`, then run `spex install`.
  If it names a link leading out of the project, replace or remove the
  link instead.
  A project with no `specs/` reads `spec needs specs/ — spex scaffold, then spex install`.
  If a copy was deleted or hasn't been placed yet, including in a fresh
  clone, `spec not placed yet` means `spex install` can place it.

### Release layout

A format 3 release keeps its manifest separate from its optional spec.

| Path | Contents |
| --- | --- |
| `meta.yaml` | `format: 3`, identity, version, description, license, optional dependencies and `main` |
| `spec/<pkg>.md` | original spec |
| `spec/<pkg>.<tag>.md` | supplied spec translation with the same item ids |
| `skills/<id>/SKILL.md` | native skill and its companions |
| `playbooks/<id>/` | native `<id>.md` source, a compiled module or both, with companions |
| `applets/<id>/index.html` | static applet and its companions |
| `README.md`, `LICENSE` | optional release files |

In `meta.yaml`, leave the number in `format: 3` unquoted and write a full
version such as `version: 1.0.0`. Quoting `"1.0"` still leaves out the patch number.
Publication requires a nonempty `description` and `license`.
Both fields are optional for local packages.
`main` is a nonempty list of explicit paths such as `spec`, `skills/check`,
`playbooks/review` and `applets/report`. Each entry must exist.
Under `dependencies`, write the version requirement directly, for example
`my-org/toolkit: ^1.2.0`. The old `mode` field is no longer supported.
A skill's folder id matches its `SKILL.md` name. Skills and playbooks
cannot share an id. Applet ids are independent.
A source-only playbook is a valid draft, with a compiled module needed
when a host runs it. Entries outside `main` have no public module or
applet route. Their installed files provide no execution isolation.

### `spex export`

- `<org>` and `<pkg>` are lowercase letters, digits and single hyphens,
  at most 64 characters each.
- Your skill folders and spec stay where they are, and nothing is
  added to `spex.yaml`.
  A first export can use an empty `spex-packages/<org>/<pkg>/` folder.
  An existing folder with any contents needs a format 3 `meta.yaml`.
- Each `--skill` folder needs a `SKILL.md` whose frontmatter `name` is an
  Agent Skills name. It lands at `skills/<name>/`. If export reports
  invalid YAML, fix the indicated line in `SKILL.md`, counting the
  opening `---` as line 1. Quote a description containing `: `, for
  example `description: "Greet: say hello"`. The `--description` flag
  sets the package description. Give each skill its own `description`
  in the front matter of `SKILL.md` so agents can discover it.
  If it is missing or blank, export, preview and publication warn
  and leave the skill unchanged. You can still publish the package.
  Pass each folder once, even if you can spell its path several ways.
  If two folders declare the same name, choose one or give each skill
  its own name in `SKILL.md`.
- Add playbooks and applets by hand in the release folder. For example,
  add `playbooks/review/review.md` or `applets/report/index.html` and list
  `playbooks/review` or `applets/report` in `main` in `meta.yaml`.
- The `--spec` file must be named `<pkg>.md`. It lands at
  `spec/<pkg>.md`. A package holds at most one original spec.
  Start it with `# <pkg>: <Title>` and use each item ID once.
  For example, if `base.md` declares `# base: Base` and uses `base-1`,
  run `spex export my-org/base --spec specs/packages/base.md`.
  Renaming the file alone leaves the heading and IDs unchanged.
  A same-file citation such as `[[hello-1](#hello-1)]` must point to
  an item in that file. Export and publication, including `--dry-run`,
  stop if the item is missing.
  On a first export, Spex reports problems in the source file before
  asking for a missing description.
- A citation to a spec in `spex-packages/` or placed by this folder's
  install becomes its release address, `spex:<org>/<pkg>#<id>`.
  A citation alone leaves the link waiting until the cited spec is
  placed. Export names each cited package missing from `dependencies`.
  If consumers need it installed automatically, choose a compatible
  version and declare it in the exported `meta.yaml`, for example
  `dependencies: {my-org/base: ^1.0.0}`. Export preserves that choice.
  If the local package spec lacks the item, export warns and keeps
  the address. Check the ID in the target spec before publishing.
  For a spec outside any package, Spex drops the citation and keeps
  the phrase it annotated. A decision record's link keeps its text.
  Spex warns about each citation it drops or reduces.
- `--language <tag>` labels the original spec and is accepted only with
  `--spec`. Omitting it assumes no language. Add spec translations as
  `spec/<pkg>.<tag>.md`. Use a language tag such as `zh-CN`. Each tag
  must differ from the original language and every other translation
  tag, even when you ignore case. Keep the package name in the title
  and the same item IDs as the original. Use the required sections
  `Intent`, `External Behavior` and `Verification` in order. Spex also
  accepts their Chinese headings `意图`, `外部行为` and `验证`.
  If a refresh reports missing or extra IDs, compare the translation
  in the release folder with the original source named in the message.
  Update the translation and rerun export. A failed refresh leaves
  the previous release files in place.
  Run `spex publish <org>/<pkg> --dry-run` to check every translation.
  Export, publication preview and upload check translated structure and
  same-file item citations. Reading or migrating an existing release still accepts
  localized headings and dangling item references. Section links such as
  `[[Verification](#verification)]` are preserved. For a heading named
  “Step 2”, use `[Step 2](#step-2)`. Spex reads `[[step-2](#step-2)]`
  as a citation to an item named `step-2`.
- A leading UTF-8 byte order mark is optional. Spex omits it from
  the exported original and placed copies in every language. Publishing
  preserves the bytes of the spec files in the release folder.
- A first export writes `format: 3` in `meta.yaml` at version `0.1.0`,
  with `main` listing the supplied `spec` and `skills/<id>` paths in
  argument order. Its description is `--description <text>`,
  else the first skill's `description`, else the spec's first paragraph
  under its Intent heading. Spex uses the paragraph's plain text in
  `meta.yaml` and the generated README. Links contribute their labels
  and inline code keeps its text. If none of these sources supplies a
  package description, pass `--description <text>`.
  Its license is `--license <id>`, else the
  root license's recognized Apache-2.0 or MIT header, else `Apache-2.0`.
  The folder's `LICENSE` is copied in, and a README made.
- On refresh, Spex looks for `<pkg>.md` under `specs/` and for each
  skill by folder name in `.claude/skills/` and `.agents/skills/`.
  It skips links and installed copies, including this package's own.
  Spec copies count as one if their text, rewritten citations and
  warnings agree. Skill copies count as one if the exported paths,
  file contents and executable flags agree.
  If copies differ, export lists the paths and stops before writing.
  Select your original with `--spec <file>` or `--skill <folder>`.
  These flags also work for originals outside the search locations.
- If you explicitly select a copy Spex placed, export warns and
  suggests using the original. The release copy omits leading spec
  placement comments and the skill folder's top-level `.spex-placed`
  file. The selected sources stay unchanged.
- Refresh includes support entries outside `main`.
  `meta.yaml` stays as authored, including `main` order, dependencies
  and language. If you pass `--language` for an existing original, Spex
  reports the tag it kept or says the original is untagged. To change it,
  edit `language` in `meta.yaml`. Flags naming new entries append their
  public paths.
  Existing playbooks, applets and spec translations stay as authored.
  Anything not found is reported and left as it was.
- If you changed `name` in `SKILL.md` from `greet` to `greet2` but kept
  the folder `greet`, refresh stops even if you pass that folder with
  `--skill`. To refresh `skills/greet`, restore `name: greet`. To add
  `greet2`, rename the source folder to `greet2` and run
  `spex export my-org/my-skill --skill .claude/skills/greet2`.
  Spex keeps `skills/greet` and appends `skills/greet2` to `main`.
- Every rule is checked before anything is written. A refusal writes
  nothing.
- If a file in the exported folder changes while Spex refreshes it,
  export stops, names the file and keeps your change. Run it again.
- Export works without signing in or contacting a registry. Its
  publishing-rights notice reminds you to check the namespace with the
  registry. Creating a local package grants no right to publish it.
- Export always writes to `spex-packages/<org>/<pkg>/`. If `spex.yaml`
  requests a different folder for that name, change its `path` to the
  exported folder before publishing this copy.

#### Guard notes

If you [guard](guards.md) a rule of your spec, you can pass on what that
taught you to projects that guard the same rule on their own code.
A guard note says which differences between histories can change the
rule's outcome, why, when one would not matter, what shows it, and what
your guard leaves open. The guard itself stays in your project.

Ask your agent to write a note with the `guard` skill. Keep the notes in
a skill folder named `guard-notes`, one file for each guard item you
choose to write about:

```text
notes/guard-notes/
  SKILL.md       name: guard-notes
  widgets-3.md   the note for guard item widgets-3
```

1. Export it with the spec. Give the package its own description, since a
   first export otherwise takes the skill's:

   ```sh
   spex export my-org/widgets --spec specs/packages/widgets.md \
     --skill notes/guard-notes --description "Widgets and their rules"
   ```

2. In `spex-packages/my-org/widgets/meta.yaml`, remove
   `- skills/guard-notes` from `main`, and check `description` there and
   in `README.md`. The notes are then installed with the package and
   placed in no agent's skill folder. Later exports keep that `main`.
3. Check the release. The files listed include the notes:

   ```sh
   spex publish my-org/widgets --dry-run
   ```

After you edit a note, pass `--skill notes/guard-notes` again. Export
finds a skill by itself only in `.claude/skills/` and `.agents/skills/`.
Spex does not check that a note is named after an item of your spec.

A project that installs the package finds the notes in
`.spex/packages/my-org/widgets/skills/guard-notes/`, or in the
package's own folder where it is taken from a path. Neither `spex add`
nor `spex list` mentions them. The `guard` skill looks there by itself
when it guards a rule of the placed spec, and says so where that
folder holds another version than the spec's first line names.

### `spex migrate`

`spex migrate <source> <destination>` converts a format 2 release to a
separate format 3 folder offline. Supply both paths. An empty string
cannot stand for the current folder. Spex resolves relative paths from
the invoking directory and shows the destination as you entered it.
It needs no environment or sign-in and uses no Spex home.
An existing destination is refused. The source stays unchanged and a
failure leaves no partial destination.
If Spex cannot read a source entry, check the path it names inside the
source folder. Restore read access to the file and access to each
folder on that path, then retry the same command.

Review `main`, all path mappings, the removed metadata shown as YAML and
the warnings on standard error. If the original `meta.yaml` has comments,
Spex warns that the rewrite drops them. Copy any you need from the
original into the new manifest. Check embedded references, then replace
the source with the copy or point the package's path request at it.
See [the migration steps](upgrading.md#spec-package-format-3)
for refusals, old requests and locks, and republication.

### `spex publish`

- Give the package name alone, as in `spex publish acme/pathy --dry-run`.
  Omit the folder and any `@version` suffix. Spex uses the package's
  `path` in `spex.yaml` if set, otherwise `spex-packages/<org>/<pkg>/`.
  It reads `version` from that folder's `meta.yaml`.
- With no name, Spex looks for `spex-packages/<org>/<pkg>/meta.yaml`.
  It ignores empty folders, lists several matches and uses a sole
  match to infer the name. A path request still takes precedence for
  that name. If there are no matches, Spex shows the named preview
  commands for any path requests.
- If a requested folder is missing, correct its `path` in `spex.yaml`
  or drop the request with `spex remove <org>/<pkg>`. If the default
  folder is missing, create it with `spex export`.
- A migrated copy beside the original keeps the package's name. Review
  the copy and replace the format 2 folder with it before publishing.
  Use a new version for republication.
- For other name mismatches, check the selected folder and correct
  `org` and `name` in `meta.yaml` before fixing the layout.
  Keep spec filenames, headings and item IDs consistent with `name`.
  To keep the manifest's name, move the release to the matching
  `spex-packages/<org>/<pkg>/` or rename the key of its path request in
  `spex.yaml` if the new location or key is free. Check the selected files with
  `spex publish <org>/<pkg> --dry-run` before uploading.
- It uses `--registry <url>` if given, otherwise the `registry` in
  `spex.yaml`, or `https://spex.sublang.ai` if the project has no registry
  setting. Use the same flag for the dry run and upload when overriding
  the project registry. Sign in at the chosen registry with
  `spex login --registry <url>`.
- The org is the namespace before `/` in the package's name. At Spex
  Space, check [Your orgs](https://spex.sublang.ai/account/orgs?scope=registry)
  in your registry account. A valid, available sign-in name becomes your
  personal namespace automatically. You can also claim an organization
  you own.
- Packages are public by default. **Private packages** restricts a
  namespace's packages to its personal owner or organization members.
- A signed-in dry run and every publication check that the registry
  authorizes your account to publish under the namespace. An unsigned
  dry run still validates local files, and reports that publishing
  rights are unchecked.
- The folder must be a valid format 3 release whose `meta.yaml` names
  the requested package and includes a `description` and a `license`.
  Save `meta.yaml` as UTF-8 with a full version of at most 256 ASCII
  bytes. Use YAML 1.2 core tags in the manifest and skill front
  matter, including extensions. For example, store base64 text
  as a quoted string without `!!binary`. Both preview and upload
  check these rules before contacting the registry.
  A format 2 folder requires offline migration and review first.
- After checking publishing rights, preview and upload look up the
  declared dependencies at the selected registry. A warning can mean
  a package is missing or private, no usable version matches, or
  Spex could not check the index. Check the name, access and version
  range. Publish any missing dependency before consumers try to
  install the package. These warnings allow publication to proceed.
  Test installation separately to check the full dependency graph.
- For a version with build metadata, a signed-in preview or upload
  warns when another listed version has the same precedence.
  To let consumers distinguish the releases, raise the patch version,
  for example from `0.3.0+b1` to `0.3.1`.
- `--dry-run` prints `Publishing <org>/<pkg>@<version> to <registry>`,
  each file's size in bytes, the file count and the total bytes before
  packaging. The compressed archive size can differ from that total.
- The registry checks size and file count limits and whether the version
  already exists on upload. A successful preview can still fail these
  checks. If the archive is too large, Spex shows the byte limit when
  the registry supplies it. Reduce the release size and try again.
  A successful upload prints the package's page at the registry.
- A release never changes. Refreshing an export keeps its version.
  If that version is already published, raise `version` in the selected
  folder's `meta.yaml`, for example from `0.1.0` to `0.1.1`. Preview
  and publish again. This also applies after migration to format 3.

## Signing in

You sign in to a registry, to read private packages and to publish.
Each registry has its own sign-in.

```sh
spex login
spex login --registry https://spex.sublang.ai
spex whoami
spex logout --registry https://spex.sublang.ai
```

- With no flag, `login`, `logout` and `whoami` act on the registry
  `spex.yaml` names, or the public registry when it names none.
  `--registry <url>` picks another.
- These sign-in commands leave the project registry setting alone.
  Edit `registry` in `spex.yaml` to change it, or pass `--registry <url>`
  to `spex publish` for one invocation.
- `spex login` signs in with a code in your browser: it prints an
  address and a code, and waits until you approve or deny there, or the
  code expires. After denial or expiry, the retry command keeps the
  registry you named and `--force` if you used it.
  Ctrl-C stops the wait and saves nothing.
- If `login` or `whoami` reports an invalid response with an HTTP
  status, check the service address and port, then check that the
  service and Spex versions work together. While waiting for approval,
  Spex keeps polling through temporary server failures and respects a
  rate limit's retry delay. If starting sign-in or looking up your
  account fails temporarily, try again later. If Spex cannot reach the
  service, check your connection and retry.
- A sign-in you already have is reported and kept; `--force` replaces
  it.
- `spex whoami` prints only the selected registry account, with
  `@<login>` or `signed out`. The registry supplies its display name,
  which falls back to the host, including a nondefault port.

  ```text
  Registry  Spex Space  @me
  ```

- `spex logout` signs out of the registry it acts on, and succeeds if you
  are already signed out there.
  If the service doesn't confirm sign-out, Spex still removes the
  local sign-in and exits with status 1. Open the device link in the
  message and sign out this device there. Running `logout` again
  can only tell you that this computer is already signed out.
- A sign-in an earlier version stored for a Space counts at no registry.
  Spex neither uses nor removes it.
- Public packages need no sign-in. Private packages and publishing need
  a registry sign-in on the computer running the command.
- A `<url>` is just the address, like `https://spex.sublang.ai`: the
  host, with a port where it is not the default, and no path. `http` is
  accepted only for a loopback address such as `localhost`.
- The home is `SPEX_HOME`, else `~/.spex`. Sign-ins are kept in its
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

The CLI names the registry or file and suggests how to recover.
When requirements conflict, Spex lists each affected package once,
groups releases that share a requirement and shows how the request
led to it. An inferred range comes from running `spex add` without a
version. Supply a version to change it. For a package added with
`--path`, check the dependencies in the named folder's `meta.yaml`
and retry the command. If the conflict is entirely
within the dependencies of a package you're adding, look for a release
of that package whose dependencies agree, or contact its publisher.
If a dependency is missing or private, follow the chain back to the
package you requested. Check its `meta.yaml` for a local folder, or
ask its publisher about the dependency.
For example, if `1.1.0` needs an unavailable dependency,
`spex add my-org/toolkit@^1.0.0` can still install `1.0.0`.
With no version, `spex add my-org/toolkit` would request `^1.1.0`
if `1.1.0` is the newest eligible release. If that fails, Spex leaves
the project unchanged and suggests `spex add my-org/toolkit@1.0.0`
only if that is the newest eligible stable release that resolves with
your other requests. This saves an exact version.

During an [upgrade](upgrading.md#review-requests-and-replace-the-old-lock),
Spex points you to the package page, folder or Git revision where you
can review `main` in `meta.yaml`. It flags selections to compare and
alias keys to change for each affected package. A registry
that refuses a release can report multiple issues. Here are some examples.

```text
acme/secret: not at Spex Space, or private — spex login, then retry
Spex Space could not be reached — check the connection, then retry
invalid response from 127.0.0.1:8971 (HTTP 501) — check the registry and Spex versions
my-org is not yours at Spex Space — claim it at https://spex.sublang.ai/account/orgs?scope=registry
sign-in expired at Spex Space — spex login
spex.lock is from a newer Spex — update Spex
cannot write specs/packages/toolkit.md — make the folder writable, then retry
```

An interrupted install leaves the last installed files and `spex.lock`
in place. An interrupted publish cannot take back a release the registry
already accepted.

## Limits

- The CLI acts on a project folder's packages. Global packages, available
  in every project of yours, are managed on **Playbooks** in the app.
- No command adds a Git source. A `git` package you write in `spex.yaml`
  by hand is installed as written, with this computer's Git access. A
  registry sign-in gives no Git access.
- The built-in playbooks, `sublang/playbooks`, come with the Spex app as a
  global package, removable there like any other package.
  `spex install` uses a compatible copy the app keeps in the same home
  or the locked registry release. If neither serves the locked release,
  it leaves the built-in package uninstalled and installs the rest.
