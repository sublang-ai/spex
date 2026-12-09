<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

*The spec layer for reliable AI coding, with formal verification built in.*

AI agents write code fast, but they forget what the software must do,
and the tests they write check what their code does, not what it should.

Spex keeps what the software must do in a `specs/` folder in your
repository. Your agents read it before they code and keep it in step
with the code. For the few behaviors you cannot afford to break, the
same spec is proved on a model and your real code is tested against
that model, on every change.

| Problem | What Spex does |
| --- | --- |
| Agents lose the intent between sessions | Requirements and decisions live in `specs/`, and Claude Code, Codex, Gemini CLI, Kimi Code and OpenCode are told to read and update them |
| Specs drift and turn vague | One requirement per item, each with an ID others cite; `spex lint` checks the structure and every citation |
| Agent-written tests repeat the code's mistakes | A guard is drafted from the spec alone, by independent agents, before any of them reads the code |
| Tests cover only the inputs someone thought of | The rule is proved for any values on a model, and the code is tested against that model |
| Every project starts from nothing | Specs and the skills built on them install as packages |

## Why trust it

- **Mature tools do the judging.** The TLA+ model checker TLC and the
  TLA+ proof system decide, not Spex and not a language model.
- **Repeatable.** No agent takes part in a check and nothing is random.
- **Any language.** Code is driven through an interface it already has,
  or observed by probes inside its own tests.
- **Plain files in Git.** Specs, models, proofs and your approval are
  committed and show up in review.
- **Honest results.** A report says what was proved, what was tested
  and what it still assumes. It never claims your code is proved.

## Quick start

### 1. Specs your agents follow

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

It reads the intent record and the specs it cites, then does the work.
To try it without installing, run `npx @sublang/spex scaffold`.

### 2. Guard a behavior you cannot afford to break

A guard takes one spec item, the rule, through formal verification.
`spex verify` needs Java 11 or later and the TLA+ proof system
([setup](docs/guards.md#what-spex-verify-needs)).

```sh
npx skills add sublang-ai/spex --skill guard
```

Then ask your agent, for example:

```text
Guard this: an install never overwrites a spec file the user edited.
```

| Step | Who | What happens |
| --- | --- | --- |
| 1. State the rule | You and the agent | The rule becomes a spec item, with cases in plain words: what the code may do and what it must never do |
| 2. Translate | Independent agents | Each writes the items in TLA+ from the spec alone, before any agent reads the code |
| 3. Settle differences | You | Where two translations differ, TLC prints the shortest example and one question; your answer becomes a case or a clearer item |
| 4. Prove | An agent and the proof system | TLC checks every state of the model at a few declared values; the proof system proves the rule for any values |
| 5. Connect the code | The agent | It reads the code only now, drives or observes the real code, and plants a kept fault the guard must catch |
| 6. Check and approve | `spex verify`, then you | The real code is tested against the model and the kept fault must be caught; you record approval with `spex approve` |

This repository guards that rule itself. Two of its cases:

```markdown
- permitted — an edit survives an update: an install places the `kit` spec of
  `acme/kit` 1.0.0, the reader edits the file, and an install runs with the
  lock at 2.0.0; the reader's text still stands;
- forbidden — an update overwrites an edit: the same three steps, ending with
  2.0.0's spec standing at the path;
```

`spex verify environments-58` reports, shortened:

```text
Cases, without the code: each of 3 translations allows the 10 permitted cases and forbids the 6 forbidden cases
Translations against each other: 3 translations, in agreement at every step TLC reached
On the model: TLC 2.19 checked every state the model of translation a reaches: 11 states, 99 steps
Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
On the code: 99 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
Result: Model proved, code tested
Kept fault recorded-overwritten: caught at step 3 of the permitted case "an edit survives an update"
  3. install holds=2.0.0 providing=true
     the model gives derived=none kept=edited-copy other=false
     the code gave   derived=2.0.0 kept=none other=false
     forbidden by the rule
Passes
```

Run `spex verify` in CI. It fails when the code breaks the rule, and
when the rule, a translation or the connection to the code changes
without your approval. [Guards](docs/guards.md) explains every line of
the report.

## What you can do

| To | Run | Guide |
| --- | --- | --- |
| Start, check and update `specs/` | `spex scaffold`, `spex lint` | [Specs](docs/specs.md) |
| Protect a critical behavior | `spex verify`, `spex approve` | [Guards](docs/guards.md) |
| Use packages in a project | `spex search`, `add`, `install`, `update`, `list`, `remove` | [Packages](docs/packages.md) |
| Publish a package of your own | `spex export`, `publish`, `login` | [Packages](docs/packages.md#use-and-publish-packages) |
| Give any agent the shipped skills | `npx skills add sublang-ai/spex --skill <name>` | [Skills](docs/skills.md) |

`spex --help` lists every command. This repository's own
[`specs/`](specs/map.md) are the source of truth for every behavior the
guides describe. See also
[upgrading from an earlier release](docs/upgrading.md), the
[changelog](CHANGELOG.md) and the graphical app,
[Spex IDE](https://github.com/sublang-ai/spex-ide).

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
