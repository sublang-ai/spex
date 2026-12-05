<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-022: Prompt-Based Spec Migration

## Status

Accepted.
Amends [DR-012](012-spec-package-files.md), [DR-017](017-intent-records.md).

## Context

- Spec-generation migration requires judgment, so it cannot be reduced to CLI rewrites.
- The earlier mechanical migration of [DR-012](012-spec-package-files.md) and [DR-017](017-intent-records.md) restructured legacy trees in the CLI, and the installable migration skill chosen after it duplicates an agent prompt while adding installation and agent-specific discovery steps.
- The published CLI does not ship the repository's `skills/` or `docs/` directories, so its guidance points installed users at files they do not have.

## Decision

The spec view explains that the scaffold refreshes framework files and prints a migration prompt for an agent to apply to the project.

## Consequences

- Any capable AI agent can migrate a tree without installing or discovering a skill.
- Legacy updates print a longer prompt, but only when that judgment work is required.
