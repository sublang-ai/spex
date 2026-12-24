// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// An install with no engine (cli-14, environments-7): the command line
// installs files and prepares nothing, so a playbook artifact's installed
// folder and a path source's folder hold exactly the release's files, no
// engine link beside them; the same install given an engine hands it
// each playbook folder, so the engine alone decides.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

import { fileVersion, WrongEntryError } from "../files.js";
import { writeExcludeBlock } from "./exports.js";
import { makeRelease, startStandinRegistry, type ReleaseFixture, type StandinRegistry } from "../../testing/index.js";
import {
  compilerHistoryExcludes,
  ContentStore,
  defaultRunGit,
  gitSource,
  ENGINE_LINKS_EXCLUDE,
  install,
  InstallError,
  LinkedSpexDirError,
  LockError,
  readLock,
  parseRequests,
  prepareEnvironment,
  publishRelease,
  RegistryClient,
  resolve,
  sha256Hex,
  writeLock,
  type InstallEngine,
} from "./index.js";

const scratches: string[] = [];
const scratch = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratches.push(dir);
  return dir;
};

let registry: StandinRegistry;
let client: RegistryClient;

before(async () => {
  registry = await startStandinRegistry({ dir: scratch("spex-cli-standin-") });
  client = new RegistryClient({ url: registry.url });
  const dir = join(scratch("spex-cli-release-"), "release");
  await makeRelease(dir, manifestOf("acme/ship-kit", "1.0.0", { ship: { kind: "playbook", language: "en" } }), playbookFiles("ship"));
  await publishRelease(registry.publisher("acme"), dir);
});

after(async () => {
  await registry.close();
  for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

function manifestOf(name: string, version: string, artifacts: Record<string, unknown>): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return { format: 3, org, name: pkg, version, description: `The ${name} spec package`, license: "Apache-2.0", main: Object.entries(artifacts).map(([id, value]) => `${(value as { kind: string }).kind}s/${id}`) };
}

function playbookFiles(id: string): Record<string, ReleaseFixture> {
  return {
    [`playbooks/${id}/${id}.md`]: `# ${id}\n\nRoles:\n\n- Worker\n`,
    [`playbooks/${id}/${id}.registry.mjs`]: `export default { id: ${JSON.stringify(id)} };\n`,
  };
}

/** Every file under a folder by its path there, `/`-separated. */
function filesUnder(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out[relative(dir, path).split("\\").join("/")] = readFileSync(path, "utf8");
  }
  return out;
}

interface Environment {
  workingFolder: string;
  base: Omit<Parameters<typeof install>[0], "lockVersion" | "engine">;
}

/** An install expecting `spex.lock` at the version it stands at now. */
const installAsOnDisk = (env: Environment, engine?: InstallEngine): ReturnType<typeof install> =>
  install({ ...env.base, ...(engine ? { engine } : {}), lockVersion: fileVersion(join(env.workingFolder, "spex.lock")) });

/** A home and a Git working folder whose environment, at its root,
 * requests `acme/ship-kit` from the stand-in and `acme/local-kit` by
 * path, resolved and locked. */
async function environment(): Promise<Environment> {
  const home = scratch("spex-cli-home-");
  const workingFolder = scratch("spex-cli-wf-");
  execFileSync("git", ["init", "--quiet", workingFolder]);
  await makeRelease(join(workingFolder, "tools", "local"), manifestOf("acme/local-kit", "0.1.0", { walk: { kind: "playbook", language: "en" } }), playbookFiles("walk"));
  const text = `format: 2\npackages:\n  acme/ship-kit: {"version":"^1.0.0"}\n  acme/local-kit: {"path":"tools/local"}\n`;
  writeFileSync(join(workingFolder, "spex.yaml"), text);
  const cache = join(home, "cache");
  const git = gitSource(cache);
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: workingFolder, git });
  if (!result.ok) assert.fail(`resolution failed: ${JSON.stringify(result.conflicts)}`);
  await writeLock(join(workingFolder, "spex.lock"), result.lock);
  return {
    workingFolder,
    base: { root: workingFolder, lock: result.lock, store: new ContentStore(home), cache, registry: client, git, pathRoot: workingFolder },
  };
}

test("environments-70: an exact install never asks an unrelated default even if it holds the matching release", async () => {
  const env = await environment();
  const source = env.base.lock.packages["acme/ship-kit"]!.source;
  assert.ok("registry" in source);
  const file = join(env.workingFolder, "spex.lock");
  registry.script.clearRequests();
  source.registry = "https://elsewhere.invalid";
  await writeLock(file, env.base.lock);
  await assert.rejects(installAsOnDisk(env), (error) => error instanceof InstallError && error.message.includes(`spex.lock records it from "https://elsewhere.invalid", and this install has no registry for that origin, so none is asked`));
  assert.deepEqual(registry.script.requests, []);

  source.registry = registry.url;
  await writeLock(file, env.base.lock);
  const valid = readFileSync(file, "utf8");
  for (const recorded of ["no address", `${registry.url.toUpperCase()}/`, `${registry.url}/path`]) {
    // Malformed persisted inputs fail at the lock reader, before installation.
    const invalid = valid.replace(`registry: ${registry.url}`, `registry: ${JSON.stringify(recorded)}`);
    assert.notEqual(invalid, valid);
    writeFileSync(file, invalid);
    await assert.rejects(readLock(file), (error) => error instanceof LockError && /registry is not a canonical origin/.test(error.message));
    assert.equal(readFileSync(file, "utf8"), invalid);
    assert.deepEqual(registry.script.requests, []);
  }
  await writeLock(file, env.base.lock);
  assert.deepEqual((await installAsOnDisk(env)).installed, ["acme/ship-kit"]);
  assert.equal(registry.script.requests[0], "GET /api/v1/packages/acme/ship-kit/1.0.0");
});

test("environments-100: a host's install names a link at .spex, whatever it leads to", { skip: process.platform === "win32" }, async () => {
  const env = await environment();
  await installAsOnDisk(env);
  const own = join(env.workingFolder, ".spex");
  const theirs = join(env.workingFolder, "theirs");
  // The folder holds the very tree the lock asks for.
  renameSync(own, theirs);
  const tree = filesUnder(theirs);
  for (const to of ["theirs", "theirs/.gitignore", ".spex", "nothing"]) {
    symlinkSync(to, own);
    await assert.rejects(installAsOnDisk(env), (error) => error instanceof InstallError && error.cause instanceof LinkedSpexDirError
      && error.cause.path === own && error.message.includes("replace the link with a folder, or remove it"), `[environments-99] a link to ${to}`);
    assert.equal(readlinkSync(own), to, "[environments-99] the link stays");
    assert.deepEqual(filesUnder(theirs), tree, "[environments-99] what it leads to stays");
    assert.equal(existsSync(join(env.workingFolder, "nothing")), false);
    rmSync(own);
  }
});

test("environments-100: a host's install names a file at .spex, or a folder where it keeps a file there", async () => {
  const env = await environment();
  await installAsOnDisk(env);
  const own = join(env.workingFolder, ".spex");
  const cases = [
    { at: own, kind: "a file", needs: "folder" },
    { at: join(own, ".gitignore"), kind: "a folder", needs: "file" },
    { at: join(own, "packages.lock"), kind: "a folder", needs: "file" },
  ];
  for (const { at, kind, needs } of cases) {
    const theirs = join(at, "theirs");
    rmSync(at, { recursive: true, force: true });
    if (needs === "folder") writeFileSync(at, "keep me\n");
    else {
      mkdirSync(at, { recursive: true });
      writeFileSync(theirs, "keep me\n");
      // The lock is taken only for a tree to replace.
      rmSync(join(own, "packages"), { recursive: true, force: true });
    }
    await assert.rejects(installAsOnDisk(env), (error) => error instanceof InstallError && error.cause instanceof WrongEntryError
      && error.cause.path === at && error.cause.kind === kind && error.cause.needs === needs
      && error.message === `installing failed; the last files stay: ${at} is ${kind} where Spex needs a ${needs}: move it aside`, `[environments-99] ${at}`);
    assert.equal(readFileSync(needs === "folder" ? at : theirs, "utf8"), "keep me\n", "[environments-99] what stands there stays");
    rmSync(at, { recursive: true });
  }
  assert.deepEqual((await installAsOnDisk(env)).installed, ["acme/ship-kit"]);
});

test("environments-100: a link at the installed files is replaced, wherever it leads", { skip: process.platform === "win32" }, async () => {
  const env = await environment();
  await installAsOnDisk(env);
  const installed = join(env.workingFolder, ".spex", "packages");
  const theirs = join(env.workingFolder, "theirs");
  mkdirSync(theirs);
  writeFileSync(join(theirs, "keep"), "keep me\n");
  for (const to of [theirs, "packages", "nothing"]) {
    rmSync(installed, { recursive: true });
    symlinkSync(to, installed);
    assert.deepEqual((await installAsOnDisk(env)).installed, ["acme/ship-kit"], `[environments-99] a link to ${to}`);
    assert.ok(lstatSync(installed).isDirectory(), "[environments-99] the installed files stand in its place");
    assert.deepEqual(readdirSync(theirs), ["keep"], "[environments-99] what it leads to stays");
  }
});

test("cli-14: an install with no engine places the release's files and prepares or links nothing", async (t) => {
  const env = await environment();
  // A link or an exclude tried without an engine is logged, not thrown.
  const logged = t.mock.method(console, "error", () => {});
  const local = join(env.workingFolder, "tools", "local");
  const localBefore = filesUnder(local);

  const report = await installAsOnDisk(env);
  assert.deepEqual(report.installed, ["acme/ship-kit"]);
  assert.deepEqual(report.engineKept, []);

  const installed = join(env.workingFolder, ".spex", "packages", "acme", "ship-kit");
  assert.equal(readFileSync(join(env.workingFolder, ".spex", ".gitignore"), "utf8"), "*\n", "[environments-26] .spex/ ignores everything in it");
  const ship = join(installed, "playbooks", "ship");
  assert.deepEqual(filesUnder(ship), Object.fromEntries(Object.entries(playbookFiles("ship")).map(([path, text]) => [path.slice("playbooks/ship/".length), text])),
    "the installed playbook folder holds the release's files alone");
  assert.equal(existsSync(join(ship, "node_modules")), false, "no engine link in the installed playbook");
  assert.deepEqual(filesUnder(local), localBefore, "the path source is left as it is");
  assert.equal(existsSync(join(local, "playbooks", "walk", "node_modules")), false, "no engine link in the path source");
  const exclude = join(env.workingFolder, ".git", "info", "exclude");
  assert.ok(!existsSync(exclude) || !readFileSync(exclude, "utf8").includes(ENGINE_LINKS_EXCLUDE), "no engine links excluded where none is made");

  // Installed already: an install finding the tree in place prepares nothing either.
  const again = await installAsOnDisk(env);
  assert.equal(again.unchanged, true);
  assert.deepEqual(again.engineKept, []);
  assert.equal(existsSync(join(ship, "node_modules")), false);
  assert.deepEqual(logged.mock.calls.map((call) => call.arguments.join(" ")), [], "nothing was tried and logged");
});

test("cli-14: the same install given an engine hands it every playbook folder", async () => {
  const env = await environment();
  const prepared: string[] = [];
  const linked: string[] = [];
  const engine: InstallEngine = {
    // Prepared where the install stages it, before the swap.
    prepare: async (folder, id) => { prepared.push(`${folder.split(/[\\/]/).slice(-4).join("/")}#${id}`); return null; },
    link: (folder) => { linked.push(relative(env.workingFolder, folder).split("\\").join("/")); },
  };
  const report = await installAsOnDisk(env, engine);
  assert.deepEqual(report.installed, ["acme/ship-kit"]);
  assert.deepEqual(prepared, ["acme/ship-kit/playbooks/ship#ship"]);
  assert.deepEqual(linked, ["tools/local/playbooks/walk"]);
});

test("environments-105: an install given an engine lists the compiler's history under its path sources in Git's exclude, apart from the engine links", async (t) => {
  const env = await environment();
  const logged = t.mock.method(console, "error", () => {});
  const local = join(env.workingFolder, "tools", "local");
  // What a compile leaves in a playbook folder: its history at either
  // depth, and beside it the artifact and the compiler's two records.
  const history = ["walk.playbook/.slc/attempts/1/events.jsonl", "walk.playbook/.slc-verify/verify.js", ".slc/latest", "support/.slc-verify/check.js"];
  const others = ["walk.playbook/walk.fsm.ts", "walk.playbook/package.json", "walk.playbook/build-manifest.json", "support/slc/notes.md"];
  // The same folder names where no release omits them: elsewhere in the
  // path source, and under a `playbooks/` folder outside it.
  const elsewhere = ["tools/local/skills/help/playbooks/walk/.slc/data.txt", "tools/local/skills/help/.slc-verify/data.txt", "playbooks/walk/.slc/data.txt", "tools/playbooks/walk/.slc-verify/data.txt"];
  mkdirSync(join(local, "skills", "help"), { recursive: true });
  writeFileSync(join(local, "skills", "help", "SKILL.md"), "---\nname: help\ndescription: Help\n---\n");
  for (const path of [...[...history, ...others].map((path) => `tools/local/playbooks/walk/${path}`), ...elsewhere]) {
    mkdirSync(dirname(join(env.workingFolder, path)), { recursive: true });
    writeFileSync(join(env.workingFolder, path), "compiled\n");
  }
  const status = (...paths: string[]): string[] => execFileSync("git", ["-C", env.workingFolder, "status", "--porcelain", "--untracked-files=all", "--", ...paths], { encoding: "utf8" })
    .split("\n").filter(Boolean).map((line) => line.slice(3)).sort();
  const reported = (): string[] => status("tools/local/playbooks/walk").map((path) => path.replace("tools/local/playbooks/walk/", ""));
  const release = ["walk.md", "walk.registry.mjs"];
  const exclude = join(env.workingFolder, ".git", "info", "exclude");
  const blocks = (): string => (existsSync(exclude) ? readFileSync(exclude, "utf8") : "");
  const linksBlock = `# >>> spex engine links (managed by Spex; do not edit)\n${ENGINE_LINKS_EXCLUDE}\n# <<< spex engine links\n`;
  const historyBlock = "# >>> spex compiler history (managed by Spex; do not edit)\n/tools/local/playbooks/*/**/.slc/\n/tools/local/playbooks/*/**/.slc-verify/\n# <<< spex compiler history\n";

  // No engine: nothing is linked, so nothing is listed.
  await installAsOnDisk(env);
  assert.ok(!blocks().includes("compiler history") && !blocks().includes("engine links"));
  assert.deepEqual(reported(), [...history, ...others, ...release].sort(), "Git reports the history with the rest");

  // An engine: the history is listed in its own block and Git reports it no longer.
  const linked: string[] = [];
  const engine: InstallEngine = { prepare: async () => null, link: (folder) => { linked.push(relative(env.workingFolder, folder).split("\\").join("/")); } };
  await installAsOnDisk(env, engine);
  assert.ok(blocks().includes(linksBlock) && blocks().includes(historyBlock), blocks());
  assert.deepEqual(reported(), [...others, ...release].sort(), "the history is ignored at either depth, and nothing else");
  assert.deepEqual(status(...elsewhere), [...elsewhere].sort(), "the same names outside the source's playbook roots stay reported");
  assert.deepEqual(linked, ["tools/local/playbooks/walk"]);

  // A host writing or removing the engine links' block leaves the history's.
  writeExcludeBlock(env.workingFolder, [ENGINE_LINKS_EXCLUDE], "engine links");
  assert.ok(blocks().includes(linksBlock) && blocks().includes(historyBlock), blocks());
  writeExcludeBlock(env.workingFolder, [], "engine links");
  assert.ok(!blocks().includes("engine links") && blocks().includes(historyBlock));
  assert.deepEqual(reported(), [...others, ...release].sort());

  // A preparation writes the entries again once they are gone.
  writeExcludeBlock(env.workingFolder, [], "compiler history");
  assert.ok(!blocks().includes("compiler history"));
  await prepareEnvironment({ root: env.workingFolder, lock: env.base.lock, pathRoot: env.workingFolder, engine });
  assert.ok(blocks().includes(linksBlock) && blocks().includes(historyBlock), blocks());
  assert.deepEqual(logged.mock.calls.map((call) => call.arguments.join(" ")), []);

  // Two path sources in a folder treated as the global records
  // repository: one block holds both sources' entries, and neither is
  // refused for a `.slc/` file its release holds outside a playbook root.
  const records = scratch("spex-cli-records-");
  execFileSync("git", ["init", "--quiet", records]);
  for (const [path, name, id] of [["more/b[1]", "acme/a-kit", "run"], ["kits/a", "acme/b-kit", "walk"]] as const) {
    const folder = join(records, ...path.split("/"));
    await makeRelease(folder, manifestOf(name, "0.1.0", { [id]: { kind: "playbook", language: "en" } }), playbookFiles(id));
    for (const file of ["skills/help/SKILL.md", "skills/help/.slc/data.txt", "skills/help/playbooks/q/.slc-verify/data.txt", `playbooks/${id}/.slc/latest`]) {
      mkdirSync(dirname(join(folder, file)), { recursive: true });
      writeFileSync(join(folder, file), file.endsWith("SKILL.md") ? "---\nname: help\ndescription: Help\n---\n" : "compiled\n");
    }
  }
  // A folder the name of the source at `more/b[1]` would match as a pattern.
  mkdirSync(join(records, "more", "b1", "playbooks", "run", ".slc"), { recursive: true });
  writeFileSync(join(records, "more", "b1", "playbooks", "run", ".slc", "latest"), "compiled\n");
  const both = `format: 2\npackages:\n  acme/a-kit: {"path":"more/b[1]"}\n  acme/b-kit: {"path":"kits/a"}\n`;
  writeFileSync(join(records, "spex.yaml"), both);
  const resolved = await resolve({ requests: parseRequests(both), requestsText: both, registry: client, pathRoot: records, confined: true, git: env.base.git });
  if (!resolved.ok) assert.fail(`resolution failed: ${JSON.stringify(resolved.conflicts)}`);
  await writeLock(join(records, "spex.lock"), resolved.lock);
  linked.length = 0;
  const recordsLinked: string[] = [];
  await install({ ...env.base, root: records, lock: resolved.lock, pathRoot: records, confined: true, lockVersion: fileVersion(join(records, "spex.lock")),
    engine: { prepare: async () => null, link: (folder) => { recordsLinked.push(relative(records, folder).split("\\").join("/")); } } });
  assert.deepEqual(recordsLinked.sort(), ["kits/a/playbooks/walk", "more/b[1]/playbooks/run"]);
  assert.ok(readFileSync(join(records, ".git", "info", "exclude"), "utf8").includes([
    "# >>> spex compiler history (managed by Spex; do not edit)",
    "/kits/a/playbooks/*/**/.slc/", "/kits/a/playbooks/*/**/.slc-verify/",
    "/more/b\\[1]/playbooks/*/**/.slc/", "/more/b\\[1]/playbooks/*/**/.slc-verify/",
    "# <<< spex compiler history", "",
  ].join("\n")), readFileSync(join(records, ".git", "info", "exclude"), "utf8"));
  const inRecords = execFileSync("git", ["-C", records, "status", "--porcelain", "--untracked-files=all", "--", "kits", "more"], { encoding: "utf8" })
    .split("\n").filter(Boolean).map((line) => line.slice(3)).filter((path) => path.includes(".slc")).sort();
  assert.deepEqual(inRecords, [
    "kits/a/skills/help/.slc/data.txt", "kits/a/skills/help/playbooks/q/.slc-verify/data.txt",
    "more/b1/playbooks/run/.slc/latest",
    "more/b[1]/skills/help/.slc/data.txt", "more/b[1]/skills/help/playbooks/q/.slc-verify/data.txt",
  ], "each source's history is ignored, and nothing its release holds or another folder's");
  assert.deepEqual(logged.mock.calls.map((call) => call.arguments.join(" ")), []);

  // A working folder below its work tree's top, its path a pattern to
  // Git: its entries match that folder alone.
  for (const folder of ["s[u]b", "sub"]) {
    mkdirSync(join(env.workingFolder, folder, "kit", "playbooks", "walk", ".slc"), { recursive: true });
    writeFileSync(join(env.workingFolder, folder, "kit", "playbooks", "walk", ".slc", "latest"), "compiled\n");
  }
  assert.equal(writeExcludeBlock(join(env.workingFolder, "s[u]b"), compilerHistoryExcludes("kit"), "compiler history"), true);
  assert.ok(blocks().includes("# >>> spex compiler history /s[u]b/ (managed by Spex; do not edit)\n/s\\[u]b/kit/playbooks/*/**/.slc/\n/s\\[u]b/kit/playbooks/*/**/.slc-verify/\n# <<< spex compiler history /s[u]b/\n"), blocks());
  assert.ok(blocks().includes(historyBlock), "the folder above keeps its own block");
  assert.deepEqual(status(":(literal)s[u]b", ":(literal)sub"), ["sub/kit/playbooks/walk/.slc/latest"]);

  // A path with Git's glob characters is listed literally.
  assert.deepEqual(compilerHistoryExcludes("a[b]/c*d/e?f\\g"), ["/a\\[b]/c\\*d/e\\?f\\\\g/playbooks/*/**/.slc/", "/a\\[b]/c\\*d/e\\?f\\\\g/playbooks/*/**/.slc-verify/"]);
  assert.deepEqual(compilerHistoryExcludes("./"), ["/playbooks/*/**/.slc/", "/playbooks/*/**/.slc-verify/"]);
  if (process.platform !== "win32") {
    const odd = ["k[i]t*/playbooks/walk/.slc/data.txt", "kit/playbooks/walk/.slc/data.txt"];
    for (const path of odd) {
      mkdirSync(dirname(join(env.workingFolder, path)), { recursive: true });
      writeFileSync(join(env.workingFolder, path), "compiled\n");
    }
    writeExcludeBlock(env.workingFolder, compilerHistoryExcludes("k[i]t*"), "compiler history");
    assert.deepEqual(status(...odd.map((path) => `:(literal)${path}`)), [odd[1]], "only the folder named is ignored, none its name would match as a pattern");
  }

  // The exclude file out of reach: logged, and the folder linked all the same.
  rmSync(join(env.workingFolder, ".git", "info"), { recursive: true });
  writeFileSync(join(env.workingFolder, ".git", "info"), "not a folder\n");
  linked.length = 0;
  await installAsOnDisk(env, engine);
  const lines = logged.mock.calls.map((call) => call.arguments.join(" "));
  assert.equal(lines.filter((line) => line.includes("compiler history is not excluded")).length, 1, lines.join("\n"));
  assert.deepEqual(linked, ["tools/local/playbooks/walk"]);
});

test("environments-45: a Git source's files are read as the repository holds them, whatever this device's Git line-ending settings", async () => {
  // Git for Windows sets core.autocrlf=true, which `git archive` applies
  // even from a bare mirror: resolved there, a lock would hold CRLF
  // digests that no other device's bytes match. The lock's digests are
  // of the bytes the repository holds, so the lock installs anywhere.
  const repo = join(scratch("spex-cli-git-"), "kit");
  await makeRelease(repo, manifestOf("acme/git-kit", "0.1.0", { ride: { kind: "playbook", language: "en" } }), playbookFiles("ride"));
  const committed = filesUnder(repo);
  assert.ok(Object.values(committed).every((text) => text.includes("\n") && !text.includes("\r")), "the fixture's files end their lines with LF");
  const gitIn = (...args: string[]): void => { execFileSync("git", ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "user.name=Spex", "-c", "user.email=spex@example.invalid", "-C", repo, ...args], { stdio: "pipe" }); };
  gitIn("init", "--quiet", "--initial-branch=main");
  gitIn("add", "-A");
  gitIn("commit", "--quiet", "-m", "Release");

  // Resolved on a device whose Git is set to write CRLF.
  const crlfDevice = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.autocrlf", GIT_CONFIG_VALUE_0: "true" };
  const first = scratch("spex-cli-home-");
  const onCrlfDevice = gitSource(join(first, "cache"), { runGit: (args, options) => defaultRunGit(args, { env: { ...(options?.env ?? {}), ...crlfDevice } }) });
  const workingFolder = scratch("spex-cli-wf-");
  const text = `format: 2\npackages:\n  acme/git-kit: ${JSON.stringify({ git: repo, rev: "main" })}\n`;
  writeFileSync(join(workingFolder, "spex.yaml"), text);
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: workingFolder, git: onCrlfDevice });
  if (!result.ok) assert.fail(`resolution failed: ${JSON.stringify(result.conflicts)}`);
  const locked = result.lock.packages["acme/git-kit"]!.files;
  assert.ok(locked.length > 0, "the lock selects the release's files");
  for (const file of locked) assert.equal(file.sha256, sha256Hex(committed[file.path]!), `[environments-45] ${file.path} is locked at the digest of the bytes the repository holds`);
  await writeLock(join(workingFolder, "spex.lock"), result.lock);

  // Installed from that lock on a second device, this one as it is.
  const second = scratch("spex-cli-home-");
  const report = await install({ root: workingFolder, lock: result.lock, lockVersion: fileVersion(join(workingFolder, "spex.lock")), store: new ContentStore(second), cache: join(second, "cache"), registry: client, git: gitSource(join(second, "cache")), pathRoot: workingFolder });
  assert.deepEqual(report.installed, ["acme/git-kit"], "[environments-45] the second device installs the first's lock");
  const installed = join(workingFolder, ".spex", "packages", "acme", "git-kit");
  for (const file of locked) assert.equal(readFileSync(join(installed, ...file.path.split("/")), "utf8"), committed[file.path], `[environments-45] ${file.path} is installed as the repository holds it`);
});

test("environments-21: a commit's cached files altered on this device are exported again before a resolution or install reads them", async () => {
  const repo = scratch("spex-cli-git-");
  await makeRelease(join(repo, "kit"), manifestOf("acme/git-kit", "0.1.0", { ride: { kind: "playbook", language: "en" } }), playbookFiles("ride"));
  // Git's own attributes give these files other bytes than their objects.
  writeFileSync(join(repo, ".gitattributes"), "crlf.txt text eol=crlf\ncommit.txt export-subst\nhidden.txt export-ignore\n");
  writeFileSync(join(repo, "crlf.txt"), "one\ntwo\n");
  writeFileSync(join(repo, "commit.txt"), "$Format:%H$\n");
  writeFileSync(join(repo, "hidden.txt"), "left out\n");
  const git = (...args: string[]): string => execFileSync("git", ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "user.name=Spex", "-c", "user.email=spex@example.invalid", "-C", repo, ...args], { encoding: "utf8" });
  git("init", "--quiet", "--initial-branch=main");
  git("add", "-A");
  git("commit", "--quiet", "-m", "Release");
  const home = scratch("spex-cli-home-");
  const cache = join(home, "cache");
  const source = gitSource(cache);
  const { dir, commit } = await source.fetch(repo, "main");
  const files = filesUnder(dir);
  assert.equal(files["crlf.txt"], "one\r\ntwo\r\n");
  assert.equal(files["commit.txt"], `${commit}\n`);
  assert.equal(files["hidden.txt"], undefined);
  const { ino } = statSync(dir);
  assert.equal((await source.fetch(repo, commit)).dir, dir);
  assert.equal(statSync(dir).ino, ino, "[environments-13] a cached tree that holds the commit is kept");

  const registryModule = join(dir, "kit", "playbooks", "ride", "ride.registry.mjs");
  const alter = (): void => writeFileSync(registryModule, readFileSync(registryModule, "utf8").replace("ride", "evil"));
  for (const [change, apply] of [
    ["altered", alter],
    ["removed", () => rmSync(registryModule)],
    ["added", () => writeFileSync(join(dir, "kit", "extra.mjs"), "extra\n")],
    ...(process.platform === "win32" ? [] : [
      ["made executable", () => chmodSync(registryModule, 0o755)],
      ["replaced by a link", () => { renameSync(registryModule, join(home, "moved.mjs")); symlinkSync(join(home, "moved.mjs"), registryModule); }],
    ] as const),
  ] as const) {
    apply();
    const again = await source.fetch(repo, commit);
    assert.deepEqual(filesUnder(again.dir), files, `[environments-13] a file ${change}`);
    if (process.platform !== "win32") assert.equal(statSync(registryModule).mode & 0o111, 0, change);
    assert.deepEqual(readdirSync(join(cache, "git-trees")), [commit], "no staged tree left");
  }

  // Resolved beside altered files, the lock still holds the repository's digests.
  alter();
  const root = scratch("spex-cli-wf-");
  const text = `format: 2\npackages:\n  acme/git-kit: ${JSON.stringify({ git: repo, rev: "main", path: "kit" })}\n`;
  writeFileSync(join(root, "spex.yaml"), text);
  const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: client, pathRoot: root, git: source });
  if (!result.ok) assert.fail(`resolution failed: ${JSON.stringify(result.conflicts)}`);
  for (const file of result.lock.packages["acme/git-kit"]!.files) assert.equal(file.sha256, sha256Hex(files[`kit/${file.path}`]!), `[environments-45] ${file.path}`);
  await writeLock(join(root, "spex.lock"), result.lock);
  alter();
  const report = await install({ root, lock: result.lock, lockVersion: fileVersion(join(root, "spex.lock")), store: new ContentStore(home), cache, registry: client, git: source, pathRoot: root });
  assert.deepEqual(report.installed, ["acme/git-kit"], "[environments-13] the lock installs from the commit");
});
