// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Real processes sharing one home refresh one sign-in (git-host-43,
// git-host-44). The service accepts each refresh secret once, revokes the
// device on a second use and ends the access secret as it refreshes.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";

import { fileCredentialStore, type AuthScope, type CredentialStore, type StoredCredential } from "./lib/git-host.js";
import { makeRelease } from "./testing/index.js";

const CLI = fileURLToPath(new URL("./cli.js", import.meta.url));
const SCOPES: AuthScope[] = ["registry", "space"];
const TOKEN = "/api/v1/auth/token";
const REVOKE = "/api/v1/auth/revoke";
const HOUR = 3_600_000;

interface Gate { arrived: Promise<void>; open: () => void }

/** One device of one purpose, at a service of its own. */
async function service(t: TestContext, scope: AuthScope) {
  let issued = 0;
  const pair = () => ({ access: `access-${issued}`, refresh: `refresh-${issued}` });
  const spent = new Set<string>();
  const requests: { path: string; bearer: string | undefined }[] = [];
  const gates = new Map<string, { arrive: () => void; opened: Promise<void> }>();
  const state = { revoked: false, lifetime: 3600, unanswered: false, limited: false };
  const passGate = async (path: string): Promise<void> => {
    const gate = gates.get(path);
    gates.delete(path);
    gate?.arrive();
    await gate?.opened;
  };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += String(chunk);
    const body = raw ? JSON.parse(raw) : {};
    const path = req.url!;
    const bearer = req.headers.authorization?.replace(/^Bearer /, "");
    requests.push({ path, bearer });
    const answer = (value: unknown, status = 200): void => {
      res.writeHead(status, { "content-type": "application/json", ...(status === 429 ? { "retry-after": "60" } : {}) });
      res.end(status === 204 ? undefined : JSON.stringify(value));
    };
    const signedIn = !state.revoked && bearer === pair().access;
    if (path === TOKEN) {
      assert.equal(body.scope, scope);
      if (state.unanswered) return;
      if (spent.has(body.refresh_token)) state.revoked = true;
      if (state.revoked || body.refresh_token !== pair().refresh) return answer({ error: "invalid_grant" }, 400);
      spent.add(body.refresh_token);
      issued += 1;
      const next = { access_token: pair().access, refresh_token: pair().refresh, expires_in: state.lifetime };
      await passGate(path);
      return answer(next);
    }
    if (path === REVOKE) {
      await passGate(path);
      if (!signedIn) return answer({ error: "invalid_token" }, 401);
      state.revoked = true;
      return answer(null, 204);
    }
    if (path === "/api/v1/registry") return answer({ origin, display_name: "Registry", providers: [] });
    if (state.limited) { state.limited = false; return answer({ error: { code: "rate_limited", message: "Wait." } }, 429); }
    if (!signedIn) return answer({ error: { code: "invalid_token", message: "unknown app token" } }, 401);
    if (path === "/api/v1/account/orgs") return answer({ orgs: [{ name: "acme", path: "acme", role: "Owner" }] });
    return answer({ id: "1", login: "reader", display_name: null });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(() => { server.closeAllConnections(); server.close(); });
  return {
    origin, scope, state, requests, pair,
    count: (path: string) => requests.filter((request) => request.path === path).length,
    /** Hold the answer to the next request of `path`: a refresh already
     * made, a revocation not yet. */
    hold: (path: string): Gate => {
      let arrive!: () => void;
      let open!: () => void;
      const arrived = new Promise<void>((resolve) => { arrive = resolve; });
      const opened = new Promise<void>((resolve) => { open = resolve; });
      gates.set(path, { arrive, opened });
      return { arrived, open };
    },
  };
}
type Service = Awaited<ReturnType<typeof service>>;

/** A home signed in at the service, its access secret expiring in `ms`. */
function signedIn(t: TestContext, at: Service, ms: number): { home: string; store: CredentialStore; held: StoredCredential } {
  const home = mkdtempSync(join(tmpdir(), "spex-refresh-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const store = fileCredentialStore(home, at.origin, at.scope);
  const held = { ...at.pair(), accessExpiresAt: Date.now() + ms };
  assert.ok(store.replace(null, held));
  return { home, store, held };
}

const PROCESS = `
  import { fileCredentialStore, GitHostClient } from ${JSON.stringify(new URL("./lib/git-host.js", import.meta.url).href)};
  const { home, origin, scope, task, ahead } = JSON.parse(process.argv[1]);
  const say = (line) => console.log(JSON.stringify(line));
  const store = fileCredentialStore(home, origin, scope);
  const credentials = { ...store, withRefreshLock: (step) => { say("asks"); return store.withRefreshLock(step); } };
  // A client that lets its requests take longer than a refresh may.
  const client = new GitHostClient({ url: origin, label: "test", scope, credentials, requestTimeoutMs: 60_000, now: () => Date.now() + ahead });
  const tasks = {
    call: async () => (await client.me()).login,
    access: async () => (await client.accessCredential()).access,
    "sign-out": () => client.signOutWithResult(),
    hold: () => store.withRefreshLock(() => new Promise((resolve) => { process.stdin.once("data", resolve); say("holds"); })),
    limited: async () => {
      await client.me().catch(() => undefined);
      const held = await store.read();
      store.replace(held, { ...held, accessExpiresAt: 0 });
      say("limited");
      return (await client.me({ wait: true })).login;
    },
  };
  // A client's wait for a rate limit keeps no process alive.
  setInterval(() => {}, 1000);
  const from = performance.now();
  const ended = (outcome) => say({ ...outcome, ms: performance.now() - from });
  await tasks[task]().then((value) => ended({ value }), (error) => ended({ code: error.code, kind: error.kind, message: error.message }));
  process.exit();
`;

interface Outcome { value?: string; code?: string | null; kind?: string; message?: string; ms: number }

/** Take the credential file's lock as this running process; give it back with the result. */
function lockFile(home: string): () => void {
  const lock = join(home, "local", "credentials.yaml.lock");
  writeFileSync(lock, JSON.stringify({ pid: process.pid, host: hostname(), createdAt: new Date().toISOString() }));
  return () => rmSync(lock, { force: true });
}

/** Another process on `home`, its clock `ahead`: `said` waits for a line
 * it prints, `ended` for its outcome. */
function start(t: TestContext, at: Service, home: string, task: string, ahead = 0) {
  const child = spawn(process.execPath, ["--input-type=module", "-e", PROCESS, JSON.stringify({ home, origin: at.origin, scope: at.scope, task, ahead })], { stdio: ["pipe", "pipe", "inherit"] });
  t.after(() => { child.kill("SIGKILL"); });
  const lines: string[] = [];
  const waiting = new Map<string, () => void>();
  let end!: (outcome: Outcome) => void;
  const ended = new Promise<Outcome>((resolve) => { end = resolve; });
  createInterface({ input: child.stdout }).on("line", (raw) => {
    const line = JSON.parse(raw) as string | Outcome;
    if (typeof line !== "string") return end(line);
    lines.push(line);
    waiting.get(line)?.();
  });
  return {
    lines, ended,
    running: () => child.exitCode === null && child.signalCode === null,
    said: (line: string): Promise<void> => lines.includes(line) ? Promise.resolve() : new Promise((resolve) => { waiting.set(line, resolve); }),
    release: () => { child.stdin.write("\n"); },
  };
}

function spex(home: string, cwd: string, ...args: string[]): Promise<{ code: number | null; out: string }> {
  const child = spawn(process.execPath, [CLI, ...args], { cwd, env: { ...process.env, SPEX_HOME: home }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (bytes) => { out += String(bytes); });
  return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, out })); });
}

/** The device stands, and the home holds the pair it was last issued. */
async function assertSignedIn(at: Service, store: CredentialStore): Promise<void> {
  assert.equal(at.state.revoked, false, "the device is not revoked");
  const { access, refresh } = (await store.read())!;
  assert.deepEqual({ access, refresh }, at.pair());
}

for (const scope of SCOPES) {
  test(`git-host-43: six processes at one expired ${scope} sign-in refresh it once`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 0);
    // Keep the first refresh unanswered while the other processes start.
    const refresh = at.hold(TOKEN);
    void refresh.arrived.then(() => delay(1500)).then(refresh.open);
    if (scope === "registry") {
      const work = mkdtempSync(join(tmpdir(), "spex-refresh-work-"));
      t.after(() => rmSync(work, { recursive: true, force: true }));
      writeFileSync(join(work, "spex.yaml"), `format: 2\nregistry: ${at.origin}\npackages: {}\n`);
      await makeRelease(join(work, "spex-packages/acme/hello"), {
        format: 3, org: "acme", name: "hello", version: "0.1.0", description: "Greets", license: "Apache-2.0", main: ["skills/greet"],
      }, { "skills/greet/SKILL.md": "---\nname: greet\ndescription: Greets\n---\n\nGreet.\n" });
      const ran = await Promise.all(Array.from({ length: 6 }, () => spex(home, work, "publish", "acme/hello", "--dry-run")));
      for (const { code, out } of ran) {
        assert.equal(code, 0, out);
        assert.match(out, /publishing rights checked/);
      }
    } else {
      const ran = await Promise.all(Array.from({ length: 6 }, () => start(t, at, home, "call").ended));
      assert.deepEqual(ran.map((outcome) => outcome.value), Array(6).fill("reader"));
    }
    assert.equal(at.count(TOKEN), 1);
    await assertSignedIn(at, store);
  });

  test(`git-host-43: a waiting ${scope} call refreshes another pair about to expire`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 0);
    at.state.lifetime = 30;
    const refresh = at.hold(TOKEN);
    const first = start(t, at, home, "access");
    await refresh.arrived;
    const call = start(t, at, home, "call");
    await call.said("asks");
    at.state.lifetime = 3600;
    refresh.open();
    assert.equal((await call.ended).value, "reader");
    assert.equal((await first.ended).value, "access-1");
    assert.equal(at.count(TOKEN), 2);
    await assertSignedIn(at, store);
  });

  test(`git-host-43: a ${scope} call uses the pair a sign-out refreshed`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 0);
    const revocation = at.hold(REVOKE);
    const signOut = start(t, at, home, "sign-out");
    await revocation.arrived;
    await assertSignedIn(at, store);
    assert.equal((await start(t, at, home, "call").ended).value, "reader");
    assert.equal(at.count(TOKEN), 1);
    revocation.open();
    assert.equal((await signOut.ended).value, "revoked");
    assert.equal(await store.read(), null);
  });

  test(`git-host-43: a ${scope} sign-out leaves the pair another process refreshed`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 0);
    const refresh = at.hold(TOKEN);
    const first = start(t, at, home, "access");
    await refresh.arrived;
    const signOut = start(t, at, home, "sign-out");
    await signOut.said("asks");
    refresh.open();
    assert.equal((await signOut.ended).code, "changed");
    assert.equal((await first.ended).value, "access-1");
    assert.equal(at.count(TOKEN), 1);
    await assertSignedIn(at, store);
  });

  test(`git-host-43: a waiting ${scope} call sends nothing once the pair is removed`, async (t) => {
    const at = await service(t, scope);
    const { home, store, held } = signedIn(t, at, 0);
    const holder = start(t, at, home, "hold");
    await holder.said("holds");
    const call = start(t, at, home, "call");
    await call.said("asks");
    assert.ok(store.replace(held, null));
    holder.release();
    assert.equal((await call.ended).code, "signed_out");
    assert.equal(at.count(TOKEN), 0);
  });

  test(`git-host-43: a ${scope} call waiting out a rate limit leaves the lock free`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, HOUR);
    at.state.limited = true;
    const limited = start(t, at, home, "limited");
    await limited.said("limited");
    assert.equal((await start(t, at, home, "call").ended).value, "reader");
    assert.ok(limited.running(), "it still waits");
    assert.deepEqual(limited.lines, ["limited"], "it has not asked for the lock");
    assert.equal(at.count(TOKEN), 1);
    await assertSignedIn(at, store);
  });

  test(`git-host-44: a ${scope} refusal during a refresh keeps the refreshed pair`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 10 * 60_000);
    const refresh = at.hold(TOKEN);
    const first = start(t, at, home, "access", HOUR);
    await refresh.arrived;
    const call = start(t, at, home, "call");
    await call.said("asks");
    refresh.open();
    assert.equal((await call.ended).code, "changed");
    assert.equal((await first.ended).value, "access-1");
    await assertSignedIn(at, store);
  });

  test(`git-host-43, git-host-31: a ${scope} call and sign-out send nothing while the credential file is locked`, async (t) => {
    const at = await service(t, scope);
    const { home, store, held } = signedIn(t, at, 0);
    const unlock = lockFile(home);
    for (const task of ["call", "sign-out"]) {
      const outcome = await start(t, at, home, task).ended;
      assert.equal(outcome.code, "credentials_busy");
      assert.match(outcome.message!, /nothing was changed; retry$/);
    }
    assert.equal(at.count(TOKEN), 0);
    assert.equal(at.count(REVOKE), 0);
    assert.deepEqual(await store.read(), held);
    unlock();
    assert.equal((await start(t, at, home, "call").ended).value, "reader");
    await assertSignedIn(at, store);
  });

  test(`git-host-43: a ${scope} pair renewed while the credential file is locked is stored once it is free`, async (t) => {
    const at = await service(t, scope);
    const { home, store } = signedIn(t, at, 0);
    const refresh = at.hold(TOKEN);
    const call = start(t, at, home, "call");
    await refresh.arrived;
    const unlock = lockFile(home);
    refresh.open();
    // Longer than one write waits for the lock.
    setTimeout(unlock, 3000);
    assert.equal((await call.ended).value, "reader");
    assert.equal(at.count(TOKEN), 1);
    await assertSignedIn(at, store);
  });
}

// The waits a person would sit through, run side by side.
test("git-host-43, git-host-44: an unanswered refresh ends, and a lock another process keeps ends every wait", async (t) => {
  await Promise.all(SCOPES.flatMap((scope) => {
    const busy = async (task: string, ms: number, refused = false) => {
      const at = await service(t, scope);
      if (refused) at.state.revoked = true;
      const { home, store, held } = signedIn(t, at, ms);
      const holder = start(t, at, home, "hold");
      await holder.said("holds");
      const outcome = await start(t, at, home, task).ended;
      assert.ok(outcome.ms >= 45_000, `${task} waited ${outcome.ms} ms`);
      assert.equal(at.count(TOKEN), 0);
      return { at, outcome, held, stored: await store.read() };
    };
    /** The file locked once the service has the request of `path`, and kept. */
    const kept = async (task: string, path: string) => {
      const at = await service(t, scope);
      const { home } = signedIn(t, at, task === "call" ? 0 : HOUR);
      const request = at.hold(path);
      const process = start(t, at, home, task);
      await request.arrived;
      lockFile(home);
      request.open();
      const outcome = await process.ended;
      assert.equal(outcome.code, "credentials_busy");
      assert.ok(outcome.ms >= 20_000 && outcome.ms < 45_000, `${task} ended after ${outcome.ms} ms`);
      return outcome.message!;
    };
    return [
      kept("call", TOKEN).then((message) => assert.match(message, /renewed this sign-in, but it could not be saved; sign in again$/)),
      (async () => {
        const at = await service(t, scope);
        const { home, store } = signedIn(t, at, 0);
        const refresh = at.hold(TOKEN);
        const signOut = start(t, at, home, "sign-out");
        await refresh.arrived;
        const unlock = lockFile(home);
        const revocation = at.hold(REVOKE);
        refresh.open();
        // The sign-out gives up on the pair its refresh got and revokes with it.
        await revocation.arrived;
        unlock();
        revocation.open();
        assert.equal((await signOut.ended).value, "revoked");
        assert.deepEqual(at.requests.filter((request) => request.path === REVOKE), [{ path: REVOKE, bearer: "access-1" }]);
        assert.equal(await store.read(), null);
      })(),
      kept("sign-out", REVOKE).then((message) => assert.match(message, /could not be removed from this computer; sign out again$/)),
      (async () => {
        const at = await service(t, scope);
        const { home, store, held } = signedIn(t, at, 0);
        at.state.unanswered = true;
        const outcome = await start(t, at, home, "call").ended;
        assert.equal(outcome.kind, "unreachable");
        assert.ok(outcome.ms >= 30_000 && outcome.ms < 45_000, `the refresh ended after ${outcome.ms} ms`);
        assert.deepEqual(await store.read(), held);
        at.state.unanswered = false;
        assert.equal((await start(t, at, home, "call").ended).value, "reader");
        await assertSignedIn(at, store);
      })(),
      busy("call", 0).then(({ outcome, held, stored }) => {
        assert.equal(outcome.code, "credentials_busy");
        assert.deepEqual(stored, held);
      }),
      busy("call", HOUR, true).then(({ outcome, held, stored }) => {
        assert.equal(outcome.code, "credentials_busy");
        assert.deepEqual(stored, held);
      }),
      busy("sign-out", 0).then(({ at, outcome, held, stored }) => {
        assert.equal(outcome.value, "revoked");
        assert.deepEqual(at.requests.filter((request) => request.path === REVOKE), [{ path: REVOKE, bearer: held.access }]);
        assert.equal(stored, null);
      }),
    ];
  }));
});
