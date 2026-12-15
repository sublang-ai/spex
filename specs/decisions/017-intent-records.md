<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-017: Intent Records

## Status

Accepted (2026-07-25); revised (2026-12-14).
Amended by [DR-022](022-prompt-based-migration.md).

## Context

A package’s Intent states its standing purpose.
For a particular change, a reader needs to know what was intended, what is done and what remains.
That tracking can end without losing the design or the required behavior.

## Decision

Track an intent in an intent record (IR) if it spans commits or needs tracking before work begins.
Otherwise a single commit suffices.
Record only what explains the intent and its progress.
Size each task to one commit [[meta-5](../meta.md#meta-5)].
Refer to commits and issues instead of duplicating their contents.

Use `specs/intents/<NNN>-<kebab-case>.md` [[meta-1](../meta.md#meta-1)] and keep the record number stable so commit and issue references survive a move.
A commit realizing a recorded intent gives the bare `IR-<N>` in its subject or body [[git-5](../packages/git.md#git-5)] with no need for a separate trailer.
No other spec, including the map or another IR, may cite or name it [[meta-18](../meta.md#meta-18)].

In historical decision and intent records, keep “iteration” where it means a work cycle.
So a project can check its records before migration, `spex lint` reads IRs in `specs/iterations/` without warning about that directory when `specs/intents/` is absent.
It warns when both directories exist because they split one set of records, and rejects duplicate IR numbers across the set [[lint-4](../packages/lint.md#lint-4)].

## Consequences

An IR is disposable [[meta-28](../meta.md#meta-28)].
Its removal leaves the decisions, behavior and all spec citations intact.
