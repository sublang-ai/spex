<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

*Specs are the new source. Spex brings them formal verification anyone
can use.*

With AI agents, what you decided the software must do lives in prompts
and chat history that vanish, and the agents test their code against
their own reading of the task.

Spex is a spec-centric development framework. It treats specs as the
source and gives them what source code has always had:

| Source code has | Specs get |
| --- | --- |
| A language with rules a compiler checks | One requirement per item in a fixed pattern, each with an ID others cite; `spex lint` checks them |
| Version control and review | Plain Markdown in `specs/`, with the decisions behind it; Claude Code, Codex, Gemini CLI, Kimi Code and OpenCode are told to read it before coding and update it with the code |
| Libraries and a package manager | Spec packages, with the skills built on them: `spex add`, `spex publish` |
| Tests | **Formal verification**: `spex verify` |

## Formal verification anyone can use

Formal verification proves a rule for every case, where a test tries a
few. It used to take a specialist. With Spex you need no formal
methods: pick a spec you cannot afford to break, and

- **you** state the rule and a few cases in plain words, answer a
  question where the rule turns out ambiguous, and approve;
- **agents** write the rest: the model, an exact description of the
  behavior in TLA+, a mathematical language (not an AI model), and its
  proofs;
- **mature TLA+ tools** judge it: the model checker TLC and the TLA+
  proof system. No agent takes part in a check.

What you get, each time `spex verify` runs:

- the rule **proved on the model for any values**;
- your **real code tested against the model**, step by step, in any
  language;
- a **kept fault**, a deliberate bug the check must catch, so you know
  the check bites;
- a failed check when the spec, the model or the code's connection
  changes without your approval.

Agents write the model from the spec alone, independently, before any
of them reads the code, so it cannot inherit the code's mistakes. The
report says what was proved, what was tested and what it assumes: the
model is proved; the code is tested, never called proved. Specs,
models, proofs and your approval are plain files in Git.

## Quick start

With Node.js 22.15 or later, in your project's folder:

```sh
npm install -g @sublang/spex     # or run with npx @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

**1. Work from specs.** Give your agent a task. The scaffold includes a
starter one:

```text
Complete IR-000
```

From then on, ask for changes as usual: the agent reads the specs
first and keeps them and the code in agreement.

**2. Formally verify an item you cannot afford to break.** Install the
`guard` skill and name the behavior. `spex verify` needs Java 11 or later and
the TLA+ proof system ([setup](docs/guards.md#what-spex-verify-needs)).

```sh
npx skills add sublang-ai/spex --skill guard
```

```text
Guard this: an install never overwrites a spec file the user edited.
```

The agent takes you through the whole verification:

| Step | Who | What happens |
| --- | --- | --- |
| 1. State the rule | You and the agent | The behavior becomes a spec item, the rule, with cases in plain words: what the code may do and what it must never do |
| 2. Model it | Independent agents | Each writes the items in TLA+ from the spec alone, before any agent reads the code |
| 3. Settle differences | You | TLC compares the models and checks every state at a few declared values. Where two differ, it prints the shortest example and one question; your answer becomes a case or a clearer item |
| 4. Prove | An agent and the proof system | The agent writes proofs; the proof system accepts them only if the rule holds on the model for any values |
| 5. Connect the code | The agent | It reads the code only now, connects the model's events to the real code, and plants a kept fault: a deliberate bug the guard must catch |
| 6. Check and approve | `spex verify`, then you | The real code is tested against the model and the kept fault is caught; you record approval with `spex approve` |

**3. See the result.** This repository guards that same rule as the
spec item `environments-58`. Two of its cases:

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
On the model: TLC 2.19 checked every state the model of translation a reaches: 11 states, 99 steps
Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
On the code: 99 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
Result: Model proved, code tested
Kept fault recorded-overwritten: caught at step 3 of the permitted case "an edit survives an update"
     the model gives derived=none kept=edited-copy other=false
     the code gave   derived=2.0.0 kept=none other=false
     forbidden by the rule
Passes
```

A translation is one agent's model. [Guards](docs/guards.md) explains
every line of the report.

**4. Keep it true.** Run `spex verify` in CI. It fails when the code
breaks the rule, and when the rule, a model or the connection to the
code changes without your approval.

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
