// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse, stringify } from "yaml";

import { fileVersion, VersionConflictError } from "../files.js";
import { makeRelease, startStandinRegistry, type StandinRegistry } from "../../testing/index.js";
import {
  appletLocations, ContentStore, exportEnvironment, gitSource, inspectEnvironment, install, INSTALL_RECORD,
  launchModules, moduleLocations, parseRequests, prepareEnvironment, publishRelease, RegistryClient,
  readSpecPlacements, resolve, StaleLockError, writeLock, type InstallEngine, type Lock,
} from "./index.js";

const scratches: string[] = [];
function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "spex-placement-"));
  scratches.push(dir);
  return dir;
}

const name = "acme/toolkit";
const peer = "zeta/viewer";
const nativeSkill = "---\nname: help\ndescription: Native entry\nmetadata:\n  custom: keep\n---\n# Help\n\nKeep this body.\n";
const translatedSkill = "---\nname: help\ndescription: 原生翻译\n---\n# 帮助\n";
const plainSkill = "---\nname: native\ndescription: Unaliased native entry\n---\n# Native\n";
const poison = "throw new Error('placement must never import or compile release code');\n";
const aliases = { "skills/help": "true", "playbooks/first": "run-first", "playbooks/draft": "read-source", spec: "reference" };
const candidates = (id: string): string[] => [
  `${id}.playbook/${id}.registry.js`, `${id}.playbook/${id}.registry.mjs`,
  `${id}.registry.mjs`, `${id}.registry.js`,
];
const runnable = ["first", "second", "third", "fourth"];
const publicSkills = ["fourth", "native", "read-source", "run-first", "second", "third", "true"];
const main = ["spec", "skills/help", "skills/native", ...[...runnable, "draft"].map((id) => `playbooks/${id}`), "applets/page"];

function spec(label: string): string {
  return `# toolkit: ${label}\n\n## Intent\n\nDescribe ${label}.\n\n## External Behavior\n\n### toolkit-1\n\nThe toolkit shall explain ${label}.\n\n## Verification\n\n### toolkit-2\n\nWhen installed, the suite shall verify the explanation [[toolkit-1](#toolkit-1)].\n`;
}
const original = spec("original");
const translated = spec("中文翻译").replace(/\n/g, "\r\n");
const releaseFiles: Record<string, string> = {
  "spec/toolkit.md": original,
  "spec/toolkit.zh-Hans-CN.md": translated,
  "skills/help/SKILL.md": nativeSkill,
  "skills/help/SKILL.zh-Hans-CN.md": translatedSkill,
  "skills/help/i18n/zh-Hans-CN/SKILL.md": translatedSkill,
  "skills/help/references/native.txt": "Unchanged companion.\n",
  "skills/native/SKILL.md": plainSkill,
  "skills/support/SKILL.md": "---\nname: support\ndescription: Private helper\n---\n",
  "playbooks/draft/draft.md": "# Source only\n",
  "playbooks/draft/draft.zh-Hans-CN.registry.mjs": poison,
  "playbooks/helper/helper.registry.mjs": poison,
  "applets/page/index.html": "<!doctype html><title>acme toolkit</title>\n",
  "applets/page/index.zh-Hans-CN.html": "<!doctype html><title>Not the entry</title>\n",
  "applets/support/index.html": "<!doctype html><title>Private</title>\n",
};
for (const [position, id] of runnable.entries()) {
  releaseFiles[`playbooks/${id}/${id}.md`] = `# ${id} source\n`;
  // One entry has every candidate; the others isolate the remaining positions.
  for (const module of position === 0 ? candidates(id) : [candidates(id)[position]!]) {
    releaseFiles[`playbooks/${id}/${module}`] = poison;
  }
}

let registry: StandinRegistry;
let client: RegistryClient;
let release: string;
let peerRelease: string;
before(async () => {
  registry = await startStandinRegistry({ dir: scratch() });
  client = new RegistryClient({ url: registry.url });
  release = await makeRelease(join(scratch(), "toolkit"), {
    format: 3, org: "acme", name: "toolkit", version: "1.2.3", language: "en",
    description: "Multilingual toolkit", license: "Apache-2.0", main,
  }, releaseFiles);
  peerRelease = await makeRelease(join(scratch(), "viewer"), {
    format: 3, org: "zeta", name: "viewer", version: "1.0.0",
    description: "Independent applet", license: "Apache-2.0", main: ["applets/page"],
  }, { "applets/page/index.html": "<!doctype html><title>zeta viewer</title>\n" });
  await publishRelease(registry.publisher("acme"), release);
  await publishRelease(registry.publisher("zeta"), peerRelease);
});
after(async () => {
  await registry?.close();
  for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

type Mode = "registry" | "engine" | "path";
function environment(mode: Mode, project = true) {
  const root = scratch();
  const home = scratch();
  execFileSync("git", ["init", "--quiet", root]);
  if (project) mkdirSync(join(root, "specs", "packages"), { recursive: true });
  if (mode === "path") {
    cpSync(release, join(root, "local", "toolkit"), { recursive: true });
    cpSync(peerRelease, join(root, "local", "viewer"), { recursive: true });
  }
  const calls: string[] = [];
  const engine: InstallEngine | undefined = mode === "registry" ? undefined : {
    prepare: async (_folder, id) => { calls.push(`prepare:${id}`); return null; },
    link: (folder) => { calls.push(`link:${folder}`); },
  };
  return { root, home, mode, engine, calls, cache: join(home, "cache"), store: new ContentStore(home) };
}

async function installEnvironment(env: ReturnType<typeof environment>, language?: string): Promise<Lock> {
  const source = (path: string, version: string) => env.mode === "path" ? { path: `local/${path}` } : { version };
  const text = stringify({ format: 2, ...(language === undefined ? {} : { language }), packages: {
    [name]: { ...source("toolkit", "^1.2.3"), alias: aliases },
    [peer]: source("viewer", "^1.0.0"),
  } });
  writeFileSync(join(env.root, "spex.yaml"), text);
  const git = gitSource(env.cache);
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: env.root, git });
  if (!result.ok) assert.fail(JSON.stringify(result.conflicts));
  await writeLock(join(env.root, "spex.lock"), result.lock);
  const report = await install({ root: env.root, lock: result.lock, lockVersion: fileVersion(join(env.root, "spex.lock")),
    store: env.store, cache: env.cache, registry: client, git, pathRoot: env.root, ...(env.engine ? { engine: env.engine } : {}) });
  assert.deepEqual(report.missingPaths, []);
  return result.lock;
}

function packageFolder(env: ReturnType<typeof environment>, packageName: string): string {
  return env.mode === "path"
    ? join(env.root, "local", packageName.split("/")[1]!)
    : join(env.root, ".spex", "packages", ...packageName.split("/"));
}

function assertLookups(env: ReturnType<typeof environment>, lock: Lock): void {
  const folder = packageFolder(env, name);
  const modules = moduleLocations(lock, env.root, env.root);
  assert.deepEqual([...modules.keys()].sort(), ["fourth", "read-source", "run-first", "second", "third"]);
  for (const [position, id] of runnable.entries()) {
    const found = modules.get(id === "first" ? "run-first" : id)!;
    assert.equal(found.package, name);
    assert.equal(found.id, id, "an alias retains the native lookup id");
    assert.equal(found.present, true);
    assert.equal(found.module, join(folder, "playbooks", id, candidates(id)[position]!));
    assert.equal(readFileSync(found.module!, "utf8"), poison, "module discovery leaves executable bytes alone");
  }
  const sourceOnly = modules.get("read-source")!;
  assert.equal(sourceOnly.package, name);
  assert.equal(sourceOnly.id, "draft");
  assert.equal(sourceOnly.present, false);
  assert.equal(Object.hasOwn(sourceOnly, "module"), false, "source-only and suffixed companions give no runnable location");
  assert.deepEqual(launchModules(["read-source"], null, { repository: env.root, locations: modules }), {
    ok: false, errors: [{ playbook: "read-source", repository: env.root, package: name, id: "draft" }],
  });
  assert.equal(launchModules(["run-first"], null, { repository: env.root, locations: modules }).ok, true);

  const applets = appletLocations(lock, env.root, env.root);
  assert.deepEqual([...applets.keys()].sort(), [name, peer]);
  for (const packageName of [name, peer]) {
    const entries = applets.get(packageName)!;
    assert.deepEqual([...entries.keys()], ["applets/page"]);
    const expected = join(packageFolder(env, packageName), "applets", "page");
    assert.deepEqual(entries.get("applets/page"), { folder: expected, index: join(expected, "index.html") });
    assert.match(readFileSync(entries.get("applets/page")!.index, "utf8"), packageName === name ? /acme toolkit/ : /zeta viewer/);
  }
  // Whole-package installation retains support entries without exporting them.
  for (const path of ["skills/support/SKILL.md", "playbooks/helper/helper.registry.mjs", "applets/support/index.html"]) {
    assert.equal(existsSync(join(folder, path)), true);
  }
}

for (const mode of ["registry", "engine", "path"] as const) {
  test(`environments-88: multilingual placements and public lookups from ${mode}`, async (t) => {
    const env = environment(mode);
    for (const language of ["zh-Hans-CN", "ZH-hANS-cn", "zh-Hans", undefined]) {
      await t.test(language ?? "no preference", async () => {
        const lock = await installEnvironment(env, language);
        const report = await exportEnvironment({ root: env.root, lock, workingFolder: env.root, pathRoot: env.root, userHome: null, agents: [] });
        const matches = language?.toLowerCase() === "zh-hans-cn";
        assert.deepEqual(report.specLanguages, { [name]: matches ? "zh-Hans-CN" : "original" });
        assert.deepEqual(report.specs[0]?.choice, {
          language: report.specLanguages[name],
          ...(language && !matches ? { fallback: { requested: language, available: ["en", "zh-Hans-CN"] } } : {}),
        });
        assert.deepEqual(report.skills, publicSkills);
        assert.deepEqual(report.missing, []);
        assert.equal(report.specs[0]?.state, "placed");
        assert.deepEqual(readSpecPlacements(env.root, lock), report.specs);
        const inspection = inspectEnvironment(env.root);
        assert.deepEqual(inspection.specs, report.specs);
        assert.deepEqual(inspection.staleness, { stale: false });
        assert.deepEqual(inspection.packages.get(name), { source: lock.packages[name]!.source, version: "1.2.3", state: "installed" });
        assert.deepEqual(inspection.skills.get(join(env.root, ".claude", "skills")), publicSkills);
        const chosen = matches ? translated.replace(/\r\n/g, "\n") : original;
        assert.equal(readFileSync(join(env.root, "specs", "packages", "toolkit.md"), "utf8"),
          `<!-- Placed by Spex from ${name} 1.2.3; an edit makes this file yours. -->\n\n${chosen}`);
        const skills = join(env.root, ".spex", "skills");
        const rewritten = readFileSync(join(skills, "true", "SKILL.md"), "utf8");
        assert.equal(parse(rewritten.split("---")[1]!).name, "true", "an alias is a YAML string");
        assert.equal(rewritten.replace(/^name:.*$/m, "name: help"), nativeSkill, "only the entry's name changes");
        assert.equal(readFileSync(join(skills, "native", "SKILL.md"), "utf8"), plainSkill);
        for (const companion of ["SKILL.zh-Hans-CN.md", "i18n/zh-Hans-CN/SKILL.md"]) {
          assert.equal(readFileSync(join(skills, "true", companion), "utf8"), translatedSkill);
        }
        assert.equal(readFileSync(join(skills, "true", "references", "native.txt"), "utf8"), "Unchanged companion.\n");
        assert.equal(readFileSync(join(packageFolder(env, name), "skills", "help", "SKILL.md"), "utf8"), nativeSkill);
        assert.equal(existsSync(join(skills, "support")), false);
        assertLookups(env, lock);
        const launcher = readFileSync(join(env.root, ".claude", "skills", "run-first", "SKILL.md"), "utf8");
        assert.match(launcher, /Run the playbook `run-first`.*`first`.*acme\/toolkit.*1\.2\.3/);
        assert.equal(existsSync(join(env.root, ".agents", "skills", "run-first")), false);
      });
    }
    if (mode === "registry") assert.deepEqual(env.calls, []);
    else assert.ok(env.calls.some((call) => call.startsWith(mode === "path" ? "link:" : "prepare:")), "the host engine was exercised");
  });
}

test("environments-88: a global spec alias holds the chosen spec byte for byte", async () => {
  const env = environment("registry", false);
  const lock = await installEnvironment(env, "ZH-hANS-cn");
  const report = await exportEnvironment({ root: env.root, lock, workingFolder: null, pathRoot: env.root, userHome: env.home, agents: ["claude", "codex"] });
  assert.deepEqual(report.specLanguages, { [name]: "zh-Hans-CN" });
  assert.deepEqual(report.skills, [...publicSkills, "reference"].sort());
  for (const base of [join(env.root, ".spex", "skills"), join(env.home, ".claude", "skills"), join(env.home, ".agents", "skills")]) {
    assert.deepEqual(readFileSync(join(base, "reference", "toolkit.md")), Buffer.from(translated));
    const skill = readFileSync(join(base, "reference", "SKILL.md"), "utf8");
    assert.match(skill, /name: reference/);
    for (const expected of ["acme/toolkit", "1.2.3", "Multilingual toolkit"]) assert.ok(skill.includes(expected));
  }
  const inspection = inspectEnvironment(env.root, { workingFolder: null, userHome: env.home });
  assert.deepEqual(inspection.specs, []);
  assert.deepEqual(inspection.skills.get(join(env.home, ".agents", "skills")), ["native", "reference", "true"]);
  assert.equal(existsSync(join(env.root, "specs")), false);
});

test("environments-88: a missing live source supplies neither placements nor host locations", async () => {
  const env = environment("path");
  const lock = await installEnvironment(env);
  rmSync(packageFolder(env, name), { recursive: true });
  const report = await exportEnvironment({ root: env.root, lock, workingFolder: env.root, pathRoot: env.root, userHome: null, agents: [] });
  assert.deepEqual(report.missing, [name]);
  assert.deepEqual(inspectEnvironment(env.root).missingPaths, [name]);
  assert.deepEqual(report.skills, []);
  assert.deepEqual(report.specLanguages, {});
  assert.equal(moduleLocations(lock, env.root, env.root).size, 0);
  const applets = appletLocations(lock, env.root, env.root);
  assert.deepEqual([...applets.keys()], [peer]);
});

test("environments-87: host preparation checks the current inputs before preparing or linking any playbook", async () => {
  for (const mode of ["engine", "path"] as const) {
    const env = environment(mode);
    const lock = await installEnvironment(env);
    const prepare = () => prepareEnvironment({ root: env.root, lock, engine: env.engine!, pathRoot: env.root });
    env.calls.length = 0;
    await prepare();
    assert.ok(env.calls.some((call) => call.startsWith(mode === "engine" ? "prepare:" : "link:")));
    env.calls.length = 0;
    const requests = join(env.root, "spex.yaml");
    const original = readFileSync(requests, "utf8");
    writeFileSync(requests, original.replace("run-first", "stale"));
    await assert.rejects(prepare(), (error: unknown) => {
      assert.ok(error instanceof StaleLockError);
      assert.deepEqual(error.reasons, ["spex.yaml changed"]);
      assert.match(error.message, /resolve again/);
      return true;
    });
    writeFileSync(requests, "format: 1\npackages: {}\n");
    await assert.rejects(prepare(), /spex\.yaml.*review/);
    writeFileSync(requests, original);
    writeFileSync(join(env.root, "spex.lock"), "format: 1\n");
    await assert.rejects(prepare(), /spex\.lock.*format 1/);
    assert.deepEqual(env.calls, []);
  }
});

test("environments-87: project and global inspection reject incompatible inputs without changing the last placement", async () => {
  const env = environment("registry");
  const lock = await installEnvironment(env, "zh-Hans-CN");
  await exportEnvironment({ root: env.root, lock, workingFolder: env.root, userHome: null, agents: [] });
  const requests = join(env.root, "spex.yaml");
  const locked = join(env.root, "spex.lock");
  const originalRequests = readFileSync(requests, "utf8");
  const originalLock = readFileSync(locked, "utf8");
  const selected = parse(originalRequests);
  selected.packages[name].select = ["help"];
  const retained = [join(env.root, ".spex", "packages", INSTALL_RECORD), join(env.root, ".spex", "placed.json"),
    join(env.root, "specs", "packages", "toolkit.md"), join(env.root, ".agents", "skills", "true", "SKILL.md")];
  registry.script.clearRequests();
  for (const [file, value, cause] of [
    [requests, "format: 1\npackages: {}\n", /spex\.yaml.*review.*explicit update.*IDE/],
    [requests, stringify(selected), /select.*review main in meta\.yaml.*\/acme\/toolkit(?!\/).*remove select.*explicit update.*IDE/],
    [requests, "format: 99\n", /spex\.yaml.*99/],
    [locked, "format: 1\n", /spex\.lock.*format 1.*explicit update.*IDE/],
    [locked, "format: 99\n", /spex\.lock.*99/],
  ] as const) {
    writeFileSync(file, value);
    const snapshot = () => [requests, locked, ...retained].map((path) => [fileVersion(path), readFileSync(path)]);
    const before = snapshot();
    for (const workingFolder of [env.root, null]) assert.throws(() => inspectEnvironment(env.root, { workingFolder }), cause);
    assert.throws(() => moduleLocations(lock, env.root, env.root), cause);
    assert.throws(() => appletLocations(lock, env.root, env.root), cause);
    assert.deepEqual(snapshot(), before);
    writeFileSync(file, file === requests ? originalRequests : originalLock);
  }
  await writeLock(locked, { ...lock, packages: {} });
  assert.throws(() => readSpecPlacements(env.root, lock), VersionConflictError);
  assert.throws(() => moduleLocations(lock, env.root, env.root), VersionConflictError);
  await assert.rejects(exportEnvironment({ root: env.root, lock, workingFolder: env.root, userHome: null, agents: [] }), VersionConflictError);
  assert.deepEqual(registry.script.requests, []);
  const empty = join(scratch(), "absent");
  const state = inspectEnvironment(empty);
  assert.equal(state.requests, null);
  assert.equal(state.lock, null);
  assert.equal(existsSync(empty), false);
  const clone = scratch();
  writeFileSync(join(clone, "spex.yaml"), originalRequests);
  writeFileSync(join(clone, "spex.lock"), originalLock);
  assert.equal(inspectEnvironment(clone).packages.get(name)?.state, "not installed");
  assert.equal(existsSync(join(clone, ".spex")), false);
});

test("environments-64/84: only the matching install record and its whole regular inventory supply public entries", async () => {
  const env = environment("registry");
  const lock = await installEnvironment(env);
  const record = join(env.root, ".spex", "packages", INSTALL_RECORD);
  const original = readFileSync(record, "utf8");
  const folder = packageFolder(env, name);
  const hidden = () => {
    assert.equal(moduleLocations(lock, env.root, env.root).size, 0);
    assert.equal(appletLocations(lock, env.root, env.root).has(name), false);
    assert.deepEqual(readSpecPlacements(env.root, lock), []);
  };
  await exportEnvironment({ root: env.root, lock, workingFolder: env.root, userHome: null, agents: [] });
  for (const field of ["format", "main", "source", "files"]) {
    const changed = JSON.parse(original);
    if (field === "format") changed.format = 2;
    else delete changed.packages[name][field];
    writeFileSync(record, JSON.stringify(changed));
    assert.equal(inspectEnvironment(env.root).packages.get(name)?.state, "not installed");
    hidden();
  }
  writeFileSync(record, original);
  const injected = join(folder, "playbooks", "draft", "draft.registry.js");
  writeFileSync(injected, poison);
  assert.equal(moduleLocations(lock, env.root, env.root).get("read-source")?.present, false, "unlisted files cannot add an executable");
  const entry = join(folder, "applets", "page", "index.html");
  rmSync(entry);
  mkdirSync(entry);
  hidden();
  rmSync(entry, { recursive: true });
  if (process.platform !== "win32") {
    symlinkSync(join(packageFolder(env, peer), "applets", "page", "index.html"), entry);
    hidden();
    rmSync(entry);
  }
  writeFileSync(entry, releaseFiles["applets/page/index.html"]!);
  assertLookups(env, lock);
  rmSync(join(folder, "skills", "support", "SKILL.md"));
  assert.equal(inspectEnvironment(env.root).packages.get(name)?.state, "files missing");
  const placed = join(env.root, ".spex", "skills", "run-first", "SKILL.md");
  const before = readFileSync(placed);
  await assert.rejects(exportEnvironment({ root: env.root, lock, workingFolder: env.root, userHome: null, agents: [] }), VersionConflictError);
  assert.deepEqual(readFileSync(placed), before);
  hidden();
  assert.ok(appletLocations(lock, env.root, env.root).get(peer)?.has("applets/page"));
});

test("environments-64: stale aliases and changed live main paths cannot replace the last placement", async () => {
  const env = environment("path");
  const lock = await installEnvironment(env);
  const options = { root: env.root, lock, workingFolder: env.root, userHome: null, agents: [] };
  await exportEnvironment(options);
  const skill = join(env.root, ".spex", "skills", "true", "SKILL.md");
  const before = readFileSync(skill);
  const global = environment("registry", false);
  const globalLock = await installEnvironment(global);
  const own = { repository: global.root, locations: moduleLocations(globalLock, global.root, global.root) };
  assert.equal(launchModules(["run-first"], null, own).ok, true);
  for (const [file, from, to] of [
    [join(env.root, "spex.yaml"), "run-first", "wrong-alias"],
    [join(packageFolder(env, name), "meta.yaml"), "playbooks/first", "playbooks/helper"],
  ]) {
    const text = readFileSync(file, "utf8");
    writeFileSync(file, text.replace(from, to));
    const stale = inspectEnvironment(env.root).staleness;
    assert.ok(stale?.stale);
    const requiresResolution = (error: unknown) => {
      assert.ok(error instanceof StaleLockError);
      assert.deepEqual(error.reasons, stale.reasons);
      assert.match(error.message, /resolve again/);
      return true;
    };
    assert.throws(() => launchModules(["run-first"], {
      repository: env.root, locations: moduleLocations(lock, env.root, env.root),
    }, own), requiresResolution);
    assert.throws(() => appletLocations(lock, env.root, env.root), requiresResolution);
    await assert.rejects(exportEnvironment(options), requiresResolution);
    assert.deepEqual(readFileSync(skill), before);
    writeFileSync(file, text);
  }
});

test("environments-21: changed live identity or dependencies refuse installation before replacement", async () => {
  const env = environment("path");
  const lock = await installEnvironment(env);
  const file = join(packageFolder(env, peer), "meta.yaml");
  const original = parse(readFileSync(file, "utf8"));
  const record = join(env.root, ".spex", "packages", INSTALL_RECORD);
  const before = fileVersion(record);
  const lockFile = join(env.root, "spex.lock");
  const lockVersion = fileVersion(lockFile);
  for (const [change, reason] of [
    [{ name: "other" }, /it is now zeta\/other/],
    [{ dependencies: { [name]: "^1.2.3" } }, /the packages it needs/],
  ] as const) {
    writeFileSync(file, stringify({ ...original, ...change }));
    const report = await install({ root: env.root, lock, lockVersion, store: env.store, cache: env.cache,
      registry: client, git: gitSource(env.cache), pathRoot: env.root });
    assert.match(report.stale?.join(" ") ?? "", reason);
    assert.deepEqual(report.installed, []);
    assert.equal(report.unchanged, true);
    assert.deepEqual(fileVersion(record), before);
    assert.deepEqual(fileVersion(lockFile), lockVersion);
    assert.throws(() => moduleLocations(lock, env.root, env.root), reason);
    assert.throws(() => appletLocations(lock, env.root, env.root), reason);
  }
});
