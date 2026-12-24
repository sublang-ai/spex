<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# CLI release checks

From a clean checkout, run `npm ci` and `npm run smoke`. The smoke builds and lints the CLI, installs its tarball in a temporary npm prefix, and exercises fresh English and Chinese scaffolds, upgrades, and legacy-tree diagnostics through the installed executable. On failure its output names the retained working directory.

The smoke also checks the installed CLI for the `guard` skill's `--full`, `--revise` and `--output` options and its `spex guard bundle`, `spex guard read` and `spex guard tools` commands.
With [Java and `SPEX_TLAPM` configured](guards.md#what-spex-verify-needs), as in the [full checks](releases/publishing-the-cli.md#full-checks), it approves and checks a fixture guard in a temporary project.
It checks the retained proof statements, the check record and the [report file](guards.md#keeping-a-runs-files), that `spex guard bundle --provers` writes the same statements and that `spex guard read` gives the guard as approved and unchanged since its check, then applies a fault and requires a report file that says the code violates the rule.

Run `npm run smoke:migration` with a configured coding agent to check a real migration. `npm run smoke:migration -- --self-check` exercises the migration gates on fixtures. Give the live outcome when you start the release, which records it with the tag. If the agent's provider fails, you may retry or waive the run and give the reason instead.

The release runs the first smoke itself, on the archive it goes on to publish. To try an archive you already have, build the commit it came from with `npm ci` and `npm run build`, then run `SPEX_TEST_ARCHIVE=<archive> node scripts/cli-smoke.mjs`. See [Publishing the CLI](releases/publishing-the-cli.md).
