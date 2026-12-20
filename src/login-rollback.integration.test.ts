// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { login } from "./commands/login.js";
import { fileCredentialStore } from "./lib/git-host.js";
import { homeFilePath } from "./lib/home-file.js";

for (const change of ["unchanged", "replaced", "removed"]) {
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
          return Response.json({});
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
    if (change !== "unchanged") assert.ok(store.replace(issued, replacement));
    writeFileSync(homeFilePath(home), "format: 999\n");
    describe(Response.json({ display_name: "Space", git_origin: origin }));

    await assert.rejects(outcome, /home\.yaml.*unsupported format 999/);
    assert.deepEqual(await store.read(), change === "unchanged" ? prior : replacement);
    assert.deepEqual(revoked, change === "unchanged" ? ["Bearer issued"] : []);
  });
}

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

    await assert.rejects(outcome, /home\.yaml.*unsupported format 999/);
    assert.deepEqual(await store.read(), prior);
    // The issued pair, within the refresh margin, is refreshed first; no
    // fresh secret comes, and its own secret is still sent to revoke it.
    assert.deepEqual(refreshes, ["issued-refresh"]);
    assert.deepEqual(revoked, ["Bearer issued"]);
  });
}
