<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex: the spec layer that brings formal verification to everyday AI coding

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/review-gap-dark.svg">
  <img align="right" width="380" src="docs/assets/review-gap-light.svg" alt="AI-generated code grows fast while human review and testing stays flat; the gap is under-verified change">
</picture>

AI generates code faster than anyone can review it, and it writes the tests too, against its own reading of the task.
Slop piles up, quality decays, and one incident can cost more than the speed gained.

**Specs are the new source.** Software development used to be code-centric.
Now it is becoming *spec-centric*: you decide what the software must do, and agents code from that.

**The specs you cannot afford to break need formal verification.**
Tests sample, but formal verification covers every case.
It used to take scarce specialists and prohibitive effort.
LLMs now cut that cost sharply, and Spex brings it into your daily development.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/coverage-dark.svg">
  <img src="docs/assets/coverage-light.svg" alt="Tests visit a sample of the states and miss the bug. Formal verification covers every state and finds the bug, with the shortest path to it">
</picture>

With Spex, your agents can go full speed ahead while your red lines hold.

## How it works

**A spec layer for spec-driven development and formal verification.**
Specs are Markdown files in `specs/`.
Each file is a *spec package*: a set of *spec items*, each stating one requirement under a stable ID.
You can:

- write packages to guide AI coding;
- derive them from existing code;
- publish and reuse them like libraries.

A package states its behavior, then how that behavior is verified.
From a `payments` package, for example:

```markdown
## External Behavior

### payments-2

While an order has been charged [[payments-1](#payments-1)], when a payment
for that order is requested, the shop shall charge nothing.

## Verification

### payments-3

`spex verify` shall find that an order is never charged twice [[payments-2](#payments-2)], by these cases:

- permitted — a first payment charges once: a payment is requested for an
  order; the order has been charged once;
- permitted — a retry charges nothing: a payment is requested for an order
  twice; the order has still been charged once;
- forbidden — a retry charges again: the same two steps, ending with the
  order charged twice;
- permitted — a retry after a failed update charges nothing: a payment is
  requested for an order and the shop fails to record it as paid; a payment
  is requested again; the order has still been charged once.
```

**Guard a rule by formal verification.**
A *rule* is a spec item your software must never break.
To *guard* it is to verify it formally on a model and validate your code against that model.
In the package above, you can choose `payments-2` as the rule to guard.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/formal-verification-dark.svg">
  <img src="docs/assets/formal-verification-light.svg" alt="Guarding a rule in seven steps: you choose the rule; the agents make it exact and write its cases, and you approve them; agents write the model; mature tools model-check it, check the proofs and validate the real code; from then on spex verify keeps the guard in step with every change, and you approve only the rule and cases">
</picture>

1. **Choose the rule**: you name a spec item, or say the rule in your own words.
2. **Make the rule exact.**
  Agents reword the spec item you chose where it is loose, or add an item for the rule you stated.
  Then they write *cases* in the Verification section: plain sentences of what the rule permits and forbids, like those in `payments-3`.
  You approve the rule and cases: the only part of a guard that needs your approval.
3. **Compose the model.**
  Agents read the code, with the specs as reference, and describe the behavior of the code concerning the rule in TLA+, a language for specifying systems exactly.
  The model follows the steps the code takes that the rule depends on, and every way each step can end, such as a failed write to the database.
4. **Model-check.**
  The model checker TLC tries every sequence of steps the model allows in a finite setup (for `payments-2`, two orders).
  If a sequence breaks the rule, it shows the shortest one.
5. **Prove.**
  Agents write proofs.
  The TLA+ proof system accepts them only if no sequence of the model's steps breaks the rule, in a setup of any size (for `payments-2`, any number of orders).
6. **Validate the code.**
  Agents use your tests, or add tests of their own, to run your real code and record each step the rule depends on.
  Each recorded step is checked against the model.
  A *kept fault*, a bug made on purpose and saved as a patch, is applied to a copy of the code and must be caught, which shows the check can fail.
7. **Continuous verification.**
  From then on, `spex verify` keeps the guard in step with your code on every change.
  When the code changes, agents update the model, proofs and tests, and the tools check them again.
  Checks that a change cannot affect are not repeated.

When a change makes your code behave differently from the model, step 6 fails wherever the tests run that behavior.
If the change is a bug, fix the code.
If it is intended and the rule still holds, the agents update the model, proofs and tests on their own.
If the rule or its cases must change, you change them with the agents and approve them again.

Agents write the model, proofs and tests, but no AI judges them:
Spex, TLC and the TLA+ proof system do. The approach is known as lightweight formal methods [[1]],
[[2]].

**Advantages.**

- **Plain language.** Rules and cases are ordinary sentences, so the
  person who owns a requirement can confirm it, engineer or not.
- **Low cost.** Agents do the specialist work. Your part is to
  settle the rule and its cases.
- **Any programming language.** The tests can be written in your
  code's own language and run with the rest of your tests.
- **Fits existing systems.** No rewrite and no change to production
  code: a guard runs only in tests.
- **Continuous verification.** One command in CI rechecks every
  change, so a rule stays guarded as the code evolves.

## Quick start

With Node.js 22.15 or later, in your project's folder (Claude Code,
Codex, Gemini CLI, Kimi Code and OpenCode are supported):

```sh
npm install -g @sublang/spex     # or run with npx @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

### Develop from specs

In spec-driven development, the specs, not the code, say what the software must do and why.
Your agents write them with you, in three kinds of files under `specs/`:

- *decision records* in `specs/decisions/`: the requirements, architecture and design choices you settle with them;
- *intent records* in `specs/intents/`: a piece of work, broken into tasks;
- *spec packages* in `specs/packages/`: the behavior the code must have.

The instruction files from `spex scaffold` tell your agents to read the specs before changing the code and to keep the two in agreement.
There is no fixed process: use the parts you need.

Give your agent a task. The scaffold includes a starter intent record, IR-000:

```text
Complete IR-000
```

From then on, ask for changes as usual: the agent records new decisions and intents, updates the packages, and changes the code to match.

### Guard a quality red line

A quality red line is a rule your software must never break: no
double charge, no release without approval, no quota exceeded, no
access to another tenant's data. Start with one that is costly to
break, fits in one sentence and involves code your tests can run.

Install Java 11 or later and the TLA+ proof system, which `spex
verify` needs ([setup](docs/guards.md#what-spex-verify-needs)). Then
add the `guard` skill, the instructions your agent follows to guard a
rule, and name the rule:

```sh
npx skills add sublang-ai/spex --skill guard
```

```text
Guard this: an order is never charged twice.
```

The agent takes you through the flow above. Here is a run on the
`payments` items, for a shop that charges through a payment gateway and
records paid orders in its database.

**The code:**

```js
async pay(orderId) {
  if (await this.#orders.isPaid(orderId)) return;
  await this.#gateway.charge(orderId, { idempotencyKey: `pay-${orderId}` });
  await this.#orders.markPaid(orderId);
}
```

If the database write fails, the order is charged but not marked paid,
and a retry reaches the gateway again. The idempotency key makes the
gateway charge nothing the second time.

**The model**, composed from that code and drawn for one order:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/payments-model-dark.svg">
  <img width="660" src="docs/assets/payments-model-light.svg" alt="The model for one order. It starts not charged. Pay charges it once and marks it paid; if the write of the paid mark fails, the order is charged but not marked paid. Pay on such an order charges nothing and marks it paid, or, if the write fails again, charges nothing. Pay on a paid order charges nothing">
</picture>

The proof shows that no sequence of these steps, with any number of
orders and failed writes, charges an order twice.

**The kept fault:** a patch that drops the idempotency key, so a retry
after a failed write charges the order again.

**The report** of `spex verify payments-3`, shortened. It calls each
version of the model a *translation*; a guard needs two or more that
agree. Here one agent wrote all three, and each file says so. The last
block shows the kept fault being caught, which a pass requires.

```text
Cases, without the code: each of 3 translations allows the 3 permitted cases and forbids the 1 forbidden case
Translations against each other: 3 translations, in agreement at every step TLC reached
On the model: TLC 2.19 checked every state the model of translation a reaches: 9 states, 36 steps; the rule applied at 24 steps
Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b and c agree with a
On the code: 36 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
Result: Model proved, code tested
Kept fault retry-charges-again: caught at step 2 of the permitted case "a retry after a failed update charges nothing"
  1. pay order=order-a write=fails -> charged=1
  2. pay order=order-a write=works
     the model gives charged=1
     the code gave   charged=2
     forbidden by the rule
Does not pass — not approved
```

Only you can approve the rule and its cases: run `spex approve payments-3`, then
`spex verify payments-3` again, and the guard's block ends with
`Passes`. The report never calls the code proved: the rule is
proved on the model, and the code is validated against the model
("code tested" in the report's words). The full report lists every
assumption.

### Recheck every change in CI

Run `spex verify` in CI after lint and tests, with Java, the proof
system and a coding agent available there. When the code changes,
agents update the model, proofs and tests, and the tools check them
again. It fails when the code breaks the rule, when the kept fault is
no longer caught, and when the rule or its cases change without your
approval.

This repository guards its own rules the same way:
[`guards/`](guards). [Guards](docs/guards.md) explains every line of
the report.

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

## References

[1]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3"
[2]: https://www.usenix.org/conference/nsdi25/presentation/howard "Smart Casual Verification of the Confidential Consortium Framework"

1. Bornholt et al.,
   [Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3](https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3),
   SOSP 2021.
2. Howard et al.,
   [Smart Casual Verification of the Confidential Consortium Framework](https://www.usenix.org/conference/nsdi25/presentation/howard),
   NSDI 2025.
