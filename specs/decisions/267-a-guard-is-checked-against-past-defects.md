<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-267: A Guard Is Checked Against Past Defects

## Status

Accepted (2026-12-19); revised (2026-12-22).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-261](261-a-skill-proposes-the-rules-to-guard.md), [DR-262](262-mining-rules-from-project-evidence.md).

## Context

`guard-candidates` ranked rules by the loss a breach would cause and used past repairs only to settle close calls ([DR-261](261-a-skill-proposes-the-rules-to-guard.md), [DR-262](262-mining-rules-from-project-evidence.md)).
A recommendation's count of past detections was an estimate that nothing executed.
A kept fault shows that a guard catches one planted defect ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)), not that it would have stopped a defect the project really had.

Searching this repository's history for the twelve guards it then held found repaired defects of eight of their rules and none of four.
The four were chosen for the size of the loss, and the code that decides them had never been repaired.

## Decision

### 1. A skill replays a guard on the project's past

Ship `guard-history` as a third guard skill, beside `guard-candidates`, which chooses rules, and `guard`, which drafts one.
It finds the repaired defects of a guard's rule in the commit history, issues and pull requests, then checks the guard as it stands today against the code of a past commit.

- A defect is **carried out** on a commit where one sequence is its incident, by what the test or step behind it really did, matches the model up to the defect's own wrong effect, and that effect is judged forbidden by the rule. A commit is a **control** where the guard reports `Rule proved, code validated` and the same incident ends in the model's effect.
- A defect is **stopped at its commit** where the commit that introduced it carries it out and that commit's parent is a control, or the fix where the defect came with the behavior.
- It is **stopped before its fix** where the fix's parent carries it out and the fix is a control. Both pairs are tried; the first outcome is left unclaimed only where the introducing commit cannot be driven.
- Where the fix is a pair's control and the guard finds something else on it, the nearest later control may stand in for it, named with each commit between that changes the code the rule depends on along the incident's path.
- A defect carried out with no control is only **seen**, and one tried as the reverse of its fix on today's code, as the guard's one kept fault in a fresh trial, is **caught when restored**.
- The outcomes are reported apart. A run that did not reach or judge the incident shows nothing about the guard, and a violation it confirmed stands whatever the tests then did.
- A repair of what the specs of its day required is a change of intent and no defect.

### 2. The replay is `spex verify` on an exported tree

A script of the skill exports the commit's tree outside the project, lays today's specs, guard, binding and probes over it without the kept faults, and runs `spex verify` there.
No new command or option is added to `spex`: the guard is judged by the same tool that judges it on every change.
The check record goes with the guard, so the model already checked and proved is not checked again ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)) and a replay only validates the past code against it.
A past tree that keeps the code elsewhere or offers other calls is fitted by moving paths, carrying test helpers or an adapter that changes only how the binding reaches the same events, never the model, a case, what a probe reports or the code under check.
The skill writes nothing in the project but a defect ledger the person asks it to update, calls no agent and never approves.

### 3. History ranks rules of comparable loss

Where a project has a defect history, `guard-candidates` builds a ledger of repaired defects before ranking, whatever the specs cover, each with its fix and the commit that introduced it, attributed to the one rule that most directly forbids its result.
The order is loss, then spread across harms, then history: within one kind of harm and among the places left after each serious harm's first pick, a rule that past defects prove comes before a rule of comparable loss for which a comparable search of comparably old code shows none.
A first pick with no past defect is marked as such.
A defect noticed in today's code is still no evidence, and unknown history still carries no penalty.
A listed defect remains an estimate until `guard-history` runs the drafted guard against it, and stays in the ledger whatever that run shows.
The ledger is one file both skills read: what was searched and up to which commit, then each defect with its fix, introducing commit, trigger, old effect, rule, release and what a check found.
Either skill writes it only where the person asks.
A checked row names the guard, the commit whose guard, binding and probes were replayed, and the commits replayed, and counts as checked only while none of them, nor a file a link in them leads to or the replay carried, has changed since. An approval, a refreshed check record, a kept fault and the binding's review note decide nothing in a replay and leave the row counting. An outcome is written only from replays of committed inputs; a repair classed as a change of intent or the opposite direction stays classed.
A later run searches only what the file says was not covered, sampled parts among them.
A record of repairs follows where people looked as much as where code breaks, so `guard-candidates` states how far the history can be trusted, and under a thin history lets it decide only between otherwise equal rules while still reading it for the kinds of mistake to look for at the operations of greatest loss.

## Consequences

A recommendation names the commits on which its guard can later be tried, and a restored past defect serves as the guard's kept fault.
A guard's worth can be shown on the project's own record, and a guard that stops no known defect is visible as such; keeping it is the person's decision.
A replay shows only what the binding's tests or module reach on that tree, and an adapter adds a difference the report must show.
A project with little history, or with defects that left no trace in it, gains nothing from the ledger and is ranked as before.
