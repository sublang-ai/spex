// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { parseTag, parseVersion, prepareVersion, verifyVersion, requireUnpublished } from "./release-version.mjs";
import { verifyNpm } from "./release-artifacts.mjs";

const script = resolve(import.meta.dirname, "release-version.mjs");
const json = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const load = file => JSON.parse(readFileSync(file, "utf8"));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "spex-release-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = { name: "@sublang/spex", version: "0.0.0-dev", dependencies: { external: "^1.2.3" } };
  json(join(root, "package.json"), manifest);
  const external = { version: "1.2.3", resolved: "https://registry.npmjs.org/external/-/external-1.2.3.tgz", integrity: "keep-exactly" };
  json(join(root, "package-lock.json"), { name: manifest.name, version: manifest.version, lockfileVersion: 3,
    packages: { "": manifest, "node_modules/external": external } });
  return root;
}

test("release-46: preparation changes exactly the root version metadata and is idempotent (release-16)", t => {
  for (const version of ["5.0.1", "6.0.0-beta.1"]) {
    const root = fixture(t);
    const before = load(join(root, "package-lock.json"));
    const release = parseVersion(version);
    prepareVersion(root, release);
    verifyVersion(root, release);
    const after = load(join(root, "package-lock.json"));
    assert.deepEqual(after.packages[""], { ...before.packages[""], version: release.version });
    assert.deepEqual(load(join(root, "package.json")), after.packages[""]);
    assert.equal(after.version, release.version);
    assert.deepEqual(after.packages["node_modules/external"], before.packages["node_modules/external"]);
    const bytes = readFileSync(join(root, "package-lock.json"));
    prepareVersion(root, release);
    assert.deepEqual(readFileSync(join(root, "package-lock.json")), bytes);
    const cli = spawnSync(process.execPath, [script, "verify", `--root=${root}`, `--version=${version}`], { encoding: "utf8" });
    assert.equal(cli.status, 0, cli.stderr);
  }
});

test("release-46: a malformed or missing version and incomplete metadata fail before changing files (release-16)", t => {
  const root = fixture(t);
  const before = readFileSync(join(root, "package-lock.json"));
  for (const version of ["01.2.3", "1.2", "1.2.3-beta.0", "1.2.3-beta.01", "1.2.3-rc.1", "v1.2.3", "cli-v1.2.3", "1.2.3+meta", "1.2.3\nBAD=1", "1.2.3\n", "../1.2.3", ""]) {
    assert.throws(() => parseVersion(version), /Invalid release version/);
    assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`, `--version=${version}`]).status, 0);
  }
  // Only the option says the version: no tag or ref of the run stands in for it.
  const env = { ...process.env, GITHUB_REF_NAME: "cli-v1.2.3", RELEASE_TAG: "cli-v1.2.3" };
  assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`], { env }).status, 0);
  assert.deepEqual(readFileSync(join(root, "package-lock.json")), before);
  const release = parseVersion("1.2.3");
  for (const breakMetadata of [
    (manifest, _lock) => { delete manifest.version; },
    (_manifest, lock) => { delete lock.version; },
    (_manifest, lock) => { delete lock.packages[""].version; },
    (_manifest, lock) => { lock.lockfileVersion = 1; },
  ]) {
    const incomplete = fixture(t);
    const manifestPath = join(incomplete, "package.json");
    const lockPath = join(incomplete, "package-lock.json");
    const manifest = load(manifestPath);
    const lock = load(lockPath);
    breakMetadata(manifest, lock);
    json(manifestPath, manifest);
    json(lockPath, lock);
    const before = [readFileSync(manifestPath), readFileSync(lockPath)];
    assert.throws(() => prepareVersion(incomplete, release), /Missing|Unsupported/);
    assert.deepEqual([readFileSync(manifestPath), readFileSync(lockPath)], before);
  }
  const lock = load(join(root, "package-lock.json"));
  delete lock.packages[""];
  json(join(root, "package-lock.json"), lock);
  assert.throws(() => prepareVersion(root, parseVersion("1.2.3")), /locked root package/);
  assert.equal(load(join(root, "package.json")).version, "0.0.0-dev");
});

test("release-46: a version with a tag, a GitHub release or an npm version is refused, as is a failed lookup (release-16)", async t => {
  const server = createServer((req, res) => {
    res.statusCode = req.url.endsWith("/1.2.3") ? 200 : req.url.endsWith("/1.2.4") ? 404 : 503;
    res.end("{}");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { if (server.listening) { server.closeAllConnections(); server.close(); } });
  const options = { tags: ["cli-v1.2.3-beta.1", "other-v1.2.4"], releases: [], registry: `http://127.0.0.1:${server.address().port}` };
  await assert.rejects(requireUnpublished(parseVersion("1.2.3"), options), /npm version already exists/);
  await requireUnpublished(parseVersion("1.2.4"), options);
  await assert.rejects(requireUnpublished(parseVersion("1.2.5"), options), /503/);
  await assert.rejects(requireUnpublished(parseVersion("1.2.4"), { ...options, releases: [{ tag_name: "cli-v1.2.4", draft: true }] }), /Release already exists/);
  await assert.rejects(requireUnpublished(parseVersion("1.2.4"), { ...options, tags: ["cli-v1.2.4"] }), /Tag already exists/);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await assert.rejects(requireUnpublished(parseVersion("1.2.4"), options), /fetch failed/);
});

test("release-46: a published tag names its release, other tags none", () => {
  assert.deepEqual(parseTag("cli-v1.2.3-beta.4"), { version: "1.2.3-beta.4", beta: true, tag: "cli-v1.2.3-beta.4", title: "Spex CLI v1.2.3-beta.4", distTag: "next" });
  for (const tag of ["v1.2.3", "app-v1.2.3", "cli-v1.2", "cli-v1.2.3-rc.1"]) assert.throws(() => parseTag(tag));
});

test("release-46: inspect a real npm tarball rather than trusting the source manifest", { skip: process.platform === "win32" }, t => {
  const root = fixture(t);
  const release = parseVersion("1.2.3");
  prepareVersion(root, release);
  const pkg = join(root, "packed/package");
  mkdirSync(join(pkg, "dist"), { recursive: true });
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: release.version, bin: { spex: "dist/cli.js" } });
  writeFileSync(join(pkg, "dist/cli.js"), "console.log('fixture');\n");
  const file = `sublang-spex-${release.version}.tgz`;
  const pack = () => assert.equal(spawnSync("tar", ["-czf", join(root, file), "-C", join(root, "packed"), "package"]).status, 0);
  pack();
  assert.equal(verifyNpm(root, release, [{ filename: file }]), file);
  // The command the full checks run, on a good archive and below on a bad one.
  json(join(root, "packed.json"), [{ filename: file }]);
  const command = () => spawnSync(process.execPath, [resolve(import.meta.dirname, "release-artifacts.mjs"), "npm", `--root=${root}`, `--pack=${join(root, "packed.json")}`, "--version=1.2.3"], { encoding: "utf8" });
  assert.equal(command().status, 0);
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: "9.9.9", bin: { spex: "dist/cli.js" } });
  pack();
  assert.throws(() => verifyNpm(root, release, [{ filename: file }]), /packed version/);
  const refused = command();
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /packed version/);
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: release.version, bin: { spex: "dist/cli.js" } });
  writeFileSync(join(pkg, "dist/leak.test.js"), "test");
  pack();
  assert.throws(() => verifyNpm(root, release, [{ filename: file }]), /contains tests/);
  rmSync(join(pkg, "dist/leak.test.js"));
  for (const source of ["dist/cli.js.map", "src/cli.ts"]) {
    mkdirSync(join(pkg, "src"), { recursive: true });
    writeFileSync(join(pkg, source), "source");
    pack();
    assert.throws(() => verifyNpm(root, release, [{ filename: file }]), new RegExp(`not needed at runtime: package/${source}`));
    rmSync(join(pkg, source));
  }
});
