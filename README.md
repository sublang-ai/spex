<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex: the spec-first IDE

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex-ide/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex-ide/actions/workflows/ci.yml)

*Specs are the source.*

Spex brings specs and AI workflows into one IDE. Reuse specs, skills,
playbooks or applets as versioned **spec packages**: find and publish
packages on [Spex Space](https://spex.sublang.ai), and install them from
the IDE. Space can also sync your project records between your computers.

## Why Spex

When programming shifts from code to specifications, four problems keep
showing up:

1. **Flat, lengthy spec text** burdens people and AI alike. Ambiguity,
   redundancy, and inconsistency hide in prose.
2. **Skills written in natural language drift.** Editing and managing them
   is unpredictable, so long-running tasks are hard to trust.
3. **A single agent's work is often defective** and cannot be delivered with
   confidence.
4. **Supervising several agents is exhausting.** Attention scatters, intents
   get forgotten, and the mental burden grows.

Spex answers each with one systematic design:

1. **Structured specs.** Requirements become itemized, normalized statements,
   grouped into spec packages that cite one another. The structure exposes
   ambiguity and redundancy, drives out inconsistency, and gives the system's
   concept design high cohesion and loose coupling: the ground for long-term
   maintainability.
2. **A natural-language compiler.** A workflow described in prose compiles
   into a state machine whose predefined states and transitions form a
   deterministic control mechanism. Agents act within those boundaries, so
   long tasks run reliably.
3. **Playbooks of mutually checking agents.** Several agents on several LLMs
   challenge and verify each other, cutting hallucinations and defects before
   delivery.
4. **A Dashboard that decouples intents from sessions.** Work is organized
   around what you intend rather than around chats, which sharply lowers the
   mental burden.

## Getting started

Follow [Start using Spex](docs/getting-started.md) to open a project,
install a spec package, use its skills and playbooks, and author and
publish a workflow of your own.

Install the standalone CLI with Node.js 22.15 or later:

```sh
npm install -g @sublang/spex
```

The guide's package commands use CLI 5.0 and need no running app.
Its IDE controls follow current source and are newer than app 0.9.0-beta.24.

To sync project records between your computers, see the [getting started guide](docs/getting-started.md#optionally-sync-project-records).

Requires Node.js 22.19 or later. The desktop compiles playbooks on the Node
inside its Electron; the server shell compiles them only when its Node, or a
`node` on `PATH`, is 23.6 or later.

**1. Scaffold `specs/` in your project.**

```sh
npx @sublang/spex scaffold                        # create specs/
npx @sublang/spex scaffold --agents=claude,codex  # choose coding agents
npx @sublang/spex scaffold --lang zh              # Chinese templates where available
npx @sublang/spex scaffold --update               # refresh the scaffold
npx @sublang/spex lint                            # check the tree
```

The scaffold holds decision records, intent records, and one Markdown file
per spec package, each stating its intent, External Behavior, optional
Internal Behavior, and Verification
([meta-30](specs/meta.md#meta-30),
[DR-000](specs/decisions/000-spec-structure-format.md)).
It also installs a managed specs section in the instruction file of each
chosen agent: `CLAUDE.md`, `AGENTS.md`, or `GEMINI.md`
([scaffold-5](https://github.com/sublang-ai/spex/blob/main/specs/packages/scaffold.md#scaffold-5)).
`spex lint` checks layout, sections, IDs, citations, records, and the map
([lint-3](https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/lint.md#lint-3)).
`--update` needs a clean `specs/` tree, refreshes Spex-owned files, and
prints an agent prompt for the judgment work, including migration of a
spex 0.x tree ([scaffold-11](https://github.com/sublang-ai/spex/blob/main/specs/packages/scaffold.md#scaffold-11),
[scaffold-26](https://github.com/sublang-ai/spex/blob/main/specs/packages/scaffold.md#scaffold-26)).
The instruction files the scaffold installs tell agents to run
`npx @sublang/spex lint`, or `spex lint` where the CLI is installed
(`npm install -g @sublang/spex`)
([scaffold-56](https://github.com/sublang-ai/spex/blob/main/specs/packages/scaffold.md#scaffold-56)).

**2. Develop through playbook workflows that keep the specs in sync.**
Use the built-ins, typically `/decide` to record a decision and `/code` to
implement an intent under review, or compile your own workflow from prose
in the IDE with the [`slc`](https://github.com/sublang-ai/slc) it ships.

**3. Work in the Spex IDE**, where specs, playbook runs and compilation, and
the intent Dashboard live together. Desktop downloads are available on
[GitHub Releases](https://github.com/sublang-ai/spex-ide/releases): a macOS
M-series DMG (open it and drag Spex.app to Applications) and a Windows
x86-64 per-user installer for 64-bit Intel/AMD PCs (no WSL required).
Each release includes SHA-256 checksums. These builds are unsigned and the macOS app is not notarized;
the operating system may require approval before opening.
Desktop and server hosts require a filesystem with private POSIX
permissions or supported private Windows ACLs.
To run from source:

```sh
git clone https://github.com/sublang-ai/spex-ide.git
cd spex-ide
npm ci
npm start
```

`npm ci` fetches the packages and the first `npm start` fetches the
Electron binary, so the first run needs the network. `npm start` builds
the workspaces, rebuilds the `better-sqlite3` native module for Electron
from source, and launches the desktop app; the rebuild needs a C/C++
toolchain — the Xcode Command Line Tools on macOS, Python 3, `make` and
`g++` on Linux. Native Windows uses bundled Node SQLite and skips that ABI rebuild.
Real playbook runs need a ready coding-agent adapter: Claude Code signed
in (run `claude` once in a terminal, or set `ANTHROPIC_API_KEY`) or Codex
signed in (`codex`, or `OPENAI_API_KEY`); the SDKs in this checkout do
not sign you in. Settings → Agents shows each adapter's readiness and
what it still needs. Compiling playbooks needs only a ready adapter,
since the compiler is installed in this checkout.
The Claude, Codex and OpenCode SDKs are pinned by `package-lock.json` to
the releases Cligent tests; `npm ci` restores them, and is the app's own
repair when one is missing.

**First run.** A fresh home shows a welcome page. Choose **Add a local
project** to select an existing Git repository, or expand **Create a new
project…** in that flow to make one with a `specs/` scaffold. **Open the
Academy example** opens the included sample project. Once a project is
selected, describe your goal to the Captain; type `/` in the task field
to see the playbooks that run there and their descriptions, such as
`/decide`, `/code`, and `/review`.
Project creation and coding workflows make Git commits, so configure
`user.name` and `user.email` first. The issue and PR panels and the Dashboard's Sources on a
GitHub remote need `gh auth login`. Config and sessions live in the
Spex home — `~/.spex`, or `SPEX_HOME` — in spex repositories under
`workspace/`: each project's records in its own, and your global config at
`workspace/<you>/<you>-spex/config/playbook.config.yaml`
([storage](docs/storage.md)).

**Shared session upgrades.** Spex requires Playbook 18 for bounded session
persistence. Before upgrading a shared home, stop every older desktop, server
and Playbook CLI writer, snapshot the home, and upgrade them together.
Monolithic schema-7 sessions remain readable; continuing one requires explicit
`playbook migrate-session <id>` with configuration selecting that clone's
session store. The [storage guide](docs/storage.md#migration-and-definitions)
describes the retained originals and migration boundaries.

**Skills you can install without Spex.** The [`skills/`](https://github.com/sublang-ai/spex/tree/main/skills) folder
ships Agent Skills for any coding agent: `skill-atlas` maps the skills
you have installed — which call which, what each step reads, writes,
runs and asks — and lets you sort them into pipeline phases on a local
page; `code`, `review` and `decide` carry the built-in playbooks'
procedure as plain skills; `guard` drafts a guard with you — one rule
about a behavior, its permitted and forbidden cases in plain words,
translations of them into TLA+, their proofs, the module or the probes
that reach your code, and a kept fault it must catch — for `spex verify` to check on every change. Each ships in
English and Simplified Chinese, and the atlas's page shows a skill in
the reader's language wherever the skill ships in it.
Install one with
`npx skills add sublang-ai/spex --skill skill-atlas`
([about the skills](https://github.com/sublang-ai/spex/blob/main/docs/skills.md)).

**Guards protect a behavior you cannot afford to break.** A guard is a
test item that `spex verify` carries out, together with the files under
`guards/<its ID>/` that say how. The item lists permitted and forbidden
cases of one rule in plain words, and two or more translations, drafted
independently and compared, write the guard's items in TLA+ as the rule
and a model of what the items say each event gives.
`spex verify` rests on tools people already trust: TLC, the TLA+ model
checker, checks the model at the values the guard declares; the TLA+
proof system proves, for any values, that the model keeps the rule and
that the translations agree; and then your real code is tested against
that model, through a JavaScript module that drives it, or through
probes, small files of your own tests in your code's language, that
record each event while your tests run, so TLC judges every recorded
sequence and the report says how much of the model your tests reached.
`spex approve <guard>` records your approval of what a guard
means. A passing guard reads `Model proved, code tested`: the rule is
proved on the model, not on your code, which is only tested, and the
report lists what the result assumes.
`spex verify` needs Java 11 or later and a proof system, a `tlapm`
executable named by `SPEX_TLAPM`, which Spex does not download; without
it a guard's result is `Inconclusive`. Nothing else in Spex needs either
([guards in the CLI guide](https://github.com/sublang-ai/spex#guards-protect-critical-behavior-on-every-change)).

**Playbooks come in packages.** A project's `spex.yaml` lists the
packages it adds — specs with the skills and playbooks made from them —
from a registry, a Git repository or a folder in the project, and
`spex.lock` records the exact versions installed
([package format](specs/packages/environments.md)). Their skills reach
every agent Spex runs: a project folder's `.claude/skills` for Claude
Code and `.agents/skills` for Codex, Gemini CLI, Kimi Code and OpenCode,
and, for your global packages, the same folders in your home folder.
A package's spec is placed in the project's `specs/packages/`, beside
its own specs. A playbook runs as soon as its package is added: a
project's in that project, for everyone who pulls its `spex.yaml`, and
a global package's in every project of yours, each role played by the
player named after it until you choose another. The app ships the
built-in playbooks, `sublang/playbooks`, which hold `/code`, `/review`,
`/decide` and the others: the first start adds them as a global
package, so they run offline in every project. A project's **Packages**
tab adds, updates, removes and publishes its packages; its
**Playbooks** tab lists what runs there, the project's under its name
and the global ones under **Global**, with ✎ on a role to give it
another player there. **Playbooks**, beside **Space** and **Settings**,
does the same for your global packages.

**Publish and install through Spex Space.** Browse public packages
without an account: on a project's **Packages** tab, choose **Add…**,
search on **Registry**, pick a version and choose **Add**. Adding
installs a package, places its skills for your agents and its spec in
`specs/`, and runs the playbooks it provides. Author a workflow through
**New playbook**, compile it, and **Publish** it after signing in to the
registry with access to its org.
See the [package guide](docs/getting-started.md#install-and-use-a-package).
For a spec-only or skill package, prepare a valid folder in the
project, add it with **Add… → Folder**, then choose **Publish** on its
row. Review the preview and confirm with your registry sign-in; no
compilation or separate API token is needed. See
[publishing packages](docs/getting-started.md#publish-specs-skills-and-playbooks),
or the optional [HTTP guide](https://spex.sublang.ai/llms.txt) for automation.
Registry search lists public packages. For a known public or private
package, type its `org/name` on **Add… → Registry** with a version such
as `1.2.3` or `^1.2.3`. Private packages need a sign-in with access. The
[`spex` command line](https://github.com/sublang-ai/spex) does the same from a
terminal, with no app running.

**Optional project sync.** Sign in to a Space to sync your personal settings
and playbooks. Choose a Space on a project's row to sync its records too.
On another computer, sign in to the same account and open the project
with its working folder. Package publishing uses your registry sign-in.
Git gets the Space's credential
through Spex's own credential helper, run on the app's own runtime,
never through a remote URL, and this computer's sign-in stays in
`local/credentials.yaml`, readable by you alone
([git-host](specs/packages/git-host.md),
[DR-246](specs/decisions/246-remove-groups-and-team-servers-from-the-clients.md)).

App releases on [GitHub Releases](https://github.com/sublang-ai/spex-ide/releases)
(`app-v*` tags) build both native desktop downloads from the tagged source;
a failed platform build prevents publication. Source remains available:
check out the tag and run the commands above.
The clone commands above follow current `main`;
release tags keep their tagged behavior. In particular,
`app-v0.9.0-beta.16` predates the current Space address default, so check
the Space's address before signing in. Existing homes keep their saved
addresses.

To use Spex from another machine, run the server shell instead. It serves
the UI and the core on one port behind a token in the URL, binds loopback by
default, and prints an SSH tunnel line; a public bind needs
`--tls-cert`/`--tls-key`
([server-shell-1](specs/packages/server-shell.md#server-shell-1),
[server-shell-2](specs/packages/server-shell.md#server-shell-2)).

```sh
npm run start:server     # prints http://127.0.0.1:8137/?token=...
```

The [`spex` CLI](https://github.com/sublang-ai/spex) needs no server. It adds,
installs and publishes spec packages on a folder's own files, which the
server reads at its next use when the folder is one of its projects.

Options take the `--name=value` or `--name value` form after `--` —
`--host`, `--port` (default 8137), `--token` or `SPEX_TOKEN`, `--data-dir`
or `SPEX_HOME`, `--tls-cert`/`--tls-key`, and `--insecure` — e.g.
`npm run start:server -- --port=0`.

## Files and browser tools

Attach files with the composer's file button, paste an image, or drop files
onto the composer. The same controls work for a new conversation, a
follow-up, queued work, and playbook authoring. Files finish uploading
before submission; failed uploads can be retried, and a refused submission
keeps its text and files. A file-only message is accepted and the Captain
can ask what you want done with it. Each file may be up to 100 MiB; one
message may contain up to 16 files and 256 MiB total. The selected agent
and model determine which formats they can interpret. Attachment-bearing sessions
also require every writer sharing the store to support that format.

For browser work, open the working agent in Settings → Agents, choose
**Set up browser**, and then enable **Browser** and save. Setup checks the
execution host, downloads missing managed Chromium components, and proves
that an isolated headless browser can launch and take a screenshot.
The first download can take several minutes; setup allows up to fifteen
minutes and can be cancelled while it runs.
Checking readiness does not enable access. Conversation agent settings can
override the choice for the next turn or return to the saved setting.
Authoring uses the selected agent's saved setting and offers the same setup
check beside its selector. No MCP package or command needs to be chosen.

Use `/inspect` for a task such as “Open my local app and explain its UX with
screenshots.” It comes with the built-in playbooks and runs in every project;
to choose who plays its Inspector role, use ✎ on that role on **Playbooks**.
Enable Browser for the worker assigned to Inspect; the Captain's
routing calls stay tool-free.
Start the app first and include its
URL. Native figures returned by a supported agent appear in the conversation
and remain available when it reopens. Browser readiness is separate from
agent sign-in, model vision support, and the target app's availability.

On a remote server, the browser runs on that server: `localhost` refers to
the server, while files selected in your browser are uploaded as bytes.
A graphical desktop is unnecessary. Missing Linux libraries or a host
policy that prevents Chromium's sandbox produces a setup diagnostic;
setup installs no operating-system packages and does not weaken the sandbox.
An administrator must resolve those host prerequisites before retrying.
This Browser control does not grant control of arbitrary desktop apps.

See [Approvals and human decisions](docs/approvals.md) for one-time tool
permissions, workflow questions, Codex's access-to-Spex prompt, and OS grants.

## Repository

| Path | Purpose |
| --- | --- |
| [`specs/`](specs) | Source of truth for this repository; start at the [spec map](specs/map.md) |
| [`packages/core`](packages/core), [`packages/ui`](packages/ui) | Headless service and protocol-only web UI |
| [`apps/desktop`](apps/desktop) | Electron shell, specified in [app-shell](specs/packages/app-shell.md) |
| [`apps/server`](apps/server) | Server shell for remote browser access, specified in [server-shell](specs/packages/server-shell.md) |
| [`demo/`](demo) | Academy example and spec-package case study |

For development: `npm ci`, `npm run build`, then `npm run test:affected` runs
the suites reached by your changes, including untracked files. Run
`npm run prepush` before pushing for build, type, catalog and spec checks. Pull requests use the same affected-suite selection;
full platform checks, browser journeys and native browser acceptance gate
app releases or run on explicit request. There are no nightly checks or
duplicate runs after merging.
For a focused browser investigation, `npm run e2e` drives the served UI in
Chromium (after a one-time `npx playwright install chromium`). Maintainers use the
[release smoke checklist](docs/release-smoke.md).

### Try a local CLI change

With dependencies installed in both checkouts, run these commands from
`spex-ide`. The example assumes the CLI checkout is at `../spex`. It packs
your working tree, then gives the temporary package the CLI version selected
by the IDE's `npm ci` so that its workspaces use your changes.

```sh
stage=$(mktemp -d)
cli_version=$(cd packages/core && node -p "require('@sublang/spex/package.json').version")
(cd ../spex && npm run build && npm pack --silent --pack-destination "$stage")
tar -xzf "$stage"/*.tgz -C "$stage"
(cd "$stage/package" && npm pkg set "version=$cli_version" && npm pack --silent --pack-destination "$stage")
npm install --no-save "$stage/sublang-spex-$cli_version.tgz"
npm run check:dependencies
```

`--no-save` keeps the manifests and lockfile intact while npm reads the
locked dependency tree. Run `npm ci` in the IDE checkout to restore the
published CLI.

Contributions are welcome through
[issues](https://github.com/sublang-ai/spex-ide/issues),
[pull requests](https://github.com/sublang-ai/spex-ide/pulls), and
[Discord](https://discord.gg/XxTPjNqy9g).

Licensed under [Apache-2.0](LICENSE).
