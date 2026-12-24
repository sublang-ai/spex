// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse, stringify } from "yaml";

import { fileVersion, VersionConflictError } from "../files.js";
import { snapshot } from "../../testing/packed-cli.test.js";
import { makeRelease, startStandinRegistry, type StandinRegistry } from "../../testing/index.js";
import {
  appletLocations, ContentStore, exportEnvironment, gitSource, inspectEnvironment, install, INSTALL_RECORD,
  launchModules, moduleLocations, parseLock, parseRequests, PlacementReadError, prepareEnvironment, publishRelease, RegistryClient,
  readSpecPlacements, removeExports, resolve, StaleLockError, writeLock, type ExportReport, type InstallEngine, type Lock,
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

/** Each public playbook is named, none with a location to run. */
function assertNoModule(env: ReturnType<typeof environment>, lock: Lock): void {
  const modules = moduleLocations(lock, env.root, env.root);
  assert.deepEqual([...modules.keys()].sort(), ["fourth", "read-source", "run-first", "second", "third"]);
  assert.deepEqual(modules.get("run-first"), { package: name, version: "1.2.3", builtin: false, id: "first", present: false });
  assert.ok([...modules.values()].every(({ present }) => !present));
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
  assertNoModule(env, lock);
  const applets = appletLocations(lock, env.root, env.root);
  assert.deepEqual([...applets.keys()], [peer]);
});

test("environments-88: a playbook whose files are missing never launches the global environment's of the same name", async () => {
  const global = environment("registry", false);
  const own = { repository: global.root, locations: moduleLocations(await installEnvironment(global), global.root, global.root) };
  for (const mode of ["registry", "path"] as const) {
    const env = environment(mode);
    const lock = await installEnvironment(env);
    const project = () => ({ repository: env.root, locations: moduleLocations(lock, env.root, env.root) });
    assert.equal(launchModules(["run-first"], project(), own).ok, true);
    rmSync(mode === "path" ? packageFolder(env, name) : join(env.root, ".spex"), { recursive: true });
    assert.deepEqual(launchModules(["run-first"], project(), own), {
      ok: false, errors: [{ playbook: "run-first", repository: env.root, package: name, id: "first" }],
    }, `[environments-84] ${mode}`);
  }
  // One the project's lock does not provide still comes from the global environment.
  const other = { repository: scratch(), locations: new Map() };
  assert.equal(launchModules(["run-first"], other, own).ok, true);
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
    assertNoModule(env, lock);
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

/** A project's `spex.yaml`: a package in one of its folders and one from
 * the registry, or none. */
const requestsText = (packages: Record<string, unknown>): string => stringify({ format: 2, packages });
const selected = requestsText({ "acme/kit": { path: "local/kit" }, [peer]: { version: "^1.0.0" } });

/** Resolve, install and place what a project's `spex.yaml` requests. */
async function installProject(root: string, home: string): Promise<ExportReport> {
  const text = readFileSync(join(root, "spex.yaml"), "utf8");
  const git = gitSource(join(home, "cache"));
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: root, git });
  if (!result.ok) assert.fail(JSON.stringify(result.conflicts));
  const { lock } = result;
  const lockFile = join(root, "spex.lock");
  await writeLock(lockFile, lock, fileVersion(lockFile));
  await install({ root, lock, lockVersion: fileVersion(lockFile), store: new ContentStore(home), cache: join(home, "cache"), registry: client, git, pathRoot: root });
  return exportEnvironment({ root, lock, workingFolder: root, userHome: null, agents: [] });
}

/** A project after an install placed a skill, a playbook's skill and a
 * spec there, with every folder and file that install made or changed. */
async function placedProject(home: string): Promise<{ placed: string; folders: string[]; files: string[] }> {
  const placed = scratch();
  execFileSync("git", ["init", "--quiet", placed]);
  mkdirSync(join(placed, "specs"));
  await makeRelease(join(placed, "local", "kit"), {
    format: 3, org: "acme", name: "kit", version: "1.0.0", description: "A kit", license: "Apache-2.0", main: ["spec", "skills/help", "playbooks/draft", "applets/page"],
  }, {
    "spec/kit.md": original.replaceAll("toolkit", "kit"), "skills/help/SKILL.md": nativeSkill,
    "playbooks/draft/draft.md": "# Source only\n", "applets/page/index.html": "<!doctype html><title>kit</title>\n",
  });
  writeFileSync(join(placed, "spex.yaml"), selected);
  const before = snapshot(placed);
  await installProject(placed, home);
  const after = snapshot(placed);
  const touched = new Set<string>();
  for (const path of Object.keys(after).filter((path) => after[path] !== before[path])) {
    touched.add(path);
    for (let end = path.lastIndexOf("/", path.length - 2); end > 0; end = path.lastIndexOf("/", end - 1)) touched.add(path.slice(0, end + 1));
  }
  const paths = [...touched].sort();
  return { placed, folders: paths.filter((path) => path.endsWith("/")).map((path) => path.slice(0, -1)), files: paths.filter((path) => !path.endsWith("/")) };
}

/** Each way a later run meets what the first install placed, `held`
 * being the part of the project a link leads to. */
const later: Record<string, { change: (root: string, held: string) => void; run?: typeof installProject }> = {
  "a changed release": { change: (root) => {
    for (const file of ["skills/help/SKILL.md", "spec/kit.md"]) writeFileSync(join(root, "local", "kit", file), "\nChanged.\n", { flag: "a" });
  } },
  "nothing selected": { change: (root) => writeFileSync(join(root, "spex.yaml"), requestsText({})) },
  "nothing selected, by an earlier version's manifests": { change: (root, held) => {
    writeFileSync(join(root, "spex.yaml"), requestsText({}));
    const files = statSync(held).isFile() ? [held] : Object.keys(snapshot(held)).filter((path) => path.endsWith(".spex-exports.json")).map((path) => join(held, path));
    for (const file of files) writeFileSync(file, readFileSync(file, "utf8").replace('"format": 2', '"format": 1'));
  } },
  "nothing there yet": { change: (_root, held) => {
    if (statSync(held).isFile()) writeFileSync(held, "");
    else for (const name of readdirSync(held)) rmSync(join(held, name), { recursive: true });
  } },
  "no such place": { change: (_root, held) => rmSync(held, { recursive: true }) },
  "the placed skills removed": { change: () => {}, run: async (root) => { removeExports(root); return { outside: [], specs: [] } as unknown as ExportReport; } },
};

/** Every byte below a folder, and when each file and folder there last
 * changed, so one made and removed again shows too. */
const untouched = (dir: string): unknown => {
  const files = snapshot(dir);
  return [files, ["", ...Object.keys(files)].map((path) => [path, lstatSync(join(dir, path)).mtimeMs])];
};

test("environments-22: a Git file that leads to the exclude file and cannot be read fails a placement and a removal, which name it", async () => {
  const denies = process.platform !== "win32" && process.getuid?.() !== 0;
  for (const above of [false, true]) for (const file of denies ? ["commondir", ".git"] : ["commondir"]) {
    const env = environment("registry");
    const lock = await installEnvironment(env);
    const workingFolder = above ? join(env.root, "below") : env.root;
    mkdirSync(workingFolder, { recursive: true });
    const options = { root: env.root, lock, workingFolder, userHome: null, agents: [] };
    const dotGit = join(env.root, ".git");
    rmSync(dotGit, { recursive: true });
    writeFileSync(dotGit, "gitdir: linked\n");
    mkdirSync(join(env.root, "linked"));
    const common = join(env.root, "linked", "commondir");
    if (file === "commondir") mkdirSync(common);
    else chmodSync(dotGit, 0o000);
    const named = `${above ? "../" : ""}${file === "commondir" ? "linked/commondir" : ".git"}`;
    const fails = (error: unknown): boolean => error instanceof PlacementReadError && error.path === named;
    await assert.rejects(exportEnvironment(options), fails, `[environments-107] a placement names ${named}`);
    assert.throws(() => removeExports(workingFolder), fails, `[environments-107] a removal names ${named}`);
    if (file === "commondir") rmSync(common, { recursive: true });
    else chmodSync(dotGit, 0o644);
    await exportEnvironment(options);
    assert.match(readFileSync(join(env.root, "linked", "info", "exclude"), "utf8"), /\/\.claude\/skills\/native\/$/m, `[environments-107] ${named}: the placement succeeds once it reads`);
  }
});

test("environments-100: a link leading out of the project, in place of any folder or file an install touches, leaves everything there as it was", async (t) => {
  const home = scratch();
  const { placed, folders, files } = await placedProject(home);
  const agents = [".agents", ".agents/skills", ".claude", ".claude/skills"];
  const specs = ["specs", "specs/packages"];
  for (const folder of [...agents, ...specs, ".claude/skills/help", ".claude/skills/draft", ".spex", ".spex/packages", ".spex/packages/zeta", ".spex/skills"]) assert.ok(folders.includes(folder), `an install touches ${folder}`);
  for (const file of [".gitattributes", ".claude/skills/.spex-exports.json", ".spex/placed.json", "spex.lock", "specs/packages/kit.md"]) assert.ok(files.includes(file), `an install touches ${file}`);
  // Only a junction needs no privilege on Windows, and one leads to a folder.
  for (const path of [...folders, ...process.platform === "win32" ? [] : files]) {
    await t.test(path, async () => {
      for (const [what, { change, run = installProject }] of Object.entries(later)) {
        const at = scratch();
        const root = join(at, "project");
        const outside = join(at, "outside");
        const held = join(outside, "theirs", "held");
        cpSync(placed, root, { recursive: true });
        mkdirSync(join(outside, "theirs"), { recursive: true });
        renameSync(join(root, path), held);
        change(root, held);
        symlinkSync(held, join(root, path), "junction");
        const before = untouched(outside);
        let report: ExportReport | undefined;
        try { report = await run(root, home); }
        catch (error) { assert.ok(path === ".spex" || what === "no such place", `${what}: only a linked .spex or a broken link refuses the install: ${String(error)}`); }
        assert.deepEqual(untouched(outside), before, `[environments-99] ${what}: everything outside the project as it was`);
        if (!report || what !== "a changed release") continue;
        const left = agents.includes(path) || path === ".gitattributes" ? [path] : [];
        assert.deepEqual(report.outside, left, `[environments-92] ${what}: the link left alone reported`);
        const skills = path.startsWith(".claude") ? ".agents/skills" : ".claude/skills";
        assert.match(readFileSync(join(root, skills, "help", "SKILL.md"), "utf8"), /Changed\.\n$/, `${what}: the other agent folder gets the skill`);
        const spec = report.specs.find((entry) => entry.name === "acme/kit");
        if (specs.includes(path)) assert.deepEqual(spec?.blockedBy, { path, outside: true }, `[environments-92] ${what}: the link blocks the spec`);
        assert.deepEqual(readSpecPlacements(root, parseLock(readFileSync(join(root, "spex.lock"), "utf8"))), report.specs, "[environments-64] read alike");
        if (agents.includes(path)) {
          const folder = path.endsWith("/skills") ? path : `${path}/skills`;
          assert.deepEqual(inspectEnvironment(root).skills.get(join(root, folder)), [], "[environments-64] none read placed there");
        }
      }
    });
  }
});

test("environments-100: an agent folder that is a link to the project itself takes no skill", async () => {
  const home = scratch();
  const { placed } = await placedProject(home);
  const root = join(scratch(), "project");
  cpSync(placed, root, { recursive: true });
  rmSync(join(root, ".claude", "skills"), { recursive: true });
  symlinkSync(root, join(root, ".claude", "skills"), "junction");
  const beside = lstatSync(join(root, "..")).mtimeMs;
  const report = await installProject(root, home);
  assert.deepEqual(report.outside, [".claude/skills"]);
  assert.equal(existsSync(join(root, "help")), false, "[environments-99] no skill in the project's own folder");
  assert.equal(lstatSync(join(root, "..")).mtimeMs, beside, "[environments-99] nothing staged beside the project");
});

test("environments-100: a link leading to a folder inside the project is followed", async (t) => {
  const home = scratch();
  const { placed } = await placedProject(home);
  for (const [link, target] of [
    [".claude/skills", ".agents/skills"], [".agents/skills", ".claude/skills"], [".agents", ".claude"], [".claude", "shared/claude"],
    ["specs/packages", "docs/specs"], ["specs", "docs/specs"],
  ] as const) {
    await t.test(`${link} to ${target}`, async () => {
      const root = join(scratch(), "project");
      cpSync(placed, root, { recursive: true });
      if (existsSync(join(root, target))) rmSync(join(root, link), { recursive: true });
      else {
        mkdirSync(join(root, target, ".."), { recursive: true });
        renameSync(join(root, link), join(root, target));
      }
      symlinkSync(process.platform === "win32" ? join(root, target) : `${"../".repeat(link.split("/").length - 1)}${target}`, join(root, link), "junction");
      later["a changed release"]!.change(root, "");
      const report = await installProject(root, home);
      assert.deepEqual(report.outside, []);
      const copies = [".claude/skills/help/SKILL.md", ".agents/skills/help/SKILL.md", "specs/packages/kit.md"];
      for (const file of copies) assert.match(readFileSync(join(root, file), "utf8"), /Changed\.\n$/, `[environments-99] ${file} written again`);
      later["nothing selected"]!.change(root, "");
      await installProject(root, home);
      for (const file of copies) assert.equal(existsSync(join(root, file)), false, `[environments-99] ${file} removed`);
      assert.ok(lstatSync(join(root, link)).isSymbolicLink(), "the link stands");
    });
  }
});

test("environments-100: a user-level agent folder is placed in wherever the user's home links it", async () => {
  const env = environment("registry", false);
  const elsewhere = scratch();
  symlinkSync(elsewhere, join(env.home, ".claude"), "junction");
  const lock = await installEnvironment(env);
  const report = await exportEnvironment({ root: env.root, lock, workingFolder: null, pathRoot: env.root, userHome: env.home, agents: ["claude"] });
  assert.deepEqual(report.outside, []);
  assert.ok(existsSync(join(elsewhere, "skills", "native", "SKILL.md")), "[environments-99] the global skills placed through the user's own link");
});
