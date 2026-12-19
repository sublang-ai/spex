// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs, { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Environment } from "./commands/environment.js";
import { CredentialsBusy, credentialsPath, fileCredentialStore } from "./lib/git-host.js";

const origin = "https://packages.invalid";
const initial = { access: "first", refresh: "original", accessExpiresAt: Number.MAX_SAFE_INTEGER };

function scratch(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "spex-writers-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const store = fileCredentialStore(home, origin, "registry");
  assert.ok(store.replace(null, initial));
  return { home, store };
}

test("storage-66: another process cannot sign out in the middle of publishing a refresh", async (t) => {
  const { home, store } = scratch(t);
  const next = { ...initial, access: "rotated" };
  const rename = fs.renameSync;
  let attempted = false;
  // Stop exactly at publication. The child already knows the old pair.
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === credentialsPath(home)) {
      attempted = true;
      const child = spawnSync(process.execPath, ["--input-type=module", "-e", `
        import { fileCredentialStore } from ${JSON.stringify(new URL("./lib/git-host.js", import.meta.url).href)};
        const store = fileCredentialStore(process.argv[1], ${JSON.stringify(origin)}, "registry");
        try {
          console.log(store.replace(${JSON.stringify(initial)}, null));
        } catch (error) {
          if (error.code !== "credentials_busy") throw error;
          console.log("locked");
        }
      `, home], { encoding: "utf8" });
      assert.equal(child.status, 0, child.stderr);
      assert.equal(child.stdout.trim(), "locked");
    }
    rename(from, to);
  });
  syncBuiltinESMExports();
  try {
    assert.ok(store.replace(initial, next));
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.ok(attempted);
  assert.equal(store.replace(initial, null), false);
  assert.deepEqual(await store.read(), next);
});

test("storage-66: a registry refusal cannot erase a new pair with the same access secret", async (t) => {
  const { home, store } = scratch(t);
  const previous = process.env.SPEX_HOME;
  t.after(() => {
    if (previous === undefined) delete process.env.SPEX_HOME;
    else process.env.SPEX_HOME = previous;
  });
  process.env.SPEX_HOME = home;
  const project = mkdtempSync(join(tmpdir(), "spex-reader-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  writeFileSync(join(project, "spex.yaml"), "format: 2\npackages: {}\n");
  const replacement = { ...initial, refresh: "replacement" };
  t.mock.method(globalThis, "fetch", async (_input: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer first");
    assert.ok(store.replace(initial, replacement));
    return Response.json({ error: { code: "token_revoked", message: "This device was signed out." } }, { status: 401 });
  });
  const registry = new Environment(project).registryClientAt(origin);
  await assert.rejects(registry.index("acme/kit"), { code: "token_revoked" });
  assert.deepEqual(await store.read(), replacement);
});

function lockOf(home: string, payload: Record<string, unknown>): string {
  const lock = `${credentialsPath(home)}.lock`;
  writeFileSync(lock, JSON.stringify(payload), { mode: 0o600 });
  return lock;
}

test("storage-19: a lock left by a process that ended is taken over", async (t) => {
  const { home, store } = scratch(t);
  // A process of this machine that has ended: its lock blocks no writer.
  const ended = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
  const lock = lockOf(home, { pid: Number(ended.stdout), host: hostname(), createdAt: new Date().toISOString() });
  const next = { ...initial, access: "rotated" };
  assert.ok(store.replace(initial, next));
  assert.deepEqual(await store.read(), next);
  assert.equal(existsSync(lock), false);
});

test("storage-19: a lock held past any one step is taken over", async (t) => {
  const { home, store } = scratch(t);
  // A running holder that has kept the lock far longer than a step takes.
  lockOf(home, { pid: process.ppid, host: hostname(), createdAt: new Date(Date.now() - 60_000).toISOString() });
  assert.ok(store.replace(initial, null));
  assert.equal(await store.read(), null);
});

test("storage-19: a lock a running process holds ends the write with a plain message", async (t) => {
  const { home, store } = scratch(t);
  const lock = lockOf(home, { pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() });
  const before = readFileSync(credentialsPath(home), "utf8");
  assert.throws(() => store.replace(initial, null), (error: unknown) => {
    assert.ok(error instanceof CredentialsBusy);
    assert.equal(error.code, "credentials_busy");
    assert.match(error.message, /^Another Spex process is changing .+ — nothing was changed; retry$/);
    return true;
  });
  assert.equal(readFileSync(credentialsPath(home), "utf8"), before);
  assert.ok(existsSync(lock));
});
