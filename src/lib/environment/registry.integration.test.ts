// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stringify } from "yaml";
import { startStandinRegistry, type StandinRegistry } from "../../testing/standin-registry.js";
import { packFiles } from "./archive.js";
import { RegistryClient, RegistryError } from "./registry.js";
import { fileVersion } from "../files.js";
import { ContentStore, gitSource, install, parseRequests, resolve, writeLock } from "./index.js";

const dirs: string[] = [];
const registries: StandinRegistry[] = [];
after(async () => {
  await Promise.all(registries.map((registry) => registry.close()));
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});
async function registry(maxArchiveBytes?: number): Promise<StandinRegistry> {
  const dir = mkdtempSync(join(tmpdir(), "spex-registry-format3-"));
  dirs.push(dir);
  const instance = await startStandinRegistry({ dir, maxArchiveBytes });
  registries.push(instance);
  return instance;
}
function archive(name: string, version: string, format = 3, description = "Searchable package", patch: Record<string, unknown> = {}): Uint8Array {
  const [org, pkg] = name.split("/");
  return packFiles(pkg!, [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringify({ format, org, name: pkg, version, description, license: "MIT", ...(format === 3 ? { main: ["skills/help"] } : { artifacts: "deliberately opaque", dependencies: false }), ...patch })) },
    { path: "skills/help/SKILL.md", executable: false, data: Buffer.from("---\nname: help\ndescription: Help\n---\n# Help\n") },
  ]);
}
function seed(server: StandinRegistry, name: string, version = "1.0.0", format = 3, description?: string): void {
  server.script.seed(name, version, archive(name, version, format, description));
}

test("environments-86: ordered search takes twenty before compatibility filtering and never refills", async () => {
  const server = await registry();
  for (let at = 20; at >= 0; at--) seed(server, `acme/match-${String(at).padStart(2, "0")}`, "1.0.0", at === 20 ? 3 : 2);
  const calls: string[] = [];
  const client = new RegistryClient({ url: server.url, fetch: async (input, options) => {
    calls.push(String(input));
    return fetch(input, options);
  } });
  assert.deepEqual(await client.search("MATCH"), []);
  assert.equal(calls[0], `${server.url}/api/v1/search?q=MATCH`);
  assert.equal(server.script.requests.filter((path) => path === "GET /api/v1/search").length, 1);
  assert.equal(server.script.requests.filter((path) => path.startsWith("GET /api/v1/packages/")).length, 20);
  assert.ok(!server.script.requests.includes("GET /api/v1/packages/acme/match-20"));
  const response = await fetch(`${server.url}/api/v1/search?q=match`);
  const body = await response.json() as { results: { name: string }[] };
  assert.equal(body.results[0]!.name, "match-00");
  assert.equal(body.results.at(-1)!.name, "match-19");
});

test("environments-86: search compares org and package names as separate UTF-8 keys", async () => {
  const server = await registry();
  for (const name of ["a-b/aaa", "a/zzz", "a/aaa", "a-b/zzz"]) seed(server, name);
  const client = new RegistryClient({ url: server.url });
  assert.deepEqual((await client.search("Searchable")).map(({ name }) => name), ["a/aaa", "a/zzz", "a-b/aaa", "a-b/zzz"]);
});

test("environments-86: mixed versions remain opaque, active compatible versions sort newest first", async () => {
  const server = await registry();
  seed(server, "zeta/match");
  seed(server, "acme/match", "9.0.0", 2);
  for (const version of ["1.0.0", "1.2.0", "1.1.0", "1.3.0"]) seed(server, "acme/match", version);
  server.script.yank("acme/match", "1.3.0");
  server.script.suppress("acme/match", "1.1.0");
  const client = new RegistryClient({ url: server.url });
  assert.deepEqual((await client.search("match")).map(({ name, versions }) => ({ name, versions })), [
    { name: "acme/match", versions: ["1.2.0", "1.0.0"] }, { name: "zeta/match", versions: ["1.0.0"] },
  ]);
  const incompatible = (await client.index("acme/match")).versions.find((entry) => entry.format === 2)!;
  assert.equal(incompatible.version, "9.0.0");
  await assert.rejects(client.version("acme/match", "9.0.0"), (error: unknown) => error instanceof RegistryError && error.kind === "format");
});

test("environments-86: search descriptions prefer stable then prerelease and exclude private packages", async () => {
  const server = await registry();
  seed(server, "acme/tool", "1.0.0+build-stable", 3, "STABLE needle");
  seed(server, "acme/tool", "2.0.0-beta.1", 3, "Preview needle");
  seed(server, "private/needle");
  server.script.setPrivate("private", ["reader"]);
  const client = new RegistryClient({ url: server.url, token: async () => "reader" });
  assert.equal((await client.index("acme/tool")).latest, "1.0.0+build-stable");
  assert.equal((await client.version("acme/tool", "1.0.0+build-stable")).version, "1.0.0+build-stable");
  assert.equal((await client.search("needle"))[0]!.description, "STABLE needle");
  assert.equal((await client.search("needle")).length, 1);
  server.script.yank("acme/tool", "1.0.0+build-stable");
  assert.equal((await client.index("acme/tool")).latest, "2.0.0-beta.1");
  assert.equal((await client.search("needle"))[0]!.description, "Preview needle");
  server.script.yank("acme/tool", "2.0.0-beta.1");
  const none = await fetch(`${server.url}/api/v1/search?q=tool`).then((response) => response.json()) as { results: { description: unknown }[] };
  assert.equal(none.results[0]!.description, null);
  for (const query of ["", "?q="]) {
    assert.deepEqual(await fetch(`${server.url}/api/v1/search${query}`).then((response) => response.json()), { results: [] });
  }
});

test("environments-90: HTTP failures preserve status and envelope and revoke only recognized grants", async () => {
  const server = await registry();
  const revoked: string[] = [];
  const client = new RegistryClient({ url: server.url, token: async () => "reader", refused: async (_token, code) => { revoked.push(code); } });
  const matrix: [number, string][] = [[404, "not_found"], [410, "suppressed"], [401, "unauthenticated"], [401, "invalid_token"], [401, "token_revoked"], [401, "token_expired"], [403, "forbidden"], [403, "reauth_required"], [409, "version_exists"], [413, "payload_too_large"], [422, "invalid_artifact"], [429, "rate_limited"], [500, "internal_error"], [502, "provider_unavailable"]];
  for (const [status, code] of matrix) {
    server.script.refuse("reader", status, code, `Message ${code}`);
    await assert.rejects(client.index("acme/missing"), (error: unknown) => error instanceof RegistryError && error.status === status && error.code === code && error.message.includes(`Message ${code}`));
  }
  assert.deepEqual(revoked, ["invalid_token", "token_revoked", "reauth_required"]);
  server.script.refuseTokens(null);
  for (const error of [{ code: "not_found", message: "" }, { code: "not_found", message: "  " }, { code: "not_found" }, { code: "token_revoked", message: "wrong status" }, { code: "not_found", message: "bad details", details: {} }]) {
    server.script.answer("/api/v1/packages/acme/missing", { status: 404, body: { error } });
    await assert.rejects(client.index("acme/missing"), (failure: unknown) => failure instanceof RegistryError && failure.kind === "unreadable" && failure.status === 404);
  }
  assert.deepEqual(revoked, ["invalid_token", "token_revoked", "reauth_required"]);
});

test("environments-90: a registry can refuse an upload before reading the archive", async () => {
  const server = await registry();
  const sent: Headers[] = [];
  const client = new RegistryClient({ url: server.url, fetch: async (input, init) => {
    sent.push(new Headers(init?.headers));
    return fetch(input, init);
  } });
  const route = "/api/v1/packages/acme/kit/1.0.0";
  const bytes = Buffer.alloc(6 * 1024 * 1024);
  const message = "the archive exceeds 5242880 bytes";
  // Scripted answers precede the stand-in's read of the request body.
  for (const [rawBody, code, limit] of [
    [JSON.stringify({ error: { code: "payload_too_large", message } }), "payload_too_large", 5242880],
    [JSON.stringify({ error: { code: "payload_too_large", message: "the archive exceeds 9007199254740993 bytes" } }), "payload_too_large"],
    ["", "protocol_error"],
    ['{"error":{"code":"payload_too_large",', "protocol_error"],
    [JSON.stringify({ error: { code: "version_exists", message } }), "protocol_error"],
  ] as const) {
    server.script.answer(route, { status: 413, rawBody });
    server.script.clearRequests();
    await assert.rejects(client.publish("acme/kit", "1.0.0", bytes), (error: unknown) => {
      assert.ok(error instanceof RegistryError);
      assert.equal(error.status, 413);
      assert.equal(error.code, code);
      assert.equal(error.kind, code === "protocol_error" ? "unreadable" : "rejected");
      assert.equal(error.archiveLimitBytes, limit);
      if (limit !== undefined) assert.ok(error.message.includes(message));
      return true;
    });
    assert.deepEqual(server.script.requests, [`PUT ${route}`], "a refusal never repeats the upload");
    const headers = sent.pop()!;
    assert.equal(headers.get("accept-encoding"), "identity", "request the early reply without compression");
    assert.equal(headers.get("content-length"), String(bytes.length), "the registry can check the size immediately");
  }
  server.script.answer(route, null);
  const release = archive("acme/kit", "1.0.0", 3, randomBytes(128 * 1024).toString("base64"));
  await server.publisher("acme").publish("acme/kit", "1.0.0", release);
  assert.deepEqual(await client.archive("acme/kit", "1.0.0"), release);
});

test("environments-90: inaccessible private reads match absence and suppressed bytes are withdrawn", async () => {
  const server = await registry();
  seed(server, "acme/kit");
  server.script.setPrivate("acme", ["reader"]);
  const route = "/api/v1/packages/acme/kit";
  const anonymous = await fetch(`${server.url}${route}`);
  const denied = await fetch(`${server.url}${route}`, { headers: { authorization: "Bearer stranger" } });
  assert.equal(anonymous.status, 404);
  assert.deepEqual(await anonymous.json(), await denied.json());
  const client = new RegistryClient({ url: server.url, token: async () => "reader" });
  assert.equal((await client.index("acme/kit")).versions.length, 1);
  server.script.yank("acme/kit", "1.0.0");
  assert.ok((await client.archive("acme/kit", "1.0.0")).length);
  server.script.suppress("acme/kit", "1.0.0");
  const resource = await client.version("acme/kit", "1.0.0");
  assert.equal(resource.suppressed, true);
  assert.equal(resource.files, undefined);
  assert.equal(resource.dist, undefined);
  for (const read of [() => client.archive("acme/kit", "1.0.0"), () => client.file("acme/kit", "1.0.0", "meta.yaml")]) {
    await assert.rejects(read(), (error: unknown) => error instanceof RegistryError && error.status === 410 && error.code === "suppressed");
  }
});

test("environments-90: publishing enforces authority, immutable versions and a matching receipt", async () => {
  const server = await registry();
  const client = server.publisher("acme");
  const bytes = archive("acme/kit", "1.0.0");
  await client.publish("acme/kit", "1.0.0", bytes);
  const original = await client.version("acme/kit", "1.0.0");
  const replacement = archive("acme/kit", "1.0.0", 3, "Different release bytes");
  assert.notDeepEqual(replacement, bytes);
  await assert.rejects(client.publish("acme/kit", "1.0.0", replacement), (error: unknown) => error instanceof RegistryError && error.status === 409 && error.code === "version_exists" && error.message.includes("acme/kit 1.0.0 is already published"));
  assert.deepEqual(await client.version("acme/kit", "1.0.0"), original);
  assert.deepEqual(await client.archive("acme/kit", "1.0.0"), bytes);
  assert.deepEqual(readFileSync(join(dirs.at(-1)!, "acme", "kit", "1.0.0", "release.tgz")), Buffer.from(bytes));
  assert.deepEqual((await client.index("acme/kit")).versions.map(({ version }) => version), ["1.0.0"]);
  for (const state of ["active", "yanked", "suppressed"]) {
    if (state === "yanked") server.script.yank("acme/kit", "1.0.0");
    if (state === "suppressed") server.script.suppress("acme/kit", "1.0.0");
    await assert.rejects(client.publish("acme/kit", "1.0.0", bytes), (error: unknown) => error instanceof RegistryError && error.status === 409);
  }
  await assert.rejects(client.publish("acme/kit", "2.0.0", archive("acme/kit", "2.0.0", 2)), (error: unknown) => error instanceof RegistryError && error.status === 422 && !!error.details?.length);
  server.script.answer("/api/v1/packages/acme/kit/3.0.0", { status: 201, body: { org: "other", name: "kit", version: "3.0.0", checksum: "wrong" } });
  await assert.rejects(client.publish("acme/kit", "3.0.0", archive("acme/kit", "3.0.0")), (error: unknown) => error instanceof RegistryError && error.kind === "unreadable");
  server.script.answer("/api/v1/search", { status: 200, body: { results: "bad" } });
  await assert.rejects(client.search("kit"), (error: unknown) => error instanceof RegistryError && error.kind === "unreadable");
});

test("environments-86: build metadata accepts only the exact raw or encoded distribution path", async () => {
  const server = await registry();
  const version = "1.0.0+build.7";
  seed(server, "acme/kit", version);
  const client = new RegistryClient({ url: server.url });
  const route = `/api/v1/packages/acme/kit/${encodeURIComponent(version)}`;
  const rawPath = `/api/v1/packages/acme/kit/${version}/download`;
  const encodedPath = `${route}/download`;
  const resource = await fetch(server.url + route).then((response) => response.json()) as Record<string, unknown>;
  assert.equal((resource.dist as { tarball: string }).tarball, rawPath, "the registry emits the documented raw version path");
  for (const tarball of [rawPath, encodedPath, encodedPath.replace("%2B", "%2b")]) {
    server.script.answer(route, { status: 200, body: { ...resource, dist: { tarball, sha256: resource.checksum } } });
    assert.equal((await client.version("acme/kit", version)).dist?.tarball, tarball);
    assert.deepEqual(await fetch(server.url + tarball).then(async (response) => {
      assert.equal(response.status, 200);
      return new Uint8Array(await response.arrayBuffer());
    }), archive("acme/kit", version));
    const root = mkdtempSync(join(tmpdir(), "spex-build-version-install-"));
    dirs.push(root);
    const requestsText = stringify({ format: 2, registry: server.url, packages: { "acme/kit": { version } } });
    writeFileSync(join(root, "spex.yaml"), requestsText);
    const cache = join(root, "home", "cache");
    const git = gitSource(cache);
    const resolved = await resolve({ requests: parseRequests(requestsText), requestsText, registry: client, pathRoot: root, git });
    assert.ok(resolved.ok, tarball);
    const source = resolved.lock.packages["acme/kit"]!.source;
    assert.ok("registry" in source);
    assert.equal(source.version, version);
    await writeLock(join(root, "spex.lock"), resolved.lock);
    const report = await install({ root, lock: resolved.lock, lockVersion: fileVersion(join(root, "spex.lock")), store: new ContentStore(join(root, "home")), cache, registry: client, git, pathRoot: root });
    assert.deepEqual(report.installed, ["acme/kit"], tarball);
    assert.equal(readFileSync(join(root, ".spex", "packages", "acme", "kit", "skills", "help", "SKILL.md"), "utf8"), "---\nname: help\ndescription: Help\n---\n# Help\n");
  }
  for (const tarball of [
    `${server.url}${rawPath}`, `//other.invalid${rawPath}`, `${rawPath}?elsewhere=1`, `${rawPath}#fragment`,
    rawPath.replace(version, "1.0.0+other"), encodedPath.replace("%2B", "%252B"),
    encodedPath.replace("%2B", "%ZZ"), encodedPath.replace("%2B", "%"),
    rawPath.replace("/acme/", "/other/"), rawPath.replace("/kit/", "/other/"),
  ]) {
    server.script.answer(route, { status: 200, body: { ...resource, dist: { tarball, sha256: resource.checksum } } });
    await assert.rejects(client.version("acme/kit", version), (error: unknown) => error instanceof RegistryError && error.kind === "unreadable", tarball);
  }
});

test("environments-90: actual upload authorization, validation and size refusals create no release", async () => {
  const server = await registry();
  const owner = server.publisher("acme");
  const stranger = server.publisher("other");
  const anonymous = new RegistryClient({ url: server.url });
  const bytes = archive("acme/kit", "1.0.0");
  server.script.setOrgs("invalid-name-publisher", [{ name: "acme", path: "acme", role: "owner" }]);
  const invalidName = await fetch(`${server.url}/api/v1/packages/acme/Invalid_Name/1.0.0`, {
    method: "PUT", headers: { authorization: "Bearer invalid-name-publisher", "content-type": "application/gzip" }, body: Buffer.from(bytes),
  });
  assert.equal(invalidName.status, 422);
  assert.deepEqual(await invalidName.json(), { error: {
    code: "invalid_artifact", message: "invalid package name or version",
    details: [{ code: "identity", message: "invalid package name or version" }],
  } });
  for (const path of ["acme/Invalid_Name", "acme/Invalid_Name/1.0.0"]) {
    assert.equal((await fetch(`${server.url}/api/v1/packages/${path}`)).status, 404);
  }
  assert.equal(existsSync(join(dirs.at(-1)!, "acme", "Invalid_Name")), false, "invalid names never write release folders");
  for (const [client, name, status] of [[anonymous, "acme/kit", 401], [stranger, "acme/kit", 403], [owner, "unclaimed/kit", 404]] as const) {
    await assert.rejects(client.publish(name, "1.0.0", bytes), (error: unknown) => error instanceof RegistryError && error.status === status);
    assert.equal((await fetch(`${server.url}/api/v1/packages/${name}/1.0.0`)).status, 404);
  }
  for (const patch of [{ org: "other" }, { name: "other" }, { version: "2.0.0" }, { format: 2 }, { main: ["skills/missing"] }, { description: undefined, license: undefined }]) {
    await assert.rejects(owner.publish("acme/kit", "1.0.0", archive("acme/kit", "1.0.0", 3, "Searchable package", patch)), (error: unknown) => error instanceof RegistryError && error.status === 422 && !!error.details?.length);
    assert.equal((await fetch(`${server.url}/api/v1/packages/acme/kit/1.0.0`)).status, 404);
  }
  await assert.rejects(owner.publish("acme/kit", "1.0.0", Buffer.from("not an archive")), (error: unknown) => error instanceof RegistryError && error.status === 422);
  assert.equal((await fetch(`${server.url}/api/v1/packages/acme/kit`)).status, 404);
  assert.equal(existsSync(join(dirs.at(-1)!, "acme", "kit")), false, "invalid uploads never write release folders");
  const limited = await registry(bytes.length - 1);
  const publisher = limited.publisher("acme");
  await assert.rejects(publisher.publish("acme/kit", "1.0.0", bytes), (error: unknown) => error instanceof RegistryError && error.status === 413 && error.code === "payload_too_large");
  assert.equal((await fetch(`${limited.url}/api/v1/packages/acme/kit`)).status, 404);
  assert.equal(existsSync(join(dirs.at(-1)!, "acme", "kit")), false, "oversized uploads never write release folders");
});

test("environments-86: malformed identities, inventories and distributions fail over HTTP", async () => {
  const server = await registry();
  seed(server, "acme/kit");
  const client = new RegistryClient({ url: server.url });
  const path = "/api/v1/packages/acme/kit/1.0.0";
  const valid = await fetch(`${server.url}${path}`).then((response) => response.json()) as Record<string, unknown>;
  const files = valid.files as Record<string, unknown>[];
  for (const patch of [
    { org: "other" }, { name: "other" }, { version: "2.0.0" },
    { dependencies: { "bad": "1.0.0" } }, { checksum: "bad" },
    { files: undefined }, { files: [...files, files[0]] },
    { files: files.map((file, at) => at ? file : { ...file, size: -1 }) },
    { files: files.map((file, at) => at ? file : { ...file, executable: undefined }) },
    { files: files.map((file, at) => at ? file : { ...file, path: "../meta.yaml" }) },
    { dist: { tarball: "https://other.invalid/archive", sha256: valid.checksum } },
    { dist: { tarball: path + "/download", sha256: "0".repeat(64) } },
    { suppressed: true },
  ]) {
    server.script.answer(path, { status: 200, body: { ...valid, ...patch } });
    await assert.rejects(client.version("acme/kit", "1.0.0"), (error: unknown) => error instanceof RegistryError && error.kind === "unreadable");
  }
  const indexPath = "/api/v1/packages/acme/kit";
  const index = await fetch(`${server.url}${indexPath}`).then((response) => response.json()) as { versions: unknown[] };
  for (const patch of [{ org: "other" }, { versions: [...index.versions, index.versions[0]] }]) {
    server.script.answer(indexPath, { status: 200, body: { ...index, ...patch } });
    await assert.rejects(client.index("acme/kit"), (error: unknown) => error instanceof RegistryError && error.kind === "unreadable");
  }
});


test("environments-90: built-in authentication refusals include valid messages before lookup", async () => {
  const server = await registry();
  const client = new RegistryClient({ url: server.url, token: async () => "reader" });
  for (const code of ["invalid_token", "token_revoked", "token_expired", "reauth_required"]) {
    server.script.refuseTokens("reader", code);
    const response = await fetch(`${server.url}/api/v1/packages/acme/missing`, { headers: { authorization: "Bearer reader" } });
    const body = await response.json() as { error: { code: string; message: string } };
    assert.equal(response.status, code === "reauth_required" ? 403 : 401);
    assert.equal(body.error.code, code);
    assert.ok(body.error.message.trim());
    await assert.rejects(client.index("acme/missing"), (error: unknown) => error instanceof RegistryError && error.code === code && error.kind !== "unreadable");
  }
  server.script.refuseTokens(null);
  const path = "/api/v1/packages/acme/missing";
  for (const error of [{ code: "token_revoked" }, { code: "token_revoked", message: "" }, { code: "token_revoked", message: "  " }]) {
    server.script.answer(path, { status: 401, body: { error } });
    await assert.rejects(client.index("acme/missing"), (failure: unknown) => failure instanceof RegistryError && failure.status === 401 && failure.kind === "unreadable");
  }
});
