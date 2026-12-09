<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

**A spec layer that brings formal verification to everyday AI coding.**

AI writes code faster than anyone can review it, and it writes the
tests too. So the code is checked against the AI's own reading of the
task, slop piles up unread, and the rules you can never break (charge
once, never leak another tenant's data) are protected by hope. One
accident can cost more than all the speed gained.

Spex makes **specs the source**: what the software must do, one plain
sentence per requirement, kept in your repository. Agents code from
them. The few you cannot afford to break get **formal verification**:
the rule is proved on a model for every input, and your real code is
tested against that model on every change. No specialist needed.

```mermaid
flowchart LR
  you(["<b>You</b><br/>the rule and a few cases,<br/>in plain words"]) --> spec["<b>Spec item</b><br/>in specs/"]
  spec --> model["<b>Models</b> in TLA+<br/>agents write them from the<br/>spec alone, never from the code"]
  model --> proof["<b>Proved</b> for every input<br/>by TLC and the TLA+ proof system"]
  model --> code["<b>Your real code</b><br/>tested against the model"]
  proof --> result{{"<b>spex verify</b><br/>Model proved, code tested"}}
  code --> result
```

## Why it works

**Tests sample; a proof covers every input.** Spex takes the
lightweight route to formal verification: prove the rule on a small
model, then test the real code against that model. It is the route
published for
[Amazon S3](https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3)
and
[Microsoft's CCF](https://www.usenix.org/conference/nsdi25/presentation/howard).
Spex makes it an everyday step:

| | Tests and review | Traditional formal verification | Spex |
| --- | --- | --- | --- |
| Covers | The paths the tests happen to reach | Every state, for any values | The model: every state, for any values. The real code: tested against the model |
| Needs | Reviewers, who fall behind as AI delivers more | Scarce specialists | You, to confirm the meaning in plain words. Agents draft the model and the proofs |
| Asks of your code | Nothing | Often a special language or a rewrite | Nothing: it runs only in tests, on code in any language |
| Each later change | More to review | Specialists maintain the proofs | One command; the tools recheck everything |
| The result says | "Tests pass" | "Proved" | What was proved, what was tested and what is assumed, line by line |

- **Agents draft, you confirm, tools judge.** The model checker TLC
  and the TLA+ proof system decide every check. No agent or LLM takes
  part in one, so a pass is not an AI's opinion.
- **The model cannot copy the code's mistakes.** It is written from
  the spec before any agent reads the code, by two or more agents
  whose models must agree.
- **It catches problems at three moments:** a rule that contradicts
  itself or can be read two ways, before any code; code that breaks
  the rule, during development; a later change that breaks it, before
  merge.
- **The check proves it can fail.** Each guard keeps a deliberate bug,
  and passes only while the check still catches it.
- **It fits what you have.** One command, locally and in CI, after
  lint and tests. No service, no account, no change to production
  code.

Specs and verification are one system. Specs get what source code has
always had, and more:

| Source code has | Specs get |
| --- | --- |
| Tests, which try a few cases | Formal verification of the critical ones: `spex verify` |
| A syntax a compiler checks | One requirement per item, each with an ID: `spex lint` |
| Version control and review | Markdown in `specs/`, which agents read before coding and update with the code |
| Libraries and a package manager | Spec packages, with the skills built on them: `spex add`, `spex publish` |

## Quick start

With Node.js 22.15 or later, in your project's folder (Claude Code,
Codex, Gemini CLI, Kimi Code and OpenCode are supported):

```sh
npm install -g @sublang/spex     # or run with npx @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

### 1. Work from specs

Give your agent a task. The scaffold includes a starter one:

```text
Complete IR-000
```

From then on, ask for changes as usual: the agent reads the specs
first and keeps them and the code in agreement.

### 2. Guard a rule you cannot afford to break

Good first rules cost money or trust when broken, can be said in one
sentence and can be reached by a test: charges and refunds, approvals,
quotas, retries, state changes, data isolation.

Install the `guard` skill and name the rule. `spex verify` needs Java
11 or later and the TLA+ proof system
([setup](docs/guards.md#what-spex-verify-needs)).

```sh
npx skills add sublang-ai/spex --skill guard
```

```text
Guard this: an order is never charged twice.
```

The agent takes you through six steps. Here they are on a shop with
one operation, `pay`:

| Step | Who | What happens |
| --- | --- | --- |
| 1. State the rule | You and the agent | The rule becomes a spec item, with cases in plain words |
| 2. Model it | Independent agents | Each writes the items in TLA+ from the spec alone |
| 3. Settle differences | TLC, then you | TLC compares the models and checks every state. Where two differ, you get the shortest example and one question |
| 4. Prove | An agent and the proof system | The agent writes proofs. The proof system accepts them only if the rule holds on the model for any values |
| 5. Connect the code | The agent | Only now it reads the code, connects `pay` to the model and plants a deliberate bug to keep |
| 6. Check and approve | `spex verify`, then you | The real code is tested against the model, the kept bug is caught, and you approve |

**The rule**, as a spec item, and the cases you confirm:

```markdown
### payments-2

While an order is paid, when a payment for that order is requested,
the shop shall charge nothing and leave the order paid.
```

```markdown
- permitted — a retry charges nothing: a payment is requested for an order
  twice; the order has still been charged once;
- forbidden — a retry charges again: the same two steps, ending with the
  order charged twice;
```

**The model** the agents write and the tools prove, drawn here for one
order:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> NotPaid
  NotPaid --> Paid: pay, charged once
  Paid --> Paid: pay, charged nothing
```

**The code**, and the kept bug: a patch that deletes the first line of
`pay`.

```js
pay(orderId) {
  if (this.#paid.has(orderId)) return;
  this.#gateway.charge(orderId);
  this.#paid.add(orderId);
}
```

**The result.** `spex verify payments-3` reports, shortened:

```text
Cases, without the code: each of 3 translations allows the 3 permitted cases and forbids the 1 forbidden case
Translations against each other: 3 translations, in agreement at every step TLC reached
On the model: TLC 2.19 checked every state the model of translation a reaches: 4 states, 8 steps
Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
On the code: 8 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
Result: Model proved, code tested
Kept fault retry-charges-again: caught at step 2 of the permitted case "a retry charges nothing"
  1. pay order=order-a -> charged=1
  2. pay order=order-a
     the model gives charged=1
     the code gave   charged=2
     forbidden by the rule
```

A translation is one agent's model. TLC checked the model with two
orders; the proof holds for any number of them. The report never calls
tested code proved: the model is proved, the code is tested, and every
assumption is listed.

The last line reads `Does not pass — not approved` until you run
`spex approve payments-3`. Approval is yours alone; then it reads
`Passes`.

### 3. Keep it true

Run `spex verify` in CI, after lint and tests. It fails when the code
breaks the rule, and when the rule, a model or the connection to the
code changes without your approval.

This repository guards its own rules the same way:
[`guards/`](guards). [Guards](docs/guards.md) explains every line of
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
