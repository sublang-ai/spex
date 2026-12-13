<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-261: A Skill Proposes the Rules to Guard

## Status

Accepted (2026-12-12).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).

## Context

- A guard is costly to draft and to approve, so a project guards a few critical rules ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)); which ones is the person's choice, among hundreds of items.
- The `guard` skill starts from a rule already chosen ([DR-252](252-a-guard-is-kept-beside-the-code.md)); nothing helps choose it.
- Choosing by eye misses rules that matter: the strongest often sit deep in the longest package, a promise over every route to one effect reads like a simple check at each call, and the package of the project's own checker is easily skipped.
- For this repository two agents of different vendors, proposing independently over three rounds, agreed on ten reference rules most worth a guard; the owner replaced one, and the list is kept in `docs/guard-candidates/reference.md`.
  Skills drafted from both and revised over five rounds were each run by clean agents of both vendors on a fresh clone; the joined version matched 8 and 10 of the 10 rules the agents had agreed, 8 and 9 of the list as it stands, more than any other, and a later rewrite matched fewer with each agent.
- Considered and declined:
  - a `spex` command that ranks rules: the weighing is judgment over the specs and the code, and the command line calls no language model ([DR-252](252-a-guard-is-kept-beside-the-code.md));
  - a step of the `guard` skill: that skill drafts one guard with a person over one rule, while choosing reads the whole tree, changes nothing and runs seldom;
  - the weighing as a tunable file under `references/`: it is the procedure the reference runs measured, not a wording or threshold, and a team that changes it changes what the skill finds.

## Decision

- Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md) with a shipped skill, `guard-candidates`, beside `guard`, versioned ([DR-249](249-a-skills-version-rises-with-its-content.md)) and translated ([DR-245](245-skills-and-the-atlas-in-the-readers-language.md)) as every shipped skill is.
- Asked which rules to guard, it reports the n rules most worth a guard that no guard checks yet, 10 by default, and changes no file and runs no test of the project.
- A candidate is one requirement split out of an item, and a rule already guarded, or only restating one, is out.
- A requirement that ordinary tests or other means check better is set aside with its reason; one with state and order, or a barrier on every route to one effect, is kept.
- Each requirement left is scored for what is lost if it silently breaks, why tests and review would miss the break, how a small model and the real code fit a guard, and one believable fault; a defect found in today's code is reported, not scored.
- The n are spread over the project's kinds of harm, each kind's strongest rule of state and order and strongest barrier on every route first, and a second reader challenges the list before it is reported.
- The report gives each rule with its harm, a model sketch and a fault to keep, then alternates and the rules set aside, each with its reason, and says the choice is the person's.
- The procedure stands in `SKILL.md` alone: its subagents receive its own steps, and it keeps no file under `references/`.

## Consequences

- It needs only an agent that reads the project, with no `spex` command, Java or proof system; without subagents the lead reads in separate passes and the second reader is not independent.
- Its output is a judgment that varies with the agent; it is checked as text and as the atlas reads it, and its measured runs cover this repository's reference list alone.
- A rule it proposes is where the `guard` skill's first step starts.
