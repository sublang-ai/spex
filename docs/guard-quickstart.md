<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard your first rule

The whole path on one page: find a rule worth guarding, have your agent draft its guard, approve it, and check it on every change.
The [README](../README.md#how-to-guard-a-rule) shows the idea on a worked example, and [Guards](guards.md) is the full guide.

> [!IMPORTANT]
> Drafting and checking a guard requires `spex guard bundle`, `spex guard read`, `spex guard tools` and `spex verify` with `--full` and `--output`.
> The CLI on npm can lag behind `main`. To follow `main`, [use the CLI and skill from one checkout](#use-a-source-checkout).

## Before you start

To find a rule, you only need a coding agent with read access to the project and the `guard-candidates` skill from step 1.
For drafting and checking a guard, set up the tools below.

| You need | How |
| --- | --- |
| Node.js 22.15 or later and the `spex` command | `npm install -g @sublang/spex`, or put `npx @sublang/spex` in place of `spex` below |
| A coding agent in your project's folder | Claude Code, Codex, Gemini CLI, Kimi Code or OpenCode; one that can run subagents drafts the model independently more than once, which the guard relies on |
| Java 11 or later | From `JAVA_HOME`, or the `java` on your path |
| The TLA+ proof system | Download it and set `SPEX_TLAPM`, as below |
| Code a JavaScript module can call, or tests that can record what it does | The guard validates your real code through one or both |

```sh
# Linux on x86-64; on macOS on Apple silicon take tlapm-1.6.0-pre-arm64-darwin.tar.gz
mkdir -p ~/.local
curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz | tar -xz -C ~/.local
export SPEX_TLAPM="$HOME/.local/tlapm/bin/tlapm"
```

Set `SPEX_TLAPM` in the shell that starts your agent, or in your shell profile.

The `guard` skill checks these tools before it drafts, tells you what is missing, and offers to install Java and the proof system for you.
It installs only what you agree to.

Spex downloads its model checker, TLC, on the first run.
[What `spex verify` needs](guards.md#what-spex-verify-needs) has the details.

## 1. Add the skills

To find a rule, install `guard-candidates`. It recommends rules without changing any files.

```sh
npx skills add sublang-ai/spex --skill guard-candidates
```

To draft a guard for the rule you choose, install `guard`. If you [use a source checkout](#use-a-source-checkout), follow its install instructions and skip this command.

```sh
npx skills add sublang-ai/spex --skill guard
```

## 2. Find a rule

If you already know your red line, skip to step 3.
Otherwise ask your agent, “Use guard-candidates to find the five rules most worth guarding.”

The agent checks existing guards and uses the code, tests and history to infer what users rely on, even during recovery.
It compares those outcomes with your specs, if any.
If it asks for more context, you can point it to relevant pull requests or an issue export with IDs, priorities and resolutions, or let it proceed with what it has.

Look for **Specs to settle** in the report.
For example, a spec might require a publisher to replace a file atomically.
If someone else edits the file after the publisher reads it, may the publisher overwrite that edit?
The agent offers wording for each answer and leaves the choice to you.
It reports possible violations of clear rules separately.

Pick one rule from the answer.
A good first rule is costly to break, fits in one sentence and involves code your tests can run.

## 3. Have the guard drafted

If the project has no `specs/` yet, run `spex scaffold` once in the project root.
Name the rule to your agent, as a spec item or in plain words:

```text
Guard this: an order is never charged twice.
```

Even if you skipped step 2, the agent checks whether the words of the rule protect the outcome you want.
For example, if a payment times out and the customer retries with a different card, does the same limit apply across both cards?
Before modeling, the agent records your decision in the *rule* and the *guard item* with permitted and forbidden *cases* in plain words.
It then works on its own: it models the code the rule depends on, has the model checked, and connects your code to the model through a module that calls it, probes in your tests, or both. Once your code matches the model, it has the rule proved.
For every forbidden case it keeps a *kept fault*, a patch that plants the break in a copy of your code, to show the guard catches it.
It may come back with a question the code or the rule's words do not settle.
It models your code as it stands, and Spex finds whether that keeps the rule.
If Spex finds the rule broken, you still get the guard to approve, with the shortest sequence that shows it and whether Spex ran that sequence on your code or found it on the model alone. The guard fails until the code is fixed, and the agent changes your code only if you ask.

A finished draft stops at `awaiting approval`, with its files in place:

| Where | What |
| --- | --- |
| `specs/packages/<pkg>.md` | The rule and the guard item with its cases |
| `guards/<guard>/`, named by the guard item's ID, such as `payments-3` | The guard file with each case's steps, the translations (the model in TLA+), their proofs, the kept faults and the check record |
| `guards/bindings/<name>/` | How the guard reaches your code, with an account of the behavior around the rule and a review note of what the tests miss |

## 4. Approve the rule and its cases

Approval is your decision: no tool can check that the rule and cases say what you mean, or that a case's steps match its words.
Read them first, in the spec file and in what your agent showed when it stopped.
Once you agree:

```sh
spex approve <guard>
```

The command asks no question: it prints the rule, the guard item and every case with its steps, and records your approval at once in `guards/<guard>/approval.json`.
Approving again after a change, it shows only what changed since your last approval.
Spex marks changed words when it finds the earlier wording.
In a [partial clone](https://git-scm.com/docs/partial-clone), this needs Git 2.45 or later; an earlier Git could fetch, so Spex reports earlier wording unavailable.
`spex approve --full <guard>` prints the guard and rule statements and every case with its steps, listing cited items only by label.
If a printed step is not what the case says, delete that file and have your agent correct the case.

## 5. Verify and commit

```sh
spex verify <guard>
```

| The guard's block ends | Meaning |
| --- | --- |
| `Passes` | The rule is proved on the model, two or more translations agree, your code is validated against the model, every kept fault is caught and every forbidden case reproduced, and your approval is current |
| `Does not pass — …` | The reason follows; [Results](guards.md#results) explains each one |
| `Cannot be checked` | Something is missing, such as Java, or a file is in error |

Commit the spec file, `guards/<guard>/` with `approval.json` and `checked.json`, the binding's folder and any test or probe the agent wrote.

`Passes` means what it says and no more: Spex does not explore your code's own states, so a run that no test makes can still break the rule ([what a result assumes](guards.md#what-a-result-assumes)).

## 6. Check every change

Add Spex to the project with `npm install --save-dev @sublang/spex`, and run it in CI after lint and tests, with Java and the proof system there:

```sh
npx spex verify
```

Spex tests your code on every change.
It reuses the model check and proofs when the committed record matches the model, even after a compatible Spex upgrade, and the kept faults' results when the record matches what they were tried on.
Run `npx spex verify --full` after changing a test or helper a kept fault's result can depend on.
Run `npx spex verify --full` before a release and when you change how you install or pin TLC or the proof system.

Without the project dependency, use `npx @sublang/spex verify` or `npx @sublang/spex verify --full` because a bare `npx spex` fetches an unrelated package.
[Set up CI](guards.md#set-up-ci) has a ready GitHub Actions job.

## When things change

To strengthen a guard, name the rule or guard again. For example, ask “Use guard on the duplicate charge rule again. Keep the driver and require probes in our payment retry tests.”
The agent [checks what those tests add](guards.md#strengthen-an-existing-guard) and reuses the existing guard.

| What changed | What to do |
| --- | --- |
| Code the rule depends on | `spex verify` tests the changed code against the model as it stands. If it passes, commit the new `checked.json`. If the report says the code changed since the guard last passed, and you meant the change, commit it and ask your agent to [bring the guard in step](guards.md#bringing-a-guard-in-step). Then [read the commit it makes](guards.md#review-the-revision) |
| The rule, a case, or an item either cites | Ask your agent to update the guard: it has the model and proofs drafted again. Then run `spex approve <guard>` again, since the earlier approval no longer counts; it shows what changed ([approving again](guards.md#approving-again)) |
| The code breaks the rule | `spex verify` prints the sequence that shows it; fix the code, not the rule. If the guard has never passed, ask your agent to finish it; otherwise ask it to bring the guard in step if the fixed code no longer matches the model |

To see which real bugs a guard would have stopped, install `guard-history` with `npx skills add sublang-ai/spex --skill guard-history` and ask “Use guard-history on payments-3.”
It runs the guard on commits that had past defects and on control commits without them, outside your project, and changes no file.

## Use a source checkout

For the version of this guide on `main`, build Spex with Node.js 22.15 or later in a separate folder.
These commands put the CLI on your shell’s path using a temporary npm prefix.

```sh
git clone https://github.com/sublang-ai/spex.git
cd spex
npm ci
npm run build
SPEX_SOURCE="$PWD"
SPEX_PREFIX=$(mktemp -d)
npm install --global --prefix "$SPEX_PREFIX" .
export PATH="$SPEX_PREFIX/bin:$PATH"
spex verify --help
```

Return to your project in the same shell and install the skill from that checkout.

```sh
npx skills add "$SPEX_SOURCE" --skill guard
```

Start your agent from this shell so it uses the same `spex`.
Skip the published CLI install and the remote `guard` install in step 1.
For step 6, build the same commit in CI and run `spex verify` in your project.
Run `spex verify --full` if you cannot trust the build that produced a record.
