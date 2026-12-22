<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# CLI release checks

From a clean checkout, run `npm ci` and `npm run smoke`. The smoke builds and lints the CLI, installs its tarball in a temporary npm prefix, and exercises fresh English and Chinese scaffolds, upgrades, and legacy-tree diagnostics through the installed executable. On failure its output names the retained working directory.

The smoke also checks the installed CLI for the `guard` skill's `--full` and `--keep` options and its `spex guard bundle`, `spex guard read` and `spex guard tools` commands.
With [Java and `SPEX_TLAPM` configured](guards.md#what-spex-verify-needs), as in full CI, it approves and checks a fixture guard in a temporary project.
It checks the retained proof statements and check record, that `spex guard bundle --provers` writes the same statements and that `spex guard read` gives the guard as approved and unchanged since its check, then applies a fault and requires a code violation.

Run `npm run smoke:migration` with a configured coding agent to check a real migration. `npm run smoke:migration -- --self-check` exercises the migration gates on fixtures. Record the live outcome when preparing the tag.

The release workflow prepares the version from the tag, runs the platform matrix, and checks the packed artifact before publishing. See the [release guide](releases/tag-driven-publishing.md).
