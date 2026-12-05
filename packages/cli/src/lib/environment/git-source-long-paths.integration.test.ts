// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { removeTree } from "../files.js";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, statSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultRunGit, gitSource } from "./index.js";

test("environments-46: Windows Git fetches and reuses a long package mirror without changing source configuration", { skip: process.platform !== "win32" }, async () => {
  const scratch = mkdtempSync(join(tmpdir(), "spex-git-longpaths-"));
  try {
    const origin = join(scratch, "origin");
    mkdirSync(origin);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: origin, encoding: "utf8", windowsHide: true }).trim();
    git("init", "--quiet", "--initial-branch=main");
    writeFileSync(join(origin, "README.md"), "Real file-transport source\n".repeat(64));
    git("add", "README.md");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--quiet", "-m", "Create Git source fixture");
    const head = git("rev-parse", "HEAD");
    const config = readFileSync(join(origin, ".git/config"));
    const mirrorName = "a".repeat(64) + "." + "b".repeat(36);
    // Match the observed APP failure: the mirror itself fits Git's directory
    // bound, but index-pack's keep file exceeds the legacy Windows path bound.
    const componentLength = 201 - join(scratch, "cache", "git", mirrorName).length - 1;
    assert.ok(componentLength > 0 && componentLength <= 255);
    const cache = join(scratch, "cache", "c".repeat(componentLength));
    assert.equal(join(cache, "git", mirrorName).length, 201);
    assert.ok(join(cache, "git", mirrorName, "objects/pack", "pack-" + "c".repeat(40) + ".keep").length > 260);
    const source = gitSource(cache, {
      runGit: (args, options) => defaultRunGit(["-c", "core.autocrlf=true", ...args], options),
    });
    const fetched = await source.fetch(pathToFileURL(origin).href, "main");
    assert.equal(fetched.commit, head);
    assert.deepEqual(readFileSync(join(fetched.dir, "README.md")), readFileSync(join(origin, "README.md")));
    const reused = await source.fetch(pathToFileURL(origin).href, head);
    assert.deepEqual(reused, fetched);
    assert.deepEqual(readFileSync(join(origin, ".git/config")), config);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("environments-54: two fetches of one Git source at once keep one mirror, no staged clone beside it", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "spex-git-mirror-"));
  t.after(() => removeTree(root));
  const git = (cwd: string, ...args: string[]) => execFileSync("git", [
    "-c", "user.name=Spex Test", "-c", "user.email=test@example.invalid", ...args,
  ], { cwd, env: { ...process.env, GIT_CONFIG_GLOBAL: join(root, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1" } });
  const work = join(root, "work");
  mkdirSync(work);
  git(work, "init", "-q", "-b", "main");
  writeFileSync(join(work, "README.md"), "# source\n");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "source");
  const bare = join(root, "source.git");
  git(root, "clone", "-q", "--bare", work, bare);
  // A URL, as a host serves it: no hard links into the source's objects.
  const url = pathToFileURL(bare).href;
  const cache = join(root, "cache");
  const source = gitSource(cache);
  const [first, second] = await Promise.all([source.fetch(url, "main"), source.fetch(url, "main")]);
  assert.equal(first.commit, second.commit, "[environments-13] both resolve the same commit");
  const mirrors = readdirSync(join(cache, "git"));
  assert.equal(mirrors.length, 1, `[environments-13] one mirror stands, no staged clone beside it: ${mirrors.join(", ")}`);
  const objects = readdirSync(join(cache, "git", mirrors[0]!, "objects"), { recursive: true, withFileTypes: true });
  assert.ok(objects.some(entry => entry.isFile() && (statSync(join(entry.parentPath, entry.name)).mode & 0o222) === 0),
    "the mirror holds Git's read-only objects");
});
