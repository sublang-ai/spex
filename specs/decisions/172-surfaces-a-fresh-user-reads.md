<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-172: Package and Space Surfaces a Fresh User Reads

## Status

Accepted (2026-10-31) on the owner's direction to make every package and Space operation easy to understand for a person who installed Spex today, favoring simple and reliable over complete.
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-120](120-the-instance-is-the-space.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-168](168-independent-package-registry.md).
Amended by [DR-174](174-what-a-package-provides-is-placed.md), [DR-176](176-global-playbooks-and-a-placed-playbook-runs.md).

## Context

A fresh-user audit of every phrase and flow of the package and Space operations, in the code, the catalogs, the journeys and the English catalog read with no other context, found the same roots behind the owner's examples.
The thing a person signs in to had four names on one screen: Space, instance, host and site; this computer had three; "records" meant a project's synced history, a decision record and a transcript line.
The package manager's own nouns stood on surfaces as if they were the user's: environment, request, resolve, lock, placement, namespace, manifest.
The Space surface listed spex repositories named `<name>-spex`; "Join" named two acts — cloning records here, and merging two unrelated histories — under one phrase; a repair named a spex repository and a path where the reader knows the project by its name.
The sign-in card held two controls for one choice and three sentences around one button; a project row assembled its standing from a dot, two phrases, a badge and a count; the IDE said "Resolve again" where the command line said update.
A sync's conflict read "Needs your choice" on the row, its picker in a tab the row opened; and after the reader chose where a project's records sync, a separate sharing confirmation asked the same question again before anything was sent.

## Decision

The CLI exposes the package actions of the environment in the current folder. Its help uses the package vocabulary familiar to a person moving between the CLI and IDE.

## Consequences

Consumers can use this behavior through the public package.
