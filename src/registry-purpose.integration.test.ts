// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { installPackedCli, runPackedCli } from "./testing/packed-cli.test.js";
import { makeRelease, startStandinRegistry } from "./testing/index.js";
import { fileCredentialStore, GitHostClient, HostError } from "./lib/git-host.js";
import { environmentRegistry, ensureBuiltinRequest, installRegistryOrder, parseLock, prepareBuiltinEnvironment, rehomeBuiltinLock, parseRequests, PUBLIC_REGISTRY_ORIGIN, publishRelease, RegistryClient, requestsDigest, serializeLock } from "./lib/environment/index.js";

const CLI = fileURLToPath(new URL("./cli.js", import.meta.url));

function cli(home: string, cwd: string, ...args: string[]) {
  return runCli(CLI, home, cwd, ...args);
}

function runCli(entry: string, home: string, cwd: string, ...args: string[]): Promise<{ code: number | null; out: string }> {
  const child = spawn(process.execPath, [entry, ...args], { cwd, env: { ...process.env, SPEX_HOME: home }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (bytes) => { out += String(bytes); });
  child.stderr.on("data", (bytes) => { out += String(bytes); });
  return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, out })); });
}

test("cli-17: the packed CLI and shared clients isolate registry purpose at the same origin", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "spex-purpose-"));
  const home = join(scratch, "home");
  const work = join(scratch, "work");
  mkdirSync(work);
  const requests: { path: string; body: any; bearer: string | undefined }[] = [];
  let origin = "";
  let next = 0;
  let rejectRegistry = false;
  let replaceRegistryOnRead = false;
  let deviceRefusal: "access_denied" | "expired_token" | undefined;
  let fault: { path: string; status: number | "disconnect"; code?: string; body?: object; empty?: boolean; retryAfter?: string } | undefined;
  const gitOrigin = "https://git.example";
  const credentialExpiry = new Date(Date.now() + 60_000).toISOString();
  const grants = new Map<string, { scope: string; refresh: string }>();
  const codes = new Map<string, string>();
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += String(chunk);
    const body = raw ? JSON.parse(raw) : {};
    const path = req.url!;
    const bearer = req.headers.authorization?.replace(/^Bearer /, "");
    requests.push({ path, body, bearer });
    const answer = (value: unknown, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
    if (fault?.path === path) {
      const { status, code, body, empty, retryAfter } = fault;
      fault = undefined;
      if (status === "disconnect") return res.destroy();
      if (retryAfter) res.setHeader("retry-after", retryAfter);
      if (body) return answer(body, status);
      if (code) return answer({ error: { code, message: "fixture" } }, status);
      res.writeHead(status, { "content-type": "text/html" });
      return res.end(empty ? "" : "<html>Not an API</html>");
    }
    const account = { id: "person", login: "reader", display_name: "Reader", can_create_group: false };
    if (path === "/api/v1/registry") return answer({ origin, display_name: "Registry", providers: ["github", "gitlab"] });
    if (path === "/api/v1/spaces") return answer({ spaces: [{ origin, display_name: "Space", sign_in: ["gitlab"] }] });
    if (path === "/api/v1/host") return answer({ display_name: "Space", git_origin: origin, roles: [] });
    if (path === "/api/v1/packages/acme/stale" && replaceRegistryOnRead) {
      replaceRegistryOnRead = false;
      const store = fileCredentialStore(home, origin, "registry");
      const held = await store.read();
      assert.equal(held?.access, bearer);
      const next = { access: "registry-replacement", refresh: "refresh-replacement", accessExpiresAt: Date.now() + 3_600_000 };
      grants.set(next.access, { scope: "registry", refresh: next.refresh });
      assert.ok(store.replace(held, next));
      return answer({ error: { code: "token_revoked", message: "This device was signed out." } }, 401);
    }
    if (path === "/api/v1/auth/device") { const code = `code-${++next}`; codes.set(code, body.scope); return answer({ device_code: code, user_code: code, verification_uri: `${origin}/device`, expires_in: 60, interval: 0.001 }); }
    if (path === "/api/v1/auth/token") {
      if (deviceRefusal && codes.has(body.device_code)) return answer({ error: deviceRefusal }, 400);
      const scope = body.scope;
      const previous = body.grant_type === "refresh_token" ? [...grants.values()].find((grant) => grant.refresh === body.refresh_token) : null;
      if (body.grant_type === "refresh_token" ? previous?.scope !== scope : codes.get(body.device_code) !== scope) return answer({ error: "invalid_grant" }, 401);
      const access = `${scope}-${++next}`;
      const refresh = `refresh-${next}`;
      grants.set(access, { scope, refresh });
      return answer({ access_token: access, refresh_token: refresh, expires_in: 3600 });
    }
    if (path === "/api/v1/auth/revoke") { if (grants.get(bearer!)?.scope !== body.scope) return answer({ error: "invalid_token" }, 401); grants.delete(bearer!); return answer(null, 204); }
    if (path === "/api/v1/whoami?scope=registry" || path === "/api/v1/host/me") {
      const scope = path.includes("whoami") ? "registry" : "space";
      if (grants.get(bearer!)?.scope !== scope || (scope === "registry" && rejectRegistry)) return answer({ error: { code: "invalid_token", message: "The token is not known." } }, 401);
      return answer(account);
    }
    if (path === "/api/v1/host/credential") {
      if (grants.get(bearer!)?.scope !== "space" || body.origin !== gitOrigin) return answer({ error: { code: "bad_request", message: "The credential request is invalid." } }, 400);
      return answer({ username: "git-user", secret: "git-credential", expires_at: credentialExpiry });
    }
    if (path.startsWith("/api/v1/search?")) { assert.equal(bearer, undefined); return answer({ results: [] }); }
    return answer({ error: { code: "not_found", message: "Not found." } }, 404);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const { cli: entry } = installPackedCli(scratch);
    const run = (...args: string[]) => runCli(entry, home, work, ...args);
    writeFileSync(join(work, "spex.yaml"), `format: 2\nregistry: ${origin}\nspace: https://private.example\npackages: {}\n`);
    await t.test("cli-11: a fresh home has no listed Space even at the registry's address", async () => {
      assert.deepEqual(await run("logout", "--registry", origin), { code: 0, out: "Already signed out at Registry.\n" });
      const host = new URL(origin).host;
      assert.deepEqual(await runPackedCli(entry, work, home, ["logout", "--space", origin]), {
        code: 1, stdout: "", stderr: `spex logout: Space ${host} is not listed in this home — check the address and SPEX_HOME\n`,
      });
      assert.equal((await run("whoami", "--registry", origin)).out, "Registry  Registry  signed out\n");
      assert.equal((await run("whoami", "--space", origin)).out, `Space  ${host}  signed out\n`);
      assert.equal(existsSync(join(home, "home.yaml")), false);
    });
    const login = await run("login");
    assert.equal(login.code, 0, login.out);
    assert.match(login.out, /^Signed in at Registry as @reader\.$/m, "[cli-10] the registry named by its descriptor, the login in whoami's grammar");
    assert.equal(existsSync(join(home, "home.yaml")), false, "registry login registers no Space");
    assert.ok(requests.every((request) => !request.path.startsWith("/api/v1/host")));
    const registry = fileCredentialStore(home, origin, "registry");
    const space = fileCredentialStore(home, origin);
    assert.ok(await registry.read());
    const firstGrant = await registry.read();
    const again = await run("login");
    assert.equal(again.code, 0, again.out);
    assert.equal(again.out, "Already signed in at Registry as @reader — spex login --force signs in again\n", "[cli-10] an existing sign-in reported");
    assert.deepEqual(await registry.read(), firstGrant, "existing grant is retained without force");
    const named = await run("login", "--registry", origin);
    assert.equal(named.out, `Already signed in at Registry as @reader — spex login --registry ${origin} --force signs in again\n`, "[cli-10] the command that signs in again names the registry given");
    const forced = await run("login", "--force");
    assert.equal(forced.code, 0, forced.out);
    assert.notDeepEqual(await registry.read(), firstGrant);
    assert.equal(grants.has(firstGrant!.access), false, "only replaced registry grant revoked");
    assert.equal(await space.read(), null, "registry pair never upgrades a legacy Space slot");
    const both = await run("login", "--registry", origin, "--space", origin);
    assert.equal(both.code, 1);
    assert.equal(both.out, "spex login: --registry and --space together — give one\n");
    for (const command of ["logout", "whoami"]) {
      const refused = await run(command, "--registry", origin, "--space", origin);
      assert.equal(refused.code, 1, `[cli-11] [cli-12] ${command}: both flags refused`);
      assert.equal(refused.out, `spex ${command}: --registry and --space together — give one\n`);
    }
    const spaceLogin = await run("login", "--space", origin);
    assert.equal(spaceLogin.code, 0, spaceLogin.out);
    const spacePair = await space.read();
    assert.ok(spacePair);
    const storedHome = readFileSync(join(home, "home.yaml"), "utf8");
    // whoami: the registry's line, then each Space's, in one grammar;
    // a flag's line alone (cli-12).
    const registryWho = await run("whoami");
    assert.equal(registryWho.code, 0, registryWho.out);
    assert.equal(registryWho.out, "Registry  Registry  @reader\n", "[cli-12] the default account command shows only the selected registry");
    assert.equal((await run("whoami", "--registry", origin)).out, "Registry  Registry  @reader\n", "[cli-12] the registry's line alone");
    assert.equal((await run("whoami", "--space", origin)).out, "Space  Space  @reader (default)\n", "[cli-12] the Space's line alone");
    for (const secret of [(await registry.read())!.access, (await registry.read())!.refresh, spacePair.access, spacePair.refresh]) assert.ok(!registryWho.out.includes(secret), "[cli-12] no secret");
    const beforeStaleRead = await registry.read();
    replaceRegistryOnRead = true;
    const staleRead = await run("add", "acme/stale");
    assert.equal(staleRead.code, 1, staleRead.out);
    assert.match(staleRead.out, /changed meanwhile/);
    assert.doesNotMatch(staleRead.out, /sign-in expired|spex login/);
    assert.notEqual((await registry.read())?.access, beforeStaleRead?.access, "a refusal of the old pair preserves the replacement registry sign-in");
    assert.deepEqual(await space.read(), spacePair, "a stale package refusal leaves the Space grant alone");
    assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), storedHome);
    const descriptorClient = new RegistryClient({ url: origin, token: async () => "must-not-leak" });
    assert.deepEqual((await descriptorClient.describe()).providers, ["github", "gitlab"]);
    assert.deepEqual((await descriptorClient.spaces())[0].signIn, ["gitlab"]);
    assert.ok(requests.filter((request) => ["/api/v1/registry", "/api/v1/spaces"].includes(request.path)).every((request) => !request.bearer));
    const registryPair = (await registry.read())!;
    registry.replace(registryPair, { ...registryPair, accessExpiresAt: 0 });
    const client = new GitHostClient({ url: origin, label: "test", scope: "registry", credentials: registry });
    assert.equal((await client.me()).login, "reader");
    rejectRegistry = true;
    await assert.rejects(client.me());
    assert.equal(await registry.read(), null);
    assert.deepEqual(await space.read(), spacePair);
    assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), storedHome);
    rejectRegistry = false;
    const other = join(scratch, "different-default");
    mkdirSync(other);
    const manifest = "format: 2\nregistry: http://127.0.0.1:9\npackages: {}\n";
    writeFileSync(join(other, "spex.yaml"), manifest);
    await t.test("cli-17: default account commands read only the nearest format 1 registry", async () => {
      const legacy = join(other, "legacy");
      const nested = join(legacy, "nested");
      mkdirSync(nested, { recursive: true });
      const lock = "format: 1\npackages: {}\n";
      writeFileSync(join(legacy, "spex.lock"), lock);
      for (const packages of ["  a/b: {path: missing, select: [skills/old]}\n", "  {}\n"]) {
        const text = `format: 1\nregistry: ${origin}\nspace: https://private.example\npackages:\n${packages}`;
        writeFileSync(join(legacy, "spex.yaml"), text);
        const start = requests.length;
        for (const command of ["login", "whoami", "logout"] as const) {
          const result = await runCli(entry, home, nested, command);
          assert.equal(result.code, 0, result.out);
          if (command === "login") {
            assert.match(result.out, /^Signed in at Registry as @reader\.$/m);
            assert.ok(await registry.read());
          } else {
            assert.equal(result.out, command === "whoami" ? "Registry  Registry  @reader\n" : "Signed out at Registry.\n");
          }
          assert.equal(readFileSync(join(legacy, "spex.yaml"), "utf8"), text, "account commands preserve legacy selections");
          assert.equal(readFileSync(join(legacy, "spex.lock"), "utf8"), lock, "account commands leave the legacy lock alone");
          assert.equal(readFileSync(join(other, "spex.yaml"), "utf8"), manifest, "the nearer project selects the registry");
          assert.deepEqual(await space.read(), spacePair);
          assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), storedHome);
        }
        assert.equal(await registry.read(), null);
        const received = requests.slice(start);
        assert.ok(received.some(({ path }) => path === "/api/v1/whoami?scope=registry"));
        assert.ok(received.every(({ path }) => path === "/api/v1/registry" || path === "/api/v1/whoami?scope=registry" || path.startsWith("/api/v1/auth/")), "accounts need no package metadata or Space API");
        assert.ok(received.filter(({ path }) => path.startsWith("/api/v1/auth/")).every(({ body }) => body.scope === "registry"));
      }
    });
    for (const [code, cause] of [["access_denied", "denied"], ["expired_token", "expired"]] as const) {
      deviceRefusal = code;
      const flow = await client.startDeviceSignIn();
      await assert.rejects(flow.done, (error: unknown) => error instanceof HostError && error.cause === cause);
      for (const [dir, name, ...args] of [
        [work, "Registry"],
        [other, "Registry", "--registry", origin],
        [other, "Space", "--space", origin, "--force"],
      ]) {
        const start = requests.length;
        const failed = await runPackedCli(entry, dir, home, ["login", ...args]);
        assert.equal(failed.code, 1, failed.stdout);
        const retry = ["spex", "login", ...args].join(" ");
        assert.equal(failed.stderr, `spex login: not signed in: the code ${cause === "denied" ? "was denied" : "expired"} at ${name} — ${retry} to try again\n`);
        const devices = requests.slice(start).filter(({ path }) => path === "/api/v1/auth/device");
        assert.deepEqual(devices.map(({ body }) => body.scope), [name === "Space" ? "space" : "registry"]);
      }
      assert.equal(readFileSync(join(other, "spex.yaml"), "utf8"), manifest);
      assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), storedHome);
      assert.equal(await registry.read(), null, "[git-host-40] failed device sign-in stores nothing");
      assert.deepEqual(await space.read(), spacePair);
    }
    deviceRefusal = undefined;
    const signedInSpace = new GitHostClient({ url: origin, label: "Spex", credentials: space });
    assert.deepEqual(await signedInSpace.credential(gitOrigin), {
      username: "git-user", secret: "git-credential", expiresAt: Date.parse(credentialExpiry),
    }, "[git-host-41] the transport receives the credential for the selected Git origin");
    await assert.rejects(signedInSpace.credential("https://other.example"), (error: unknown) => error instanceof HostError && error.kind === "bad_request");
    assert.equal((await run("login")).code, 0);
    const logout = await run("logout");
    assert.equal(logout.code, 0, logout.out);
    assert.equal(logout.out, "Signed out at Registry.\n", "[cli-11] one line, the registry by its name");
    assert.deepEqual(await run("logout"), { code: 0, out: "Already signed out at Registry.\n" });
    const unlisted = await run("logout", "--space", "http://127.0.0.1:9");
    assert.equal(unlisted.code, 1);
    assert.equal(unlisted.out, "spex logout: Space 127.0.0.1:9 is not listed in this home — check the address and SPEX_HOME\n");
    assert.equal((await run("whoami")).out, "Registry  Registry  signed out\n", "[cli-12] the registry signed out, with Space available only through its explicit target");
    assert.equal(await registry.read(), null);
    assert.deepEqual(await space.read(), spacePair);
    assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), storedHome);
    assert.ok(requests.filter((request) => request.path.startsWith("/api/v1/auth/")).every((request) => request.body.scope === "registry" || request.body.scope === "space"));
    const spaceClient = new GitHostClient({ url: origin, label: "old", credentials: space });
    assert.equal((await spaceClient.me()).login, "reader");
    assert.deepEqual(await run("logout", "--space", origin), { code: 0, out: "Signed out at Space.\n" });
    assert.deepEqual(await run("logout", "--space", origin), { code: 0, out: "Already signed out at Space.\n" });
    assert.equal((await run("whoami", "--space", origin)).out, "Space  Space  signed out (default)\n");
    assert.equal(await space.read(), null);

    await t.test("cli-17: sign-in and account lookup distinguish invalid replies from no connection", async () => {
      const device = "/api/v1/auth/device";
      const identity = "/api/v1/whoami?scope=registry";
      const token = "/api/v1/auth/token";
      const invalid = (status: number) => `invalid response from Registry (HTTP ${status}) — check the registry and Spex versions`;
      for (const [path, status, code, cause] of [
        [device, "disconnect", undefined, "Registry could not be reached — check the connection, then retry"],
        [device, 501, undefined, invalid(501)],
        [device, 501, "internal_error", "Registry could not complete the request (HTTP 501) — retry later"],
        [device, 404, "not_found", invalid(404)],
        [device, 500, "internal_error", "Registry could not complete the request (HTTP 500) — retry later"],
        [device, 503, undefined, "Registry could not complete the request (HTTP 503) — retry later"],
        [device, 429, "rate_limited", "too many requests to Registry — retry later"],
        [device, 429, undefined, "too many requests to Registry — retry later"],
        [device, 200, undefined, invalid(200)],
        [token, 501, undefined, invalid(501)],
        [identity, 200, undefined, invalid(200)],
      ] as const) {
        fault = { path, status, code };
        const result = await runPackedCli(entry, work, home, ["login"]);
        assert.equal(result.code, 1);
        assert.equal(result.stderr, `spex login: not signed in: ${cause}\n`);
        assert.equal(await registry.read(), null);
      }
      fault = { path: device, status: 501 };
      assert.deepEqual(await run("login", "--space", origin), { code: 1, out: "spex login: not signed in: invalid response from Space (HTTP 501) — check the Space and Spex versions\n" });
      fault = { path: token, status: 503 };
      const beforeRecovery = requests.length;
      const recovering = await run("login");
      assert.equal(recovering.code, 0, recovering.out);
      assert.match(recovering.out, /Signed in at Registry as @reader/);
      assert.equal(requests.slice(beforeRecovery).filter(({ path }) => path === token).length, 2, "device polling retries an HTML server failure");
      fault = { path: token, status: 503, body: { error: "access_denied" } };
      const contradictory = await run("login", "--force");
      assert.equal(contradictory.code, 0, contradictory.out);
      const active = (await registry.read())!;
      for (const [command, status, code] of [["whoami", 404], ["login", 200], ["whoami", 401], ["whoami", 501], ["whoami", 502, "invalid_token"], ["whoami", 503], ["login", 429]] as const) {
        fault = { path: identity, status, code };
        const result = await runPackedCli(entry, work, home, [command]);
        assert.equal(result.code, 1);
        const cause = status === 429 ? "too many requests to Registry — retry later" : status >= 500 && status !== 501 ? `Registry could not complete the request (HTTP ${status}) — retry later` : invalid(status);
        assert.equal(result.stderr, `spex ${command}: ${cause}\n`);
        assert.deepEqual(await registry.read(), active);
      }
      const stale = { ...active, accessExpiresAt: 0 };
      assert.ok(registry.replace(active, stale));
      for (const [status, body] of [[404, undefined], [200, {}], [401, { error: { code: "invalid_token" } }]] as const) {
        fault = { path: token, status, body };
        await assert.rejects(client.me(), (error: unknown) => error instanceof HostError && error.code === "malformed_answer" && error.status === status);
        assert.deepEqual(await registry.read(), stale, "[git-host-32] a bad refresh reply cannot sign the user out");
      }
      let now = Date.now();
      const holds: number[] = [];
      const heldClient = new GitHostClient({ url: origin, label: "test", scope: "registry", credentials: registry, now: () => now, onHold: (until) => holds.push(until) });
      fault = { path: token, status: 502, code: "invalid_grant" };
      await assert.rejects(heldClient.me(), (error: unknown) => error instanceof HostError && error.kind === "unreachable" && error.status === 502);
      assert.deepEqual(await registry.read(), stale, "a server failure cannot turn an invalid_grant body into sign-out");
      for (const path of [token, identity]) {
        if (path === identity) assert.equal((await heldClient.me()).login, "reader");
        for (const empty of [false, true]) {
          for (const status of [500, 503, 429]) {
            fault = { path, status, empty, ...(status === 429 ? { retryAfter: "2" } : {}) };
            const before = await registry.read();
            await assert.rejects(heldClient.me(), (error: unknown) => error instanceof HostError && error.status === status && error.kind === (status === 429 ? "rate_limited" : "unreachable") && error.code !== "malformed_answer" && (status !== 429 || error.retryAfter === "2"));
            assert.deepEqual(await registry.read(), before, "a status failure preserves the selected pair");
            if (status === 429) {
              assert.equal(holds.at(-1), now + 2000);
              const sent = requests.length;
              await assert.rejects(heldClient.me(), (error: unknown) => error instanceof HostError && error.kind === "rate_limited" && error.retryAfter === "2");
              assert.equal(requests.length, sent, "an HTML or empty rate limit holds subsequent requests");
              now += 2000;
            }
          }
        }
      }
      assert.equal((await heldClient.me()).login, "reader", "the request succeeds after the hold ends");
      assert.equal((await run("logout")).code, 0);
    });

    await t.test("cli-17: local logout reports unconfirmed revocation for the selected purpose", async () => {
      const path = "/api/v1/auth/revoke";
      assert.equal((await run("login", "--space", origin)).code, 0);
      const otherPair = await space.read();
      for (const status of ["disconnect", 500, 200] as const) {
        assert.equal((await run("login")).code, 0);
        const pair = (await registry.read())!;
        fault = { path, status };
        assert.deepEqual(await runPackedCli(entry, work, home, ["logout"]), {
          code: 1, stdout: "", stderr: `spex logout: signed out on this computer, but Registry did not confirm revocation — sign out this device at ${origin}/account/devices?scope=registry\n`,
        });
        assert.ok(grants.has(pair.access));
        assert.equal(await registry.read(), null);
        assert.deepEqual(await space.read(), otherPair);
        assert.equal((await run("logout")).out, "Already signed out at Registry.\n");
      }
      assert.equal((await run("login")).code, 0);
      const active = await registry.read();
      fault = { path, status: 403, code: "token_scope" };
      assert.deepEqual(await runPackedCli(entry, work, home, ["logout", "--space", origin]), {
        code: 1, stdout: "", stderr: `spex logout: signed out on this computer, but Space did not confirm revocation — sign out this device at ${origin}/account/devices\n`,
      });
      assert.equal(await space.read(), null);
      assert.equal((await run("whoami", "--space", origin)).out, "Space  Space  signed out (default)\n");
      assert.deepEqual(await registry.read(), active);
      fault = { path, status: 401, code: "token_expired" };
      assert.deepEqual(await run("logout"), { code: 0, out: "Signed out at Registry.\n" });
      assert.deepEqual(requests.slice(-3).map((r) => r.path), [path, "/api/v1/auth/token", path], "[git-host-32] the refreshed revoke confirms sign-out");
      assert.equal(await registry.read(), null);
      const file = join(home, "local", "credentials.yaml");
      writeFileSync(file, `format: 1\nhosts:\n  "registry:${origin}": {}\n`);
      const malformed = await run("logout");
      assert.equal(malformed.code, 1);
      assert.match(malformed.out, /did not confirm revocation/);
      assert.equal(existsSync(file), false, "clearing an unreadable pair cannot confirm a revoke");
    });

    await t.test("cli-11: a listed Space without a stored pair signs out locally", async () => {
      assert.equal((await run("login", "--space", origin)).code, 0);
      const pair = (await space.read())!;
      assert.ok(space.replace(pair, null));
      const start = requests.length;
      assert.deepEqual(await runPackedCli(entry, work, home, ["logout", "--space", origin]), {
        code: 0, stdout: "Signed out on this computer at Space. No stored sign-in to revoke.\n", stderr: "",
      });
      assert.equal(requests.length, start, "no stored pair makes no service request");
      assert.equal((await run("whoami", "--space", origin)).out, "Space  Space  signed out (default)\n");
      assert.equal((await run("logout", "--space", origin)).out, "Already signed out at Space.\n");
      assert.ok(grants.has(pair.access), "local status does not claim remote revocation");
      assert.equal((await run("login", "--space", origin)).code, 0);
      writeFileSync(join(home, "local", "credentials.yaml"), `format: 1\nhosts:\n  "${origin}": {}\n`);
      const malformed = await runPackedCli(entry, work, home, ["logout", "--space", origin]);
      assert.equal(malformed.code, 1);
      assert.equal(malformed.stdout, "");
      assert.match(malformed.stderr, /did not confirm revocation/);
      assert.equal((await run("whoami", "--space", origin)).out, "Space  Space  signed out (default)\n");
    });

    // A login stopped between storing its pair and recording the account
    // leaves a pair home.yaml does not show.
    await t.test("cli-11: a pair stored for a Space signed out or unlisted is revoked and removed", async () => {
      const recorded = readFileSync(join(home, "home.yaml"), "utf8");
      const fresh = join(scratch, "fresh-home");
      for (const [dir, name] of [[home, "Space"], [fresh, new URL(origin).host]] as const) {
        const store = fileCredentialStore(dir, origin);
        for (const revocation of ["confirmed", "refused"]) {
          const pair = { access: `left-${++next}`, refresh: `refresh-${next}`, accessExpiresAt: Date.now() + 3_600_000 };
          grants.set(pair.access, { scope: "space", refresh: pair.refresh });
          assert.ok(store.replace(null, pair));
          if (revocation === "refused") fault = { path: "/api/v1/auth/revoke", status: 500 };
          assert.deepEqual(await runPackedCli(entry, work, dir, ["logout", "--space", origin]), revocation === "confirmed"
            ? { code: 0, stdout: `Signed out at ${name}.\n`, stderr: "" }
            : { code: 1, stdout: "", stderr: `spex logout: signed out on this computer, but ${name} did not confirm revocation — sign out this device at ${origin}/account/devices\n` });
          assert.equal(grants.has(pair.access), revocation === "refused");
          assert.equal(await store.read(), null);
        }
      }
      assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), recorded);
      assert.equal(existsSync(join(fresh, "home.yaml")), false, "signing out registers no Space");
      assert.match((await runCli(entry, fresh, work, "logout", "--space", origin)).out, /is not listed in this home/);
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("missing registry settings select public packages independently of Space and preserve locked provenance", async () => {
  const home = { origin: "https://private.example", instances: [] };
  assert.deepEqual(environmentRegistry(parseRequests("format: 2\npackages: {}\n"), home), { origin: PUBLIC_REGISTRY_ORIGIN, scope: "registry", legacy: false });
  assert.deepEqual(environmentRegistry(parseRequests("format: 2\nspace: https://team.example\npackages: {}\n"), home), { origin: PUBLIC_REGISTRY_ORIGIN, scope: "registry", legacy: false });
  assert.deepEqual(environmentRegistry(null, home), { origin: PUBLIC_REGISTRY_ORIGIN, scope: "registry", legacy: false });
  assert.deepEqual(installRegistryOrder("https://packages.example", "https://locked.example", ["https://private.example"], { independent: true }), [{ origin: "https://locked.example" }]);
  assert.deepEqual(installRegistryOrder("https://packages.example", "https://locked.example", ["https://private.example"]), [{ origin: "https://locked.example" }], "older callers cannot inherit signed-in Space sources");
  const scratch = mkdtempSync(join(tmpdir(), "spex-registry-new-"));
  try {
    const work = join(scratch, "work"); mkdirSync(work);
    await makeRelease(join(work, "spex-packages/acme/hello"), {
      format: 3, org: "acme", name: "hello", version: "1.0.0", main: ["skills/greet"],
    }, { "skills/greet/SKILL.md": "---\nname: greet\ndescription: Greet the reader.\n---\nHello.\n" });
    assert.equal(existsSync(join(work, "spex.yaml")), false, "a release folder requests nothing");
    const result = await cli(join(scratch, "home"), work, "add", "acme/hello", "--path", "spex-packages/acme/hello");
    assert.equal(result.code, 0, result.out);
    const manifest = parse(readFileSync(join(work, "spex.yaml"), "utf8"));
    assert.equal(manifest.registry, PUBLIC_REGISTRY_ORIGIN);
    assert.equal(manifest.space, undefined);
    const seed = await makeRelease(join(scratch, "seed"), { format: 3, org: "sublang", name: "playbooks", version: "1.0.0", main: ["skills/greet"] }, { "skills/greet/SKILL.md": "---\nname: greet\ndescription: Greet.\n---\nHello.\n" });
    const builtin = { name: "sublang/playbooks" as const, version: "1.0.0", dir: seed };
    const paired = join(scratch, "paired"); mkdirSync(paired);
    prepareBuiltinEnvironment(paired, builtin, "https://private.example", "https://private.example");
    const pairedManifest = parse(readFileSync(join(paired, "spex.yaml"), "utf8"));
    assert.equal(pairedManifest.registry, PUBLIC_REGISTRY_ORIGIN);
    assert.equal(pairedManifest.space, "https://private.example");
    const pairedLock = readFileSync(join(paired, "spex.lock"), "utf8");
    assert.equal((parseLock(pairedLock).packages["sublang/playbooks"].source as { registry: string }).registry, PUBLIC_REGISTRY_ORIGIN);
    assert.equal(rehomeBuiltinLock(paired, builtin, "https://another-space.example"), false);
    assert.equal(readFileSync(join(paired, "spex.lock"), "utf8"), pairedLock);
    const legacy = join(scratch, "legacy"); mkdirSync(legacy);
    writeFileSync(join(legacy, "spex.yaml"), "format: 1\nspace: https://private.example\npackages: {}\n");
    assert.throws(() => ensureBuiltinRequest(legacy, "1.0.0"), /format 1.*review.*IDE/);
    assert.equal(parse(readFileSync(join(legacy, "spex.yaml"), "utf8")).registry, undefined);
    const gone = join(scratch, "gone");
    assert.equal(ensureBuiltinRequest(gone, "1.0.0"), false, "a root that does not exist is left as it is");
    assert.equal(existsSync(gone), false, "nothing created");
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});


test("real CLI installs public packages, isolates private reads and publishing, and never scans signed-in Spaces", async () => {
  const scratch = mkdtempSync(join(tmpdir(), "spex-registry-install-"));
  const first = await startStandinRegistry({ dir: join(scratch, "first") });
  const unrelated = await startStandinRegistry({ dir: join(scratch, "unrelated") });
  const home = join(scratch, "home");
  const work = join(scratch, "work");
  mkdirSync(work);
  mkdirSync(home);
  const pair = { access: "registry-grant", refresh: "registry-refresh", accessExpiresAt: Date.now() + 3600000 };
  const oldPair = { access: "space-grant", refresh: "space-refresh", accessExpiresAt: Date.now() + 3600000 };
  const homeText = `format: 2\ndevice: 00000000-0000-4000-8000-000000000000\norigin: ${unrelated.url}\ninstances:\n  - origin: ${unrelated.url}\n    clientId: spex\n    account: {id: person, login: reader, displayName: Reader}\nown: reader\nfolders: []\n`;
  writeFileSync(join(home, "home.yaml"), homeText);
  fileCredentialStore(home, first.url).replace(null, oldPair);
  fileCredentialStore(home, unrelated.url).replace(null, oldPair);
  const manifest = (org: string) => ({ format: 3, org, name: "hello", version: "1.0.0", description: "Hello", license: "Apache-2.0", main: ["skills/greet"] });
  const files = { "skills/greet/SKILL.md": "---\nname: greet\ndescription: Greet.\n---\nHello.\n" };
  try {
    const publicFolder = await makeRelease(join(scratch, "public"), manifest("demo"), files);
    const privateFolder = await makeRelease(join(scratch, "private"), manifest("private"), files);
    await publishRelease(first.publisher("demo"), publicFolder);
    await publishRelease(first.publisher("private"), privateFolder);
    await publishRelease(unrelated.publisher("demo"), publicFolder);
    first.script.setPrivate("private", [pair.access]);
    first.script.setOrgs(pair.access, [{ name: "private", path: "private", role: "Owner" }]);
    const text = `format: 2\nregistry: ${first.url}\nspace: ${unrelated.url}\npackages: {}\n`;
    writeFileSync(join(work, "spex.yaml"), text);
    first.script.clearRequests();
    const publicInstall = await cli(home, work, "add", "demo/hello@1.0.0");
    assert.equal(publicInstall.code, 0, publicInstall.out);
    assert.ok(first.script.received.length);
    assert.ok(first.script.received.every((request) => !request.bearer), "public install never presents the same-origin Space grant");
    const privateRefused = await cli(home, work, "add", "private/hello@1.0.0");
    assert.equal(privateRefused.code, 1, privateRefused.out);
    assert.equal(privateRefused.out, "spex add: private/hello: not at Stand-in Registry, or private — spex login, then retry\n", "[cli-13] the registry by its own name, never the Space entry's");
    const registryStore = fileCredentialStore(home, first.url, "registry");
    registryStore.replace(null, pair);
    assert.equal((await cli(home, work, "remove", "demo/hello")).code, 0);
    const privateInstall = await cli(home, work, "add", "private/hello@1.0.0");
    assert.equal(privateInstall.code, 0, privateInstall.out);
    assert.match(readFileSync(join(work, ".spex/packages/private/hello/skills/greet/SKILL.md"), "utf8"), /Hello/);
    assert.ok(first.script.received.some((request) => request.path.includes("private") && request.bearer));
    mkdirSync(join(work, "spex-packages/private"), { recursive: true });
    const own = join(work, "spex-packages/private/owned");
    await makeRelease(own, { ...manifest("private"), name: "owned" }, files);
    const published = await cli(home, work, "publish", "private/owned");
    assert.equal(published.code, 0, published.out);
    assert.ok(first.script.received.some((request) => request.path === "/api/v1/account/orgs" && request.bearer), "publishing rights are checked with the registry grant, the only grant authorized for this org");
    registryStore.replace(pair, null);
    const deniedPublish = await cli(home, work, "publish", "private/owned");
    assert.equal(deniedPublish.code, 1);
    assert.equal(deniedPublish.out, `spex publish: not signed in at Stand-in Registry to publish — spex login --registry ${first.url}, then retry\n`, "[cli-9] signed out for publishing");
    assert.deepEqual(await fileCredentialStore(home, first.url).read(), oldPair);
    assert.equal(readFileSync(join(home, "home.yaml"), "utf8"), homeText);

    // Changing the default for future resolution cannot move a private
    // locked read to that origin or to an unrelated signed-in Space.
    const isolated = join(scratch, "isolated"); mkdirSync(isolated);
    const locked = parseLock(readFileSync(join(work, "spex.lock"), "utf8"));
    const resolution = locked.packages["private/hello"];
    const isolatedText = `format: 2\nregistry: ${unrelated.url}\npackages:\n  private/hello: {version: 1.0.0}\n`;
    writeFileSync(join(isolated, "spex.yaml"), isolatedText);
    writeFileSync(join(isolated, "spex.lock"), serializeLock({ format: 2, requests: requestsDigest(isolatedText), packages: { "private/hello": resolution } }));
    first.script.clearRequests(); unrelated.script.clearRequests();
    const isolatedResult = await cli(join(scratch, "fresh-home"), isolated, "install");
    assert.equal(isolatedResult.code, 1, isolatedResult.out);
    assert.ok(first.script.requests.length > 0, "the lock retains its original source");
    assert.equal(unrelated.script.requests.length, 0, "a new default is not permission to move private locked reads");
    const readerHome = join(scratch, "reader-home");
    fileCredentialStore(readerHome, first.url, "registry").replace(null, pair);
    const restored = await cli(readerHome, isolated, "install");
    assert.equal(restored.code, 0, restored.out);
    assert.match(readFileSync(join(isolated, ".spex/packages/private/hello/skills/greet/SKILL.md"), "utf8"), /Hello/);
    assert.deepEqual(parseLock(readFileSync(join(isolated, "spex.lock"), "utf8")).packages["private/hello"].source, resolution.source);
    assert.equal(unrelated.script.requests.length, 0);
  } finally {
    await first.close(); await unrelated.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});
