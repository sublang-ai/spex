<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-046: Decision Record Evolution

## Status

Accepted (2026-09-04); revised (2026-12-14).
Amends [DR-000](000-spec-structure-format.md), [DR-012](012-spec-package-files.md).

## Context

Packages state intended behavior and decision records explain the choices behind it.
Readers should be able to tell what holds without reconstructing a chain of amendments.
Git keeps earlier decisions and their reasons.

## Decision

Proposed DRs may be revised in place.
Editorial corrections to accepted records preserve the decision and its rationale.
Acceptance records design agreement, so update affected spec items in the same change and track implementation in intent records [[meta-5](../meta.md#meta-5)].

Keep only decisions in force [[meta-35](../meta.md#meta-35)].
Record a substantive change in a new DR or revise in place within one DR’s concern, dating the revision.
Remove what it replaces from the earlier record.
A DR left with little or nothing in force merges into its successor and is deleted.
Repoint every citation and mention of the deleted DR in specs, intents, code, documentation and changelogs to the DR that now holds its decisions.
Never reuse the retired ID.

Keep Status to at most three lines for state and date, records amended and records amending, citing each by ID [[meta-36](../meta.md#meta-36)].
State the scope in the amending record’s body.
Give each DR one line in `map.md` summarizing the decisions in force [[meta-37](../meta.md#meta-37)].

The same rules apply to framework records.
The framework’s structure record ([DR-000](000-spec-structure-format.md)) evolves in place as the current description of the format.

## Consequences

The first lines show a record’s standing and its body gives the current decision.
