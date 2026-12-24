<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-259: Guard Relationships Are Read, Not Marked

## Status

Accepted (2026-12-10); revised (2026-12-17).
Amended by [DR-270](270-spex-gives-the-agents-what-it-derives.md).

## Context

Readers need to find which items a guard protects and inspect the supporting evidence without running the checks.
The guard folder [[guards-1](../packages/guards.md#guards-1)] and the guard item's citation [[guards-2](../packages/guards.md#guards-2)] already identify that relationship, so a separate mark would add upkeep.

## Decision

Infer coverage from those folders and citations alone, never from a mark, sentence form, subject or phrase.
A Verification item with cases but no corresponding guard folder remains an ordinary test item.
One rule may have several guards.

Export one public reader, `readGuards` from `@sublang/spex/guards`, sharing the loading code with `spex verify` so the two never interpret a guard differently [[guards-73](../packages/guards.md#guards-73)].
`readGuards` reads files alone, runs no checks, starts no process, writes nothing and retains nothing between calls.
A host calls it at each use.
The command line prints its result for the project's root as `spex guard read` ([DR-270](270-spex-gives-the-agents-what-it-derives.md)).
Return one entry per guard in plain JSON a host can transmit unchanged.
Include the guard item and rule by ID, path and line, the items directly cited, each current case's kind, label, words and steps, and paths to translations, proofs, bindings and faults.
Give the approval state and changed inputs, compare the check record's digests with the current model files, code and kept faults' inputs and include recorded versions where available.
Return what could be read even for a broken guard, with the problems found.

## Consequences

Hosts read file contents by path.
A digest match alone establishes no pass, and the evidence is only as trustworthy as the record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).
The export and its fields are part of the package's public release contract.
