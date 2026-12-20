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
import { RegistryError } from "./registry.js";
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

test("environments-20: built-in startup validates aliases before writing its initial lock", () => {
  const pkg = seed(3);
  put(pkg.dir, "meta.yaml", stringify({ format: 3, org: "sublang", name: "playbooks", version: pkg.version, main: ["playbooks/help", "skills/check"] }));
  put(pkg.dir, "skills/check/SKILL.md", "---\nname: check\ndescription: Public check\n---\n# Check\n");
  put(pkg.dir, "skills/internal/SKILL.md", "---\nname: internal\ndescription: Internal support\n---\n# Internal\n");
  for (const alias of [
    { "playbooks/help": "run", "skills/check": "run" },
    { "playbooks/other": "run" },
    { "skills/internal": "run" },
  ]) {
    const root = scratch();
    const text = stringify({ format: 2, registry: origin, packages: { [pkg.name]: { version: pkg.version, alias } } });
    put(root, "spex.yaml", text);
    assert.throws(() => prepareBuiltinEnvironment(root, pkg, origin), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.ok(error.message.includes(pkg.name), error.message);
      for (const path of Object.keys(alias)) assert.ok(error.message.includes(path), error.message);
      return true;
    });
    assert.equal(existsSync(join(root, "spex.lock")), false);
    assert.equal(readFileSync(join(root, "spex.yaml"), "utf8"), text);
  }

  const root = scratch();
  const text = stringify({ format: 2, registry: origin, packages: { [pkg.name]: { version: pkg.version, alias: { "playbooks/help": "run" } } } });
  put(root, "spex.yaml", text);
  assert.equal(prepareBuiltinEnvironment(root, pkg, origin), false);
  assert.equal(readFileSync(join(root, "spex.yaml"), "utf8"), text);
  assert.equal(readFileSync(join(root, "spex.lock"), "utf8"), serializeLock(builtinLock(pkg, origin, text)));
});

test("environments-20: a built-in launcher cannot shadow the global spec skill on first use", () => {
  const root = scratch();
  const pkg = seed(3);
  put(pkg.dir, "meta.yaml", stringify({ format: 3, org: "sublang", name: "playbooks", version: pkg.version, main: ["spec", "playbooks/sublang-playbooks"] }));
  put(pkg.dir, "playbooks/sublang-playbooks/sublang-playbooks.md", "# Launcher\n");
  put(pkg.dir, "spec/playbooks.md", [
    "# playbooks: Playbooks", "## Intent", "Explain the workflow.", "## External Behavior",
    "### playbooks-1", "When invoked, the launcher shall explain the workflow.", "## Verification",
    "### playbooks-2", "The integration suite shall check the explanation [[playbooks-1](#playbooks-1)].",
  ].join("\n\n"));
  assert.throws(() => prepareBuiltinEnvironment(root, pkg, origin), /name collision.*spec.*playbooks\/sublang-playbooks/);
  for (const file of ["spex.yaml", "spex.lock"]) assert.equal(existsSync(join(root, file)), false);
});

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
  put(tree, `${pkg.name}/playbooks/en/help/help.md`, "# Old layout\n");
  put(tree, "acme/removed/skills/old/SKILL.md", "old unselected package\n");
  put(tree, `${pkg.name}/playbooks/help/support.txt`, "old installed bytes\n");
  writeFileSync(recordPath, JSON.stringify({ ...record, format: 2 }));
  assert.equal(installedPackages(env.root, env.lock).has(pkg.name), false);
  assert.equal((await install({ ...env, registry: remote, seed: old })).unchanged, false);
  assert.equal(existsSync(join(tree, pkg.name, "playbooks/en")), false);
  assert.equal(existsSync(join(tree, "acme/removed")), false);
  assert.equal(readFileSync(join(tree, pkg.name, "playbooks/help/support.txt"), "utf8"), "private supporting bytes\n");
  assert.deepEqual(JSON.parse(readFileSync(recordPath, "utf8")), record);
  assert.equal(installedPackages(env.root, env.lock).has(pkg.name), true);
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
  await assert.rejects(install({ ...cold, cache: scratch(), registry: corrupt }),
    /bytes served for playbooks\/help\/support\.txt differ from the registry's record.* — retry$/);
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

test("environments-87: sign-in refusals omit only the unavailable built-in and install the rest", async () => {
  const pkg = seed(3);
  const text = `${requests}  acme/other: { version: 1.0.0 }\n`;
  const other = scratch();
  put(other, "meta.yaml", "format: 3\norg: acme\nname: other\nversion: 1.0.0\nmain: [playbooks/other]\n");
  put(other, "playbooks/other/other.md", "# Other\n");
  const release = captureFolderSync(other, 3);
  for (const kind of ["unauthenticated", "forbidden"] as const) {
    const lock = builtinLock(pkg, origin, text);
    lock.packages["acme/other"] = { source: { registry: origin, version: "1.0.0", checksum: "a".repeat(64) }, requiredBy: [], main: ["playbooks/other"], files: release.files.map(({ path, sha256, executable }) => ({ path, sha256, executable })) };
    const env = environment(lock, text);
    for (const file of release.files) env.store.put(release.data.get(file.path)!, file.sha256);
    const unavailable = builtinRegistrySource({ store: env.store, cacheDir: env.cache, shipped: seed(2), url: origin });
    const asked: string[] = [];
    const remote = { ...unavailable, async version(name: string) {
      asked.push(name);
      throw new RegistryError(kind, name, `${name}: sign in to this registry`, kind);
    } };
    const report = await install({ ...env, registry: remote, seed: unavailable });
    assert.deepEqual(asked, [pkg.name]);
    assert.deepEqual(report.left, [pkg.name]);
    assert.deepEqual(report.installed, ["acme/other"]);
    assert.equal(installedPackages(env.root, lock).has(pkg.name), false);
    assert.equal(existsSync(join(env.root, ".spex/packages", pkg.name)), false);
    assert.equal(readFileSync(join(env.root, ".spex/packages/acme/other/playbooks/other/other.md"), "utf8"), "# Other\n");
    assert.equal(readFileSync(join(env.root, "spex.lock"), "utf8"), serializeLock(lock));
  }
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
