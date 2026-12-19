<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# cli: The spex Command Line

## Intent

This package defines the package commands of the published `spex` executable under [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md): the environment of the current folder read and changed with `add`, `remove`, `install`, `update`, `list` and `search`, a package built with `export` from the project's own files and published with `publish`, and a device independently signed in to a package registry or Space with `login`, `logout` and `whoami` ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).
The commands run the same package-manager library the app's core hosts, on the home `SPEX_HOME` names or `~/.spex` [[storage-63](storage.md#storage-63)], and need no running app.
The CLI and IDE use the same words for package actions ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
Scaffolding and linting keep their own contracts, and so do guards, whose `verify`, with its `--full` [[guards-63](guards.md#guards-63)] and `--revise` [[guards-64](guards.md#guards-64)], and `approve` the `guards` package defines [[guards-17](guards.md#guards-17)] [[guards-16](guards.md#guards-16)] ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)).

## External Behavior

### Usage

#### cli-21

When `spex` is asked for its usage, a command's help or its version, the CLI shall print what was asked on standard output and exit `0`, reading and writing no environment ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Asked | Printed |
| --- | --- |
| `spex` alone, or `spex --help` | the usage below, each command under its heading with its one-line intent |
| `spex <command> --help`, for every command of the usage | that command's lines of the usage and every option it takes |
| `spex --version` | the version of the installed `@sublang/spex` |

```text
Usage: spex <command> [options]

Packages in this folder (spex.yaml, spex.lock, .spex/)
  add <org>/<pkg>[@<version>]      Add a package (newest by default)
  add <org>/<pkg> --path <folder>  Add a package from a folder in this project
  remove, rm <org>/<pkg>           Remove a package
  install, i                       Install what spex.lock records
  update                           Update to the newest versions spex.yaml allows
  list, ls                         What is added, installed, and placed for your agents
  search <query>                   Find packages at the registry

Your packages
  export <org>/<pkg> [--spec <file>] [--skill <folder>]…   Build it in spex-packages/<org>/<pkg>/ from your files
  publish [<org>/<pkg>] [--registry <url>] [--dry-run]      Publish it to the registry

Sign-in
  login [--registry <url> | --space <url>]              Sign in with a code in your browser
  logout [--registry <url> | --space <url>]             Sign out
  whoami [--registry <url> | --space <url>]             Who you are signed in as, and where

Specs
  scaffold [<path> | --update]                          Start specs/ and point your agents at it
  lint [<path>]                                         Check specs/ for structure, IDs and citations

Guards
  verify [--full | --revise] [--keep <folder>] [<guard>…]  Check that each guard's protected behavior still holds
  approve [--full] <guard>                              Record your approval of a guard's rule and cases

spex --version · spex <command> --help · Home: $SPEX_HOME or ~/.spex
```

### The folder and the home

#### cli-1

When a package command runs, the CLI shall read and write the selected environment’s files where they live [[environments-26](environments.md#environments-26)] without starting, finding or needing a core ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- search upward from the current folder for the nearest eligible folder containing `spex.yaml`, skipping manifests in ineligible folders. If none qualifies, use the Git work tree’s top level or, outside a work tree, the current folder;
- the environment's instance is the `space` its `spex.yaml` names, else the home's default instance [[environments-2](environments.md#environments-2)], independently of its selected registry [[environments-38](environments.md#environments-38)];
- the home is created where it is missing, with nothing in it but what the command writes; no clone, lease or record of the home is read or written;
- a root is ineligible if it is the user’s home directory itself, equals or lies beneath the Spex home, or contains the Spex home at or below its `.spex` directory. Refuse the command if its fallback root is ineligible.

### The environment

#### cli-2

When `spex add <org>/<pkg>[@<version>]` or `spex add <org>/<pkg> --path <folder>` runs, the CLI shall write the request into `spex.yaml` [[environments-65](environments.md#environments-65)], made explicitly naming the public registry as `registry` where the root holds none [[environments-2](environments.md#environments-2)] — a registry request at the version requirement given, else a caret requirement at the newest version the registry lists that is no prerelease and is neither yanked nor suppressed, or a path request at `<folder>` relative to the root — then resolve, install and place [[environments-5](environments.md#environments-5)] [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and print each package the lock gained or moved with its version and where its placements went, a provided spec's line as [[cli-6](#cli-6)] reads it:

- a name that is not `<org>/<pkg>`, a malformed version requirement, a version and a path together, a path leading out of the root, a folder holding no `meta.yaml` of that package, and a package the registry does not list to this device each refuse the command before any write, naming the rule and what to do, the last as [[cli-13](#cli-13)] words it.

#### cli-3

When `spex remove <org>/<pkg>` or its alias `spex rm` runs, the CLI shall drop the request from `spex.yaml` [[environments-65](environments.md#environments-65)], resolve, install and place [[environments-5](environments.md#environments-5)] [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and print each package the lock lost, refusing before any write a name `spex.yaml` does not request, the built-in package removable as any other ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### cli-4

When `spex install` or its alias `spex i` runs, the CLI shall install the lock [[environments-7](environments.md#environments-7)] and place [[environments-8](environments.md#environments-8)], resolving first [[environments-5](environments.md#environments-5)] where the lock is missing or stale, and print each package installed with its version, what was placed for your agents and into `specs/` — beneath the package, a provided spec's line as [[cli-6](#cli-6)] reads it — and what was left out:

- a root holding no `spex.yaml` is refused naming the folder and `spex add`;
- a lock installing as it stands resolves nothing and rewrites no file;
- the app's built-in package that no seed and no registry serves is left out as not installed and marked `built in`, the rest installed [[environments-7](environments.md#environments-7)].

#### cli-5

When `spex update` runs, the CLI shall resolve again from `spex.yaml` [[environments-5](environments.md#environments-5)], install and place [[environments-7](environments.md#environments-7)] [[environments-8](environments.md#environments-8)], and print each package whose version moved, with both versions and, beneath it, a provided spec's line as [[cli-6](#cli-6)] reads it, or that nothing moved.

#### cli-6

When `spex list` or its alias `spex ls` runs, the CLI shall print the environment as its files stand [[environments-64](environments.md#environments-64)], in the words of a project's Packages tab ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Part | Printed |
| --- | --- |
| head | `Folder <root>` and `Registry <registry>`, the environment's registry named as [[cli-22](#cli-22)] names it |
| `Added` | each request with its version requirement or folder |
| `Installed` | each package of the lock with its version, its source — `from the registry`, `from folder <path>`, `from Git <repository> at <rev>` or `built in` — the packages requiring it, and `installed`, `not installed` or `files missing`; beneath a package providing a spec, its placement [[environments-41](environments.md#environments-41)] as `spec in specs/packages/<pkg>.md`, `spec edited in specs/ — left as yours`, `, <version> waiting` appended where a newer release waits, `spec not placed — specs/ holds <pkg>.md already` or `spec needs specs/ — spex scaffold`, then one line `<n> links wait for <org>/<pkg> — spex add <org>/<pkg>`, `1 link waits` for one, per package its links wait for |
| `Skills for agents` | each placed skill with the agent folders it is placed in, or `not placed` with why |
| a root holding neither `spex.yaml` nor `spex.lock` | the one line `No packages in <root> yet — spex add <org>/<pkg>` |

- a last line says what to do where the lock is missing, `Not installed yet — spex install`, where it is stale, what changed with `spex update`, a folder package's `meta.yaml` that cannot be read named to fix first, and where a package an install places is not installed, `Not installed yet — spex install`.

#### cli-7

When `spex search <query>` runs, the CLI shall ask the environment's registry, presenting the selected registry grant when held [[environments-68](environments.md#environments-68)], for the packages matching the query and print each package found with its description and versions, newest first.

### A package of your own

#### cli-23

When `spex export <org>/<pkg>` runs — `--spec <file>` and `--skill <folder>`, once or more, naming the project's own files on a first export and wherever an artifact is added, and optionally `--language <tag>`, `--description <text>` and `--license <id>` — the CLI shall build `spex-packages/<org>/<pkg>/` under the root as a release folder [[environments-1](environments.md#environments-1)] from those files by copying, so the project's files stay where they are, requesting nothing from the environment ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

| Written | Content |
| --- | --- |
| `meta.yaml` | on a first export, `format: 2`, `org`, `name`, `version: 0.1.0`, `description`, `license`, `provides` listing the kinds given, and under `artifacts` each skill as `{kind: skill, language}` under its id and the spec as `{kind: spec, language}` under `<pkg>`; afterwards kept as the author left it, gaining an entry per artifact a flag adds |
| `README.md` | a heading naming `<org>/<pkg>` and the description, on a first export |
| `LICENSE` | the root's `LICENSE`, copied where the root holds one, on a first export |
| `skills/<language>/<id>/` | each skill folder's regular files and folders, copied, under the `name` its `SKILL.md` frontmatter declares when read as a release's [[environments-1](environments.md#environments-1)] |
| `specs/<language>/<pkg>.md` | the spec file with its citations rewritten for the release [[environments-42](environments.md#environments-42)] |

- without flags, each artifact the manifest names is refreshed from the project by identity — the spec `<pkg>.md` wherever it stands under `specs/`, a skill from an agent folder of the root [[environments-8](environments.md#environments-8)] holding a folder of its name that no placement wrote — a playbook's folder left as it is and an artifact found nowhere reported and left as it was;
- `<language>` is `--language`, else `en`; the description is `--description`, else the first skill's `SKILL.md` `description`, else the spec's first paragraph under its Intent heading; the license is `--license`, else `Apache-2.0` where the root's `LICENSE` begins with "Apache License" past a byte order mark and whitespace, `MIT` where it begins with "MIT License", else `Apache-2.0`;
- refused before anything is written, naming the rule: a name that is not `<org>/<pkg>` in lowercase kebab-case of at most 64 characters each; a first export naming no artifact; a folder whose `meta.yaml` names another package; a skill folder without a `SKILL.md` whose `name` is an Agent Skills name, two skills of one id, or a skill of the spec's id `<pkg>`; a spec file whose basename is not `<pkg>.md`; a skill folder holding a link or a special file; no description from any source;
- every successful export states that publishing rights for its org have not been checked and directs the author to claim a usable name at `<origin>/account/orgs?scope=registry` for the destination `spex publish` would use without an override [[cli-9](#cli-9)], without contacting the registry or requiring sign-in ([DR-200](../decisions/200-publishing-names-need-registry-authority.md));
- each citation the rewrite removed or reduced is printed as a warning naming the item and the target, and the command ends naming the folder, what it holds, and the next steps: `spex publish <org>/<pkg> --dry-run` and `spex publish <org>/<pkg>`.

#### cli-9

When `spex publish [<org>/<pkg>] [--registry <url>] [--dry-run]` runs, the CLI shall publish the package's folder — the folder of the environment's path request for that name where it has one, else `spex-packages/<org>/<pkg>/` under the root [[environments-59](environments.md#environments-59)], and with no name the one package folder under `spex-packages/` — to the canonical origin given by `--registry`, else the environment's `registry` in `spex.yaml`, else `https://spex.sublang.ai` [[environments-38](environments.md#environments-38)], using only the registry-purpose credential at the chosen origin [[environments-68](environments.md#environments-68)] and printing `Publishing <org>/<pkg>@<version> to <registry>`, the registry named as [[cli-22](#cli-22)] names it, with a dry run listing the declared files and publishing nothing, and a publish printing the package's page at the registry, `<origin>/<org>/<pkg>` ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- the override applies to this invocation only and an invalid origin is refused before any registry request;
- a signed-in dry run and each upload check the org against the selected registry's current authorized namespaces, distinguishing denial from an unavailable answer [[environments-47](environments.md#environments-47)]; an unsigned dry run states that publishing rights are unchecked; sign-in guidance for unsigned previews and missing or expired grants names `spex login --registry <origin>` for the chosen registry [[cli-10](#cli-10)];
- refused before anything is published, naming the rule: no folder found; a folder whose `meta.yaml` names another package [[environments-74](environments.md#environments-74)]; a folder that is no release; a `meta.yaml` without `description` or `license`; no name given while `spex-packages/` holds no package or several, those listed; the device not signed in for an upload at the selected registry.

### A device at a service

#### cli-10

When `spex login [--registry <url> | --space <url>] [--force]` runs, the CLI shall sign this device in by the device flow at the selected service and purpose [[git-host-31](git-host.md#git-host-31)], defaulting to the environment's package origin [[environments-38](environments.md#environments-38)] with registry purpose, printing the verification URL and code and waiting for confirmation, denial or expiry [[git-host-40](git-host.md#git-host-40)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- both flags together are refused before any write or network request;
- registry login reads the public descriptor [[environments-39](environments.md#environments-39)], stores only its registry credential and records no Space;
- explicit Space login keeps the instance account/default registration and same-account admission rules and saves the Git address when the Space reports one, advancing the home to format 3 on the first such write [[storage-2](storage.md#storage-2)];
- an existing selected credential is reported without replacement unless `--force`, and a replaced credential is revoked after successful replacement;
- a failed flow preserves its prior credential, rolling back a Space sign-in that could not be recorded only while its issued pair still stands [[storage-66](storage.md#storage-66)].

#### cli-11

When `spex logout [--registry <url> | --space <url>]` runs, the CLI shall revoke and remove only the selected purpose's credential [[git-host-31](git-host.md#git-host-31)], defaulting to the environment's package origin with registry purpose [[environments-38](environments.md#environments-38)], marking `home.yaml` signed out only for an explicit Space logout [[storage-2](storage.md#storage-2)], and refusing both flags together before any request ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).

#### cli-12

When `spex whoami [--registry <url> | --space <url>]` runs, the CLI shall print, without secrets, one line for the selected registry account [[environments-38](environments.md#environments-38)] — the environment's registry without a flag, or the explicitly named registry — or, with `--space`, that Space account alone [[storage-2](storage.md#storage-2)], each its kind, its name as [[cli-22](#cli-22)] names it and `@<login>` or `signed out`, reading registry identity from its account API and Space identity from its home entry, and refusing both flags together ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

```text
$ spex whoami
Registry  Spex Space  @me

$ spex whoami --space https://team.example
Space     Team Space  @me
```

### Output

#### cli-22

Where a package command names a registry or a Space in what it prints, the CLI shall name a registry by the display name its descriptor gives [[environments-39](environments.md#environments-39)], never by a Space entry of the home at its origin, and a Space by the display name its home entry holds [[storage-2](storage.md#storage-2)], each by its origin's host where no display name is known ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### cli-13

When a package command ends, the CLI shall exit `0` only on its success, `1` on a refusal or failure with the cause on standard error, and `130` on an interrupt, printing no token or code of an app token at any time:

- an interrupted install or publish leaves the last files standing [[environments-7](environments.md#environments-7)], the interrupt promising no rollback of an upload the registry already took;
- a cause is one phrase in the usage's words, never a runtime's or a library's own text, naming the registry or Space as [[cli-22](#cli-22)] does and a file by its name, and ends in what to do where there is something to do ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)), as in these cases:

| Case | Cause |
| --- | --- |
| the registry lists no `<org>/<pkg>` to a device signed out there | `<org>/<pkg>: not at <registry>, or private — spex login, then retry` |
| the registry lists no `<org>/<pkg>` to the account signed in there | `<org>/<pkg>: not at <registry>, or not shared with @<login> — check the name, or ask its owner` |
| the registry refuses the account a read of `<org>/<pkg>` (403) | `<org>/<pkg>: not shared with @<login> at <registry> — ask its owner` |
| the registry refuses the account a publish to `<org>` (403) | `<org> is not yours at <registry> — claim it at <origin>/account/orgs?scope=registry` |
| the registry finds the sign-in expired (401) | `sign-in expired at <registry> — spex login`, with `--registry <origin>` for publication [[cli-9](#cli-9)] |
| the registry cannot be reached | `<registry> could not be reached — check the connection, then retry` |
| `spex.lock` is of a format newer than this Spex reads | `spex.lock is from a newer Spex — update Spex` |
| `spex.lock` cannot be read | `spex.lock cannot be read: <cause> — spex update rewrites it` |
| `spex.lock` names a package's registry by no address | `<org>/<pkg>: spex.lock names no registry address for it — spex update writes spex.lock again` |
| a folder package's folder is missing | `<org>/<pkg>: no folder at <path> — fix its path in spex.yaml, or spex remove <org>/<pkg>` |

## Internal Behavior

#### cli-14

The published `@sublang/spex` package shall export the package-manager library — the format, requests and lock, resolution, the store and installs, placement, the registry client and stand-in registry, publishing, the sign-in client with its credential store and the home's instance entries — as its own modules, for the executable and consumers of the published package ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- the library depends on no agent SDK and on no Cligent, Playbook or compiler package;
- beside the library, its exports keep the scaffold's files resolvable by name, as `@sublang/spex/scaffold/<path>`;
- the CLI prepares no playbook artifact to run on an engine, which the app does at its installs and uses [[environments-7](environments.md#environments-7)].

## Verification

#### cli-15

When the packed CLI, installed into a scratch prefix from `npm pack`, runs with a scratch home against the library's stand-in registry in a scratch Git working folder holding a scaffolded `specs/`, with no core running, the integration suite shall assert:

- `spex --help` prints the usage as [[cli-21](#cli-21)] writes it, `spex add --help`, `spex scaffold --help` and `spex approve --help` print that command's lines and options, `spex approve --help` among them showing `--full`, and `spex --version` prints the installed version, each exiting `0` and writing nothing [[cli-21](#cli-21)];
- `spex export acme/hello --skill .claude/skills/greet --spec specs/packages/hello.md` writes `spex-packages/acme/hello/` with its `meta.yaml` carrying `provides: [skill, spec]`, README, LICENSE, skill and spec — the spec's citation of an installed package's spec written as an address and its citation of another project spec removed with a warning naming both — writes no request, leaves the project's two files as they were, and ends naming the folder and the two publish commands with an unchecked-rights notice pointing to the default publish destination's registry claim page without a registry request; a second `spex export acme/hello` after an edit to the project's spec refreshes the release's copy; a project spec holding CRLF line endings is written into its release with LF; each refusal of the list writes nothing [[cli-23](#cli-23)];
- `spex add demo/tool@^1.0.0` and `spex add demo/other` from the stand-in registry write the requirement given and `^` at the newest listed non-prerelease version, resolve, install under `.spex/packages/` and place, with `.spex/.gitignore` ignoring everything and `.gitattributes` pinning `spex.yaml`, `spex.lock` and `specs/packages/*.md` to LF, and each refusal of the list writes nothing [[cli-2](#cli-2)]; `spex add demo/spec`, a package providing a spec citing `demo/other` and `demo/absent` by address, prints its spec placed at `specs/packages/spec.md` with the one link to `demo/other` relative and `1 link waits for demo/absent — spex add demo/absent` [[cli-2](#cli-2)];
- `spex list` heads with `Folder` and `Registry` naming the stand-in registry's display name, lists both requests under `Added`, each package under `Installed` with its version, `from the registry` and `installed`, `demo/spec` with `spec in specs/packages/spec.md` and its waiting line, then `spec edited in specs/ — left as yours` after a hand edit, each placed skill under `Skills for agents` with its folders, a stale lock last with what changed and `spex update`, the committed files alone last with `Not installed yet — spex install`, and, in a folder holding neither file, prints `No packages in <folder> yet — spex add <org>/<pkg>` alone [[cli-6](#cli-6)]; `spex search tool` lists the registry's match with its versions newest first [[cli-7](#cli-7)];
- in a second clone of the committed `spex.yaml`, `spex.lock`, placed spec and `.gitattributes`, made by a Git converting line endings, each of the four checked out with LF, `spex install` resolves nothing, reads the committed copy as the package's, rewrites nothing in `specs/` and yields byte-identical `.spex/packages/` and skills, and a second `spex install` rewrites nothing; with `spex.yaml` alone beside a `.gitattributes` line of the reader's, it resolves first, appends the three LF rules beneath that line and places no spec where `specs/` is missing, naming `spex scaffold`; with neither, it is refused naming `spex add` [[cli-4](#cli-4)];
- a lock recording the app's built-in package at a checksum no registry serves installs the rest and marks the built-in `built in`, and `spex list` reads it `built in` and `not installed` [[cli-4](#cli-4)] [[cli-6](#cli-6)];
- once the registry publishes `demo/tool` 1.1.0, `spex update` moves the lock and prints both versions, and prints that nothing moved when run again [[cli-5](#cli-5)];
- after a hand edit to `demo/spec`'s placed copy, `spex install` prints `spec edited in specs/ — left as yours` beneath `demo/spec` [[cli-4](#cli-4)], and once the registry publishes `demo/spec` 1.1.0, `spex update` prints `demo/spec` with both versions and, beneath it, `spec edited in specs/ — left as yours, 1.1.0 waiting` [[cli-5](#cli-5)];
- `spex remove demo/other` drops the request, the files and the placement and prints the loss, a name not requested refused, and `spex remove sublang/playbooks`, in the folder whose lock records the built-in package, drops its request and prints the loss as for any other [[cli-3](#cli-3)];
- root discovery skips an ineligible manifest and accepts an eligible ancestor, including project folders beneath the user's home. Without an eligible manifest it defaults to the Git top level or the current folder and refuses an ineligible fallback before writing package files [[cli-1](#cli-1)].

#### cli-16

When the packed CLI runs `publish` in a scratch environment with stand-in registry fixtures, the integration suite shall verify publication and its preflight:

- a preview and upload with `--registry` use the override's registry account and origin even with a different registry in `spex.yaml`, which stays byte-identical; without the flag, the CLI uses the configured registry or the public origin for a legacy manifest with only `space`; an invalid override is refused before a registry request [[cli-9](#cli-9)];
- `--dry-run` prints the registry's own display name [[cli-22](#cli-22)] and the declared files, publishing nothing [[cli-9](#cli-9)];
- an unsigned dry run reports unchecked rights, an authorized signed-in preview succeeds, an omitted org or empty list refuses with the claim page, an unavailable authorization answer refuses as unable to check, and permission lost after preview refuses the upload [[cli-9](#cli-9)];
- a publish lands the release there and prints its page, including with no name and one package under `spex-packages/` [[cli-9](#cli-9)];
- a `meta.yaml` rewritten to name another org's package while the registry answers the org check is refused naming both, uploading nothing [[cli-9](#cli-9)];
- no folder, a mismatched manifest name, a missing license, several packages with no name and a signed-out upload each refuse without publishing [[cli-9](#cli-9)].

#### cli-17

When the packed CLI installed into a scratch prefix runs `login`, `whoami` and `logout` against a scoped service fixture at one origin, the integration suite shall assert registry login by default, explicit Space login recording the reported Git address and preserving the other grant, mutually exclusive target flags refused, an existing credential reported unless forced, no Space registration from registry login [[cli-10](#cli-10)], `whoami` printing the registry account by default or the selected account alone with a flag, each by display name with `@<login>` or `signed out`, marking the default Space on its explicit report, without secrets [[cli-12](#cli-12)] [[cli-22](#cli-22)], and registry logout preserving the Space credential and home entry [[cli-11](#cli-11)].

#### cli-8

When a forced Space login signs in against an HTTP fixture and then fails to record the account, the integration suite shall verify, with the issued pair left as it was, replaced or removed meanwhile, that the prior pair is restored and the issued pair revoked only where it was left as it was, and that the replacement or the removal otherwise stands with nothing revoked [[cli-10](#cli-10)].

#### cli-18

When the packed CLI's commands end in success, refusal and interrupt, the integration suite shall assert the exit codes `0`, `1` and `130`, the cause on standard error, no token in any output, each case of the causes table printing its phrase against a stand-in registry answering it — a private package to a device signed out and signed in, at `add`, `install` and `update`, a refused read, a refused publish, an expired sign-in, an unreachable registry, a `spex.lock` of a newer format, one that cannot be read and one naming a registry by no address, and a folder package's missing folder — and that an install interrupted mid-download leaves the previous files and lock standing [[cli-13](#cli-13)].

#### cli-19

When the package-build integration inspects the packed `@sublang/spex`, it shall assert that its dependencies name no agent SDK, no Cligent, no Playbook and no compiler package, that the scaffold's `specs/meta.md` and `i18n/zh/specs/meta.md` resolve by name from the installed package, and that the CLI's install of a playbook artifact leaves its folder without engine links [[cli-14](#cli-14)].

#### cli-20

When the real CLI runs against a scoped HTTP fixture, the integration suite shall verify the public registry named in a new `spex.yaml`, public registry selection for a manifest without `registry` [[cli-2](#cli-2)], exact locked-source preservation without Space fallback [[cli-4](#cli-4)], independent registry and Space login with mutually exclusive flags [[cli-10](#cli-10)], registry-only default whoami and an explicit Space account report [[cli-12](#cli-12)] and logout preserving the other purpose [[cli-11](#cli-11)].
