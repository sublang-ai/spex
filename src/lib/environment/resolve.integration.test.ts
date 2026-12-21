// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Resolution against the HTTP registry, live folders and immutable Git
// sources (environments-20, environments-86).

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Environment } from "../../commands/environment.js";
import { settle } from "../../commands/settle.js";
import { makeRelease, startStandinRegistry, type ReleaseFixture, type StandinRegistry } from "../../testing/index.js";
import { fileVersion } from "../files.js";
import { ContentStore, gitSource, inspectEnvironment, install, MissingDependencyError, packFiles, parseLock, parseRequests, publicEntries, publishRelease, RegistryClient, RegistryError, resolve, ResolveError, writeLock, type VersionResource } from "./index.js";

const scratches: string[] = [];
const scratch = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratches.push(dir);
  return dir;
};

const previousHome = process.env.SPEX_HOME;
let registry: StandinRegistry;
let client: RegistryClient;
let releases = "";

function manifestOf(name: string, main: string[], version = "1.0.0"): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return { format: 3, org, name: pkg, version, description: `The ${name} package`, license: "Apache-2.0", main };
}

const skillFiles = (id: string): Record<string, ReleaseFixture> => ({ [`skills/${id}/SKILL.md`]: `---\nname: ${id}\ndescription: The ${id} skill\n---\n\nDo ${id}.\n` });
const playbookFiles = (id: string): Record<string, ReleaseFixture> => ({ [`playbooks/${id}/${id}.md`]: `# ${id}\n\nRoles:\n\n- Worker\n` });
const specFiles = (pkg: string): Record<string, ReleaseFixture> => ({
  [`spec/${pkg}.md`]: `# ${pkg}: ${pkg}\n\n## Intent\n\nThe ${pkg}.\n\n## External Behavior\n\n### ${pkg}-1\n\nThe ${pkg} shall stand.\n\n## Verification\n\n### ${pkg}-2\n\nWhen read, the suite shall assert it stands [[${pkg}-1](#${pkg}-1)].\n`,
});

const FLOW = manifestOf("acme/flow", ["playbooks/make", "playbooks/check"]);
const FLOW_FILES = { ...specFiles("flow"), ...playbookFiles("make"), ...playbookFiles("check"), ...skillFiles("lint") };

async function publish(name: string, manifest: Record<string, unknown>, files: Record<string, ReleaseFixture>): Promise<void> {
  const dir = await makeRelease(join(releases, name.replace("/", "-")), manifest, files);
  await publishRelease(registry.publisher("acme"), dir);
}

before(async () => {
  process.env.SPEX_HOME = scratch("spex-resolve-home-");
  registry = await startStandinRegistry({ dir: scratch("spex-resolve-standin-") });
  client = new RegistryClient({ url: registry.url });
  releases = scratch("spex-resolve-releases-");
  await publish("acme/flow", FLOW, FLOW_FILES);
  const legacy = { format: 2, org: "acme", name: "flow", version: "1.9.0", artifacts: { old: { kind: "skill", language: "en" } } };
  registry.script.seed("acme/flow", "1.9.0", packFiles("flow", [
    { path: "meta.yaml", data: Buffer.from(JSON.stringify(legacy)), executable: false },
    { path: "skills/en/old/SKILL.md", data: Buffer.from("---\nname: old\n---\n"), executable: false },
  ]));
  for (const name of ["acme/style", "acme/other"]) await publish(name, manifestOf(name, ["skills/lint"]), skillFiles("lint"));
  await publish("acme/tips", manifestOf("acme/tips", ["skills/tip"]), { ...specFiles("tips"), ...skillFiles("tip") });
  await publish("acme/tools", manifestOf("acme/tools", ["spec"]), specFiles("tools"));
  await publish("acme/app", { ...manifestOf("acme/app", ["skills/lint"]), dependencies: { "acme/style": "^1.0.0" } }, skillFiles("lint"));
});

after(async () => {
  await registry.close();
  if (previousHome === undefined) delete process.env.SPEX_HOME;
  else process.env.SPEX_HOME = previousHome;
  for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

function resolved(packages: Record<string, unknown>, pathRoot = scratch("spex-resolve-root-"), confined = false, maxSteps?: number) {
  const text = JSON.stringify({ format: 2, packages });
  return resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot, confined, maxSteps, git: gitSource(join(pathRoot, "cache")) });
}

const range = { version: "^1.0.0" };

// Place the shared dependency both before and after its requirers in name order.
for (const [shared, width] of [["z", 6], ["a", 6], ["z", 8], ["a", 8]] as const) test(
  `environments-20: ${width} six-version parents sharing ${shared} resolve or retain every conflicting release`, async () => {
  const name = (id: string) => `acme/f26-${width}-${shared}-${id}`;
  const node = async (id: string, version: string, dependencies: Record<string, string> = {}) => {
    const skill = `f26-${width}-${shared}-${id}`;
    await publish(`${skill}-${version}`, { ...manifestOf(name(id), [`skills/${skill}`], version), dependencies }, skillFiles(skill));
  };
  await node(shared, "1.0.0");
  await node(shared, "2.0.0");
  const last = width === 8 ? "v" : "w";
  if (last === "v") await node("w", "1.0.0", { [name("v")]: "^1.0.0" });
  await node(last, "1.0.0", { [name(shared)]: "^2.0.0" });
  for (const prefix of ["n", "m"]) {
    for (let i = 1; i <= width; i++) {
      for (let minor = 0; minor <= 5; minor++) {
        await node(`${prefix}${i}`, `1.${minor}.0`, minor > 0 || prefix === "m" ? { [name(shared)]: "^1.0.0" } : {});
      }
    }
    await node(`${prefix}${prefix}`, "1.0.0", Object.fromEntries([
      ...Array.from({ length: width }, (_, i) => [name(`${prefix}${i + 1}`), "^1.0.0"]), [name("w"), "^1.0.0"],
    ]));
  }

  const root = scratch("spex-resolve-shared-");
  const env = new Environment(root);
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: {} });
  writeFileSync(env.requestsFile, text);
  await settle(env, "resolve");
  const previous = readFileSync(env.lockFile, "utf8");
  const requests = { [name("nn")]: range };
  await assert.rejects(resolved(requests, root, false, 1), { name: "ResolveError", kind: "bound" });
  assert.equal(readFileSync(env.lockFile, "utf8"), previous);
  assert.equal(readFileSync(env.requestsFile, "utf8"), text);
  const expected = Object.fromEntries([
    ...Array.from({ length: width }, (_, i) => [name(`n${i + 1}`), "1.0.0"]),
    [name("nn"), "1.0.0"], [name("w"), "1.0.0"], ...(last === "v" ? [[name("v"), "1.0.0"]] : []), [name(shared), "2.0.0"],
  ]);
  for (const maxSteps of [undefined, 256]) {
    const result = await resolved(requests, root, false, maxSteps);
    assert.ok(result.ok, JSON.stringify(result));
    assert.deepEqual(Object.fromEntries(Object.entries(result.lock.packages).map(([pkg, { source }]) =>
      [pkg, "version" in source ? source.version : null])), expected);
  }

  const requiring = new Set([
    ...Array.from({ length: width }, (_, i) => Array.from({ length: 6 }, (_, minor) =>
      `${name(`m${i + 1}`)}@1.${minor}.0 requires ^1.0.0`)).flat(),
    `${name(last)}@1.0.0 requires ^2.0.0`,
  ]);
  const result = await resolved({ [name("mm")]: range }, root, false, 256);
  if (result.ok) assert.fail("the incompatible ranges resolved");
  assert.ok(result.conflicts.every((conflict) => conflict.name === name(shared) && !conflict.versions && !conflict.incompatible));
  assert.deepEqual(new Set(result.conflicts.flatMap(({ requirements }) =>
    requirements.map(({ by, version, requirement }) => `${by}@${version} requires ${requirement}`))), requiring);

  // The CLI resolves without a limit. Its rejected add must leave the real
  // project intact and point to the requiring releases, even in an empty project.
  await assert.rejects(settle(env, "resolve", { prior: env.readRequests(), name: name("mm"), request: range, bare: true }), (error: Error) => {
    assert.ok(error.message.startsWith(`no version of ${name(shared)} meets all requirements when adding ${name("mm")} `), error.message);
    assert.ok(error.message.includes(`choose another release of ${name("mm")} or ask its publisher`));
    assert.doesNotMatch(error.message, /spex\.yaml|in time/);
    for (let i = 1; i <= width; i++) {
      const group = `${name(`m${i}`)} (1.5.0, 1.4.0, 1.3.0, 1.2.0, 1.1.0, 1.0.0) require ^1.0.0`;
      assert.equal(error.message.split(group).length, 2, group);
    }
    assert.equal(error.message.split(`${name(last)}@1.0.0 requires ^2.0.0`).length, 2);
    return true;
  });
  assert.equal(readFileSync(env.lockFile, "utf8"), previous);
  assert.equal(readFileSync(env.requestsFile, "utf8"), text);

  // None of these ranges can supply an exact pin. Ruling out the yank
  // must not enumerate all the parents' combinations.
  await node("first", "1.0.0");
  await node("first", "1.1.0");
  registry.script.yank(name("first"), "1.1.0");
  const unpinned = await resolved({
    [name("first")]: range,
    ...Object.fromEntries(Array.from({ length: width }, (_, i) => [name(`n${i + 1}`), range])),
  }, root, false, 256);
  if (!unpinned.ok) assert.fail(JSON.stringify(unpinned.conflicts));
  const chosen = unpinned.lock.packages[name("first")]!.source;
  assert.equal("version" in chosen && chosen.version, "1.0.0");
});

test("environments-20: conflict origins include both diamond branches and distinguish a bare add", async () => {
  const c = "acme/diamond-c";
  const top = "acme/diamond-top";
  const left = "acme/diamond-l";
  const right = "acme/diamond-r";
  const release = async (name: string, dependencies: Record<string, string>, version = "1.0.0") => {
    const id = name.split("/")[1]!;
    await publish(`${id}-${version}`, { ...manifestOf(name, [`skills/${id}`], version), dependencies }, skillFiles(id));
  };
  await release(c, {}, "1.1.5");
  await release(c, {}, "2.0.0");
  await release(left, { [c]: "^1.1.0" });
  await release(right, { [c]: "~1.1.0" });
  await release(top, { [left]: "^1.0.0", [right]: "^1.0.0" });
  const env = new Environment(scratch("spex-diamond-"));
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: { [top]: range } });
  writeFileSync(env.requestsFile, text);
  await settle(env, "resolve");
  const previous = readFileSync(env.lockFile, "utf8");
  for (const bare of [false, true]) {
    const request = { version: bare ? "^2.0.0" : "2.0.0" };
    const result = await resolved({ [top]: range, [c]: request });
    assert.ok(!result.ok);
    const needs = result.conflicts.flatMap((conflict) => conflict.requirements);
    for (const [by, requirement] of [[left, "^1.1.0"], [right, "~1.1.0"]]) {
      const need = needs.find((entry) => entry.by === by && entry.version === "1.0.0" && entry.requirement === requirement);
      assert.deepEqual(need?.via, [{ name: top, version: "1.0.0" }], by);
    }
    await assert.rejects(settle(env, "resolve", { prior: env.readRequests(), name: c, request, bare }), (error: Error) => {
      for (const detail of [top, `${left}@1.0.0 requires ^1.1.0`, `${right}@1.0.0 requires ~1.1.0`,
        bare ? "spex add inferred ^2.0.0" : "spex add requests 2.0.0"]) assert.ok(error.message.includes(detail), error.message);
      return true;
    });
    assert.equal(readFileSync(env.lockFile, "utf8"), previous);
    assert.equal(readFileSync(env.requestsFile, "utf8"), text);
  }
  await settle(env, "resolve", { prior: env.readRequests(), name: c, request: { version: "1.1.5" } });
  await release("acme/diamond-missing", { "acme/absent-leaf": "^1.0.0" });
  await release("acme/diamond-root", { "acme/diamond-missing": "^1.0.0" });
  await assert.rejects(resolved({ "acme/diamond-root": range }), (error) => {
    assert.ok(error instanceof MissingDependencyError && error.packageName === "acme/absent-leaf");
    assert.deepEqual(error.requiredBy, [{
      by: "acme/diamond-missing", version: "1.0.0", requirement: "^1.0.0",
      via: [{ name: "acme/diamond-root", version: "1.0.0" }],
    }]);
    return true;
  });
  // The left branch fails before the other direct request is visited.
  // Its own dependency still has a direct requirer if access is denied.
  const route = "/api/v1/packages/acme/absent-leaf";
  registry.script.answer(route, { status: 403, body: { error: { code: "forbidden", message: "Private dependency" } } });
  try {
    await assert.rejects(resolved({ [c]: { version: "2.0.0" }, [left]: range, "acme/diamond-missing": range }), (error) => {
      assert.ok(error instanceof MissingDependencyError && error.kind === "forbidden");
      assert.deepEqual(error.requiredBy, [{ by: "acme/diamond-missing", version: "1.0.0", requirement: "^1.0.0" }]);
      return true;
    });
  } finally { registry.script.answer(route, null); }
});

test("environments-20: a later exact dependency admits a yanked release already required by a range", async () => {
  const target = "acme/yank-admission-a";
  const parent = "acme/yank-admission-z";
  const root = "acme/yank-admission-root";
  for (const [name, dependencies] of [
    [target, {}], [parent, { [target]: "1.0.0" }], [root, { [target]: "^1.0.0", [parent]: "^1.0.0" }],
  ] as const) {
    const skill = name.split("/")[1]!;
    await publish(name, { ...manifestOf(name, [`skills/${skill}`]), dependencies }, skillFiles(skill));
  }
  registry.script.yank(target, "1.0.0");
  const result = await resolved({ [root]: range });
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal("version" in result.lock.packages[target]!.source && result.lock.packages[target]!.source.version, "1.0.0");
  assert.deepEqual(result.lock.packages[target]!.requiredBy, [root, parent].sort());
});

test("environments-20: an exact pin closing a cycle admits the highest yanked choice", async () => {
  const a = "acme/pin-cycle-a", b = "acme/pin-cycle-b";
  for (const [name, version, dependencies] of [
    [a, "1.0.0", {}], [a, "1.1.0", { [b]: "^1.0.0" }], [b, "1.0.0", { [a]: "1.1.0" }],
  ] as const) {
    const id = name.split("/")[1]!;
    await publish(`${id}-${version}`, { ...manifestOf(name, [`skills/${id}`], version), dependencies }, skillFiles(id));
  }
  registry.script.yank(a, "1.1.0");
  const result = await resolved({ [a]: range });
  if (!result.ok) assert.fail(JSON.stringify(result.conflicts));
  const chosen = result.lock.packages[a]!.source;
  assert.equal("version" in chosen && chosen.version, "1.1.0");
  assert.deepEqual(result.lock.packages[a]!.requiredBy, [b]);
});

test("environments-20: long searches yield even when every index is cached", async () => {
  const name = "acme/yield";
  for (let minor = 0; minor < 130; minor++) {
    const version = `1.${minor}.0`;
    const manifest = { ...manifestOf(name, ["skills/yield"], version), dependencies: { "acme/style": "^2.0.0" } };
    registry.script.seed(name, version, packFiles("yield", [
      { path: "meta.yaml", data: Buffer.from(JSON.stringify(manifest)), executable: false },
      { path: "skills/yield/SKILL.md", data: Buffer.from("---\nname: yield\n---\n"), executable: false },
    ]));
  }
  const indexes = new Map(await Promise.all([name, "acme/style"].map(async (pkg) => [pkg, await client.index(pkg)] as const)));
  const cached = new RegistryClient({ url: registry.url });
  cached.index = async (pkg) => indexes.get(pkg)!;
  let yielded = false;
  setImmediate(() => { yielded = true; });
  const result = await resolve({ requests: parseRequests(JSON.stringify({ format: 2, packages: { [name]: range, "acme/style": range } })),
    registry: cached, pathRoot: null, git: gitSource(scratch("spex-yield-")) });
  assert.ok(!result.ok && result.conflicts[0]?.name === "acme/style");
  assert.ok(yielded);
});

test("environments-20: support stays in the locked inventory without reserving a name", async () => {
  const result = await resolved({ "acme/flow": range, "acme/style": range, "acme/tips": range });
  if (!result.ok) assert.fail(JSON.stringify(result.conflicts));
  const packages = result.lock.packages;
  assert.deepEqual(packages["acme/flow"]!.main, FLOW.main);
  assert.deepEqual(packages["acme/flow"]!.files.map((file) => file.path), ["meta.yaml", ...Object.keys(FLOW_FILES)].sort());
  assert.deepEqual(packages["acme/tips"]!.main, ["skills/tip"]);
  const clash = await resolved({ "acme/app": range });
  assert.deepEqual(clash, { ok: false, conflicts: [{ name: "lint", placement: { kind: "collision" }, requirements: [
    { by: "acme/app", requirement: "skills/lint" }, { by: "acme/style", requirement: "skills/lint" },
  ] }] });
  const root = scratch("spex-resolve-path-");
  await makeRelease(join(root, "style"), manifestOf("acme/style", ["skills/lint"]), skillFiles("lint"));
  const fixed = await resolved({ "acme/app": range, "acme/style": { path: "style", alias: { "skills/lint": "check-style" } } }, root);
  if (!fixed.ok) assert.fail(JSON.stringify(fixed.conflicts));
  assert.deepEqual(fixed.lock.packages["acme/style"], {
    source: { path: "style", version: "1.0.0", dependencies: {} }, main: ["skills/lint"], files: [], requiredBy: ["acme/app"],
  });
});

test("environments-20: path aliases bind the winning release, including global spec skills and launchers", async () => {
  const root = scratch("spex-resolve-alias-");
  await publish("acme/changing", manifestOf("acme/changing", ["skills/lint"]), skillFiles("lint"));
  await publish("acme/changing-new", manifestOf("acme/changing", ["skills/fix"], "1.1.0"), skillFiles("fix"));
  for (const [name, path] of [["acme/flow", "skills/lint"], ["acme/flow", "skills/absent"], ["acme/changing", "skills/lint"]] as const) {
    const result = await resolved({ [name]: { ...range, alias: { [path]: "alias" } } });
    const targets = name === "acme/flow" ? FLOW.main : ["skills/fix"];
    assert.deepEqual(result, { ok: false, conflicts: [{
      name, placement: { kind: "alias", path, targets },
      requirements: [{ by: "spex.yaml", requirement: `alias for non-public entry ${path}` }],
    }] }, "[environments-6] alias choices come from the selected release");
  }
  const aliased = { "acme/tools": { ...range, alias: { spec: "run" } }, "acme/flow": { ...range, alias: { "playbooks/make": "run" } } };
  assert.equal((await resolved(aliased, root)).ok, true, "a project spec reserves no skill name");
  const global = await resolved(aliased, root, true);
  assert.deepEqual(global, { ok: false, conflicts: [{ name: "run", placement: { kind: "collision" }, requirements: [
    { by: "acme/flow", requirement: "playbooks/make" }, { by: "acme/tools", requirement: "spec" },
  ] }] });
  assert.equal(publicEntries("acme/tools", ["spec"])[0]!.exportedName, "acme-tools");
  assert.equal(publicEntries(`${"a".repeat(63)}/tools`, ["spec"])[0]!.exportedName, "tools");
});

test("environments-86: skip a legacy release before interpreting its fields, explain incompatible matches", async () => {
  registry.script.clearRequests();
  const result = await resolved({ "acme/flow": range });
  assert.ok(result.ok && result.lock.packages["acme/flow"]!.main.includes("playbooks/make"));
  for (const version of ["1.9.0", "^1.8.0", "~1.9.0"]) {
    await assert.rejects(resolved({ "acme/flow": { version } }), /acme\/flow.*format 2.*compatible format 3/);
  }
  assert.ok(registry.script.requests.every((path) => !path.includes("/1.9.0")));
});

test("environments-86: a discarded format-only branch does not hide another branch's version conflict", async () => {
  for (const [version, dependency] of [["1.1.0", "^1.8.0"], ["1.0.0", "^1.0.0"]] as const) {
    await publish(`branch-${version}`, {
      ...manifestOf("acme/branch", ["playbooks/branch"], version),
      dependencies: { "acme/flow": dependency, ...(version === "1.0.0" ? { "acme/style": "^2.0.0" } : {}) },
    }, playbookFiles("branch"));
  }
  const root = scratch("spex-resolve-branches-");
  const previous = "format: 1\npackages: {}\n";
  writeFileSync(join(root, "spex.lock"), previous);
  const result = await resolved({ "acme/branch": range }, root);
  assert.deepEqual(result, { ok: false, conflicts: [
    { name: "acme/flow", requirements: [{ by: "acme/branch", version: "1.1.0", requirement: "^1.8.0" }],
      incompatible: [{ version: "1.9.0", format: 2 }] },
    { name: "acme/style", requirements: [{ by: "acme/branch", version: "1.0.0", requirement: "^2.0.0" }],
      versions: [{ version: "1.0.0", yanked: false, suppressed: false }] },
  ] });
  assert.equal(readFileSync(join(root, "spex.lock"), "utf8"), previous);
});

test("environments-86: a skipped candidate cannot hide a later format-only dependency", async () => {
  await publish("a", { ...manifestOf("acme/a", ["skills/a"]), dependencies: { "acme/flow": "^1.8.0" } }, skillFiles("a"));
  await publish("z-new", { ...manifestOf("acme/z", ["skills/z"], "1.1.0"), dependencies: { "acme/a": "^2.0.0" } }, skillFiles("z"));
  await publish("z", manifestOf("acme/z", ["skills/z"]), skillFiles("z"));
  assert.deepEqual(await resolved({ "acme/a": range, "acme/z": range }), { ok: false, conflicts: [
    { name: "acme/a", requirements: [{ by: "spex.yaml", requirement: "^1.0.0" }, { by: "acme/z", version: "1.1.0", requirement: "^2.0.0" }] },
    { name: "acme/flow", requirements: [{ by: "acme/a", version: "1.0.0", requirement: "^1.8.0" }],
      incompatible: [{ version: "1.9.0", format: 2 }] },
  ] });
  // Reverse the alternatives. The format mismatch is independent of y,
  // but the untried release still contradicts the selected version of a.
  await publish("y-new", manifestOf("acme/y", ["skills/y"], "1.1.0"), skillFiles("y"));
  await publish("y", { ...manifestOf("acme/y", ["skills/y"]), dependencies: { "acme/a": "^2.0.0" } }, skillFiles("y"));
  assert.deepEqual(await resolved({ "acme/a": range, "acme/y": range }), { ok: false, conflicts: [
    { name: "acme/flow", requirements: [{ by: "acme/a", version: "1.0.0", requirement: "^1.8.0" }],
      incompatible: [{ version: "1.9.0", format: 2 }] },
    { name: "acme/a", requirements: [{ by: "spex.yaml", requirement: "^1.0.0" }, { by: "acme/y", version: "1.0.0", requirement: "^2.0.0" }] },
  ] });
});

function commitFixture(repo: string) {
  const git = (...args: string[]) => execFileSync("git", [
    "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "user.name=Spex",
    "-c", "user.email=spex@example.invalid", "-C", repo, ...args,
  ], { encoding: "utf8" }).trim();
  git("init", "--quiet", "--initial-branch=main");
  git("add", "--force", ".");
  git("commit", "--quiet", "-m", "Fixture");
  return git;
}

test("environments-20: Git resolution excludes dependency folders, .DS_Store and Git metadata from its inventory", async () => {
  const root = scratch("spex-resolve-git-");
  const repo = join(root, "repo");
  await makeRelease(repo, manifestOf("acme/git-flow", ["playbooks/make"]), {
    ...playbookFiles("make"),
    ".DS_Store": "root desktop metadata\n", "playbooks/make/.DS_Store": "nested metadata\n",
    "node_modules/engine/index.js": "root dependency\n",
    "playbooks/make/node_modules/engine/index.js": "nested dependency\n",
  });
  const git = commitFixture(repo);
  const tracked = git("ls-tree", "-r", "--name-only", "HEAD").split("\n");
  assert.ok(tracked.includes(".DS_Store") && tracked.includes("playbooks/make/.DS_Store"));
  const commit = git("rev-parse", "HEAD");
  const source = gitSource(join(root, "cache"));
  const text = JSON.stringify({ format: 2, packages: { "acme/git-flow": { git: repo, rev: "main" } } });
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: root,
    git: { async fetch(...args) {
      const tree = await source.fetch(...args);
      // GitSource adapters may return checkouts with their own metadata.
      for (const path of [".git", "playbooks/make/.git"]) {
        mkdirSync(join(tree.dir, path), { recursive: true });
        writeFileSync(join(tree.dir, path, "config"), "incidental Git metadata\n");
      }
      return tree;
    } },
  });
  assert.ok(result.ok);
  assert.deepEqual(result.lock.packages["acme/git-flow"]!.source, { git: repo, commit });
  assert.deepEqual(result.lock.packages["acme/git-flow"]!.files.map(({ path }) => path), ["meta.yaml", "playbooks/make/make.md"]);
});

test("environments-19: Git capture refuses links even at excluded names", async (t) => {
  const root = scratch("spex-resolve-git-link-");
  const repo = join(root, "repo");
  await makeRelease(repo, manifestOf("acme/git-flow", ["playbooks/make"]), playbookFiles("make"));
  const links = ["playbooks/make/link", "node_modules", ".DS_Store", "playbooks/make/.slc"];
  try {
    for (const path of links) symlinkSync("meta.yaml", join(repo, path));
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) {
      t.skip("symlink creation unavailable");
      return;
    }
    throw error;
  }
  const git = commitFixture(repo);
  for (const path of links) assert.match(git("ls-tree", "-r", "HEAD", "--", path), /^120000 blob /);
  await assert.rejects(resolved({ "acme/git-flow": { git: repo, rev: "main" } }, root), (error: unknown) => {
    assert.ok(error instanceof ResolveError);
    assert.equal(error.kind, "not_a_package");
    assert.equal(error.packageName, "acme/git-flow");
    assert.equal(error.detail.git, repo);
    assert.equal(error.detail.rev, "main");
    for (const path of links) assert.ok(error.detail.issues?.includes(`${path}: is a link`), error.message);
    return true;
  });
});

test("environments-86: disagreement between index, chosen version and verified manifest stops resolution", async () => {
  const root = scratch("spex-resolve-verify-");
  const lock = join(root, "spex.lock");
  const previous = "format: 1\npackages: {}\n";
  writeFileSync(lock, previous);
  writeFileSync(join(root, "spex.yaml"), JSON.stringify({ format: 2, registry: registry.url, packages: { "acme/other": range } }));
  const env = new Environment(root);
  const name = "acme/other";
  const route = "/api/v1/packages/acme/other/1.0.0";
  const version = await client.version(name, "1.0.0");
  const files = version.files!;
  const checksum = "0".repeat(64);
  const changes: Partial<VersionResource>[] = [
    { dependencies: { "acme/flow": "^1.0.0" } }, { checksum, dist: { ...version.dist!, sha256: checksum } },
    { yanked: true }, { files: files.map((file) => file.path === "meta.yaml" ? { ...file, sha256: checksum } : file) },
    { files: files.filter((file) => file.path === "meta.yaml") }, { files: [...files, files[0]!] },
  ];
  for (const change of changes) {
    registry.script.answer(route, { status: 200, body: { ...version, ...change } });
    await assert.rejects(settle(env, "resolve"), /invalid response from .*\(HTTP 200\) — check the registry and Spex versions/);
    assert.equal(readFileSync(lock, "utf8"), previous);
  }
  registry.script.clearRequests();
  const { files: _files, dist: _dist, ...metadata } = version;
  registry.script.answer(route, { status: 200, body: { ...metadata, suppressed: true, suppress_reason: "withdrawn" } });
  await assert.rejects(resolved({ [name]: range }, root), /acme\/other 1\.0\.0.*suppressed/);
  assert.deepEqual(registry.script.requests, ["GET /api/v1/packages/acme/other", "GET " + route]);
  registry.script.answer(route, null);
});

test("environments-87: only an explicit successful update replaces a legacy lock, without selecting for the reader", async () => {
  const root = scratch("spex-resolve-update-");
  const env = new Environment(root);
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: { "acme/flow": range } });
  const previous = "format: 1\npackages: {}\n";
  writeFileSync(env.lockFile, previous);
  registry.script.clearRequests();
  for (const input of [text.replace('"format":2', '"format":1'), text.replace('"version"', '"select":[],"version"')]) {
    writeFileSync(env.requestsFile, input);
    await assert.rejects(settle(env, "resolve"), (error: Error) => {
      assert.match(error.message, /acme\/flow: review main in meta\.yaml.*format 3/);
      assert.ok(error.message.includes(`${registry.url}/acme/flow\n`));
      assert.doesNotMatch(error.message, /<version>|candidate|alias|spex migrate/);
      assert.equal(error.message.includes("remove select"), input.includes('"select"'));
      assert.equal(error.message.includes("format: 2"), !input.includes('"select"'));
      return true;
    });
    assert.equal(readFileSync(env.requestsFile, "utf8"), input);
  }
  writeFileSync(env.requestsFile, text);
  await assert.rejects(settle(env, "install"), /spex.lock.*format 1/);
  assert.deepEqual(registry.script.requests, []);
  assert.equal(readFileSync(env.lockFile, "utf8"), previous);
  writeFileSync(env.lockFile, "format: 91\n");
  await assert.rejects(settle(env, "resolve"), /spex.lock is from a newer Spex — update Spex/);
  assert.equal(readFileSync(env.lockFile, "utf8"), "format: 91\n");
  writeFileSync(env.lockFile, previous);
  writeFileSync(env.requestsFile, text.replace("^1.0.0", "1.9.0"));
  await assert.rejects(settle(env, "resolve"), /acme\/flow: incompatible releases 1\.9\.0 \(format 2\) — choose a published format 3 release/);
  assert.equal(readFileSync(env.lockFile, "utf8"), previous);
  writeFileSync(env.requestsFile, text);
  const result = await settle(env, "resolve");
  assert.ok(result?.lockWritten);
  const lock = readFileSync(env.lockFile, "utf8");
  assert.equal(parseLock(lock).format, 2);
  assert.deepEqual(result.lock.packages["acme/flow"]!.main, FLOW.main);
  registry.script.clearRequests();
  assert.equal((await settle(env, "install"))?.resolved, false);
  assert.equal(readFileSync(env.lockFile, "utf8"), lock);
  assert.deepEqual(registry.script.requests, []);
});

test("environments-20: a resolution overtaken during a manifest read preserves both current files", async () => {
  const env = new Environment(scratch("spex-resolve-overtaken-"));
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: { "acme/tools": range } });
  const previous = "format: 1\npackages: {}\n";
  for (const file of [env.requestsFile, env.lockFile]) {
    writeFileSync(env.requestsFile, text);
    writeFileSync(env.lockFile, previous);
    const hold = registry.script.holdDownload();
    const pending = settle(env, "resolve");
    try {
      const path = await Promise.race([hold.reached, pending.then(() => "unexpected completion")]);
      assert.equal(path, "/acme/tools/1.0.0/meta.yaml");
      writeFileSync(file, "another writer");
    } finally { hold.release(); }
    await assert.rejects(pending, /changed meanwhile/);
    assert.equal(readFileSync(env.requestsFile, "utf8"), file === env.requestsFile ? "another writer" : text);
    assert.equal(readFileSync(env.lockFile, "utf8"), file === env.lockFile ? "another writer" : previous);
  }
});

test("environments-20: inspection and resolution retain each invalid folder issue", async () => {
  const root = scratch("spex-invalid-folder-");
  const folder = join(root, "live");
  const requests = { "acme/live": { path: "live" } };
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: requests });
  writeFileSync(join(root, "spex.yaml"), text);
  await makeRelease(folder, manifestOf("acme/live", ["skills/live"]), skillFiles("live"));
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client,
    pathRoot: root, git: gitSource(join(root, "cache")) });
  assert.ok(result.ok);
  const lock = await writeLock(join(root, "spex.lock"), result.lock);
  writeFileSync(join(folder, "meta.yaml"), JSON.stringify({ ...manifestOf("acme/live", ["skills/live"]), version: undefined, extra: true }));
  const { staleness } = inspectEnvironment(root);
  assert.ok(staleness?.stale);
  const problem = staleness.folderIssues?.[0];
  assert.equal(problem?.path, "live");
  assert.deepEqual(problem.issues.map(({ rule }) => rule), ["version", "field"]);
  assert.match(staleness.reasons[0], /missing version.*unknown field/);
  await assert.rejects(resolved(requests, root), (error: unknown) => {
    assert.ok(error instanceof ResolveError);
    assert.deepEqual(error.detail.releaseIssues, problem.issues);
    assert.match(error.detail.issues!, /missing version.*unknown field/);
    return true;
  });
  assert.equal(readFileSync(join(root, "spex.lock"), "utf8"), lock);
});

test("environments-21: removing a live public entry with unchanged main leaves the current installation and lock intact", async () => {
  const root = scratch("spex-live-removed-entry-");
  const folder = join(root, "live");
  await makeRelease(folder, manifestOf("acme/live", ["skills/live"]), skillFiles("live"));
  const manifest = readFileSync(join(folder, "meta.yaml"), "utf8");
  const text = JSON.stringify({ format: 2, registry: registry.url, packages: {
    "acme/live": { path: "live" }, "acme/style": range,
  } });
  writeFileSync(join(root, "spex.yaml"), text);
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client,
    pathRoot: root, git: gitSource(join(root, "cache")) });
  assert.ok(result.ok);
  const lockFile = join(root, "spex.lock");
  const lockText = await writeLock(lockFile, result.lock);
  const options = { root, lock: result.lock, lockVersion: fileVersion(lockFile), pathRoot: root,
    store: new ContentStore(join(root, "home")), cache: join(root, "cache"), registry: client,
    git: gitSource(join(root, "cache")) };
  const first = await install(options);
  assert.deepEqual(first.installed, ["acme/style"]);
  const installedSkill = join(root, ".spex", "packages", "acme", "style", "skills", "lint", "SKILL.md");
  writeFileSync(installedSkill, "last installation stays\n");
  rmSync(join(folder, "skills", "live"), { recursive: true });
  assert.equal(readFileSync(join(folder, "meta.yaml"), "utf8"), manifest);
  assert.deepEqual(result.lock.packages["acme/live"]!.main, ["skills/live"]);
  registry.script.clearRequests();
  const report = await install(options);
  assert.deepEqual(report.installed, []);
  assert.equal(report.unchanged, true);
  assert.deepEqual(report.missingPaths, [], "the live package folder remains present");
  assert.ok(report.stale?.some((reason) => reason.includes("acme/live") && reason.includes("main entry skills/live is absent")), JSON.stringify(report));
  assert.equal(readFileSync(installedSkill, "utf8"), "last installation stays\n");
  assert.equal(readFileSync(lockFile, "utf8"), lockText);
  assert.equal(readFileSync(join(root, "spex.yaml"), "utf8"), text);
  assert.deepEqual(registry.script.requests, []);
});

test("environments-20: an individually missing direct version keeps its cause in either request order", async () => {
  const name = "acme/middle-missing-order";
  for (const version of ["1.0.0", "1.3.1", "2.0.0"]) {
    await publish(`middle-${version}`, manifestOf(name, ["skills/middle-order"], version), skillFiles("middle-order"));
  }
  for (const parent of ["acme/a-missing-order", "acme/z-missing-order"]) {
    await publish(parent, { ...manifestOf(parent, ["skills/parent-order"]), dependencies: { [name]: "^1.0.0" } }, skillFiles("parent-order"));
    const result = await resolved({ [parent]: range, [name]: { version: "9.9.9" } });
    assert.equal(result.ok, false);
    if (result.ok) assert.fail("missing direct version resolved");
    const conflict = result.conflicts.find((entry) => entry.name === name)!;
    assert.deepEqual(conflict.unmatched ?? conflict.requirements[0], { by: "spex.yaml", requirement: "9.9.9" });
    assert.deepEqual(conflict.versions?.map(({ version }) => version).sort(), ["1.0.0", "1.3.1", "2.0.0"]);
    if (parent.startsWith("acme/a")) assert.ok(conflict.requirements.some(({ by }) => by === parent), "the assigned parent's requirement is retained");
    const corrected = await resolved({ [parent]: range, [name]: { version: "1.3.1" } });
    assert.ok(corrected.ok);
    assert.equal("version" in corrected.lock.packages[name]!.source && corrected.lock.packages[name]!.source.version, "1.3.1");
    const incompatible = await resolved({ [parent]: range, [name]: { version: "2.0.0" } });
    assert.ok(!incompatible.ok && incompatible.conflicts.every((entry) => !entry.versions), "individually available but conflicting versions remain real conflicts");
  }
});

test("environments-20: a dependency index 404 reports the skipped release once and only after a successful fallback", async () => {
  const name = "acme/fallback";
  const dependency = "acme/unlisted";
  const route = `/api/v1/packages/${dependency}`;
  const packages = { [name]: range };
  const need = { by: name, version: "1.1.0", requirement: "~2.0.0" };
  await publish("fallback-old", manifestOf(name, ["skills/fallback"]), skillFiles("fallback"));
  await publish("fallback-new", {
    ...manifestOf(name, ["skills/fallback"], need.version), dependencies: { [dependency]: need.requirement },
  }, skillFiles("fallback"));
  // Both versions of an unrelated request revisit the same failing branch.
  for (const version of ["1.0.0", "1.1.0"]) {
    await publish(`other-${version}`, manifestOf("acme/spare", ["skills/spare"], version), skillFiles("spare"));
  }
  for (const requests of [packages, { ...packages, "acme/spare": range }]) {
    const result = await resolved(requests);
    assert.ok(result.ok);
    const source = result.lock.packages[name]!.source;
    assert.ok("version" in source && source.version === "1.0.0");
    assert.equal(result.skipped?.length, 1);
    const { answer, ...skipped } = result.skipped![0]!;
    assert.deepEqual(skipped, { name, version: need.version, dependency, requirement: need.requirement });
    assert.ok(answer instanceof RegistryError && answer.status === 404 && answer.code === "not_found");
    assert.equal(answer.packageName, dependency);
    assert.equal(answer.registry, registry.url);
  }
  await assert.rejects(resolved({ [name]: { version: need.version } }), (error) => {
    assert.ok(error instanceof MissingDependencyError && error.status === 404);
    assert.deepEqual(error.requiredBy, [need]);
    return true;
  });

  const root = scratch("spex-resolve-index-");
  const env = new Environment(root);
  const text = JSON.stringify({ format: 2, registry: registry.url, packages });
  writeFileSync(env.requestsFile, text);
  await settle(env, "resolve");
  const previous = readFileSync(env.lockFile, "utf8");
  for (const [path, status, code] of [
    [route, 403, "forbidden"], [route, 403, "reauth_required"], [route, 502, "provider_unavailable"],
    [route, 410, "suppressed"], [`/api/v1/packages/${name}`, 404, "not_found"],
    [`/api/v1/packages/${name}/1.0.0`, 404, "not_found"],
  ] as const) {
    registry.script.answer(path, { status, body: { error: { code, message: "Refused" } } });
    try {
      await assert.rejects(resolved(packages), (error) => {
        assert.ok(error instanceof RegistryError && error.status === status && error.code === code);
        if (code === "forbidden") {
          assert.ok(error instanceof MissingDependencyError);
          assert.deepEqual(error.requiredBy, [need]);
        }
        return true;
      });
      await assert.rejects(settle(env, "resolve"), { name: "Refusal" });
      assert.equal(readFileSync(env.lockFile, "utf8"), previous);
      assert.equal(readFileSync(env.requestsFile, "utf8"), text);
    } finally { registry.script.answer(path, null); }
  }
});

test("environments-20: fallback reports the eligible higher parent of an unavailable indirect dependency", async () => {
  const x = "acme/fallback-x", b = "acme/fallback-b", dependency = "acme/fallback-missing";
  for (const [name, version, dependencies] of [
    [x, "1.2.0", { [b]: "^2.0.0" }], [x, "1.1.0", { [b]: "^1.0.0" }],
    [b, "2.0.0", { [dependency]: "~1.0.0" }], [b, "1.0.0", {}],
  ] as const) {
    const id = name.split("/")[1]!;
    await publish(`${id}-${version}`, { ...manifestOf(name, [`skills/${id}`], version), dependencies }, skillFiles(id));
  }
  const packages = { [x]: range };
  const result = await resolved(packages);
  if (!result.ok) assert.fail(JSON.stringify(result.conflicts));
  assert.equal(result.skipped?.length, 1);
  const { answer, ...skip } = result.skipped![0]!;
  assert.deepEqual(skip, { name: x, version: "1.2.0", dependency, requirement: "~1.0.0",
    requiredBy: { name: b, version: "2.0.0" } });
  assert.equal(answer.status, 404);
  const env = new Environment(scratch("spex-fallback-parent-"));
  writeFileSync(env.requestsFile, JSON.stringify({ format: 2, registry: registry.url, packages }));
  const settled = await settle(env, "resolve");
  assert.ok(settled);
  assert.match(settled.warnings.join("\n"), /fallback-x 1\.2\.0 skipped .*fallback-b@2\.0\.0.*fallback-missing@~1\.0\.0/);
  assert.doesNotMatch(settled.warnings.join("\n"), /fallback-b 2\.0\.0 skipped/);
  const pinned = await resolved({ ...packages, [b]: range });
  assert.ok(pinned.ok && !pinned.skipped);
});

test("environments-20: a forbidden transitive index retains the requiring release, while a direct refusal stays direct", async () => {
  const name = "acme/forbidden-dependency";
  const parent = "acme/forbidden-parent";
  await publish(parent, { ...manifestOf(parent, ["skills/forbidden-parent"], "2.3.0"), dependencies: { [name]: "^1.0.0" } }, skillFiles("forbidden-parent"));
  const route = "/api/v1/packages/" + name;
  registry.script.answer(route, { status: 403, body: { error: { code: "forbidden", message: "Private dependency" } } });
  try {
    await assert.rejects(resolved({ [parent]: { version: "2.3.0" } }), (error: unknown) => {
      assert.ok(error instanceof MissingDependencyError);
      assert.equal(error.kind, "forbidden");
      assert.equal(error.packageName, name);
      assert.equal(error.status, 403);
      assert.deepEqual(error.requiredBy, [{ by: parent, version: "2.3.0", requirement: "^1.0.0" }]);
      return true;
    });
    await assert.rejects(resolved({ [name]: range }), (error: unknown) => {
      assert.ok(error instanceof RegistryError && !(error instanceof MissingDependencyError));
      assert.equal(error.kind, "forbidden");
      return true;
    });
  } finally { registry.script.answer(route, null); }
});
