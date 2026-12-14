<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-262: Mining rules from project evidence

## Status

Accepted (2026-12-13); revised (2026-12-14).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).

## Context

`guard-candidates` ([DR-261](261-a-skill-proposes-the-rules-to-guard.md)) starts from requirements stated in spec packages.
A project may need to infer rules worth specifying and guarding from years of fixes and tests before it has a spec package.

## Decision

Ship `rule-miner` as an independent, read-only skill that infers rules from available code, tests and project history, even without `specs/`.
Exclude equivalent guarded rules and propose observable cases for a person to weigh.
The person can specify a recommended rule and draft its guard with `guard` ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
Compare harm, reach, past repairs and the value of checking a history of events.
Inspect assertions and edits to the decisions behind them to see what a guard could add.
Count a regression test and the change it accompanies as one incident.
Keep ranking adjustable to project priorities.

## Consequences

Missing history limits estimates of past detections.
Changing the ranking guidance can change the shortlist.
A recommendation still needs confirmation of intent and a comparison with the running code before anyone can claim a guard detects a failure.
