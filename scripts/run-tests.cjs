#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Cross-platform test runner that finds test files without
// relying on shell glob expansion.

const { readdirSync } = require("fs");
const { join } = require("path");
const { execFileSync } = require("child_process");

// Local selection only (release-65). The CLI and library share their
// entry points and packed tests. The guard suite lives under dist/guards.
function affectedPattern() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
  const base = git("merge-base", "origin/main", "HEAD").trim();
  const guards = ["src/guards", "src/lib/guards.ts", "specs/packages/guards.md"];
  const changed = git("diff", "--name-only", "--no-renames", base, "--", ...guards)
    || git("ls-files", "--others", "--exclude-standard", "--", ...guards);
  return changed ? "\\.test\\.js$" : String.raw`^(?!guards[\\/]).*\.test\.js$`;
}

const pattern = process.argv[2] === "affected" ? affectedPattern() : process.argv[2] || "\\.test\\.js$";
const regex = new RegExp(pattern);

// Recurses into dist/, so the library's tests under dist/lib/ run too.
const files = readdirSync(join(__dirname, "..", "dist"), { recursive: true })
  .filter((f) => regex.test(f))
  .sort()
  .map((f) => join("dist", f));

if (files.length === 0) {
  console.error(`No test files matching ${pattern}`);
  process.exit(1);
}

// --test-timeout turns a hung test into a named failure, and the exit
// guard does the same for a file that outlives its tests; no
// --test-force-exit, which loses the results a file has not yet reported
// (DR-253). Ten minutes a file on every host: the packed-command
// integration file starts many native CLI processes, which Windows
// private-storage checks slow past three minutes, and the guards' files
// run real TLC and the proof system side by side, which on a loaded
// runner took the slowest of them and the packed-command file past three
// minutes on Linux too.
const timeoutMs = 600000;
execFileSync(
  process.execPath,
  ["--test", `--test-timeout=${timeoutMs}`, "--import=@sublang/spex/testing/exit-guard", ...files],
  { stdio: "inherit" },
);
