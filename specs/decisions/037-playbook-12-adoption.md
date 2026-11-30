<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-037: Playbook 12's Host Contract

## Status

Accepted (2026-09-01).
Amends [DR-036](036-file-state-store.md).
Amended by [DR-045](045-unified-session-storage.md), [DR-059](059-issue-delivery-through-dev.md), [DR-080](080-the-config-directory-is-named-config.md), [DR-104](104-spec-package-format-and-client-environments.md), [DR-154](154-the-seed-follows-playbooks-rule.md), [DR-254](254-sessions-are-a-manifest-and-a-replay-log.md).

## Context

- Playbook 12 changed what an embedding host must do ([DR-003](003-runtime-reuse.md)): registry manifests advertise an artifact schema; the shared config moves under the Spex root with a one-time relocation from the XDG location; both CLI presentations tee a token-free replay stream beside each session; a `dev` planning playbook joins the built-ins.

## Decision

### Artifact schemas from the installed engine

- The artifact schemas a manifest may advertise are read from the installed package, never restated in Spex or its fixtures, so a release that moves the schema moves the check with it.

### Built-ins

- `dev` joins the built-in catalog beside code, review, and decide.

### Config relocation

- A config still at the former XDG location relocates once into the canonical path exactly as the launcher relocates it: only when the canonical path is absent, bytes and permission bits preserved, published with an exclusive link, the legacy file left in place; an explicit `--config` moves nothing.
  Whichever host launches first performs the move, and neither seeds a starter over a config the user already had.

## Consequences

- The core-service package carries the relocation item.
- The playbook-library catalog includes `dev`.
