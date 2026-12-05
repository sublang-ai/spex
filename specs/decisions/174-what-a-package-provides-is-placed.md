<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-174: What a Package Provides Is Placed

## Status

Accepted (2026-11-01); revised (2026-11-26).
Amends [DR-012](012-spec-package-files.md), [DR-043](043-minimal-spec-editing.md), [DR-104](104-spec-package-format-and-client-environments.md), [DR-113](113-a-projects-environment-lives-in-its-working-folder.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-172](172-surfaces-a-fresh-user-reads.md).
Amended by [DR-176](176-global-playbooks-and-a-placed-playbook-runs.md), [DR-200](200-publishing-names-need-registry-authority.md).

## Context

- A design review of the package operations started from one gap: a spec package's spec could reach a project's agents as knowledge, but never its `specs/` as law.
- A release holds one spec.
  Installed only in the spex repository's clone, outside the working folder, it is read by no agent there, since agents read the skills in their own folders.
- Exported to agents as a generated skill, a spec still never reached a project's `specs/`, where the project's own specs could cite it, the linter could check it and a reader would look for it.
  A package under development at `spex-packages/<org>/<pkg>/` has the same gap: its spec is never a spec of the project developing it.
- A release's spec carries relative citations to peer files that exist only in its author's tree; outside that tree they resolve nowhere, and no step — publish, install, export — checks them.
- `spex new` copies or moves files into a package folder once, requests the folder by path and cannot be run again; it reads like `scaffold`, and moving a file out of the tree surprises.
- An install exports every selected artifact: a playbook's support skills reach the agents' folders, and a spec a playbook was compiled `from` is exported as knowledge though it is that playbook's source.
- A spec has two honest forms, a package's own documentation — a skill's instructions, a playbook's source — and a project's law, and the review settled who decides: not the consumer, through a flag or a request key, but the author, in the manifest.
- The owner asked that `specs/` stay plain Markdown any editor or agent reads without extra knowledge, and that a citation export cannot carry be warned about and dropped, never refused.

## Decision

The app uses the library’s placement results, including global generated skills, and keeps its built-in package behavior and views consistent with the project’s installed environment.

## Consequences

- A manifest without `provides` offers every kind it holds: a spec-only package's spec lands in each consumer's `specs/` at their next install, which is the change intended; a playbook compiled `from` its spec keeps that spec as its source.
- In a project, no generated spec skill is written; the global environment keeps it, so a spec added for yourself still reaches every session on this device.
- The linter knows a placed spec by its first line, so a placed spec unlisted in `map.md` draws no warning on any checkout, and the project's own files draw it as before.
- The registry checks a manifest's fields and refuses one it does not know, so its own check accepts `provides` in a change of its own before a manifest naming the field is published there; the stand-in registry shares the library's check and needs nothing.
