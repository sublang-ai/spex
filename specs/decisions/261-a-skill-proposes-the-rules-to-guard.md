<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-261: A Skill Proposes the Rules to Guard

## Status

Accepted (2026-12-12); revised (2026-12-22).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).
Amended by [DR-267](267-a-guard-is-checked-against-past-defects.md), [DR-277](277-a-rule-names-the-outcome-to-protect.md).

## Context

A guard costs time to draft and approve ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)), and `guard` starts with a rule the person has chosen ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
Ranking each package separately can hide a whole kind of loss.

For the original spec survey, each score counts matches with the ten rules in `docs/guard-candidates/reference.md` in a clean run with n = 10.
The overlap is in-sample because every round refined the skill against this list or an earlier version that differed by one rule.

| Round | Skill version | Claude Opus 5.5 | GPT-6.3 Astra |
| --- | --- | --- | --- |
| 4 | 1.0.0 | 8 | 9 |
| 7 | 1.2.0 (draft, never shipped) | 7, 7 | 10, 10 |
| 8 | 1.3.0 | 8, 7 | 10, 10 |

## Decision

Ship `guard-candidates` as the single entry for selection because choosing rules is an occasional survey of the whole project that writes nothing but a defect ledger the person asks for ([DR-267](267-a-guard-is-checked-against-past-defects.md)), while `guard` drafts one guard with a person for a chosen rule.
Keep ranking out of the `spex` command line because it requires judgment about the specs and code, and the CLI has no language model of its own ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
Compare the outcomes found from project evidence ([DR-262](262-mining-rules-from-project-evidence.md)) with the words of the specs whatever their coverage ([DR-277](277-a-rule-names-the-outcome-to-protect.md)).
Keep one inventory and cutoff so the user needs neither to assess spec coverage nor to reconcile two shortlists.
Read the specs, code and tests without running the project's tests or changing the project beyond that ledger.
Exclude only the precise promises already guarded and their restatements, then pool every consequential requirement before pruning.
Count a promise as guarded only on the routes, writers, stored inputs and values its guard's binding causes, and report the rest as ways to strengthen that guard.
Ask who else could have written what the program stores and acts on, since a rule that binds only the program's own writer leaves its reader open to everyone else.
Report each serious requirement left to ordinary tests with the test that settles it, or as needing one.
Look for histories, routes and evidence that ordinary tests can miss and a small model can distinguish on the real code.
Rank by loss first, then escape, fit and fault, spreading the choices across serious harms, and let past defects decide between rules of comparable loss ([DR-267](267-a-guard-is-checked-against-past-defects.md)).
Have a fresh reader select from the full inventory without seeing the ranking, then challenge even agreed choices against omissions.
Recommend up to n rules (default 10, or as many as the smallest complete set takes) with model sketches, faults, alternates and reasons for exclusions, keeping questions of intent apart from the ranking.

## Consequences

Selection needs only an agent with read access to the project and requires no `spex` command, Java or proof system.
Without subagents the loading agent reads in separate passes and loses the independent comparison.
Overlap measures agreement on this project alone, and the person decides which rules to guard.
