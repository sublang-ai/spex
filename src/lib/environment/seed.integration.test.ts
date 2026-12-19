// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { stringify } from "yaml";
import { fileVersion } from "../files.js";
import { captureFolderSync } from "./capture.js";
import { builtinLock, builtinRegistrySource, prepareBuiltinEnvironment, prepareProjectEnvironment, seedBuiltinPackage, type BuiltinPackage } from "./builtins.js";
import { install, installedPackages, INSTALL_RECORD } from "./install.js";
import { gitSource } from "./git-source.js";
import { serializeLock, type Lock } from "./lock.js";
import { ContentStore } from "./store.js";

const scratches: string[] = [];
function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "spex-seed-"));
  scratches.push(dir);
  return dir;
}
after(() => { for (const dir of scratches) rmSync(dir, { recursive: true, force: true }); });
function put(root: string, path: string, bytes: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), bytes);
}
function seed(format: 2 | 3): BuiltinPackage {
  const dir = scratch();
  const fields = format === 3 ? { main: ["playbooks/help"] } : { artifacts: { help: { kind: "playbook", language: "en" } } };
  put(dir, "meta.yaml", stringify({ format, org: "sublang", name: "playbooks", version: "1.0.0", ...fields }));
  put(dir, format === 3 ? "playbooks/help/help.md" : "playbooks/en/help/help.md", "# Help\n");
  if (format === 3) {
    put(dir, "playbooks/help/support.txt", "private supporting bytes\n");
    put(dir, "playbooks/other/other.md", "# Internal support\n");
  }
  return { name: "sublang/playbooks", version: "1.0.0", dir };
}
function environment(lock: Lock, text: string, store = new ContentStore(scratch())) {
  const root = scratch();
  put(root, "spex.yaml", text);
  put(root, "spex.lock", serializeLock(lock));
  const cache = join(scratch(), "cache");
  return { root, store, cache, lock, lockVersion: fileVersion(join(root, "spex.lock")), pathRoot: root, git: gitSource(cache) };
}
const origin = "https://registry.example";
const requests = "format: 2\npackages:\n  sublang/playbooks: { version: 1.0.0 }\n";

test("environments-87: direct legacy seeding refuses before writing, while its registry source skips it", async () => {
  const pkg = seed(2);
  const home = scratch();
  const store = new ContentStore(home);
  const cacheDir = join(home, "cache");
  await assert.rejects(seedBuiltinPackage(store, cacheDir, pkg), /format 3 built-in seed is required/);
  assert.equal(existsSync(store.root), false);
  assert.equal(existsSync(cacheDir), false);
  const source = builtinRegistrySource({ store, cacheDir, shipped: pkg });
  assert.deepEqual((await source.index(pkg.name)).versions, []);
  assert.equal(existsSync(cacheDir), false);
});

test("environments-87: a locked install skips a legacy seed, fetches the compatible release and validates warm bytes", async () => {
  const pkg = seed(3);
  const home = scratch();
  const remote = builtinRegistrySource({ store: new ContentStore(home), cacheDir: join(home, "cache"), shipped: pkg, url: origin });
  const env = environment(builtinLock(pkg, origin, requests), requests);
  const old = builtinRegistrySource({ store: env.store, cacheDir: env.cache, shipped: seed(2) });
  const report = await install({ ...env, registry: remote, seed: old });
  assert.deepEqual(report.installed, [pkg.name]);
  const tree = join(env.root, ".spex", "packages");
  assert.equal(readFileSync(join(tree, pkg.name, "playbooks/help/support.txt"), "utf8"), "private supporting bytes\n");
  const recordPath = join(tree, INSTALL_RECORD);
  const record = JSON.parse(readFileSync(recordPath, "utf8"));
  assert.equal(record.format, 3);
  writeFileSync(recordPath, JSON.stringify({ ...record, format: 2 }));
  assert.equal(installedPackages(env.root, env.lock).has(pkg.name), false);
  assert.equal((await install({ ...env, registry: remote, seed: old })).unchanged, false);
  const before = readFileSync(recordPath, "utf8");
  env.lock.packages[pkg.name]!.main = ["playbooks/other"];
  put(env.root, "spex.lock", serializeLock(env.lock));
  await assert.rejects(install({ ...env, lockVersion: fileVersion(join(env.root, "spex.lock")), registry: remote, seed: old }), /main differs from spex.lock/);
  assert.equal(readFileSync(recordPath, "utf8"), before);

  env.lock.packages[pkg.name]!.main = ["playbooks/help"];
  put(env.root, "spex.lock", serializeLock(env.lock));
  writeFileSync(recordPath, JSON.stringify({ ...record, format: 2 }));
  const coldBefore = readFileSync(recordPath, "utf8");
  const cold = { ...env, lockVersion: fileVersion(join(env.root, "spex.lock")), store: new ContentStore(scratch()), cache: scratch() };
  const incomplete = { ...remote, async version(name: string, version: string) {
    const resource = await remote.version(name, version);
    return { ...resource, files: resource.files!.slice(1) };
  } };
  await assert.rejects(install({ ...cold, registry: incomplete }), /inventory differs from spex.lock/);
  assert.equal(readFileSync(recordPath, "utf8"), coldBefore);
  const corrupt = { ...remote, async archive() { return new Uint8Array(); }, async file(name: string, version: string, path: string) {
    return path.endsWith("support.txt") ? Buffer.from("changed bytes") : remote.file(name, version, path);
  } };
  await assert.rejects(install({ ...cold, cache: scratch(), registry: corrupt }), /support.txt does not match spex.lock/);
  assert.equal(readFileSync(recordPath, "utf8"), coldBefore);
});

test("environments-87: an unserved built-in is omitted while the rest of the locked environment installs", async () => {
  const pkg = seed(3);
  const text = `${requests}  acme/other: { version: 1.0.0 }\n`;
  const lock = builtinLock(pkg, origin, text);
  const env = environment(lock, text);
  const other = scratch();
  put(other, "meta.yaml", "format: 3\norg: acme\nname: other\nversion: 1.0.0\nmain: [playbooks/other]\n");
  put(other, "playbooks/other/other.md", "# Other\n");
  const release = captureFolderSync(other, 3);
  for (const file of release.files) env.store.put(release.data.get(file.path)!, file.sha256);
  lock.packages["acme/other"] = { source: { registry: origin, version: "1.0.0", checksum: "a".repeat(64) }, requiredBy: [], main: ["playbooks/other"], files: release.files.map(({ path, sha256, executable }) => ({ path, sha256, executable })) };
  put(env.root, "spex.lock", serializeLock(lock));
  const unavailable = builtinRegistrySource({ store: env.store, cacheDir: env.cache, shipped: seed(2), url: origin });
  const report = await install({ ...env, lockVersion: fileVersion(join(env.root, "spex.lock")), registry: unavailable, seed: unavailable });
  assert.deepEqual(report.left, [pkg.name]);
  assert.deepEqual(report.installed, ["acme/other"]);
  assert.equal(installedPackages(env.root, lock).has(pkg.name), false);
  assert.equal(existsSync(join(env.root, ".spex/packages", pkg.name)), false);
});

test("environments-87: host startup reports old global and project inputs before creating or replacing files", () => {
  const pkg = seed(3);
  for (const [file, text] of [["spex.yaml", "format: 1\npackages: {}\n"], ["spex.lock", "format: 1\npackages: {}\n"]] as const) {
    const root = scratch();
    put(root, file, text);
    const untouched = () => {
      assert.equal(readFileSync(join(root, file), "utf8"), text);
      assert.equal(existsSync(join(root, file === "spex.yaml" ? "spex.lock" : "spex.yaml")), false);
    };
    assert.throws(() => prepareBuiltinEnvironment(root, pkg, origin), /format 1.*IDE/);
    untouched();
    assert.throws(() => prepareProjectEnvironment(root), /format 1/);
    untouched();
  }
  const root = scratch();
  put(root, "spex.yaml", requests.replace("1.0.0", "2.0.0"));
  assert.equal(prepareBuiltinEnvironment(root, pkg, origin), false);
  assert.equal(existsSync(join(root, "spex.lock")), false, "the seed cannot override a different version request");
});
