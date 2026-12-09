<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

**A spec layer that brings formal verification to everyday AI coding.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/review-gap-dark.svg">
  <img align="right" width="380" src="docs/assets/review-gap-light.svg" alt="AI-written code grows fast while human review and testing stays flat; the gap is unreviewed change">
</picture>

AI writes code faster than anyone can review it, and it writes the
tests too. So the code is checked against the AI's own reading of the
task, slop piles up unreviewed, and the rules you can never break
(charge once, never show one customer another's data) are protected by
hope. One incident can cost more than the speed gained.

**Specs are the new source.** Software development used to be
code-centric: people wrote the code, and reading it was how quality
was kept. Now agents write the code, and development is spec-centric:
you decide what the software must do, one plain sentence per
requirement, kept in your repository, and agents code from that.

**The specs you cannot afford to break get formal verification.**
Agents restate the rule as a *model*: a few dozen lines of precise
logic, not an AI model. Mature tools prove the rule on that model for
every input, then validate your real code against the model on every
change.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/formal-verification-dark.svg">
  <img src="docs/assets/formal-verification-light.svg" alt="Adding formal verification to a rule: you choose the rule; agents write models from the spec; mature tools prove the rule on the model and validate the real code against it; you approve, and spex verify rechecks every change">
</picture>

## Why it works

**Tests sample; a proof covers every input.** Spex follows lightweight
formal methods: check a small model of the rule, then validate the
real code against that model, as published for
[Amazon S3](https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3)
and
[Microsoft's CCF](https://www.usenix.org/conference/nsdi25/presentation/howard).
Spex adds a proof of the rule on the model, and has agents do the
specialist's work.

| | Tests and review | Traditional formal verification | Spex |
| --- | --- | --- | --- |
| Covers | The paths the tests happen to reach | Everything, for every input | The model: proved for every input. The real code: validated against the model, on every step the model can take |
| Needs | Reviewers, who fall behind as AI delivers more | Scarce specialists | You, to confirm the meaning in plain words. Agents draft the model and the proofs |
| Asks of your code | Nothing | Often a special language or a rewrite | No rewrite, in any language: it runs only in tests, driving the code or recording it from your own tests |
| Each later change | More to review | Specialists maintain the proofs | One command rechecks everything |
| The result says | "Tests pass" | "Proved" | What was proved, what was validated and what is assumed, line by line |

- **Tools judge, not AI.** The models are in TLA+, a language for
  describing behavior exactly. Its model checker TLC and its proof system
  decide every check; no agent or LLM takes part in one.
- **The model is not drawn from the code.** Independent agents write
  it from the spec before any of them reads the code, and their models
  must agree. Where they differ, your rule was ambiguous, and you
  settle it before it becomes a bug.
- **Validation is not hand-picked tests.** Every step the model can
  take is replayed on your real code, and the proved model, not the
  AI, says what the answer must be.
- **The check proves it can fail.** Each guarded rule keeps a
  deliberate bug, the *kept fault*, and passes only while the check
  still catches it.

## Quick start

With Node.js 22.15 or later, in your project's folder (Claude Code,
Codex, Gemini CLI, Kimi Code and OpenCode are supported):

```sh
npm install -g @sublang/spex     # or run with npx @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

### 1. Work from specs

Give your agent a task. The scaffold includes a starter one, the
intent record IR-000:

```text
Complete IR-000
```

From then on, ask for changes as usual: the agent reads the specs
first and keeps them and the code in agreement.

### 2. Guard a rule you cannot afford to break

Good first rules cost money or trust when broken, fit in one sentence
and can be reached by a test: charges and refunds, approvals, quotas,
retries, state changes, data isolation.

Install the `guard` skill and name the rule. `spex verify` needs Java
11 or later and the TLA+ proof system
([setup](docs/guards.md#what-spex-verify-needs)); there is no service
and no account.

```sh
npx skills add sublang-ai/spex --skill guard
```

```text
Guard this: an order is never charged twice.
```

Or name an item your specs already hold: `Guard payments-2`.

The agent takes you through six steps:

| Step | Who | What happens |
| --- | --- | --- |
| 1. State the rule | You and the agent | You name a spec item or say the rule; it becomes a spec item with cases in plain words |
| 2. Model it | Independent agents | Each writes the rule as a TLA+ model, from the spec alone |
| 3. Settle differences | TLC, then you | TLC compares the models and model-checks every state. Where two differ, you get the shortest example and one question |
| 4. Prove | An agent and the proof system | The agent writes proofs. The proof system accepts them only if the rule holds on the model for every input |
| 5. Connect the code | The agent | Only now it reads the code, connects it to the model and plants the kept fault |
| 6. Check and approve | `spex verify`, then you | The real code is validated against the model, the kept fault is caught, and you approve |

Here is a real run, on a shop with one operation, `pay`.

**The rule** is the spec item `payments-2`:

```markdown
While an order is paid, when a payment for that order is requested,
the shop shall charge nothing and leave the order paid.
```

**The cases** you confirm, two of four. They live in the guard's own
item, `payments-3`:

```markdown
- permitted — a retry charges nothing: a payment is requested for an order
  twice; the order has still been charged once;
- forbidden — a retry charges again: the same two steps, ending with the
  order charged twice;
```

**The model** the agents write, drawn here for one order:

```mermaid
stateDiagram-v2
  direction LR
  state "Not paid" as NotPaid
  [*] --> NotPaid
  NotPaid --> Paid: pay, charged once
  Paid --> Paid: pay, charged nothing
```

**The code**, and the kept fault: a patch that deletes the first line
of `pay`.

```js
pay(orderId) {
  if (this.#paid.has(orderId)) return;
  this.#gateway.charge(orderId);
  this.#paid.add(orderId);
}
```

**The result.** In the report, a translation is one agent's model. TLC
model-checks it with two orders; the proof covers any number of them.
The last block shows the kept fault being caught, as a pass requires.
`spex verify payments-3` reports, shortened:

```text
Cases, without the code: each of 3 translations allows the 3 permitted cases and forbids the 1 forbidden case
Translations against each other: 3 translations, in agreement at every step TLC reached
On the model: TLC 2.19 checked every state the model of translation a reaches: 4 states, 8 steps; the rule applied at 4 steps
Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
On the code: 8 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
Result: Model proved, code tested
Kept fault retry-charges-again: caught at step 2 of the permitted case "a retry charges nothing"
  1. pay order=order-a -> charged=1
  2. pay order=order-a
     the model gives charged=1
     the code gave   charged=2
     forbidden by the rule
Does not pass — not approved
```

Only you can approve: run `spex approve payments-3` and the last line
reads `Passes`. The report never calls the code proved: the model is
proved, the code is validated against it ("code tested" in the
report's words), and the full report lists every assumption.

### 3. Keep it true

Run `spex verify` in CI after lint and tests, with Java and the proof
system installed there. It fails when the code breaks the rule, when
the kept fault is no longer caught, and when the rule, a model or the
connection to the code changes without your approval.

This repository guards its own rules the same way:
[`guards/`](guards). [Guards](docs/guards.md) explains every line of
the report.

## Specs are the new source

Specs get what source code has always had, and more:

| Source code has | Specs get | Run | Guide |
| --- | --- | --- | --- |
| Tests, which try a few cases | Formal verification of the critical ones | `spex verify`, `spex approve` | [Guards](docs/guards.md) |
| A syntax a compiler checks | One requirement per item, each with an ID, in Markdown under `specs/` | `spex scaffold`, `spex lint` | [Specs](docs/specs.md) |
| Libraries and a package manager | Spec packages, to use and to publish | `spex search`, `add`, `install`, `update`, `list`, `remove`, `export`, `publish`, `login` | [Packages](docs/packages.md) |
| Tools that work on it | Skills any agent can run | `npx skills add sublang-ai/spex --skill <name>` | [Skills](docs/skills.md) |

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
