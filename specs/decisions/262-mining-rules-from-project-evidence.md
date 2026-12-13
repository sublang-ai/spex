<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-262: Mining rules from project evidence

## Status

Accepted (2026-12-13).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).

## Context

A project can have years of fixes and tests before anyone writes a spec package.
The `guard-candidates` skill ([DR-261](261-a-skill-proposes-the-rules-to-guard.md)) starts from requirements already stated in those packages.
Teams also need a way to infer which behaviors are worth specifying and guarding.

## Decision

Ship `rule-miner` as an independent, read-only skill for discovering rules in code, tests and project history, including projects without `specs/`.
It excludes equivalent guarded rules and proposes observable cases for a person to consider.
The person can then specify a rule and draft its guard with the `guard` skill ([DR-252](252-a-guard-is-kept-beside-the-code.md)).

Use the consequence and reach of a failure, past repairs and the value of checking a history of events to compare candidates.
Inspect assertions and edits to the decisions behind them to see what a guard could add.
A regression test and the change it accompanies are evidence of the same incident.
Keep the ranking guidance adjustable so a project can reflect its own priorities.

## Consequences

A project can start from the evidence it has. Missing history limits the estimates of past detections.
Changing the ranking guidance can change the shortlist.
A recommendation still needs confirmation of intent and a comparison with the running code before anyone can claim a guard detects a failure.
