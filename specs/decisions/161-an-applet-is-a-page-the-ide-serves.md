<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-161: An Applet Is a Static Page

## Status

Accepted (2026-10-29); revised (2026-12-18).
Amends [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-266](266-spec-package-format-3.md).

## Context

A playbook can produce a report or a drawing that a reader wants to open as soon as the package is installed.
A page supplied by a publisher is untrusted code.
The host must keep its controls, credentials and home files out of the page’s reach and prevent it from sending what it reads over the network.
Building it or starting a server supplied by the package would run that code outside the browser and require setup on each device.

## Decision

An applet is a static web application.
It is served as supplied, without a build or a server supplied by the package.
Its release layout and validation follow [DR-266](266-spec-package-format-3.md).

## Consequences

For a registry or Git package, the installer supplies the applet’s files unchanged.
A path source uses the applet folder in place.
Neither requires a build or a server supplied by the package.
