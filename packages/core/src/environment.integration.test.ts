// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The IDE engine, session launcher, Space and shared registry working together.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { RUNTIME_ABI } from "@sublang/playbook/xstate-runtime";
import { build } from "esbuild";
import { getNativeSkillSupport } from "@sublang/cligent";
import { KNOWN_PLAYER_ADAPTERS } from "@sublang/cligent/tmux-play";
import { parse as parseYaml } from "yaml";
import {
  compilePlaybook,
  defaultSpawner,
  ENGINE_LINKS_EXCLUDE,
  installEngine,
  moduleDirectoriesAbove,
  type LineSpawner,
} from "./compile.js";
import { createModuleLoader, isValidRegistryEntry, type RegistryEntryLike } from "./config.js";
import { fileVersion } from "@sublang/spex/files";
import { GitHostClient, fileCredentialStore } from "@sublang/spex/git-host";
import {
  builtinLock,
  builtinRegistrySource,
  compositeRegistry,
  ContentStore,
  defaultRunGit,
  exportEnvironment,
  gitSource,
  GitSourceError,
  install,
  INSTALL_RECORD,
  launchModules,
  lockStoreKeys,
  moduleLocations,
  playbookSkill,
  parseRequests,
  publishRelease,
  readLock,
  RegistryClient,
  RegistryError,
  resolve,
  rewriteSkillName,
  seedBuiltinPackage,
  sha256Hex,
  specSkill,
  writeLock,
  type InstallOptions,
  type Lock,
  type RegistrySource,
  type RegistrySourceLock,
  type ResolveResult,
  type RunGit,
} from "@sublang/spex/environment";
import { builtinPackage } from "./builtins.js";
import { AGENT_FOLDERS } from "@sublang/spex/environment";
import { startGitHttpHost, testCredentialArgs } from "./testing/git-http-host.js";
import {
  APP_ENGINE_URL,
  APP_XSTATE_URL,
  importsOf,
  LINKED_ID,
  recordingResolutions,
  writeLinkedFixture,
} from "./testing/linked-artifact.js";
import { scratchDir } from "./testing/scratch.js";
import { browserSignIn } from "./testing/host-sign-in.js";
import { startStandinHost, type StandinHost } from "./testing/standin-host.js";
import { makeRelease, RELAY_HEADERS, startStandinRegistry, type ReleaseFixture, type StandinRegistry } from "@sublang/spex/testing";
import { stubSlcScriptedSource } from "./testing/stub-slc.js";

let registry: StandinRegistry;

let client: RegistryClient;

before(async () => {
  registry = await startStandinRegistry({ dir: scratchDir("spex-standin-") });
  client = new RegistryClient({ url: registry.url });
});

after(async () => {
  await registry.close();
});

function manifestOf(name: string, version: string, artifacts: Record<string, unknown>, dependencies?: Record<string, string>): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return {
    format: 2, org, name: pkg, version, description: `The ${name} spec package`, license: "Apache-2.0",
    ...(dependencies ? { dependencies } : {}),
    artifacts,
  };
}

function skillText(id: string, body = `Use ${id}.`): string {
  return `---\nname: ${id}\ndescription: The ${id} skill\n---\n\n${body}\n`;
}

function skillFiles(id: string, language = "en", body?: string): Record<string, ReleaseFixture> {
  return { [`skills/${language}/${id}/SKILL.md`]: skillText(id, body) };
}

function playbookFiles(id: string, language = "en"): Record<string, ReleaseFixture> {
  return {
    [`playbooks/${language}/${id}/${id}.md`]: `# ${id}\n\nRoles:\n\n- Worker\n`,
    [`playbooks/${language}/${id}/${id}.playbook/${id}.registry.mjs`]: `export default { id: ${JSON.stringify(id)} };\n`,
  };
}

/** A spec file in the GEARS form, its items named after its spec package. */
function specText(pkg: string): string {
  return `# ${pkg}: The ${pkg} Spec\n\n## Intent\n\nThe ${pkg} spec.\n\n## External Behavior\n\n### ${pkg}-1\n\nThe ${pkg} tool shall split costs.\n\n## Verification\n\n### ${pkg}-2\n\nWhen run, the suite shall assert the split [[${pkg}-1](#${pkg}-1)].\n`;
}

/** Publish a release to the stand-in through the real publish path. */
async function publish(manifest: Record<string, unknown>, files: Record<string, ReleaseFixture>, through: RegistryClient = client): Promise<void> {
  const dir = join(scratchDir("spex-release-"), "release");
  await makeRelease(dir, manifest, files);
  await publishRelease(through, dir);
}

interface Home {
  root: string;
  store: ContentStore;
  cache: string;
  clone: string;
}

function makeHome(clone = "me/me-spex"): Home {
  const root = scratchDir("spex-home-");
  return { root, store: new ContentStore(root), cache: join(root, "cache"), clone: join(root, "workspace", ...clone.split("/")) };
}

function cloneOf(home: Home, key: string): string {
  return join(home.root, "workspace", ...key.split("/"));
}

async function resolveText(clone: string, text: string, options: { through?: RegistrySource; workingFolder?: string | null; git?: ReturnType<typeof gitSource>; cache?: string; gitCredential?: () => Promise<{ username: string; secret: string } | undefined> } = {}): Promise<ResolveResult> {
  mkdirSync(clone, { recursive: true });
  writeFileSync(join(clone, "spex.yaml"), text);
  return resolve({
    requests: parseRequests(text),
    requestsText: text,
    registry: options.through ?? client,
    pathRoot: options.workingFolder ?? null,
    git: options.git ?? gitSource(options.cache ?? join(clone, "..", "..", "..", "cache")),
    ...(options.gitCredential ? { gitCredential: options.gitCredential } : {}),
  });
}

/** An install expecting `spex.lock` at the version it stands at on disk
 * now — none where none stands (DR-111). */
function installAsOnDisk(options: Omit<InstallOptions, "lockVersion">): ReturnType<typeof install> {
  return install({ engine: installEngine(), ...options, lockVersion: fileVersion(join(options.root, "spex.lock")) });
}

function locked(result: ResolveResult): Lock {
  if (!result.ok) assert.fail(`resolution failed: ${JSON.stringify(result.conflicts)}`);
  return result.lock;
}

const requestsYaml = (packages: Record<string, unknown>, language?: string): string =>
  `# The environment's requests.\nformat: 1\n${language ? `language: ${language}\n` : ""}packages:\n${Object.entries(packages)
    .map(([name, request]) => `  ${name}: ${JSON.stringify(request)}\n`).join("")}`;

function hermeticGit(scratch: string): { env: NodeJS.ProcessEnv; run: RunGit; git: (cwd: string, args: string[]) => string } {
  const config = join(scratch, "gitconfig");
  writeFileSync(config, "");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: config,
    GIT_AUTHOR_NAME: "Spex Test",
    GIT_AUTHOR_EMAIL: "test@spex.invalid",
    GIT_COMMITTER_NAME: "Spex Test",
    GIT_COMMITTER_EMAIL: "test@spex.invalid",
    GIT_TERMINAL_PROMPT: "0",
  };
  return {
    env,
    run: (args, options = {}) => defaultRunGit(args, { env: { GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: config, ...(options.env ?? {}) } }),
    git: (cwd, args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim(),
  };
}

/** Every file under a folder, by its path there, the engine links and
 * the stub compiler's run counter left out. */
function folderFiles(dir: string, prefix: string): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".stub-slc-runs") continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else out[`${prefix}/${relative(dir, path).split("\\").join("/")}`] = readFileSync(path);
    }
  };
  walk(dir);
  return out;
}

/** Playbook's own `review` compiled through the real runner from a stub
 * `slc` placing it as `slc` links it, with the module that compile
 * packaged, and the same sources' module as an app bundled it before
 * modules imported the engine: the engine inside. */
async function compiledReview(): Promise<{ folder: string; compiled: Buffer; carried: Buffer }> {
  const dir = scratchDir("spex-review-");
  const fixture = writeLinkedFixture(join(dir, "fixture"));
  const stub = join(dir, "stub-slc.cjs");
  writeFileSync(stub, stubSlcScriptedSource(["ok"], "['coder', 'reviewer']", { fixtureDir: fixture }));
  const spawner: LineSpawner = async (command, args, cwd, onLine) => {
    if (args[0] === "--version") { onLine("v24.1.0"); return 0; }
    return defaultSpawner(command, args, cwd, onLine);
  };
  const libraryDir = join(dir, "playbooks", "en");
  await compilePlaybook({
    playbookId: LINKED_ID, source: { text: readFileSync(join(fixture, `${LINKED_ID}.md`), "utf8") }, roles: ["coder", "reviewer"],
    command: LINKED_ID, intent: "Review a change", libraryDir, env: { SPEX_SLC: `${process.execPath} ${stub}` }, spawner,
  });
  const folder = join(libraryDir, LINKED_ID);
  const module = join(folder, `${LINKED_ID}.registry.mjs`);
  const compiled = readFileSync(module);
  await build({
    entryPoints: [join(folder, `${LINKED_ID}.registry.ts`)], outfile: module,
    bundle: true, format: "esm", platform: "node", logLevel: "silent", nodePaths: moduleDirectoriesAbove(import.meta.url),
  });
  return { folder, compiled, carried: readFileSync(module) };
}

const carriesEngine = (text: string): boolean => /\bRUNTIME_ABI\s*=/.test(text) && !/from "@sublang\/playbook\//.test(text);

test("playbook-library-108: an install bundles again a module carrying its engine, keeps one without its wrapper, and links a path source's playbooks", async () => {
  const { folder, compiled, carried } = await compiledReview();
  assert.ok(carriesEngine(carried.toString("utf8")), "the fixture's module carries its engine, as an earlier app bundled it");
  // One release ships the whole artifact; beside it a playbook whose
  // module ships without the wrapper it was bundled from.
  await publish(manifestOf("acme/review-kit", "1.0.0", {
    [LINKED_ID]: { kind: "playbook", language: "en" },
    nudge: { kind: "playbook", language: "en" },
  }), {
    ...folderFiles(folder, `playbooks/en/${LINKED_ID}`),
    "playbooks/en/nudge/nudge.md": "# Nudge\n\nRoles:\n\n- Coder\n",
    "playbooks/en/nudge/nudge.registry.mjs": carried,
  });
  // A path source in the working folder, its module carrying the engine.
  const scratch = scratchDir("spex-review-wf-");
  const { git } = hermeticGit(scratch);
  const workingFolder = join(scratch, "project");
  git(scratch, ["init", "--quiet", "-b", "main", workingFolder]);
  await makeRelease(join(workingFolder, "tools", "local"), manifestOf("acme/local-kit", "0.1.0", { walk: { kind: "playbook", language: "en" } }), {
    "playbooks/en/walk/walk.md": "# Walk\n\nRoles:\n\n- Walker\n",
    "playbooks/en/walk/walk.registry.mjs": carried,
  });

  const home = makeHome("acme/review-spex");
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/review-kit": { version: "^1.0.0" }, "acme/local-kit": { path: "tools/local" } }), { workingFolder }));
  await writeLock(join(home.clone, "spex.lock"), lock);
  const base = { root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: workingFolder };
  const report = await installAsOnDisk(base);
  assert.deepEqual(report.installed, ["acme/review-kit"]);

  const installed = join(home.clone, ".spex", "packages", "acme", "review-kit", "playbooks", "en");
  const module = join(installed, LINKED_ID, `${LINKED_ID}.registry.mjs`);
  const lockedModule = lock.packages["acme/review-kit"]!.files.find((file) => file.path === `playbooks/en/${LINKED_ID}/${LINKED_ID}.registry.mjs`)!;
  const assertEngineImported = (when: string): void => {
    // [playbook-library-46] bundled again by the compile's own rule: the
    // very bytes the compile packaged, the engine imported.
    assert.ok(readFileSync(module).equals(compiled), `[playbook-library-46] ${when}: the module is bundled again as a compile bundles it`);
    // [playbook-library-46] the store's copy and the lock's digest stay.
    assert.equal(lockedModule.sha256, sha256Hex(carried));
    assert.ok(readFileSync(home.store.pathOf(lockedModule.sha256)).equals(carried), `[playbook-library-46] ${when}: the store keeps the release's bytes`);
    for (const name of ["xstate", "@sublang/playbook"]) {
      assert.ok(lstatSync(join(installed, LINKED_ID, "node_modules", name)).isSymbolicLink(), `[playbook-library-46] ${when}: ${name} is linked`);
    }
  };
  assertEngineImported("installed");
  // [playbook-library-46] a module whose wrapper is missing stays as it
  // is, and the install goes on naming it and why.
  const wrapperless = join(installed, "nudge", "nudge.registry.mjs");
  const assertWrapperless = (when: string): void => {
    assert.ok(readFileSync(wrapperless).equals(carried), `[playbook-library-46] ${when}: the module without its wrapper stays`);
  };
  assertWrapperless("installed");
  assert.deepEqual(report.engineKept, [{ module: wrapperless, reason: "its nudge.registry.ts is missing" }]);

  // [playbook-library-46] loaded through the core's own module loader,
  // the installed playbook runs on the very engine module the app runs.
  const location = moduleLocations(lock, home.clone, workingFolder).get(LINKED_ID)!;
  assert.equal(location.module, module);
  const { value, resolutions } = await recordingResolutions(() => createModuleLoader({})(location.module));
  const imports = importsOf(resolutions, module);
  assert.equal(imports.get("@sublang/playbook/xstate-runtime"), APP_ENGINE_URL, "[playbook-library-46] the app's engine");
  assert.equal(imports.get("xstate"), APP_XSTATE_URL, "[playbook-library-46] the app's machine library");
  const entry = (value as { default: RegistryEntryLike & { runtimeProfile: { compat: { runtimeAbi: number } } } }).default;
  assert.ok(isValidRegistryEntry(entry));
  assert.deepEqual([entry.id, entry.runtimeProfile.compat.runtimeAbi], [LINKED_ID, RUNTIME_ABI]);

  // [playbook-library-46] a path source's playbook gets the engine links
  // alone, ignored by the working folder's Git, its module as it was.
  const walk = join(workingFolder, "tools", "local", "playbooks", "en", "walk");
  for (const name of ["xstate", "@sublang/playbook"]) assert.ok(lstatSync(join(walk, "node_modules", name)).isSymbolicLink(), `[playbook-library-46] ${name} is linked in the path source`);
  assert.ok(readFileSync(join(walk, "walk.registry.mjs")).equals(carried), "[playbook-library-46] a path source's files are left as they are");
  assert.match(readFileSync(join(workingFolder, ".git", "info", "exclude"), "utf8"), new RegExp(`^${ENGINE_LINKS_EXCLUDE.replaceAll("*", "\\*")}$`, "m"));
  assert.equal(git(workingFolder, ["status", "--porcelain", "--untracked-files=all", "--", "tools"]).split("\n").filter((line) => line.includes("node_modules")).length, 0, "[playbook-library-46] Git ignores the links");

  // [playbook-library-46] a tree the command line installed — its module
  // the release's, copied from the store, nothing prepared — is prepared
  // where it stands when an install finds the lock installed already.
  rmSync(module);
  copyFileSync(home.store.pathOf(lockedModule.sha256), module);
  chmodSync(module, 0o644);
  const again = await installAsOnDisk(base);
  assert.equal(again.unchanged, true);
  assertEngineImported("found installed");
  assertWrapperless("found installed");
  assert.deepEqual(again.engineKept, report.engineKept);

  // [playbook-library-46] a tree an earlier release installed — its
  // modules hard links into the store under an install record of
  // format 1 — is replaced: the module bundled again in the new tree,
  // the one without its wrapper, which preparation leaves alone, a copy
  // sharing nothing with the store.
  for (const linked of [module, wrapperless]) {
    rmSync(linked);
    linkSync(home.store.pathOf(lockedModule.sha256), linked);
  }
  assert.ok(statSync(wrapperless).nlink > 1, "the former tree's module is a hard link into the store");
  const recordFile = join(home.clone, ".spex", "packages", INSTALL_RECORD);
  writeFileSync(recordFile, JSON.stringify({ ...JSON.parse(readFileSync(recordFile, "utf8")) as object, format: 1 }));
  const replaced = await installAsOnDisk(base);
  assert.deepEqual([replaced.installed, replaced.unchanged], [["acme/review-kit"], false], "[environments-7] a former tree is replaced");
  assertEngineImported("a former tree replaced");
  assertWrapperless("a former tree replaced");
  assert.equal(statSync(wrapperless).nlink, 1, "[environments-7] a file preparation leaves alone is a copy, no link into the store");
  assert.deepEqual(replaced.engineKept, report.engineKept);
});

test("environments-21: a Git source at a branch locks its commit and installs it through the host's credential", async () => {
  const scratch = scratchDir("spex-git-");
  const { run, git } = hermeticGit(scratch);
  const root = join(scratch, "host");
  mkdirSync(join(root, "acme"), { recursive: true });
  git(scratch, ["init", "--quiet", "--bare", "-b", "main", join(root, "acme", "tools.git")]);
  const work = join(scratch, "work");
  git(scratch, ["init", "--quiet", "-b", "main", work]);
  await makeRelease(work, manifestOf("acme/tools", "1.0.0", { sharpen: { kind: "skill", language: "en" } }), {
    ...skillFiles("sharpen", "en", "first commit"),
    "skills/en/sharpen/hone.sh": { data: "#!/bin/sh\necho hone\n", executable: true },
  });
  git(work, ["add", "-A"]);
  git(work, ["commit", "--quiet", "-m", "first"]);
  git(work, ["push", "--quiet", join(root, "acme", "tools.git"), "main"]);
  const first = git(work, ["rev-parse", "HEAD"]);

  const host = await startGitHttpHost({ root, username: "spex", password: "s3cret" });
  try {
    const repo = `${host.url}/acme/tools.git`;
    const home = makeHome();
    const credential = async () => ({ username: "spex", secret: "s3cret" });
    const source = gitSource(home.cache, { runGit: run, credentialArgs: testCredentialArgs(join(scratch, "credentials")) });
    const text = requestsYaml({ "acme/tools": { git: repo, rev: "main" } });

    // Without the credential the host refuses.
    await assert.rejects(resolveText(home.clone, text, { git: gitSource(join(scratch, "nocred"), { runGit: run }) }), GitSourceError);

    const lock = locked(await resolveText(home.clone, text, { git: source, gitCredential: credential }));
    assert.deepEqual(lock.packages["acme/tools"]!.source, { git: repo, commit: first });
    assert.ok(lock.packages["acme/tools"]!.files.some((file) => file.path === "skills/en/sharpen/hone.sh" && file.executable));

    // The branch moves on; the lock holds the commit, and installs it.
    writeFileSync(join(work, "skills/en/sharpen/SKILL.md"), skillText("sharpen", "second commit"));
    git(work, ["commit", "--quiet", "-am", "second"]);
    git(work, ["push", "--quiet", join(root, "acme", "tools.git"), "main"]);
    const elsewhere = makeHome();
    mkdirSync(elsewhere.clone, { recursive: true });
    writeFileSync(join(elsewhere.clone, "spex.yaml"), text);
    const refusedBefore = host.refused;
    const report = await installAsOnDisk({
      root: elsewhere.clone, lock, store: elsewhere.store, cache: elsewhere.cache, registry: client,
      git: gitSource(elsewhere.cache, { runGit: run, credentialArgs: testCredentialArgs(join(scratch, "credentials")) }),
      gitCredential: credential, pathRoot: null,
    });
    assert.deepEqual(report.installed, ["acme/tools"]);
    assert.ok(host.refused > refusedBefore, "the fetch went through the host's credential challenge");
    assert.match(readFileSync(join(elsewhere.clone, ".spex/packages/acme/tools/skills/en/sharpen/SKILL.md"), "utf8"), /first commit/);
    assert.ok(statSync(join(elsewhere.clone, ".spex/packages/acme/tools/skills/en/sharpen/hone.sh")).mode & 0o100);
  } finally {
    await host.close();
  }
});

test("environments-18: one stand-in registry answers at each instance relaying to it", async () => {
  const scratch = scratchDir("spex-relay-");
  const shared = await startStandinRegistry({ dir: join(scratch, "registry") });
  const first = await startStandinHost({ dir: join(scratch, "first"), displayName: "First", registry: shared.url });
  const second = await startStandinHost({ dir: join(scratch, "second"), displayName: "Second", person: { id: "1002", login: "bob", displayName: "Bob" }, registry: shared.url });
  const third = await startStandinHost({ dir: join(scratch, "third"), displayName: "Third", person: { id: "1003", login: "grace", displayName: "Grace Hopper" }, registry: shared.url });
  try {
    // A home signed in to the first and the second registry accounts,
    // another to the third alone, each grant minted for registry use.
    const clientFor = (home: string, host: StandinHost, scope: "registry" | "space"): GitHostClient =>
      new GitHostClient({ url: host.url, scope, label: "Spex on test", credentials: fileCredentialStore(join(scratch, home), host.url, scope) });
    const tokenAt = async (home: string, host: StandinHost): Promise<string> => {
      const signedIn = clientFor(home, host, "registry");
      await browserSignIn(signedIn);
      const secret = await signedIn.accessSecret();
      assert.ok(secret, "the sign-in stored a registry app token");
      return secret;
    };
    const space = clientFor("home", first, "space");
    await browserSignIn(space);
    const spaceToken = await space.accessSecret();
    assert.ok(spaceToken);
    const one = await tokenAt("home", first);
    const two = await tokenAt("home", second);
    const three = await tokenAt("other", third);
    assert.notEqual(one, spaceToken, "the same origin keeps distinct registry and Space grants");
    /** The registry as reached at `host`, presenting `token` or none. */
    const at = (host: Pick<StandinHost, "url">, token?: string): RegistryClient =>
      new RegistryClient({ url: host.url, ...(token === undefined ? {} : { token: async () => token }) });
    const refusedAs = (kind: string, code?: string) => (error: unknown): boolean => {
      assert.ok(error instanceof RegistryError, String(error));
      assert.equal(error.kind, kind, error.message);
      if (code !== undefined) assert.equal(error.code, code, error.message);
      return true;
    };
    const versionsOf = async (registry: RegistryClient, name: string): Promise<string[]> => (await registry.index(name)).versions.map((entry) => entry.version);
    const get = (path: string, instance: string | null, account: string | null, bearer: boolean) => ({ method: "GET", path, instance, account, bearer });

    // A private org whose readers are both instances, published to
    // through the first as its account: it reads with either instance's
    // token, finds nothing without one, and is forbidden through the
    // third, which it does not list, and to the first's token presented
    // to the registry directly, through no instance.
    shared.script.setPrivate("vault", [first.url, second.url]);
    const vault = join(scratch, "vault");
    await makeRelease(vault, manifestOf("vault/secrets", "1.0.0", { keep: { kind: "skill", language: "en" } }), skillFiles("keep"));
    let from = shared.script.received.length;
    const { checksum } = await publishRelease(at(first, one), vault);
    assert.deepEqual(shared.script.received.slice(from), [{ method: "PUT", path: "/api/v1/packages/vault/secrets/1.0.0", instance: first.url, account: "ada", bearer: true }]);
    from = shared.script.received.length;
    await assert.rejects(at(first, spaceToken).index("vault/secrets"), refusedAs("forbidden", "wrong_scope"));
    assert.equal(shared.script.received.length, from, "a Space grant is refused before the package request reaches the shared registry");
    await space.signOut();
    assert.equal(await space.accessSecret(), null);
    assert.equal((await fileCredentialStore(join(scratch, "home"), first.url, "registry").read())?.access, one, "Space sign-out leaves the registry grant intact");
    from = shared.script.received.length;
    assert.equal((await at(first, one).version("vault/secrets", "1.0.0")).checksum, checksum);
    assert.deepEqual(await versionsOf(at(second, two), "vault/secrets"), ["1.0.0"]);
    await assert.rejects(at(first).index("vault/secrets"), refusedAs("not_found"));
    await assert.rejects(at(third, three).index("vault/secrets"), refusedAs("forbidden"));
    await assert.rejects(at(shared, one).index("vault/secrets"), refusedAs("forbidden"));
    assert.deepEqual(shared.script.received.slice(from), [
      get("/api/v1/packages/vault/secrets/1.0.0", first.url, "ada", true),
      get("/api/v1/packages/vault/secrets", second.url, "bob", true),
      get("/api/v1/packages/vault/secrets", first.url, null, false),
      get("/api/v1/packages/vault/secrets", third.url, "grace", true),
      get("/api/v1/packages/vault/secrets", null, null, true),
    ]);
    // No relay header a request carries passes the relay: through the
    // third, a request claiming the second is still the third's.
    const forged = await fetch(`${third.url}/api/v1/packages/vault/secrets`, {
      headers: { authorization: `Bearer ${three}`, [RELAY_HEADERS.instance]: second.url, [RELAY_HEADERS.account]: "bob" },
    });
    assert.equal(forged.status, 403);
    await forged.arrayBuffer();
    assert.deepEqual(shared.script.received.at(-1), get("/api/v1/packages/vault/secrets", third.url, "grace", true));

    // A token the instance does not know — another instance's, or one
    // never issued — is refused 401 invalid_token on every route, a public
    // spec package's among them, which reads there with no token.
    const open = join(scratch, "open");
    await makeRelease(open, manifestOf("acme/open", "1.0.0", { tidy: { kind: "skill", language: "en" } }), skillFiles("tidy"));
    await publishRelease(at(second, two), open);
    const never = `spexa_${"A".repeat(43)}`;
    from = shared.script.received.length;
    for (const [host, token] of [[first, two], [second, never]] as const) {
      await assert.rejects(at(host, token).index("acme/open"), refusedAs("unauthenticated", "invalid_token"));
      await assert.rejects(at(host, token).index("vault/secrets"), refusedAs("unauthenticated", "invalid_token"));
    }
    assert.deepEqual(shared.script.received.slice(from), [
      get("/api/v1/packages/acme/open", first.url, null, true),
      get("/api/v1/packages/vault/secrets", first.url, null, true),
      get("/api/v1/packages/acme/open", second.url, null, true),
      get("/api/v1/packages/vault/secrets", second.url, null, true),
    ]);
    assert.deepEqual(await versionsOf(at(first), "acme/open"), ["1.0.0"]);

    // A scripted refusal answers one instance's tokens alone, with
    // token_revoked unless it names another code; a request presenting no
    // token there still reads the public spec package.
    shared.script.refuseTokens(first.url);
    try {
      await assert.rejects(at(first, one).index("acme/open"), refusedAs("unauthenticated", "token_revoked"));
      await assert.rejects(at(first, one).version("vault/secrets", "1.0.0"), refusedAs("unauthenticated", "token_revoked"));
      assert.equal((await at(second, two).version("vault/secrets", "1.0.0")).checksum, checksum);
      assert.deepEqual(await versionsOf(at(first), "acme/open"), ["1.0.0"]);
      shared.script.refuseTokens(second.url, "reauth_required");
      await assert.rejects(at(second, two).index("acme/open"), refusedAs("unauthenticated", "reauth_required"));
    } finally {
      shared.script.refuseTokens(null);
    }
    assert.equal((await at(first, one).version("vault/secrets", "1.0.0")).checksum, checksum);
    assert.deepEqual(await versionsOf(at(second, two), "acme/open"), ["1.0.0"]);

    // The orgs scripted for an instance are listed, sorted by name, for
    // its tokens alone: another instance's token, an unknown one, or none
    // reads as no answer.
    shared.script.setOrgs(first.url, [
      { name: "workshop", path: "acme/workshop", role: "developer" },
      { name: "alpha", path: "alpha", role: "owner" },
    ]);
    shared.script.setOrgs(second.url, [{ name: "beta", path: "beta", role: "maintainer" }]);
    from = shared.script.received.length;
    assert.deepEqual(await at(first, one).orgs(), [
      { name: "alpha", path: "alpha", role: "owner" },
      { name: "workshop", path: "acme/workshop", role: "developer" },
    ]);
    assert.deepEqual(await at(second, two).orgs(), [{ name: "beta", path: "beta", role: "maintainer" }]);
    assert.equal(await at(third, three).orgs(), null);
    assert.equal(await at(first, two).orgs(), null);
    assert.equal(await at(first).orgs(), null);
    assert.deepEqual(shared.script.received.slice(from), [
      get("/api/v1/account/orgs", first.url, "ada", true),
      get("/api/v1/account/orgs", second.url, "bob", true),
      get("/api/v1/account/orgs", third.url, "grace", true),
      get("/api/v1/account/orgs", first.url, null, true),
      get("/api/v1/account/orgs", first.url, null, false),
    ]);

    // A raw file and a release archive arrive through the relay, a private
    // one's only to its readers.
    from = shared.script.received.length;
    assert.equal(Buffer.from(await at(first, one).file("vault/secrets", "1.0.0", "skills/en/keep/SKILL.md")).toString("utf8"), skillText("keep"));
    assert.equal(sha256Hex(await at(second, two).archive("vault/secrets", "1.0.0")), checksum);
    assert.equal(Buffer.from(await at(third).file("acme/open", "1.0.0", "skills/en/tidy/SKILL.md")).toString("utf8"), skillText("tidy"));
    await assert.rejects(at(third, three).file("vault/secrets", "1.0.0", "skills/en/keep/SKILL.md"), refusedAs("forbidden"));
    assert.deepEqual(shared.script.received.slice(from), [
      get("/vault/secrets/1.0.0/skills/en/keep/SKILL.md", first.url, "ada", true),
      get("/api/v1/packages/vault/secrets/1.0.0/download", second.url, "bob", true),
      get("/acme/open/1.0.0/skills/en/tidy/SKILL.md", third.url, null, false),
      get("/vault/secrets/1.0.0/skills/en/keep/SKILL.md", third.url, "grace", true),
    ]);
    assert.deepEqual(shared.script.requests.slice(-4), [
      "GET /vault/secrets/1.0.0/skills/en/keep/SKILL.md",
      "GET /api/v1/packages/vault/secrets/1.0.0/download",
      "GET /acme/open/1.0.0/skills/en/tidy/SKILL.md",
      "GET /vault/secrets/1.0.0/skills/en/keep/SKILL.md",
    ]);
    shared.script.clearRequests();
    assert.deepEqual([shared.script.requests, shared.script.received], [[], []]);
  } finally {
    await Promise.all([first.close(), second.close(), third.close()]);
    await shared.close();
  }
});

/** Stand-in registries of a test's own, each under the scratch folder. */
function ownRegistries(scratch: string, count: number): Promise<StandinRegistry[]> {
  return Promise.all(Array.from({ length: count }, (_, at) => startStandinRegistry({ dir: join(scratch, `registry-${at + 1}`) })));
}

/** The registry source a lock records for a spec package. */
function registrySourceOf(lock: Lock, name: string): RegistrySourceLock {
  const source = lock.packages[name]?.source;
  assert.ok(source && "registry" in source, `${name} is locked from a registry`);
  return source as RegistrySourceLock;
}

test("environments-5: a resolution keeps the registry its lock records where it reproduces the version and checksum, and records the one asked otherwise", async () => {
  const scratch = scratchDir("spex-keep-");
  const [r1, r2] = await ownRegistries(scratch, 2);
  try {
    const one = new RegistryClient({ url: r1.url });
    const two = new RegistryClient({ url: r2.url });
    // One release folder published to both packs to one archive, so both
    // hold it at one checksum; another spec package is published at one
    // version as a release of its own to each; a third has a newer
    // version at the second alone.
    const same = await makeRelease(join(scratch, "same"), manifestOf("acme/same", "1.0.0", { same: { kind: "skill", language: "en" } }), skillFiles("same"));
    assert.equal((await publishRelease(one, same)).checksum, (await publishRelease(two, same)).checksum);
    await publish(manifestOf("acme/differs", "1.0.0", { differs: { kind: "skill", language: "en" } }), skillFiles("differs", "en", "the first's release"), one);
    await publish(manifestOf("acme/differs", "1.0.0", { differs: { kind: "skill", language: "en" } }), skillFiles("differs", "en", "the second's release"), two);
    const newer = await makeRelease(join(scratch, "newer"), manifestOf("acme/newer", "1.0.0", { newer: { kind: "skill", language: "en" } }), skillFiles("newer"));
    await publishRelease(one, newer);
    await publishRelease(two, newer);
    await publish(manifestOf("acme/newer", "1.1.0", { newer: { kind: "skill", language: "en" } }), skillFiles("newer", "en", "newer"), two);

    const home = makeHome();
    const text = requestsYaml({ "acme/same": { version: "^1.0.0" }, "acme/differs": { version: "^1.0.0" }, "acme/newer": { version: "^1.0.0" } });
    const resolveAt = async (registry: RegistrySource, previous?: Lock, requestsText = text): Promise<Lock> => locked(await resolve({
      requests: parseRequests(requestsText), requestsText, registry, pathRoot: null, git: gitSource(home.cache), ...(previous ? { previous } : {}),
    }));

    // Resolved at the first, every spec package records the first.
    const first = await resolveAt(one);
    for (const name of ["acme/differs", "acme/newer", "acme/same"]) assert.equal(registrySourceOf(first, name).registry, r1.url, name);
    assert.equal(registrySourceOf(first, "acme/newer").version, "1.0.0");

    // Resolved again at the second with that lock in hand: the release
    // the second holds at the recorded version and checksum keeps the
    // first; another checksum, or another version, records the second.
    const again = await resolveAt(two, first);
    assert.deepEqual(registrySourceOf(again, "acme/same"), registrySourceOf(first, "acme/same"));
    assert.equal(registrySourceOf(again, "acme/differs").registry, r2.url);
    assert.equal(registrySourceOf(again, "acme/differs").version, "1.0.0");
    assert.notEqual(registrySourceOf(again, "acme/differs").checksum, registrySourceOf(first, "acme/differs").checksum);
    assert.equal(registrySourceOf(again, "acme/newer").registry, r2.url);
    assert.equal(registrySourceOf(again, "acme/newer").version, "1.1.0");

    // Only the label is kept: the solution is the one resolved there
    // with no lock in hand, which records the second throughout.
    const fresh = await resolveAt(two);
    for (const name of ["acme/differs", "acme/newer", "acme/same"]) assert.equal(registrySourceOf(fresh, name).registry, r2.url, name);
    const unlabelled = (lock: Lock): Lock => {
      const copy = structuredClone(lock);
      for (const resolution of Object.values(copy.packages)) if ("registry" in resolution.source) resolution.source.registry = "";
      return copy;
    };
    assert.deepEqual(unlabelled(again), unlabelled(fresh));

    // The built-in spec package's resolution, made from the seed offline,
    // records the registry it was resolved at, and keeps the one a lock
    // records at its version and checksum; neither registry is asked.
    const pkg = builtinPackage();
    const builtinText = requestsYaml({ "sublang/playbooks": { version: `^${pkg.version}` } });
    const seeded = compositeRegistry(builtinRegistrySource({ store: home.store, cacheDir: home.cache, url: two.url, shipped: pkg }), two);
    r1.script.clearRequests();
    r2.script.clearRequests();
    const resolvedThere = await resolveAt(seeded, undefined, builtinText);
    assert.equal(registrySourceOf(resolvedThere, "sublang/playbooks").registry, r2.url);
    const recorded = builtinLock(pkg, r1.url, builtinText);
    const kept = await resolveAt(seeded, recorded, builtinText);
    assert.deepEqual(registrySourceOf(kept, "sublang/playbooks"), registrySourceOf(recorded, "sublang/playbooks"));
    assert.deepEqual([r1.script.requests, r2.script.requests], [[], []]);
  } finally {
    await Promise.all([r1.close(), r2.close()]);
  }
});

test("environments-22: skills and playbooks export to agent folders, the user's home and the launcher", async () => {
  await publish(manifestOf("acme/kit2", "1.0.0", {
    lint: { kind: "skill", language: "en" },
    fmt: { kind: "skill", language: "en" },
    ship: { kind: "playbook", language: "en" },
  }), { ...skillFiles("lint", "en", "the project's lint"), ...skillFiles("fmt"), ...playbookFiles("ship") });
  await publish(manifestOf("acme/mine", "1.0.0", {
    lint: { kind: "skill", language: "en" },
    "own-pb": { kind: "playbook", language: "en" },
  }), { ...skillFiles("lint", "en", "my own lint"), ...playbookFiles("own-pb") });

  const scratch = scratchDir("spex-export-");
  const { git } = hermeticGit(scratch);
  const home = makeHome("acme/kit2-spex");
  const workingFolder = join(scratch, "project");
  git(scratch, ["init", "--quiet", "-b", "main", workingFolder]);
  await makeRelease(join(workingFolder, "tools", "walk"), manifestOf("acme/walker", "0.1.0", { walk: { kind: "playbook", language: "en" }, walker: { kind: "spec", language: "en" } }), { ...playbookFiles("walk"), "specs/en/walker.md": specText("walker") });
  const userHome = join(scratch, "user");
  const projectKey = "acme/kit2-spex";
  const ownKey = "me/me-spex";
  const ownClone = cloneOf(home, ownKey);

  const projectText = requestsYaml({ "acme/kit2": { version: "^1.0.0", alias: { fmt: "format-code" } }, "acme/walker": { path: "tools/walk" } });
  const projectLock = locked(await resolveText(home.clone, projectText, { workingFolder }));
  const base = { store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache) };
  await installAsOnDisk({ ...base, root: home.clone, lock: projectLock, pathRoot: workingFolder });
  const report = await exportEnvironment({ root: home.clone, lock: projectLock, workingFolder, userHome: null, agents: ["claude", "codex"] });
  assert.deepEqual(report.skills, ["acme-walker", "format-code", "lint", "ship", "walk"]);
  // The table names every agent Spex drives (environments-16), and a
  // working folder receives every project-level folder whatever agents
  // the device has: Claude Code's, and the one the other four share.
  assert.deepEqual(Object.keys(AGENT_FOLDERS).sort(), [...KNOWN_PLAYER_ADAPTERS].sort());
  // Each agent's project- and user-level folders are the ones Cligent
  // publishes for its runtime (DR-130).
  for (const [agent, folders] of Object.entries(AGENT_FOLDERS)) {
    assert.deepEqual({ project: folders.project, user: folders.user }, { ...getNativeSkillSupport(agent)?.folders }, agent);
  }
  assert.deepEqual(report.folders, [
    { agents: ["claude"], level: "project", dir: join(workingFolder, ".claude/skills") },
    { agents: ["codex", "gemini", "kimi", "opencode"], level: "project", dir: join(workingFolder, ".agents/skills") },
  ]);
  // A playbook's generated skill goes only where Claude Code reads.
  const playbooks = ["ship", "walk"];
  for (const name of report.skills) {
    assert.ok(existsSync(join(home.clone, ".spex", "skills", name, "SKILL.md")), name);
    assert.ok(existsSync(join(workingFolder, ".claude/skills", name, "SKILL.md")), name);
    assert.equal(existsSync(join(workingFolder, ".agents/skills", name)), !playbooks.includes(name), name);
  }
  // An aliased skill is copied with its name rewritten; the verified file is not changed.
  assert.match(readFileSync(join(workingFolder, ".claude/skills/format-code/SKILL.md"), "utf8"), /^---\nname: format-code\n/);
  assert.match(readFileSync(join(workingFolder, ".agents/skills/format-code/SKILL.md"), "utf8"), /^---\nname: format-code\n/);
  assert.match(readFileSync(join(home.clone, ".spex/packages/acme/kit2/skills/en/fmt/SKILL.md"), "utf8"), /^---\nname: fmt\n/);
  // A name YAML would read as another type is written as a string, so an
  // agent reading the skill by its name finds the one it is exported under.
  const frontName = (text: string): unknown => (parseYaml(/^---\n([\s\S]*?)\n---\n/.exec(text)![1]!) as { name: unknown }).name;
  for (const odd of ["true", "null", "123"]) {
    assert.equal(frontName(rewriteSkillName(skillText("fmt"), odd)), odd);
    assert.equal(frontName(playbookSkill({ name: odd, id: "ship", packageName: "acme/kit2", version: "1.0.0" })), odd);
    assert.equal(frontName(specSkill({ name: odd, packageName: "acme/kit2", version: "1.0.0", file: "kit2.md" })), odd);
  }
  // Git ignores the exports, and no staging copy is left beside them.
  const exclude = readFileSync(join(workingFolder, ".git/info/exclude"), "utf8");
  for (const name of report.skills) assert.ok(exclude.includes(`/.claude/skills/${name}/`), name);
  for (const name of report.skills.filter((name) => !playbooks.includes(name))) assert.ok(exclude.includes(`/.agents/skills/${name}/`), name);
  assert.equal(git(workingFolder, ["status", "--porcelain", "--untracked-files=all", "--", ".claude", ".agents"]), "");
  const stagingLeft = (): string[] => [".claude", ".agents"].flatMap((parent) => readdirSync(join(workingFolder, parent)).filter((name) => name.startsWith(".spex-staging-")));
  assert.deepEqual(stagingLeft(), []);
  // A re-export of the same lock leaves each unchanged skill's files as
  // they were, and a changed one stands whole again (environments-30).
  const lintFile = (folder: string): string => join(workingFolder, folder, "lint", "SKILL.md");
  const before = { claude: statSync(lintFile(".claude/skills")).ino, agents: statSync(lintFile(".agents/skills")).ino };
  writeFileSync(lintFile(".agents/skills"), "edited meanwhile\n");
  await exportEnvironment({ root: home.clone, lock: projectLock, workingFolder, userHome: null, agents: ["claude"] });
  assert.equal(statSync(lintFile(".claude/skills")).ino, before.claude, "an unchanged skill is left as it stands");
  assert.ok(readFileSync(lintFile(".agents/skills")).equals(readFileSync(join(home.clone, ".spex/skills/lint/SKILL.md"))), "a changed skill is replaced whole");
  assert.deepEqual(stagingLeft(), []);
  // Where renaming the new copy in fails, the replaced skill is put back.
  const exportProject = (rename?: (from: string, to: string) => void) =>
    exportEnvironment({ root: home.clone, lock: projectLock, workingFolder, userHome: null, agents: ["claude"], ...(rename ? { rename } : {}) });
  writeFileSync(lintFile(".agents/skills"), "edited once more\n");
  await assert.rejects(exportProject((from, to) => {
    if (from.includes(`${sep}new${sep}`)) throw new Error("injected rename failure");
    renameSync(from, to);
  }), /injected rename failure/);
  assert.equal(readFileSync(lintFile(".agents/skills"), "utf8"), "edited once more\n");
  assert.deepEqual(stagingLeft(), []);
  await exportProject();
  assert.ok(readFileSync(lintFile(".agents/skills")).equals(readFileSync(join(home.clone, ".spex/skills/lint/SKILL.md"))), "the next export replaces it");
  if (process.platform !== "win32" && process.getuid?.() !== 0) {
    // Where a changed skill cannot be moved, the previous one stands
    // whole: it is replaced by a rename, never deleted first.
    writeFileSync(lintFile(".agents/skills"), "edited again\n");
    chmodSync(join(workingFolder, ".agents/skills"), 0o555);
    try {
      await assert.rejects(exportEnvironment({ root: home.clone, lock: projectLock, workingFolder, userHome: null, agents: ["claude"] }));
    } finally {
      chmodSync(join(workingFolder, ".agents/skills"), 0o755);
    }
    assert.equal(readFileSync(lintFile(".agents/skills"), "utf8"), "edited again\n");
    assert.deepEqual(stagingLeft(), []);
    await exportEnvironment({ root: home.clone, lock: projectLock, workingFolder, userHome: null, agents: ["claude"] });
    assert.ok(readFileSync(lintFile(".agents/skills")).equals(readFileSync(join(home.clone, ".spex/skills/lint/SKILL.md"))), "the next export replaces it");

    // A working folder whose .agents/skills links to its .claude/skills,
    // before that folder exists, has one folder: an export writes it
    // once, the playbook's skill included, and a second leaves it so.
    const linked = join(scratch, "linked");
    git(scratch, ["init", "--quiet", "-b", "main", linked]);
    mkdirSync(join(linked, ".agents"), { recursive: true });
    symlinkSync("../.claude/skills", join(linked, ".agents/skills"));
    for (let pass = 0; pass < 2; pass += 1) {
      const once = await exportEnvironment({ root: home.clone, lock: projectLock, workingFolder: linked, userHome: null, agents: [] });
      assert.deepEqual(once.folders, [{ agents: ["claude", "codex", "gemini", "kimi", "opencode"], level: "project", dir: join(linked, ".claude/skills") }]);
      assert.deepEqual(once.removed, []);
      for (const name of ["format-code", "lint", "ship"]) assert.ok(existsSync(join(linked, ".claude/skills", name, "SKILL.md")), `${name} after export ${pass + 1}`);
    }
    // A folder the reader put there under an exported name stays as it
    // is, named under both of the folder's names (environments-8).
    const linkedTheirs = join(scratch, "linked-theirs");
    git(scratch, ["init", "--quiet", "-b", "main", linkedTheirs]);
    mkdirSync(join(linkedTheirs, ".claude/skills/lint"), { recursive: true });
    writeFileSync(join(linkedTheirs, ".claude/skills/lint/SKILL.md"), "the reader's own lint\n");
    mkdirSync(join(linkedTheirs, ".agents"), { recursive: true });
    symlinkSync("../.claude/skills", join(linkedTheirs, ".agents/skills"));
    const linkedReport = await exportEnvironment({ root: home.clone, lock: projectLock, workingFolder: linkedTheirs, userHome: null, agents: [] });
    assert.deepEqual(linkedReport.skipped, [{ name: "lint", folder: ".claude/skills" }, { name: "lint", folder: ".agents/skills" }]);
    assert.equal(readFileSync(join(linkedTheirs, ".claude/skills/lint/SKILL.md"), "utf8"), "the reader's own lint\n");
    assert.ok(existsSync(join(linkedTheirs, ".claude/skills/format-code/SKILL.md")));
  }
  // The generated skill names the spec package, version and id; its
  // description and its last sentence send a player back to its step.
  const ship = readFileSync(join(workingFolder, ".claude/skills/ship/SKILL.md"), "utf8");
  const shipFront = parseYaml(/^---\n([\s\S]*?)\n---\n/.exec(ship)![1]!) as Record<string, string>;
  assert.deepEqual(Object.keys(shipFront), ["name", "description"]);
  assert.equal(shipFront.name, "ship");
  assert.equal(shipFront.description, "Starts the ship playbook of acme/kit2 through Spex in this working folder. Not for an agent already playing a role in this or any playbook; that agent does the step it was given.");
  assert.ok(shipFront.description!.length <= 1024);
  assert.match(ship, /`ship`.*`acme\/kit2`.*`1\.0\.0`.*through Spex in this working folder/s);
  assert.match(ship, /\n\nIf you are already inside a Spex session as a player of a playbook, given a role and a step, this skill does not apply: do the step you were given\.\n$/);
  // A path source's spec stands as a generated skill: the working
  // folder's spec file byte for byte, beside a SKILL.md naming the
  // spec package's org, name, version and description.
  const walkerDir = join(workingFolder, ".claude/skills/acme-walker");
  assert.deepEqual(readdirSync(walkerDir).sort(), ["SKILL.md", "walker.md"]);
  assert.ok(readFileSync(join(walkerDir, "walker.md")).equals(readFileSync(join(workingFolder, "tools/walk/specs/en/walker.md"))));
  const walker = readFileSync(join(walkerDir, "SKILL.md"), "utf8");
  const walkerFront = parseYaml(/^---\n([\s\S]*?)\n---\n/.exec(walker)![1]!) as Record<string, string>;
  assert.deepEqual(Object.keys(walkerFront), ["name", "description"]);
  assert.equal(walkerFront.name, "acme-walker");
  assert.match(walkerFront.description!, /acme\/walker 0\.1\.0: The acme\/walker spec package\. Read walker\.md beside this skill\.$/);
  assert.match(walker, /`acme\/walker` — org `acme`, name `walker`, version `0\.1\.0`: The acme\/walker spec package/);
  assert.match(walker, /Its spec is `walker\.md` beside this file/);

  // Skills from the global environment go to the user's home; a name the project
  // also exports stands in both, each from where it came.
  const ownText = requestsYaml({ "acme/mine": { version: "^1.0.0" } });
  const ownLock = locked(await resolveText(ownClone, ownText));
  await installAsOnDisk({ ...base, root: ownClone, lock: ownLock, pathRoot: null });
  const ownReport = await exportEnvironment({ root: ownClone, lock: ownLock, workingFolder: null, userHome, agents: ["claude"] });
  assert.deepEqual(ownReport.folders, [{ agents: ["claude"], level: "user", dir: join(userHome, ".claude/skills") }]);
  assert.match(readFileSync(join(userHome, ".claude/skills/lint/SKILL.md"), "utf8"), /my own lint/);
  // The user-level folder the other four share is written only where
  // the device has one of them; the playbook's skill stays out of it.
  assert.equal(existsSync(join(userHome, ".agents")), false);
  const withKimi = await exportEnvironment({ root: ownClone, lock: ownLock, workingFolder: null, userHome, agents: ["claude", "kimi"] });
  assert.deepEqual(withKimi.folders.map((folder) => folder.dir), [join(userHome, ".claude/skills"), join(userHome, ".agents/skills")]);
  assert.match(readFileSync(join(userHome, ".agents/skills/lint/SKILL.md"), "utf8"), /my own lint/);
  assert.equal(existsSync(join(userHome, ".agents/skills/own-pb")), false);
  assert.ok(existsSync(join(userHome, ".claude/skills/own-pb/SKILL.md")));
  // A folder the reader put in a user-level folder under an exported
  // name stays as it is, the skill standing in the other folder, and
  // the export names that folder as the table does (environments-8).
  const otherHome = join(scratch, "other-user");
  mkdirSync(join(otherHome, ".agents/skills/lint"), { recursive: true });
  writeFileSync(join(otherHome, ".agents/skills/lint/SKILL.md"), "the reader's own lint\n");
  const shadowed = await exportEnvironment({ root: ownClone, lock: ownLock, workingFolder: null, userHome: otherHome, agents: ["claude", "kimi"] });
  assert.deepEqual(shadowed.skipped, [{ name: "lint", folder: "~/.agents/skills" }]);
  assert.deepEqual(shadowed.missing, []);
  assert.equal(readFileSync(join(otherHome, ".agents/skills/lint/SKILL.md"), "utf8"), "the reader's own lint\n");
  assert.match(readFileSync(join(otherHome, ".claude/skills/lint/SKILL.md"), "utf8"), /my own lint/);
  assert.match(readFileSync(join(workingFolder, ".claude/skills/lint/SKILL.md"), "utf8"), /the project's lint/);

  // A session hands the launcher the project's playbook, the global
  // environment's where the project lacks it, the path source's in the folder.
  const project = { repository: projectKey, locations: moduleLocations(projectLock, home.clone, workingFolder) };
  const own = { repository: ownKey, locations: moduleLocations(ownLock, ownClone, null) };
  const launch = launchModules(["ship", "own-pb", "walk"], project, own);
  assert.ok(launch.ok);
  if (launch.ok) {
    assert.equal(launch.modules.get("ship")!.module, join(home.clone, ".spex/packages/acme/kit2/playbooks/en/ship/ship.playbook/ship.registry.mjs"));
    assert.equal(launch.modules.get("ship")!.repository, projectKey);
    assert.equal(launch.modules.get("own-pb")!.repository, ownKey);
    assert.equal(launch.modules.get("walk")!.module, join(workingFolder, "tools/walk/playbooks/en/walk/walk.playbook/walk.registry.mjs"));
    for (const location of launch.modules.values()) assert.ok(location.present);
    const loaded = (await import(pathToFileURL(launch.modules.get("ship")!.module).href)) as { default: { id: string } };
    assert.equal(loaded.default.id, "ship");
  }
  assert.deepEqual(launchModules(["ship", "ghost"], project, own), { ok: false, errors: [{ playbook: "ghost", repository: projectKey }] });

  // A re-export removes a skill the lock no longer selects and leaves a reader's.
  mkdirSync(join(workingFolder, ".claude/skills/mine"), { recursive: true });
  writeFileSync(join(workingFolder, ".claude/skills/mine/SKILL.md"), skillText("mine"));
  const narrowed = locked(await resolveText(home.clone, requestsYaml({ "acme/kit2": { version: "^1.0.0", select: [{ artifact: "ship" }, { artifact: "fmt" }], alias: { fmt: "format-code" } } }), { workingFolder }));
  await installAsOnDisk({ ...base, root: home.clone, lock: narrowed, pathRoot: workingFolder });
  const again = await exportEnvironment({ root: home.clone, lock: narrowed, workingFolder, userHome: null, agents: ["claude"] });
  assert.deepEqual(again.removed.sort(), ["acme-walker", "lint", "walk"]);
  assert.equal(existsSync(join(workingFolder, ".claude/skills/lint")), false);
  assert.equal(existsSync(join(workingFolder, ".agents/skills/lint")), false);
  assert.ok(existsSync(join(workingFolder, ".claude/skills/mine/SKILL.md")));
  assert.ok(!readFileSync(join(workingFolder, ".git/info/exclude"), "utf8").includes("/.claude/skills/lint/"));

  // Exported again, the skill finds a folder the reader put in
  // `.agents/skills` under its name: that folder stays byte for byte,
  // the skill stands in `.claude/skills`, and the export names it.
  mkdirSync(join(workingFolder, ".agents/skills/lint"), { recursive: true });
  writeFileSync(join(workingFolder, ".agents/skills/lint/SKILL.md"), "the reader's own lint\n");
  const widenedLock = locked(await resolveText(home.clone, projectText, { workingFolder }));
  await installAsOnDisk({ ...base, root: home.clone, lock: widenedLock, pathRoot: workingFolder });
  const widened = await exportEnvironment({ root: home.clone, lock: widenedLock, workingFolder, userHome: null, agents: ["claude"] });
  assert.deepEqual(widened.skipped, [{ name: "lint", folder: ".agents/skills" }]);
  assert.deepEqual(widened.missing, []);
  assert.equal(readFileSync(join(workingFolder, ".agents/skills/lint/SKILL.md"), "utf8"), "the reader's own lint\n");
  assert.match(readFileSync(join(workingFolder, ".claude/skills/lint/SKILL.md"), "utf8"), /the project's lint/);
  const widenedExclude = readFileSync(join(workingFolder, ".git/info/exclude"), "utf8");
  assert.ok(widenedExclude.includes("/.claude/skills/lint/"));
  assert.ok(!widenedExclude.includes("/.agents/skills/lint/"), "the reader's folder is not Spex's to exclude");
  // A working folder lacking the path source exports the rest and names it.
  const bare = join(scratch, "bare");
  git(scratch, ["init", "--quiet", "-b", "main", bare]);
  const lacking = await exportEnvironment({ root: home.clone, lock: widenedLock, workingFolder: bare, userHome: null, agents: ["claude"] });
  assert.deepEqual(lacking.missing, ["acme/walker"]);
  assert.deepEqual(lacking.skipped, []);
  assert.ok(existsSync(join(bare, ".claude/skills/lint/SKILL.md")));
  assert.equal(existsSync(join(bare, ".claude/skills/walk")), false);
  // A path source whose manifest still declares a playbook its folder
  // lacks: no skill runs that playbook, its spec still stands, and the
  // export names the spec package (environments-8).
  const gutted = join(scratch, "gutted");
  git(scratch, ["init", "--quiet", "-b", "main", gutted]);
  await makeRelease(join(gutted, "tools", "walk"), manifestOf("acme/walker", "0.1.0", { walk: { kind: "playbook", language: "en" }, walker: { kind: "spec", language: "en" } }), { "specs/en/walker.md": specText("walker") });
  const gap = await exportEnvironment({ root: home.clone, lock: widenedLock, workingFolder: gutted, userHome: null, agents: ["claude"] });
  assert.deepEqual(gap.missing, ["acme/walker"]);
  assert.ok(!gap.skills.includes("walk"));
  assert.equal(existsSync(join(gutted, ".claude/skills/walk")), false);
  assert.ok(existsSync(join(gutted, ".claude/skills/acme-walker/walker.md")));
});

test("environments-23: the built-in spec package seeds, resolves offline, launches, and a newer release seeds beside the older", async () => {
  const home = makeHome();
  const shipped = builtinPackage();
  const seeded = await seedBuiltinPackage(home.store, home.cache, shipped);
  for (const file of seeded.files) assert.ok(home.store.has(file.sha256), file.path);
  assert.ok(existsSync(join(home.cache, "builtins", `${shipped.version}.json`)));

  // No registry is reachable.
  const offline = new RegistryClient({ url: "http://127.0.0.1:9" });
  const source = (): ReturnType<typeof compositeRegistry> =>
    compositeRegistry(builtinRegistrySource({ store: home.store, cacheDir: home.cache, shipped }), offline);
  const text = requestsYaml({ "sublang/playbooks": { version: `^${shipped.version}` } });
  const ownClone = cloneOf(home, "me/me-spex");
  const projectClone = cloneOf(home, "acme/fresh-spex");
  const locks: Record<string, Lock> = {};
  for (const clone of [ownClone, projectClone]) {
    const lock = locked(await resolveText(clone, text, { through: source() }));
    assert.deepEqual(lock.packages["sublang/playbooks"]!.source, { registry: offline.url, version: shipped.version, checksum: seeded.checksum });
    assert.deepEqual(Object.keys(lock.packages["sublang/playbooks"]!.artifacts), ["branch", "code", "decide", "dev", "inspect", "pr", "review"]);
    await writeLock(join(clone, "spex.lock"), lock);
    const report = await installAsOnDisk({ root: clone, lock, store: home.store, cache: home.cache, registry: source(), git: gitSource(home.cache), pathRoot: null });
    assert.deepEqual(report.installed, ["sublang/playbooks"]);
    locks[clone] = lock;
  }

  // Every built-in playbook loads from the installed spec package.
  const locations = moduleLocations(locks[projectClone]!, projectClone, null);
  assert.deepEqual([...locations.keys()].sort(), ["branch", "code", "decide", "dev", "inspect", "pr", "review"]);
  for (const [id, location] of locations) {
    assert.ok(location.builtin && location.present, id);
    assert.ok(location.module.startsWith(join(projectClone, ".spex", "packages", "sublang", "playbooks", "playbooks", "en", id)), location.module);
    const entry = ((await import(pathToFileURL(location.module).href)) as { default: unknown }).default;
    assert.ok(isValidRegistryEntry(entry), id);
    assert.equal((entry as { id: string }).id, id);
  }

  // A newer built-in release seeds beside the older; neither lock changes.
  const lockTexts = [ownClone, projectClone].map((clone) => readFileSync(join(clone, "spex.lock"), "utf8"));
  const [major, minor] = shipped.version.split(".").map(Number);
  const newerVersion = `${major}.${minor! + 1}.0`;
  const newerDir = join(scratchDir("spex-builtin-"), newerVersion);
  cpSync(shipped.dir, newerDir, { recursive: true });
  writeFileSync(join(newerDir, "meta.yaml"), readFileSync(join(newerDir, "meta.yaml"), "utf8").replace(`version: ${shipped.version}`, `version: ${newerVersion}`));
  await seedBuiltinPackage(home.store, home.cache, { name: "sublang/playbooks", version: newerVersion, dir: newerDir });
  const index = await source().index("sublang/playbooks");
  assert.deepEqual(index.versions.map((entry) => entry.version), [shipped.version, newerVersion]);
  assert.deepEqual([ownClone, projectClone].map((clone) => readFileSync(join(clone, "spex.lock"), "utf8")), lockTexts);
  for (const clone of [ownClone, projectClone]) {
    const report = await installAsOnDisk({ root: clone, lock: (await readLock(join(clone, "spex.lock")))!, store: home.store, cache: home.cache, registry: source(), git: gitSource(home.cache), pathRoot: null });
    assert.equal(report.unchanged, true);
  }
  // A new environment takes the newer release; the store keeps both while locks select them.
  const newer = locked(await resolveText(cloneOf(home, "acme/later-spex"), text, { through: source() }));
  assert.equal((newer.packages["sublang/playbooks"]!.source as { version: string }).version, newerVersion);
  assert.deepEqual(home.store.gc(lockStoreKeys([...Object.values(locks), newer])).length, 0);
});
