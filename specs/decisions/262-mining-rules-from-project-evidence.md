<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-262: Mining rules from project evidence

## Status

Accepted (2026-12-13); revised (2026-12-19).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).
Amended by [DR-267](267-a-guard-is-checked-against-past-defects.md), [DR-277](277-a-rule-names-the-outcome-to-protect.md).

## Context

Years of fixes and tests may precede the first spec package.
Even an extensive package may omit a writer or cover only the examples used by a guard.
A project can also lack history or keep priorities and incidents in a separate tracker.

## Decision

Keep evidence gathering inside `guard-candidates` ([DR-261](261-a-skill-proposes-the-rules-to-guard.md)) with linked instructions for mining and adjustable ranking criteria.
Ask once for missing evidence that could change the selection, such as issue or pull request sources, and continue with what is available.
Infer what each consequential operation must protect from documentation, tests and production changes even where the specs appear complete ([DR-277](277-a-rule-names-the-outcome-to-protect.md)).
Label assumptions and conflicts with written requirements.
Exclude equivalent guarded rules and propose observable cases for a person to weigh.
The person can specify a recommended rule and draft its guard with `guard` ([DR-252](252-a-guard-is-kept-beside-the-code.md)).
Compare harm, reach, past repairs and the value of checking a history of events.
Inspect assertions and edits to the decisions behind them to see what a guard could add.
Count a regression test and the change it accompanies as one incident.
Wherever a history exists, list the repaired defects with their introducing commits before ranking, whatever the specs cover ([DR-267](267-a-guard-is-checked-against-past-defects.md)).
Keep ranking adjustable to project priorities.

## Consequences

Missing history limits estimates of past detections.
Changing the ranking guidance can change the shortlist.
A recommendation still needs confirmation of intent and a comparison with the running code before anyone can claim a guard detects a failure.
