<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-022: Prompt-Based Spec Migration

## Status

Accepted (2026-08-04); revised (2026-12-14).
Amends [DR-012](012-spec-package-files.md), [DR-017](017-intent-records.md).

## Context

Migrating a spec tree calls for judgment about which behaviors belong together and what a citation means after a move.
A separate skill would duplicate the instructions and require installation and discovery specific to each agent.
The published CLI omits the repository’s `skills/` and `docs/`, so pointing there would send installed users to files they lack.

## Decision

Bundle one self-contained, agent-neutral migration prompt with the CLI.
When `spex scaffold --update` detects a legacy directory or an old-generation marker, it refreshes the framework and prints that prompt in place of the ordinary merge prompt [[scaffold-26](../packages/scaffold.md#scaffold-26)].
The CLI leaves legacy content untouched.
An AI agent applies the prompt to every legacy spec tree in the repository, preserving its meaning and record state.

The agent reconciles legacy content with the current package layout ([DR-000](000-spec-structure-format.md)) and moves legacy `iterations/` records into `intents/`.
Use `spex lint` as the sole mechanical gate and finish with human review.

## Consequences

A developer can give any capable agent the instructions printed by the installed CLI, with no separate guide to drift from them.
Only legacy trees need the longer prompt.
