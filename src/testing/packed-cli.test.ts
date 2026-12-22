// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Test fixture shared by the packed CLI integration suites. The test
// suffix keeps it out of the published package.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function npm(args: string[], cwd: string): string {
  const npmPath = process.env.npm_execpath;
  const result = npmPath && npmPath.endsWith(".js")
    ? spawnSync(process.execPath, [npmPath, ...args], { cwd, encoding: "utf8" })
    : spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** The archive SPEX_TEST_ARCHIVE names, or without one an archive packed from this build. */
function archive(scratch: string): string {
  const given = process.env.SPEX_TEST_ARCHIVE;
  if (given) {
    const path = resolve(given);
    assert.ok(existsSync(path), `SPEX_TEST_ARCHIVE names no file: ${path}`);
    return path;
  }
  const root = fileURLToPath(new URL("../..", import.meta.url));
  return join(scratch, JSON.parse(npm(["pack", "--json", "--pack-destination", scratch], root))[0].filename);
}

/** Install the tarball that a user would receive in a fresh npm prefix. */
export function installPackedCli(scratch: string): { modules: string; cli: string } {
  const prefix = join(scratch, "prefix");
  npm(["install", "--global", "--prefix", prefix, "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline", archive(scratch)], scratch);
  const modules = join(prefix, process.platform === "win32" ? "node_modules" : join("lib", "node_modules"));
  const cli = join(modules, "@sublang", "spex", "dist", "cli.js");
  assert.ok(existsSync(cli), cli);
  assert.ok(existsSync(join(modules, "@sublang", "spex", "dist", "commands", "settle.js")));
  return { modules, cli };
}

export interface Ran { code: number | null; stdout: string; stderr: string }

/** Run the installed CLI with a scratch home and no inherited server overrides. */
export async function runPackedCli(
  cli: string, cwd: string, home: string, args: string[], vars: NodeJS.ProcessEnv = {}, preload?: string,
): Promise<Ran> {
  const env: NodeJS.ProcessEnv = { ...process.env, ...vars, SPEX_HOME: home };
  delete env.SPEX_SERVER_URL;
  delete env.SPEX_HOST_URL;
  const child = spawn(process.execPath, [...(preload ? ["--require", preload] : []), cli, ...args], {
    cwd, env, stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (data) => { stdout += data; });
  child.stderr.setEncoding("utf8").on("data", (data) => { stderr += data; });
  const code = await new Promise<number | null>((done, reject) => {
    child.on("error", reject);
    child.on("close", done);
  });
  // Keep supported Windows fallback warnings visible, separate from the
  // diagnostic being asserted. No other warning may disappear.
  if (process.platform === "win32") {
    const fallback = /^\(node:\d+\) \[FS_SAFE_NATIVE_FALLBACK\] FsSafeWarning: windows-(?:owner-dacl|private-creation|private-directory) is using its portable fallback because [^\r\n]+\r?\n/gm;
    const diagnostics = stderr.match(fallback);
    if (diagnostics) {
      for (const warning of diagnostics) process.stderr.write(warning);
      stderr = stderr.replace(fallback, "").replace(/^\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\r?\n/m, "");
    }
  }
  return { code, stdout, stderr };
}

/** Compare files, execute bits, links and empty folders without following links. */
export function snapshot(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  if (!existsSync(root)) return files;
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(root, relative)).sort()) {
      if (!relative && name === ".git") continue;
      const path = relative ? `${relative}/${name}` : name;
      const file = join(root, path);
      const stat = lstatSync(file);
      if (stat.isDirectory()) { files[`${path}/`] = ""; walk(path); }
      else if (stat.isFile()) files[path] = `${stat.mode & 0o111}:${readFileSync(file, "base64")}`;
      else files[path] = stat.isSymbolicLink() ? `link:${readlinkSync(file)}` : "special";
    }
  };
  walk("");
  return files;
}
