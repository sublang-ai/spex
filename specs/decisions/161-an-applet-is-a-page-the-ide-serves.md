<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-161: An Applet Is a Page the IDE Serves

## Status

Accepted (2026-10-29).
Amends [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).

## Context

- The owner's goal is that a spec package in every form — a spec, a skill, a playbook, a playbook with an applet showing a local page — publishes and installs end to end for a fresh user, the IDE showing the applet through an embedded browser component with no setup.
- DR-104 made `applets/<id>/` an artifact kind — "a browser-server application in its native layout; nothing more about applets is decided here". The core accepts and installs the files, the Playbooks surface lists the kind, the registry stores it, and nothing opens one.
- The owner's case: a playbook does the work and an applet shows a local page over it — a report, a board, a drawing of what the agents produced — and the IDE should show that page itself, through an embedded browser component, as soon as the package is installed.
- The core's endpoint carries WebSocket alone; the UI reads files through protocol commands and blob URLs; the desktop renderer is a `file://` page whose policy frames nothing, and the served page stands at the shell's own origin.
- A page from an installed package is someone else's code running inside the reader's IDE. It must reach neither the control plane — the endpoint's token — nor the home, nor the network with what it reads.
- The simple, reliable thing is a static page: nothing to build, start, port or stop, and nothing that runs outside the browser.

## Decision

Package applet exports declare the entry to be installed and made available to a host. The package validation confines those exports to the released applet’s files.

## Consequences

- The stand-in registry's fixtures gain a release with an applet, and a browser journey installs it, finds the tab, reads a file of the working folder through the frame, and is refused outside the capability, a navigation of the frame off the endpoint's origin among the refusals.
- What no policy governs is narrowed: the served answers turn DNS prefetching off (`X-DNS-Prefetch-Control: off`), so a `preconnect` hint's host name is the remaining channel, one host name wide; an applet remains code the reader chose to install, confined as far as a policy and the shells reach.
- The Spex Space guide describes the layout and what an applet can read; the registry's checks are unchanged.
