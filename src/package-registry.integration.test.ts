// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Registry diagnostics and default search through the installed npm
// artifact (cli-15, cli-18), with isolated homes and HTTP fixtures.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse, stringify } from "yaml";

import { packFiles } from "./lib/environment/archive.js";
import type { LockedFile, RegistrySourceLock } from "./lib/environment/lock.js";
import { fileCredentialStore } from "./lib/git-host.js";
import { installPackedCli, runPackedCli, snapshot, type Ran } from "./testing/packed-cli.test.js";
import { makeRelease, startStandinRegistry, type StandinRegistry } from "./testing/standin-registry.js";

const SCRATCH = realpathSync(mkdtempSync(join(tmpdir(), "spex-package-registry-")));
const TOKEN = `spex-at-${randomUUID()}`;
const REFRESH = `refresh-${TOKEN}`;
const REGISTRY = "Fixture Registry";
const RAW = "RAW_REGISTRY_FAILURE_MUST_NOT_ESCAPE";
const registries: StandinRegistry[] = [];
let cli = "";
let sequence = 0;

before(() => { cli = installPackedCli(SCRATCH).cli; });
after(async () => {
  await Promise.all(registries.map((registry) => registry.close()));
  rmSync(SCRATCH, { recursive: true, force: true });
});

interface Fixture { registry: StandinRegistry; dir: string; home: string }

async function run(fixture: Fixture, ...args: string[]): Promise<Ran> {
  const result = await runPackedCli(cli, fixture.dir, fixture.home, args);
  for (const secret of [TOKEN, REFRESH]) assert.ok(!`${result.stdout}${result.stderr}`.includes(secret), "[cli-13] no credential printed");
  return result;
}

async function ok(fixture: Fixture, ...args: string[]): Promise<string> {
  const result = await run(fixture, ...args);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.stderr, "");
  return result.stdout;
}

async function fixture(packages: Record<string, unknown> = {}, maxArchiveBytes?: number): Promise<Fixture> {
  const base = join(SCRATCH, `case-${++sequence}`);
  const registry = await startStandinRegistry({ dir: join(base, "registry"), displayName: REGISTRY, maxArchiveBytes });
  registries.push(registry);
  const dir = join(base, "work");
  const home = join(base, "home");
  mkdirSync(dir, { recursive: true });
  mkdirSync(home);
  execFileSync("git", ["init", "--quiet", dir]);
  writeFileSync(join(home, "home.yaml"), stringify({ format: 2, device: randomUUID(), origin: registry.url, instances: [], own: "tester", folders: [] }));
  assert.ok(fileCredentialStore(home, registry.url, "registry").replace(null, { access: TOKEN, accessExpiresAt: Date.now() + 86_400_000, refresh: REFRESH }));
  registry.script.setAccount(TOKEN, { id: "7", login: "tester" });
  registry.script.setOrgs(TOKEN, [{ name: "acme", path: "acme", role: "Owner" }]);
  writeFileSync(join(dir, "spex.yaml"), stringify({ format: 2, registry: registry.url, packages }));
  return { registry, dir, home };
}

function manifest(name: string, version: string, format: number, description: string): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return { format, org, name: pkg, version, description, license: "MIT", ...(format === 3 ? { main: ["skills/help"] } : { artifacts: "opaque legacy metadata", dependencies: false }) };
}
const SKILL = "---\nname: help\ndescription: Help\n---\n# Help\n";
function seed(fixture: Fixture, name: string, version = "1.0.0", format = 3, description = "A searchable package"): void {
  fixture.registry.script.seed(name, version, packFiles(name.split("/")[1]!, [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringify(manifest(name, version, format, description))) },
    { path: "skills/help/SKILL.md", executable: false, data: Buffer.from(SKILL) },
  ]));
}

function seedParent(f: Fixture, version: string, dependencies: Record<string, string>): void {
  const parent = { ...manifest("acme/parent", version, 3, "Parent"), dependencies };
  f.registry.script.seed("acme/parent", version, packFiles("parent", [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringify(parent)) },
    { path: "skills/help/SKILL.md", executable: false, data: Buffer.from(SKILL) },
  ]));
}

async function refused(fixture: Fixture, args: string[], cause: string): Promise<Ran> {
  const previous = snapshot(fixture.dir);
  const result = await run(fixture, ...args);
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.equal(result.stderr, `spex ${args[0]}: ${cause}\n`, "[cli-13] the specified cause, with no runtime or library text");
  assert.ok(!`${result.stdout}${result.stderr}`.includes(RAW));
  assert.deepEqual(snapshot(fixture.dir), previous, "[cli-13] the lock, installation and project files remain intact");
  return result;
}

for (const [requirement, initial, selected, upper, newest] of [
  ["^0.1.0", "0.1.0", "0.1.1", "0.2.0", "0.2.1"],
  ["^0.0.3", "0.0.3", "0.0.3", "0.0.4", "0.0.4"],
] as const) {
  test(`cli-18: zero-major caret ${requirement} explains its boundary and the bare add remedy`, async () => {
    const name = "acme/tool";
    const f = await fixture({ [name]: { version: requirement } });
    seed(f, name, initial);
    await ok(f, "install");
    const requestsPath = join(f.dir, "spex.yaml");
    const lockPath = join(f.dir, "spex.lock");
    const requests = readFileSync(requestsPath, "utf8");
    const lockedVersion = (): string => parse(readFileSync(lockPath, "utf8")).packages[name].source.version;
    const explanation = (output: string, outside: boolean): void => {
      const line = output.split("\n").find((line) => line.includes(`stops before ${upper}`));
      assert.ok(line?.includes(name) && line.includes(requirement), output);
      if (outside) {
        assert.ok(output.includes(`${newest} is outside this range`), output);
        assert.match(output, /spex add acme\/tool(?![@\w/-])/);
      } else assert.doesNotMatch(output, /is outside this range/);
    };
    if (selected !== initial) seed(f, name, selected);
    for (const version of new Set([upper, newest, "0.9.0-beta.1", "0.8.0", "0.7.0"])) seed(f, name, version);
    seed(f, name, "9.0.0", 2);
    f.registry.script.yank(name, "0.8.0");
    f.registry.script.suppress(name, "0.7.0");
    const index = "GET /api/v1/packages/acme/tool";
    f.registry.script.clearRequests();
    const updated = await ok(f, "update");
    explanation(updated, true);
    assert.equal(f.registry.script.requests.filter((request) => request === index).length, 1,
      "[cli-5] the advisory reuses the resolution index");
    if (selected === initial) assert.match(updated, /Up to date/);
    else assert.match(updated, /Updated acme\/tool 0\.1\.0 → 0\.1\.1/);
    assert.equal(lockedVersion(), selected);
    assert.equal(readFileSync(requestsPath, "utf8"), requests);

    const unchanged = snapshot(f.dir);
    const lock = readFileSync(lockPath, "utf8");
    f.registry.script.clearRequests();
    const repeated = await ok(f, "update");
    assert.match(repeated, /Up to date/);
    explanation(repeated, true);
    assert.equal(f.registry.script.requests.filter((request) => request === index).length, 1);
    const listed = await ok(f, "list");
    explanation(listed, true);
    assert.match(listed, /acme\/tool[^\n]*from the registry[^\n]*\binstalled\b/);
    assert.equal(readFileSync(requestsPath, "utf8"), requests);
    assert.equal(readFileSync(lockPath, "utf8"), lock);
    assert.deepEqual(snapshot(f.dir), unchanged, "[cli-5, cli-6] no-change update and list preserve the project");

    if (requirement === "^0.1.0") {
      f.registry.script.answer("/api/v1/packages/acme/tool", { status: 503, body: { error: { code: "unavailable", message: RAW } } });
      f.registry.script.clearRequests();
      const unavailable = await ok(f, "list");
      explanation(unavailable, false);
      assert.match(unavailable, /acme\/tool[^\n]*from the registry[^\n]*\binstalled\b/);
      assert.doesNotMatch(unavailable, /RAW_REGISTRY_FAILURE_MUST_NOT_ESCAPE|Not installed yet|not installed|files missing/);
      assert.ok(f.registry.script.requests.includes(index), "list attempted the advisory refresh");
      assert.deepEqual(snapshot(f.dir), unchanged, "[cli-6] failed advisory refresh preserves the project");
      f.registry.script.answer("/api/v1/packages/acme/tool", null);
    }

    await ok(f, "add", name);
    assert.equal(parse(readFileSync(requestsPath, "utf8")).packages[name].version, `^${newest}`);
    assert.equal(lockedVersion(), newest, "[cli-2] bare add skips newer prerelease, yanked, suppressed and legacy releases");
    const caughtUpFiles = snapshot(f.dir);
    for (const command of ["update", "list"]) {
      const caughtUp = await ok(f, command);
      if (command === "update") assert.match(caughtUp, /Up to date/);
      else assert.match(caughtUp, /acme\/tool[^\n]*from the registry[^\n]*\binstalled\b/);
      assert.doesNotMatch(caughtUp, /is outside this range|not installed|files missing/);
      assert.deepEqual(snapshot(f.dir), caughtUpFiles);
    }
  });
}

test("cli-18: Git update reports version and commit moves independently of registry dependencies", async () => {
  const f = await fixture();
  const name = "acme/git-update";
  const dependency = "acme/tool";
  const source = join(f.dir, "git-source");
  const url = pathToFileURL(source).href;
  const skillPath = "skills/git-help/SKILL.md";
  const skill = SKILL.replace("name: help", "name: git-help");
  const git = (...args: string[]): string => execFileSync("git", ["-C", source,
    "-c", "user.name=Spex Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args,
  ], { encoding: "utf8", env: { ...process.env, SPEX_HOME: f.home } });
  const release = async (version: string, requirement: string, contents: string): Promise<string> => {
    await makeRelease(source, {
      ...manifest(name, version, 3, "A Git update fixture"),
      main: ["skills/git-help"], dependencies: { [dependency]: requirement },
    }, { [skillPath]: contents });
    git("add", ".");
    git("commit", "--quiet", "-m", `Release ${version}`);
    return git("rev-parse", "HEAD").trim();
  };
  mkdirSync(source);
  git("init", "--quiet", "--initial-branch=main");
  const first = await release("1.0.0", "^1.0.0", skill);
  seed(f, dependency, "1.2.0");
  seed(f, dependency, "2.0.0");
  writeFileSync(join(f.dir, "spex.yaml"), stringify({
    format: 2, registry: f.registry.url, packages: { [name]: { git: url, rev: "main" } },
  }));
  const lock = () => parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
  const installed = join(f.dir, ".spex", "packages", name);
  const checkInstalled = (commit: string, version: string, dependencyVersion: string, contents: string): void => {
    assert.equal(lock().packages[name].source.commit, commit);
    assert.equal(lock().packages[dependency].source.version, dependencyVersion);
    assert.deepEqual(lock().packages[dependency]["required-by"], [name]);
    assert.equal(parse(readFileSync(join(installed, "meta.yaml"), "utf8")).version, version);
    assert.equal(readFileSync(join(installed, skillPath), "utf8"), contents);
    for (const agent of [".agents", ".claude"]) {
      assert.equal(readFileSync(join(f.dir, agent, skillPath), "utf8"), contents);
    }
  };
  await ok(f, "install");
  checkInstalled(first, "1.0.0", "1.2.0", skill);

  // A second checkout has the old lock but no installed tree or store.
  const cold = { ...f, dir: join(f.dir, "fresh"), home: join(f.dir, "empty-home") };
  mkdirSync(cold.dir);
  mkdirSync(cold.home);
  for (const file of ["spex.yaml", "spex.lock"]) copyFileSync(join(f.dir, file), join(cold.dir, file));
  const secondSkill = skill + "\nSecond release.\n";
  const second = await release("1.1.0", "^2.0.0", secondSkill);
  const updated = await ok(f, "update");
  assert.match(updated, /Updated acme\/git-update 1\.0\.0 → 1\.1\.0/);
  assert.ok(updated.includes(first.slice(0, 12)) && updated.includes(second.slice(0, 12)), "[cli-5] both Git commits are reported");
  assert.match(updated, /Updated acme\/tool 1\.2\.0 → 2\.0\.0/);
  assert.doesNotMatch(updated, /Up to date/);
  checkInstalled(second, "1.1.0", "2.0.0", secondSkill);
  const fresh = await ok(cold, "update");
  assert.ok(fresh.includes(`Updated ${name} 1.1.0 (Git ${first.slice(0, 12)} → ${second.slice(0, 12)})`), fresh);

  const thirdSkill = secondSkill + "\nSame version, new content.\n";
  const third = await release("1.1.0", "^2.0.0", thirdSkill);
  const moved = await ok(f, "update");
  assert.match(moved, /Updated acme\/git-update[^\n]*1\.1\.0/);
  assert.ok(moved.includes(second.slice(0, 12)) && moved.includes(third.slice(0, 12)), "[cli-5] a commit move at the same version is reported");
  assert.doesNotMatch(moved, /Up to date|Updated acme\/tool/);
  checkInstalled(third, "1.1.0", "2.0.0", thirdSkill);

  git("commit", "--quiet", "--allow-empty", "-m", "Move the branch without changing the package");
  const fourth = git("rev-parse", "HEAD").trim();
  assert.equal(await ok(f, "update"), `Updated ${name} 1.1.0 (Git ${third.slice(0, 12)} → ${fourth.slice(0, 12)})\n`);
  const unchangedLock = readFileSync(join(f.dir, "spex.lock"), "utf8");
  assert.equal(await ok(f, "update"), "Up to date\n");
  assert.equal(readFileSync(join(f.dir, "spex.lock"), "utf8"), unchangedLock);
  checkInstalled(fourth, "1.1.0", "2.0.0", thirdSkill);
});

test("cli-18: a managed folder is neither a path request nor a suggested correction", async () => {
  const f = await fixture();
  const name = "acme/rules";
  seed(f, name);
  await ok(f, "add", name);
  const installed = `.spex/packages/${name}`;
  symlinkSync(join(f.dir, installed), join(f.dir, "alias"), "junction");
  const intact = snapshot(f.dir);
  for (const [pkg, path] of [["acme/mine", installed], [name, installed], [name, `else/../${installed}`],
    [name, ".spex"], [name, "alias"]] as const) {
    const ran = await run(f, "add", pkg, "--path", path);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.match(ran.stderr, /\.spex.*managed|manages .*\.spex/i);
    assert.match(ran.stderr, /outside \.spex/);
    assert.doesNotMatch(ran.stderr, /— spex add .*--path/);
    assert.deepEqual(snapshot(f.dir), intact);
  }
  assert.match(await ok(f, "list"), /from the registry.*installed/);
  await ok(f, "install");
  assert.deepEqual(snapshot(f.dir), intact);

  // An authored sibling is fine. Moving its target inside .spex must
  // also be caught with a current lock and no resolution.
  const original = join(f.dir, ".spex-source");
  cpSync(join(f.dir, installed), original, { recursive: true });
  await ok(f, "add", name, "--path", ".spex-source");
  const managed = join(f.dir, ".spex", "mine");
  renameSync(original, managed);
  symlinkSync(managed, original, "junction");
  const moved = snapshot(f.dir);
  for (const command of [["install"], ["update"], ["list"], ["publish", name, "--dry-run"]]) {
    const ran = await run(f, ...command);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.match(ran.stderr, /acme\/rules.*\.spex-source.*outside \.spex/);
    assert.deepEqual(snapshot(f.dir), moved);
  }
  // An existing bad request can still be replaced.
  await ok(f, "add", name);
  assert.match(await ok(f, "list"), /from the registry.*installed/);
});

for (const change of ["missing dependency", "incompatible dependency with parent", "incompatible dependency without parent", "omitted required-by parent", "incorrect required-by parent"] as const) {
  test(`cli-18: locked dependency closure rejects ${change} without losing installed or placed files and update repairs it`, async () => {
    const f = await fixture();
    const a = "acme/closure-a";
    const b = "acme/closure-b";
    const c = "acme/closure-c";
    const versions = { [a]: "1.0.0", [b]: "1.1.0", [c]: "1.2.0" };
    mkdirSync(join(f.dir, "specs"));
    const seedSpec = (name: string, version: string, dependencies: Record<string, string> = {}): void => {
      const pkg = name.split("/")[1]!;
      const citation = name === b ? ` [[closure-c-1](spex:${c}#closure-c-1)]` : "";
      const spec = `# ${pkg}: Closure fixture\n\n## Intent\n\nA dependency fixture.\n\n## External Behavior\n\n### ${pkg}-1\n\nThe package shall stand${citation}.\n\n## Verification\n\n### ${pkg}-2\n\nThe suite shall check the package [[${pkg}-1](#${pkg}-1)].\n`;
      f.registry.script.seed(name, version, packFiles(pkg, [
        { path: "meta.yaml", executable: false, data: Buffer.from(stringify({ ...manifest(name, version, 3, "Closure fixture"), main: ["spec"], dependencies })) },
        { path: `spec/${pkg}.md`, executable: false, data: Buffer.from(spec) },
      ]));
    };
    seedSpec(a, versions[a]!, { [b]: "^1.0.0" });
    seedSpec(b, versions[b]!, { [c]: "^1.1.0" });
    seedSpec(c, versions[c]!);
    seedSpec(c, "2.0.0");
    await ok(f, "add", `${a}@1.0.0`);
    const path = join(f.dir, "spex.lock");
    const good = readFileSync(path, "utf8");
    const lock = parse(good);
    const requests = readFileSync(join(f.dir, "spex.yaml"), "utf8");
    for (const name of [a, b, c] as const) {
      const meta = lock.packages[name].files.find((file: LockedFile) => file.path === "meta.yaml")!;
      assert.equal(parse(readFileSync(join(f.home, "store", meta.sha256), "utf8")).version, versions[name], "the locked manifests are stored locally");
      assert.match(readFileSync(join(f.dir, "specs", "packages", `${name.split("/")[1]}.md`), "utf8"), /Placed by Spex/);
    }
    assert.match(readFileSync(join(f.dir, "specs", "packages", "closure-b.md"), "utf8"), /\[\[closure-c-1\]\(closure-c\.md#closure-c-1\)\]/);
    if (change.startsWith("incompatible")) {
      // Use a complete, genuine second lock, so the conflicting version
      // and its file inventory are independently valid and already stored.
      const other = { ...f, dir: mkdtempSync(join(SCRATCH, "closure-other-")) };
      writeFileSync(join(other.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: {} }));
      await ok(other, "add", `${c}@2.0.0`);
      lock.packages[c] = parse(readFileSync(join(other.dir, "spex.lock"), "utf8")).packages[c];
      if (change === "incompatible dependency with parent") lock.packages[c]["required-by"] = [b];
      else assert.deepEqual(lock.packages[c]["required-by"], []);
    } else if (change === "missing dependency") delete lock.packages[c];
    else lock.packages[c]["required-by"] = change === "omitted required-by parent" ? [] : [a];
    writeFileSync(path, stringify(lock));
    assert.equal(lock.requests, parse(good).requests, "the edited lock retains the matching requests digest");
    const previous = snapshot(f.dir);
    for (const command of ["list", "install"]) {
      f.registry.script.clearRequests();
      const result = await run(f, command);
      const message = result.stdout + result.stderr;
      assert.equal(result.code, command === "list" ? 0 : 1, `${change}: ${message}`);
      assert.match(message, /acme\/closure-b.*1\.1\.0/);
      assert.ok(message.includes(c) && message.includes("^1.1.0"), message);
      assert.match(message, /restore spex\.lock from Git|restor.*spex\.lock.*Git/i);
      assert.match(message, /spex update/);
      if (change === "missing dependency") assert.match(message, /missing|absent|not (?:in|locked)|no (?:entry|locked)/i);
      else if (change.startsWith("incompatible")) assert.match(message, /2\.0\.0/);
      else assert.match(message, /required-by/);
      assert.doesNotMatch(message, /spex add acme\/closure-c|Not installed yet.*spex install|(?:Error|TypeError):|\n\s+at /i);
      if (command === "list") {
        for (const name of [a, b]) {
          const row = result.stdout.split("\n").find((line) => line.includes(name) && line.includes("from the registry"));
          assert.ok(row?.includes("not installed"), `${name}'s broken dependency chain: ${result.stdout}`);
        }
      } else {
        assert.match(result.stderr, /^spex install:/);
        assert.equal(f.registry.script.requests.length, 0, "stored manifests let install refuse without registry access or resolution");
      }
      assert.ok(!f.registry.script.requests.some((request) => /^GET \/api\/v1\/packages\/[^/]+\/[^/]+$/.test(request)), `${command} reads no version index`);
      assert.deepEqual(snapshot(f.dir), previous, `${command} preserves the lock, installed tree, placed specs and placement record`);
    }
    await ok(f, "update");
    assert.equal(readFileSync(path, "utf8"), good, "update restores the exact complete lock");
    assert.equal(readFileSync(join(f.dir, "spex.yaml"), "utf8"), requests);
    const repaired = parse(readFileSync(path, "utf8"));
    for (const [name, parents] of [[a, []], [b, [a]], [c, [b]]] as const) {
      assert.equal(repaired.packages[name].source.version, versions[name]);
      assert.deepEqual(repaired.packages[name]["required-by"], parents);
    }
    const listing = await ok(f, "list");
    for (const name of [a, b, c]) {
      const row = listing.split("\n").find((line) => line.includes(name) && line.includes("from the registry"));
      assert.ok(row && /\binstalled\s*$/.test(row) && !row.includes("not installed"), listing);
    }
    assert.doesNotMatch(listing, /restore spex\.lock|spex update|spex add acme\/closure-c/);
    const restored = snapshot(f.dir);
    f.registry.script.clearRequests();
    await ok(f, "install");
    assert.equal(f.registry.script.requests.length, 0, "a repaired current lock installs without resolution");
    assert.deepEqual(snapshot(f.dir), restored, "the recovered installation and placements remain stable");
  });
}

test("cli-18: locked version failures name the release with warm and fresh homes and update repairs it", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  await ok(f, "add", "acme/tool@1.0.0");
  const path = join(f.dir, "spex.lock");
  const lock = parse(readFileSync(path, "utf8"));
  lock.packages["acme/tool"].source.version = "9.9.9";
  writeFileSync(path, stringify(lock));
  for (const home of [f.home, mkdtempSync(join(SCRATCH, "locked-cold-"))]) {
    const current = { ...f, home };
    // The stored manifest can explain an edited lock even if list
    // cannot reach the registry. The fresh home sees the actual 404.
    f.registry.script.answer("/api/v1/packages/acme/tool/9.9.9", home === f.home ? { status: 503, body: RAW } : null);
    for (const command of ["list", "install"]) {
      const before = snapshot(f.dir);
      f.registry.script.clearRequests();
      const result = await run(current, command);
      assert.equal(result.code, command === "list" ? 0 : 1, result.stdout + result.stderr);
      const message = result.stdout + result.stderr;
      assert.match(message, /acme\/tool 9\.9\.9: .*spex\.lock.*restore spex\.lock from Git or run spex update/);
      if (home === f.home) assert.match(message, /1\.0\.0 in meta\.yaml/);
      else assert.match(message, /unavailable at Fixture Registry/);
      assert.doesNotMatch(message, /retry|not shared|check the name|ask its owner|Not installed yet.*spex install|(?:Error|TypeError):|\n\s+at /i);
      assert.deepEqual(snapshot(f.dir), before, `${command} preserves the project`);
      if (command === "install" && home === f.home) assert.equal(f.registry.script.requests.length, 0);
      if (home !== f.home) assert.ok(f.registry.script.requests.includes("GET /api/v1/packages/acme/tool"), "a version 404 checks package access");
    }
  }
  await ok(f, "update");
  assert.equal(parse(readFileSync(path, "utf8")).packages["acme/tool"].source.version, "1.0.0");
  await ok(f, "install");
});

test("cli-18: a locked private package keeps sign-in and owner recovery", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  f.registry.script.setPrivate("acme", [TOKEN]);
  await ok(f, "add", "acme/tool@1.0.0");
  rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
  for (const signedIn of [false, true]) {
    const home = mkdtempSync(join(SCRATCH, "private-reader-"));
    if (signedIn) {
      const other = `spex-at-${randomUUID()}`;
      fileCredentialStore(home, f.registry.url, "registry").replace(null, { access: other, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${other}` });
      f.registry.script.setAccount(other, { id: "8", login: "sam" });
    }
    const reader = { ...f, home };
    const expected = signedIn
      ? "acme/tool: not at Fixture Registry, or not shared with @sam — check the name, or ask its owner"
      : "acme/tool: not at Fixture Registry, or private — spex login, then retry";
    for (const command of ["list", "install"]) {
      const before = snapshot(f.dir);
      f.registry.script.clearRequests();
      const result = await run(reader, command);
      assert.equal(result.code, command === "list" ? 0 : 1);
      assert.ok((result.stdout + result.stderr).includes(expected), result.stdout + result.stderr);
      assert.doesNotMatch(result.stdout + result.stderr, /restore spex\.lock|run spex update/);
      assert.ok(f.registry.script.requests.includes("GET /api/v1/packages/acme/tool"));
      assert.deepEqual(snapshot(f.dir), before);
    }
  }
  // Signing in with access is the working recovery; no lock edit is needed.
  await ok(f, "install");
});

test("cli-18: a listed locked version with a missing record gives access guidance without lock blame", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  await ok(f, "add", "acme/tool@1.0.0");
  rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
  const cold = { ...f, home: mkdtempSync(join(SCRATCH, "missing-record-")) };
  f.registry.script.answer("/api/v1/packages/acme/tool/1.0.0", { status: 404, body: { error: { code: "not_found", message: "Unavailable" } } });
  for (const command of ["list", "install"]) {
    const before = snapshot(f.dir);
    const result = await run(cold, command);
    assert.equal(result.code, command === "list" ? 0 : 1);
    assert.match(result.stdout + result.stderr, /acme\/tool 1\.0\.0: the listed release could not be read at Fixture Registry — check registry access, then retry/);
    assert.doesNotMatch(result.stdout + result.stderr, /restore spex\.lock/);
    assert.deepEqual(snapshot(f.dir), before);
  }
  f.registry.script.answer("/api/v1/packages/acme/tool/1.0.0", null);
  await ok(cold, "install");
});

test("cli-18: wrong registry file bytes can be retried without changing a correct lock", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  await ok(f, "add", "acme/tool@1.0.0");
  const good = readFileSync(join(f.dir, "spex.lock"), "utf8");
  const files: LockedFile[] = parse(good).packages["acme/tool"].files;
  const skill = files.find((file) => file.path.endsWith("SKILL.md"))!;
  chmodSync(join(f.home, "store"), 0o755);
  rmSync(join(f.home, "store", skill.sha256), { force: true });
  rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
  const route = "/acme/tool/1.0.0/skills/help/SKILL.md";
  f.registry.script.answer(route, { status: 200, rawBody: "wrong bytes\n" });
  const before = snapshot(f.dir);
  const result = await run(f, "install");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /acme\/tool 1\.0\.0: bytes served for skills\/help\/SKILL\.md differ from the registry's record .*nothing was installed — retry/);
  assert.doesNotMatch(result.stderr, /restore spex\.lock|spex update/);
  assert.deepEqual(snapshot(f.dir), before);
  f.registry.script.answer(route, null);
  await ok(f, "install");
  assert.equal(readFileSync(join(f.dir, "spex.lock"), "utf8"), good);
});

test("cli-18: warm-store list uses the same cached evidence as offline install", async () => {
  for (const change of ["checksum", "omitted README"] as const) {
    for (const keepCache of [false, true]) {
      const f = await fixture();
      f.registry.script.seed("acme/tool", "1.0.0", packFiles("tool", [
        { path: "meta.yaml", executable: false, data: Buffer.from(stringify(manifest("acme/tool", "1.0.0", 3, "Tool"))) },
        { path: "skills/help/SKILL.md", executable: false, data: Buffer.from(SKILL) },
        { path: "README.md", executable: false, data: Buffer.from("Tool support\n") },
      ]));
      await ok(f, "add", "acme/tool@1.0.0");
      const path = join(f.dir, "spex.lock");
      const lock = parse(readFileSync(path, "utf8"));
      if (change === "checksum") lock.packages["acme/tool"].source.checksum = "0".repeat(64);
      else lock.packages["acme/tool"].files = lock.packages["acme/tool"].files.filter((file: LockedFile) => file.path !== "README.md");
      writeFileSync(path, stringify(lock));
      rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
      if (!keepCache) rmSync(join(f.home, "cache"), { recursive: true });
      const before = snapshot(f.dir);
      const listing = await ok(f, "list");
      assert.deepEqual(snapshot(f.dir), before, "list is read-only");
      const refused = change === "omitted README" && keepCache;
      assert.equal(/restore spex\.lock/.test(listing), refused, listing);
      if (!refused) assert.match(listing, /Not installed yet — spex install/);
      f.registry.script.clearRequests();
      const install = await run(f, "install");
      assert.equal(install.code, refused ? 1 : 0, install.stdout + install.stderr);
      assert.equal(f.registry.script.requests.length, 0, "warm install makes no requests");
      if (refused) assert.deepEqual(snapshot(f.dir), before);
      else assert.equal(readFileSync(path, "utf8"), stringify(lock), "offline install preserves the lock");
    }
  }
});

test("cli-18: list leaves a cached archive and a former stored copy available to offline install", async () => {
  for (const source of ["archive", "former"] as const) {
    const f = await fixture();
    seed(f, "acme/tool");
    await ok(f, "add", "acme/tool@1.0.0");
    rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
    const store = join(f.home, "store");
    if (source === "archive") {
      rmSync(store, { recursive: true });
      f.registry.script.answer("/api/v1/packages/acme/tool/1.0.0", { status: 404, body: { error: { code: "not_found", message: "Unavailable" } } });
    } else {
      const path = join(f.dir, "spex.lock");
      const lock = parse(readFileSync(path, "utf8"));
      const pkg = lock.packages["acme/tool"];
      const meta = pkg.files.find((file: LockedFile) => file.path === "meta.yaml");
      mkdirSync(join(store, "x"), { recursive: true });
      copyFileSync(join(store, meta.sha256), join(store, "x", meta.sha256));
      rmSync(join(store, meta.sha256), { force: true });
      pkg.source.checksum = "0".repeat(64);
      writeFileSync(path, stringify(lock));
    }
    // Registry display names have their own refreshable cache.
    const copies = () => Object.fromEntries(Object.entries(snapshot(f.home)).filter(([path]) =>
      path.startsWith("store/") || path.startsWith("cache/archives/") || path.startsWith("cache/registry/")));
    const before = copies();
    const listing = await ok(f, "list");
    assert.match(listing, /Not installed yet — spex install/);
    assert.deepEqual(copies(), before, "inspection leaves archives, release records and stored copies untouched");
    f.registry.script.clearRequests();
    await ok(f, "install");
    assert.deepEqual(f.registry.script.requests, []);
  }
});

test("cli-18: locked digest, mode and complete inventory failures give actionable list and install recovery", async () => {
  for (const change of ["digest", "executable", "extra", "omitted README"] as const) {
    const f = await fixture();
    f.registry.script.seed("acme/tool", "1.0.0", packFiles("tool", [
      { path: "meta.yaml", executable: false, data: Buffer.from(stringify(manifest("acme/tool", "1.0.0", 3, "Tool"))) },
      { path: "skills/help/SKILL.md", executable: false, data: Buffer.from(SKILL) },
      { path: "README.md", executable: false, data: Buffer.from("Tool support documentation\n") },
    ]));
    await ok(f, "add", "acme/tool@1.0.0");
    const path = join(f.dir, "spex.lock");
    const good = readFileSync(path, "utf8");
    const lock = parse(good) as { packages: Record<string, { files: LockedFile[] }> };
    const release = lock.packages["acme/tool"]!;
    const skill = release.files.find((file) => file.path === "skills/help/SKILL.md")!;
    const registryDigest = skill.sha256;
    const lockDigest = "0".repeat(64);
    if (change === "digest") skill.sha256 = lockDigest;
    if (change === "executable") skill.executable = true;
    if (change === "extra") release.files.push({ ...skill, path: "skills/help/absent.txt" });
    if (change === "omitted README") release.files = release.files.filter((file) => file.path !== "README.md");
    writeFileSync(path, stringify(lock));
    for (const home of [f.home, mkdtempSync(join(SCRATCH, "inventory-cold-"))]) {
      for (const command of ["list", "install"]) {
        const before = snapshot(f.dir);
        f.registry.script.clearRequests();
        const result = await run({ ...f, home }, command);
        const message = result.stdout + result.stderr;
        assert.equal(result.code, command === "list" ? 0 : 1, `${change}: ${message}`);
        assert.match(message, /acme\/tool 1\.0\.0: .*restore spex\.lock from Git or run spex update/);
        assert.doesNotMatch(message, /retry|Not installed yet.*spex install|(?:Error|TypeError):|\n\s+at /i);
        if (change === "extra") assert.match(message, /spex\.lock lists skills\/help\/absent\.txt, missing from the registry inventory/);
        else if (change === "omitted README") assert.match(message, /README\.md is absent from spex\.lock/);
        else assert.match(message, /skills\/help\/SKILL\.md/);
        if (change === "digest") {
          assert.ok(message.includes(`SHA-256 in spex.lock: ${lockDigest}, registry: ${registryDigest}`), "each digest names its source");
        }
        if (change === "executable") assert.match(message, /execut|mode/i);
        assert.deepEqual(snapshot(f.dir), before, `${change}: ${command} preserves the project`);
        if (command === "install") {
          assert.ok(!f.registry.script.requests.includes("GET /api/v1/packages/acme/tool"), "locked install reads no index");
          if (home === f.home) assert.equal(f.registry.script.requests.length, 0);
        }
      }
    }
    await ok(f, "update");
    assert.equal(readFileSync(path, "utf8"), good, "update restores the registry inventory");
    rmSync(join(f.dir, ".spex", "packages"), { recursive: true });
    const before = snapshot(f.dir);
    assert.match(await ok(f, "list"), /Not installed yet.*spex install/);
    assert.deepEqual(snapshot(f.dir), before, "ordinary missing-install advice is read-only");
    await ok(f, "install");
  }
});

test("cli-18: locked archive checksum failures label each digest on a fresh clone", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  await ok(f, "add", "acme/tool");
  const path = join(f.dir, "spex.lock");
  const lock = parse(readFileSync(path, "utf8"));
  const source: RegistrySourceLock = lock.packages["acme/tool"].source;
  const original = source.checksum;
  source.checksum = "0".repeat(64);
  writeFileSync(path, stringify(lock));
  const cold = { ...f, home: mkdtempSync(join(SCRATCH, "archive-cold-")) };
  const before = snapshot(f.dir);
  for (const command of ["list", "install"]) {
    const result = await run(cold, command);
    assert.equal(result.code, command === "list" ? 0 : 1);
    const message = result.stdout + result.stderr;
    assert.ok(message.includes(`SHA-256 in spex.lock: ${source.checksum}, registry: ${original}`), message);
    assert.match(message, /restore spex\.lock from Git or run spex update/);
    assert.deepEqual(snapshot(f.dir), before);
  }
});

test("cli-18: version failures distinguish an add argument, a saved range and a suppressed match", async () => {
  const f = await fixture({ "acme/tool": { version: "^3.0.0" } });
  for (const version of ["1.0.0", "1.2.0", "2.0.0"]) seed(f, "acme/tool", version);
  seed(f, "acme/tool", "4.0.0", 2);
  f.registry.script.suppress("acme/tool", "2.0.0");
  await refused(f, ["add", "acme/tool@9.9.9"],
    `you asked for acme/tool@9.9.9, but ${REGISTRY} has no such version (found 1.2.0, 1.0.0) — to use a different major version, run spex add acme/tool@1.2.0`);
  await refused(f, ["add", "acme/tool@2.0.0"],
    `you asked for acme/tool@2.0.0, but ${REGISTRY} has suppressed that version (found 1.2.0, 1.0.0) — to use a different major version, run spex add acme/tool@1.2.0`);
  for (const command of ["install", "update"]) {
    await refused(f, [command],
      `spex.yaml requests acme/tool@^3.0.0, but ${REGISTRY} has no matching version (found 1.2.0, 1.0.0) — to use a different major version, set acme/tool to 1.2.0 in spex.yaml, then spex update`);
  }
  await ok(f, "add", "acme/tool@1.2.0");
  await refused(f, ["add", "acme/tool@~3.0.0"],
    `you asked for acme/tool@~3.0.0, but ${REGISTRY} has no matching version (found 1.2.0, 1.0.0) — to use a different major version, run spex add acme/tool@1.2.0`);
});

test("cli-18: version advice follows the requested line and labels prerelease and different-major pins", async () => {
  const name = "acme/c";
  for (const [requirement, pin] of [["~1.3.0", "1.2.0"], ["~2.1.0", "2.1.0-rc.1"], ["^3.0.0", "2.0.0"]] as const) {
    for (const command of ["add", "install", "update"]) {
      const f = await fixture(command === "add" ? {} : { [name]: { version: requirement } });
      for (const version of ["1.0.0", "1.1.0", "1.1.5", "1.2.0", "2.0.0", "2.1.0-rc.1"]) seed(f, name, version);
      const previous = snapshot(f.dir);
      const args = command === "add" ? [command, `${name}@${requirement}`] : [command];
      const result = await run(f, ...args);
      assert.equal(result.code, 1, result.stdout + result.stderr);
      assert.ok(result.stderr.includes(`${name}@${requirement}`), result.stderr);
      assert.ok(result.stderr.includes(REGISTRY), result.stderr);
      const action = command === "add" ? `spex add ${name}@${pin}` : `set ${name} to ${pin} in spex.yaml`;
      assert.ok(result.stderr.includes(action), result.stderr);
      if (requirement === "~2.1.0") assert.match(result.stderr, /prerelease/i);
      if (requirement === "^3.0.0") assert.match(result.stderr, /major/i, "the offered 2.0.0 is identified as a major change from ^3.0.0");
      assert.deepEqual(snapshot(f.dir), previous, "[cli-13] the refused request leaves the project unchanged");
      if (command === "add") await ok(f, "add", `${name}@${pin}`);
      else {
        writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: { [name]: { version: pin } } }));
        await ok(f, "update");
      }
      const lock = parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
      assert.equal(lock.packages[name].source.version, pin, "[cli-18] the offered exact pin installs successfully");
    }
  }
});

test("cli-18: requested line advice skips an unsatisfiable preferred pin for the next valid same-major solution", async () => {
  const other = { "acme/tool": { version: "1.0.0", alias: { "skills/help": "tool-help" } } };
  for (const command of ["add", "install", "update"]) {
    const packages = { ...other, ...(command === "add" ? {} : { "acme/parent": { version: "~1.3.0" } }) };
    const f = await fixture(packages);
    for (const version of ["1.0.0", "2.0.0"]) seed(f, "acme/tool", version);
    seedParent(f, "1.2.0", { "acme/tool": "^2.0.0" });
    for (const version of ["1.1.5", "1.1.0", "2.0.0"]) seedParent(f, version, { "acme/tool": "^1.0.0" });
    const previous = snapshot(f.dir);
    const result = await run(f, ...(command === "add" ? [command, "acme/parent@~1.3.0"] : [command]));
    assert.equal(result.code, 1, result.stdout + result.stderr);
    const pins = [...result.stderr.matchAll(/(?:spex add acme\/parent@|set acme\/parent to )([^\s]+)/g)].map((match) => match[1]);
    assert.deepEqual(pins, ["1.1.5"], result.stderr);
    assert.deepEqual(snapshot(f.dir), previous, "[cli-13] trying suggested pins preserves every request and project file");
    if (command === "add") await ok(f, "add", "acme/parent@1.1.5");
    else {
      writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: { ...other, "acme/parent": { version: "1.1.5" } } }));
      await ok(f, "update");
    }
    const requests = parse(readFileSync(join(f.dir, "spex.yaml"), "utf8"));
    assert.deepEqual(requests.packages["acme/tool"], other["acme/tool"], "the other request and its alias remain unchanged");
    const lock = parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
    assert.equal(lock.packages["acme/parent"].source.version, "1.1.5");
    assert.equal(lock.packages["acme/tool"].source.version, "1.0.0", "[cli-18] the suggested pin resolves the complete graph");
  }
});

test("cli-18: a sole request gets a pin only when its dependencies resolve", async () => {
  const f = await fixture({ "acme/parent": { version: "9.9.9", alias: { "skills/help": "parent-help" } } });
  seedParent(f, "1.0.0", { "acme/tool": "^2.0.0" });
  seed(f, "acme/tool", "1.0.0");
  const missing = `acme/parent@9.9.9, but ${REGISTRY} has no such version (found 1.0.0)`;
  const advice = "choose a compatible version of acme/parent";
  await refused(f, ["add", "acme/parent@9.9.9"], `you asked for ${missing} — ${advice}`);
  await refused(f, ["update"], `spex.yaml requests ${missing} — ${advice} in spex.yaml, then spex update`);

  seed(f, "acme/tool", "2.0.0");
  await refused(f, ["add", "acme/parent@9.9.9"], `you asked for ${missing} — to use a different major version, run spex add acme/parent@1.0.0`);
  await ok(f, "add", "acme/parent@1.0.0");
});

test("cli-18: version failures show usable exact pins for prereleases and yanked versions", async () => {
  const pre = await fixture();
  for (const version of ["1.0.0-beta.1", "1.0.0-beta.2"]) seed(pre, "acme/pre", version);
  await refused(pre, ["add", "acme/pre"],
    `acme/pre at ${REGISTRY} has only prereleases (1.0.0-beta.2, 1.0.0-beta.1) — spex add acme/pre@1.0.0-beta.2`);
  seed(pre, "acme/pre", "1.0.0");
  pre.registry.script.yank("acme/pre", "1.0.0");
  await refused(pre, ["add", "acme/pre"],
    `acme/pre at ${REGISTRY} has only prereleases left after yanks (1.0.0-beta.2, 1.0.0-beta.1) — spex add acme/pre@1.0.0-beta.2`);
  await ok(pre, "add", "acme/pre@1.0.0-beta.2");

  const yanked = await fixture();
  seed(yanked, "acme/tool", "1.2.0");
  yanked.registry.script.yank("acme/tool", "1.2.0");
  const advice = "to use a yanked version, run spex add acme/tool@1.2.0";
  await refused(yanked, ["add", "acme/tool"], `acme/tool at ${REGISTRY} has only yanked versions (1.2.0) — ${advice}`);
  seed(yanked, "acme/tool", "1.0.0");
  await refused(yanked, ["add", "acme/tool@^1.2.0"],
    `you asked for acme/tool@^1.2.0, but ${REGISTRY} has only yanked matches (1.2.0). Active: 1.0.0 — ${advice}`);
  assert.ok((await ok(yanked, "add", "acme/tool@1.2.0")).includes("acme/tool 1.2.0 was yanked"));
});

test("cli-18: yank notices survive exact update and warm and cold locked installs", async () => {
  const f = await fixture();
  seed(f, "acme/tool", "1.2.0");
  f.registry.script.yank("acme/tool", "1.2.0", "\u001b[31mbroken\u001b[0m\t\nbuild\u0007\u202e");
  const notice = "acme/tool 1.2.0 was yanked: broken build";
  const added = await ok(f, "add", "acme/tool@1.2.0");
  assert.ok(added.includes(notice));
  assert.doesNotMatch(added, /[\u001b\u0007\u202e\t]/, "the reason is safe for terminal output");
  const lock = readFileSync(join(f.dir, "spex.lock"), "utf8");
  const updated = await ok(f, "update");
  assert.ok(updated.includes(notice));
  assert.equal(readFileSync(join(f.dir, "spex.lock"), "utf8"), lock, "the exact request keeps its release");
  f.registry.script.clearRequests();
  assert.ok((await ok(f, "install")).includes(notice));
  assert.equal(f.registry.script.requests.length, 0, "a warm locked install makes no registry requests");

  const cold = { ...f, dir: join(SCRATCH, `cold-work-${++sequence}`), home: join(SCRATCH, `cold-home-${sequence}`) };
  mkdirSync(cold.dir);
  mkdirSync(cold.home);
  for (const file of ["spex.yaml", "spex.lock"]) copyFileSync(join(f.dir, file), join(cold.dir, file));
  assert.ok((await ok(cold, "install")).includes(notice));
  assert.ok(f.registry.script.requests.some((request) => request.includes("/acme/tool/1.2.0")), "a cold install reads release metadata");
});

test("cli-18: yank list refresh warns and primes the next warm install", async () => {
  const f = await fixture();
  seed(f, "acme/tool", "1.2.0");
  await ok(f, "add", "acme/tool@1.2.0");
  f.registry.script.yank("acme/tool", "1.2.0", "broken build");
  const notice = "acme/tool 1.2.0 was yanked: broken build";
  rmSync(join(f.home, "cache", "registry"), { recursive: true });
  const before = snapshot(f.dir);
  assert.ok((await ok(f, "list")).includes(notice));
  const route = "/api/v1/packages/acme/tool/1.2.0";
  f.registry.script.answer(route, { status: 503, body: RAW });
  assert.ok((await ok(f, "list")).includes(notice), "a failed refresh keeps the known warning");
  assert.deepEqual(snapshot(f.dir), before);
  f.registry.script.answer(route, null);
  f.registry.script.clearRequests();
  assert.ok((await ok(f, "install")).includes(notice));
  assert.equal(f.registry.script.requests.length, 0);
  seed(f, "acme/tool", "1.2.0"); // Serve the same immutable bytes as active again.
  assert.ok(!(await ok(f, "list")).includes("was yanked"));
  f.registry.script.clearRequests();
  assert.ok(!(await ok(f, "install")).includes("was yanked"));
  assert.equal(f.registry.script.requests.length, 0);
});

test("cli-18: bare re-add labels a downgrade from an exact prerelease", async () => {
  const f = await fixture();
  for (const version of ["2.0.0", "2.1.0-beta.1"]) seed(f, "acme/tool", version);
  await ok(f, "add", "acme/tool@2.1.0-beta.1");
  const output = await ok(f, "add", "acme/tool");
  assert.match(output, /^Downgraded acme\/tool 2\.1\.0-beta\.1 → 2\.0\.0$/m);
  assert.doesNotMatch(output, /Updated acme\/tool 2|was yanked/);
  assert.equal(parse(readFileSync(join(f.dir, "spex.yaml"), "utf8")).packages["acme/tool"].version, "^2.0.0");
  assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "2.0.0");
});

test("cli-18: stale install explains a yanked replacement once", async () => {
  const f = await fixture();
  for (const version of ["1.0.0", "1.0.1"]) seed(f, "acme/tool", version);
  f.registry.script.yank("acme/tool", "1.0.1", "broken build");
  await ok(f, "add", "acme/tool@1.0.1");
  writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: { "acme/tool": { version: "^1.0.0" } } }));
  const output = await ok(f, "install");
  assert.deepEqual(output.split("\n").filter((line) => line.includes("was yanked")),
    ["Warning: Downgraded acme/tool 1.0.1 → 1.0.0 (1.0.1 was yanked: broken build)"]);
  assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.0.0");
  const settled = snapshot(f.dir);
  f.registry.script.clearRequests();
  assert.doesNotMatch(await ok(f, "install"), /was yanked|Downgraded/);
  assert.equal(f.registry.script.requests.length, 0);
  assert.deepEqual(snapshot(f.dir), settled);
});

function seedSkill(f: Fixture, skill: string, requirement?: string): void {
  const name = `acme/${skill}`;
  const dependencies = requirement ? { "acme/tool": requirement } : {};
  const meta = { ...manifest(name, "1.0.0", 3, skill), main: [`skills/${skill}`], dependencies };
  f.registry.script.seed(name, "1.0.0", packFiles(skill, [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringify(meta)) },
    { path: `skills/${skill}/SKILL.md`, executable: false, data: Buffer.from(SKILL.replace("name: help", `name: ${skill}`)) },
  ]));
}

test("cli-18: update, remove and add explain a transitive downgrade from a pre-yank lock", async () => {
  for (const command of ["update", "remove", "add"] as const) {
    const f = await fixture();
    for (const version of ["1.1.0", "1.2.0"]) seed(f, "acme/tool", version);
    seedSkill(f, "parent", "^1.0.0");
    seedSkill(f, "other");
    await ok(f, "add", "acme/parent");
    if (command === "remove") await ok(f, "add", "acme/other");
    assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.2.0");
    f.registry.script.yank("acme/tool", "1.2.0", "broken build");
    if (command === "remove") f.registry.script.yank("acme/other", "1.0.0", "removed package");
    f.registry.script.clearRequests();
    const output = await ok(f, command, ...(command === "update" ? [] : [command === "add" ? "acme/other@1.0.0" : "acme/other"]));
    assert.deepEqual(output.split("\n").filter((line) => line.includes("was yanked")),
      ["Warning: Downgraded acme/tool 1.2.0 → 1.1.0 (1.2.0 was yanked: broken build)"]);
    assert.doesNotMatch(output, /Updated acme\/tool|acme\/parent requires/);
    const lock = parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
    assert.equal(lock.packages["acme/tool"].source.version, "1.1.0");
    assert.equal(f.registry.script.requests.filter((request) => request === "GET /api/v1/packages/acme/tool").length, 1,
      "the move explanation reuses the resolution index");
    if (command === "remove") {
      assert.match(output, /Removed acme\/other 1\.0\.0/);
      assert.doesNotMatch(output, /acme\/other[^\n]*was yanked|removed package/);
      assert.equal(lock.packages["acme/other"], undefined);
    }
  }
});

test("cli-18: adding a tighter parent explains the downgrade and removal restores the admitted version", async () => {
  const f = await fixture();
  for (const version of ["1.1.5", "1.2.0"]) seed(f, "acme/tool", version);
  seedSkill(f, "parent", "^1.0.0");
  seedSkill(f, "tight", "~1.1.0");
  await ok(f, "add", "acme/parent");
  assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.2.0");
  f.registry.script.clearRequests();
  const output = await ok(f, "add", "acme/tight");
  assert.match(output, /^Downgraded acme\/tool 1\.2\.0 → 1\.1\.5 \(acme\/tight requires ~1\.1\.0\)$/m);
  assert.doesNotMatch(output, /acme\/parent requires|was yanked|Updated acme\/tool/);
  assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.1.5");
  assert.equal(f.registry.script.requests.filter((request) => request === "GET /api/v1/packages/acme/tool").length, 1,
    "the requiring edge explanation reuses the resolution index");
  const restored = await ok(f, "remove", "acme/tight");
  assert.match(restored, /^Updated acme\/tool 1\.1\.5 → 1\.2\.0 \(spex remove acme\/tight resolved all requests again\)$/m);
  assert.doesNotMatch(restored, /Downgraded acme\/tool|was yanked/);
  const lock = parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
  assert.equal(lock.packages["acme/tool"].source.version, "1.2.0");
  assert.equal(lock.packages["acme/tight"], undefined);
});

test("cli-18: a failed yank reason lookup preserves update selection and refusal", async () => {
  for (const requirement of ["^1.0.0", "^1.2.0"]) {
    const f = await fixture({ "acme/tool": { version: requirement } });
    for (const version of ["1.1.0", "1.2.0"]) seed(f, "acme/tool", version);
    await ok(f, "update");
    assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.2.0");
    f.registry.script.yank("acme/tool", "1.2.0", "broken build");
    rmSync(join(f.home, "cache", "registry"), { recursive: true });
    const route = "/api/v1/packages/acme/tool/1.2.0";
    f.registry.script.answer(route, { status: 503, body: RAW });
    f.registry.script.clearRequests();
    const previous = snapshot(f.dir);
    const result = await run(f, "update");
    assert.deepEqual(f.registry.script.requests.filter((request) => request === `GET ${route}`), [`GET ${route}`],
      "the uncached reason lookup actually receives the failed response");
    assert.doesNotMatch(result.stdout + result.stderr, /RAW_REGISTRY_FAILURE_MUST_NOT_ESCAPE|Error:|fetch failed|ECONN\w*|retry|broken build/);
    if (requirement === "^1.0.0") {
      assert.equal(result.code, 0, result.stdout + result.stderr);
      assert.equal(result.stderr, "");
      assert.deepEqual(result.stdout.split("\n").filter((line) => line.includes("was yanked")),
        ["Warning: Downgraded acme/tool 1.2.0 → 1.1.0 (1.2.0 was yanked)"]);
      assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages["acme/tool"].source.version, "1.1.0");
      assert.equal(snapshot(f.dir)["spex.yaml"], previous["spex.yaml"]);
    } else {
      assert.equal(result.code, 1, result.stdout + result.stderr);
      assert.equal(result.stdout, "");
      assert.equal(result.stderr, `spex update: spex.yaml requests acme/tool@^1.2.0, but ${REGISTRY} has only yanked matches (1.2.0). Active: 1.1.0 — set acme/tool to 1.1.0 in spex.yaml, then spex update\n`);
      assert.deepEqual(snapshot(f.dir), previous, "the refused update preserves the request, lock and installation");
    }
  }
});

test("cli-18: yank saved range refusal names the reason and active recovery without changing the project", async () => {
  const f = await fixture();
  for (const version of ["1.0.0", "1.1.0"]) seed(f, "acme/tool", version);
  await ok(f, "add", "acme/tool");
  f.registry.script.yank("acme/tool", "1.1.0", "broken build");
  const previous = snapshot(f.dir);
  const result = await run(f, "update");
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /spex\.yaml[^\n]*acme\/tool@?[^\n]*\^1\.1\.0/);
  assert.match(result.stderr, /yanked/);
  assert.match(result.stderr, /broken build/);
  assert.match(result.stderr, /1\.0\.0/);
  assert.match(result.stderr, /(?:set|change|write)[^\n]*1\.0\.0[^\n]*spex\.yaml[^\n]*spex update/);
  assert.deepEqual(snapshot(f.dir), previous);
  f.registry.script.clearRequests();
  assert.ok((await ok(f, "install")).includes("acme/tool 1.1.0 was yanked: broken build"));
  assert.equal(f.registry.script.requests.length, 0);
  writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: { "acme/tool": { version: "1.0.0" } } }));
  assert.ok((await ok(f, "update")).includes("Downgraded acme/tool 1.1.0 → 1.0.0"));
});

test("cli-18: yank bare add refusal includes the recorded reason", async () => {
  const f = await fixture();
  seed(f, "acme/tool", "1.2.0");
  f.registry.script.yank("acme/tool", "1.2.0", "broken build");
  const previous = snapshot(f.dir);
  const result = await run(f, "add", "acme/tool");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /yanked/);
  assert.match(result.stderr, /broken build/);
  assert.match(result.stderr, /spex add acme\/tool@1\.2\.0/);
  assert.deepEqual(snapshot(f.dir), previous);
});

test("cli-18: version failures identify the requiring package and direct the fix to it", async () => {
  const f = await fixture();
  seed(f, "acme/pre", "1.0.0-beta.1");
  seedParent(f, "1.0.0", { "acme/pre": "^1.0.0" });
  await refused(f, ["add", "acme/parent"],
    `acme/parent requires acme/pre@^1.0.0, but ${REGISTRY} has only prereleases (1.0.0-beta.1) — choose a different release of acme/parent or ask its publisher to update the requirement`);
  assert.deepEqual(f.registry.script.requests.filter((line) => line.includes("/acme/pre")), ["GET /api/v1/packages/acme/pre"],
    "[cli-13] version advice uses the original index");
});

test("cli-18: conflicting releases group by package and retain each parent's version even for identical requirements", async () => {
  const f = await fixture({ "acme/parent": { version: "^1.0.0" }, "acme/tool": { version: "^2.0.0" } });
  seed(f, "acme/tool", "2.0.0");
  seed(f, "acme/tool", "1.3.0");
  seedParent(f, "1.2.0", { "acme/tool": "^1.3.0" });
  seedParent(f, "1.1.0", { "acme/tool": "^1.0.0" });
  seedParent(f, "1.0.0", { "acme/tool": "^1.0.0" });
  const needs = "acme/parent@1.2.0 requires ^1.3.0, acme/parent (1.1.0, 1.0.0) require ^1.0.0";
  await refused(f, ["add", "acme/tool"],
    `no version of acme/tool meets all requirements (spex add inferred ^2.0.0, ${needs}) — change the version in spex add or choose compatible releases of the requiring packages`);
  await refused(f, ["update"],
    `no version of acme/tool meets all requirements (spex.yaml requests ^2.0.0, ${needs}) — choose compatible versions in spex.yaml`);
});

test("cli-18: missing dependencies name the registry or folder parent and retain the access distinction", async () => {
  const f = await fixture({ "acme/parent": { version: "1.0.0" } });
  const dependencies = { "acme/missing": "^1.0.0" };
  seedParent(f, "1.0.0", dependencies);
  const reason = `acme/missing: not at ${REGISTRY}, or not shared with @tester`;
  for (const args of [["add", "acme/parent"], ["install"], ["update"]]) {
    await refused(f, args, `${reason} (acme/parent@1.0.0 requires ^1.0.0) — choose another release of acme/parent or ask its owner`);
  }
  await refused({ ...f, home: mkdtempSync(join(SCRATCH, "anonymous-")) }, ["install"],
    `acme/missing: not at ${REGISTRY}, or private (acme/parent@1.0.0 requires ^1.0.0) — if private, run spex login, otherwise choose another release of acme/parent or ask its owner`);
  seedParent(f, "1.1.0", { "acme/missing": "^2.0.0" });
  await refused(f, ["add", "acme/parent@^1.0.0"],
    `${reason} (acme/parent@1.1.0 requires ^2.0.0, acme/parent@1.0.0 requires ^1.0.0) — choose another release of acme/parent or ask its owner`);
  const local = { ...manifest("acme/parent", "2.3.0", 3, "Local parent"), dependencies };
  await makeRelease(join(f.dir, "local"), local, { "skills/help/SKILL.md": SKILL });
  await refused(f, ["add", "acme/parent", "--path", "local"],
    `${reason} (acme/parent@2.3.0 requires ^1.0.0) — check the dependency in local/meta.yaml`);
});

test("cli-18: broken YAML gives one located cause without project changes or registry requests", async () => {
  for (const [file, text, args, problem] of [
    ["spex.yaml", (url: string) => `format: 2\nregistry: ${url}\npackages: {\n`, ["list"], "missing closing } for { opened at line 3, column 11"],
    ["spex.yaml", (url: string) => `format: 2\n\tregistry: ${url}\npackages: {}\n`, ["search", "tool"], "invalid YAML at line 2, column 1"],
    ["spex.lock", () => "{{{ not yaml\n", ["list"], "missing closing } for { opened at line 1, column 3"],
    ["spex.yaml", () => ": : [\n", ["list"], "invalid YAML at line 1, column 3"],
    ["spex.yaml", () => '{format: 2, "format": 2, packages: {}}\n', ["list"], 'repeated key "format" at line 1, column 13'],
  ] as const) {
    const f = await fixture();
    writeFileSync(join(f.dir, file), text(f.registry.url));
    const remedy = file === "spex.lock" ? "spex update rewrites it" : "fix the file, then retry";
    const ran = await refused(f, [...args], `${file} cannot be read: ${problem} — ${remedy}`);
    assert.equal(ran.stdout, "", "[cli-13] the refusal prints only its cause on standard error");
    assert.deepEqual(f.registry.script.requests, [], "[cli-13] invalid YAML is refused locally");
  }
  for (const [text, problem] of [
    ["format: 3\n  org: [x\n", "invalid YAML at line 2, column 6"],
    ["format: 3\nlicense: MIT\nlicense: MIT\n", 'repeated key "license" at line 3, column 1'],
  ] as const) {
    const f = await fixture();
    const folder = "spex-packages/acme/tool";
    mkdirSync(join(f.dir, folder), { recursive: true });
    writeFileSync(join(f.dir, folder, "meta.yaml"), text);
    writeFileSync(join(f.dir, folder, "stray.txt"), "Unrelated layout error\n");
    for (const args of [["export", "acme/tool"], ["publish", "acme/tool", "--dry-run"], ["publish", "acme/tool"], ["migrate", folder, "converted"]]) {
      const ran = await refused(f, args, `${folder}/meta.yaml: ${problem} — fix it, then retry`);
      assert.equal(ran.stdout, "", "[cli-13] no partial report accompanies invalid YAML");
      assert.deepEqual(f.registry.script.requests, [], "[cli-13] manifest syntax is checked before registry access");
    }
  }
});

test("cli-18: unclosed YAML quotes and collections locate the opening before later valid fields or EOF", async () => {
  const cases = [
    ['registry: "https://example.test', 'missing closing " for quote opened at line 2, column 11'],
    ["registry: 'https://example.test", "missing closing ' for quote opened at line 2, column 11"],
    ["packages: {\n  acme/tool: {version: 1.0.0}", "missing closing } for { opened at line 2, column 11"],
    ["main: [\n  skills/help", "missing closing ] for [ opened at line 2, column 7"],
    ['packages: {acme/tool: {version: "1.0.0', 'missing closing " for quote opened at line 2, column 33'],
    ["packages: {acme/tool: {version: '1.0.0", "missing closing ' for quote opened at line 2, column 33"],
    ["packages: {acme/tool: {version: 1.0.0", "missing closing } for { opened at line 2, column 23"],
    ["packages: {acme/tool: [a, {version: 1.0.0}", "missing closing ] for [ opened at line 2, column 23"],
  ] as const;
  for (const [broken, problem] of cases) {
    for (const tail of ["", "\nlicense: MIT\nname: tool"]) {
      const f = await fixture();
      for (const file of ["spex.yaml", "spex.lock"]) {
        const saved = readFileSync(join(f.dir, "spex.yaml"), "utf8");
        writeFileSync(join(f.dir, file), `format: 2\n${broken}${tail}\n`);
        const remedy = file === "spex.lock" ? "spex update rewrites it" : "fix the file, then retry";
        const ran = await refused(f, ["list"], `${file} cannot be read: ${problem} — ${remedy}`);
        assert.equal(ran.stdout, "", "[cli-13] no partial report blames a later valid field");
        if (file === "spex.yaml") writeFileSync(join(f.dir, file), saved);
      }
      rmSync(join(f.dir, "spex.lock"));
      const folder = "spex-packages/acme/tool";
      mkdirSync(join(f.dir, folder), { recursive: true });
      writeFileSync(join(f.dir, folder, "meta.yaml"), `format: 3\n${broken}${tail}\n`);
      await refused(f, ["publish", "acme/tool", "--dry-run"], `${folder}/meta.yaml: ${problem} — fix it, then retry`);
      assert.deepEqual(f.registry.script.requests, [], "[cli-13] unclosed inputs are refused before registry access");
    }
  }
});

test("cli-18: list distinguishes unreadable requests from fields the reader can correct", async () => {
  const f = await fixture();
  const file = join(f.dir, "spex.yaml");
  const registry = `registry: ${f.registry.url}\n`;
  const format = "format: 2\n";
  const packages = "packages: {}\n";
  const missing = "missing format and packages — add format: 2 and packages: {} on separate lines";
  for (const [text, cause, fixed] of [
    ["", missing, format + packages],
    [registry, missing, format + packages],
    [registry + packages, "missing format — add format: 2", format + packages],
    [format + registry, "missing packages — add packages: {}", format + packages],
    ['format: "2"\n' + registry + packages, "format must be a number — write format: 2 without quotes", format + packages],
    [format + registry + "packages:\n", "packages has no value — write packages: {}", format + packages],
    [format + registry + "packages:\n  acme/tool: ^0.1.0\n", "acme/tool needs a source mapping — write acme/tool: {version: ^0.1.0}",
      format + "packages:\n  acme/tool: {version: ^0.1.0}\n"],
    [format + `registry: ${f.registry.url}/\n` + packages, `registry ends in a slash — write registry: ${f.registry.url}`, format + packages],
    [format + registry + "language: zh_CN\n" + packages, 'language "zh_CN" is invalid — write language: zh-CN', format + "language: zh-CN\n" + packages],
    [format + registry + "language: zh__CN\n" + packages, 'language "zh__CN" is invalid — use a language tag such as zh-CN', format + "language: zh-CN\n" + packages],
  ] as const) {
    writeFileSync(file, text);
    const before = f.registry.script.requests.length;
    const ran = await refused(f, ["list"], `spex.yaml: ${cause}`);
    assert.equal(ran.stdout, "");
    assert.equal(f.registry.script.requests.length, before, "[cli-13] refuse invalid fields locally");
    writeFileSync(file, registry + fixed);
    await ok(f, "list");
  }
  writeFileSync(file, format + `registry: https://tester:${TOKEN}@example.org/\n` + packages);
  await refused(f, ["whoami"], "spex.yaml: registry: the URL carries a user or a password — check the registry address");
  rmSync(file);
  mkdirSync(file);
  for (const args of [["list"], ["search", "tool"], ["whoami"]]) {
    await refused(f, args, `spex.yaml in ${f.dir} is not a file — remove or rename it, then retry`);
  }
});

test("cli-18: an unreadable input stops edits and inspection until access is restored", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  await ok(f, "add", "acme/tool@1.0.0");
  for (const name of ["spex.yaml", "spex.lock"]) {
    const file = join(f.dir, name);
    const mode = statSync(file).mode & 0o777;
    const before = snapshot(f.dir);
    const sent = f.registry.script.requests.length;
    const commands = [["list"], ["install"], ["update"], ["add", "acme/other"], ["rm", "acme/tool"]];
    if (name === "spex.yaml") commands.push(["search", "tool"], ["whoami"]);
    chmodSync(file, 0);
    try {
      for (const args of commands) {
        assert.deepEqual(await run(f, ...args), {
          code: 1, stdout: "",
          stderr: `spex ${args[0]}: cannot read ${name} — check that it is a file and you have permission to read it\n`,
        });
      }
    } finally { chmodSync(file, mode); }
    assert.deepEqual(snapshot(f.dir), before);
    assert.equal(f.registry.script.requests.length, sent);
    await ok(f, "list");
    await ok(f, "install");
  }
});

test("cli-18: a directory at the lock path, or a pipe, cannot be repaired by update", async () => {
  const f = await fixture();
  mkdirSync(join(f.dir, "spex.lock"));
  for (const command of ["list", "install", "update"]) {
    await refused(f, [command], "cannot read spex.lock — check that it is a file and you have permission to read it");
  }
  if (process.platform !== "win32") {
    // A read of a pipe would wait for a writer.
    rmSync(join(f.dir, "spex.lock"), { recursive: true });
    execFileSync("mkfifo", [join(f.dir, "spex.lock")]);
    const line = "cannot read spex.lock — check that it is a file and you have permission to read it";
    await refused(f, ["list"], line);
    for (const format of [1, 2]) {
      const text = `format: ${format}\npackages: {}\n`;
      writeFileSync(join(f.dir, "spex.yaml"), text);
      for (const args of format === 1 ? [["update"]] : [["list"], ["install"], ["update"], ["add", "acme/tool"], ["rm", "acme/tool"]]) {
        assert.deepEqual(await run(f, ...args), { code: 1, stdout: "", stderr: `spex ${args[0]}: ${line}\n` }, `[cli-13] ${args.join(" ")}, format ${format}`);
        assert.equal(readFileSync(join(f.dir, "spex.yaml"), "utf8"), text, "[cli-2] [cli-3] the requests as they were");
      }
    }
  }
  assert.deepEqual(f.registry.script.requests, []);
});

test("cli-18: malformed requests identify the package and show a valid version field before resolution", async () => {
  const first = { "acme/other": { version: "^1.0.0" } };
  const bad = await fixture({ ...first, "acme/tool": { version: ">=1.0.0" } });
  await refused(bad, ["install"],
    'spex.yaml: ">=1.0.0" is not a version for acme/tool — use 1.2.3, ^1.2.3 or ~1.2.3');
  const scalar = await fixture({ ...first, "acme/tool": "^1.0.0" });
  await refused(scalar, ["update"],
    "spex.yaml: acme/tool needs a source mapping — write acme/tool: {version: ^1.0.0}");
  assert.deepEqual([...bad.registry.script.requests, ...scalar.registry.script.requests], []);
});

test("cli-18: placement collisions point to a saved provider and accept the suggested alias", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  seed(f, "acme/extra");
  await ok(f, "add", "acme/tool");
  await refused(f, ["add", "acme/extra"],
    "skill help would be placed by acme/extra (skills/help) and acme/tool (skills/help) — in spex.yaml, map skills/help to an unused name under alias for acme/tool");
  writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: {
    "acme/tool": { version: "^1.0.0", alias: { "skills/help": "tool-help" } },
  } }));
  await ok(f, "add", "acme/extra");
  for (const skill of ["help", "tool-help"]) {
    assert.ok(readFileSync(join(f.dir, ".spex", "skills", skill, "SKILL.md"), "utf8").includes(`name: ${skill}\n`));
  }
});

test("cli-18: placement collisions identify the saved skill or playbook alias before suggesting a new one", async () => {
  for (const path of ["skills/lint", "playbooks/review"]) {
    const skill = path === "skills/lint";
    const packages = {
      ...(skill ? { "acme/kit": { version: "^1.0.0" } } : {}),
      "acme/tools": { path: "tools", alias: { [path]: "help" } },
    };
    const f = await fixture(packages);
    if (skill) seed(f, "acme/kit");
    const owner = skill ? "acme/kit" : "acme/tools";
    const main = skill ? [path] : ["skills/help", path];
    await makeRelease(join(f.dir, "tools"), { ...manifest("acme/tools", "1.0.0", 3, "Tools"), main },
      skill ? { "skills/lint/SKILL.md": SKILL.replace("name: help", "name: lint") }
        : { "skills/help/SKILL.md": SKILL, "playbooks/review/review.md": "# Review\n\nRoles:\n\n- Worker\n" });
    await refused(f, ["install"],
      `skill help would be placed by ${owner} (skills/help) and acme/tools (${path} aliased to help) — in spex.yaml, change that alias to an unused name`);
    packages["acme/tools"].alias[path] = "tools-help";
    writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages }));
    await ok(f, "install");
    for (const name of ["help", "tools-help"]) {
      assert.ok(readFileSync(join(f.dir, ".spex", "skills", name, "SKILL.md"), "utf8").includes(`name: ${name}\n`));
    }
  }
});

test("cli-18: placement collisions with no saved provider explain direct requests", async () => {
  const f = await fixture();
  seed(f, "acme/tool");
  seedParent(f, "1.0.0", { "acme/tool": "^1.0.0" });
  await refused(f, ["add", "acme/parent"],
    "skill help would be placed by acme/parent (skills/help) and acme/tool (skills/help) — request the providers directly in spex.yaml and give their paths distinct names under alias");
});

test("cli-18: placement aliases outside main list only eligible public paths or offer removal", async () => {
  const f = await fixture({ "acme/kit": { path: "kit", alias: { "skills/internal": "help-me" } } });
  const meta = { ...manifest("acme/kit", "1.0.0", 3, "Kit"), main: ["skills/help", "playbooks/review", "applets/view"] };
  await makeRelease(join(f.dir, "kit"), meta, {
    "skills/help/SKILL.md": SKILL, "skills/internal/SKILL.md": SKILL.replace("name: help", "name: internal"),
    "playbooks/review/review.md": "# Review\n\nRoles:\n\n- Worker\n", "applets/view/index.html": "<title>Kit</title>",
  });
  const cause = "alias key skills/internal is outside main for acme/kit — remove the alias from spex.yaml";
  await refused(f, ["install"], `${cause} or use a public path (skills/help, playbooks/review)`);
  writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: {
    "acme/kit": { path: "kit", alias: { "skills/help": "help-me" } },
  } }));
  await ok(f, "install");
  assert.match(readFileSync(join(f.dir, ".spex", "skills", "help-me", "SKILL.md"), "utf8"), /name: help-me\n/);
  writeFileSync(join(f.dir, "kit", "meta.yaml"), stringify({ ...meta, main: ["applets/view"] }));
  await refused(f, ["update"], cause.replace("skills/internal", "skills/help"));
});

test("cli-18: throttling, defined server failures and invalid HTTP replies keep distinct guidance and status", async () => {
  const f = await fixture({ "acme/tool": { version: "^1.0.0" } });
  seed(f, "acme/tool");
  await ok(f, "install");
  const route = "/api/v1/packages/acme/tool";
  for (const [status, code, cause] of [
    [429, "rate_limited", `too many requests to ${REGISTRY} — retry later`],
    [500, "internal_error", `${REGISTRY} could not complete the request (HTTP 500) — retry later`],
    [502, "provider_unavailable", `${REGISTRY} could not complete the request (HTTP 502) — retry later`],
  ] as const) {
    f.registry.script.answer(route, { status, body: { error: { code, message: RAW } } });
    await refused(f, ["update"], cause);
  }
  const malformed: { status: number; body: unknown }[] = [
    { status: 503, body: { error: { code: "provider_unavailable", message: RAW } } },
    { status: 404, body: "not an error object" },
    { status: 404, body: { error: { code: "not_found" } } },
    { status: 404, body: { error: { code: "not_found", message: "  " } } },
    { status: 404, body: { error: { code: "not_found", message: RAW, details: {} } } },
    { status: 404, body: { error: { code: "token_revoked", message: RAW } } },
    { status: 200, body: { org: "acme", name: "tool", versions: "invalid" } },
    { status: 200, body: { org: "other", name: "tool", versions: [] } },
    { status: 202, body: {} },
  ];
  for (const answer of malformed) {
    f.registry.script.answer(route, answer);
    await refused(f, ["update"], `invalid response from ${REGISTRY} (HTTP ${answer.status}) — check the registry and Spex versions`);
  }
  f.registry.script.answer(route, null);
  f.registry.script.answer("/api/v1/search", { status: 200, body: { results: "invalid" } });
  await refused(f, ["search", "tool"], `invalid response from ${REGISTRY} (HTTP 200) — check the registry and Spex versions`);
});

test("cli-18: a refused sign-in gives registry login guidance even on HTTP 403", async () => {
  const f = await fixture();
  f.registry.script.refuseTokens(TOKEN, "reauth_required");
  await refused(f, ["add", "acme/tool"], `sign-in expired at ${REGISTRY} — spex login`);
});

test("cli-18: main paths and retired dependency mode give corrections before registry access", async () => {
  const f = await fixture();
  const folder = "spex-packages/acme/tool";
  const file = join(f.dir, folder, "meta.yaml");
  const meta = manifest("acme/tool", "1.0.0", 3, "A package");
  await makeRelease(join(f.dir, folder), meta, { "skills/help/SKILL.md": SKILL });
  for (const [fields, cause] of [
    [{ main: ["spec/tool.md"] }, 'invalid main entry path "spec/tool.md" (expected spec, skills/<id>, playbooks/<id> or applets/<id>)'],
    [{ dependencies: { "acme/base": { version: "^0.1.0", mode: "include" } } }, "dependency acme/base uses the retired mode field (write acme/base: ^0.1.0 instead)"],
  ] as const) {
    writeFileSync(file, stringify({ ...meta, ...fields }));
    f.registry.script.clearRequests();
    for (const args of [["export", "acme/tool"], ["publish", "acme/tool", "--dry-run"]]) {
      const result = await refused(f, args, `${folder}/meta.yaml: ${cause} — fix it, then retry`);
      assert.equal(result.stdout, "");
      assert.doesNotMatch(result.stderr, /DR-\d+/);
      assert.deepEqual(f.registry.script.requests, [], "invalid metadata is refused before registry access");
    }
  }
  writeFileSync(file, stringify({ ...meta, dependencies: { "acme/base": "^0.1.0" } }));
  const before = snapshot(f.dir);
  const unlisted = await run(f, "publish", "acme/tool", "--dry-run");
  assert.equal(unlisted.code, 0, unlisted.stderr);
  assert.match(unlisted.stdout, /Files \(dry run, nothing published\):/);
  assert.match(unlisted.stderr, /acme\/base@\^0\.1\.0.*missing or private/);
  assert.deepEqual(snapshot(f.dir), before);
  seed(f, "acme/base", "0.1.0");
  assert.match(await ok(f, "publish", "acme/tool", "--dry-run"), /Files \(dry run, nothing published\):/);
  assert.deepEqual(snapshot(f.dir), before, "the corrected preview leaves the release unchanged");
});

test("cli-18: manifest refusals identify the missing file or the exact field to correct", async () => {
  const f = await fixture();
  const folder = "spex-packages/acme/tool";
  const file = join(f.dir, folder, "meta.yaml");
  const meta = manifest("acme/tool", "1.0.0", 3, "A package");
  await makeRelease(join(f.dir, folder), meta, { "skills/help/SKILL.md": SKILL });
  const preview = ["publish", "acme/tool", "--dry-run"];
  rmSync(file);
  await refused(f, preview, `${folder}/meta.yaml: file is missing — add the package manifest`);
  const missing = "missing version — add a full version such as version: 1.0.0";
  const extra = 'unknown field "extra" — fix it, then retry';
  writeFileSync(file, stringify({ ...meta, version: undefined, extra: true }));
  for (const args of [preview, ["export", "acme/tool"]]) {
    await refused(f, args, `${folder}/meta.yaml: ${missing}; ${folder}/meta.yaml: ${extra}`);
  }
  for (const [field, line, cause] of [
    ["format", "", "missing format — add format: 3"],
    ["format", "format:", "format has no value — write format: 3"],
    ["format", "format: null", "format has no value — write format: 3"],
    ["format", "format: .nan", "format NaN is unsupported — use a format 3 release"],
    ["format", "format: .inf", "format Infinity is unsupported — use a format 3 release"],
    ["format", 'format: "3"', "format must be a number — write format: 3 without quotes"],
    ["format", "format: 1", "format 1 is unsupported — use a format 3 release"],
    ["format", "format: 4", "format 4 is from a newer Spex — update Spex"],
    ["version", "", "missing version — add a full version such as version: 1.0.0"],
    ["version", "version: 1.0", "version 1.0 is a number — write a full version such as 1.0.0"],
  ] as const) {
    writeFileSync(file, stringify(meta).replace(new RegExp(`^${field}:.*$`, "m"), line));
    for (const args of [preview, ["export", "acme/tool"]]) {
      const ran = await refused(f, args, `${folder}/meta.yaml: ${cause}`);
      assert.equal(ran.stdout, "");
    }
  }
  assert.deepEqual(f.registry.script.requests, []);
  writeFileSync(file, stringify(meta));
  await ok(f, ...preview);
});

test("cli-18: translation refusals name the file and distinguish invalid and original tags", async () => {
  const f = await fixture();
  const folder = "spex-packages/acme/tool";
  const spec = "# tool: Tool\n\n## Intent\n\nHelp.\n\n## External Behavior\n\n### tool-1\n\nThe tool shall help.\n\n## Verification\n\n### tool-2\n\nA test shall check help [[tool-1](#tool-1)].\n";
  const meta = { ...manifest("acme/tool", "1.0.0", 3, "A tool"), language: "en", main: ["spec"] };
  await makeRelease(join(f.dir, folder), meta, { "spec/tool.md": spec, "spec/tool.zh-Hans.md": spec });
  const preview = ["publish", "acme/tool", "--dry-run"];
  for (const [tag, cause] of [
    ["EN", "EN is the original spec's language (meta.yaml language: en) — use another tag for the translation"],
    ["zh_CN", "zh_CN is not a BCP 47 tag — use zh-CN"],
  ] as const) {
    const file = `${folder}/spec/tool.${tag}.md`;
    writeFileSync(join(f.dir, file), spec);
    for (const args of [preview, ["publish", "acme/tool"], ["export", "acme/tool"]]) {
      const ran = await refused(f, args, `${file}: ${cause}`);
      assert.equal(ran.stdout, "");
    }
    rmSync(join(f.dir, file));
  }
  assert.deepEqual(f.registry.script.requests, []);
  writeFileSync(join(f.dir, folder, "spec/tool.zh-CN.md"), spec);
  await ok(f, ...preview);
});

test("cli-16: preview and publication reject invalid UTF-8 in meta.yaml before contacting the registry", async () => {
  const f = await fixture();
  const folder = join(f.dir, "spex-packages", "acme", "tool");
  const meta = manifest("acme/tool", "1.0.0", 3, "café");
  await makeRelease(folder, meta, { "skills/help/SKILL.md": SKILL });
  const file = join(folder, "meta.yaml");
  writeFileSync(file, stringify(meta), "latin1");
  for (const args of [["--dry-run"], []]) {
    const ran = await refused(f, ["publish", "acme/tool", ...args],
      "spex-packages/acme/tool/meta.yaml: expected UTF-8 YAML — fix it, then retry");
    assert.equal(ran.stdout, "", "[cli-9] no preview or publication announced");
  }
  assert.equal(f.registry.script.requests.length, 0, "[cli-9] the local check precedes any registry request");

  writeFileSync(file, stringify(meta), "utf8");
  await ok(f, "publish", "acme/tool", "--dry-run");
  await ok(f, "publish", "acme/tool");
  assert.deepEqual(f.registry.script.requests.filter((request) => request.startsWith("PUT ")),
    ["PUT /api/v1/packages/acme/tool/1.0.0"], "[cli-9] only the corrected publication uploads");
});

test("cli-18: reauthentication during a rights check names the publication registry", async () => {
  const f = await fixture();
  await makeRelease(join(f.dir, "spex-packages", "acme", "tool"), manifest("acme/tool", "1.0.0", 3, "A signed-in preview"), { "skills/help/SKILL.md": SKILL });
  f.registry.script.refuseTokens(TOKEN, "reauth_required");
  await refused(f, ["publish", "acme/tool", "--dry-run"], `sign-in expired at ${REGISTRY} — spex login --registry ${f.registry.url}`);
});

test("cli-18: 410 and a suppressed 200 version identify the release without fetching content or replacing the lock", async () => {
  const f = await fixture({ "acme/tool": { version: "1.0.0" } });
  seed(f, "acme/tool");
  await ok(f, "install");
  const route = "/api/v1/packages/acme/tool/1.0.0";
  const resource = await fetch(f.registry.url + route).then((response) => response.json()) as Record<string, unknown>;
  const { files: _files, dist: _dist, ...metadata } = resource;
  for (const answer of [
    { status: 410, body: { error: { code: "suppressed", message: RAW } } },
    { status: 200, body: { ...metadata, suppressed: true, suppress_reason: RAW } },
  ]) {
    f.registry.script.answer(route, answer);
    f.registry.script.clearRequests();
    await refused(f, ["update"], `acme/tool@1.0.0 is suppressed at ${REGISTRY} — choose another release`);
    assert.deepEqual(f.registry.script.requests.filter((request) => request.includes("/acme/tool")), [
      "GET /api/v1/packages/acme/tool", `GET ${route}`,
    ], "[cli-13] no raw file or download requested");
  }
});

test("cli-18: oversized, multi-issue, unclaimed and invalid-receipt publications preserve the project", async () => {
  const f = await fixture({}, 1);
  const folder = join(f.dir, "spex-packages", "acme", "tool");
  await makeRelease(folder, manifest("acme/tool", "1.0.0", 3, "A publishable package"), { "skills/help/SKILL.md": SKILL });
  const route = "/api/v1/packages/acme/tool/1.0.0";
  await refused(f, ["publish", "acme/tool"], `acme/tool exceeds the archive limit at ${REGISTRY} — reduce the release size`);
  assert.equal((await fetch(f.registry.url + route)).status, 404, "[cli-18] the real upload limit creates no version");
  f.registry.script.answer(route, { status: 413, body: { error: { code: "payload_too_large", message: "the archive exceeds 2345678 bytes" } } });
  await refused(f, ["publish", "acme/tool"], `acme/tool exceeds the archive limit of 2345678 bytes at ${REGISTRY} — reduce the release size`);
  f.registry.script.answer(route, { status: 413, body: { error: { code: "payload_too_large", message: `${RAW}: archive limit 2345678 bytes` } } });
  await refused(f, ["publish", "acme/tool"], `acme/tool exceeds the archive limit at ${REGISTRY} — reduce the release size`);
  f.registry.script.answer(route, { status: 413, rawBody: `{"error":${RAW} 2345678` });
  await refused(f, ["publish", "acme/tool"], `invalid response from ${REGISTRY} (HTTP 413) — check the registry and Spex versions`);
  f.registry.script.answer(route, { status: 413, body: { error: { code: "invalid_artifact", message: "the archive exceeds 2345678 bytes" } } });
  await refused(f, ["publish", "acme/tool"], `invalid response from ${REGISTRY} (HTTP 413) — check the registry and Spex versions`);
  const issues = [
    { code: "manifest_rule", message: "First reported problem", path: "meta.yaml" },
    { code: "skill_rule", message: "Second reported problem", path: "skills/help/SKILL.md" },
    { code: "release_rule", message: "Third reported problem" },
  ];
  f.registry.script.answer(route, { status: 422, body: { error: { code: "invalid_artifact", message: RAW, details: issues } } });
  const previous = snapshot(f.dir);
  const invalid = await run(f, "publish", "acme/tool");
  assert.equal(invalid.code, 1, invalid.stdout + invalid.stderr);
  assert.ok(invalid.stderr.includes(`spex publish: ${REGISTRY} refused acme/tool — fix the reported issues`), "[cli-13] invalid publication guidance");
  for (const issue of issues) for (const value of Object.values(issue)) assert.ok(invalid.stderr.includes(value), `[cli-13] every issue field is printed: ${value}`);
  assert.ok(!`${invalid.stdout}${invalid.stderr}`.includes(RAW));
  assert.deepEqual(snapshot(f.dir), previous);
  f.registry.script.answer(route, { status: 404, body: { error: { code: "not_found", message: RAW } } });
  await refused(f, ["publish", "acme/tool"], `acme is not yours at ${REGISTRY} — claim it at ${f.registry.url}/account/orgs?scope=registry`);
  for (const body of [{}, { org: "other", name: "tool", version: "1.0.0", checksum: "wrong" }]) {
    f.registry.script.answer(route, { status: 201, body });
    await refused(f, ["publish", "acme/tool"], `invalid response from ${REGISTRY} (HTTP 201) — check the registry and Spex versions`);
  }
  f.registry.script.answer(route, null);
});

test("cli-15: search keeps each package on one line without terminal controls", async () => {
  const f = await fixture();
  const query = "EscSeq +?";
  seed(f, "acme/first", "1.0.0", 3,
    query + " \x1b[2J\x1b[31mRED\x1b[0m bell\x07 line1\r\nacme/forged\there");
  seed(f, "acme/second", "2.0.0", 3,
    query + " café  中文 🧑‍💻\u2028one\u2029two\u0085three\x7f\x08\u202e");
  const previous = snapshot(f.dir);
  assert.equal(await ok(f, "search", query), [
    "acme/first  EscSeq +? RED bell line1 acme/forged here  1.0.0",
    "acme/second  EscSeq +? café  中文 🧑‍💻 one two three  2.0.0",
    "",
  ].join("\n"), "[cli-7] only real results start a line, with ordinary text and spaces preserved");
  const search = f.registry.script.received.find((request) => request.path === "/api/v1/search");
  assert.equal(search?.query, `?q=${encodeURIComponent(query)}`, "[cli-7] the registry receives the original query");
  assert.deepEqual(snapshot(f.dir), previous, "[cli-7] search writes nothing");
});

test("cli-15: default search keeps the query and registry order, omits legacy releases and never refills twenty matches", async () => {
  const f = await fixture();
  const query = "MaTcH +? &";
  for (let at = 20; at >= 0; at--) seed(f, `acme/match-${String(at).padStart(2, "0")}`, "1.0.0", at === 20 ? 3 : 2, query);
  const previous = snapshot(f.dir);
  f.registry.script.clearRequests();
  assert.equal(await ok(f, "search", query), `No package at ${REGISTRY} matches "${query}"\n`);
  const searches = f.registry.script.received.filter((request) => request.path === "/api/v1/search");
  assert.equal(searches.length, 1, "[cli-7] no refill search");
  assert.equal(searches[0]!.query, `?q=${encodeURIComponent(query)}`, "[cli-7] unchanged query and no limit");
  assert.deepEqual(f.registry.script.requests.filter((request) => request.startsWith("GET /api/v1/packages/")),
    Array.from({ length: 20 }, (_, at) => `GET /api/v1/packages/acme/match-${String(at).padStart(2, "0")}`), "[cli-7] only the first twenty indexes, in registry order");
  for (const [name, version, format] of [
    ["zeta/match", "1.0.0", 3], ["a-b/match", "1.0.0", 3], ["a/match", "9.0.0", 2],
    ["a/match", "1.0.0", 3], ["a/match", "1.2.0", 3], ["a/match", "1.1.0", 3], ["a/match", "1.3.0", 3],
  ] as const) seed(f, name, version, format, "Mixed needle");
  f.registry.script.yank("a/match", "1.3.0");
  f.registry.script.suppress("a/match", "1.1.0");
  assert.equal(await ok(f, "search", "Mixed needle"), [
    "a/match  Mixed needle  1.2.0, 1.0.0",
    "a-b/match  Mixed needle  1.0.0",
    "zeta/match  Mixed needle  1.0.0",
    "",
  ].join("\n"), "[cli-7] registry order and only compatible eligible versions, newest first");
  assert.deepEqual(snapshot(f.dir), previous, "[cli-7] search writes nothing");
});

test("cli-18: an unrelated request keeps usable version advice for exact, prerelease and yanked requests", async () => {
  const other = { "acme/parent": { version: "1.0.0", alias: { "skills/help": "parent-help" } } };
  for (const prerelease of [false, true]) {
    const f = await fixture(other);
    seedParent(f, "1.0.0", {});
    const pin = prerelease ? "1.0.0-beta.1" : "1.0.0";
    seed(f, "acme/tool", pin);
    const cause = prerelease
      ? `acme/tool at ${REGISTRY} has only prereleases (${pin})`
      : `you asked for acme/tool@9.9.9, but ${REGISTRY} has no such version (found ${pin})`;
    await refused(f, ["add", prerelease ? "acme/tool" : "acme/tool@9.9.9"], `${cause} — ${prerelease ? "" : "to use a different major version, run "}spex add acme/tool@${pin}`);
    await ok(f, "add", `acme/tool@${pin}`);
  }

  for (const constrained of [false, true]) {
    const f = await fixture({ ...other, "acme/tool": { version: "^1.1.0" } });
    seedParent(f, "1.0.0", constrained ? { "acme/tool": "^1.1.0" } : {});
    for (const version of ["1.0.0", "1.1.0"]) seed(f, "acme/tool", version);
    await ok(f, "install");
    f.registry.script.yank("acme/tool", "1.1.0", "broken build");
    const action = constrained ? "choose a version of acme/tool compatible with the other requests in spex.yaml" : "set acme/tool to 1.0.0 in spex.yaml";
    await refused(f, ["update"],
      `spex.yaml requests acme/tool@^1.1.0, but ${REGISTRY} has only yanked matches (1.1.0: broken build). Active: 1.0.0 — ${action}, then spex update`);
    if (!constrained) {
      const file = join(f.dir, "spex.yaml");
      writeFileSync(file, readFileSync(file, "utf8").replace("^1.1.0", "1.0.0"));
      assert.ok((await ok(f, "update")).includes("Downgraded acme/tool 1.1.0 → 1.0.0"));
    }
  }
});

test("cli-18: missing direct versions have the same cause before or after a requiring request, without an unproved pin", async () => {
  for (const parent of ["acme/a-before", "acme/z-after"]) {
    for (const command of ["add", "install", "update"]) {
      const name = "acme/middle";
      const packages = { [parent]: { version: "^1.0.0" }, ...(command === "add" ? {} : { [name]: { version: "9.9.9" } }) };
      const f = await fixture(packages);
      for (const version of ["1.0.0", "1.3.1", "2.0.0"]) seed(f, name, version);
      const parentManifest = { ...manifest(parent, "1.0.0", 3, "Parent"), main: ["skills/parent"], dependencies: { [name]: "^1.0.0" } };
      f.registry.script.seed(parent, "1.0.0", packFiles(parent.split("/")[1]!, [
        { path: "meta.yaml", executable: false, data: Buffer.from(stringify(parentManifest)) },
        { path: "skills/parent/SKILL.md", executable: false, data: Buffer.from(SKILL.replace("name: help", "name: parent")) },
      ]));
      const subject = command === "add" ? "you asked for" : "spex.yaml requests";
      const action = command === "add" ? `to use a different major version, run spex add ${name}@1.3.1`
        : `to use a different major version, set ${name} to 1.3.1 in spex.yaml, then spex update`;
      const args = command === "add" ? ["add", `${name}@9.9.9`] : [command];
      await refused(f, args, `${subject} ${name}@9.9.9, but ${REGISTRY} has no such version (found 2.0.0, 1.3.1, 1.0.0) — ${action}`);
      // Follow the advice by selecting a listed version that meets the
      // parent's ^1.0.0, rather than the incompatible newest major.
      if (command === "add") await ok(f, "add", `${name}@1.3.1`);
      else {
        writeFileSync(join(f.dir, "spex.yaml"), stringify({ format: 2, registry: f.registry.url, packages: { ...packages, [name]: { version: "1.3.1" } } }));
        await ok(f, "update");
      }
      const lock = parse(readFileSync(join(f.dir, "spex.lock"), "utf8"));
      assert.equal(lock.packages[name].source.version, "1.3.1");
      assert.equal(lock.packages[parent].source.version, "1.0.0");
      assert.deepEqual(lock.packages[name]["required-by"], [parent]);
    }
  }
});

test("cli-18: forbidden dependency indexes identify registry and folder parents and keep direct access refusals", async () => {
  const name = "acme/private";
  const f = await fixture({ "acme/parent": { version: "1.0.0" } });
  seedParent(f, "1.0.0", { [name]: "^1.0.0" });
  const route = "/api/v1/packages/" + name;
  f.registry.script.answer(route, { status: 403, body: { error: { code: "forbidden", message: RAW } } });
  const reason = `${name}: not shared with @tester at ${REGISTRY}`;
  for (const args of [["add", "acme/parent"], ["install"], ["update"]]) {
    await refused(f, args, `${reason} (acme/parent@1.0.0 requires ^1.0.0) — check access to ${name}, then retry`);
  }
  const local = { ...manifest("acme/parent", "2.3.0", 3, "Folder parent"), dependencies: { [name]: "^1.0.0" } };
  await makeRelease(join(f.dir, "local"), local, { "skills/help/SKILL.md": SKILL });
  await refused(f, ["add", "acme/parent", "--path", "local"],
    `${reason} (acme/parent@2.3.0 requires ^1.0.0) — check access to ${name}, then retry`);
  const direct = await fixture();
  direct.registry.script.answer(route, { status: 403, body: { error: { code: "forbidden", message: RAW } } });
  await refused(direct, ["add", `${name}@1.0.0`], `${reason} — ask its owner`);
  const signedOut = { ...f, home: mkdtempSync(join(SCRATCH, "forbidden-signed-out-")) };
  await refused(signedOut, ["add", "acme/parent"],
    `${name}: not shared with this account at ${REGISTRY} (acme/parent@1.0.0 requires ^1.0.0) — check access to ${name}, then retry`);
  // The forbidden route, rather than malformed parent metadata, is the
  // failing cause: making the dependency readable lets the same add work.
  f.registry.script.answer(route, null);
  const dependency = { ...manifest(name, "1.0.0", 3, "Readable dependency"), main: ["skills/private"] };
  f.registry.script.seed(name, "1.0.0", packFiles("private", [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringify(dependency)) },
    { path: "skills/private/SKILL.md", executable: false, data: Buffer.from(SKILL.replace("name: help", "name: private")) },
  ]));
  await ok(f, "add", "acme/parent");
  assert.deepEqual(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages[name]["required-by"], ["acme/parent"]);
});

test("cli-18: bare prerelease and yanked advice accounts for other requests without losing empty-index recovery", async () => {
  for (const yanked of [false, true]) {
    const name = "acme/candidate";
    const f = await fixture({ "acme/parent": { version: "1.0.0" } });
    const first = yanked ? "1.0.0" : "1.0.0-beta.2";
    const newest = yanked ? "2.0.0" : "2.0.0-beta.2";
    for (const version of [first, newest]) {
      seed(f, name, version);
      if (yanked) f.registry.script.yank(name, version);
    }
    const parent = { ...manifest("acme/parent", "1.0.0", 3, "Parent"), main: ["skills/parent"], dependencies: { [name]: yanked ? "1.0.0" : "^1.0.0-beta.1" } };
    f.registry.script.seed("acme/parent", "1.0.0", packFiles("parent", [
      { path: "meta.yaml", executable: false, data: Buffer.from(stringify(parent)) },
      { path: "skills/parent/SKILL.md", executable: false, data: Buffer.from(SKILL.replace("name: help", "name: parent")) },
    ]));
    const remedy = `${yanked ? "to use a yanked version, run " : ""}spex add ${name}@${first}`;
    await refused(f, ["add", name], `${name} at ${REGISTRY} has only ${yanked ? "yanked versions" : "prereleases"} (${newest}, ${first}) — ${remedy}`);
    await ok(f, "add", `${name}@${first}`);
    assert.equal(parse(readFileSync(join(f.dir, "spex.lock"), "utf8")).packages[name].source.version, first);
  }
  const f = await fixture({ "acme/parent": { version: "1.0.0" } });
  seedParent(f, "1.0.0", {});
  f.registry.script.answer("/api/v1/packages/acme/empty", { status: 200, body: { org: "acme", name: "empty", versions: [] } });
  await refused(f, ["add", "acme/empty@9.9.9"],
    `you asked for acme/empty@9.9.9, but ${REGISTRY} has no such version — ask the publisher of acme/empty for an available release`);
});
