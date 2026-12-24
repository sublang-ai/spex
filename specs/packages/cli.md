<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# cli: The spex Command Line

## Intent

This package defines the package commands of the published `spex` executable under [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md).
It covers the environment of the current folder read and changed with `add`, `remove`, `install`, `update`, `list` and `search`, packages built from project files with `export`, migrated with `migrate` or published with `publish`, and a device independently signed in to a package registry or Space with `login`, `logout` and `whoami` ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).
The CLI runs the same library as the IDE without needing a running app.
Its home is the one `SPEX_HOME` names or `~/.spex` [[storage-63](storage.md#storage-63)].
Release migration follows [DR-266](../decisions/266-spec-package-format-3.md).
The CLI and IDE use the same words for package actions ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
Scaffolding and linting keep their own contracts, and so do guards, whose `verify`, with its `--full` [[guards-63](guards.md#guards-63)] and `--revise` [[guards-64](guards.md#guards-64)], and `approve` the `guards` package defines [[guards-17](guards.md#guards-17)] [[guards-16](guards.md#guards-16)] ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)).

## External Behavior

### Usage

#### cli-21

When `spex` is asked for its usage, a command's help or its version, the CLI shall print what was asked on standard output and exit `0`, reading and writing no environment ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Asked | Printed |
| --- | --- |
| `spex` alone, or `spex --help` | the usage below, each command under its heading with its one-line intent |
| `spex <command> --help`, for every command of the usage, one under `guard` named with it as `spex guard bundle --help` | that command's lines of the usage and every option it takes. For `add`, describe adding a project folder under `--path` and explain that after a skill edit, `spex install` refreshes the copies agents use [[cli-4](#cli-4)]. For `verify`, say how `SPEX_REPORT` chooses the report [[guards-95](guards.md#guards-95)]. |
| `spex guard` alone, or `spex guard --help` | the lines of the usage for the commands under `guard` |
| `spex --version` or `spex -V` | the version of the installed `@sublang/spex` |

```text
Usage: spex <command> [options]

Packages in this folder (spex.yaml, spex.lock, .spex/)
  add <org>/<pkg>[@<version>]      Add a package (newest compatible by default)
  add <org>/<pkg> --path <folder>  Add a package from a folder in this project
  remove, rm <org>/<pkg>           Remove a package
  install, i                       Install from spex.lock and refresh skill copies for agents
  update                           Update to the newest versions spex.yaml allows
  list, ls                         What is added, installed, and placed for your agents
  search <query>                   Find packages at the registry

Your packages
  export <org>/<pkg> [--spec <file>] [--skill <folder>]…   Build it in spex-packages/<org>/<pkg>/ from your files
  migrate <source> <destination>                            Copy a format 2 release into format 3
  publish [<org>/<pkg>] [--registry <url>] [--dry-run]      Publish it to the registry

Sign-in
  login [--registry <url> | --space <url>]              Sign in with a code in your browser
  logout [--registry <url> | --space <url>]             Sign out
  whoami [--registry <url> | --space <url>]             Who you are signed in as, and where

Specs
  scaffold [<path> | --update]                          Start specs/ and point your agents at it
  lint [<path>]                                         Check specs/ for structure, IDs and citations

Guards
  verify [--full | --revise] [--output <folder>] [<guard>…]  Check that each guard's protected behavior still holds
  approve [--full] <guard>                              Record your approval of a guard's rule and cases
  guard bundle [--provers] <guard> <folder>             Write what a guard's drafters or provers are given
  guard read                                            Print each guard's items, cases, files and state as JSON
  guard tools                                           Say how spex verify would find Java, TLC and the proof system

spex --version · spex <command> --help · Home: $SPEX_HOME or ~/.spex
```

### The folder and the home

#### cli-1

When a package command other than offline migration [[cli-24](#cli-24)] runs, the CLI shall read and write the selected environment’s files where they live [[environments-26](environments.md#environments-26)] without starting, finding or needing a core ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- Search upward from the current folder for the nearest eligible folder containing `spex.yaml`, skipping manifests in ineligible folders. If none qualifies, use the Git work tree’s top level or, outside a work tree, the current folder.
- At an eligible folder, continue upward only if `spex.yaml` is absent. Accept a link to a regular file. Stop at a directory, dangling link, other non-file or inaccessible entry and refuse before reading a parent project, contacting a service or writing files [[cli-13](#cli-13)]. Apply the same rule to default registry discovery.
- The environment's instance is the `space` its `spex.yaml` names, else the home's default instance [[environments-2](environments.md#environments-2)], independently of its selected registry [[environments-38](environments.md#environments-38)].
- Search [[cli-7](#cli-7)] and default registry account commands [[cli-10](#cli-10)] [[cli-11](#cli-11)] [[cli-12](#cli-12)] read the registry setting alone from either request format [[environments-38](environments.md#environments-38)]. They leave package requests, locks and placements untouched.
- The home is created where it is missing, with nothing in it but what the command writes. No clone, lease or record of the home is read or written.
- A root is ineligible if it is the user’s home directory itself, equals or lies beneath the Spex home, or contains the Spex home at or below its `.spex` directory. Refuse the command if its fallback root is ineligible.

### The environment

#### cli-2

When `spex add <org>/<pkg>[@<version>]` or `spex add <org>/<pkg> --path <folder>` runs, the CLI shall write the request into `spex.yaml` [[environments-65](environments.md#environments-65)], made explicitly naming the public registry as `registry` where the root holds none [[environments-2](environments.md#environments-2)] — a registry request at the version requirement given, else a caret requirement at the newest readable format 3 version the registry lists that is no prerelease and is neither yanked nor suppressed [[environments-12](environments.md#environments-12)] [[environments-80](environments.md#environments-80)], or a path request at `<folder>` relative to the root — then resolve the graph and derive its public placements [[environments-5](environments.md#environments-5)] [[environments-6](environments.md#environments-6)], install and place [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and print each package the lock gained or moved with its version and where its placements went, a provided spec's line as [[cli-6](#cli-6)] reads it:

- If a bare add finds no eligible stable release, distinguish prereleases from yanked versions and show a concrete exact add where possible [[cli-13](#cli-13)].
- If the bare add's inferred caret requirement has no solution, leave the project unchanged and give the applicable recovery [[cli-13](#cli-13)].
- Warn when the selected release was yanked, including an exact request [[cli-13](#cli-13)].
- Report version moves, including changes to other packages, as in [[cli-13](#cli-13)].
- When an exact request selects a version differing only in build metadata, show both versions and explain that matching ignores build metadata [[environments-4](environments.md#environments-4)].
- Keep the package's existing aliases when replacing its request [[environments-2](environments.md#environments-2)].
- When a bare add replaces a version requirement in `spex.yaml`, show the package and both requirements, even when the installed version also changes.
- If the package stays at the same version and source but its request changes, name the package and the requirement or folder written to `spex.yaml`, distinguishing a new direct request from an edit.
- When the requested package stays at the same version, also show its placed spec [[cli-6](#cli-6)] if placement wrote that copy [[environments-92](environments.md#environments-92)]. If the copy already holds the original and the preferred language is unavailable, name the package and warn of the fallback without repeating the placement line.
- On a repeat add, name each package reinstalled, each skill placed or removed and the affected agent folders, and each spec path written, including dependencies [[environments-92](environments.md#environments-92)]. Report a lock rewrite or other placement work even if no request or package changed. Print `Nothing changed.` only if the request file, lock, installation and placements all stayed as they were.
- An incompatible request, source or lock receives the guidance in [[cli-25](#cli-25)] before the request file changes. A name that is not `<org>/<pkg>`, a malformed version requirement, a version and a path together, a path leading out of the root, a folder holding no `meta.yaml` of that package, and a package the registry does not list to this device each refuse the command before any write, naming the rule and what to do, the last as [[cli-13](#cli-13)] words it.
- For a leading `@`, quote the whole argument and explain how to omit the prefix. When `--path` resolves to the project root itself [[cli-1](#cli-1)], distinguish it from a path outside the project and ask for a package in a subfolder.
- Before reading a candidate manifest or suggesting a corrected name, refuse a folder in or resolving into the managed `.spex/` tree [[environments-2](environments.md#environments-2)]. Direct the reader to a project folder outside it.
- If a write is denied, anything but a folder stands at `.spex` or anything but a file where Spex needs one [[environments-99](environments.md#environments-99)] [[storage-73](storage.md#storage-73)], a file or folder a placement of specs reads [[environments-67](environments.md#environments-67)] or a Git file that leads to the work tree's `info/exclude` [[environments-107](environments.md#environments-107)] cannot be read, a file, a link to one or a link to itself prevents creating an agent's skills folder, a broken link prevents creating `specs/packages` [[environments-97](environments.md#environments-97)], any of these prevents reaching the work tree's `info/exclude` [[environments-8](environments.md#environments-8)], the installed tree is busy or another process keeps a file's lock [[storage-69](storage.md#storage-69)], restore each of `spex.yaml` and `spex.lock` that this add wrote to its prior bytes or absence [[cli-31](#cli-31)]. Report any intervening edit or failed restoration by file name [[cli-13](#cli-13)]. An install already committed stays in place [[environments-7](environments.md#environments-7)].

#### cli-31

When `spex add`, `spex remove`, `spex install` or `spex update` writes, restores or removes `spex.yaml` or `spex.lock`, the CLI shall do so only while that file still holds the bytes, or is still absent, as this command last read or wrote it, and otherwise leave the file as it stands ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)).

#### cli-3

When `spex remove <org>/<pkg>` or its alias `spex rm` runs, the CLI shall drop the request from `spex.yaml` [[environments-65](environments.md#environments-65)], resolve, install and place [[environments-5](environments.md#environments-5)] [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and print each package the lock lost ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- Refuse an invalid argument or absent request before any write [[cli-13](#cli-13)]. For a malformed name give the `<org>/<pkg>` rule. For a versioned name show how to remove it without the version. For a missing `spex.yaml` name the folder and suggest `spex add`. The built-in package is removable as any other.
- For a dependency alone, use the current lock's `required-by` links [[environments-3](environments.md#environments-3)] to name its immediate parents and the direct requests that bring it in. If there is just one such request, show how to remove it if no longer needed. For several, advise reviewing them together. For an absent request without a current chain, suggest `spex list`.
- If the requested package was absent from the lock or remains a dependency, report its removal from `spex.yaml`, naming any packages that still require it.
- Explain version moves among the remaining packages [[cli-13](#cli-13)].
- Restore the request file and lock on the same failures and under the same checks as add [[cli-2](#cli-2)].

#### cli-4

When `spex install` or its alias `spex i` runs, the CLI shall install the lock [[environments-7](environments.md#environments-7)] and place [[environments-8](environments.md#environments-8)], resolving first [[environments-5](environments.md#environments-5)] where a format 2 request file has no lock or a stale format 2 lock [[environments-2](environments.md#environments-2)] [[environments-3](environments.md#environments-3)], and print each package installed with its version, what was placed for your agents and into `specs/` — beneath the package, a provided spec's line as [[cli-6](#cli-6)] reads it — and what was left out:

- A root holding no `spex.yaml` is refused naming the folder and `spex add`.
- With no packages, keep the lock and install record [[environments-7](environments.md#environments-7)] and the line-ending rules [[environments-44](environments.md#environments-44)]. Print `Nothing added yet — spex add <org>/<pkg>`.
- A format 1 request file or lock is refused with the upgrade guidance [[cli-25](#cli-25)].
- For a missing folder package or its missing manifest, give the repair or removal advice in [[cli-13](#cli-13)] even when installing a current lock.
- A current lock is installed without resolution or rewriting the lock. If the installation and placements already match and the inputs are unchanged, a repeat install rewrites no environment or placement file.
- Distinguish `Installed` from `Already installed` by each package's prior installation [[environments-64](environments.md#environments-64)]. Rebuilding the tree for another package or rewriting the lock alone leaves matching packages already installed.
- Name each link leading out of the project that placement left alone, with the repair, as a warning [[environments-92](environments.md#environments-92)].
- Report the skills placed or removed and the affected agent folders. Say `Placed spec in <path>` when this run wrote the spec, including the first install after scaffolding. Use the placement report [[environments-92](environments.md#environments-92)] even when the package was already installed.
- Refresh the copies of a folder package's skills [[environments-8](environments.md#environments-8)] from its live source [[environments-7](environments.md#environments-7)] even when the lock is current.
- Report an unavailable locked release or a disagreement with the locked files before replacement [[environments-7](environments.md#environments-7)], with the recovery in [[cli-13](#cli-13)].
- Warn about known yanks [[cli-13](#cli-13)] using the version records read or cached for the installed releases. A locked install makes no request for notices alone [[environments-7](environments.md#environments-7)].
- When resolving a stale lock, report version moves [[cli-13](#cli-13)] alongside the installation status.
- The app's built-in package that no seed and no registry serves is left out as not installed and marked `built in`, the rest installed [[environments-7](environments.md#environments-7)].

#### cli-5

When `spex update` runs, the CLI shall resolve again from format 2 `spex.yaml` [[environments-2](environments.md#environments-2)] [[environments-5](environments.md#environments-5)], replacing a format 1 lock, other than in the conversion below, only after successful resolution into format 2 without using its entries [[environments-3](environments.md#environments-3)] [[environments-80](environments.md#environments-80)], install and place [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and report the changes:

- Report version moves [[cli-13](#cli-13)]. Print `Locked <org>/<pkg> <version>` for each package gained by the lock, including dependencies and the first resolution of existing requests. Leave `spex.yaml` unchanged unless converting an environment that requests and locks no package. Show each provided spec beneath its package as in [[cli-6](#cli-6)].
- Before resolving, convert an environment that requests and locks no package from format 1 without a review [[environments-109](environments.md#environments-109)], and print `Brought <files> to format 2` at once, even if the update then fails. `<files>` names the files written, `spex.yaml and spex.lock` where both are.
- Refuse a package name before reading the environment. Explain that `spex update` takes no name and resolves all requests. Show `spex add <org>/<pkg>@<version>` with the supplied name to set a direct registry request [[cli-2](#cli-2)].
- When a Git commit moves, print both abbreviated commits even at the same version. Use the previous version only from a manifest matching the old lock. If unavailable, show the new version alone.
- Name each skill placed, refreshed or removed and the agent folders where that happened [[environments-92](environments.md#environments-92)].
- With an existing lock, print `Up to date` when no version, Git commit or skill placement changed. Report a lock rewrite without a version or commit move separately as `Updated spex.lock`. For a new lock print `Wrote spex.lock`.
- For each direct zero-major caret request, show the saved requirement and the first version beyond its range [[environments-4](environments.md#environments-4)]. If the newest stable release eligible for a bare add [[cli-2](#cli-2)] lies above the range, name that release and show `spex add <org>/<pkg>` to change the request. Use the index already read for resolution [[environments-5](environments.md#environments-5)].
- Show a spec at an unchanged version only when placement wrote that copy [[environments-92](environments.md#environments-92)]. If the original was already in place, still name the package and warn of an unavailable language as in [[cli-6](#cli-6)].
- Name a yanked version kept or replaced, including a dependency that moves to an older release [[cli-13](#cli-13)].

#### cli-6

When `spex list` or its alias `spex ls` runs, the CLI shall print the environment as its files stand [[environments-64](environments.md#environments-64)], in the words of a project's Packages tab ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Part | Printed |
| --- | --- |
| head | `Folder <root>` and `Registry <registry>`, the environment's registry named as [[cli-22](#cli-22)] names it |
| `Added` | each request with its version requirement or folder |
| `Installed` | each package of the lock with its version, its source — `from the registry`, `from folder <path>`, `from Git <repository> at <rev>` or `built in` — the packages requiring it, and `installed`, `not installed` or `files missing`; beneath a package providing a spec, its placement [[environments-41](environments.md#environments-41)] as `spec in specs/packages/<pkg>.md`, `spec edited in specs/ — left as yours`, `spec not placed` with the blocker and remedy, `spec not placed yet` for an absent copy or `spec needs specs/ — spex scaffold, then spex install`, then one line `<n> links wait for <org>/<pkg>` with the next step, `1 link waits` for one, per package its links wait for |
| `Skills for agents` | each placed skill with the agent folders it is placed in, or `not placed` with why |
| a root holding neither `spex.yaml` nor `spex.lock` | the one line `No packages in <root> yet — spex add <org>/<pkg>` |

- For an installed skill missing from an eligible agent folder [[environments-8](environments.md#environments-8)], name the folder and suggest `spex install` even if another copy stands. Count a missing `SKILL.md` in a managed copy. Exclude blocked destinations and the reader's own skills [[environments-76](environments.md#environments-76)]. Anything but a file or a link to one in the place of an agent folder's `.spex-exports.json` counts as no record.
- Under `Added`, show the same zero-major caret limit and advice as update [[cli-5](#cli-5)]. For an installed registry package with a current lock at the selected origin, check its index [[environments-12](environments.md#environments-12)] alongside the locked release, allowing two seconds. Without an index show the limit alone. This check never changes installation status or the remedy for a stale or missing lock.
- For a blocked placement [[environments-41](environments.md#environments-41)], name the blocking path. If `specs/packages` itself blocks placement, explain that it must be a folder. Advise moving the obstacle outside `specs/` and running `spex install`. For a competing package, name it instead of advising a file move. Offer `spex remove <org>/<pkg>` if it is no longer needed and no package requires it. Otherwise name what requires it and advise changing the requests and reinstalling.
- Only when another version waits for an edited spec, append `, <version> waiting` and explain how to take it. Move the named copy outside `specs/` to keep the edits, then run `spex install` [[cli-4](#cli-4)]. If another package would take the vacated path [[environments-41](environments.md#environments-41)], name that conflict to resolve first.
- Where a file, a link to one or a link to itself prevents creating an agent's skills folder, a broken link prevents creating `specs/packages` or a link leading out of the project stands at or above either [[environments-99](environments.md#environments-99)], identify the obstacle and give the repair [[cli-13](#cli-13)] before suggesting install.
- For waiting links, suggest `spex add <org>/<pkg>` only for a package outside the lock. For a locked package, say its spec is needed and give the same blocker and remedy if blocked. Otherwise distinguish a missing installation or source from a package providing no spec.
- After a placed spec's path, print the chosen filename tag in parentheses or `(original)` [[environments-82](environments.md#environments-82)]. If the requested language is unavailable, follow with a line naming it, explaining the fallback to the original and listing the release's tags in order, or saying it has none. If the copy needs refreshing, give the install command in place of a language.
- Warn about known yanks [[cli-13](#cli-13)]. Refresh the status of locked releases from the selected registry where it is their recorded source, allowing two seconds per record and falling back to cached information if unavailable [[environments-12](environments.md#environments-12)].
- For a missing requested folder or manifest, give the same cause and repair or removal advice as install [[cli-13](#cli-13)]. Use the current request even when the lock is missing or stale. Fix the source before suggesting install or update.
- For a dependency disagreement found on inspection [[environments-64](environments.md#environments-64)], show the affected packages as `not installed` and give the same cause and recovery as install [[cli-13](#cli-13)]. For a link waiting for a dependency missing from the lock, direct the reader to repair the lock instead of adding a request.
- Otherwise, for a stale lock, end with what changed and `spex update`, naming an unreadable folder package's `meta.yaml` and giving its specific correction first [[cli-13](#cli-13)]. If the format requires a newer Spex, end with upgrading Spex and omit the lock update. For a missing lock or a missing installation, end with `Not installed yet — spex install` unless the available release information [[environments-12](environments.md#environments-12)] shows why that install would fail. In that case give the same cause and recovery as install [[cli-13](#cli-13)]. If only spec placement is pending and unobstructed, end with `To place missing specs, run spex install`.
- For that diagnosis use the stored manifest and any cached record matching the locked checksum. Rely on the registry's fresh answer only where install needs both a file and a version record. Count a verified former copy as stored [[environments-7](environments.md#environments-7)] without moving it.

#### cli-7

When `spex search <query>` runs, the CLI shall pass the query unchanged to the selected registry search [[environments-81](environments.md#environments-81)] and print one line per returned package in registry order:

- Give the package name, description if present and compatible versions newest first, with two spaces between fields.
- In the displayed description, strip terminal escape sequences, replace each run of tabs and line breaks with one space and remove remaining control characters and bidirectional formatting controls. Preserve other text and spacing.
- Succeed with no matches if the registry's default result set has no compatible release.

### A package of your own

#### cli-23

When `spex export <org>/<pkg>` runs with `--spec <file>` or one or more `--skill <folder>` options or both, optionally omitting them all on a refresh, and optional `--language <tag>`, `--description <text>` and `--license <id>`, the CLI shall build `spex-packages/<org>/<pkg>/` under the root as a format 3 release [[environments-1](environments.md#environments-1)] by copying the project's own files without changing them or adding an environment request ([DR-174](../decisions/174-what-a-package-provides-is-placed.md), [DR-266](../decisions/266-spec-package-format-3.md)):

| Written | Content |
| --- | --- |
| `meta.yaml` | on a first export, `format: 3`, `org`, `name`, `version: 0.1.0`, separate `description` and `license`, and a `main` list of the supplied `spec` and `skills/<id>` entries in argument order, with `language` only where `--language` labels the original spec |
| `README.md` | a heading naming `<org>/<pkg>` and the description, on a first export |
| `LICENSE` | the root's `LICENSE`, copied where the root holds one, on a first export |
| `skills/<id>/` | each skill folder's files after the release capture exclusions [[environments-1](environments.md#environments-1)], omitting the regular file `.spex-placed` at the skill root, under the `name` its `SKILL.md` frontmatter declares |
| `spec/<pkg>.md` | the supplied or discovered spec with leading placement markers removed, citations rewritten and LF line endings [[environments-42](environments.md#environments-42)] |

- Recognize a placed spec by its recorded path or first-line marker [[environments-41](environments.md#environments-41)] and a placed skill by the agent folder's record and the marker where required [[environments-8](environments.md#environments-8)]. Include this package's own placements. Anything but a file or a link to one in the place of the placement record or of an agent folder's `.spex-exports.json` counts as no record.
- An explicit `--spec` or `--skill` supplies that entry's source on first export or refresh. For an explicitly supplied placement, warn with the source path and the package it came from where known, and suggest the author's original. The warning alone does not prevent export.
- For each remaining public or supporting spec or skill, refresh searches for `<pkg>.md` under the project's `specs/` or the skill folder by name in the project's agent folders, skipping links and placements.
- Count discovered copies as one source when the spec text agrees and its citations rewrite to the same targets with the same warnings [[environments-42](environments.md#environments-42)], or the exported skill files have identical relative paths, bytes and executable flags. Refresh from a single source. If none remains, report the entry and leave it as it was. For differing sources, refuse the whole export before writing, list every candidate path for that entry and ask for `--spec <file>` or `--skill <folder>` as appropriate.
- Refuse repeated `--skill` arguments naming the same folder, identifying the repetition and asking for the folder once. For distinct explicitly supplied folders declaring the same skill name, name both paths and the shared name.
- A refresh preserves the authored manifest, including its `main` order, support roles, dependencies and optional repository and original-spec language [[environments-1](environments.md#environments-1)]. Only newly added entries named by flags are appended to `main` in argument order, and `--language` labels the original only where `--spec` adds it to the release. Existing playbooks, applets and spec translations stay as authored, with no language directory added around any artifact.
- On a first export, the description is `--description`, else the first skill's `SKILL.md` description, else the spec's first Intent paragraph as plain text. In that paragraph keep link labels and inline code, omit destinations and formatting, and join lines with spaces. The license is `--license`, else `Apache-2.0` where the root's `LICENSE` begins with "Apache License" past a byte order mark and whitespace, `MIT` where it begins with "MIT License", else `Apache-2.0`.
- On first export and refresh, warn on standard error for each skill whose front matter lacks a nonempty text `description`. Name its `SKILL.md` and explain that agents may not discover it. Keep the skill unchanged. A missing package description is a separate refusal on first export, with `--description` as the remedy.
- For a mismatched spec basename, name the supplied file and required basename. Offer the export matching the file's spec identity where valid and explain that a rename must keep the filename, title and item IDs consistent.
- For a translation with different item IDs, identify the translation, the original being exported and the IDs missing or extra in the translation [[environments-1](environments.md#environments-1)]. Leave the release unchanged until the author reconciles them.
- A missing or empty destination directory takes a first export. Never treat a link or a directory containing any entry as empty. Complete validation before placing the release.
- Before asking for a missing description on first export, validate the supplied spec and each skill's complete YAML front matter [[environments-1](environments.md#environments-1)]. Apply spec authoring validation on first export and refresh [[environments-94](environments.md#environments-94)], attributing validation problems to the actual input file, preserving explicit option paths as given and naming discovered sources by their project paths; problems in retained files still name those release files. State each distinct spec problem once without internal rule numbers and show the expected heading for a bad title [[cli-13](#cli-13)].
- `--language` is accepted only with `--spec` and a valid BCP 47 tag for that spec's original text [[environments-1](environments.md#environments-1)]. An omitted tag assigns no language to a newly added original and assumes no English. When given `--language` for an existing original, report the retained tag or its absence and direct the author to edit `language` in `meta.yaml`.
- Distinguish a missing skill name from an invalid one, quoting an invalid string. For the unsupported options `--playbook` and `--applet`, explain where to add the files by hand and which path to list in `main` [[environments-1](environments.md#environments-1)].
- A refusal names its rule before any write. Cases are a name outside lowercase kebab-case `<org>/<pkg>` or with either component over 64 characters, a first export naming no artifact, an existing package folder of another name or format, a skill without `SKILL.md` or with an invalid Agent Skills name, two skills with one id, a skill id shared with an existing playbook, a spec basename other than `<pkg>.md`, a link or special file encountered during skill capture, no description on a first export, or an invalid or unaccompanied `--language`. A skill may share the spec's or an applet's id [[environments-1](environments.md#environments-1)].
- If the folder found on refresh declares a different skill name, refuse before writing, even when `--skill` names that folder. The refusal identifies the folder and both names and offers two remedies, restoring the old name or renaming the folder to match the new name and exporting it with `--skill`.
- Right before the refreshed files replace those of the exported folder, compare that folder with the capture the refresh was built from. Where a file or folder in it was changed, added or removed meanwhile, refuse naming its path [[cli-13](#cli-13)] and leave the exported folder as it stands ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)).
- Every successful export states that publishing rights for its org have not been checked and directs the author to claim a usable name at `<origin>/account/orgs?scope=registry` for the destination `spex publish` would use without an override [[cli-9](#cli-9)], without contacting the registry or requiring sign-in ([DR-200](../decisions/200-publishing-names-need-registry-authority.md)).
- For each other package cited by the exported spec [[environments-42](environments.md#environments-42)] but absent from the manifest's `dependencies`, explain once that the citation does not install the target. Suggest declaring it in `meta.yaml` if consumers need it.
- Print a warning naming the citing item and target for each citation removed or reduced and each rewritten address whose local target lacks the cited item [[environments-42](environments.md#environments-42)]. The command ends naming the folder, its entries and both next commands, `spex publish <org>/<pkg> --dry-run` and `spex publish <org>/<pkg>`. If publication would use a different requested folder, first show the path change in `spex.yaml` needed to publish this export [[cli-9](#cli-9)].
- On refresh, before the publish commands, say to raise `version` in the exported folder's `meta.yaml` if the retained version has already been published. Make no registry request to check it.

#### cli-24

When `spex migrate <source> <destination>` runs, the CLI shall resolve both paths relative to the invoking directory and call the library's offline release migration to copy a format 2 release into a new format 3 destination [[environments-79](environments.md#environments-79)], without requiring an environment, reading or writing the Spex home or contacting a service ([DR-266](../decisions/266-spec-package-format-3.md)):

- Require two nonempty paths before accessing either folder. Name only the missing arguments or the empty argument and show the usage [[cli-13](#cli-13)].
- On standard output, report the resulting `<org>/<pkg>`, destination, `main`, every path mapping including unchanged paths and the removed metadata as block YAML [[environments-79](environments.md#environments-79)]. End with review of the copy, then replacement of the source or a path request change to use the copy. Spell both folder arguments as supplied throughout the report.
- Send the warnings about embedded paths, republishing at a new version and any discarded manifest comments to standard error [[environments-79](environments.md#environments-79)].
- For a file, a source link even with a trailing separator, or a release in format 1 or 3, name the source as supplied and give only its diagnosis [[cli-13](#cli-13)]. For a missing or unreadable manifest, a link, directory or special file at `meta.yaml`, missing format or other unsupported format value, append `/meta.yaml` to that source and give only its diagnosis with applicable recovery guidance before checking the legacy layout [[environments-79](environments.md#environments-79)].
- If reading the source folder or one of its entries is denied, name the source as supplied and the affected path within it and advise checking read permissions [[cli-13](#cli-13)]. Keep destination write failures distinct.
- An existing destination is refused without overwrite, and a failed migration reports its cause without modifying the source or leaving a partial destination [[environments-79](environments.md#environments-79)].

#### cli-9

When `spex publish [<org>/<pkg>] [--registry <url>] [--dry-run]` runs, the CLI shall publish the package's folder — the folder of the environment's path request for that name where it has one, else `spex-packages/<org>/<pkg>/` under the root [[environments-59](environments.md#environments-59)], and with no name the one package folder under `spex-packages/` — to the canonical origin given by `--registry`, else the environment's `registry` in `spex.yaml`, else `https://spex.sublang.ai` [[environments-38](environments.md#environments-38)], using only the registry-purpose credential at the chosen origin [[environments-68](environments.md#environments-68)] and printing `Publishing <org>/<pkg>@<version> to <registry>`, the registry named as [[cli-22](#cli-22)] names it, with a dry run listing all captured release files and publishing nothing, and a successful upload [[environments-83](environments.md#environments-83)] printing the package's page at the registry, `<origin>/<org>/<pkg>` ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- The override applies to this invocation only and an invalid origin is refused before any registry request.
- With no name, count only `<org>/<pkg>` folders under `spex-packages/` with a regular `meta.yaml` file, even if malformed. Infer the sole name or list several. With none, show named previews for the project's path requests, or suggest export if there are none. A path request for the inferred name still selects the folder.
- Treat a valid `<org>/<pkg>` as a name. Refuse `<org>/<pkg>@<version>` and folder arguments locally. For a versioned name or a project release folder identifiable by its manifest, explain that publish takes the name and reads `version` from `meta.yaml`. Give a named preview retaining any registry override. If that name selects a different folder, explain how to select the intended one first.
- For preview and upload, refuse a folder in or resolving into the managed `.spex/` tree with the same guidance as add [[cli-2](#cli-2)].
- For a missing requested folder, give the path repair and removal advice in [[cli-13](#cli-13)] even when an export exists. Suggest export for a missing default folder.
- For preview and upload, report a valid manifest's mismatch with the selected package [[cli-13](#cli-13)] before any layout errors derived from its name. Apply the same rule to the release captured for upload [[environments-93](environments.md#environments-93)].
- Print the version of the release captured for the preview or the upload [[environments-93](environments.md#environments-93)], so the line names the version uploaded even where `meta.yaml` changed while the registry answered.
- Both a dry run and publication refuse a manifest with invalid UTF-8 [[environments-1](environments.md#environments-1)] locally, naming `meta.yaml` and the required encoding before any registry request.
- For preview and upload, apply spec authoring validation [[environments-94](environments.md#environments-94)] and give the same skill description warnings and translation ID differences as export [[cli-23](#cli-23)], naming the files in the captured release [[environments-93](environments.md#environments-93)]. A missing skill description alone permits publication.
- A signed-in dry run and each upload check the org against the selected registry's current authorized namespaces, distinguishing denial from an unavailable answer [[environments-47](environments.md#environments-47)]. An unsigned dry run states that publishing rights are unchecked. Sign-in guidance for unsigned previews and missing or expired grants names `spex login --registry <origin>` for the chosen registry [[cli-10](#cli-10)].
- Report non-core tags [[environments-95](environments.md#environments-95)] and overlong versions [[environments-96](environments.md#environments-96)] before any registry request.
- After a successful rights check, use the chosen registry's indexes [[environments-12](environments.md#environments-12)] for advice on the captured preview or upload. For a version with build metadata, warn if another listed version has equal precedence and explain how matching treats the two [[environments-4](environments.md#environments-4)]. For each declared dependency, warn if the registry lists no usable match for this account. Distinguish a missing or hidden package from a failed check [[environments-89](environments.md#environments-89)]. These checks neither resolve the graph nor block publication.
- In a dry run, list each captured path with its byte size, then the file count and total bytes before packaging. State which local and rights checks passed and that the registry checks upload limits and duplicate versions on upload. Look up no individual version and leave duplicate and archive limit checks to upload.
- Refusals before publication name the rule for no folder found, a folder whose `meta.yaml` names another package [[environments-74](environments.md#environments-74)], a folder that is no readable format 3 release [[environments-1](environments.md#environments-1)] with migration guidance for format 2 [[environments-80](environments.md#environments-80)], a `meta.yaml` without `description` or `license`, no name while `spex-packages/` holds no package or several, those listed, or the device not signed in for an upload at the selected registry.

### A device at a service

#### cli-10

When `spex login [--registry <url> | --space <url>] [--force]` runs, the CLI shall sign this device in by the device flow at the selected service and purpose [[git-host-31](git-host.md#git-host-31)], defaulting to the environment's package origin [[environments-38](environments.md#environments-38)] with registry purpose, printing the verification URL and code and waiting for confirmation, denial or expiry [[git-host-40](git-host.md#git-host-40)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- both flags together are refused before any write or network request;
- registry login reads the public descriptor [[environments-39](environments.md#environments-39)], stores only its registry credential and records no Space;
- explicit Space login keeps the instance account/default registration and same-account admission rules and saves the Git address when the Space reports one, advancing the home to format 3 on the first such write [[storage-2](storage.md#storage-2)];
- an existing selected credential is reported without replacement unless `--force`, and a replaced credential is revoked after successful replacement;
- after denial or expiry, name the service [[cli-22](#cli-22)] and give the retry command, keeping the explicit `--registry` or `--space` with its canonical origin and retaining `--force` if supplied. Leave the target implicit for a default login.
- a failed flow preserves its prior credential, a Space sign-in that could not be recorded being undone as [[cli-29](#cli-29)] states.

#### cli-29

While a Space login's device sign-in has stored the pair the Space issued it in that Space's credential slot [[storage-19](storage.md#storage-19)], in place of the pair the slot held or of none, when the login then cannot record the account in `home.yaml` [[storage-2](storage.md#storage-2)], the CLI shall put back the displaced pair only by a versioned write in place of the issued pair [[storage-66](storage.md#storage-66)] and ask the Space to revoke the issued pair alone only once that write is made ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

| When the record fails | The slot afterwards | Revocation asked of the Space |
| --- | --- | --- |
| the slot holds the issued pair in every field and the login takes the credential file's lock | the pair the sign-in displaced, or none where it displaced none | of the issued pair alone |
| the slot holds another pair, the issued pair refreshed by another process included, or none, written since the sign-in stored its pair | as that process left it | none |
| the write fails, as where another process holds the credential file's lock past a writer's wait [[storage-19](storage.md#storage-19)] | as it was | none |

#### cli-11

When `spex logout [--registry <url> | --space <url>]` runs, the CLI shall revoke and remove only the selected purpose's credential [[git-host-31](git-host.md#git-host-31)], defaulting to the environment's package origin with registry purpose [[environments-38](environments.md#environments-38)], marking `home.yaml` signed out only for an explicit Space logout [[storage-2](storage.md#storage-2)], and refusing both flags together before any request ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- What the purpose's credential slot holds decides [[storage-19](storage.md#storage-19)]: a pair or malformed entry there is signed out even where `home.yaml` lists the Space as signed out or not at all, as after a login stopped before recording its account.
- For a registry without a credential or a listed Space already signed out and without one, succeed with `Already signed out at <name>.` using the service name [[cli-22](#cli-22)].
- For a listed Space whose home entry is signed in but whose credential is absent, mark the entry signed out and succeed, saying sign-out is local and there was no stored sign-in to revoke.
- Report `Signed out at <name>.` only after confirmed revocation and local removal. If revocation is unconfirmed, still remove the local sign-in, exit 1 and explain on standard error that only local sign-out is certain. Direct the person to sign out the device at `<origin>/account/devices?scope=registry` for a registry or `<origin>/account/devices` for a Space.
- For a Space absent from this home and without a credential, refuse. Name the host [[cli-22](#cli-22)], explain that the Space is unlisted here and suggest checking the address and `SPEX_HOME`. Signing out registers no Space.

#### cli-12

When `spex whoami [--registry <url> | --space <url>]` runs, the CLI shall print, without secrets, one line for the selected registry account [[environments-38](environments.md#environments-38)] — the environment's registry without a flag, or the explicitly named registry — or, with `--space`, that Space account alone [[storage-2](storage.md#storage-2)], each its kind, its name as [[cli-22](#cli-22)] names it and `@<login>` or `signed out`, reading registry identity from its account API and Space identity from its home entry, and refusing both flags together ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

```text
$ spex whoami
Registry  Spex Space  @me

$ spex whoami --space https://team.example
Space     Team Space  @me
```

### Compatibility

#### cli-25

When a command requires an input of an incompatible format, other than for offline migration [[cli-24](#cli-24)] or the conversion an explicit update makes [[cli-5](#cli-5)], the CLI shall refuse before changing the environment and give recovery guidance for each offending file or requested package [[environments-80](environments.md#environments-80)] ([DR-266](../decisions/266-spec-package-format-3.md)):

| Encountered | Recovery guidance |
| --- | --- |
| format 1 `spex.yaml` | review `main` in the chosen format 3 release of each package, make the applicable edits [[cli-13](#cli-13)], set request `format: 2` and run `spex update` |
| format 1 in either file of an environment that an explicit `update` converts | run `spex update`, with no review [[cli-5](#cli-5)] |
| `select` remaining in format 2 requests | review just the packages with `select`, make the applicable edits [[cli-13](#cli-13)] and run `spex update` |
| format 1 `spex.lock` of any other environment, encountered by a command other than explicit `update`, including with format 2 requests | review and upgrade `spex.yaml`, then explicitly run `spex update`, preserving the old lock until resolution succeeds [[cli-5](#cli-5)] |
| format 2 folder used by a path request, `export` or `publish` (including preview) | name the folder, convert to a new destination with `spex migrate` [[cli-24](#cli-24)], review the copy, then replace the old folder with it or change a path request to the new folder. Use a new version before republishing. |
| format 2 Git source | switch to a revision containing a format 3 release |
| incompatible exact registry version or only incompatible matches for a range or default | name the package, versions and formats and require a compatible published release. Include this guidance alongside any version conflicts from other branches [[environments-5](environments.md#environments-5)] |

### Output

#### cli-22

Where a package command names a registry or a Space in what it prints, the CLI shall name a registry by the display name its descriptor gives [[environments-39](environments.md#environments-39)], never by a Space entry of the home at its origin, and a Space by the display name its home entry holds [[storage-2](storage.md#storage-2)], each by its origin's host where no display name is known ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### cli-30

When a command name or top-level option is unknown, the CLI shall exit `1` with one suggestion on standard error, without executing a correction, writing files, contacting a registry or printing to standard output:

- for `version` or `-v`, suggest `spex --version` [[cli-21](#cli-21)];
- for a command, ignore case and prefer an exact full name, then a unique full name one insertion, deletion, substitution or adjacent swap away;
- for a word after `guard` that names no command under it, name both words and suggest among the commands under `guard` by the same rule, with both words, or else point to `spex guard --help`;
- otherwise point to `spex --help` [[cli-21](#cli-21)].

#### cli-13

When a package command ends, the CLI shall exit `0` only on its success, `1` on a refusal or failure with the cause on standard error, and `130` on an interrupt, printing no token or code of an app token at any time:

- An interrupted install or publish leaves the last files standing [[environments-7](environments.md#environments-7)], the interrupt promising no rollback of an upload the registry already took.
- A cause is one phrase in the usage's words, never a runtime's or a library's own text, naming the registry or Space as [[cli-22](#cli-22)] does and a file by its name, and ends in what to do where there is something to do ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
- Give the specific correction for a leading `@` or project-root source [[cli-2](#cli-2)], removal of a dependency [[cli-3](#cli-3)] or a package name given to update [[cli-5](#cli-5)]. These refusals need no registry request.
- For a YAML syntax error in `spex.yaml`, `spex.lock`, `meta.yaml` or the front matter of `SKILL.md`, report one problem with the file, line and column. Count from the first line of the file, including the opening `---` in a skill. Identify a repeated key by name where it is a simple field or package name. For an unclosed quote, `{` or `[`, name the missing closer and locate its opening, including nested collections and errors detected at a later valid field or the end of the file. For other unfinished last lines, point to the end of their content.
- Distinguish a failure to read `spex.yaml` from invalid fields in a parsed file. Show what to write for missing fields, quoted `format: "2"`, empty `packages:`, a trailing slash on the registry address or an invalid language tag [[environments-2](environments.md#environments-2)].
- Give each release problem one remedy. Keep a specific correction in place of generic repair advice, including on path requests. A newer release format calls for updating Spex, without editing the manifest.
- For export and publication, name the affected manifest or translation and how to correct it [[environments-1](environments.md#environments-1)]. Show a full version for a missing or incomplete one and reserve migration advice for format 2 [[cli-25](#cli-25)].
- When a release names another package, identify the folder and both package names [[environments-74](environments.md#environments-74)]. For `publish`, if the manifest's name selects a sibling declaring the same package in format 2, advise reviewing the format 3 copy, replacing that sibling with it and republishing at a new version [[cli-9](#cli-9)] [[cli-24](#cli-24)]. Otherwise name the fields to fix in `meta.yaml`. To keep the manifest identity, show the move to its matching default folder or the request key change for a path source. Offer the alternative only when it would select this release without displacing another folder or request. Retain an explicit registry in the suggested preview [[cli-9](#cli-9)] [[cli-23](#cli-23)].
- For a registry requirement that fails on its own, including a direct request also constrained by a dependency [[environments-5](environments.md#environments-5)], name the package, registry and requirement, distinguishing an argument to `add`, a request in `spex.yaml` and a dependency of a named package. Distinguish a missing exact version, an unmatched range, prereleases alone, yanked matches and suppression.
- Show available versions newest first, excluding suppressed and incompatible releases. For a direct request give an exact add or a correction to `spex.yaml` where possible, marking a yanked choice explicitly. Propose the pin only if resolving once with that correction succeeds, even for a single request [[environments-5](environments.md#environments-5)]. Otherwise advise choosing a compatible version and mention other requests only when present. For a dependency direct the reader to the requiring package.
- For a missing version or unmatched range, try active pins in the requested major and minor first, including prereleases of that line. Next try the closest stable minor in the same major, then other prereleases in that major. Break ties newest first. Before suggesting a different major, try every such candidate with the other requests unchanged. Across majors prefer the newest stable release. Identify a prerelease or change of major explicitly. These suggestions do not change range matching [[environments-4](environments.md#environments-4)].
- On successful fallback after a dependency index returns `404 not_found` [[environments-5](environments.md#environments-5)], warn once per skipped higher release, naming its package and version, the dependency, its requirement and the registry. For an indirect dependency also name the intervening release that requires it. Say the dependency may be missing or private and offer sign-in when signed out. Keep the successful exit status.
- For a version move, name the package and both known versions. Say `Downgraded` for a decrease in semantic version precedence [[environments-4](environments.md#environments-4)]. Put a known yank of the replaced release on the move itself. Keep warnings about selected releases distinct.
- If a selected dependency requirement excludes the previous version [[environments-5](environments.md#environments-5)], name the requiring package and requirement. When add or remove moves another package without a known yank or excluding requirement, explain that the command resolved all requests again.
- Name the package and version in a yank warning and include the publisher's reason when available [[environments-12](environments.md#environments-12)], cleaning it as a search description [[cli-7](#cli-7)]. When a range matches only yanked releases, also show available active versions. Prefer an active release for a saved range's correction. A notice or refusal can use the named release's version record for its reason. Failure to obtain a reason changes neither selection nor outcome.
- For an unavailable locked version or a disagreement with `spex.lock`, name the package and locked version where present. For a missing or inconsistent dependency [[environments-7](environments.md#environments-7)], give the requiring release, requirement and missing entry or conflicting value. For a file, identify which inventory lacks it or label each side's digest or executable flag. For a version disagreement with `meta.yaml` give its version. Recommend restoring `spex.lock` from Git or running `spex update` [[cli-5](#cli-5)].
- When the version record matches the lock but the registry serves different bytes, identify the file or archive and the disagreement with the record and suggest retrying [[environments-12](environments.md#environments-12)].
- Group conflicting requirements [[environments-5](environments.md#environments-5)] once per package. Give the direct request and its source when present. For identical requirements from multiple releases of one package, list the distinct versions together and state the requirement once. Distinguish a bare add's inferred range from a supplied argument. Trace indirect requirements, including a missing dependency, back to the requesting release. Identify the initiating add and direct the reader to a request they can change, a local package's `meta.yaml` or the publisher of a release with internally conflicting dependencies.
- For an invalid version or scalar request, show the package and the valid form [[environments-2](environments.md#environments-2)].
- For a placement conflict [[environments-6](environments.md#environments-6)], name the skill and each providing package and path, and explain how to give the paths distinct names under `alias` in `spex.yaml`. Identify any mappings to the colliding name and suggest changing those aliases first. For an alias outside `main`, name the package and key, list eligible paths and offer removal of the alias.

| Case | Cause |
| --- | --- |
| a write denied while changing, installing or placing packages | `cannot write <file or folder> — make the folder writable, then retry`, naming the destination, one in the Spex home as `the Spex home`, omitting temporary paths and calling for review of any input left unrestored. For `EPERM` advise closing programs using that destination by name and checking write access before retrying |
| a file, a link to one or a link to itself prevents creating an agent's skills folder, a broken link prevents creating `specs/packages` [[environments-97](environments.md#environments-97)], or any of these prevents reaching the work tree's `info/exclude` [[environments-8](environments.md#environments-8)] | `cannot write <destination> because <obstacle> is a file — move <obstacle> aside, then retry`, or `links to a file — point <obstacle> to a folder or move it aside`, or `is a broken link — repair <obstacle> or move it aside`, a link to itself being broken, with both paths from the project, an agent folder's named as its links resolve, and any input left unrestored |
| a file or a link stands at `.spex`, where the installed tree goes [[environments-26](environments.md#environments-26)] [[environments-99](environments.md#environments-99)] | for a file, `.spex is a file — move .spex aside, then retry`; for a link, `.spex is a link — replace .spex with a folder or remove it, then retry`, each identifying any input left unrestored |
| anything but a file stands where a command needs one, a lock among them [[environments-99](environments.md#environments-99)] [[storage-73](storage.md#storage-73)] | `<path> is <what stands there> — move <path> aside, then retry`, saying `a folder`, `a link`, `a link to a folder`, `a link to itself` or `neither a file nor a folder`, with the path from the project, or `home.yaml` by its full path, and any input left unrestored |
| a file or folder a placement of specs reads [[environments-67](environments.md#environments-67)] or a Git file that leads to the work tree's `info/exclude` [[environments-107](environments.md#environments-107)] cannot be read | `<path> cannot be read — make <path> readable, then retry`, with the path from the project and any input left unrestored |
| a busy installed tree [[environments-7](environments.md#environments-7)] | `.spex/packages is busy — wait for the other writer to finish, then retry`, calling for review of any input left unrestored |
| a file whose lock another process keeps [[storage-69](storage.md#storage-69)] | `<file> is busy — wait for the other writer to finish, then retry`, calling for review of any input left unrestored; for `home.yaml`, naming the command to run again |
| a Space sign-in that could not be recorded and whose issued pair could not be taken back [[cli-29](#cli-29)] | why it could not be recorded, then that the new sign-in is still on this computer and why, with the `spex login --space <origin> --force` that replaces it and, where it displaced a sign-in, `<origin>/account/devices` to sign out that one's device |
| a Space sign-in that could not be recorded and whose issued pair was taken back without a confirmed revocation [[cli-29](#cli-29)] | why it could not be recorded, then that `<Space>` did not confirm revoking the new sign-in and `<origin>/account/devices` to sign out its device |
| an install overtaken during replacement or placement [[environments-7](environments.md#environments-7)] | `<file or folder> changed meanwhile — retry`, naming the affected destination, never a staging path |
| an exported folder changed during its refresh [[cli-23](#cli-23)] | `<file or folder> changed meanwhile — retry`, naming the changed path in that folder |
| the registry lists no directly requested `<org>/<pkg>` to a device signed out there | `<org>/<pkg>: not at <registry>, or private — spex login, then retry` |
| the registry lists no directly requested `<org>/<pkg>` to the account signed in there | `<org>/<pkg>: not at <registry>, or not shared with @<login> — check the name, or ask its owner` |
| no solution after a dependency index returns `404 not_found` [[environments-5](environments.md#environments-5)] | name the missing or hidden dependency, each requiring release and requirement, and direct the reader to that package or its folder manifest. Offer sign-in when signed out. For a bare add [[cli-2](#cli-2)], show `spex add <org>/<pkg>@<version>` for the highest stable format 3 version of the requested package that passes the pin check above with the other requests unchanged, excluding yanked and suppressed releases. Omit the command if none qualifies |
| a dependency index returns `403 forbidden` [[environments-5](environments.md#environments-5)] | report denied access at the registry, name the dependency, each requiring release and requirement, and advise checking access. Offer no alternative version |
| the registry answers `404` for a locked version [[environments-89](environments.md#environments-89)] | check that registry's package index with a two-second limit. If the index lacks the version, name it and give the lock recovery. If it lists the version, advise checking access before retrying. On a refused index use the package read guidance |
| the registry refuses the account a direct read of `<org>/<pkg>` (403 `forbidden`) | `<org>/<pkg>: not shared with @<login> at <registry> — ask its owner` |
| the registry refuses publication to `<org>` (`403 forbidden` or unclaimed org `404 not_found`) | `<org> is not yours at <registry> — claim it at <origin>/account/orgs?scope=registry` |
| the registry rejects the sign-in (`401` or `403 reauth_required`) | `sign-in expired at <registry> — spex login`, with `--registry <origin>` for publication [[cli-9](#cli-9)] |
| a suppressed version record [[environments-12](environments.md#environments-12)] or `410 suppressed` [[environments-89](environments.md#environments-89)] | `<org>/<pkg>@<version> is suppressed at <registry> — choose another release` |
| `409 version_exists` | `<org>/<pkg>@<version> already exists at <registry> — raise version in <selected folder>/meta.yaml` [[cli-9](#cli-9)] |
| `413 payload_too_large` | `<org>/<pkg> exceeds the archive limit at <registry> — reduce the release size`, inserting ` of <n> bytes` after `limit` when the registry reports `the archive exceeds <n> bytes` [[environments-89](environments.md#environments-89)] |
| `422 invalid_artifact` | `<registry> refused <org>/<pkg> — fix the reported issues`, listing each issue's code, message and path when supplied [[environments-89](environments.md#environments-89)] |
| `429 rate_limited` or any account HTTP 429 [[git-host-31](git-host.md#git-host-31)] | `too many requests to <registry> — retry later` |
| `500 internal_error`, `502 provider_unavailable` or an account server failure [[git-host-31](git-host.md#git-host-31)] | `<registry> could not complete the request (HTTP <status>) — retry later` |
| malformed reply, unexpected status or mismatched error code [[environments-89](environments.md#environments-89)], including during sign-in or account lookup [[git-host-31](git-host.md#git-host-31)] | `invalid response from <registry> (HTTP <status>) — check the registry and Spex versions`. For Space sign-in, name the Space and say `check the Space and Spex versions` |
| the registry cannot be reached | `<registry> could not be reached — check the connection, then retry` |
| format 1 `spex.yaml` | `spex.yaml uses format 1`, the review steps below, then set `format: 2` and run `spex update` [[cli-25](#cli-25)] |
| format 1 `spex.lock` outside explicit update | `spex.lock uses format 1 — review spex.yaml for format 2, then spex update` [[cli-25](#cli-25)] |
| format 1 `spex.yaml` that `spex update` converts [[cli-5](#cli-5)] | `spex.yaml uses format 1 and requests no package — run spex update` [[cli-25](#cli-25)] |
| format 1 `spex.lock` that `spex update` converts [[cli-5](#cli-5)], beside format 2 requests | `spex.lock uses format 1 and holds no package — run spex update` [[cli-25](#cli-25)] |
| `select` in format 2 requests | `spex.yaml still uses select`, the review steps below, then run `spex update` [[cli-25](#cli-25)] |
| path, export or publication folder in format 2 | `<folder> uses format 2 — spex migrate <folder> <new-folder>, review the copy, then replace the old folder or change its request path. Republish at a new version.` [[cli-25](#cli-25)] |
| Git release in format 2 | `<org>/<pkg> at <rev> uses format 2 — choose a Git revision with a format 3 release` [[cli-25](#cli-25)] |
| incompatible exact version or only incompatible registry matches | `<org>/<pkg>: incompatible releases <versions and formats> — choose a published format 3 release` [[cli-25](#cli-25)] |
| the migration source does not exist | `<source> does not exist — check the source path` [[cli-24](#cli-24)] |
| the migration source is already format 3 | `<source> is already format 3 — nothing to migrate` [[cli-24](#cli-24)] |
| the migration source uses format 1 | `<source> uses format 1 — pass a format 2 release folder` [[cli-24](#cli-24)] |
| the migration source is a link | `<source> is a link — pass the real format 2 release folder` [[cli-24](#cli-24)] |
| the migration source is a file | `<source> is not a folder — pass a format 2 release folder` [[cli-24](#cli-24)] |
| the migration destination exists | `<destination> already exists — choose a new destination` [[cli-24](#cli-24)] |
| `spex.yaml` is of a format newer than this Spex reads | `spex.yaml is from a newer Spex — update Spex` |
| `spex.lock` is of a format newer than this Spex reads | `spex.lock is from a newer Spex — update Spex` |
| `spex.yaml` is a non-file during discovery [[cli-1](#cli-1)] | `spex.yaml in <folder> is not a file — remove or rename it, then retry` |
| the command cannot read a required `spex.yaml` or `spex.lock` from disk | `cannot read <file> — check that it is a file and you have permission to read it`, naming the file alone. This also stops explicit update [[cli-5](#cli-5)] |
| `spex.lock` can be read but its contents are malformed | `spex.lock cannot be read: <cause> — spex update rewrites it` |
| `spex.lock` names a package's registry by no address | `<org>/<pkg>: spex.lock names no registry address for it — spex update writes spex.lock again` |
| a folder package's folder is missing | `<org>/<pkg>: no folder at <path> — fix its path in spex.yaml, or spex remove <org>/<pkg>` |
| a requested folder exists without its manifest | `<org>/<pkg>: <path> has no meta.yaml, so it is no package — fix its path in spex.yaml, or spex remove <org>/<pkg>` |

- For request review [[cli-25](#cli-25)], link to `docs/upgrading.md#spec-package-format-3`. Name each affected package and direct the user to review `main` in its `meta.yaml` before updating [[environments-80](environments.md#environments-80)].
  - Link to the registry package page as in [[cli-9](#cli-9)] to choose a format 3 version. For an invalid registry setting, ask for its correction without linking elsewhere. For Git, identify the revision and any subfolder and ask for a revision containing a format 3 release.
  - For a local folder, show how to run `spex migrate` from the project root with its path and a new destination [[cli-24](#cli-24)] if the folder still uses format 2, then ask for review of the copy and a change of request path.
  - Only for a request with `select`, ask the user to compare the selection with `main` before removing `select`. Ask for alias key changes only for keys that need conversion.
- For an invalid alias key in `spex.yaml`, name the package, key and permitted public paths [[environments-2](environments.md#environments-2)].

## Internal Behavior

#### cli-14

The published `@sublang/spex` package shall export the package-manager library — the format, requests and lock, resolution, the store and installs, offline release migration [[environments-79](environments.md#environments-79)], placement, the registry client and stand-in registry, publishing, the sign-in client with its credential store and the home's instance entries — as its own modules, for the executable and consumers of the published package ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- The library depends on no agent SDK and on no Cligent, Playbook or compiler package.
- The environment module exposes the busy error [[environments-7](environments.md#environments-7)] alongside installation and placement. The CLI's helpers for cached versions, yank notices and inventory comparisons stay internal.
- Beside the library, its exports keep the scaffold's files resolvable by name, as `@sublang/spex/scaffold/<path>`.
- The CLI prepares no playbook artifact to run on an engine, which the app does at its installs and uses [[environments-7](environments.md#environments-7)].

## Verification

#### cli-15

When the packed CLI, installed into a scratch prefix from `npm pack`, runs with a scratch home against the library's stand-in registry in a scratch Git working folder holding a scaffolded `specs/`, with no core running, the integration suite shall assert:

- `spex --help` prints the usage as [[cli-21](#cli-21)] writes it, every command's `--help`, including `export`, `migrate`, `guard bundle`, `guard read` and `guard tools`, prints that command's lines and options, with `--full` in the help for `approve` and `SPEX_REPORT=all` in that for `verify`, `spex guard` alone prints the lines of the commands under it, and `spex --version` and `spex -V` print the installed version, each exiting `0` and writing nothing [[cli-21](#cli-21)].
- Check one suggestion on standard error for `instal`, `serach`, `ADD`, `version`, `-v` and `guard bundel`, and help for ambiguous or unrelated inputs, `guard bogus` pointing to `spex guard --help`. Each exits `1` with empty standard output, no registry call and no writes [[cli-30](#cli-30)].
- Check the project root and a leading `@` on add [[cli-2](#cli-2)], a dependency on remove and rm with one or several direct requests, a transitive parent and a stale lock [[cli-3](#cli-3)], and a named update [[cli-5](#cli-5)]. Check each refusal exits 1 with only standard error, no writes or registry calls [[cli-13](#cli-13)]. Follow the corrections and check the resulting requests and lock.
- `spex add --help` explains how to refresh skill copies after a folder edit [[cli-21](#cli-21)]. Edit a skill added with `--path`. Check that `spex list` shows its placements [[cli-6](#cli-6)] and that `spex install` refreshes the copies under `.spex/`, `.agents/` and `.claude/` without changing the lock [[cli-4](#cli-4)].
- `spex add demo/tool@^1.0.0` and `spex add demo/other` from the stand-in registry write format 2 requests and locks, the requirement given and `^` at the newest eligible readable format 3 non-prerelease version, skipping a newer legacy version, then resolve, install under `.spex/packages/` and place, with `.spex/.gitignore` ignoring everything and `.gitattributes` pinning `spex.yaml`, `spex.lock` and `specs/packages/*.md` to LF, and each refusal of the list writes nothing [[cli-2](#cli-2)]. `spex add demo/spec`, a package providing a spec citing `demo/other` and `demo/absent` by address, prints its spec placed at `specs/packages/spec.md` with the one link to `demo/other` relative and `1 link waits for demo/absent — spex add demo/absent` [[cli-2](#cli-2)].
- Check the language beside the placed path on add [[cli-2](#cli-2)], install [[cli-4](#cli-4)], update without a version change [[cli-5](#cli-5)] and read-only list [[cli-6](#cli-6)]. Compare the bytes with the chosen text for a case-insensitive match, partial tags in both directions, a matching original and no preference. Check the fallback and available tags only on a miss, including add and update with the original already in place, and no language claim for an edited, blocked or unplaced spec. With two originals already in place, check that add warns only for the named package and update warns for both.
- Add a spec before scaffolding [[cli-2](#cli-2)]. Follow the scaffold and install steps. After scaffold, after deleting the placed copy and in a fresh clone, check that list reports the pending spec and how to place it without writing [[cli-6](#cli-6)]. Distinguish a package already installed with its spec awaiting placement from a package yet to be installed in the clone, both in the package row and in the closing advice [[cli-6](#cli-6)]. Check that install places the copy [[cli-4](#cli-4)].
- On install [[cli-4](#cli-4)] and list [[cli-6](#cli-6)], compare links waiting for an absent package and for a locked dependency blocked by another provider. Check the path, provider and remedy, follow the advice and verify the relative link. Block placement with a file at `specs/packages` on add [[cli-2](#cli-2)], install and list. Check the file is named and preserved, move it aside and verify placement.
- Give a locked folder package a newer or quoted format. At install [[cli-4](#cli-4)], update [[cli-5](#cli-5)] and list [[cli-6](#cli-6)], check one remedy per problem and unchanged files [[cli-13](#cli-13)].
- Remove a locked folder package's directory or manifest. Check the path and both remedies on list [[cli-6](#cli-6)] and install [[cli-4](#cli-4)] [[cli-13](#cli-13)]. Change the requested path and check list with a stale lock and with no lock [[cli-6](#cli-6)].
- `spex list` heads with `Folder` and `Registry` naming the stand-in registry's display name, lists both requests under `Added`, each package under `Installed` with its version, `from the registry` and `installed`, `demo/spec` with `spec in specs/packages/spec.md (original)` and its waiting line, then `spec edited in specs/ — left as yours` after a hand edit, each placed skill under `Skills for agents` with its folders, a stale lock last with what changed and `spex update`, the committed files alone last with `Not installed yet — spex install`, and, in a folder holding neither file, prints `No packages in <folder> yet — spex add <org>/<pkg>` alone [[cli-6](#cli-6)].
- `spex search tool` leaves the query unchanged, sends no limit and lists only the returned matches with readable format 3 versions newest first. It omits legacy entries in a mixed index and succeeds with no matches when only the twenty-first match is compatible [[cli-7](#cli-7)].
- Search descriptions containing terminal escapes, a bell, tabs and line breaks followed by another package name. Assert one line per package with no controls in the description, the ordinary Unicode text and spacing preserved, and the query unchanged [[cli-7](#cli-7)].
- In a second clone of the committed `spex.yaml`, `spex.lock`, placed spec and `.gitattributes`, made by a Git converting line endings, each of the four checked out with LF, `spex install` resolves nothing, reads the committed copy as the package's, rewrites nothing in `specs/` and yields byte-identical `.spex/packages/` and skills with a format 3 install record, and a second `spex install` with unchanged inputs and matching placements rewrites no environment or placement file [[cli-4](#cli-4)]. With `spex.yaml` alone beside a `.gitattributes` line of the reader's, it resolves first, appends the three LF rules beneath that line and places no spec where `specs/` is missing, naming `spex scaffold`. With neither, it is refused naming `spex add` [[cli-4](#cli-4)].
- A lock recording the app's built-in package at a checksum no registry serves installs the rest and marks the built-in `built in`, and `spex list` reads it `built in` and `not installed` [[cli-4](#cli-4)] [[cli-6](#cli-6)].
- Installing with `packages: {}` writes the lock, install record and LF rules [[cli-4](#cli-4)]. After adding then removing the last package [[cli-3](#cli-3)], check those records again. A repeat install rewrites nothing [[cli-4](#cli-4)].
- Once the registry publishes `demo/tool` 1.1.0, `spex update` moves the lock and prints both versions, and prints that nothing moved when run again [[cli-5](#cli-5)]. Check that a lock repair is reported separately and that a change to another package or a skill repair does not list an untouched spec [[cli-5](#cli-5)].
- With existing requests and no lock, check update reports newly locked packages as `Locked` and preserves the request bytes [[cli-5](#cli-5)]. Compare install on the same inputs [[cli-4](#cli-4)].
- Change the public skills of a folder package without changing its version. Check that update names each placement and removal with only the affected agent folders and reports no changes on repetition [[cli-5](#cli-5)].
- After a hand edit to a placed spec, check that install leaves the copy alone and reports no waiting version until it changes [[cli-4](#cli-4)]. Re-add a registry package [[cli-2](#cli-2)] and update registry and folder packages [[cli-5](#cli-5)]. Check the waiting version, path and adoption steps on those commands, list [[cli-6](#cli-6)] and install. Follow the steps and verify the new copy and the saved edits. Check the warning if another package would take the path.
- At unchanged locked versions, adding a dependency directly and changing an exact requirement to a caret, including a prerelease, print the new requests and update both files [[cli-2](#cli-2)]. Removing a request absent from the lock or still needed by another package names the request removed from `spex.yaml` and any remaining requirer [[cli-3](#cli-3)].
- Add a range and then request another build of the selected version exactly. Check the saved request, unchanged selection and explanation of both builds [[cli-2](#cli-2)].
- When a bare add replaces `^1.0.0` with `^2.0.0` for the newest eligible release, it reports both saved requirements separately from the change in installed version from `1.1.0` to `2.0.0` [[cli-2](#cli-2)].
- Re-add folder and registry packages and check that the saved aliases and placed names survive [[cli-2](#cli-2)].
- Repeating an add with matching files prints `Nothing changed.` and rewrites nothing. Check a lock refresh, a missing installed file, a missing agent copy and a deleted dependency spec. Repeat add names each repair [[cli-2](#cli-2)].
- Delete one skill folder and then only its `SKILL.md`. Check read-only list names the missing destination and remedy alongside the remaining copy [[cli-6](#cli-6)]. Verify the files and the exact destinations reported on install, including specs written after scaffold or deletion. A repeat claims no placements. Repair one installed package beside a matching one and check their separate statuses [[cli-4](#cli-4)].
- `spex remove demo/other` drops the request, the files and the placement and prints the loss, a name not requested refused, and `spex remove sublang/playbooks`, in the folder whose lock records the built-in package, drops its request and prints the loss as for any other [[cli-3](#cli-3)].
- Run both `remove` and `rm` without a request file and with malformed, versioned and unrequested names. Check the typed command, distinct recovery advice and no writes or registry calls [[cli-3](#cli-3)] [[cli-13](#cli-13)].
- Root discovery skips an ineligible manifest and accepts an eligible ancestor, including project folders beneath the user's home. Without an eligible manifest it defaults to the Git top level or the current folder and refuses an ineligible fallback before writing package files [[cli-1](#cli-1)].
- From a child with a directory named `spex.yaml` and from below it, try list, registry and path add, search and default account lookup. Check the refusal names the child and remedy, contacts no registry and leaves both projects unchanged. Replace the directory with a file and check that adds affect only the child. Where supported, distinguish a link to a file from a dangling link [[cli-1](#cli-1)] [[cli-13](#cli-13)].

#### cli-16

When the packed CLI runs `publish` in a scratch environment with stand-in registry fixtures, the integration suite shall verify publication and its preflight:

- A preview and upload with `--registry` use the override's registry account and origin even with a different registry in `spex.yaml`, which stays byte-identical. Without the flag, the CLI uses the configured registry or the public origin for a format 2 request file with `space` and no `registry`. An invalid override is refused before a registry request [[cli-9](#cli-9)].
- `--dry-run` prints the registry's own display name [[cli-22](#cli-22)], each captured file's path and size, the count and total bytes. Check both sign-in states, the upload-only checks and that a release without dependencies or build metadata prompts no package lookup or upload even when the version exists [[cli-9](#cli-9)].
- Preview and upload a manifest or skill with a non-core YAML tag and a manifest with an overlong version. Check the file and rule, no registry request and success after correction [[cli-9](#cli-9)].
- With publishing rights, preview and upload a second build of equal precedence. Check that the warning names the first. Contrast a missing dependency, a dependency without a matching version, a failed index check and a usable dependency. Check publication still succeeds and an unsigned preview reads no index [[cli-9](#cli-9)].
- Change only the manifest name of a spec package with an original language. Check that named and inferred previews and uploads identify both packages without layout errors, project writes or registry requests. Correct the name and preview again [[cli-9](#cli-9)] [[cli-13](#cli-13)].
- Give `meta.yaml` a description containing invalid UTF-8. Both preview and publication name the file and encoding without a registry request or a project edit. Saving the manifest as UTF-8 allows both to succeed [[cli-9](#cli-9)].
- An unsigned dry run reports unchecked rights, an authorized signed-in preview succeeds, an omitted org or empty list refuses with the claim page, an unavailable authorization answer refuses as unable to check, and permission lost after preview refuses the upload [[cli-9](#cli-9)].
- A publish lands the release there and prints its page, including with no name and one package under `spex-packages/` [[cli-9](#cli-9)].
- Preview without a name beside an empty folder and with only a path request. Follow the named preview hint. Refuse a versioned name and folder arguments without writes or registry requests. Check the manifest, version, path precedence and registry in the advice [[cli-9](#cli-9)].
- Repeat an upload from a requested folder. Check the refusal points to its manifest, raise the version there, preview and publish again [[cli-9](#cli-9)] [[cli-13](#cli-13)].
- While the registry answers the org check, change the org or package name in `meta.yaml`. Check that both identities are reported without layout errors or upload [[cli-9](#cli-9)].
- While the registry answers the org check, raise the version in `meta.yaml`. Check that the line printed and the upload both name the raised version [[cli-9](#cli-9)].
- Redirect a requested folder into `.spex/` and check preview refuses before upload and points to an authored folder [[cli-9](#cli-9)].
- Contrast a missing default folder with a missing requested path before and after export. Check named and inferred publication, then follow the path repair and removal advice [[cli-9](#cli-9)].
- For mismatched identities, follow a move to the matching default folder and a path request key change through preview. Check that the preview keeps an explicit registry and that an occupied destination or conflicting request gets no unusable move or rename advice [[cli-13](#cli-13)].
- Migrate to a sibling under `spex-packages/`. Check bare preview lists both folders, the original needs migration and the copy prompts review and replacement without identity edits [[cli-13](#cli-13)]. Verify path request precedence and a successful preview after replacement [[cli-9](#cli-9)].
- No folder, a mismatched manifest name, a missing description or license, a format 2 release with migration guidance, several packages with no name and a signed-out upload each refuse without publishing [[cli-9](#cli-9)].

#### cli-17

When the packed CLI installed into a scratch prefix runs `login`, `whoami` and `logout` against a scoped service fixture at one origin, the integration suite shall verify the two accounts independently:

- Check registry login by default, explicit Space login recording the reported Git address and preserving the other grant, mutually exclusive target flags refused, an existing credential reported unless forced and no Space registration from registry login [[cli-10](#cli-10)].
- Run all three default account commands below a format 1 project with and without package requests. Check that the nearest registry is used and the project and Space account stay unchanged [[cli-1](#cli-1)] [[cli-10](#cli-10)] [[cli-11](#cli-11)] [[cli-12](#cli-12)].
- Deny and expire codes at an explicit registry and Space different from the project's default registry. Check the retry's purpose and origin, including a forced retry with a prior grant, and the unchanged account state [[cli-10](#cli-10)].
- Compare a dropped connection, unexpected HTTP replies including a static server's HTML 501 and temporary server or rate limit failures with HTML or empty bodies during sign-in and account lookup. Check recovery after a temporary polling failure, the cause and remedy [[cli-13](#cli-13)], status when available and preservation of an existing sign-in [[cli-10](#cli-10)] [[cli-12](#cli-12)].
- Compare confirmed logout with a dropped request, a refusal and an unexpected success status. Check local removal, the other account, exit status and the device link for each purpose when revocation is unconfirmed [[cli-11](#cli-11)].
- Check `whoami` prints the registry account by default or the selected account alone with a flag, each by display name with `@<login>` or `signed out`, marking the default Space on its explicit report, without secrets [[cli-12](#cli-12)] [[cli-22](#cli-22)]. Check that registry logout preserves the Space credential and home entry [[cli-11](#cli-11)].
- Compare logout in a fresh home and after signing out. Check the refusal and remedy only for an unlisted Space, successful repeat logout for both purposes and successful local sign-out of a listed Space whose signed-in home entry has no stored pair, without a revoke request [[cli-11](#cli-11)]. Store a pair for a Space listed as signed out and for an unlisted one, and check that logout removes it, reports whether its revocation was confirmed and leaves `home.yaml` as it was [[cli-11](#cli-11)]. Check the signed-out reports [[cli-12](#cli-12)] against the registry descriptor, unlisted host and recorded Space name [[cli-22](#cli-22)].

#### cli-8

When a forced Space login signs in against an HTTP fixture and then fails to record the account, the integration suite shall verify, with the issued pair left as it was, replaced or removed meanwhile, that the prior pair is restored and the issued pair's revocation asked only where it was left as it was, and that the replacement or the removal otherwise stands with no revocation asked [[cli-29](#cli-29)]; where another process keeps the credential file's lock, that the issued pair stands with no revocation asked [[cli-29](#cli-29)]; that the refusal then, and where the revocation is not confirmed, gives why the account was not recorded, what was left and what to do about it [[cli-13](#cli-13)]; and where another process keeps `home.yaml`'s lock, that login and a logout each name the busy file and the command to run again [[cli-13](#cli-13)]; and where a login records its account while a logout revokes that login's pair, that the entry is marked signed out [[cli-11](#cli-11)].

#### cli-18

When the packed CLI runs the outcome matrix against the stand-in registry, the integration suite shall verify exit codes `0` for success, `1` for refusal or failure and `130` for interruption, with no token in any output [[cli-13](#cli-13)]:

- Exercise each case in the causes table and check its phrase on standard error, including private reads signed out and signed in at `add`, `install` and `update`, and an invalid publication with several reported issues.
- Give `^0.1.0` a patch and a newer minor and `^0.0.3` a newer patch. Check update takes only the permitted patch, reads each index once and explains both limits even when nothing moves [[cli-5](#cli-5)]. Check list gives the same advice, retaining the limit and installed status when the index fails [[cli-6](#cli-6)]. Both commands leave the request alone. Follow the bare add and check the new requirement and lock skip yanked, suppressed, incompatible and prerelease versions [[cli-2](#cli-2)].
- Move a Git branch with a version and dependency change, then at the same version. Check that update names both commits each time, both versions when known and the dependency move separately. Compare the lock and placed files and repeat without a move [[cli-5](#cli-5)].
- Check the archive refusal with a registry-supplied byte limit and without one. A malformed `413` gets the protocol diagnosis with no inferred limit [[cli-13](#cli-13)].
- Break request YAML at list and search, lock YAML at list and manifest YAML at export, publish and migration. Check one located cause and the remedy, including a repeated key, bad indentation and unclosed single and double quotes, `{` and `[`, nested and followed by valid fields or the end of the file; check that each missing closer locates its opening, with no project changes or registry requests [[cli-13](#cli-13)].
- At list, distinguish an unreadable `spex.yaml` from an empty file, missing `format` or `packages`, quoted `"2"`, empty `packages:`, a scalar request, a trailing registry slash and `language: zh_CN`. Check local refusal without writes and follow each suggested edit [[cli-13](#cli-13)].
- Where permissions allow, deny reads of `spex.yaml` and then `spex.lock`. Check list, install, update and request edits name the blocked input and remedy without system errors, writes or registry requests. Restore access and retry [[cli-13](#cli-13)].
- Combine a missing version and an unknown field on export and publication preview. Check that each has its own remedy [[cli-13](#cli-13)].
- At publication preview, check the path and remedy for missing `meta.yaml`, absent, empty, null, quoted, old and newer formats, missing and incomplete versions and invalid or reused translation tags. Check the same field and tag guidance on export, no writes or registry requests on refusal and a successful corrected preview [[cli-13](#cli-13)].
- On export and publication preview, check the allowed paths for an invalid `main` entry and a plain version requirement for retired dependency `mode`. Check that neither refusal cites an internal record or changes the project [[cli-13](#cli-13)]. After correcting the requirement, check that a signed-in preview warns about the missing dependency and the warning clears when a matching release appears [[cli-9](#cli-9)].
- Refuse missing exact versions, unmatched ranges, prerelease-only and yanked-only choices, including bare adds [[cli-2](#cli-2)]. Check the source of each requirement, available versions, the recovery and unchanged files, including saved requests and dependencies [[cli-13](#cli-13)].
- With `1.2.0`, `2.0.0` and `2.1.0-rc.1` available, check that `~1.3.0` suggests `1.2.0`, `~2.1.0` the labeled prerelease and `^3.0.0` a labeled change of major to `2.0.0`. Follow the suggestions for added and saved requests. Make the preferred pin conflict with another request and check the next compatible pin in that major [[cli-13](#cli-13)].
- For a sole request, offer a release with an unsatisfiable dependency at the registry. Check that add and update list it without recommending a pin or mentioning other requests. Satisfy the dependency and follow the suggested pin [[cli-13](#cli-13)].
- Give the newest matching releases a dependency whose index returns `404 not_found` and `1.0.0` none. Check a successful `@^1.0.0` add and update with one warning per skipped release, including the missing or private explanation and sign-in advice when signed out. From an empty project, check bare add fails without writes, names the release and dependency and offers `@1.0.0` after skipping broken, incompatible, prerelease, yanked and suppressed alternatives. Follow that command, then repeat with another request that prevents the pin and with no eligible alternative. Check neither refusal offers a pin [[cli-2](#cli-2)] [[cli-13](#cli-13)].
- Return `403 forbidden` for the same dependency index with `1.0.0` available. Check range add, bare add and update each refuse with the denial, dependency, requiring release and requirement, without a fallback warning, suggested pin or project change [[cli-13](#cli-13)].
- For an add whose dependencies require conflicting majors of one package, check every requirer, the initiating add and advice for the requiring package. Repeat with a folder requirement and check the named manifest. Neither refusal changes project files [[cli-13](#cli-13)].
- Reach a missing dependency through another release and check the chain from the request. Reach one package through two siblings and request an incompatible version directly. Check both siblings, an explicit version versus an inferred caret, and identical requirements grouped without losing versions [[cli-13](#cli-13)].
- Fail a direct request alongside a dependent in both name orders. Check the same missing-version cause, no incompatible suggestion and a successful correction [[cli-13](#cli-13)]. With an unrelated request, follow the suggested pins for a missing version, prereleases alone and a yanked range. Check that an incompatible active alternative is listed without a pin.
- Yank a locked release. Check the warning and its reason on exact add, list, install and update, including a cached install with no requests [[cli-4](#cli-4)], a dependency downgrade [[cli-5](#cli-5)] and recovery from a range with only yanked matches [[cli-13](#cli-13)]. Fail the reason lookup on update and check both a downgrade and a refusal without the reason.
- Re-add a prerelease by bare name and check the move to an older stable release [[cli-2](#cli-2)]. On stale install [[cli-4](#cli-4)], add, remove [[cli-3](#cli-3)] and update [[cli-5](#cli-5)], check a replaced yank and its reason appear once with both versions [[cli-13](#cli-13)]. Add a package requiring `~1.1.0` beside one allowing `^1.0.0`. Check the move from 1.2.0 to 1.1.5 names only the excluding requirement and removing that package explains the return to 1.2.0.
- Change a locked version, digest, executable flag or file list with warm and empty stores. Check that list [[cli-6](#cli-6)] and a refused install [[cli-4](#cli-4)] identify the disagreement and recovery [[cli-13](#cli-13)], leave project files unchanged and that update repairs the lock [[cli-5](#cli-5)].
- With the manifests stored, remove a required lock entry, replace it with an incompatible version or omit or misidentify a parent in `required-by`. Check list marks the affected packages `not installed` and suggests no direct add for the missing dependency [[cli-6](#cli-6)] and install refuses before changing installed or placed files [[cli-4](#cli-4)]. Check both name the requirer, requirement, disagreement and recovery [[cli-13](#cli-13)] and that update repairs the lock [[cli-5](#cli-5)].
- Compare list and install with all files stored but no matching cached record, including a changed archive checksum and an omitted file. Check offline installation from a former copy and from a cached archive after a failed notice refresh [[cli-6](#cli-6)]. Check the advice when a listed version record is missing, and retry a bad file response successfully without editing the lock [[cli-13](#cli-13)].
- Check one conflict per package across candidate releases, including their versions and requirements. Check the parent of an unlisted or forbidden dependency for registry and folder sources, and the named correction for invalid versions and scalar requests. Verify unchanged project files on refusal [[cli-13](#cli-13)].
- Trigger skill collisions with and without aliases, including a playbook launcher colliding with its own package's skill, and an alias outside `main`. Check that each refusal explains the placement error and its remedy [[cli-13](#cli-13)], points to an existing colliding alias first and preserves the project. Correct the aliases and verify the resulting skill names.
- Try adding an installed package folder by its own and another name and through a link. Check refusal without a suggested add into `.spex/` or any project change [[cli-2](#cli-2)].
- Test a file, a link to one and a link to itself at `.claude`, and a broken link and a link to itself at `specs/packages`, separately. Check that add and install exit `1` naming the obstacle and repair [[cli-13](#cli-13)], list gives the repair without writing [[cli-6](#cli-6)], add restores earlier inputs or absence without losing concurrent edits [[cli-2](#cli-2)], and retry succeeds after moving the obstacle [[cli-4](#cli-4)]. A link to an agent folder that install can create gives no false warning [[cli-6](#cli-6)]. With a link leading out of the project at `.claude`, `.claude/skills` or `specs`, check that install succeeds naming the link and the repair [[cli-4](#cli-4)] and list names them too [[cli-6](#cli-6)].
- Put a file at `.spex`, then a link to a file, to a folder, to itself and to nothing. With and without an installed package, check that add, install, update and remove as applicable exit `1` with the cause and repair alone [[cli-13](#cli-13)], leave both inputs, the obstacle and what a link leads to as they were [[cli-2](#cli-2)] [[cli-3](#cli-3)], and that the remove succeeds once the obstacle is gone [[cli-3](#cli-3)].
- Put a folder in turn at `.spex/.gitignore`, `.spex/packages.lock`, `.spex/placed.json`, `.gitattributes`, `.git/info/exclude`, an agent folder's `.spex-exports.json`, `spex.yaml.lock` and `spex.lock.lock`, and a pipe at each but `.spex/packages.lock` and `spex.yaml.lock`. Put a link at those two, a link to a folder at `.spex/placed.json` and `.gitattributes`, one to a pipe at `.spex/placed.json`, a link to itself and one into a missing folder at `.gitattributes`, and one to a path under a file at `.git/info/exclude`. For each command that meets it, check exit `1` with the cause and repair alone [[cli-13](#cli-13)], what stands there kept and both inputs as they were [[cli-2](#cli-2)] [[cli-3](#cli-3)]. Move it aside and check that the first of those commands succeeds, an added skill placed in that agent folder too [[cli-2](#cli-2)]. With the folder and the pipe at `.spex-exports.json`, check that list answers [[cli-6](#cli-6)].
- Put a folder, a pipe, a link to each and a link to itself at `home.yaml`. For list and whoami, check exit `1` with the cause and repair alone, the file named by its full path [[cli-13](#cli-13)].
- Put a folder at `spex.lock`, then a pipe. For list, install and update, and with the pipe for add and remove, check the refusal of a required file that cannot be read [[cli-13](#cli-13)] and that no registry is asked. Check with the pipe that `spex.yaml` stays as it was [[cli-2](#cli-2)] [[cli-3](#cli-3)].
- Deny reading the placement record, then the file a link there leads to, for add, remove, install and list, and a `.git` file, in the project and above it, for add and remove. Check that the record or `.git` is named as unreadable with its repair alone [[cli-13](#cli-13)] and both inputs are as they were [[cli-2](#cli-2)] [[cli-3](#cli-3)].
- In a project below its work tree's top, put a file, a link to one, a link to itself and a broken link at `.git/info` and a folder at `.git/info/exclude`. For add, remove and install as each meets it, check the cause and repair alone, the path named from the project [[cli-13](#cli-13)], and both inputs as they were [[cli-2](#cli-2)] [[cli-3](#cli-3)].
- With a file at `.claude`, a concurrent edit to an input, and with a broken link at `specs/packages`, check that the repair names that path again [[cli-13](#cli-13)].
- Deny project writes during add, install and remove, a spec placement during add and remove, and the store's writes during install. Check the named destination and remedy [[cli-13](#cli-13)], the previous request and lock bytes or absence after failed adds, and preservation of a concurrent edit to either file [[cli-2](#cli-2)].
- With a busy writer or denied spec removal, check that the request and lock are restored and removal can be retried [[cli-3](#cli-3)] [[cli-13](#cli-13)].
- With another process's lock on `spex.lock`, check that an add names the busy file on one line, restores the request and can be retried [[cli-2](#cli-2)] [[cli-13](#cli-13)].
- Overlap two installs during package replacement and skill placement. Check the conflict and exit status [[cli-13](#cli-13)], the winning files and placement records, and that retrying leaves them unchanged [[cli-4](#cli-4)].
- Check the distinct guidance for throttling, both defined server failures, an unexpected `503`, malformed success and error replies, and a mismatched error code. Preserve the status where specified and expose no runtime or library text [[cli-13](#cli-13)].
- Interrupt an install mid-download and verify that the previous files and lock remain intact [[cli-13](#cli-13)].

#### cli-19

When the package-build integration inspects the packed `@sublang/spex`, it shall assert that its dependencies name no agent SDK, no Cligent, no Playbook and no compiler package, that the scaffold's `specs/meta.md` and `i18n/zh/specs/meta.md` resolve by name from the installed package, that release migration resolves from the installed package's declared exports, that the environment module exports the busy error and keeps the CLI helpers internal, and that the CLI's install of a playbook artifact leaves its folder without engine links [[cli-14](#cli-14)].

#### cli-20

When the real CLI runs against a scoped HTTP fixture, the integration suite shall verify the public registry named in a new `spex.yaml`, public registry selection for a manifest without `registry` [[cli-2](#cli-2)], exact locked-source preservation without Space fallback [[cli-4](#cli-4)], independent registry and Space login with mutually exclusive flags [[cli-10](#cli-10)], registry-only default whoami and an explicit Space account report [[cli-12](#cli-12)] and logout preserving the other purpose [[cli-11](#cli-11)].

#### cli-26

When the packed CLI runs an export flow in a scratch project with its own spec and skills, the integration suite shall verify format 3 export and refresh [[cli-23](#cli-23)]:

- `spex export acme/hello --skill <folder> --spec specs/packages/hello.md` writes `spex-packages/acme/hello/` with `format: 3`, separate description and license, a unique `main` containing `skills/greet` and `spec`, README, LICENSE, `skills/greet/SKILL.md` and `spec/hello.md`, leaving language absent when not supplied, the project's source files unchanged and requests unwritten [[cli-23](#cli-23)].
- The exported spec uses LF, keeps a citation to an installed package as a release address and removes a citation to another project spec with a warning naming the citing item and target [[cli-23](#cli-23)].
- Export a skill with a missing or blank description. Check the discovery warning separately from the missing package description refusal. Supply `--description`, refresh, preview and publish. Check each warning names the file, the skill stays unchanged and correcting its front matter clears the warning [[cli-23](#cli-23)] [[cli-9](#cli-9)].
- Infer the manifest and README description from an Intent paragraph with formatting, inline code and links. Check the plain text and that an explicit description retains its markup [[cli-23](#cli-23)].
- Export a spec under a different basename. Check the refusal names the source and required filename, leaves inputs unchanged and gives a working export for the matching name [[cli-23](#cli-23)].
- Change the original so a retained translation has both missing and extra IDs. Check refresh and preview name both files and the respective IDs without writes or uploads. Align the IDs and retry successfully [[cli-23](#cli-23)] [[cli-9](#cli-9)].
- Cite a missing item in a local peer and check that export warns, retains the address and leaves dependencies unchanged [[cli-23](#cli-23)].
- Cite two items from a peer and check for one dependency suggestion, no registry request and no inferred dependency. Declare the dependency and check that refreshing the spec keeps it and clears the suggestion [[cli-23](#cli-23)].
- Check that initial export, explicit and discovered refresh, preview and publication refuse a missing same-file item or a malformed translation by path before writing or uploading, while an enclosed section link succeeds through each operation [[cli-23](#cli-23)] [[cli-9](#cli-9)]. Correct the files and check that a leading UTF-8 byte order mark in either language survives publication unchanged, is absent from exported and placed text and leaves author and consumer lint clean [[cli-23](#cli-23)] [[cli-2](#cli-2)].
- Leave a sequence open in a skill description. With and without `--description`, check that export identifies the source file and the opening bracket, without blaming the name or writing anything. Check explicit and discovered refresh, a malformed retained skill on preview and upload, and success after correction [[cli-23](#cli-23)] [[cli-9](#cli-9)] [[cli-13](#cli-13)].
- On first export and explicit and discovered refresh, give a spec a bad title and duplicate item ID. Check the actual source path, expected heading and one report per problem without internal rule numbers. With and without `--description`, reject malformed, empty and binary specs with the same structural causes before any write. A valid spec with an empty Intent and no other description prompts for `--description` and exports when given one [[cli-23](#cli-23)].
- On first export and explicit and discovered refresh, reject nonportable and colliding skill companion paths with the actual input paths, including several supplied skills and a source outside the project root. Keep diagnostics for invalid retained translations and support files alongside source problems, leaving all files unchanged [[cli-23](#cli-23)].
- A refresh after source edits updates the original spec and skills by identity, including a support skill omitted from `main`, preserves manifest fields and `main` order, leaves playbooks, applets and suffixed spec translations byte-identical, reports a missing source without changing its copy and appends a newly supplied skill identity to `main` [[cli-23](#cli-23)].
- After a refresh has read the exported folder, save an edit to its manifest, its spec, a skill's file or its README, or add a file where a skill stands or arrives. Check that each refusal names the changed path [[cli-13](#cli-13)], that the edit stays and nothing else changes, and that a retry succeeds [[cli-23](#cli-23)].
- Change a skill's declared name in its original folder. Check that refresh with and without `--skill` refuses without writing, identifies both names and offers both recoveries. Restoring the name refreshes the old entry. Exporting the renamed folder adds the new skill to `main` and reports the old entry left unchanged [[cli-23](#cli-23)].
- With only the package's own placement under `specs/`, a refresh without `--spec` reports the original missing and preserves the exported original and manifest byte for byte, whether the placement uses the original or a translation and whether the record or marker alone identifies it [[cli-23](#cli-23)].
- Refresh with identical spec copies and identical skills in two agent folders. Check success, then vary the spec text, the target or warning of a relative citation in otherwise identical copies, or one skill companion's bytes or executable flag. Check each refusal names all competing paths and leaves the entire release unchanged. Follow the suggested flag and check the chosen copy. Skip links even when no original remains [[cli-23](#cli-23)].
- Explicitly export a placed spec and skill, the spec also with its marker alone, beside no placement record and beside a pipe in its place, and the skill beside a pipe in the place of its agent folder's `.spex-exports.json`. Check the warnings, unchanged sources and absence of all leading markers and the skill-root `.spex-placed` in the release. Preserve a marker inside the spec body and an ordinary nested file of that name. Contrast repeated spellings of one `--skill` folder with different flagged folders declaring one name and check each refusal identifies the arguments [[cli-23](#cli-23)].
- A skill with the spec's id or an applet's id succeeds, while one sharing a playbook id refuses before any write [[cli-23](#cli-23)].
- Adding the original spec with `--spec` and a BCP 47 `--language`, on a first export or a refresh, records that tag for the original spec without a language directory, while an invalid tag or `--language` without `--spec` refuses before writing [[cli-23](#cli-23)].
- Supply `--language` again for tagged and untagged originals. Check the notice and unchanged manifest, and no retention notice when adding the original [[cli-23](#cli-23)].
- Export into a precreated empty folder. Check preservation on refusal, including a nonempty folder without a manifest. Distinguish invalid and absent skill names and check both manual entry hints [[cli-23](#cli-23)].
- Check the path correction before the publish commands when a different folder is requested. On a manifest mismatch, check the identity guidance, unchanged files and successful refresh after moving the folder [[cli-23](#cli-23)] [[cli-13](#cli-13)].
- Check that only a refresh gives conditional version advice naming the exported manifest before both publish commands and leaves the authored version intact [[cli-23](#cli-23)].
- A skill with engine links under `node_modules/` exports without that directory, Git metadata or `.DS_Store`, while a link outside excluded subtrees refuses the export [[cli-23](#cli-23)].
- Export and refresh preserve the bytes of skill companions whose paths within the skill resemble playbook compiler output [[cli-23](#cli-23)].
- Every other refusal case leaves the project and destination unchanged, an installed skill is never treated as the project's own refresh source, and success prints the folder, entries, both publish commands and an unchecked-rights notice pointing to the selected registry's claim page without a registry request [[cli-23](#cli-23)].

#### cli-27

When the packed CLI runs `spex migrate <source> <destination>` in a scratch invoking directory outside any environment, the integration suite shall verify the conversion and refusals [[cli-24](#cli-24)]:

- Omit both paths or just the destination and pass each path as an empty string. Check the argument names and usage, exit 1, empty standard output and unchanged folders [[cli-13](#cli-13)] [[cli-24](#cli-24)].
- Resolve relative paths there, produce a format 3 copy and leave the source byte-identical without network or Spex-home access. Check that the first and last lines retain the supplied destination, including `./` or an absolute path [[cli-24](#cli-24)].
- Check the package, folder, `main`, every path mapping, readable YAML with all removed metadata and the review and replacement or path change instructions on standard output. Check warnings only on standard error, including one reminder to copy comments when the manifest has leading and inline comments and none for a comment-free manifest [[cli-24](#cli-24)].
- Where supported, try a source link with and without a trailing separator and follow the advice to use the real folder. Distinguish a link, directory or special file at `meta.yaml` from an absent manifest. Check each refusal names only the actual problem with recovery guidance and leaves the source and destination unchanged [[cli-24](#cli-24)].
- Try the converted folder, a format 1 folder, a file, an absent source, empty and populated folders without a manifest, unreadable manifests and missing, empty, null, quoted, newer and unsupported format values. Where permissions allow, deny read access to the manifest and separately to another file in a format 3 release. Check exit 1, empty standard output and only the source diagnosis with applicable recovery guidance on standard error, naming the path as given and `meta.yaml` where applicable [[cli-24](#cli-24)]. Check that a newer format requests an updated Spex, a missing, empty or null format or quoted `"2"` requests numeric `format: 2`, and the source and invoking directory remain unchanged [[cli-24](#cli-24)].
- Where permissions allow, deny reads of a nested skill file and folder in a format 2 source. Check the path and read remedy, unchanged source and absent destination. Restore access and verify conversion [[cli-24](#cli-24)] [[cli-13](#cli-13)].
- Refuse a destination that already exists or appears during copying and preserve it unchanged. An invalid source, write failure or interrupt during copying leaves no partial destination.

#### cli-28

When the packed CLI runs against old and current inputs in scratch environments, the integration suite shall verify the following recovery cases [[cli-25](#cli-25)]:

- Format 1 requests that name a package at `add`, `remove`, `install`, `update`, `list`, `export` and `publish` leave requests, lock, installed files and placements unchanged and print guidance to review each package's `main`, set request format 2 and run `spex update` [[cli-25](#cli-25)].
- With an empty format 1 pair, every command but `update` leaves the project unchanged, asks no registry and prints only the `spex update` line, for either file [[cli-25](#cli-25)] [[cli-13](#cli-13)]. `spex update` converts it, naming the files written, and changes nothing when run again, and `add` then works [[cli-5](#cli-5)]. An update that fails after converting still names the files written [[cli-5](#cli-5)]. A package in the lock alone or in the requests alone, a link and an invalid field keep the review guidance and both files [[cli-25](#cli-25)]. Where permissions allow, a denied write names the file, the remedy and leaves both files unchanged [[cli-5](#cli-5)] [[cli-13](#cli-13)].
- With format 1 requests or a remaining `select`, search lists compatible versions at the configured registry without changing the project [[cli-7](#cli-7)]. Search and default account commands refuse invalid registry settings, unreadable YAML and unknown formats before any lookup [[cli-1](#cli-1)] [[cli-13](#cli-13)].
- Format 2 requests beside a format 1 lock make `add`, `remove`, `install` and `list` refuse with explicit-update guidance, and a failed `spex update` preserves that lock, while successful explicit update replaces it with format 2 and prints newly locked versions and skill placements without using old lock entries [[cli-25](#cli-25)] [[cli-5](#cli-5)].
- Check both request formats for the guide link, registry package page without a placeholder, conditional migration of a local folder and review of a Git revision with a subfolder without suggesting local migration. Check that no index, manifest or update is requested [[cli-13](#cli-13)].
- Check a plain request, a selection including an empty one, obsolete and public alias keys and an unrelated format 2 request. Only selections prompt comparison with `main` before removal, only obsolete keys prompt conversion, and format 2 review names just the affected packages. Changing only the format still reports an obsolete key with its package and accepted forms [[cli-25](#cli-25)] [[cli-13](#cli-13)].
- A legacy folder at path add, export, preview or upload prompts migration to a new destination, review, folder replacement or path change, and a fresh version for republication. A legacy Git revision prompts a change of revision [[cli-25](#cli-25)]. No refusal changes files or uploads a release [[cli-2](#cli-2)] [[cli-23](#cli-23)] [[cli-9](#cli-9)].
- Exact, ranged and default registry requests with only incompatible matches identify the versions and formats and direct the reader to a compatible publication without suggesting a local migration [[cli-25](#cli-25)] [[cli-13](#cli-13)]. Check that a failed update reports both this guidance and another branch's version conflict in either search order. Search omits the same releases [[cli-7](#cli-7)].

#### cli-33

When `spex verify` checks a forced Space login whose account cannot be recorded, it shall find that the login undoes only its own sign-in [[cli-29](#cli-29)], reading the rule by these cases:

- permitted — rolled back: another process stores a former pair, a forced Space login stores the pair the Space issued it, and recording the account fails; the former pair stands again when the Space is asked to revoke the issued pair alone;
- permitted — a later sign-in stands: another process stores a former pair, the login stores its issued pair, another process then signs in with a new pair, and recording the account fails; the new pair stands and no revocation is asked;
- permitted — a later sign-out stands: another process stores a former pair, the login stores its issued pair, another process then signs out, and recording the account fails; the slot stays empty and no revocation is asked;
- permitted — a refresh of the issued pair stands: another process stores a former pair, the login stores its issued pair, another process then stores that pair with another refresh secret, and recording the account fails; the refreshed pair stands and no revocation is asked;
- permitted — a later expiry of the issued pair stands: the same, another process storing the issued pair with a later access expiry instead; that pair stands and no revocation is asked;
- permitted — a busy credential file keeps the sign-in: another process stores a former pair, the login stores its issued pair, and recording the account fails while another process holds the credential file's lock; the issued pair stays and no revocation is asked;
- forbidden — the issued pair is revoked before the former pair is back: the steps of rolled back, ending with the issued pair's revocation asked while the slot still holds that pair;
- forbidden — the former pair is lost: another process stores a former pair, the login stores its issued pair, and recording the account fails; the slot ends empty;
- forbidden — a later sign-in is overwritten: the steps of a later sign-in stands, ending with the former pair in the slot;
- forbidden — a later sign-in is revoked: the steps of a later sign-in stands, ending with the new pair's revocation asked;
- forbidden — a later sign-out is undone: the steps of a later sign-out stands, ending with the former pair in the slot;
- forbidden — a refresh of the issued pair is undone: the steps of a refresh of the issued pair stands, ending with the former pair in the slot;
- forbidden — a later expiry of the issued pair is undone: the steps of a later expiry of the issued pair stands, ending with the former pair in the slot;
- forbidden — a busy credential file's sign-in is revoked: the steps of a busy credential file keeps the sign-in, ending with the issued pair's revocation asked.

#### cli-32

When `spex verify` checks a `spex add` or a `spex update` that waits for the registry's index and then for a release's archive, the add having waited for the index once before to word its request, during any of which waits, just before whose write of a file or at whose first placement someone else edits, removes or puts back `spex.yaml` or `spex.lock`, and whose placement may be denied, it shall find that the code keeps the rule that a command changes neither file once it holds other bytes than the command last read or wrote there [[cli-31](#cli-31)] at every step it tries, reading the rule by these cases:

- permitted — nobody else writes: an add reads both files, resolves and installs; both files hold what the add wrote;
- permitted — an edit while resolving: an add reads both files, someone edits `spex.yaml`, and the index arrives; the edit stands, and `spex.lock` stands as it was;
- forbidden — an edit while resolving is lost: the same three steps, and `spex.yaml` holds what the add wrote;
- forbidden — an edit while the add words its request is lost: an add has read `spex.yaml` and waits to word its request, someone edits `spex.yaml`, the add goes on and the index arrives; `spex.yaml` holds what the add wrote;
- forbidden — a lock changed while resolving is lost: an update reads both files, someone edits `spex.lock`, and the index arrives; `spex.lock` holds what the update wrote;
- permitted — an edit at the write: an add reads both files, the index arrives, and someone edits `spex.yaml` just before the add writes it; the edit stands, and `spex.lock` stands as it was;
- forbidden — an edit at the write is lost: the same steps, and `spex.yaml` holds what the add wrote;
- permitted — a lock edited at its write: an update reads both files, the index arrives, and someone edits `spex.lock` just before the update writes it; the edit stands;
- forbidden — a lock edited at its write is lost: the same steps, and `spex.lock` holds what the update wrote;
- permitted — a denied placement is undone: an add writes both files, and its placement is denied; both files hold their prior bytes;
- permitted — a new file is taken back: neither file stands; an add writes both, and its placement is denied; neither file stands;
- permitted — an edit before the undo: an add writes both files, and someone edits `spex.yaml` just as the placement is denied; the edit stands, and `spex.lock` holds its prior bytes;
- forbidden — the undo writes over an edit: the same steps, and `spex.yaml` holds its prior bytes;
- forbidden — the undo removes an edit: neither file stands; an add writes both, and someone edits `spex.yaml` just as the placement is denied; no `spex.yaml` stands;
- forbidden — the undo writes over a lock: an add writes both files, and someone edits `spex.lock` just as the placement is denied; `spex.lock` holds its prior bytes;
- permitted — bytes put back: an add reads both files, someone edits `spex.yaml` and puts the prior bytes back, and the index arrives; both files hold what the add wrote.
