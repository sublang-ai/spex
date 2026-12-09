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

AI generates code faster than anyone can review it, and it writes the
tests too. So the code is checked only against the AI's own reading of
the task. Slop piles up, quality red lines go
unguarded, and one incident can cost more than the speed gained.

**Specs are the new source.** Software development used to be
code-centric. Now it becomes *spec-centric*: you decide what the software
must do, and agents code from that.

**The specs you cannot afford to break need formal verification.**
Agents abstract the behavior of your code into a *model*: a few dozen
lines of precise logic. Mature tools prove the rule on the model for
every input, then validate your real code against the model on every
change.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/coverage-dark.svg">
  <img src="docs/assets/coverage-light.svg" alt="Tests visit a sample of the states and miss the bug. Formal verification covers every state and finds the bug, with the shortest path to it">
</picture>

**Tests sample. Formal verification covers every case.** It used to
take scarce specialists, so it stayed out of everyday software. LLMs
now cut that cost sharply, and Spex puts it to work in your daily
development.

## How it works

**The spec layer for spec-driven development and formal verification.**
Specs are Markdown files in `specs/`. Each file is a *spec package*: a
set of *spec items*, each stating one requirement in one sentence
under a stable ID. You can:

- write packages to guide AI coding;
- derive them from existing code;
- publish and reuse them like libraries.

A package states its behavior, then how that behavior is verified. From
a `payments` package:

```markdown
## External Behavior

### payments-2

While an order is paid [[payments-1](#payments-1)], when a payment for that
order is requested, the shop shall charge nothing and leave the order paid.

## Verification

### payments-3

When `spex verify` checks payments requested for the shop's orders, it shall
find that the code keeps the rule that a paid order is never charged again
[[payments-2](#payments-2)] at every step it tries, reading the rule by these
cases:

- permitted — a first payment charges once: a payment is requested for an
  order; the order has been charged once;
- permitted — a retry charges nothing: a payment is requested for an order
  twice; the order has still been charged once;
- forbidden — a retry charges again: the same two steps, ending with the
  order charged twice;
- permitted — orders are charged separately: a payment is requested for one
  order and then for another; each has been charged once.
```

**Guard a rule by formal verification.** A *guard* is all the work
that formally verifies one rule and validates your code against it.
Take the package above: you choose `payments-2` as the rule to guard.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/formal-verification-dark.svg">
  <img src="docs/assets/formal-verification-light.svg" alt="Guarding a rule in seven steps: you choose the rule; you and the agents make it exact and write its cases; agents write the model; mature tools model-check it, check the proofs and validate the real code; you approve, and spex verify rechecks every change">
</picture>

1. **Choose the rule**: name a spec item, or say the rule in your own
   words.
2. **Make the rule exact.** Agents reword the spec item you chose
   where it is loose, or add an item for the rule you stated. Then they
   write *cases* in the Verification section: plain sentences of what
   the rule permits and forbids, like those in `payments-3`. You
   confirm the cases.
3. **Write the model.** Agents read the code, with the specs as
   reference, and describe the behavior the rule is about in TLA+, a
   language for specifying systems exactly.
4. **Model-check.** The model checker TLC visits every state of the
   model with a few fixed values (for `payments-2`, two orders) and
   shows the shortest path to any breach of the rule.
5. **Prove.** Agents write proofs. The TLA+ proof system accepts them
   only if the rule holds on the model for every input (for
   `payments-2`, any number of orders).
6. **Validate the code.** Every step the model can take is replayed on
   your real code and compared with the model. A *kept fault*, a bug
   made on purpose and saved as a patch, is applied to a copy of the
   code and must be caught, which shows the check can fail.
7. **Approve.** You read the report and approve the guard. From then
   on, `spex verify` repeats steps 4 to 6 on every change.

When a change alters the behavior the model describes, step 6 fails.
If the change is a bug, fix the code. If it is intended, the agents
update the model, and the rule and its cases where they change too;
you approve the guard again.

Steps 4 to 6 are run by mature tools alone; no AI takes part in a
check. The approach is known as lightweight formal methods [[1]],
[[2]].

**Advantages.**

- **Plain language.** Rules and cases are ordinary sentences, so the
  person who owns a requirement can confirm it, engineer or not.
- **Low cost.** Agents write the models and proofs. Your part is to
  confirm the cases and approve.
- **Any programming language.** Spex watches your code run in your
  own tests, whatever language they are written in.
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

### Work from specs

Give your agent a task. The scaffold includes a starter one, the
intent record IR-000:

```text
Complete IR-000
```

From then on, ask for changes as usual: the agent reads the specs
first and keeps them and the code in agreement.

### Guard a quality red line

A quality red line is a rule your software must never break: no
double charge, no release without approval, no quota exceeded, no
access to another tenant's data. Start with one that is costly to
break, fits in one sentence and can be reached by a test.

Install the `guard` skill and name the rule. `spex verify` needs Java
11 or later and the TLA+ proof system
([setup](docs/guards.md#what-spex-verify-needs)).

```sh
npx skills add sublang-ai/spex --skill guard
```

```text
Guard this: an order is never charged twice.
```

The agent takes you through the flow above. Here is a real run on the
`payments` items, for a shop with one operation, `pay`.

**The model**, drawn for one order:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/payments-model-dark.svg">
  <img width="560" src="docs/assets/payments-model-light.svg" alt="The model for one order: it starts not paid; pay charges it once and makes it paid; pay on a paid order charges nothing and leaves it paid">
</picture>

**The code:**

```js
pay(orderId) {
  if (this.#paid.has(orderId)) return;
  this.#gateway.charge(orderId);
  this.#paid.add(orderId);
}
```

**The kept fault:** a patch that deletes the first line of `pay`, so a
paid order is charged again.

**The report** of `spex verify payments-3`, shortened. Three agents
each wrote the model on their own, so that one agent's mistake shows
up as a disagreement. The report calls these three models
*translations* a, b and c, and first checks that they agree. Its last
block shows the kept fault being caught, which a pass requires.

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
reads `Passes`. The report never calls the code proved: the rule is
proved on the model, and the code is validated against the model
("code tested" in the report's words). The full report lists every
assumption.

### Recheck every change in CI

Run `spex verify` in CI after lint and tests, with Java and the proof
system installed there. It fails when the code breaks the rule, when
the kept fault is no longer caught, and when the rule, its cases, a
model or the test code that connects the model to your code changes
without your approval.

This repository guards its own rules the same way:
[`guards/`](guards). [Guards](docs/guards.md) explains every line of
the report.

## Commands

| Source code has | Specs get | Run | Guide |
| --- | --- | --- | --- |
| Tests, which try a few cases | Formal verification of the critical ones | `spex verify`, `spex approve` | [Guards](docs/guards.md) |
| A syntax a compiler checks | One requirement per item, each with an ID, in Markdown under `specs/` | `spex scaffold`, `spex lint` | [Specs](docs/specs.md) |
| Libraries and a package manager | Spec packages, to use and to publish | `spex search`, `add`, `install`, `update`, `list`, `remove`, `export`, `publish`, `login` | [Packages](docs/packages.md) |
| Build scripts | Skills, procedures any agent can follow | `npx skills add sublang-ai/spex --skill <name>` | [Skills](docs/skills.md) |

`spex --help` lists every command. This repository's own
[`specs/`](specs/map.md) are the source of truth for every behavior the
guides describe. See also
[upgrading from an earlier release](docs/upgrading.md), the
[changelog](CHANGELOG.md) and the graphical app,
[Spex IDE](https://github.com/sublang-ai/spex-ide).

## References

[1]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3"
[2]: https://www.usenix.org/conference/nsdi25/presentation/howard "Smart Casual Verification of the Confidential Consortium Framework"

1. Bornholt et al.,
   [Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3](https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3),
   SOSP 2021.
2. Howard et al.,
   [Smart Casual Verification of the Confidential Consortium Framework](https://www.usenix.org/conference/nsdi25/presentation/howard),
   NSDI 2025.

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
