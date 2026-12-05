// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { parseTag, prepareVersion, verifyVersion } from "./release-version.mjs";
import { verifyApp } from "./release-artifacts.mjs";

const script = resolve(import.meta.dirname, "release-version.mjs");
const paths = ["apps/desktop", "apps/server"];
const json = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const load = file => JSON.parse(readFileSync(file, "utf8"));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "spex-tag-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const packages = { "": { name: "fixture", version: "0.0.0" }, "node_modules/external": { version: "1.2.3", resolved: "https://registry.npmjs.org/external/-/external-1.2.3.tgz", integrity: "keep-exactly" } };
  for (const path of paths) {
    mkdirSync(join(root, path), { recursive: true });
    const value = { name: path, version: "0.0.0-dev", dependencies: { external: "^1.2.3" } };
    json(join(root, path, "package.json"), value);
    packages[path] = { ...value };
  }
  json(join(root, "package-lock.json"), { lockfileVersion: 3, packages });
  return root;
}

test("release-46: tag-only preparation changes exactly the channel's version metadata and is idempotent", t => {
  for (const tag of ["app-v1.2.3", "app-v1.2.3-beta.27"]) {
    const root = fixture(t);
    const before = load(join(root, "package-lock.json"));
    const release = parseTag(tag);
    prepareVersion(root, release);
    verifyVersion(root, release);
    const after = load(join(root, "package-lock.json"));
    for (const path of paths) {
      const expected = { ...before.packages[path], version: release.version };
      assert.deepEqual(after.packages[path], expected);
      assert.deepEqual(load(join(root, path, "package.json")), expected);
    }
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
  for (const tag of ["app-v01.2.3", "app-v1.2", "app-v1.2.3-beta.0", "app-v1.2.3-beta.01", "app-v1.2.3-rc.1", "cli-v1.2.3-beta.1", "app-v1.2.3+meta", "app-v1.2.3\nBAD=1", "app-v1.2.3\n", "../v1.2.3"]) {
    assert.throws(() => parseTag(tag), /Invalid release tag/);
    assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`, `--tag=${tag}`]).status, 0);
  }
  assert.notEqual(spawnSync(process.execPath, [script, "prepare", `--root=${root}`, "--tag=app-v1.2.3", "--channel=cli"]).status, 0);
  assert.deepEqual(readFileSync(join(root, "package-lock.json")), before);
  const lock = load(join(root, "package-lock.json"));
  delete lock.packages["apps/server"];
  json(join(root, "package-lock.json"), lock);
  assert.throws(() => prepareVersion(root, parseTag("app-v1.2.3")), /Missing locked workspace/);
  assert.equal(load(join(root, "apps/desktop/package.json")).version, "0.0.0-dev");
});

test("release-46: app receipts and native product metadata must match the tag on both platform paths", t => {
  for (const platform of ["darwin", "win32"]) {
    const output = fixture(t);
    const release = parseTag("app-v1.2.3-beta.2");
    const mac = platform === "darwin";
    const name = `Spex-${release.version}-${mac ? "mac-arm64.dmg" : "win-x64.exe"}`;
    const file = join(output, name);
    writeFileSync(file, "native installer fixture");
    const compiler = `compiler-check-${platform}-${mac ? "arm64" : "x64"}.json`;
    json(join(output, compiler), { status: "passed", appVersion: release.version });
    json(join(output, "macos-signing.json"), { status: "passed", version: release.version, appNotarization: { status: "Accepted" }, dmgNotarization: { status: "Accepted" }, dmg: { file: name, sha256: createHash("sha256").update(readFileSync(file)).digest("hex") } });
    const options = { output, platform, inspect: () => release.version };
    assert.equal(verifyApp(output, release, options), file);
    assert.throws(() => verifyApp(output, release, { ...options, inspect: () => "1.2.3" }), /native product version/);
    json(join(output, compiler), { status: "passed", appVersion: "1.2.3" });
    assert.throws(() => verifyApp(output, release, options), /packaged app manifest/);
  }
});

test("IDE specs find their named items at the CLI version selected by the core", async t => {
  const { checkSpecReferences } = await import("./release-spec-references.mjs");
  const root = fixture(t);
  json(join(root, "package-lock.json"), { packages: { "node_modules/@sublang/spex": { version: "7.0.0-beta.1" } } });
  mkdirSync(join(root, "specs"));
  const file = join(root, "specs", "example.md");
  const tag = "cli-v7.0.0-beta.1";
  const source = async (actual, path) => {
    assert.equal(actual, tag);
    assert.equal(path, "specs/packages/environments.md");
    return "#### environments-1\n";
  };
  const citation = `[1]: https://github.com/sublang-ai/spex/blob/${tag}/specs/packages/environments.md#environments-1\n`;
  writeFileSync(file, citation);
  assert.equal(await checkSpecReferences(root, source), tag);
  writeFileSync(file, citation.replace(tag, "main"));
  await assert.rejects(checkSpecReferences(root, source), /must name the adopted tag/);
  writeFileSync(file, citation.replace("#environments-1", "#environments-2"));
  await assert.rejects(checkSpecReferences(root, source), /contains no item environments-2/);
});
