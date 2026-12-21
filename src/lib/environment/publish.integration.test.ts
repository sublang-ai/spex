// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Publication through the installed npm artifact and a real HTTP registry.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { stringify } from "yaml";

import { installPackedCli, snapshot } from "../../testing/packed-cli.test.js";
import { makeRelease, startStandinRegistry, type StandinRegistry, type StandinRegistryAnswer } from "../../testing/standin-registry.js";

const scratch = mkdtempSync(join(tmpdir(), "spex-publish-packed-"));
let library: typeof import("./index.js");
const registries: StandinRegistry[] = [];
before(async () => {
  const { modules } = installPackedCli(scratch);
  library = await import(pathToFileURL(join(modules, "@sublang", "spex", "dist", "lib", "environment", "index.js")).href);
});
after(async () => {
  await Promise.all(registries.map((registry) => registry.close()));
  rmSync(scratch, { recursive: true, force: true });
});

test("environments-63: packed publication sends the captured archive once and checks every receipt field", async () => {
  const root = join(scratch, "publication");
  const registry = await startStandinRegistry({ dir: join(scratch, "registry") });
  registries.push(registry);
  registry.script.setOrgs("publisher", [{ name: "acme", path: "acme", role: "owner" }]);
  const version = "1.0.0+build.7";
  const folder = await makeRelease(join(root, "spex-packages", "acme", "kit"), {
    format: 3, org: "acme", name: "kit", version, description: "Publishable kit", license: "MIT", main: ["skills/help"],
  }, { "skills/help/SKILL.md": "---\nname: help\ndescription: Help\n---\n# Help\n", "skills/help/support.txt": "captured bytes\n" });
  const requestsText = "# Keep this comment\nformat: 2\npackages: {}\n";
  writeFileSync(join(root, "spex.yaml"), requestsText);
  const uploads: { url: string; type: string | null; bytes: Uint8Array }[] = [];
  const client = new library.RegistryClient({ url: registry.url, token: async () => "publisher", fetch: async (input, init) => {
    if (init?.method === "PUT") uploads.push({ url: String(input), type: new Headers(init.headers).get("content-type"), bytes: new Uint8Array(init.body as Uint8Array) });
    return fetch(input, init);
  } });
  const resolution = await library.resolve({ requests: library.parseRequests(requestsText), requestsText, registry: client, pathRoot: root, git: library.gitSource(join(scratch, "cache")) });
  assert.ok(resolution.ok);
  await library.writeLock(join(root, "spex.lock"), resolution.lock);
  const previous = snapshot(root);
  const captured = await library.preparePublication(folder);
  assert.deepEqual(snapshot(root), previous, "capturing a preview changes no source, requests or lock");
  const checksum = library.sha256Hex(captured.archive);
  const receipt: Record<string, unknown> = { org: "acme", name: "kit", version, checksum };
  const route = `/api/v1/packages/acme/kit/${encodeURIComponent(version)}`;
  const cases: { label: string; answer: StandinRegistryAnswer }[] = [
    ...[200, 202, 204].map((status) => ({ label: `HTTP ${status}`, answer: { status, body: receipt } })),
    { label: "malformed JSON", answer: { status: 201, rawBody: "{" } },
  ];
  for (const field of ["org", "name", "version", "checksum"]) {
    const missing = { ...receipt };
    delete missing[field];
    cases.push({ label: `missing ${field}`, answer: { status: 201, body: missing } });
    cases.push({ label: `changed ${field}`, answer: { status: 201, body: { ...receipt, [field]: field === "checksum" ? "0".repeat(64) : "other" } } });
  }
  for (const { label, answer } of cases) {
    registry.script.answer(route, answer);
    registry.script.clearRequests();
    uploads.length = 0;
    await assert.rejects(library.publishRelease(client, folder), (error: unknown) => error instanceof library.RegistryError && error.kind === "unreadable", label);
    assert.deepEqual(registry.script.requests, [`PUT ${route}`], `${label}: exactly one upload`);
    assert.equal(uploads.length, 1);
    assert.deepEqual(uploads[0], { url: registry.url + route, type: "application/gzip", bytes: captured.archive }, label);
    assert.deepEqual(snapshot(root), previous, `${label}: no source, request or lock changes`);
    registry.script.answer(route, null);
  }
  registry.script.clearRequests();
  uploads.length = 0;
  assert.deepEqual(await library.publishRelease(client, folder), { name: "acme/kit", version, checksum });
  assert.deepEqual(registry.script.requests, [`PUT ${route}`]);
  assert.equal(uploads.length, 1);
  const tar = gunzipSync(uploads[0]!.bytes);
  assert.equal(tar.subarray(0, 100).toString("utf8").replace(/\0.*$/s, "").split("/")[0], "kit", "the archive is rooted at the package basename");
  const unpacked = library.unpackRelease(uploads[0]!.bytes, "kit");
  assert.deepEqual(unpacked.issues, []);
  assert.equal(Buffer.from(unpacked.data.get("skills/help/support.txt")!).toString("utf8"), "captured bytes\n");
  assert.equal(library.sha256Hex(await client.archive("acme/kit", version)), checksum);
  assert.deepEqual(snapshot(root), previous);
});

test("environments-63: packed publication rejects non-core YAML tags and versions over 256 ASCII bytes locally", async () => {
  const root = join(scratch, "publication-manifest-boundaries");
  const registry = await startStandinRegistry({ dir: join(scratch, "manifest-boundaries-registry") });
  registries.push(registry);
  registry.script.setOrgs("publisher", [{ name: "acme", path: "acme", role: "owner" }]);
  let uploads = 0;
  const client = new library.RegistryClient({ url: registry.url, token: async () => "publisher", fetch: async (input, init) => {
    if (init?.method === "PUT") uploads++;
    return fetch(input, init);
  } });
  const manifest = (version: string, extra = ""): string =>
    `format: 3\norg: acme\nname: kit\nversion: ${version}\ndescription: Kit\nlicense: MIT\nmain: [skills/help]\n${extra}`;
  const folder = await makeRelease(join(root, "spex-packages", "acme", "kit"), manifest("1.0.0"), {
    "skills/help/SKILL.md": "---\nname: help\ndescription: Help\n---\n# Help\n",
  });
  const requestsText = "# Preserve requests\nformat: 2\npackages: {}\n";
  writeFileSync(join(root, "spex.yaml"), requestsText);
  const resolution = await library.resolve({ requests: library.parseRequests(requestsText), requestsText, registry: client, pathRoot: root, git: library.gitSource(join(scratch, "manifest-boundaries-cache")) });
  assert.ok(resolution.ok);
  await library.writeLock(join(root, "spex.lock"), resolution.lock);
  const boundaryVersion = `1.0.0+${"a".repeat(250)}`;
  assert.equal(Buffer.byteLength(boundaryVersion, "ascii"), 256);
  const invalid = [
    { label: "binary tag", text: manifest("1.0.0", "x-t: !!binary aGVsbG8=\n"), reason: /binary/i },
    { label: "nested unknown tag", text: manifest("1.0.0", "x-t:\n  nested: [!custom hello]\n"), reason: /custom/i },
    { label: "257-byte version", text: manifest(`${boundaryVersion}a`), reason: /256/ },
  ];
  for (const { label, text, reason } of invalid) {
    writeFileSync(join(folder, "meta.yaml"), text);
    const previous = snapshot(root);
    await library.readReleaseFolder(folder);
    registry.script.clearRequests();
    const explainsRule = (error: unknown): boolean => error instanceof library.FormatError
      && error.issues.some((issue) => issue.path === "meta.yaml" && reason.test(issue.message));
    await assert.rejects(library.preparePublication(folder), explainsRule, `${label}: preview explains the local rule`);
    await assert.rejects(library.preparePublication(folder, { org: "acme", license: "Apache-2.0" }), explainsRule, `${label}: supplied snapshot fields do not bypass validation`);
    await assert.rejects(library.readPublishableRelease(folder), explainsRule, `${label}: publishable folder validation agrees`);
    await assert.rejects(library.publishRelease(client, folder), explainsRule, `${label}: upload validation explains the local rule`);
    assert.equal(uploads, 0, `${label}: no invalid upload`);
    assert.deepEqual(registry.script.requests, [], `${label}: rejection is local`);
    assert.deepEqual(snapshot(root), previous, `${label}: source, requests and lock stay unchanged`);
  }
  for (const [version, text] of [
    ["1.0.0", manifest("!!str 1.0.0", "x-t: {nested: [!!str hello]}\n")],
    [boundaryVersion, manifest(boundaryVersion)],
  ]) {
    writeFileSync(join(folder, "meta.yaml"), text);
    const previous = snapshot(root);
    const prepared = await library.preparePublication(folder);
    assert.equal(prepared.manifest.version, version);
    assert.equal((await library.readPublishableRelease(folder)).manifest.version, version);
    assert.equal((await library.preparePublication(folder, { org: "acme", license: "Apache-2.0" })).manifest.license, "Apache-2.0");
    // The stand-in stores versions as directory names. Exercise the full
    // HTTP path and receipt beyond the filesystem's component limit.
    if (version === boundaryVersion) {
      registry.script.answer(`/api/v1/packages/acme/kit/${encodeURIComponent(version)}`, {
        status: 201, body: { org: "acme", name: "kit", version, checksum: library.sha256Hex(prepared.archive) },
      });
    }
    assert.equal((await library.publishRelease(client, folder)).version, version);
    assert.deepEqual(snapshot(root), previous, "valid preview and upload preserve source, requests and lock");
  }
  assert.equal(uploads, 2, "core string tags and exactly 256 ASCII bytes each permit publication");
});

test("environments-86: packed resolution rejects a verified manifest disagreeing with the index", async () => {
  const registry = await startStandinRegistry({ dir: join(scratch, "mismatch-registry") });
  registries.push(registry);
  const root = join(scratch, "mismatch-project");
  mkdirSync(root);
  const client = new library.RegistryClient({ url: registry.url });
  const requestsText = "format: 2\npackages:\n  acme/kit: { version: 1.0.0 }\n";
  writeFileSync(join(root, "spex.yaml"), requestsText);
  // Keep a real prior lock to prove a bad answer never replaces it.
  const empty = "format: 2\npackages: {}\n";
  const previous = await library.resolve({ requests: library.parseRequests(empty), requestsText: empty, registry: client, pathRoot: root, git: library.gitSource(join(scratch, "mismatch-cache")) });
  assert.ok(previous.ok);
  await library.writeLock(join(root, "spex.lock"), previous.lock);
  const before = snapshot(root);
  for (const patch of [{ version: "2.0.0" }, { dependencies: { "acme/base": "^1.0.0" } }, { org: "other" }, { name: "other" }, { format: 2 }]) {
    // Seed a valid release, then bind the different manifest bytes to a
    // consistent inventory: this reaches agreement checks after SHA-256.
    const meta = Buffer.from(stringify({ format: 3, org: "acme", name: "kit", version: "1.0.0", main: ["skills/help"], ...patch }));
    const bytes = library.packFiles("kit", [
      { path: "meta.yaml", executable: false, data: Buffer.from("format: 3\norg: acme\nname: kit\nversion: 1.0.0\nmain: [skills/help]\n") },
      { path: "skills/help/SKILL.md", executable: false, data: Buffer.from("---\nname: help\ndescription: Help\n---\n# Help\n") },
    ]);
    registry.script.seed("acme/kit", "1.0.0", bytes);
    const route = "/api/v1/packages/acme/kit/1.0.0";
    registry.script.answer(route, null);
    const resource = await fetch(registry.url + route).then((response) => response.json()) as { files: { path: string; size: number; sha256: string }[] };
    registry.script.answer(route, { status: 200, body: { ...resource, files: resource.files.map((file) => file.path === "meta.yaml" ? { ...file, size: meta.length, sha256: library.sha256Hex(meta) } : file) } });
    registry.script.answer("/acme/kit/1.0.0/meta.yaml", { status: 200, rawBody: meta.toString("utf8") });
    const reason = "format" in patch ? /format 2 requires spex migrate/
      : "org" in patch || "name" in patch ? /differs from acme\/kit/ : /meta\.yaml disagrees with the index/;
    await assert.rejects(library.resolve({
      requests: library.parseRequests(requestsText), requestsText, registry: client,
      pathRoot: root, git: library.gitSource(join(scratch, "mismatch-cache")),
    }), (error: unknown) => error instanceof library.RegistryError && error.kind === "unreadable" && reason.test(error.message));
    assert.deepEqual(snapshot(root), before, "a verified but inconsistent manifest preserves requests and the prior lock");
  }
});
