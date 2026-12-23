// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { login } from "./commands/login.js";
import { logout } from "./commands/logout.js";
import { fileCredentialStore } from "./lib/git-host.js";
import { homeFilePath, readHomeFile, updateHomeFile, withSignIn, withSignOut } from "./lib/home-file.js";

for (const change of ["unchanged", "replaced", "removed", "unchanged while home.yaml is busy", "locked by another process"]) {
  test(`cli-8: Space login rollback with its issued pair ${change}`, async (t) => {
    const home = mkdtempSync(join(tmpdir(), "spex-login-"));
    const previous = process.env.SPEX_HOME;
    process.env.SPEX_HOME = home;
    t.after(() => {
      if (previous === undefined) delete process.env.SPEX_HOME;
      else process.env.SPEX_HOME = previous;
      rmSync(home, { recursive: true, force: true });
    });
    const origin = "https://space.example";
    const store = fileCredentialStore(home, origin);
    const prior = { access: "prior", refresh: "prior-refresh", accessExpiresAt: Number.MAX_SAFE_INTEGER };
    assert.ok(store.replace(null, prior));

    let describe!: (response: Response) => void;
    const description = new Promise<Response>((resolve) => { describe = resolve; });
    const revoked: (string | null)[] = [];
    t.mock.method(console, "log", () => {});
    t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
      switch (new URL(url).pathname) {
        case "/api/v1/host": return description;
        case "/api/v1/auth/device": return Response.json({ device_code: "device", user_code: "code", verification_uri: origin, interval: 0.001 });
        case "/api/v1/auth/token": return Response.json({ access_token: "issued", refresh_token: "issued-refresh" });
        case "/api/v1/host/me": return Response.json({ id: "1", login: "reader" });
        case "/api/v1/auth/revoke":
          revoked.push(new Headers(init?.headers).get("authorization"));
          return new Response(null, { status: 204 });
        default: return new Response(null, { status: 404 });
      }
    });

    // The command releases its first interrupt hook when device sign-in
    // ends. Keep the description pending until the competing write lands.
    let signedIn!: () => void;
    const published = new Promise<void>((resolve) => { signedIn = resolve; });
    const outcome = login(["--space", origin, "--force"], { requested: false, hold: () => signedIn });
    await Promise.race([published, outcome]);
    const issued = await store.read();
    assert.ok(issued && issued.access === "issued");
    const replacement = change === "removed" ? null : { ...issued, refresh: "replacement" };
    const kept = change.startsWith("unchanged");
    const locked = change.startsWith("locked");
    const credentials = join(home, "local", readdirSync(join(home, "local"))[0]!);
    const lock = JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() });
    if (locked) writeFileSync(`${credentials}.lock`, lock);
    else if (!kept) assert.ok(store.replace(issued, replacement));
    const busy = change.endsWith("busy");
    if (busy) writeFileSync(`${homeFilePath(home)}.lock`, lock);
    else writeFileSync(homeFilePath(home), "format: 999\n");
    describe(Response.json({ display_name: "Space", git_origin: origin }));

    await assert.rejects(outcome, busy
      ? { message: `not signed in, nothing recorded: ${homeFilePath(home)} is busy — wait for the other writer to finish, then spex login again` }
      : locked
        ? { message: `not signed in, nothing recorded: ${homeFilePath(home)}: unsupported format 999; preserved unchanged — update Spex, then spex login again. ` +
          `The new sign-in at space.example is still on this computer: ${credentials} is busy — spex login --space ${origin} --force replaces it. ` +
          `The earlier one is no longer here — sign out its device at ${origin}/account/devices` }
        : /home\.yaml.*unsupported format 999/);
    if (busy) assert.equal(existsSync(homeFilePath(home)), false);
    assert.deepEqual(await store.read(), locked ? issued : kept ? prior : replacement);
    assert.deepEqual(revoked, kept ? ["Bearer issued"] : []);
  });
}

test("cli-8: a Space logout names a home.yaml another process is changing", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "spex-login-"));
  const previous = process.env.SPEX_HOME;
  process.env.SPEX_HOME = home;
  t.after(() => {
    if (previous === undefined) delete process.env.SPEX_HOME;
    else process.env.SPEX_HOME = previous;
    rmSync(home, { recursive: true, force: true });
  });
  const file = homeFilePath(home);
  updateHomeFile(home, (current) => withSignIn(current, "https://space.example", { id: "1", login: "reader", displayName: null }, file), { env: {} });
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() }));
  await assert.rejects(async () => logout(["--space", "https://space.example"], { requested: false, hold: () => () => {} }), {
    message: `signed out on this computer at space.example, but home.yaml was not updated: ${file} is busy — wait for the other writer to finish, then spex logout again`,
  });
  assert.equal(readHomeFile(home)!.instances[0]!.signedOut, undefined);
});

test("cli-8: a Space logout signs out an account recorded while it runs", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "spex-login-"));
  const previous = process.env.SPEX_HOME;
  process.env.SPEX_HOME = home;
  t.after(() => {
    if (previous === undefined) delete process.env.SPEX_HOME;
    else process.env.SPEX_HOME = previous;
    rmSync(home, { recursive: true, force: true });
  });
  const origin = "https://space.example";
  const file = homeFilePath(home);
  const record = () => updateHomeFile(home, (current) => withSignIn(current, origin, { id: "1", login: "reader", displayName: null }, file), { env: {} });
  record();
  updateHomeFile(home, (current) => withSignOut(current, origin), { env: {} });
  const store = fileCredentialStore(home, origin);
  assert.ok(store.replace(null, { access: "issued", refresh: "issued-refresh", accessExpiresAt: Number.MAX_SAFE_INTEGER }));
  // The login whose pair this is records its account during the request.
  t.mock.method(globalThis, "fetch", async () => { record(); return new Response(null, { status: 204 }); });
  t.mock.method(console, "log", () => {});
  await logout(["--space", origin], { requested: false, hold: () => () => {} });
  assert.equal(await store.read(), null);
  assert.equal(readHomeFile(home)!.instances[0]!.signedOut, true);
});

for (const refresh of ["refused", "unanswered"]) {
  test(`cli-29: Space login rollback asks the revocation of an issued pair near expiry whose refresh is ${refresh}`, async (t) => {
    const home = mkdtempSync(join(tmpdir(), "spex-login-"));
    const previous = process.env.SPEX_HOME;
    process.env.SPEX_HOME = home;
    t.after(() => {
      if (previous === undefined) delete process.env.SPEX_HOME;
      else process.env.SPEX_HOME = previous;
      rmSync(home, { recursive: true, force: true });
    });
    const origin = "https://space.example";
    const store = fileCredentialStore(home, origin);
    const prior = { access: "prior", refresh: "prior-refresh", accessExpiresAt: Number.MAX_SAFE_INTEGER };
    assert.ok(store.replace(null, prior));

    let describe!: (response: Response) => void;
    const description = new Promise<Response>((resolve) => { describe = resolve; });
    const revoked: (string | null)[] = [];
    const refreshes: string[] = [];
    t.mock.method(console, "log", () => {});
    t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
      switch (new URL(url).pathname) {
        case "/api/v1/host": return description;
        case "/api/v1/auth/device": return Response.json({ device_code: "device", user_code: "code", verification_uri: origin, interval: 0.001 });
        case "/api/v1/auth/token": {
          const body = JSON.parse(String(init?.body ?? "{}"));
          if (body.grant_type !== "refresh_token") return Response.json({ access_token: "issued", refresh_token: "issued-refresh", expires_in: 30 });
          refreshes.push(body.refresh_token);
          if (refresh === "refused") return Response.json({ error: "server_error" }, { status: 503 });
          throw new TypeError("fetch failed");
        }
        case "/api/v1/host/me": return Response.json({ id: "1", login: "reader" });
        case "/api/v1/auth/revoke":
          revoked.push(new Headers(init?.headers).get("authorization"));
          return Response.json({});
        default: return new Response(null, { status: 404 });
      }
    });

    let signedIn!: () => void;
    const published = new Promise<void>((resolve) => { signedIn = resolve; });
    const outcome = login(["--space", origin, "--force"], { requested: false, hold: () => signedIn });
    await Promise.race([published, outcome]);
    writeFileSync(homeFilePath(home), "format: 999\n");
    describe(Response.json({ display_name: "Space", git_origin: origin }));

    // This Space answers the revocation with 200, which confirms nothing.
    await assert.rejects(outcome, new RegExp(`home\\.yaml.*unsupported format 999.*space\\.example did not confirm .*${origin}/account/devices$`));
    assert.deepEqual(await store.read(), prior);
    // The issued pair, within the refresh margin, is refreshed first; no
    // fresh secret comes, and its own secret is still sent to revoke it.
    assert.deepEqual(refreshes, ["issued-refresh"]);
    assert.deepEqual(revoked, ["Bearer issued"]);
  });
}
