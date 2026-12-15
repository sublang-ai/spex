<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-018: One Requirement Per Item

## Status

Accepted (2026-07-26); revised (2026-12-14).

## Context

Bundling requirements makes it hard to cite or test just the one a reader relies on.
Counting sentences or occurrences of `shall` cannot settle the question.
The cases and coordinated outcomes of one operation may need several sentences.
A single sentence can hide two requirements.

## Decision

Give each item one governing GEARS statement [[meta-6](../meta.md#meta-6)] for one requirement [[meta-29](../meta.md#meta-29)].
An umbrella such as “handle correctly” names no requirement.
Introduce attachments with the statement’s final colon and use them only to elaborate that requirement.

- For behavior, give the ordered steps or the cases and outcomes of one operation or decision.
- For a test, give the assertions of one execution flow or one explicit case matrix.

A note, list, table, renderable diagram or example can serve either purpose.
The statement permits at most one trigger.
A condition in an attachment labels a case, though differing stateful preconditions or triggers suggest separate items.
Move displaced commentary into the statement as a qualification, into an attachment or into a DR [[meta-24](../meta.md#meta-24)], never into shared section prose, which items may not rely on [[meta-8](../meta.md#meta-8)].

Finer items already conform and need no merging or renumbering [[meta-12](../meta.md#meta-12)].
Apply the rule to meta items too, keeping layout [[meta-1](../meta.md#meta-1)] and record identity [[meta-22](../meta.md#meta-22)] separate.
Apply the same discipline editorially to records.

The `item/sentence` finding for multi-sentence prose stays a warning, never an error [[lint-14](../packages/lint.md#lint-14)].
Review flagged items for a second requirement when touching them in this repository.
Fresh scaffolds must lint without findings.

## Consequences

Each item gives readers one claim to cite and test.
The warning directs attention to a passage whose meaning needs review.
