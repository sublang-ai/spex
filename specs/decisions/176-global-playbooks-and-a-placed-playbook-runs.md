<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-176: Global Playbooks, and a Placed Playbook Runs

## Status

Accepted (2026-11-02).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-172](172-surfaces-a-fresh-user-reads.md), [DR-174](174-what-a-package-provides-is-placed.md).

## Context

- The project's Playbooks tab listed every playbook a session there could run, from the project's packages and the global ones, and let the reader enable each in either config.
  A row under "Enabled" wore "Personal", offered "Enable for ⟨project⟩" as its primary act and, once pressed, "in ⟨project⟩" beside "Personal".
  The built-ins were seeded into the global config at first run, so this was every built-in's row on every project: the fresh user's view.
- One fact — which config holds the entry — was said three ways; "Personal" has no referent on a project page; the primary act wrote a file nobody needed written; and the rare act, a playbook for the team, outranked the daily one.
- The root was global acts on a project page.
  [DR-172](172-surfaces-a-fresh-user-reads.md) retired the global Playbooks entry so that no two pages competed for one job, and gave the project's tab both jobs.
- An entry does one thing: it binds a player per role.
  The runtime runs a playbook only with an entry, so "enabled" meant "has players somewhere", and Enable asked a question the defaults already answer.
- A playbook meant for every project of yours had to be created inside one of them, and no project was the right one.
- "built in" marked seven rows and the one package the Packages tab would not remove, and every new project's `spex.yaml` requested that package again; the owner asked why the built-ins are not simply global playbooks added at install.
- The owner asked for the fewest concepts, and for the word `npm -g` uses.

## Decision

Treat the built-in package like other package requests when removing from a project. The CLI operates on the current folder’s environment.

## Consequences

- One accepted loss: a project's playbook has no personal off switch.
- A home seeded before this change reads the same: its built-ins' entries are written entries, above the default; the one visible change is that a project package's playbook nobody enabled now runs, with its default players.
- A continued session whose playbook's package was removed reports the playbook gone, as it does today.
