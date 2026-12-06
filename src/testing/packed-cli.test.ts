// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Test fixture shared by the packed CLI integration suites. The test
// suffix keeps it out of the published package.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function npm(args: string[], cwd: string): string {
  const npmPath = process.env.npm_execpath;
  const result = npmPath && npmPath.endsWith(".js")
    ? spawnSync(process.execPath, [npmPath, ...args], { cwd, encoding: "utf8" })
    : spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** Install the tarball that a user would receive in a fresh npm prefix. */
export function installPackedCli(scratch: string): { modules: string; cli: string } {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const packed = JSON.parse(npm(["pack", "--json", "--pack-destination", scratch], root))[0];
  const prefix = join(scratch, "prefix");
  npm(["install", "--global", "--prefix", prefix, "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline", join(scratch, packed.filename)], scratch);
  const modules = join(prefix, process.platform === "win32" ? "node_modules" : join("lib", "node_modules"));
  const cli = join(modules, "@sublang", "spex", "dist", "cli.js");
  assert.ok(existsSync(cli), cli);
  return { modules, cli };
}
