#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Cross-platform test runner that finds test files without
// relying on shell glob expansion.

const { readdirSync } = require("fs");
const { join, sep } = require("path");
const { execFileSync } = require("child_process");

// For a contributor and a pull request's checks (release-43): the guard
// tool's own tests run only when a change reaches it, through its sources,
// the CLI modules it shares, its dependencies or the skill script they test.
function affectedTests() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
  const base = git("merge-base", "origin/main", "HEAD").trim();
  const inputs = [
    "src/guards", "src/lib", "specs/packages/guards.md", "src/cli.ts",
    "src/commands/run.ts", "src/commands/home.ts", "src/lint.ts", "src/resolve-base.ts",
    "src/append-agent-specs.ts", "src/copy-templates.ts", "src/bundled-scaffold.ts", "src/markdown.ts",
    "package-lock.json", "skills/guard-history/scripts",
  ];
  const guards = git("diff", "--name-only", "--no-renames", base, "--", ...inputs)
    || git("ls-files", "--others", "--exclude-standard", "--", ...inputs);
  return file => file.endsWith(".test.js") && (Boolean(guards) || !file.startsWith("guards" + sep));
}

const pattern = process.argv[2] || "\\.test\\.js$";
const regex = new RegExp(pattern);
const matches = pattern === "affected" ? affectedTests() : file => regex.test(file);

// Recurses into dist/, so the library's tests under dist/lib/ run too.
const files = readdirSync(join(__dirname, "..", "dist"), { recursive: true })
  .filter(matches)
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
// integration files start many native CLI processes, which Windows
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
