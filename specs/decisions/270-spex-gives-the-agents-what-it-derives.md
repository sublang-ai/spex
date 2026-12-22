<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-270: Spex Gives the Agents What It Derives

## Status

Accepted (2026-12-22).
Amends [DR-257](257-the-model-follows-the-code.md), [DR-259](259-guard-relationships-are-read-not-marked.md).

## Context

The `guard` skill asks its lead agent for work whose result Spex already fixes by rule:

| Work | How the skill did it |
| --- | --- |
| The drafters' inputs | The lead copied the items, the `values` and `events` of the declaration with their comments and every file of the declared code, probes excluded, the same files Spex digests as the code the rule depends on [[guards-75](../packages/guards.md#guards-75)]. |
| The declaration in TLA+ | A `spex verify --output` run on a guard with no translation left it, and the run ended `Cannot be checked` [[guards-41](../packages/guards.md#guards-41)]. |
| The statements to prove | An `--output` run that reached the proof check left them. Where the check record would skip that check, the run needed `--full`, which also validates the code and tries every kept fault. |
| Unchanged facts | The lead compared what the drafters would receive with what they received last time to apply the redraft limit of [DR-257](257-the-model-follows-the-code.md). |
| The guards a change touches | The lead called `readGuards` [[guards-73](../packages/guards.md#guards-73)] through a Node command, which finds the library only where the project depends on Spex, and otherwise read every guard's files by hand, without the digests that the approval and check states rest on. |

A rule restated in prose can drift from the code: a review found the skill's Java and proof-system checks differing from what `spex verify` accepts.
Each restated rule is also one more procedure an agent must carry out exactly through a long session.
The redraft limit left one question to the agent's reading: whether adding a declared value changes the facts.

## Decision

Where an agent needs a file, a set of files, a digest or a reading of the guards that Spex derives from a project's files by fixed rules, Spex gives it on request.
The `guard` skill takes it from Spex instead of restating the rule.
Judgment stays with the skill and the person: settling a difference, choosing the evidence, the events and the kept faults, telling code from what is held apart, and knowing when to ask.

### Commands under `spex guard`

- A command that gives an agent what Spex derives stands under `spex guard`, apart from `spex verify` and `spex approve`, the two that establish and record.
- A command under `spex guard` checks no guard, runs no tool, calls no language model and writes nothing in the project.

### The drafters' bundle

- `spex guard bundle <guard> <folder>` writes the inputs [DR-257](257-the-model-follows-the-code.md) gives a drafter, but for the form of a translation: the rule, the guard item and every item either cites directly, the declaration's `values` and `events` with their comments, the declaration in TLA+ and each file of the code the rule depends on [[guards-100](../packages/guards.md#guards-100)].
- The code is the files the code digest counts, and the command holds what it read to that digest, so a bundle and a run never differ on what the code is.
- It prints one digest of the facts: the inputs, the declaration in TLA+, the comments of the two sections and the code.
- The guard file and a set's declared values change no fact a translation may rest on, since a translation speaks of any values. Adding a declared value therefore renews no redraft.
- Equal digests mean unchanged facts. The skill compares the digest it gave the last drafters with the one it would give now.

### The provers' bundle

- `spex guard bundle --provers <guard> <folder>` writes the items, the declaration in TLA+, every translation and each translation's statements, and names the first translation in name order [[guards-101](../packages/guards.md#guards-101)].
- The statements are the files a `spex verify --output` run leaves, without the run.

### The guards as other tools read them

- `spex guard read` prints, for the current folder, what `readGuards` returns, as JSON [[guards-104](../packages/guards.md#guards-104)].
- It is the one reader of [DR-259](259-guard-relationships-are-read-not-marked.md) reached from the command line, so the skill, a host and `spex verify` never read a guard differently, and the skill imports no library.
- It prints every entry whole and takes no word that narrows them.
- It exits `0` whatever the entries hold: a guard's problems are fields of its entry, and the command judges nothing.

### Where a bundle is written

- The folder is new or empty and lies outside the project, as an `--output` folder does.
- A bundle replaces nothing, so no rule about replacing a kept folder applies to it.
- Its files are read-only, since every agent of a draft reads the same bundle.

### What stays with the skill

- The skill gives each agent the bundle, the form of a translation or of a proof file and its own prompt, and nothing else.
- Spex ships no prompt and no form, which the skill owns and versions apart from the CLI ([DR-249](249-a-skills-version-rises-with-its-content.md)).
- A skill version that relies on the command names it in its compatibility and stops on a CLI without it, as it stops on a missing option of `spex verify`.
- `spex verify --output` still leaves the declaration in TLA+ and the statements as before [[guards-41](../packages/guards.md#guards-41)].

### Declined

- **An option of `spex verify`.**
  `spex verify` checks guards and exits by their results, and a run that checks nothing would blur both.
  An option there would also change code that this repository's own guards bind.
- **Top-level commands.**
  A name such as `bundle` says nothing of guards among the package commands, and a group can state once what every command under it never does.
- **A digest of the bundle's bytes.**
  It would change with a declared value, so the redraft limit would renew on a change that needs no redraft.
- **Keeping the last digest in the check record.**
  The record holds what tools established, and a count of redrafts is the skill's discipline, not evidence.
- **A shorter listing from `spex guard read`.**
  The entries are the contract of [DR-259](259-guard-relationships-are-read-not-marked.md), and a second form would be a second contract to keep in step with it.
  An agent keeps the output in a file and reads the fields it needs.

## Consequences

The skill's instructions lose the rules the command applies, and stay about as long, since they now say what a bundle holds.
The lead compares two digests and hands over a folder instead of assembling inputs.
The provers' statements no longer depend on an `--output` run that reached the proof check.
The lead reads the guards a change touches wherever the CLI runs, and inspects none by hand.
Independence still rests on the skill, since Spex cannot see what an agent hands a drafter.
The redraft limit holds across sessions only where the last digest is kept, and this decision keeps none.
The CLI gains its first command group, and a skill release that uses it waits for a CLI release that has it.
