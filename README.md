<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

*The essential spec layer AI agents need to build software reliably.*

Spex is a command-line tool that keeps a project's requirements and
design in a `specs/` folder its AI coding agents read and follow. It
does three things:

- **Specs.** It starts the `specs/` tree, points Claude Code, Codex,
  Gemini CLI, Kimi Code and OpenCode at it, and checks its structure.
- **Packages.** It installs and publishes spec packages: specs with the
  skills and playbooks made from them.
- **Guards.** It checks that a behavior you cannot afford to break still
  holds, on every change.

For the graphical app, see [Spex IDE](https://github.com/sublang-ai/spex-ide).

## Quick start

With Node.js 22.15 or later, in your project's folder:

```sh
npm install -g @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

Then give your coding agent its first task:

```text
Complete IR-000
```

To try it without installing, run `npx @sublang/spex scaffold`.

## What you can do

| To | Run | Guide |
| --- | --- | --- |
| Start, check and update `specs/` | `spex scaffold`, `spex lint` | [Scaffolding and linting specs](docs/specs.md) |
| Use packages in a project | `spex search`, `add`, `install`, `update`, `list`, `remove` | [Spec packages](docs/packages.md) |
| Publish a package of your own | `spex export`, `publish`, `login` | [Spec packages](docs/packages.md#use-and-publish-packages) |
| Protect a critical behavior | `spex verify`, `spex approve` | [Guards](docs/guards.md) |
| Give any agent the shipped skills | `npx skills add sublang-ai/spex --skill <name>` | [Skills](docs/skills.md) |

`spex --help` lists every command, and `spex <command> --help` its
options. `spex verify` alone also needs Java 11 or later and the TLA+
proof system ([what it needs](docs/guards.md#what-spex-verify-needs)).

## Documentation

- Guides: [specs](docs/specs.md), [packages](docs/packages.md),
  [guards](docs/guards.md), [skills](docs/skills.md) and
  [upgrading from an earlier release](docs/upgrading.md).
- Specs: this repository's own [`specs/`](specs/map.md) are the source of
  truth for every behavior the guides describe.
- Releases: the [changelog](CHANGELOG.md).

## Development

```sh
git clone https://github.com/sublang-ai/spex.git
cd spex
npm ci
npm run build
npm test
```

`npm run test:scripts` covers the skills and release tooling, and
`npm run test:skill-atlas` the Skill Atlas page after
`npx playwright install chromium`.
`npm install --global "$(npm pack --silent)"` installs your build as
`spex`.

## Contributing

Issues and pull requests are welcome
([issues](https://github.com/sublang-ai/spex/issues),
[pull requests](https://github.com/sublang-ai/spex/pulls)), and so is
discussion on [Discord](https://discord.gg/XxTPjNqy9g).

## License

[Apache-2.0](LICENSE)
