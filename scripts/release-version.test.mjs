// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { parseTag, prepareVersion, verifyVersion, requireUnpublished } from "./release-version.mjs";
import { verifyPromotion } from "./release-promotion.mjs";
import { verifyNpm } from "./release-artifacts.mjs";

const script = resolve(import.meta.dirname, "release-version.mjs");
const json = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const load = file => JSON.parse(readFileSync(file, "utf8"));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "spex-tag-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = { name: "@sublang/spex", version: "0.0.0-dev", dependencies: { external: "^1.2.3" } };
  json(join(root, "package.json"), manifest);
  const external = { version: "1.2.3", resolved: "https://registry.npmjs.org/external/-/external-1.2.3.tgz", integrity: "keep-exactly" };
  json(join(root, "package-lock.json"), { name: manifest.name, version: manifest.version, lockfileVersion: 3,
    packages: { "": manifest, "node_modules/external": external } });
  return root;
}

test("release-46: tag-only preparation changes exactly the channel's version metadata and is idempotent", t => {
  for (const tag of ["cli-v5.0.1", "cli-v6.0.0-beta.1"]) {
    const root = fixture(t);
    const before = load(join(root, "package-lock.json"));
    const release = parseTag(tag);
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
    const cli = spawnSync(process.execPath, [script, "verify", `--root=${root}`], { env: { ...process.env, GITHUB_REF_NAME: tag }, encoding: "utf8" });
    assert.equal(cli.status, 0, cli.stderr);
  }
});

test("release-46: malformed tags/channel mismatches fail before changing files", t => {
  const root = fixture(t);
  const before = readFileSync(join(root, "package-lock.json"));
  for (const tag of ["cli-v01.2.3", "cli-v1.2", "cli-v1.2.3-beta.0", "cli-v1.2.3-beta.01", "cli-v1.2.3-rc.1", "app-v1.2.3", "cli-v1.2.3+meta", "cli-v1.2.3\nBAD=1", "cli-v1.2.3\n", "../v1.2.3"]) {
    assert.throws(() => parseTag(tag), /Invalid release tag/);
    assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`, `--tag=${tag}`]).status, 0);
  }
  assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`, "--tag=cli-v1.2.3", "--channel=app"]).status, 0);
  assert.deepEqual(readFileSync(join(root, "package-lock.json")), before);
  const release = parseTag("cli-v1.2.3");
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
  assert.throws(() => prepareVersion(root, parseTag("cli-v1.2.3")), /locked root package/);
  assert.equal(load(join(root, "package.json")).version, "0.0.0-dev");
});

test("release-46: real HTTP registry preflight refuses existing versions and network failures", async t => {
  const server = createServer((req, res) => {
    res.statusCode = req.url.endsWith("/1.2.3") ? 200 : req.url.endsWith("/1.2.4") ? 404 : 503;
    res.end("{}");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const options = { releases: [], registry: `http://127.0.0.1:${server.address().port}` };
  await assert.rejects(requireUnpublished(parseTag("cli-v1.2.3"), options), /npm version already exists/);
  await requireUnpublished(parseTag("cli-v1.2.4"), options);
  await assert.rejects(requireUnpublished(parseTag("cli-v1.2.5"), options), /503/);
  await assert.rejects(requireUnpublished(parseTag("cli-v1.2.3"), { releases: [{ tag_name: "cli-v1.2.3", draft: true }] }), /Release already exists/);
});

test("release-46: inspect a real npm tarball rather than trusting the source manifest", { skip: process.platform === "win32" }, t => {
  const root = fixture(t);
  const release = parseTag("cli-v1.2.3");
  prepareVersion(root, release);
  const pkg = join(root, "packed/package");
  mkdirSync(join(pkg, "dist"), { recursive: true });
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: release.version, bin: { spex: "dist/cli.js" } });
  writeFileSync(join(pkg, "dist/cli.js"), "console.log('fixture');\n");
  const file = `sublang-spex-${release.version}.tgz`;
  const pack = () => assert.equal(spawnSync("tar", ["-czf", join(root, file), "-C", join(root, "packed"), "package"]).status, 0);
  pack();
  assert.equal(verifyNpm(root, release, [{ filename: file }]), file);
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: "9.9.9", bin: { spex: "dist/cli.js" } });
  pack();
  assert.throws(() => verifyNpm(root, release, [{ filename: file }]), /packed version/);
  json(join(pkg, "package.json"), { name: "@sublang/spex", version: release.version, bin: { spex: "dist/cli.js" } });
  writeFileSync(join(pkg, "dist/leak.test.js"), "test");
  pack();
  assert.throws(() => verifyNpm(root, release, [{ filename: file }]), /contains tests/);
});

test("breaking stable CLI promotion needs a same-source published beta adopted under full IDE CI", () => {
  const ide = "sublang-ai/spex-ide";
  const releases = ["cli-v6.0.0", "cli-v7.0.0-beta.1"].map(tag_name => ({ tag_name, published_at: "2026-12-05T00:00:00Z" }));
  const sha = "a".repeat(40);
  const step = { name: "Validated CLI cli-v7.0.0-beta.1", conclusion: "success" };
  const job = { name: "checks", conclusion: "success", steps: [step] };
  const input = {
    release: parseTag("cli-v7.0.0"), releases, commitFor: () => sha,
    runsSince: () => [{ id: 1, name: "CI", head_sha: sha, head_branch: "adopt", event: "workflow_dispatch", conclusion: "success", head_repository: { full_name: ide } }],
    jobsFor: () => [job],
    pullsFor: () => [{ base: { ref: "main", repo: { full_name: ide } }, head: { sha }, merged_at: "2026-12-06T00:00:00Z" }],
  };
  verifyPromotion(input);
  assert.throws(() => verifyPromotion({ ...input, commitFor: tag => tag.includes("beta") ? "another" : sha }), /on the same commit/);
  for (const wrong of [
    { pullsFor: () => [] },
    { runsSince: () => [{ ...input.runsSince()[0], name: "Other" }] },
    { jobsFor: () => [{ ...job, conclusion: "failure" }] },
    { jobsFor: () => [{ ...job, steps: [] }] },
    { jobsFor: () => [{ ...job, steps: [{ ...step, conclusion: "skipped" }] }] },
    { jobsFor: () => [{ ...job, steps: [{ ...step, name: "Validated CLI cli-v7.0.0-beta.2" }] }] },
  ]) assert.throws(() => verifyPromotion({ ...input, ...wrong }), /needs a merged adoption PR/);
  verifyPromotion({ ...input, release: parseTag("cli-v6.1.0"), pullsFor: () => [] });
});
