<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spex: the spec layer that brings formal verification to everyday AI coding

[![npm version](https://img.shields.io/npm/v/@sublang/spex)](https://www.npmjs.com/package/@sublang/spex)
[![Node.js](https://img.shields.io/node/v/@sublang/spex)](https://nodejs.org/)
[![CI](https://github.com/sublang-ai/spex/actions/workflows/ci.yml/badge.svg)](https://github.com/sublang-ai/spex/actions/workflows/ci.yml)
[![Join the Spex Discord](https://img.shields.io/badge/Discord-Join%20chat-5865F2?logo=discord&logoColor=white)](https://discord.gg/XxTPjNqy9g)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/review-gap-dark.svg">
  <img align="right" width="380" src="docs/assets/review-gap-light.svg" alt="AI-generated code grows fast while human review and testing stays flat; the gap is under-verified change">
</picture>

AI generates code faster than anyone can review it, and it writes the tests too.
Slop piles up, quality decays, and one incident can cost more than the speed gained.

**Specs are the new source.** Software development used to be code-centric.
Now it is becoming *spec-centric*: you decide what the software must do, and agents code from that.

**The specs you cannot afford to break need formal verification.**
Tests sample, but formal verification covers every case.
It used to take scarce experts and prohibitive effort.
LLMs now cut that cost sharply, and Spex brings it into your daily development.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/coverage-dark.svg">
  <img src="docs/assets/coverage-light.svg" alt="Tests visit a sample of the states and miss the bug. Formal verification covers every state and finds the bug, with the shortest path to it">
</picture>

With Spex, your agents can go full speed ahead while your red lines hold.

## How it works

### A spec layer for spec-driven development and formal verification

Behavior specs are Markdown files in `specs/packages/`.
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

### Guard a rule by formal verification

A *rule* is a spec item your software must never break.
To *guard* it is to verify it formally on a model and validate your code against that model.
In the package above, you can choose `payments-2` as the rule to guard.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/formal-verification-dark.svg">
  <img src="docs/assets/formal-verification-light.svg" alt="Guarding a rule in seven steps: you choose the rule; the agents make it exact and write its cases, and you approve them; agents write the model; mature tools model-check it, check the proofs and validate the real code; CI rechecks every change. An optional agent can update the guard. You approve only the rule and cases">
</picture>

1. **Choose the rule.**
  You name a spec item, or say the rule in your own words.
2. **Make the rule exact.**
  Agents reword the spec item you chose where it is loose, or add an item for the rule you stated.
  Then they write *cases* in the Verification section: plain sentences of what the rule permits and forbids, like those in `payments-3`.
  You approve the rule and cases.
3. **Compose the model.**
  Agents read the code, with the specs as reference, and describe the behavior of the code concerning the rule in TLA+, a language for specifying systems exactly.
  The model follows the steps the code takes that the rule depends on, and every way each step can end, such as a failed write to the database.
4. **Model-check.**
  The model checker TLC explores every state the model can reach in a finite setup (for `payments-2`, two orders).
  If a sequence breaks the rule, it shows the shortest one.
5. **Prove.**
  Agents write proofs.
  The TLA+ proof system accepts them only if no sequence of the model's steps breaks the rule, in a setup of any size (for `payments-2`, any number of orders).
6. **Validate the code.**
  Agents use your tests, or add tests of their own, to run your real code and record each step the rule depends on.
  TLC checks each recorded step against the model.
7. **Continuous verification.**
  From then on, `spex verify` validates the code on every change (step 6).
  It reuses the model check and proofs (steps 4 and 5) when the guard's check record matches the model.
  For a change to the guarded code alone, you can run `spex verify --revise` with an agent named in `SPEX_AGENT` to update the guard. Spex then runs steps 4 to 6 again.

Agents write the model, proofs and tests, but no AI judges them:
Spex, TLC and the TLA+ proof system do. The approach is known as lightweight formal methods [[1]],
[[2]].

**Advantages.**

- **Plain language.**
  Rules and cases are ordinary sentences, so the person who owns a requirement can confirm it, with no expertise in formal methods.
- **Low cost.**
  Agents do the costly expert work.
  Your part is to settle the rule and its cases.
- **Any programming language.**
  Most formal verification tools rely on a model of a language and its libraries, so each supports only a few languages, such as C.
  In Spex, agents build the model of your code's behavior, whatever its language.
- **Fits existing systems.**
  No rewrite or change to production code: a guard runs only in tests.
- **Continuous verification.**
  One command in CI rechecks every change, so a rule stays guarded as the code evolves.

## Quick start

With Node.js 22.15 or later, in your project's folder (Claude Code,
Codex, Gemini CLI, Kimi Code and OpenCode are supported):

```sh
npm install -g @sublang/spex     # or run with npx @sublang/spex
spex scaffold    # create specs/ and the agents' instruction files
spex lint        # check the tree
```

### Use spec packages

For an existing project, [review the upgrade steps](docs/upgrading.md#spec-package-format-3) with your team first.
Format 3 packages need Spex 8. Install the published compatible CLI with
`npm install -g '@sublang/spex@^8.0.0-beta.4'`, then check `spex --version`.
This selects a published Spex 8 release starting at beta.4, even if the
default npm release is still 7.x. The [package setup](docs/packages.md#install-the-package-cli)
identifies fixes that need this source revision.

Search the registry, then replace `my-org/toolkit` with a name from the results.

```sh
spex search toolkit
spex add my-org/toolkit
spex list
```

The [package guide](docs/packages.md) covers installation, `spex export`, `spex publish` and converting older packages with `spex migrate`.

### How to do spec-driven development

In spec-driven development, the specs say what the software must do and why.
Tools such as GitHub [Spec Kit](https://github.com/github/spec-kit) and [OpenSpec](https://github.com/Fission-AI/openspec) center on a workflow, with specs as its artifacts.
Spex centers on the specs themselves: like code, they are the lasting source of your software.

You can discuss the requirements and design with your agent and let it write the specs in three kinds of files under `specs/`:

- *spec packages* in `specs/packages/`: the behavior the code must have;
- *decision records* in `specs/decisions/`: the requirements, architecture and design choices you settle with it;
- *intent records* in `specs/intents/`: a piece of work, broken into tasks.

Spec packages and decision records are kept and evolved like code, while an intent record can be deleted once its work is done.
The instruction files from `spex scaffold` tell your agent to read the specs before changing the code and to keep the two in agreement.
There is no fixed process: you don't have to change your own workflow.
Ask for changes as usual: the agent records new decisions and intents, updates the packages, and changes the code to match.

### Find rules to guard

Use [`guard-candidates`](skills/guard-candidates/SKILL.md) to choose what to guard, even if you have no specs yet.

```sh
npx skills add sublang-ai/spex --skill guard-candidates
```

Ask your agent, “Use guard-candidates to find the five most valuable rules to guard in this project.”
It checks what your guards already protect, reads the requirements you have and infers missing rules from code, tests and change history.
It may ask for issue reports or pull requests that could change the ranking.
Where it can trace a fix, it lists the past defects each rule forbids and the commit that introduced each one.
It says how far that history can be trusted, and where it is thin, history decides only between rules that are otherwise equal.
Between rules of comparable loss within one kind of harm, it puts a rule that past defects prove first, while each serious kind of harm keeps its strongest rule.
On request it writes its defect ledger to a file that its next run, and `guard-history`, start from, as this repository's [ledger](docs/guard-candidates/defects.md) shows.
You get one shortlist with examples of what should pass and fail, what ordinary tests might miss and where to observe the difference.
The skill leaves your project unchanged unless you ask it to write the ledger file.

### How to guard a rule

Choose a red line your software must never break, such as no double charge, no release without approval, or no access to another tenant's data.
Start with one that is costly to break, fits in one sentence and involves code your tests can run.

1. Install Java 11 or later and the TLA+ proof system, which `spex verify` needs ([setup](docs/guards.md#what-spex-verify-needs)), or let the `guard` skill check them before it drafts and install what is missing with your agreement.
2. Add the `guard` skill, the instructions your agent follows to guard a rule:

   ```sh
   npx skills add sublang-ai/spex --skill guard
   ```

3. Name the rule, and your agent takes you through the steps above:

   ```text
   Guard this: an order is never charged twice.
   ```

   Say the shop charges through a payment gateway and records paid orders in its database:

   ```js
   async pay(orderId) {
     if (await this.#orders.isPaid(orderId)) return;
     await this.#gateway.charge(orderId, { idempotencyKey: `pay-${orderId}` });
     await this.#orders.markPaid(orderId);
   }
   ```

   The agent composes a model of the three steps this code takes: `isPaid`, `charge` and `markPaid`.
   The drawing follows one order: each box is a state the order can be in, and each arrow is one step of a payment request.
   If `markPaid` fails, the order is charged but not marked paid, and a retry reaches the gateway again; with the same idempotency key, the gateway charges nothing the second time.

   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="docs/assets/payments-model-dark.svg">
     <img width="660" src="docs/assets/payments-model-light.svg" alt="The model for one order, in the code's three steps. It starts not charged, where isPaid answers no. charge charges it once: it is charged, not marked paid. There isPaid still answers no, charge with the same key charges nothing, and markPaid either fails, leaving it there, or marks it paid. Once paid, isPaid answers yes, charge charges nothing and markPaid leaves it paid">
   </picture>

4. Read the rule and its cases, like `payments-2` and `payments-3` above, and approve them.
   `payments-3` is the guard of the rule `payments-2`; approve and verify by the guard's ID:

   ```sh
   spex approve payments-3
   ```

5. Run `spex verify`:

   ```sh
   spex verify payments-3
   ```

   It passes when the rule is proved on the model and the code is validated against the model.

6. Commit the updated specs, the guard and its binding under guards/ (including approval.json and checked.json), and any new or changed tests and probes.

### Recheck every change in CI

Run `spex verify` on every change after lint and tests, with Java and the proof system available in CI.
It tests your code against the model, and each kept fault unless the check record holds its result for the files as they stand.
It fails if a tested run breaks the rule, the code no longer fits the model, or the rule or its cases change without your approval.

Run `spex verify --full` before a release and when you change how you install or pin TLC or the proof system.
A full run checks every guard from scratch.

This repository [checks its own guards](guards) without an agent: the ones a pull request affects before it merges, and all of them in full for every release.
[Guard your first rule](docs/guard-quickstart.md) is the whole path on one page, from finding a rule to CI, and [Guards](docs/guards.md) explains guards in full.

### Check a guard against past defects

Use [`guard-history`](skills/guard-history/SKILL.md) to see which real bugs a guard would have stopped.

```sh
npx skills add sublang-ai/spex --skill guard-history
```

Ask your agent, “Use guard-history to show which past defects payments-3 would have stopped.”
It finds repaired defects in your history, issues and pull requests.
It then runs the guard as it stands on commits that had each defect, the one just before its fix and the one that introduced it, and on a control commit without it.
It reports each defect as stopped at its commit, stopped before its fix, flagged, seen, caught when restored, not stopped or not shown.
Given a defect ledger from `guard-candidates`, it starts from that ledger and, if you ask, records each outcome there.
Each run happens in a folder outside your project, so your project stays unchanged but for a ledger you ask it to update.
It needs a `spex` command that reports its version, such as `npx @sublang/spex@<version>`, and the same version for every run of a comparison.

## Development

```sh
git clone https://github.com/sublang-ai/spex.git
cd spex
npm ci
npm run build
npm test
```

After building, `npm run test:affected` runs all tests outside the guard suite. It also runs the guard suite when changes since the merge base with `origin/main`, including local edits, touch [guard inputs](specs/packages/release.md#release-43).
`npm run test:scripts` covers the skills and release tooling.
Run `npm run prepush` before pushing. It builds the CLI, lints the specs, checks for conflicts and type-checks the browser tests.
For [eligible documentation and skill changes](specs/packages/release.md#release-63) it runs the script tests. For other changes it runs `spex verify`.

Every pull request builds the CLI, lints the specs and runs the script tests, `npm run test:affected` and `npm run verify:affected`.
The last runs `spex verify` on each guard whose own files or protected code changed since the branch left `main`.
The other platforms, the browser tests and the full verification of every guard run [for each release](docs/releases/publishing-the-cli.md#full-checks).

`npm install --global "$(npm pack --silent)"` installs your build as
`spex`.

## Contributing

We welcome contributions of all kinds.

- 🌟 Star our repo if you find Spex useful.
- [Open an issue](https://github.com/sublang-ai/spex/issues) for bugs or feature requests.
- [Open a PR](https://github.com/sublang-ai/spex/pulls) for fixes or improvements.
- Discuss on [Discord](https://discord.gg/XxTPjNqy9g) for support or new ideas.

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
