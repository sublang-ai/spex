// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs, { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { hostname, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { Environment } from "./commands/environment.js";
import { CredentialsBusy, credentialsPath, fileCredentialStore } from "./lib/git-host.js";
import { spaceSignIn, storeSpaceSignIn } from "./testing/earlier-home.test.js";

const origin = "https://packages.invalid";
const initial = { access: "first", refresh: "original", accessExpiresAt: Number.MAX_SAFE_INTEGER };

function scratch(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "spex-writers-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const store = fileCredentialStore(home, origin);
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
        const store = fileCredentialStore(process.argv[1], ${JSON.stringify(origin)});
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

test("storage-68: a sign-in an earlier version stored for a Space stays as it is", async (t) => {
  const { home, store } = scratch(t);
  const space = { access: "space", refresh: "space-refresh", accessExpiresAt: 0 };
  storeSpaceSignIn(home, origin, space);
  assert.deepEqual(await store.read(), initial, "[storage-19] the registry's slot alone is read");
  assert.ok(store.replace(initial, null));
  assert.deepEqual(spaceSignIn(home, origin), space);
  assert.equal(await store.read(), null, "[storage-19] it is never read as the registry's");
  assert.ok(store.replace(null, initial));
  assert.deepEqual(spaceSignIn(home, origin), space);
});

test("storage-68: a lock left by a process that ended is taken over", async (t) => {
  const { home, store } = scratch(t);
  // A process of this machine that has ended: its lock blocks no writer.
  const ended = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
  const lock = lockOf(home, { pid: Number(ended.stdout), host: hostname(), createdAt: new Date().toISOString() });
  const next = { ...initial, access: "rotated" };
  assert.ok(store.replace(initial, next));
  assert.deepEqual(await store.read(), next);
  assert.equal(existsSync(lock), false);
});

test("storage-68: a lock made before this machine started is taken over", async (t) => {
  const { home, store } = scratch(t);
  // A running process has the ID by now.
  const lock = lockOf(home, { pid: process.ppid, host: hostname(), createdAt: new Date(Date.now() - uptime() * 1000 - 60_000).toISOString() });
  assert.ok(store.replace(initial, null));
  assert.equal(await store.read(), null);
  assert.equal(existsSync(lock), false);
});

test("storage-68: a lock a running process has held past ten seconds is kept", async (t) => {
  const { home, store } = scratch(t);
  // A suspended holder still writes from its own read once resumed.
  const lock = lockOf(home, { pid: process.ppid, host: hostname(), createdAt: new Date(Date.now() - 11_000).toISOString() });
  const before = readFileSync(credentialsPath(home), "utf8");
  assert.throws(() => store.replace(initial, null), CredentialsBusy);
  assert.equal(readFileSync(credentialsPath(home), "utf8"), before);
  assert.ok(existsSync(lock));
});

for (const [name, next] of [["refresh", { ...initial, access: "rotated" }], ["sign-out", null]] as const) {
  test(`storage-68: a ${name} that no longer holds the lock changes nothing`, (t) => {
    const { home, store } = scratch(t);
    const file = credentialsPath(home);
    const before = readFileSync(file, "utf8");
    const read = fs.readFileSync;
    // Another writer takes the lock once this one has read the file.
    t.mock.method(fs, "readFileSync", ((...args: Parameters<typeof read>) => {
      if (args[0] === file) writeFileSync(`${file}.lock`, "another writer's");
      return read(...args);
    }) as typeof read);
    syncBuiltinESMExports();
    try { assert.throws(() => store.replace(initial, next), CredentialsBusy); }
    finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
    assert.equal(readFileSync(file, "utf8"), before);
    assert.equal(readFileSync(`${file}.lock`, "utf8"), "another writer's");
  });
}

test("storage-68: a lock a running process holds ends the write with a plain message", async (t) => {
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

/** The refresh lock's file of the registry slot (storage-71). */
function refreshLockPath(home: string): string {
  return join(home, "local", `refresh-${createHash("sha256").update(`registry:${origin}`).digest("hex")}.lock`);
}

test("storage-71: one process at a time holds a slot's refresh lock, holding up nothing else", async (t) => {
  const { home, store } = scratch(t);
  let release!: () => void;
  let taken!: () => void;
  const holding = new Promise<void>((resolve) => { taken = resolve; });
  const held = store.withRefreshLock!(() => new Promise<void>((resolve) => { release = resolve; taken(); }));
  await holding;
  const text = readFileSync(refreshLockPath(home), "utf8");
  const holder = JSON.parse(text);
  assert.equal(holder.pid, process.pid);
  assert.equal(holder.host, hostname());
  assert.ok(Math.abs(Date.now() - Date.parse(holder.createdAt)) < 60_000);
  for (const secret of [initial.access, initial.refresh]) assert.ok(!text.includes(secret));

  const child = spawn(process.execPath, ["--input-type=module", "-e", `
    import { fileCredentialStore } from ${JSON.stringify(new URL("./lib/git-host.js", import.meta.url).href)};
    const store = fileCredentialStore(process.argv[1], ${JSON.stringify(origin)});
    const step = store.withRefreshLock(async () => { console.log((await store.read()).access); });
    console.log("asked");
    await step;
  `, home], { stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => { child.kill("SIGKILL"); });
  const closed = once(child, "close");
  let out = "";
  const asked = new Promise<void>((resolve) => {
    child.stdout.on("data", (bytes) => { out += String(bytes); if (out.includes("asked")) resolve(); });
  });
  await asked;
  // Another registry's slot, and a write to this slot, go on.
  assert.equal(await fileCredentialStore(home, "https://other.invalid").withRefreshLock!(async () => "free"), "free");
  assert.ok(store.replace(initial, { ...initial, access: "rotated" }));
  await delay(300);
  assert.equal(out.trim(), "asked");
  release();
  await held;
  assert.deepEqual(await closed, [0, null]);
  assert.deepEqual(out.trim().split(/\r?\n/), ["asked", "rotated"]);
  assert.equal(existsSync(refreshLockPath(home)), false);
});

test("storage-71: a refresh lock left by an ended process or held past a minute is taken over", async (t) => {
  const { home, store } = scratch(t);
  const ended = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
  for (const left of [
    { pid: Number(ended.stdout), createdAt: new Date().toISOString() },
    { pid: process.ppid, createdAt: new Date(Date.now() - 61_000).toISOString() },
  ]) {
    writeFileSync(refreshLockPath(home), JSON.stringify({ ...left, host: hostname() }), { mode: 0o600 });
    assert.equal(await store.withRefreshLock!(async () => "taken"), "taken");
    assert.equal(existsSync(refreshLockPath(home)), false);
  }
});

test("storage-71: a refresh lock a running process holds ends the wait after 45 seconds", async (t) => {
  const { home, store } = scratch(t);
  const lock = JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() });
  writeFileSync(refreshLockPath(home), lock, { mode: 0o600 });
  const now = performance.now.bind(performance);
  let passed = 0;
  t.mock.method(performance, "now", () => now() + passed);
  let ran = false;
  let ended = false;
  const wait = store.withRefreshLock!(async () => { ran = true; }).finally(() => { ended = true; });
  const refused = assert.rejects(wait, (error: unknown) => {
    assert.ok(error instanceof CredentialsBusy);
    assert.match(error.message, /^Another Spex process is changing .+ — nothing was changed; retry$/);
    return true;
  });
  await delay(200);
  passed = 40_000;
  await delay(200);
  assert.equal(ended, false);
  passed = 45_000;
  await refused;
  assert.equal(ran, false);
  assert.equal(readFileSync(refreshLockPath(home), "utf8"), lock);
});
