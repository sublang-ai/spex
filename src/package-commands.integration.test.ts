// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The package commands of the packed CLI (cli-15, cli-16, cli-18):
// `@sublang/spex`,
// packed with `npm pack` and installed into a scratch prefix, runs as a
// child process on a scratch home whose `home.yaml` names the library's
// stand-in as a Space, while each package fixture explicitly selects its
// registry, in scratch Git working
// folders, with no core running. The stand-in runs in this process, so
// every run is asynchronous. What each command prints is a project's
// Packages tab's words (DR-165), the registry named by its descriptor's
// display name (cli-22), a provided spec's place in `specs/` among them
// (DR-174).

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import { installPackedCli, runPackedCli, snapshot, type Ran } from "./testing/packed-cli.test.js";
import { packFiles } from "./lib/environment/archive.js";
import { ContentStore, parseLock, publishRelease, readPlacedRecord, readPublishableRelease, RegistryClient, requestsDigest, seedBuiltinPackage, serializeLock, type RegistrySourceLock, type Resolution } from "./lib/environment/index.js";
import { readOwnerAndDacl } from "@openclaw/fs-safe/permissions";
import { fileCredentialStore } from "./lib/git-host.js";
import { makeRelease, startStandinRegistry, type ReleaseFixture, type StandinRegistry } from "./testing/index.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SCRATCH = realpathSync(mkdtempSync(join(tmpdir(), "spex-package-commands-")));
const HOME = join(SCRATCH, "home");
/** A home signed in at the stand-in, which is not its default instance. */
const PUBLISHER = join(SCRATCH, "publisher");
const WORK = join(SCRATCH, "work");
/** The app token the stand-in accepts for the org `acme`. */
const TOKEN = `spex-at-${randomUUID()}`;

let CLI = "";
let registry: StandinRegistry;
let host = "";
/** The stand-in registry's display name, as its descriptor gives it. */
const REGISTRY = "Stand-in Registry";
/** A pattern matching a text exactly. */
const exactly = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** Everything every run printed. */
const printed: string[] = [];

/** The packed CLI in `cwd` on the scratch home, or the one named. */
function spex(cwd: string, ...args: string[]): Promise<Ran> {
  return spexAt(HOME, cwd, ...args);
}

function spexAt(home: string, cwd: string, ...args: string[]): Promise<Ran> {
  return spexWith({}, home, cwd, ...args);
}

/** The packed CLI with variables of its environment set beside the home. */
async function spexWith(vars: NodeJS.ProcessEnv, home: string, cwd: string, ...args: string[]): Promise<Ran> {
  const ran = await runPackedCli(CLI, cwd, home, args, vars);
  printed.push(ran.stdout, ran.stderr);
  return ran;
}

/** The LF rules an install keeps in a project's `.gitattributes`. */
const LF_RULES = "spex.yaml text eol=lf\nspex.lock text eol=lf\nspecs/packages/*.md text eol=lf\n";

async function ok(cwd: string, ...args: string[]): Promise<string> {
  return okAt(HOME, cwd, ...args);
}

async function okAt(home: string, cwd: string, ...args: string[]): Promise<string> {
  const ran = await spexAt(home, cwd, ...args);
  assert.equal(ran.code, 0, `spex ${args.join(" ")}: ${ran.stdout}${ran.stderr}`);
  return ran.stdout;
}

/** A scratch Git working folder. */
function workingFolder(dir: string): string {
  mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init", "--quiet", dir]);
  return dir;
}

/** Every file below a folder with its bytes, its modification time and
 * its inode: what a run that rewrites nothing leaves as it stood. */
function stamps(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(snapshot(dir))) {
    if (path.endsWith("/")) continue;
    const stat = statSync(join(dir, ...path.split("/")));
    out[path] = `${bytes}:${stat.mtimeMs}:${stat.ino}`;
  }
  return out;
}

/** A local refusal must leave the project alone and make no registry request. */
async function refusedLocally(dir: string, ...args: string[]): Promise<string> {
  const before = stamps(dir);
  const sent = registry.script.requests.length;
  const result = await spex(dir, ...args);
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.deepEqual(stamps(dir), before);
  assert.equal(registry.script.requests.length, sent);
  return result.stderr;
}

function manifestOf(name: string, version: string, main: string[], dependencies?: Record<string, string>): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return { format: 3, org, name: pkg, version, description: `The ${name} spec package`, license: "Apache-2.0", ...(dependencies ? { dependencies } : {}), main };
}

function skillFiles(id: string, version: string): Record<string, ReleaseFixture> {
  return { [`skills/${id}/SKILL.md`]: `---\nname: ${id}\ndescription: The ${id} skill at ${version}\n---\n\nDo ${id}.\n` };
}

async function publish(name: string, version: string, main: string[], files: Record<string, ReleaseFixture>, dependencies?: Record<string, string>): Promise<void> {
  const dir = join(SCRATCH, "releases", `${name.replace("/", "-")}-${version}`);
  await makeRelease(dir, manifestOf(name, version, main, dependencies), files);
  await publishRelease(registry.publisher(name.split("/")[0]!), dir);
}

const readYaml = (file: string): any => parseYaml(readFileSync(file, "utf8"));

/** demo/spec's spec, citing demo/other's and demo/absent's by address
 * and the specs root's meta.md relatively. */
const DEMO_SPEC_MD = "# spec: Spec\n\n## Intent\n\nThe spec.\n\n## External Behavior\n\n### spec-1\n\nThe spec shall build on the other [[other-1](spex:demo/other#other-1)] and the absent [[absent-1](spex:demo/absent#absent-1)], one sentence per line [[meta-25](../meta.md#meta-25)].\n\n## Verification\n\n### spec-2\n\nWhen read, the suite shall assert it builds [[spec-1](#spec-1)].\n";
/** The spec a folder of demo/other provides. */
const OTHER_MD = "# other: Other\n\n## Intent\n\nThe other.\n\n## External Behavior\n\n### other-1\n\nThe other shall stand.\n\n## Verification\n\n### other-2\n\nWhen read, the suite shall assert it stands [[other-1](#other-1)].\n";

before(async () => {
  registry = await startStandinRegistry({ dir: join(SCRATCH, "registry") });
  host = new URL(registry.url).host;
  preparePublisher();
  await publish("demo/tool", "1.0.0", ["skills/tool"], skillFiles("tool", "1.0.0"));
  await publish("demo/base", "1.0.0", ["spec"], {
    "spec/base.md": "# base: Base\n\n## Intent\n\nThe base.\n\n## External Behavior\n\n### base-1\n\nThe base shall stand.\n\n## Verification\n\n### base-2\n\nWhen read, the suite shall assert it stands [[base-1](#base-1)].\n",
  });
  for (const version of ["1.0.0", "1.2.0", "1.3.0", "2.0.0-beta.1"]) {
    await publish("demo/other", version, ["skills/other"], skillFiles("other", version), { "demo/base": "^1.0.0" });
  }
  // A newer historical release remains readable at the registry, but
  // default add and search skip its incompatible format (cli-2, cli-7).
  registry.script.seed("demo/other", "1.9.0", packFiles("other", [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringifyYaml({ format: 2, org: "demo", name: "other", version: "1.9.0", description: "The demo/other spec package", artifacts: { other: { kind: "skill", language: "en" } } })) },
    { path: "skills/en/other/SKILL.md", executable: false, data: Buffer.from("---\nname: other\ndescription: Legacy\n---\n") },
  ]));
  // The newest readable release that is no prerelease and not yanked is
  // 1.2.0.
  registry.script.yank("demo/other", "1.3.0");
  // A suppressed release is passed over too: 1.2.1 is never picked.
  await publish("demo/other", "1.2.1", ["skills/other"], skillFiles("other", "1.2.1"), { "demo/base": "^1.0.0" });
  registry.script.suppress("demo/other", "1.2.1");
  // A spec citing two other releases' specs by address (environments-41).
  await publish("demo/spec", "1.0.0", ["spec"], { "spec/spec.md": DEMO_SPEC_MD });

  // The home names the stand-in as its default instance (storage-2).
  mkdirSync(HOME, { recursive: true });
  writeFileSync(join(HOME, "home.yaml"), stringifyYaml({ format: 2, device: randomUUID(), origin: registry.url, instances: [], own: "tester", folders: [] }));

  CLI = installPackedCli(SCRATCH).cli;
  // The scratch working folder holds a scaffolded specs/ (cli-15),
  // committed, so Git shows what the commands write beside it.
  workingFolder(WORK);
  writeFileSync(join(WORK, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(WORK, "scaffold");
  git(WORK, "add", "--all", "--", ".", ":(exclude)spex.yaml");
  git(WORK, "commit", "--quiet", "-m", "Scaffold specs/");
});

/** Git in a working folder, as a scratch committer. */
function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=Spex Test", "-c", "user.email=test@example.com", ...args], { cwd, encoding: "utf8" });
}

after(async () => {
  await registry?.close();
  rmSync(SCRATCH, { recursive: true, force: true });
});

test("cli-15: --help prints the usage, every command its lines and options, --version the installed version, each writing nothing", async () => {
  const spec = readFileSync(join(ROOT, "specs", "packages", "cli.md"), "utf8").replace(/\r\n/g, "\n");
  const usage = /```text\n([\s\S]*?)\n```/.exec(spec.slice(spec.indexOf("#### cli-21")))?.[1];
  assert.ok(usage, "cli-21 holds the usage block");
  const installed = (JSON.parse(readFileSync(join(CLI, "..", "..", "package.json"), "utf8")) as { version: string }).version;
  const dir = join(SCRATCH, "asked");
  const home = join(SCRATCH, "asked-home");
  workingFolder(dir);
  const before = snapshot(dir);
  const asked = async (...args: string[]): Promise<string> => {
    const ran = await spexAt(home, dir, ...args);
    assert.equal(ran.code, 0, `[cli-21] spex ${args.join(" ")} exits 0: ${ran.stderr}`);
    assert.equal(ran.stderr, "", `[cli-21] spex ${args.join(" ")} prints nothing on standard error`);
    return ran.stdout;
  };
  assert.equal(await asked(), `${usage}\n`, "[cli-21] spex alone prints the usage");
  assert.equal(await asked("--help"), `${usage}\n`, "[cli-21] spex --help prints the usage as cli-21 writes it");
  const add = await asked("add", "--help");
  for (const line of usage.split("\n").filter((line) => line.startsWith("  add "))) assert.ok(add.split("\n").includes(line), `[cli-21] add's help holds ${JSON.stringify(line)}`);
  assert.match(add, /^ {2}--path <folder> {2,}Add the package in this folder of the project\..*editing a skill.*spex install.*copies agents use/m, "[cli-21] add a folder and refresh its skills");
  assert.match(add, /^ {2}-h, --help {2,}\S/m, "[cli-21] add's help lists --help");
  for (const command of ["remove", "install", "update", "list", "search", "export", "migrate", "publish", "login", "logout", "whoami", "lint", "verify", "approve"]) {
    const help = await asked(command, "--help");
    for (const line of usage.split("\n").filter((row) => row.startsWith(`  ${command} `) || row.startsWith(`  ${command},`))) {
      assert.ok(help.split("\n").includes(line), `[cli-21] ${command}'s help holds ${JSON.stringify(line)}`);
    }
    assert.match(help, /^ {2}-h, --help {2,}\S/m, `[cli-21] ${command}'s help lists --help`);
    const options = command === "export" ? ["--spec <file>", "--skill <folder>", "--language <tag>", "--description <text>", "--license <id>"]
      : command === "publish" ? ["--registry <url>", "--dry-run"]
      : ["login", "logout", "whoami"].includes(command) ? ["--registry <url>", "--space <url>", ...(command === "login" ? ["--force"] : [])]
      : command === "verify" ? ["--full", "--revise", "--keep <folder>"]
      : command === "approve" ? ["--full"] : [];
    for (const option of options) assert.ok(help.split("\n").some((row) => row.startsWith(`  ${option}  `)), `[cli-21] ${command}'s help lists ${option}`);
  }
  const exportHelp = await asked("export", "--help");
  assert.match(exportHelp, /^ {2}--language <tag> {2,}.*original spec/m, "[cli-21] --language labels the original spec");
  const scaffold = await asked("scaffold", "--help");
  for (const line of usage.split("\n").filter((row) => row.startsWith("  scaffold "))) assert.ok(scaffold.split("\n").includes(line), `[cli-21] scaffold's help holds ${JSON.stringify(line)}`);
  for (const option of ["--update", "--lang <code>", "--agents <names>", "-h, --help"]) {
    assert.ok(scaffold.split("\n").some((row) => row.startsWith(`  ${option}  `)), `[cli-21] scaffold's help lists ${option}`);
  }
  assert.equal(await asked("--version"), `spex ${installed}\n`, "[cli-21] spex --version prints the installed version");
  assert.equal(await asked("-V"), `spex ${installed}\n`, "[cli-21] spex -V prints the installed version");
  assert.deepEqual(snapshot(dir), before, "[cli-21] asking writes nothing in the folder");
  assert.equal(existsSync(home), false, "[cli-21] asking makes no home");
});

test("cli-15: unknown commands suggest a clear correction without running it", async () => {
  const dir = workingFolder(join(SCRATCH, "misspelled"));
  const home = join(SCRATCH, "misspelled-home");
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const before = stamps(dir);
  const sent = registry.script.requests.length;
  for (const [args, cause] of [
    [["instal"], "unknown command instal — did you mean install?"],
    [["serach", "foo"], "unknown command serach — did you mean search?"],
    [["ADD"], "unknown command ADD — did you mean add?"],
    [["version"], "unknown command version — spex --version"],
    [["-v"], "unknown option -v — spex --version"],
    [["help", "installs"], "unknown command installs — did you mean install?"],
    [["updatx"], "unknown command updatx — did you mean update?"],
    [["LIST"], "unknown command LIST — did you mean list?"],
    [["lit"], "unknown command lit — spex --help"], // Both lint and list.
    [["bogus"], "unknown command bogus — spex --help"],
    [["-add"], "unknown option -add — spex --help"],
  ] as const) {
    const ran = await spexAt(home, dir, ...args);
    assert.deepEqual(ran, { code: 1, stdout: "", stderr: `spex: ${cause}\n` }, `[cli-30] spex ${args.join(" ")}`);
  }
  assert.deepEqual(stamps(dir), before);
  assert.equal(existsSync(home), false);
  assert.equal(registry.script.requests.length, sent);
});

test("cli-15: add distinguishes the project root from an outside path and accepts a child", async () => {
  const dir = workingFolder(join(SCRATCH, "root-path"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const child = join(dir, "kit");
  await makeRelease(child, manifestOf("demo/kit", "1.0.0", ["skills/kit"]), skillFiles("kit", "1.0.0"));
  const paths = [".", dir, "kit/.."];
  if (process.platform !== "win32") {
    symlinkSync(".", join(dir, "root-link"));
    paths.push("root-link");
  }
  for (const path of paths) {
    assert.equal(await refusedLocally(dir, "add", "demo/kit", "--path", path),
      `spex add: --path ${path} is the project folder itself — use a package folder inside it\n`);
  }
  await ok(child, "add", "demo/kit", "--path", ".");
  for (const file of ["spex.yaml", "spex.lock"]) {
    const entry = readYaml(join(dir, file)).packages["demo/kit"];
    assert.equal((entry.source ?? entry).path, "kit");
  }
});

test("cli-15: add quotes the whole argument with a leading @ and keeps the version in the correction", async () => {
  const dir = workingFolder(join(SCRATCH, "leading-at"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  for (const spec of ["demo/tool", "demo/tool@1.0.0"]) {
    assert.equal(await refusedLocally(dir, "add", `@${spec}`),
      `spex add: "@${spec}" is not a package name — drop the leading @ and use ${spec}\n`);
  }
  await ok(dir, "add", "demo/tool@1.0.0");
  assert.equal(readYaml(yaml).packages["demo/tool"].version, "1.0.0");
});

test("cli-15: named update explains plain update and setting a direct request", async () => {
  const dir = workingFolder(join(SCRATCH, "named-update"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/other@1.0.0");
  for (const name of ["demo/other", "demo/base"]) {
    assert.equal(await refusedLocally(dir, "update", name),
      `spex update: takes no package name — run spex update for all packages, or spex add ${name}@<version> to set a direct registry request in spex.yaml\nUsage: spex update\n`);
  }
  assert.equal(await ok(dir, "update"), "Up to date\n");
  await ok(dir, "add", "demo/base@1.0.0");
  assert.equal(readYaml(yaml).packages["demo/base"].version, "1.0.0");
  assert.deepEqual(readYaml(join(dir, "spex.lock")).packages["demo/base"]["required-by"], ["demo/other"]);
});

test("cli-15: add writes the package into spex.yaml, installs under .spex/ and places its skills; each refusal writes nothing", async () => {
  const added = await ok(WORK, "add", "demo/tool@^1.0.0");
  // The file is made naming the default instance (cli-2).
  const requests = readYaml(join(WORK, "spex.yaml"));
  assert.deepEqual(requests, { format: 2, space: registry.url, registry: registry.url, packages: { "demo/tool": { version: "^1.0.0" } } }, "[cli-2] the requirement written into the existing spex.yaml, its space kept");
  assert.match(added, /^Added demo\/tool 1\.0\.0\n {2}tool {2}\.agents\/skills, \.claude\/skills$/m, "[cli-2] the package added, with its version and where its skill went");
  assert.equal(readFileSync(join(WORK, ".spex", ".gitignore"), "utf8"), "*\n", "[cli-2] .spex/ ignores everything in it");
  assert.equal(readFileSync(join(WORK, ".gitattributes"), "utf8"), LF_RULES, "[cli-2] .gitattributes keeps spex.yaml, spex.lock and the placed specs at LF");
  assert.match(readFileSync(join(WORK, ".spex", "packages", "demo", "tool", "skills", "tool", "SKILL.md"), "utf8"), /at 1\.0\.0/);
  for (const folder of [".claude", ".agents"]) assert.match(readFileSync(join(WORK, folder, "skills", "tool", "SKILL.md"), "utf8"), /name: tool/, `[cli-2] exported into ${folder}/skills`);

  const other = await ok(WORK, "add", "demo/other");
  assert.equal(readYaml(join(WORK, "spex.yaml")).packages["demo/other"].version, "^1.2.0", "[cli-2] a caret at the newest compatible release, skipping legacy, prerelease, yanked and suppressed versions");
  assert.match(other, /^Added demo\/other 1\.2\.0$/m);
  assert.match(other, /^Added demo\/base 1\.0\.0 for demo\/other$/m, "[cli-2] what came beside it, and what for");
  const lock = readYaml(join(WORK, "spex.lock"));
  assert.equal(lock.format, 2, "[cli-2] the lock uses format 2");
  assert.deepEqual(lock.packages["demo/tool"].main, ["skills/tool"], "[cli-2] the lock records public paths");
  assert.deepEqual(Object.keys(lock.packages).sort(), ["demo/base", "demo/other", "demo/tool"]);
  assert.deepEqual(lock.packages["demo/base"]["required-by"], ["demo/other"]);
  assert.equal(lock.packages["demo/tool"].source.registry, registry.url);
  assert.match(other, /^Added demo\/base 1\.0\.0 for demo\/other\n {2}spec in specs\/packages\/base\.md \(original\)$/m, "[cli-2] the spec placed in the scaffolded specs/, in cli-6's words");
  assert.ok(readFileSync(join(WORK, "specs", "packages", "base.md"), "utf8").startsWith("<!-- Placed by Spex from demo/base 1.0.0; an edit makes this file yours. -->\n\n# base: Base\n"), "[cli-2] under its marker line");
  for (const folder of [".claude", ".agents"]) assert.equal(existsSync(join(WORK, folder, "skills", "demo-base")), false, `[cli-2] no spec skill in ${folder}/skills where specs/ stands`);
  // Git sees the two files, the placed spec and .gitattributes, never
  // the installed tree or the exports.
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: WORK, encoding: "utf8" });
  assert.deepEqual(status.trim().split("\n").sort(), ["?? .gitattributes", "?? specs/packages/base.md", "?? spex.lock", "?? spex.yaml"], "[cli-2] Git sees spex.yaml, spex.lock, the placed spec and .gitattributes alone");

  const refusals: [string, string[], RegExp][] = [
    ["a name that is not <org>/<pkg>", ["add", "Demo/tool"], /^spex add: "Demo\/tool" is not a package name — use <org>\/<pkg>, /m],
    ["a malformed version", ["add", "demo/tool@1.x"], /^spex add: "1\.x" is not a version for demo\/tool — use 1\.2\.3, \^1\.2\.3 or ~1\.2\.3$/m],
    ["a version and a path together", ["add", "demo/tool@^1.0.0", "--path", "kits/tool"], /^spex add: a version and --path together — give one$/m],
    ["a path leading out of the root", ["add", "demo/tool", "--path", "../elsewhere"], /^spex add: --path \.\.\/elsewhere leads out of this project folder, .+ — use a folder inside it$/m],
    ["a path to no folder", ["add", "demo/tool", "--path", "kits/none"], /^spex add: --path kits\/none: no folder there — give the folder holding the package's meta\.yaml$/m],
    ["a folder holding no meta.yaml", ["add", "demo/tool", "--path", "kits/empty"], /^spex add: --path kits\/empty has no meta\.yaml, so it is no package — spex export demo\/tool --spec <file> \| --skill <folder> builds one$/m],
    ["a folder holding another package", ["add", "demo/tool", "--path", "kits/wrong"], /^spex add: --path kits\/wrong holds demo\/other, not demo\/tool — spex add demo\/other --path kits\/wrong$/m],
    // A valid Space-only credential grants no package access, even at the same origin.
    ["a package the registry does not list", ["add", "demo/missing"], new RegExp(`^spex add: demo/missing: not at ${REGISTRY}, or private — spex login, then retry$`, "m")],
  ];
  // Each refusal, where spex.yaml stands and where none does yet; the
  // folders given by --path stand in this one alone.
  mkdirSync(join(WORK, "kits", "empty"), { recursive: true });
  await makeRelease(join(WORK, "kits", "wrong"), manifestOf("demo/other", "1.0.0", ["skills/other"]), skillFiles("other", "1.0.0"));
  const here = new Set(["a package the registry does not list", "a folder holding no meta.yaml", "a folder holding another package"]);
  const fresh = workingFolder(join(SCRATCH, "fresh"));
  for (const at of [WORK, fresh]) {
    for (const [label, args, cause] of refusals) {
      if (at === fresh && here.has(label)) continue;
      const before = snapshot(at);
      const ran = await spex(at, ...args);
      assert.equal(ran.code, 1, `${label}: ${ran.stdout}${ran.stderr}`);
      assert.match(ran.stderr, cause, `[cli-2] ${label} is refused naming the rule`);
      assert.deepEqual(snapshot(at), before, `[cli-2] ${label} writes nothing`);
    }
  }
  assert.deepEqual(snapshot(fresh), {}, "[cli-2] no spex.yaml made by a refusal");
});

test("cli-15: remove and rm distinguish a missing file, invalid arguments and an absent request", async () => {
  for (const command of ["remove", "rm"]) {
    const dir = workingFolder(join(SCRATCH, `${command}-refusals`));
    const sent = registry.script.requests.length;
    const refuse = async (name: string, cause: string) => {
      const before = snapshot(dir);
      const result = await spex(dir, command, name);
      assert.equal(result.code, 1);
      assert.equal(result.stdout, "");
      assert.equal(result.stderr, `spex ${command}: ${cause}\n`);
      assert.deepEqual(snapshot(dir), before, "[cli-3] a refusal writes nothing");
    };
    await refuse("demo/tool", `no spex.yaml in ${dir} — spex add <org>/<pkg>`);
    writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  demo/tool: { version: 1.0.0 }\n`);
    await refuse("bad", '"bad" is not a package name — use <org>/<pkg>, each part lowercase letters, digits and single hyphens, at most 64 characters, like acme/tool');
    await refuse("demo/tool@1.0.0", "remove takes no version — spex remove demo/tool");
    await refuse("demo/other", "demo/other is not in spex.yaml — spex list shows what is added");
    assert.equal(registry.script.requests.length, sent);
  }
});

test("cli-15: remove and rm identify a dependency's request and the removal remedy works", async () => {
  for (const command of ["remove", "rm"]) {
    const dir = workingFolder(join(SCRATCH, `${command}-dependency-only`));
    writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
    await ok(dir, "add", "demo/other@1.0.0");
    assert.equal(await refusedLocally(dir, command, "demo/base"),
      `spex ${command}: demo/base is a dependency of demo/other in spex.lock — if you no longer need demo/other, run spex remove demo/other\n`);
    await ok(dir, "remove", "demo/other");
    assert.deepEqual(readYaml(join(dir, "spex.yaml")).packages, {});
    assert.deepEqual(readYaml(join(dir, "spex.lock")).packages, {}, "[cli-3] following the remedy removes the dependency closure");
    assert.ok(!existsSync(join(dir, ".spex/packages/demo/base")));
  }
});

test("cli-15: dependency removal guidance does not use an outdated request from a stale lock", async () => {
  const dir = workingFolder(join(SCRATCH, "remove-dependency-stale-lock"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/other@1.0.0");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages:\n  demo/other: { version: 1.2.0 }\n`);
  assert.equal(await refusedLocally(dir, "rm", "demo/base"),
    "spex rm: demo/base is not in spex.yaml — spex list shows what is added\n");
});

test("cli-15: dependency removal traces transitive and shared parents to current requests", async () => {
  const dir = workingFolder(join(SCRATCH, "remove-dependency-parents"));
  const yaml = join(dir, "spex.yaml");
  const lock = join(dir, "spex.lock");
  const root = "demo/remove-root";
  const shared = "demo/remove-shared";
  for (const [name, dependency, entry] of [[root, "demo/other", "remove-root"], [shared, "demo/base", "remove-shared"]] as const) {
    await makeRelease(join(dir, entry), manifestOf(name, "1.0.0", [`skills/${entry}`], { [dependency]: "1.0.0" }), skillFiles(entry, "1.0.0"));
  }
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", root, "--path", "remove-root");
  const single = "demo/base is a dependency of demo/other in spex.lock — if you no longer need demo/remove-root, run spex remove demo/remove-root";
  assert.equal(await refusedLocally(dir, "remove", "demo/base"), `spex remove: ${single}\n`);
  await ok(dir, "add", shared, "--path", "remove-shared");
  assert.equal(await refusedLocally(dir, "rm", "demo/base"),
    `spex rm: demo/base is a dependency of demo/other, ${shared} in spex.lock — review the direct requests ${root}, ${shared} in spex.yaml and remove only those you no longer need\n`);
  await ok(dir, "remove", shared);
  assert.deepEqual(Object.keys(readYaml(lock).packages).sort(), ["demo/base", "demo/other", root].sort());
  assert.equal(await refusedLocally(dir, "rm", "demo/base"), `spex rm: ${single}\n`);
  await ok(dir, "remove", root);
  assert.deepEqual(readYaml(yaml).packages, {});
  assert.deepEqual(readYaml(lock).packages, {}, "[cli-3] following the remaining request's remedy drops the whole closure");
});

test("cli-15: request edits report a direct dependency and removals without losing the package", async () => {
  const dir = workingFolder(join(SCRATCH, "request-edits"));
  const yaml = join(dir, "spex.yaml");
  const lock = join(dir, "spex.lock");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/other@1.2.0");
  const original = readFileSync(yaml, "utf8");
  const locked = readFileSync(lock, "utf8");
  assert.equal(await ok(dir, "add", "demo/base@1.0.0"), "Added demo/base 1.0.0 to spex.yaml\n");
  assert.equal(readYaml(yaml).packages["demo/base"].version, "1.0.0");
  assert.deepEqual(readYaml(lock), { ...parseYaml(locked), requests: requestsDigest(readFileSync(yaml)) }, "[cli-2] only the request digest changes in the lock");
  assert.equal(await ok(dir, "rm", "demo/base"), "Removed demo/base from spex.yaml (still required by demo/other)\n");
  assert.equal(readFileSync(yaml, "utf8"), original);
  assert.equal(readFileSync(lock, "utf8"), locked, "[cli-3] the dependency remains locked");

  writeFileSync(yaml, original + "  demo/unlocked:\n    version: ^1.0.0\n");
  assert.equal(await ok(dir, "remove", "demo/unlocked"), "Removed demo/unlocked from spex.yaml\n");
  assert.equal(readFileSync(yaml, "utf8"), original, "[cli-3] dropped the unlocked request");
  assert.equal(readFileSync(lock, "utf8"), locked);
});

for (const version of ["1.2.0", "2.0.0-beta.1"]) {
  test(`cli-15: request edits report a new requirement at the same version ${version}`, async () => {
    const dir = workingFolder(join(SCRATCH, `requirement-${version}`));
    const yaml = join(dir, "spex.yaml");
    const lock = join(dir, "spex.lock");
    writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
    await ok(dir, "add", `demo/other@${version}`);
    const before = readYaml(lock);
    const add = () => ok(dir, "add", `demo/other@^${version}`);
    assert.equal(await add(), `Updated demo/other in spex.yaml to ^${version} (still ${version})\n`);
    assert.equal(readYaml(yaml).packages["demo/other"].version, `^${version}`);
    assert.deepEqual(readYaml(lock), { ...before, requests: requestsDigest(readFileSync(yaml)) }, "[cli-2] the same packages stay locked");
    const files = stamps(dir);
    assert.equal(await add(), "Nothing changed.\n");
    assert.deepEqual(stamps(dir), files, "[cli-2] the identical request rewrites nothing");
  });
}

test("cli-15: bare re-add reports the replaced requirement and the installed major change", async () => {
  const dir = workingFolder(join(SCRATCH, "bare-readd"));
  const yaml = join(dir, "spex.yaml");
  const lock = join(dir, "spex.lock");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  for (const version of ["1.1.0", "2.0.0"]) {
    await publish("demo/major", version, ["skills/major"], skillFiles("major", version));
  }
  await ok(dir, "add", "demo/major@^1.0.0");
  assert.equal(readYaml(yaml).packages["demo/major"].version, "^1.0.0");
  assert.equal(readYaml(lock).packages["demo/major"].source.version, "1.1.0");

  const add = () => ok(dir, "add", "demo/major");
  const output = await add();
  assert.match(output, /^Updated demo\/major requirement \^1\.0\.0 → \^2\.0\.0 in spex\.yaml$/m, "[cli-2] both saved requirements");
  assert.match(output, /^Updated demo\/major 1\.1\.0 → 2\.0\.0$/m, "[cli-2] the installed versions");
  assert.equal(readYaml(yaml).packages["demo/major"].version, "^2.0.0");
  assert.equal(readYaml(lock).packages["demo/major"].source.version, "2.0.0");
  const files = stamps(dir);
  assert.equal(await add(), "Nothing changed.\n");
  assert.deepEqual(stamps(dir), files);
});

test("cli-15: repeated add reports a lock refresh, reinstall or placement repair", async () => {
  const dir = workingFolder(join(SCRATCH, "repeat-add"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const add = () => ok(dir, "add", "demo/tool@1.0.0");
  await add();
  writeFileSync(yaml, "# keep this comment\n" + readFileSync(yaml, "utf8"));
  assert.equal(await add(), "Updated spex.lock\n");
  assert.equal(readYaml(join(dir, "spex.lock")).requests, requestsDigest(readFileSync(yaml)));
  const skill = join("skills", "tool", "SKILL.md");
  const installed = join(dir, ".spex", "packages", "demo", "tool", skill);
  rmSync(installed);
  assert.equal(await add(), "Reinstalled demo/tool 1.0.0\n");
  assert.ok(existsSync(installed));
  const placed = join(dir, ".agents", skill);
  rmSync(placed);
  const before = stamps(dir);
  assert.match(await ok(dir, "list"), /tool +\.claude\/skills, missing from \.agents\/skills — spex install/);
  assert.deepEqual(stamps(dir), before);
  assert.equal(await add(), "Placed skill tool in .agents/skills\n");
  assert.deepEqual(readFileSync(placed), readFileSync(installed));
  assert.equal(await add(), "Nothing changed.\n");
});

test("cli-15: repairs distinguish the installed package, agent copy and dependency spec", async () => {
  const dir = workingFolder(join(SCRATCH, "placement-repairs"));
  mkdirSync(join(dir, "specs"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const add = () => ok(dir, "add", "demo/other@1.0.0");
  await add();
  const spec = join(dir, "specs", "packages", "base.md");
  const original = readFileSync(spec);
  rmSync(spec);
  assert.equal(await add(), "demo/base\n  Placed spec in specs/packages/base.md (original)\n");
  assert.deepEqual(readFileSync(spec), original);

  const claude = join(dir, ".claude", "skills", "other");
  const installed = join(dir, ".spex", "packages", "demo", "other", "skills", "other", "SKILL.md");
  const skill = readFileSync(installed);
  rmSync(claude, { recursive: true });
  const before = stamps(dir);
  assert.match(await ok(dir, "list"), /other +\.agents\/skills, missing from \.claude\/skills — spex install/);
  assert.deepEqual(stamps(dir), before);
  const restored = await ok(dir, "install");
  assert.match(restored, /^Placed skill other in \.claude\/skills$/m);
  assert.doesNotMatch(restored, /^(Installed | +Placed spec)/m);
  assert.deepEqual(readFileSync(join(claude, "SKILL.md")), skill);
  assert.deepEqual(readFileSync(join(dir, ".agents", "skills", "other", "SKILL.md")), skill);
  assert.doesNotMatch(await ok(dir, "list"), /missing from/);

  rmSync(installed);
  const repaired = await ok(dir, "install");
  assert.match(repaired, /^Installed demo\/other 1\.0\.0$/m);
  assert.match(repaired, /^Already installed demo\/base 1\.0\.0$/m);
  assert.doesNotMatch(repaired, /Placed /);
  assert.deepEqual(readFileSync(installed), skill);
  const after = stamps(dir);
  assert.doesNotMatch(await ok(dir, "install"), /^Installed |Placed /m);
  assert.equal(await add(), "Nothing changed.\n");
  assert.deepEqual(stamps(dir), after);
});

test("cli-15: list heads with the folder and the registry's name, then what is added, installed and placed for the agents; search lists newest first", async () => {
  const listed = await ok(WORK, "list");
  assert.equal(listed, [
    `Folder    ${WORK}`,
    `Registry  ${REGISTRY}`,
    "Added",
    "  demo/other  ^1.2.0",
    "  demo/tool   ^1.0.0",
    "Installed",
    "  demo/base   1.0.0  from the registry  for demo/other  installed",
    "    spec in specs/packages/base.md (original)",
    "  demo/other  1.2.0  from the registry                  installed",
    "  demo/tool   1.0.0  from the registry                  installed",
    "Skills for agents",
    "  other  .agents/skills, .claude/skills",
    "  tool   .agents/skills, .claude/skills",
    "",
  ].join("\n"), "[cli-6] the folder, the registry by its display name, each package added with its version, each installed with its version, source, what it came for and its state, a spec's place beneath its package and no skill of it, each skill with its folders, and no last line while spex.lock stands");
  assert.ok(!listed.includes(host), "[cli-22] the registry named, never by its host while its descriptor names it");

  // A folder holding neither file: one line (cli-6).
  const empty = workingFolder(join(SCRATCH, "empty"));
  assert.equal(await ok(empty, "list"), `No packages in ${empty} yet — spex add <org>/<pkg>\n`, "[cli-6] the empty folder's one line");
  assert.deepEqual(snapshot(empty), {}, "[cli-6] list writes nothing");

  const found = await ok(WORK, "search", "other");
  assert.match(found, /^demo\/other {2}The demo\/other spec package {2}2\.0\.0-beta\.1, 1\.2\.0, 1\.0\.0$/m, "[cli-7] the match with its versions, newest first");
});

test("cli-15: empty install needs no agent folders and removing the last skill drops its manifests", async () => {
  const dir = workingFolder(join(SCRATCH, "empty-install"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const agents = [".agents", ".claude"];
  const empty = "Nothing added yet — spex add <org>/<pkg>\n";
  const checkRecords = () => {
    assert.deepEqual(readYaml(join(dir, "spex.lock")).packages, {});
    assert.deepEqual(readYaml(join(dir, ".spex", "packages", ".spex-install.json")), { format: 3, packages: {} });
    assert.equal(readFileSync(join(dir, ".gitattributes"), "utf8"), LF_RULES);
  };
  assert.equal(await ok(dir, "install"), `Wrote spex.lock\n${empty}`);
  checkRecords();
  for (const agent of agents) assert.equal(existsSync(join(dir, agent)), false, "[cli-4] no agent folder created");

  await ok(dir, "add", "demo/tool@1.0.0");
  for (const agent of agents) {
    const skills = join(dir, agent, "skills");
    assert.deepEqual(readYaml(join(skills, ".spex-exports.json")).skills, ["tool"]);
    writeFileSync(join(skills, "mine.txt"), "Keep me.\n");
  }
  await ok(dir, "remove", "demo/tool");
  checkRecords();
  for (const agent of agents) {
    const skills = join(dir, agent, "skills");
    assert.deepEqual(readdirSync(skills), ["mine.txt"], "[cli-3] the skill and its manifest left together");
    assert.equal(readFileSync(join(skills, "mine.txt"), "utf8"), "Keep me.\n");
  }
  const before = stamps(dir);
  assert.equal(await ok(dir, "install"), empty);
  assert.deepEqual(stamps(dir), before, "[cli-4] nothing rewritten or recreated");
});

test("cli-15: install from the committed files alone writes no spex.lock and installs byte for byte; again it rewrites nothing", async () => {
  // A second clone of the committed environment, placed spec and
  // .gitattributes, made by a Git converting line endings as Git for
  // Windows does by default: the rules keep the four files at LF.
  git(WORK, "add", "spex.yaml", "spex.lock", "specs", ".gitattributes");
  git(WORK, "commit", "--quiet", "-m", "Add the environment");
  const second = join(SCRATCH, "second");
  git(SCRATCH, "-c", "core.autocrlf=true", "clone", "--quiet", WORK, second);
  for (const path of ["spex.yaml", "spex.lock", "specs/packages/base.md"]) assert.ok(!readFileSync(join(second, ...path.split("/")), "utf8").includes("\r"), `[cli-4] ${path} checked out with LF`);
  assert.ok(readFileSync(join(second, "specs", "meta.md"), "utf8").includes("\r\n"), "the clone's Git converted what no rule covers");
  const lockBytes = readFileSync(join(second, "spex.lock"), "utf8");
  const committed = stamps(join(second, "specs"));
  registry.script.clearRequests();
  const installed = await ok(second, "install");
  assert.deepEqual(registry.script.requests.filter((request) => /^GET \/api\/v1\/packages\/[^/]+\/[^/]+$/.test(request)), [], "[cli-4] no version index read: nothing resolved");
  assert.equal(readFileSync(join(second, "spex.lock"), "utf8"), lockBytes, "[cli-4] the lock as committed");
  assert.match(installed, /^Installed demo\/tool 1\.0\.0\n {2}tool {2}\.agents\/skills, \.claude\/skills$/m, "[cli-4] each package installed with its version, and where its skill went");
  assert.match(installed, /^Installed demo\/base 1\.0\.0\n {2}spec in specs\/packages\/base\.md \(original\)$/m, "[cli-4] the committed copy read as the package's");
  assert.deepEqual(stamps(join(second, "specs")), committed, "[environments-41] the first install rewrites nothing in specs/");
  const base = join(second, "specs", "packages", "base.md");
  assert.deepEqual(readPlacedRecord(second)?.specs["demo/base"], { path: "specs/packages/base.md", version: "1.0.0", sha256: createHash("sha256").update(readFileSync(base)).digest("hex"), waiting: {} }, "[environments-41] the committed copy recorded as the package's");
  assert.deepEqual(snapshot(join(second, ".spex", "packages")), snapshot(join(WORK, ".spex", "packages")), "[cli-4] byte-identical .spex/packages/");
  assert.equal(JSON.parse(readFileSync(join(second, ".spex", "packages", ".spex-install.json"), "utf8")).format, 3, "[cli-4] a format 3 install record certifies the whole installation");
  for (const folder of [".claude", ".agents"]) {
    assert.deepEqual(snapshot(join(second, folder, "skills")), snapshot(join(WORK, folder, "skills")), `[cli-4] byte-identical exports in ${folder}/skills`);
  }

  const before = { files: stamps(second) };
  const again = await ok(second, "install");
  assert.match(again, /^Already installed demo\/tool 1\.0\.0$/m, "[cli-4] installed already");
  const after = stamps(second);
  // Every file, the generated skills and the export manifests included,
  // keeps its bytes, its modification time and its inode.
  for (const path of Object.keys(before.files)) assert.equal(after[path], before.files[path], `[cli-4] ${path} is not rewritten`);
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before.files).sort(), "[cli-4] no file made or removed");

  // With spex.yaml alone, the lock is resolved first.
  const third = workingFolder(join(SCRATCH, "third"));
  copyFileSync(join(WORK, "spex.yaml"), join(third, "spex.yaml"));
  writeFileSync(join(third, ".gitattributes"), "*.png binary");
  const resolved = await ok(third, "install");
  assert.equal(readFileSync(join(third, ".gitattributes"), "utf8"), `*.png binary\n${LF_RULES}`, "[cli-4] the reader's rule kept, the three LF rules appended");
  assert.match(resolved, /^Wrote spex\.lock$/m, "[cli-4] the lock written first where it is missing");
  assert.match(resolved, /^Installed demo\/base 1\.0\.0\n {2}spec needs specs\/ — spex scaffold, then spex install$/m, "[cli-4] name both steps to place the spec");
  for (const folder of [".claude", ".agents"]) assert.equal(existsSync(join(third, folder, "skills", "demo-base")), false, `[environments-41] and no spec skill in ${folder}/skills`);
  assert.equal(existsSync(join(third, "specs")), false, "[environments-41] no specs/ made");
  assert.equal(readFileSync(join(third, "spex.lock"), "utf8"), lockBytes, "[cli-4] the same lock");
  assert.deepEqual(snapshot(join(third, ".spex", "packages")), snapshot(join(WORK, ".spex", "packages")));

  // With neither, refused naming the folder and spex add.
  const fourth = workingFolder(join(SCRATCH, "fourth"));
  const refused = await spex(fourth, "install");
  assert.equal(refused.code, 1);
  assert.equal(refused.stderr, `spex install: no spex.yaml in ${fourth} — spex add <org>/<pkg>\n`, "[cli-4] refused naming the folder and spex add");
  assert.deepEqual(snapshot(fourth), {}, "[cli-4] nothing written");
});

test("cli-15: update takes a newer release, naming both versions, and then says it is up to date", async () => {
  await publish("demo/tool", "1.1.0", ["skills/tool"], skillFiles("tool", "1.1.0"));
  const moved = await ok(WORK, "update");
  assert.match(moved, /^Updated demo\/tool 1\.0\.0 → 1\.1\.0$/m, "[cli-5] both versions");
  assert.match(moved, /^Placed skill tool in \.agents\/skills, \.claude\/skills$/m);
  assert.equal(readYaml(join(WORK, "spex.lock")).packages["demo/tool"].source.version, "1.1.0");
  assert.match(readFileSync(join(WORK, ".claude", "skills", "tool", "SKILL.md"), "utf8"), /at 1\.1\.0/, "[cli-5] installed and exported");
  assert.equal((await ok(WORK, "update")).trim(), "Up to date", "[cli-5] nothing moved");

  const found = await ok(WORK, "search", "tool");
  assert.match(found, /^demo\/tool {2}The demo\/tool spec package {2}1\.1\.0, 1\.0\.0$/m, "[cli-7] newest first");
});

test("cli-15: remove takes the package out of spex.yaml, the files and the skills; one not added is refused, the built-in as any other", async () => {
  const removed = await ok(WORK, "remove", "demo/other");
  assert.match(removed, /^Removed demo\/other 1\.2\.0$/m, "[cli-3] the loss");
  assert.match(removed, /^Removed demo\/base 1\.0\.0$/m);
  assert.deepEqual(Object.keys(readYaml(join(WORK, "spex.yaml")).packages), ["demo/tool"], "[cli-3] the request dropped");
  assert.equal(existsSync(join(WORK, ".spex", "packages", "demo", "other")), false, "[cli-3] the files gone");
  assert.equal(existsSync(join(WORK, ".claude", "skills", "other")), false, "[cli-3] the export gone");
  assert.equal(existsSync(join(WORK, "specs", "packages", "base.md")), false, "[cli-3] the unedited placed spec gone with its package");

  const before = snapshot(WORK);
  const refused = await spex(WORK, "rm", "demo/other");
  assert.equal(refused.code, 1);
  assert.equal(refused.stderr, "spex rm: demo/other is not in spex.yaml — spex list shows what is added\n", "[cli-3] a package spex.yaml does not add is refused");
  assert.deepEqual(snapshot(WORK), before, "[cli-3] nothing written");
  // The built-in spec package is removed as any other (DR-165): this
  // folder does not add it, so it is refused as any package not added.
  const builtin = await spex(WORK, "remove", "sublang/playbooks");
  assert.equal(builtin.code, 1);
  assert.equal(builtin.stderr, "spex remove: sublang/playbooks is not in spex.yaml — spex list shows what is added\n", "[cli-3] the built-in refused only as a package not added");
  assert.deepEqual(snapshot(WORK), before, "[cli-3] nothing written");
});

test("cli-15: the root is found from a subfolder, and at the Git top level of a folder without spex.yaml", async () => {
  const deeper = join(WORK, "src", "deeper");
  mkdirSync(deeper, { recursive: true });
  assert.ok((await ok(deeper, "list")).startsWith(`Folder    ${WORK}\n`), "[cli-1] the nearest folder holding spex.yaml");

  const fifth = workingFolder(join(SCRATCH, "fifth"));
  const sub = join(fifth, "app", "lib");
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(fifth, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(sub, "add", "demo/tool");
  assert.ok(existsSync(join(fifth, "spex.yaml")), "[cli-1] made at the Git top level");
  assert.equal(existsSync(join(sub, "spex.yaml")), false);
  assert.ok(existsSync(join(fifth, ".spex", "packages", "demo", "tool")));
  // The home holds nothing but what the commands wrote.
  assert.deepEqual(readdirSync(HOME).sort(), ["cache", "home.yaml", "store"], "[cli-1] no clone, lease or record of the home");
  assert.deepEqual(readdirSync(join(HOME, "cache", "registries")), [`@${host.replace(":", "_")}.json`], "[cli-22] the registry's name kept as fetched metadata in cache/");

  // A spex.yaml below the Git top level is the nearest, and its exports
  // are kept out of the work tree's Git all the same.
  const mono = workingFolder(join(SCRATCH, "mono"));
  const app = join(mono, "packages", "app");
  mkdirSync(join(app, "src"), { recursive: true });
  writeFileSync(join(app, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(join(app, "src"), "add", "demo/tool@^1.0.0");
  assert.ok((await ok(join(app, "src"), "list")).startsWith(`Folder    ${app}\n`), "[cli-1] the nearest spex.yaml, below the Git top level");
  assert.equal(existsSync(join(mono, "spex.yaml")), false);
  assert.ok(existsSync(join(app, ".claude", "skills", "tool", "SKILL.md")));
  const monoStatus = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: mono, encoding: "utf8" });
  assert.deepEqual(monoStatus.trim().split("\n").sort(), ["?? packages/app/.gitattributes", "?? packages/app/spex.lock", "?? packages/app/spex.yaml"], "[cli-1] Git sees spex.yaml, spex.lock and .gitattributes alone, at the nearest root");

  // Outside any Git work tree and below no spex.yaml, the current folder.
  const loose = join(SCRATCH, "loose", "here");
  mkdirSync(loose, { recursive: true });
  writeFileSync(join(loose, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(loose, "add", "demo/tool@^1.0.0");
  assert.ok(existsSync(join(loose, "spex.yaml")), "[cli-1] else the current folder");
  assert.equal(existsSync(join(SCRATCH, "loose", "spex.yaml")), false);

  // Never the home's own folders, nor the user's home folder, whose
  // agent folders are the user-level ones.
  const home = join(SCRATCH, "refusing-home");
  mkdirSync(home, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(home, "home.yaml"));
  const clone = workingFolder(join(home, "workspace", "tester", "tester-spex"));
  writeFileSync(join(clone, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  const user = join(SCRATCH, "user");
  mkdirSync(join(user, ".claude", "skills", "mine"), { recursive: true });
  writeFileSync(join(user, ".claude", "skills", "mine", "SKILL.md"), "---\nname: mine\ndescription: Mine\n---\n");
  const userVars = { HOME: user, USERPROFILE: user };
  for (const [label, vars, at, cause] of [
    ["a clone of the home", {}, join(clone, "sub"), /lies in the Spex home .+ — run spex in a project folder$/m],
    ["a project-shaped folder inside the home", {}, join(home, "projects", "app"), /lies in the Spex home .+ — run spex in a project folder$/m],
    ["the home itself", {}, home, /lies in the Spex home .+ — run spex in a project folder$/m],
    ["the user's home folder", userVars, user, /is your home folder, where spex manages no packages — run spex in a project folder$/m],
  ] as [string, NodeJS.ProcessEnv, string, RegExp][]) {
    mkdirSync(at, { recursive: true });
    const before = { home: snapshot(home), user: snapshot(user) };
    const ran = await spexWith(vars, home, at, "add", "demo/tool@^1.0.0");
    assert.equal(ran.code, 1, `${label}: ${ran.stdout}${ran.stderr}`);
    assert.match(ran.stderr, cause, `[cli-1] ${label} is no root`);
    assert.deepEqual({ home: snapshot(home), user: snapshot(user) }, before, `[cli-1] ${label}: nothing written`);
  }

});

test("cli-15, cli-1: refuse a directory manifest before selecting a parent and recover in the child", async () => {
  const parent = workingFolder(join(SCRATCH, "directory-manifest"));
  const child = join(parent, "project");
  const nested = join(child, "src", "nested");
  const obstacle = join(child, "spex.yaml");
  mkdirSync(nested, { recursive: true });
  mkdirSync(obstacle);
  writeFileSync(join(obstacle, "keep"), "Keep this directory's contents.\n");
  const manifest = `format: 2\nregistry: ${registry.url}\npackages: {}\n`;
  writeFileSync(join(parent, "spex.yaml"), manifest);
  const local = join(child, "vendor", "local");
  await makeRelease(local, manifestOf("demo/local", "1.0.0", ["skills/local"]), skillFiles("local", "1.0.0"));
  const files = stamps(parent);
  const home = stamps(HOME);
  const commands = [
    ["list"], ["add", "demo/tool@^1.0.0"], ["add", "demo/local", "--path", local], ["search", "tool"], ["whoami"],
  ];
  for (const cwd of [child, nested]) {
    for (const args of commands) {
      assert.equal(await refusedLocally(cwd, ...args),
        `spex ${args[0]}: spex.yaml in ${child} is not a file — remove or rename it, then retry\n`);
      assert.deepEqual(stamps(parent), files, "[cli-1] neither project's files are rewritten");
      assert.deepEqual(stamps(HOME), home, "[cli-1] refusal writes nothing to the scratch home");
    }
  }

  // Follow the remedy, keeping the renamed obstacle and its contents.
  renameSync(obstacle, join(child, "old-spex.yaml"));
  writeFileSync(obstacle, manifest);
  const outsideChild = (tree: Record<string, string>) =>
    Object.fromEntries(Object.entries(tree).filter(([path]) => !path.startsWith("project/")));
  assert.ok((await ok(nested, "list")).startsWith(`Folder    ${child}\n`));
  await ok(nested, "add", "demo/tool@^1.0.0");
  await ok(nested, "add", "demo/local", "--path", local);
  assert.deepEqual(readYaml(obstacle).packages, {
    "demo/tool": { version: "^1.0.0" }, "demo/local": { path: "vendor/local" },
  });
  assert.ok(existsSync(join(child, ".spex", "packages", "demo", "tool")));
  assert.equal(readYaml(join(child, "spex.lock")).packages["demo/local"].source.path, "vendor/local");
  for (const name of ["tool", "local"]) {
    assert.ok(existsSync(join(child, ".claude", "skills", name, "SKILL.md")), "[cli-1] placements stay in the child");
  }
  assert.equal(readFileSync(join(child, "old-spex.yaml", "keep"), "utf8"), "Keep this directory's contents.\n");
  assert.deepEqual(outsideChild(stamps(parent)), outsideChild(files), "[cli-1] recovery leaves the parent unchanged");
});

test("cli-15, cli-1: accept a manifest symlink to a file and refuse a dangling manifest symlink", { skip: process.platform === "win32" }, async () => {
  const parent = workingFolder(join(SCRATCH, "linked-manifest"));
  const child = join(parent, "project");
  const nested = join(child, "src");
  mkdirSync(nested, { recursive: true });
  const manifest = `format: 2\nregistry: ${registry.url}\npackages: {}\n`;
  writeFileSync(join(parent, "spex.yaml"), manifest);
  const target = join(child, "requests.yaml");
  writeFileSync(target, manifest);
  symlinkSync("requests.yaml", join(child, "spex.yaml"));
  const linked = snapshot(parent);
  assert.ok((await ok(nested, "list")).startsWith(`Folder    ${child}\n`), "[cli-1] a file reached through a symlink selects the child");
  assert.deepEqual(snapshot(parent), linked);
  rmSync(target);
  const dangling = snapshot(parent);
  const sent = registry.script.requests.length;
  const refused = await spex(nested, "list");
  assert.equal(refused.code, 1);
  assert.equal(refused.stdout, "");
  assert.equal(refused.stderr, `spex list: spex.yaml in ${child} is not a file — remove or rename it, then retry\n`);
  assert.deepEqual(snapshot(parent), dangling, "[cli-1] a dangling link refuses without changing either project");
  assert.equal(registry.script.requests.length, sent);
});

test("cli-15, cli-1: skip an ineligible user-home manifest while resolving a project root", async () => {
  const ancestor = workingFolder(join(SCRATCH, "ancestor"));
  const user = join(ancestor, "user");
  const child = join(user, "project");
  mkdirSync(child, { recursive: true });
  const manifest = `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`;
  writeFileSync(join(ancestor, "spex.yaml"), manifest);
  writeFileSync(join(user, "spex.yaml"), "not a manifest\n");
  const list = () => spexWith({ HOME: user, USERPROFILE: user }, HOME, child, "list");
  const inherited = await list();
  assert.equal(inherited.code, 0, inherited.stderr);
  assert.ok(inherited.stdout.startsWith(`Folder    ${ancestor}\n`), inherited.stdout);
  writeFileSync(join(child, "spex.yaml"), manifest);
  const local = await list();
  assert.equal(local.code, 0, local.stderr);
  assert.ok(local.stdout.startsWith(`Folder    ${child}\n`), local.stdout);
});

test("cli-15: a Git source is shown with no network remote named, and a source changed at one version is an update", async () => {
  // A network remote is never printed, as a request, a source or Git's
  // failure: it may lie under an instance's Git origin (DR-127).
  const dir = workingFolder(join(SCRATCH, "git-source"));
  const remote = "http://127.0.0.1:1/acme/kit-spex.git";
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n  acme/kit:\n    git: ${remote}\n    rev: main\n`);
  const listed = await ok(dir, "list");
  assert.match(listed, /^ {2}acme\/kit {2}a Git remote at main$/m, "[cli-6] the Git package, its remote unnamed");
  const failed = await spex(dir, "install");
  assert.equal(failed.code, 1);
  assert.match(failed.stderr, /^spex install: acme\/kit: a Git remote answered with an error — check that Git on this computer can read it, then retry$/m, `[cli-13] the failure named: ${failed.stderr}`);
  for (const text of [listed, failed.stdout, failed.stderr]) assert.ok(!text.includes("127.0.0.1:1") && !text.includes("kit-spex"), `[cli-13] no remote named: ${text}`);

  // A registry package moved to a path source at the same version is a
  // move of its source, not a package gained.
  const moved = workingFolder(join(SCRATCH, "source-move"));
  writeFileSync(join(moved, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(moved, "add", "demo/tool@~1.0.0");
  await makeRelease(join(moved, "vendor", "tool"), manifestOf("demo/tool", "1.0.0", ["skills/tool"]), skillFiles("tool", "1.0.0"));
  const changed = await ok(moved, "add", "demo/tool", "--path", "vendor/tool");
  assert.match(changed, /^Updated demo\/tool 1\.0\.0, now from folder vendor\/tool$/m, `[cli-2] the source changed: ${changed}`);
  assert.doesNotMatch(changed, /^Added /m);
  // Its folder's dependencies change at one version: no version moved.
  const meta = join(moved, "vendor", "tool", "meta.yaml");
  writeFileSync(meta, stringifyYaml(manifestOf("demo/tool", "1.0.0", ["skills/tool"], { "demo/base": "^1.0.0" })));
  const updated = await ok(moved, "update");
  assert.match(updated, /^Locked demo\/base 1\.0\.0 for demo\/tool$/m);
  assert.doesNotMatch(updated, /^Updated demo\/tool/m, "[cli-5] only a version changed is an update");
});

test("cli-15: list says the lock is missing or stale, and a skill a folder of yours keeps out", async () => {
  const dir = workingFolder(join(SCRATCH, "list-states"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n`);
  assert.match(await ok(dir, "list"), /^Added\n {2}demo\/tool {2}\^1\.0\.0\nNot installed yet — spex install\n$/m, "[cli-6] the lock missing, last with the command that installs it");
  mkdirSync(join(dir, ".claude", "skills", "tool"), { recursive: true });
  writeFileSync(join(dir, ".claude", "skills", "tool", "SKILL.md"), "---\nname: tool\ndescription: Mine\n---\n");
  await ok(dir, "install");
  const listed = await ok(dir, "list");
  assert.match(listed, /^Skills for agents\n {2}tool {2}\.agents\/skills, not \.claude\/skills \(yours is there\)$/m, "[cli-6] the skill's folders, and the one yours keeps it out of");
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n  demo/base:\n    version: ^1.0.0\n`);
  const stale = await ok(dir, "list");
  assert.match(stale, /^Added\n {2}demo\/base {2}\^1\.0\.0\n {2}demo\/tool {2}\^1\.0\.0$/m);
  assert.ok(stale.endsWith("\nspex.yaml changed — spex update\n"), `[cli-6] the lock stale, last with the command that updates it: ${stale}`);
  // A lock that stands, its files not installed here, as after a clone.
  const cloned = workingFolder(join(SCRATCH, "list-cloned"));
  copyFileSync(join(WORK, "spex.yaml"), join(cloned, "spex.yaml"));
  copyFileSync(join(WORK, "spex.lock"), join(cloned, "spex.lock"));
  const unplaced = await ok(cloned, "list");
  assert.match(unplaced, /^ {2}demo\/tool +1\.\d\.\d +from the registry +not installed$/m);
  assert.ok(unplaced.endsWith("\nNot installed yet — spex install\n"), `[cli-6] the files not installed, last with the command that installs them: ${unplaced}`);
});

test("cli-15: list shows a pending spec after scaffold, deletion and a fresh clone", async () => {
  const dir = workingFolder(join(SCRATCH, "pending-spec"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const next = "spec needs specs/ — spex scaffold, then spex install";
  assert.ok((await ok(dir, "add", "demo/base")).includes(next));
  assert.ok((await ok(dir, "list")).includes(next));
  await ok(dir, "scaffold", ".");
  const place = async (root: string, installed: boolean) => {
    const file = join(root, "specs", "packages", "base.md");
    const before = snapshot(root);
    const listed = await ok(root, "list");
    const state = installed ? "installed" : "not installed";
    const advice = installed ? "To place missing specs, run spex install" : "Not installed yet — spex install";
    assert.match(listed, new RegExp(`^  demo/base +1\\.0\\.0 +from the registry +${state}\\n    spec not placed yet$`, "m"));
    assert.ok(listed.endsWith(`\n${advice}\n`), listed);
    assert.deepEqual(snapshot(root), before, "[cli-6] inspection writes nothing");
    assert.equal(existsSync(file), false);
    assert.match(await ok(root, "install"), /^ {2}Placed spec in specs\/packages\/base\.md \(original\)$/m);
    const after = stamps(root);
    assert.match(await ok(root, "install"), /^ {2}spec in specs\/packages\/base\.md \(original\)$/m);
    assert.deepEqual(stamps(root), after);
    assert.doesNotMatch(await ok(root, "list"), /not placed yet|Not installed yet|To place missing specs/);
    return readFileSync(file);
  };
  const placed = await place(dir, true);
  rmSync(join(dir, "specs", "packages", "base.md"));
  assert.deepEqual(await place(dir, true), placed);
  const clone = workingFolder(join(SCRATCH, "pending-clone"));
  mkdirSync(join(clone, "specs"));
  for (const file of ["spex.yaml", "spex.lock"]) copyFileSync(join(dir, file), join(clone, file));
  assert.deepEqual(await place(clone, false), placed);
});

test("cli-15: list and install explain a missing locked folder or manifest", async () => {
  const dir = workingFolder(join(SCRATCH, "missing-folder"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const kit = join(dir, "kit");
  await makeRelease(kit, manifestOf("demo/tool", "1.0.0", ["skills/tool"]), skillFiles("tool", "1.0.0"));
  await ok(dir, "add", "demo/tool", "--path", "kit");
  renameSync(kit, join(dir, "moved"));
  for (const cause of ["no folder at kit", "kit has no meta.yaml, so it is no package"]) {
    const remedy = `${cause} — fix its path in spex.yaml, or spex remove demo/tool`;
    const before = snapshot(dir);
    const listed = await ok(dir, "list");
    assert.ok(listed.endsWith(`demo/tool: ${remedy}\n`), listed);
    assert.deepEqual(snapshot(dir), before);
    assert.ok((await ok(dir, "install")).includes(remedy));
    mkdirSync(kit, { recursive: true });
  }
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, readFileSync(yaml, "utf8").replace("path: kit", "path: elsewhere"));
  const fix = "demo/tool: no folder at elsewhere — fix its path in spex.yaml, or spex remove demo/tool\n";
  assert.ok((await ok(dir, "list")).endsWith(fix), "[cli-6] the request takes precedence over the stale lock");
  rmSync(join(dir, "spex.lock"));
  assert.ok((await ok(dir, "list")).endsWith(fix), "[cli-6] no install hint for a missing source");
  await ok(dir, "remove", "demo/tool");
  assert.doesNotMatch(await ok(dir, "list"), /demo\/tool/);
});

test("cli-15: install refreshes a folder's edited skill and list flags a version change", async () => {
  const kit = workingFolder(join(SCRATCH, "list-kit"));
  writeFileSync(join(kit, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await makeRelease(join(kit, "kit"), manifestOf("acme/kit", "0.1.0", ["skills/kit"]), skillFiles("kit", "0.1.0"));
  await ok(kit, "add", "acme/kit", "--path", "kit");
  const source = join(kit, "kit", "skills", "kit", "SKILL.md");
  const original = readFileSync(source, "utf8");
  const edited = `${original}Live edit.\n`;
  const lock = readFileSync(join(kit, "spex.lock"));
  writeFileSync(source, edited);
  assert.match(await ok(kit, "list"), /^ {2}kit {2}\.agents\/skills, \.claude\/skills$/m, "[cli-6] the placed skill");
  const copies = [".spex", ".agents", ".claude"].map((folder) => join(kit, folder, "skills", "kit", "SKILL.md"));
  for (const copy of copies) assert.equal(readFileSync(copy, "utf8"), original, "[cli-6] list leaves the copies alone");
  assert.match(await ok(kit, "install"), /^Placed skill kit in \.agents\/skills, \.claude\/skills$/m);
  for (const copy of copies) assert.equal(readFileSync(copy, "utf8"), edited, "[cli-4] install refreshes each copy");
  assert.deepEqual(readFileSync(join(kit, "spex.lock")), lock, "[cli-4] a skill edit leaves the lock unchanged");

  // A change to the version in meta.yaml does make the lock stale.
  writeFileSync(join(kit, "kit", "meta.yaml"), stringifyYaml(manifestOf("acme/kit", "0.2.0", ["skills/kit"])));
  assert.ok((await ok(kit, "list")).endsWith("\nacme/kit changed in kit: version 0.1.0 is now 0.2.0 — spex update\n"), "[cli-6] a folder package changed, in the Packages tab's words");
  writeFileSync(join(kit, "kit", "meta.yaml"), stringifyYaml(manifestOf("acme/kit", "0.2.0", [])));
  const broken = await ok(kit, "list");
  assert.match(broken, /\nacme\/kit changed in kit: its meta\.yaml cannot be read: .+ — fix kit\/meta\.yaml, then spex update\n$/, `[cli-6] a meta.yaml that cannot be read is fixed first: ${broken}`);
  assert.doesNotMatch(broken, /release refused/, "[cli-6] no word of the library's own");
});

test("cli-15: locked path manifest problems each get one applicable remedy", async () => {
  const dir = workingFolder(join(SCRATCH, "path-manifest-remedies"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  acme/kit: {path: kit}\n`);
  const folder = join(dir, "kit");
  const meta = manifestOf("acme/kit", "1.0.0", ["skills/kit"]);
  await makeRelease(folder, meta, skillFiles("kit", "1.0.0"));
  await ok(dir, "install");
  const file = join(folder, "meta.yaml");
  const missing = "missing version — add a full version such as version: 1.0.0";
  const extra = 'unknown field "extra"';
  for (const [fields, refusal, listing] of [
    [{ format: 4 }, "format 4 is from a newer Spex — update Spex", "format 4 is from a newer Spex — update Spex"],
    [{ format: "3" }, "format must be a number — write format: 3 without quotes",
      "format must be a number — write format: 3 without quotes, then spex update"],
    [{ version: undefined, extra: true }, `${missing}; meta.yaml: ${extra} — fix its meta.yaml, then retry`,
      `${missing}; ${extra} — fix kit/meta.yaml, then spex update`],
  ] as const) {
    writeFileSync(file, stringifyYaml({ ...meta, ...fields }));
    const before = snapshot(dir);
    for (const command of ["install", "update"]) {
      const ran = await spex(dir, command);
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.equal(ran.stderr, `spex ${command}: acme/kit: kit is not a package: meta.yaml: ${refusal}\n`);
      assert.deepEqual(snapshot(dir), before);
    }
    const listed = await ok(dir, "list");
    assert.ok(listed.endsWith(`\nacme/kit changed in kit: its meta.yaml cannot be read: ${listing}\n`), listed);
    assert.deepEqual(snapshot(dir), before);
  }
  writeFileSync(file, stringifyYaml(meta));
  await ok(dir, "update");
});

test("cli-15: update reports actual skill changes at an unchanged folder version", async () => {
  const dir = workingFolder(join(SCRATCH, "update-skills"));
  const source = join(dir, "kit");
  const release = (skills: string[]) => makeRelease(source,
    manifestOf("demo/kit", "1.0.0", skills.map((id) => `skills/${id}`)),
    { ...skillFiles("alpha", "1.0.0"), ...skillFiles("beta", "1.0.0") });
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  demo/kit:\n    path: kit\n`);
  await release(["alpha"]);
  await ok(dir, "install");
  await release(["alpha", "beta"]);
  const added = await ok(dir, "update");
  assert.match(added, /^Placed skill beta in \.agents\/skills, \.claude\/skills$/m);
  assert.doesNotMatch(added, /alpha|Up to date/);
  for (const agent of [".agents", ".claude"]) {
    assert.ok(existsSync(join(dir, agent, "skills/beta/SKILL.md")));
  }
  // One copy is already gone. Its old manifest alone proves no removal.
  rmSync(join(dir, ".agents/skills/alpha"), { recursive: true });
  await release(["beta"]);
  const removed = await ok(dir, "update");
  assert.match(removed, /^Removed skill alpha from \.claude\/skills$/m);
  assert.doesNotMatch(removed, /beta|Up to date/);
  assert.ok(!existsSync(join(dir, ".claude/skills/alpha")));
  assert.equal(await ok(dir, "update"), "Up to date\n");
});

test("cli-15: update locks existing requests and their dependencies without editing spex.yaml", async () => {
  const requests = `# keep this comment\nformat: 2\nregistry: ${registry.url}\npackages:\n  demo/other:\n    version: 1.0.0\n`;
  for (const command of ["update", "install"]) {
    const dir = workingFolder(join(SCRATCH, `first-lock-${command}`));
    const yaml = join(dir, "spex.yaml");
    writeFileSync(yaml, requests);
    const result = await ok(dir, command);
    assert.match(result, /^Wrote spex\.lock$/m);
    assert.doesNotMatch(result, /^Added /m);
    if (command === "update") {
      assert.match(result, /^Locked demo\/other 1\.0\.0$/m);
      assert.match(result, /^Locked demo\/base 1\.0\.0 for demo\/other$/m);
    } else {
      assert.match(result, /^Installed demo\/other 1\.0\.0$/m);
      assert.match(result, /^Installed demo\/base 1\.0\.0$/m);
    }
    assert.equal(readFileSync(yaml, "utf8"), requests);
    const lock = parseLock(readFileSync(join(dir, "spex.lock"), "utf8"));
    assert.equal(lock.requests, requestsDigest(requests));
    assert.deepEqual(lock.packages["demo/base"]!.requiredBy, ["demo/other"]);
    assert.equal(await ok(dir, "update"), "Up to date\n");
  }
});

test("cli-15: update separates version changes, lock repairs and rewritten specs", async () => {
  const dir = workingFolder(join(SCRATCH, "update-report"));
  mkdirSync(join(dir, "specs"));
  const yaml = join(dir, "spex.yaml");
  const lock = join(dir, "spex.lock");
  const spec = join(dir, "specs/packages/base.md");
  const skill = join(dir, ".agents/skills/other/SKILL.md");
  writeFileSync(yaml, `format: 2\nregistry: ${registry.url}\npackages:\n  demo/other:\n    version: 1.0.0\n`);
  await ok(dir, "install");
  const original = readFileSync(lock);
  rmSync(skill);
  assert.equal(await ok(dir, "update"), "Placed skill other in .agents/skills\n");
  assert.ok(existsSync(skill));
  writeFileSync(lock, "# edit\n" + original);
  assert.equal(await ok(dir, "update"), "Up to date\nUpdated spex.lock\n");
  assert.deepEqual(readFileSync(lock), original);
  rmSync(spec);
  assert.equal(await ok(dir, "update"), "Up to date\ndemo/base\n  spec in specs/packages/base.md (original)\n");
  writeFileSync(yaml, readFileSync(yaml, "utf8").replace("1.0.0", "1.2.0"));
  assert.equal(await ok(dir, "update"), "Updated demo/other 1.0.0 → 1.2.0\nPlaced skill other in .agents/skills, .claude/skills\n");
});

test("cli-15: re-adding a folder or registry package preserves its aliases", async () => {
  const dir = workingFolder(join(SCRATCH, "re-add-alias"));
  await makeRelease(join(dir, "local"), manifestOf("demo/tool", "1.0.0", ["skills/tool"]), skillFiles("tool", "1.0.0"));
  const yaml = join(dir, "spex.yaml");
  const alias = { "skills/tool": "renamed" };
  writeFileSync(yaml, stringifyYaml({ format: 2, registry: registry.url, packages: { "demo/tool": { path: "local", alias } } }));
  await ok(dir, "install");
  for (const args of [["demo/tool", "--path", "local"], ["demo/tool@1.0.0"], ["demo/tool"]]) {
    await ok(dir, "add", ...args);
    assert.deepEqual(readYaml(yaml).packages["demo/tool"].alias, alias);
    assert.ok(existsSync(join(dir, ".agents/skills/renamed/SKILL.md")));
    assert.ok(!existsSync(join(dir, ".agents/skills/tool")));
    assert.equal(await ok(dir, "add", ...args), "Nothing changed.\n");
  }
});

test("cli-15: spec language choices name exact tags and explain fallback on add, install, update and list", async () => {
  const dir = workingFolder(join(SCRATCH, "spec-languages"));
  mkdirSync(join(dir, "specs", "packages"), { recursive: true });
  const name = "language-check/greeting";
  const folder = join(dir, "local");
  const original = OTHER_MD.replaceAll("other", "greeting");
  const translated = (tag: string): string => original.replace("# greeting: Other", `# greeting: ${tag}`);
  const placed = join(dir, "specs", "packages", "greeting.md");
  const fixture = async (tags: string[], language?: string): Promise<void> => {
    rmSync(folder, { recursive: true, force: true });
    await makeRelease(folder, { ...manifestOf(name, "1.0.0", ["spec"]), ...(language ? { language } : {}) }, {
      "spec/greeting.md": original,
      ...Object.fromEntries(tags.map((tag) => [`spec/greeting.${tag}.md`, translated(tag)])),
    });
  };
  const preference = (language?: string): void => {
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, language, packages: { [name]: { path: "local" } } }));
  };
  const check = (output: string, chosen: string, warning?: string, action = ""): void => {
    assert.match(output, new RegExp(`^ +${exactly(`${action}spec in specs/packages/greeting.md (${chosen})`)}$`, "m"));
    assert.equal(readFileSync(placed, "utf8"), `<!-- Placed by Spex from ${name} 1.0.0; an edit makes this file yours. -->\n\n${chosen === "original" ? original : translated(chosen)}`);
    if (warning) assert.match(output, new RegExp(`^ +${exactly(warning)}$`, "m"));
    else assert.doesNotMatch(output, /unavailable|using original|This release offers|This release has no language tags/);
  };
  const listed = async (chosen: string, warning?: string): Promise<void> => {
    const before = stamps(dir);
    check(await ok(dir, "list"), chosen, warning);
    assert.deepEqual(stamps(dir), before, "[cli-6] list writes no project files");
  };

  await fixture(["zh-Hans"]);
  preference("ZH-hans");
  check(await ok(dir, "add", name, "--path", "local"), "zh-Hans");
  check(await ok(dir, "install"), "zh-Hans");
  await listed("zh-Hans");

  // A preference change alone must re-place the same selected version.
  preference("zh");
  const pending = stamps(dir);
  assert.match(await ok(dir, "list"), /spec in specs\/packages\/greeting\.md — refresh with spex install/);
  assert.deepEqual(stamps(dir), pending);
  const partial = "language zh unavailable — using original. This release offers zh-Hans.";
  check(await ok(dir, "update"), "original", partial);
  const { source } = parseLock(readFileSync(join(dir, "spex.lock"), "utf8")).packages[name]!;
  assert.ok("version" in source && source.version === "1.0.0");
  await listed("original", partial);
  preference("zh-Hans");
  check(await ok(dir, "add", name, "--path", "local"), "zh-Hans", undefined, "Placed ");
  assert.equal(await ok(dir, "add", name, "--path", "local"), "Nothing changed.\n");

  // No prefix matching in the other direction; retain sorted filename spelling.
  await fixture(["zh-TW", "zh", "zh-CN"], "en");
  preference("zh-Hans");
  const missing = "language zh-Hans unavailable — using original. This release offers en, zh, zh-CN, zh-TW.";
  check(await ok(dir, "update"), "original", missing);
  check(await ok(dir, "install"), "original", missing);
  await listed("original", missing);
  preference("EN");
  assert.equal(await ok(dir, "update"), "Up to date\nUpdated spex.lock\n");
  await listed("original");
  preference();
  assert.equal(await ok(dir, "update"), "Up to date\nUpdated spex.lock\n");
  await listed("original");

  // The original is already in place. A miss still needs explaining,
  // separately from what moved or was written.
  preference("fr");
  const warning = `Warning: ${name}: language fr unavailable — using original. This release offers en, zh, zh-CN, zh-TW.\n`;
  const placedBytes = readFileSync(placed);
  assert.equal(await ok(dir, "update"), `Up to date\nUpdated spex.lock\n${warning}`);
  assert.deepEqual(readFileSync(placed), placedBytes);
  const unchanged = stamps(dir);
  assert.equal(await ok(dir, "update"), `Up to date\n${warning}`);
  assert.equal(await ok(dir, "add", name, "--path", "local"), `Nothing changed.\n${warning}`);
  assert.deepEqual(stamps(dir), unchanged);

  await fixture([]);
  const untagged = "language fr unavailable — using original. This release has no language tags.";
  assert.equal(await ok(dir, "update"), `Up to date\nWarning: ${name}: ${untagged}\n`);
  check(await ok(dir, "install"), "original", untagged);
  await listed("original", untagged);

  // With two unchanged originals, only update reports both fallbacks.
  await makeRelease(join(dir, "second"), manifestOf("demo/other", "1.0.0", ["spec"]), { "spec/other.md": OTHER_MD });
  await ok(dir, "add", "demo/other", "--path", "second");
  assert.equal(await ok(dir, "add", name, "--path", "local"), `Nothing changed.\nWarning: ${name}: ${untagged}\n`);
  assert.deepEqual((await ok(dir, "update")).trimEnd().split("\n").sort(), [
    "Up to date", `Warning: demo/other: ${untagged}`, `Warning: ${name}: ${untagged}`,
  ]);
  await ok(dir, "remove", "demo/other");

  const noClaim = (output: string): void => assert.doesNotMatch(output, /\(original\)|\(zh-Hans\)|language fr unavailable|using original|This release/);
  writeFileSync(placed, `${readFileSync(placed, "utf8")}\nOur edit.\n`);
  noClaim(await ok(dir, "install"));
  noClaim(await ok(dir, "update"));
  noClaim(await ok(dir, "list"));
  await ok(dir, "remove", name);
  writeFileSync(placed, "Our own greeting.\n");
  noClaim(await ok(dir, "add", name, "--path", "local"));
  noClaim(await ok(dir, "list"));
  await ok(dir, "remove", name);
  rmSync(join(dir, "specs"), { recursive: true });
  noClaim(await ok(dir, "add", name, "--path", "local"));
  noClaim(await ok(dir, "list"));
});

test("cli-15: waiting links identify a locked provider's rival and how to free the shared path", async () => {
  const dir = workingFolder(join(SCRATCH, "waiting-links"));
  mkdirSync(join(dir, "specs"));
  await makeRelease(join(dir, "rival"), manifestOf("acme/base", "1.0.0", ["spec"]), { "spec/base.md": OTHER_MD.replaceAll("other", "base") });
  // demo/other provides only a skill and brings in demo/base's spec.
  await makeRelease(join(dir, "reader"), manifestOf("demo/spec", "1.0.0", ["spec"], { "demo/other": "1.0.0" }),
    { "spec/spec.md": DEMO_SPEC_MD.replace("the other", "the base [[base-1](spex:demo/base#base-1)], the other") });
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({
    format: 2, registry: registry.url, packages: { "acme/base": { path: "rival" }, "demo/spec": { path: "reader" } },
  }));
  const text = () => readFileSync(join(dir, "specs/packages/spec.md"), "utf8");
  const advice = "acme/base claims specs/packages/base.md. If you no longer need it, run spex remove acme/base";
  for (const command of ["install", "list"]) {
    const out = await ok(dir, command);
    assert.ok(out.includes("spec not placed — " + advice), out);
    assert.ok(out.includes("1 link waits for demo/base's spec — " + advice), out);
    assert.match(out, /1 link waits for demo\/absent — spex add demo\/absent/);
    assert.match(out, /1 link waits for demo\/other's spec — the locked package provides no spec/);
    assert.doesNotMatch(out, /spex add demo\/(base|other)/);
    assert.doesNotMatch(text(), /base\.md#base-1/);
  }
  await ok(dir, "remove", "acme/base");
  assert.match(text(), /base\.md#base-1/, "[cli-3] removing the rival restores the relative link");
  assert.doesNotMatch(await ok(dir, "list"), /waits for demo\/base/);

  // The remaining provider is a dependency. Removing a request for it cannot free the path.
  const blocked = await ok(dir, "add", "acme/base", "--path", "rival");
  assert.match(blocked, /demo\/base claims specs\/packages\/base\.md.*required by demo\/other.*spex\.yaml.*spex install/);
  assert.doesNotMatch(blocked, /spex remove demo\/base/);
});

test("cli-15: a file at specs/packages blocks the folder until moved aside", async () => {
  const dir = workingFolder(join(SCRATCH, "blocked-folder"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  mkdirSync(join(dir, "specs"));
  const blocker = join(dir, "specs/packages");
  writeFileSync(blocker, "keep me\n");
  for (const args of [["add", "demo/base"], ["list"], ["install"]]) {
    const out = await ok(dir, ...args);
    assert.match(out, /spec not placed — specs\/packages must be a folder\. Move it outside specs\/, then run spex install/);
    assert.doesNotMatch(out, /base\.md/);
    assert.equal(readFileSync(blocker, "utf8"), "keep me\n");
  }
  renameSync(blocker, join(dir, "saved"));
  assert.match(await ok(dir, "install"), /spec in specs\/packages\/base\.md/);
  assert.match(readFileSync(join(blocker, "base.md"), "utf8"), /Placed by Spex from demo\/base/);
});

for (const [source, from, to] of [["registry", "1.1.0", "2.0.0"], ["folder", "0.1.0", "0.2.0"]] as const) {
  test(`cli-15: taking a waiting spec from a ${source} preserves the edited copy`, async () => {
    const dir = workingFolder(join(SCRATCH, `waiting-${source}`));
    mkdirSync(join(dir, "specs"));
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
    const name = "demo/kit";
    const path = "specs/packages/kit.md";
    const file = join(dir, path);
    const spec = (version: string) => OTHER_MD.replaceAll("other", "kit").replace("Other", `Kit ${version}`);
    const release = async (version: string) => {
      const files = { "spec/kit.md": spec(version) };
      if (source === "registry") await publish(name, version, ["spec"], files);
      else await makeRelease(join(dir, "local"), manifestOf(name, version, ["spec"]), files);
    };
    await release(from);
    const add = source === "registry" ? [`${name}@^1.0.0`] : [name, "--path", "local"];
    await ok(dir, "add", ...add);
    const edited = readFileSync(file, "utf8") + "\nMy local note.\n";
    assert.ok(edited.includes(`Placed by Spex from ${name} ${from};`));
    writeFileSync(file, edited);
    await release(to);
    const change = source === "registry" ? ["add", name] : ["update"];
    for (const args of [change, ["list"], ["install"]]) {
      const out = await ok(dir, ...args);
      assert.ok(out.includes(`spec edited in specs/ — left as yours, ${to} waiting. To take it, move ${path} outside specs/, then run spex install`), out);
      assert.equal(readFileSync(file, "utf8"), edited, "[cli-6] the copy still has the old marker and the local edit");
    }
    if (source === "folder") {
      await makeRelease(join(dir, "rival"), manifestOf("acme/kit", from, ["spec"]), { "spec/kit.md": spec(from) });
      await ok(dir, "add", "acme/kit", "--path", "rival");
      const out = await ok(dir, "list");
      assert.match(out, /0\.2\.0 waiting.*acme\/kit would take specs\/packages\/kit\.md/);
      assert.doesNotMatch(out, /To take it, move/);
      await ok(dir, "remove", "acme/kit");
    }
    const saved = join(dir, "my-edits.md");
    renameSync(file, saved);
    await ok(dir, "install");
    assert.equal(readFileSync(file, "utf8"), `<!-- Placed by Spex from ${name} ${to}; an edit makes this file yours. -->\n\n${spec(to)}`);
    assert.equal(readFileSync(saved, "utf8"), edited);
    const listed = await ok(dir, "list");
    assert.ok(listed.includes(`spec in ${path} (original)`), listed);
    assert.ok(!listed.includes(`${to} waiting`), listed);
  });
}

test("cli-15: a package's spec is placed in specs/ under its marker line, its links relative or waiting for their package, a file of its name blocking it, a hand edit left as yours across an update and at the removal", async () => {
  const dir = workingFolder(join(SCRATCH, "placing"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "scaffold");
  assert.ok(statSync(join(dir, "specs", "packages")).isDirectory(), "a scaffolded specs/");
  const placed = join(dir, "specs", "packages", "spec.md");
  const text = (): string => readFileSync(placed, "utf8");

  // demo/other first, from a folder: its spec placed.
  await makeRelease(join(dir, "kits", "other"), manifestOf("demo/other", "1.0.0", ["spec"]), { "spec/other.md": OTHER_MD });
  const other = await ok(dir, "add", "demo/other", "--path", "kits/other");
  assert.match(other, /^Added demo\/other 1\.0\.0\n {2}spec in specs\/packages\/other\.md \(original\)$/m);
  assert.equal(readFileSync(join(dir, "specs", "packages", "other.md"), "utf8"), `<!-- Placed by Spex from demo/other 1.0.0; an edit makes this file yours. -->\n\n${OTHER_MD}`);

  // Added from the registry: placed, its link to demo/other relative and
  // one waiting for demo/absent.
  const added = await ok(dir, "add", "demo/spec");
  assert.match(added, /^Added demo\/spec 1\.0\.0\n {2}spec in specs\/packages\/spec\.md \(original\)\n {2}1 link waits for demo\/absent — spex add demo\/absent$/m, "[cli-2] the spec's line, its link to demo/other relative, and one line for the package its link waits for");
  assert.doesNotMatch(added, /waits for demo\/other/, "[cli-2] nothing waits for a package whose spec stands");
  assert.ok(text().startsWith("<!-- Placed by Spex from demo/spec 1.0.0; an edit makes this file yours. -->\n\n# spec: Spec\n"), "[cli-2] the placed file opens with the marker line naming the package and version, then a blank line");
  assert.match(text(), /^The spec shall build on the other \[\[other-1\]\(other\.md#other-1\)\] and the absent, one sentence per line \[\[meta-25\]\(\.\.\/meta\.md#meta-25\)\]\.$/m, "[cli-2] the citation of demo/other a relative link, the waiting one removed with its phrase kept, and the relative link to meta.md as it was");
  assert.equal(readPlacedRecord(dir)?.specs["demo/spec"]?.version, "1.0.0", "[cli-2] the release's version recorded");
  assert.doesNotMatch(text(), /spex:/, "[cli-2] specs/ holds no address");
  assert.equal(existsSync(join(dir, ".claude", "skills", "demo-spec")), false, "[cli-2] no spec skill where specs/ stands");
  assert.equal(execFileSync("git", ["status", "--porcelain", "--untracked-files=all", "--", "specs/packages/spec.md"], { cwd: dir, encoding: "utf8" }), "?? specs/packages/spec.md\n", "[cli-2] the placed spec left for the reader to commit");

  // Derived again whenever the set of placed specs changes: demo/other
  // removed, its link waits; added back, it is relative again.
  await ok(dir, "remove", "demo/other");
  assert.match(text(), /^The spec shall build on the other and the absent, one sentence per line \[\[meta-25\]\(\.\.\/meta\.md#meta-25\)\]\.$/m, "[cli-3] the link waits once demo/other's spec no longer stands");
  assert.match(await ok(dir, "list"), /^ {4}spec in specs\/packages\/spec\.md \(original\)\n {4}1 link waits for demo\/absent — spex add demo\/absent\n {4}1 link waits for demo\/other — spex add demo\/other\n/m, "[cli-6] a line per package its links wait for");
  await ok(dir, "add", "demo/other", "--path", "kits/other");
  assert.match(text(), /^The spec shall build on the other \[\[other-1\]\(other\.md#other-1\)\] and the absent, one sentence per line/m, "[cli-2] the citation of demo/other a relative link once its spec stands again");

  const listed = await ok(dir, "list");
  assert.match(listed, /^Installed\n {2}demo\/other +1\.0\.0 +from folder kits\/other +installed\n {4}spec in specs\/packages\/other\.md \(original\)\n {2}demo\/spec +1\.0\.0 +from the registry +installed\n {4}spec in specs\/packages\/spec\.md \(original\)\n {4}1 link waits for demo\/absent — spex add demo\/absent\n/m, "[cli-6] beneath each package its spec's place, then the packages its links wait for");

  // A second package of one <pkg>, zeta/spec: demo/spec, whose copy
  // stands, stays placed and zeta/spec is reported blocked.
  await makeRelease(join(dir, "kits", "zeta"), manifestOf("zeta/spec", "1.0.0", ["spec"]), { "spec/spec.md": "# spec: Zeta\n\n## Intent\n\nZeta's spec.\n\n## External Behavior\n\n### spec-1\n\nZeta shall stand.\n\n## Verification\n\n### spec-2\n\nThe suite shall check [[spec-1](#spec-1)].\n" });
  const before = text();
  const zeta = await ok(dir, "add", "zeta/spec", "--path", "kits/zeta");
  assert.match(zeta, /^Added zeta\/spec 1\.0\.0\n {2}spec not placed — demo\/spec claims specs\/packages\/spec\.md\. If you no longer need it, run spex remove demo\/spec$/m, "[cli-2] the second of one <pkg> reported blocked");
  assert.equal(text(), before, "[cli-2] the first's copy as it was");
  assert.match(await ok(dir, "list"), /^ {2}demo\/spec +1\.0\.0 +from the registry +installed\n {4}spec in specs\/packages\/spec\.md \(original\)\n/m, "[cli-6] demo/spec still placed");
  await ok(dir, "remove", "zeta/spec");
  assert.equal(text(), before, "[cli-3] the copy not zeta/spec's stays");

  // A project file of a package's spec's name blocks its placement.
  const ours = join(dir, "specs", "packages", "base.md");
  writeFileSync(ours, "# base: ours\n");
  const blocked = await ok(dir, "add", "demo/base");
  assert.match(blocked, /^Added demo\/base 1\.0\.0\n {2}spec not placed — specs\/packages\/base\.md is in the way\. Move it outside specs\/, then run spex install$/m, "[cli-2] the blocked spec reported in cli-6's words");
  assert.equal(readFileSync(ours, "utf8"), "# base: ours\n", "[cli-2] the project's file as it was");
  assert.equal(readPlacedRecord(dir)?.specs["demo/base"], undefined, "[cli-2] nothing recorded of a spec not placed");
  await ok(dir, "remove", "demo/base");
  assert.equal(readFileSync(ours, "utf8"), "# base: ours\n", "[cli-3] the project's file stays at the removal");

  // A hand edit under the marker line: left standing, read as edited.
  const edited = `${text()}\nOur own note.\n`;
  writeFileSync(placed, edited);
  const installed = await ok(dir, "install");
  assert.match(installed, /^Already installed demo\/spec 1\.0\.0\n {2}spec edited in specs\/ — left as yours$/m, "[cli-4] the edited copy reported, no version waiting");
  assert.equal(text(), edited, "[cli-4] and left as it stands");
  assert.match(await ok(dir, "list"), /^ {2}demo\/spec +1\.0\.0 +from the registry +installed\n {4}spec edited in specs\/ — left as yours\n/m, "[cli-6] read edited");

  // An update to a newer release: the edited copy stands, the newer
  // release's version waiting, its file under .spex/.
  const NEWER_MD = DEMO_SPEC_MD.replace("The spec.\n", "The spec, newer.\n");
  await publish("demo/spec", "1.1.0", ["spec"], { "spec/spec.md": NEWER_MD });
  const moved = await ok(dir, "update");
  const waiting = "spec edited in specs/ — left as yours, 1.1.0 waiting. To take it, move specs/packages/spec.md outside specs/, then run spex install";
  assert.ok(moved.includes(`Updated demo/spec 1.0.0 → 1.1.0\n  ${waiting}\n`), "[cli-5] the edited copy reported with the version that waits");
  assert.equal(text(), edited, "[cli-5] the edited copy left as it stands");
  assert.equal(readFileSync(join(dir, ".spex", "packages", "demo", "spec", "spec", "spec.md"), "utf8"), NEWER_MD, "[cli-5] the newer release's file waits under .spex/");
  assert.ok((await ok(dir, "list")).includes(`\n    ${waiting}\n`), "[cli-6] read edited, the newer version waiting");

  // Removed: the edited copy left as the project's own, an unedited one gone.
  const removed = await ok(dir, "remove", "demo/spec");
  assert.match(removed, /^Removed demo\/spec 1\.1\.0\n {2}spec edited in specs\/ — left as yours$/m, "[cli-3] the edited copy reported in the same words");
  assert.equal(text(), edited, "[cli-3] the edited copy stays");
  assert.deepEqual(Object.keys(readPlacedRecord(dir)?.specs ?? {}), ["demo/other"], "[cli-3] no longer Spex's copy");
  await ok(dir, "remove", "demo/other");
  assert.equal(existsSync(join(dir, "specs", "packages", "other.md")), false, "[cli-3] an unedited copy leaves with its package");
  assert.equal(text(), edited);
});

test("cli-15: the built-in spec package a lock holds installs from this device's seed", async () => {
  // The home's store and cache hold the app's seed of sublang/playbooks;
  // no registry serves it (environments-7).
  const home = join(SCRATCH, "seeded-home");
  mkdirSync(home, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(home, "home.yaml"));
  const staged = join(SCRATCH, "builtins", "18.1.0");
  const main = ["playbooks/code", "playbooks/review"];
  await makeRelease(staged, manifestOf("sublang/playbooks", "18.1.0", main), {
    "playbooks/code/code.md": "# Code\n",
    "playbooks/code/code.playbook/code.registry.js": "export {};\n",
    "playbooks/review/review.md": "# Review\n",
    "playbooks/review/review.playbook/review.registry.js": "export {};\n",
  });
  await seedBuiltinPackage(new ContentStore(home), join(home, "cache"), { name: "sublang/playbooks", version: "18.1.0", dir: staged });
  const dir = workingFolder(join(SCRATCH, "paired"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n  sublang/playbooks:\n    version: ^18.1.0\n`);
  const added = await okAt(home, dir, "add", "demo/tool@^1.0.0");
  assert.match(added, /^Added sublang\/playbooks 18\.1\.0$/m, "[cli-2] resolved from the seed");
  assert.deepEqual(parseLock(readFileSync(join(dir, "spex.lock"), "utf8")).packages["sublang/playbooks"]!.main, main);
  assert.match(added, /^Added demo\/tool 1\.\d\.\d$/m);
  const second = workingFolder(join(SCRATCH, "paired-clone"));
  copyFileSync(join(dir, "spex.yaml"), join(second, "spex.yaml"));
  copyFileSync(join(dir, "spex.lock"), join(second, "spex.lock"));
  assert.match(await okAt(home, second, "install"), /^Installed sublang\/playbooks 18\.1\.0$/m, "[cli-4] installed from the seed");
  assert.deepEqual(snapshot(join(second, ".spex", "packages")), snapshot(join(dir, ".spex", "packages")));
  assert.deepEqual(snapshot(join(second, ".spex", "packages", "sublang", "playbooks")), snapshot(staged));
  for (const id of ["code", "review"]) {
    assert.ok(existsSync(join(second, ".claude", "skills", id, "SKILL.md")), "[cli-4] the playbook launcher");
    assert.equal(existsSync(join(second, ".agents", "skills", id)), false, "[cli-4] no standalone skill");
  }
  assert.match(await okAt(home, second, "list"), /^ {2}sublang\/playbooks +18\.1\.0 +built in +installed$/m, "[cli-6] the built-in row reads built in");
  // Removed as any other package (DR-165): the request, the lock's entry
  // and the installed files go, the rest stays.
  const removed = await okAt(home, second, "remove", "sublang/playbooks");
  assert.match(removed, /^Removed sublang\/playbooks 18\.1\.0$/m, "[cli-3] the built-in removable as any other");
  assert.deepEqual(Object.keys(readYaml(join(second, "spex.yaml")).packages), ["demo/tool"], "[cli-3] its request dropped");
  assert.deepEqual(Object.keys(parseLock(readFileSync(join(second, "spex.lock"), "utf8")).packages), ["demo/tool"], "[cli-3] the lock without it");
  assert.equal(existsSync(join(second, ".spex", "packages", "sublang")), false, "[cli-3] its files gone");
});

test("cli-15: a lock recording the app's built-in at a checksum no registry serves installs the rest and marks the built-in built in", async () => {
  // A real resolution of demo/tool, made in a folder of its own.
  const made = workingFolder(join(SCRATCH, "app-made"));
  writeFileSync(join(made, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(made, "add", "demo/tool@^1.0.0");
  const tool = parseLock(readFileSync(join(made, "spex.lock"), "utf8")).packages["demo/tool"]!;
  const toolVersion = (tool.source as RegistrySourceLock).version.replace(/\./g, "\\.");
  // The files as the app wrote them on a device of its own: the lock
  // records sublang/playbooks resolved from that device's seed, at the
  // checksum of the archive it packed there, which no registry serves;
  // this home holds no seed (environments-7).
  const digest = (text: string): string => createHash("sha256").update(text).digest("hex");
  const locked = (name: string, version: string, id: string, paths: string[]): Resolution => ({
    source: { registry: registry.url, version, checksum: digest(`the archive of ${name} ${version} packed elsewhere`) },
    requiredBy: [],
    main: [`${paths[0]!.split("/")[0]}/${id}`],
    files: ["meta.yaml", ...paths].map((path) => ({ path, sha256: digest(`${name} ${path}`), executable: false })),
  });
  const builtin = locked("sublang/playbooks", "18.1.0", "review", ["playbooks/review/review.md", "playbooks/review/review.playbook/review.registry.js"]);
  // spex.yaml requesting each at a caret of its locked version, and the
  // lock of it.
  const write = (dir: string, packages: Record<string, Resolution>): string => {
    const requests = Object.keys(packages).sort().map((name) => `  ${name}:\n    version: ^${(packages[name]!.source as RegistrySourceLock).version}\n`);
    const text = `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n${requests.join("")}`;
    writeFileSync(join(dir, "spex.yaml"), text);
    writeFileSync(join(dir, "spex.lock"), serializeLock({ format: 2, requests: requestsDigest(text), packages }));
    return readFileSync(join(dir, "spex.lock"), "utf8");
  };
  const dir = workingFolder(join(SCRATCH, "app-written"));
  const lockBytes = write(dir, { "demo/tool": tool, "sublang/playbooks": builtin });

  const installed = await ok(dir, "install");
  assert.match(installed, /^sublang\/playbooks 18\.1\.0 {2}built in — the Spex app installs it when it opens this project$/m, "[cli-4] the built-in marked built in, the Spex app's to install");
  assert.match(installed, new RegExp(`^Installed demo/tool ${toolVersion}\n {2}tool {2}\\.agents/skills, \\.claude/skills$`, "m"), "[cli-4] the rest installed and placed");
  assert.doesNotMatch(installed, /not placed|yours is there/, "[cli-4] the exports cover the installed packages alone");
  assert.equal(readFileSync(join(dir, "spex.lock"), "utf8"), lockBytes, "[cli-4] the lock as written");
  assert.ok(existsSync(join(dir, ".spex", "packages", "demo", "tool", "skills", "tool", "SKILL.md")), "[cli-4] demo/tool under .spex/packages/");
  assert.equal(existsSync(join(dir, ".spex", "packages", "sublang")), false, "[cli-4] the built-in left out");
  for (const folder of [".claude", ".agents"]) assert.ok(existsSync(join(dir, folder, "skills", "tool", "SKILL.md")), `[cli-4] demo/tool exported into ${folder}/skills`);

  const listed = await ok(dir, "list");
  assert.match(listed, /^ {2}sublang\/playbooks +18\.1\.0 +built in +not installed$/m, "[cli-6] the built-in read built in and not installed");
  assert.match(listed, new RegExp(`^  demo/tool +${toolVersion} +from the registry +installed$`, "m"), "[cli-6] the rest installed");
  assert.match(listed, /^ {2}review +not placed: the Spex app installs it$/m, "[cli-6] the built-in's playbook not placed, and why");
  assert.doesNotMatch(listed, /Not installed yet/, "[cli-6] the built-in waits for the Spex app, nothing to install");

  // Again, it installs as it stands: the built-in named, nothing rewritten.
  const before = stamps(dir);
  assert.match(await ok(dir, "install"), /^sublang\/playbooks 18\.1\.0 {2}built in — the Spex app installs it when it opens this project$/m, "[cli-4] named again");
  assert.deepEqual(stamps(dir), before, "[cli-4] a second install rewrites no file");

  // Any other spec package nothing serves fails the install naming it,
  // installing nothing (environments-7).
  const failing = workingFolder(join(SCRATCH, "app-written-gone"));
  const gone = locked("demo/gone", "1.0.0", "gone", ["skills/gone/SKILL.md"]);
  write(failing, { "demo/gone": gone, "demo/tool": tool, "sublang/playbooks": builtin });
  const refused = await spex(failing, "install");
  assert.equal(refused.code, 1, `${refused.stdout}${refused.stderr}`);
  assert.equal(refused.stderr, `spex install: demo/gone: not at ${REGISTRY}, or private — spex login, then retry\n`, "[cli-4] a hidden package may be private");
  assert.equal(existsSync(join(failing, ".spex", "packages")), false, "[cli-4] nothing installed");
});

const APACHE = "\n                                 Apache License\n                           Version 2.0, January 2004\n";
const GREET_MD = '---\nname: greet\ndescription: "Greets: whoever asks"\n---\n\n# Greet\n\nSay hello.\n';
const SPEC_MD = "<!-- SPDX-License-Identifier: Apache-2.0 -->\n\n# hello: Hello\n\n## Intent\n\nThis package states the greeting.\nIt has two lines.\n\nA second paragraph.\n\n## External Behavior\n\n### hello-1\n\nThe greeter shall greet.\n\n## Verification\n\n### hello-2\n\nWhen run, the suite shall assert it greets [[hello-1](#hello-1)].\n";
let projects = 0;
/** The folder cli-16 published acme/hello from. */
let publishedFrom = "";

/** A scratch Git working folder holding a LICENSE, a skill folder under
 * `.claude/skills/` with a nested executable script, and a spec file
 * under `specs/packages/`. The skill beside the
 * spec `hello` is `greet`. */
function project(license: string | null = APACHE): string {
  const dir = workingFolder(join(SCRATCH, `project-${++projects}`));
  mkdirSync(join(dir, ".claude/skills/greet/scripts"), { recursive: true });
  mkdirSync(join(dir, "specs/packages"), { recursive: true });
  if (license !== null) writeFileSync(join(dir, "LICENSE"), license);
  writeFileSync(join(dir, ".claude/skills/greet/SKILL.md"), GREET_MD);
  writeFileSync(join(dir, ".claude/skills/greet/scripts/wave.sh"), "#!/bin/sh\necho hello\n");
  chmodSync(join(dir, ".claude/skills/greet/scripts/wave.sh"), 0o755);
  writeFileSync(join(dir, "specs/packages/hello.md"), SPEC_MD);
  return dir;
}

/** The skills Spex's export lists in an agent folder. */
const exportsIn = (dir: string, folder: string): string[] => {
  const file = join(dir, ...folder.split("/"), ".spex-exports.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).skills : [];
};

/** A snapshot with the packages under development left out: the
 * project's own files, its environment and its placements. */
const outsidePackages = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith("spex-packages")));

/** The spec of a project's package under development, `acme/tools`. */
const TOOLS_MD = "# tools: Tools\n\n## Intent\n\nThe tools' greeting.\n\n## External Behavior\n\n### tools-1\n\nThe tools shall greet.\n\n## Verification\n\n### tools-2\n\nWhen run, the suite shall assert they greet [[tools-1](#tools-1)].\n";
/** A spec of the project alone, of no package. */
const LOCAL_MD = "# local: Local\n\n## Intent\n\nA note of this project alone.\n\n## External Behavior\n\n### local-1\n\nThe note shall stand.\n";
/** The spec `hello` citing an installed package's spec, a package's
 * under development, a spec of no package, a decision record, the specs
 * root's meta.md and itself, by a same-file citation and by its own
 * file. */
const CITING_MD = [
  "# hello: Hello", "", "## Intent", "", "This package states the greeting.", "",
  "## External Behavior", "", "### hello-1", "",
  "The greeter shall greet in the base's words [[base-1](base.md#base-1)] with the tools' greeting [[tools-1](tools.md#tools-1)] as the local note says [[local-1](local.md#local-1)] ([DR-012](../decisions/012-spec-package-files.md)) [[meta-25](../meta.md#meta-25)].",
  "", "## Verification", "", "### hello-2", "",
  "When run, the suite shall assert it greets [[hello-1](#hello-1)] [[hello-1](hello.md#hello-1)].", "",
].join("\n");
/** CITING_MD as a release holds it (environments-42): its citation of
 * meta.md as it was. */
const RELEASED_MD = CITING_MD
  .replace("(base.md#base-1)", "(spex:demo/base#base-1)")
  .replace("(tools.md#tools-1)", "(spex:acme/tools#tools-1)")
  .replace(" [[local-1](local.md#local-1)]", "")
  .replace("[DR-012](../decisions/012-spec-package-files.md)", "DR-012")
  .replace("(hello.md#hello-1)", "(#hello-1)");

test("cli-26: export builds spex-packages/<org>/<pkg>/ by copying the project's files, its spec's citations rewritten, requesting nothing; a second export refreshes it", async () => {
  // A project installing demo/base, whose spec its own spec cites, and
  // developing acme/tools, exported first.
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/base");
  writeFileSync(join(dir, "specs/packages/tools.md"), TOOLS_MD);
  writeFileSync(join(dir, "specs/packages/local.md"), LOCAL_MD);
  writeFileSync(join(dir, "specs/packages/hello.md"), CITING_MD);
  const tools = await ok(dir, "export", "acme/tools", "--spec", "specs/packages/tools.md");
  assert.match(tools, /^ {2}spec tools {2}from specs\/packages\/tools\.md$/m, "[cli-23] a spec alone");
  assert.deepEqual(readYaml(join(dir, "spex-packages/acme/tools/meta.yaml")).main, ["spec"], "[cli-23] main names the supplied spec");
  // A project spec holding CRLF line endings goes into its release with LF.
  const crlf = "# crlf: Crlf\n\n## Intent\n\nThe crlf.\n\n## External Behavior\n\n### crlf-1\n\nThe crlf shall stand.\n\n## Verification\n\n### crlf-2\n\nThe suite shall check [[crlf-1](#crlf-1)].\n";
  writeFileSync(join(dir, "specs", "packages", "crlf.md"), crlf.replaceAll("\n", "\r\n"));
  await ok(dir, "export", "acme/crlf", "--spec", "specs/packages/crlf.md");
  assert.equal(readFileSync(join(dir, "spex-packages/acme/crlf/spec/crlf.md"), "utf8"), crlf, "[cli-23] written with LF line endings");

  const before = snapshot(dir);
  const requests = readFileSync(join(dir, "spex.yaml"), "utf8");
  const lockBytes = readFileSync(join(dir, "spex.lock"), "utf8");
  const requestsBeforeExport = [...registry.script.requests];
  const ran = await spex(dir, "export", "acme/hello", "--skill", ".claude/skills/greet", "--spec", "specs/packages/hello.md");
  assert.deepEqual(registry.script.requests, requestsBeforeExport, "export explains unchecked rights without contacting the registry");
  assert.equal(ran.code, 0, `${ran.stdout}${ran.stderr}`);
  const folder = join(dir, "spex-packages", "acme", "hello");
  assert.deepEqual(readYaml(join(folder, "meta.yaml")), {
    format: 3, org: "acme", name: "hello", version: "0.1.0",
    // The first skill's description; the license read from the Apache
    // LICENSE past its leading whitespace.
    description: "Greets: whoever asks", license: "Apache-2.0", dependencies: {},
    main: ["skills/greet", "spec"],
  }, "[cli-23] format 3 meta.yaml with main in argument order and no assumed language");
  const release = await readPublishableRelease(folder);
  assert.deepEqual(release.files.map((file) => file.path), [
    "LICENSE", "README.md", "meta.yaml", "skills/greet/SKILL.md", "skills/greet/scripts/wave.sh", "spec/hello.md",
  ], "[cli-23] manifest, README, LICENSE, skill and spec, a release the library reads");
  if (process.platform !== "win32") assert.equal(release.files.find((file) => file.path.endsWith("wave.sh"))?.executable, true, "[cli-23] the script stays executable");
  assert.equal(readFileSync(join(folder, "README.md"), "utf8"), "# acme/hello\n\nGreets: whoever asks\n", "[cli-23] the README");
  assert.equal(readFileSync(join(folder, "LICENSE"), "utf8"), APACHE, "[cli-23] the root's LICENSE");
  assert.equal(readFileSync(join(folder, "skills", "greet", "SKILL.md"), "utf8"), GREET_MD, "[cli-23] the skill copied");
  // The spec's citations rewritten for the release (environments-42):
  // the installed package's spec and the one under development cited by
  // address, the spec of no package's citation removed, the decision
  // record's link reduced to its text, its own file a same-file citation.
  assert.equal(readFileSync(join(folder, "spec", "hello.md"), "utf8"), RELEASED_MD, "[cli-23] the spec, its citations rewritten");
  assert.match(RELEASED_MD, /\(DR-012\) \[\[meta-25\]\(\.\.\/meta\.md#meta-25\)\]\.$/m, "[environments-42] the citation of the specs root's meta.md kept as it is");
  assert.equal(ran.stderr, [
    "Warning: hello-1 cites specs/packages/local.md#local-1, a spec of no package — left out of the package, its phrase kept",
    "Warning: hello-1 links DR-012 — the package keeps its text, not the link",
    "Warning: acme/hello cites demo/base. Citations do not install packages. If consumers need demo/base, add it under dependencies in spex-packages/acme/hello/meta.yaml.",
    "Warning: acme/hello cites acme/tools. Citations do not install packages. If consumers need acme/tools, add it under dependencies in spex-packages/acme/hello/meta.yaml.",
    "",
  ].join("\n"), "[cli-23] a warning per citation removed or reduced, naming the item and the target");
  assert.doesNotMatch(ran.stderr, /release/, "[cli-13] no word of the library's own");
  assert.equal(ran.stdout, [
    `Publishing rights for acme are not checked — use a name you can claim at ${registry.url}/account/orgs?scope=registry`,
    "Exported acme/hello 0.1.0 to spex-packages/acme/hello/",
    "  skill greet  from .claude/skills/greet/",
    "  spec hello   from specs/packages/hello.md",
    "Next:",
    "  spex publish acme/hello --dry-run",
    "  spex publish acme/hello",
    "",
  ].join("\n"), "[cli-23] it ends naming the folder, what it holds and the two publish commands");
  // It requests nothing, and copies: the project's files stay as they were.
  assert.equal(readFileSync(join(dir, "spex.yaml"), "utf8"), requests, "[cli-23] no request written");
  assert.equal(readFileSync(join(dir, "spex.lock"), "utf8"), lockBytes, "[cli-23] nothing resolved");
  assert.deepEqual(outsidePackages(snapshot(dir)), outsidePackages(before), "[cli-23] the project's files, its environment and its placements as they were");
  assert.deepEqual(readdirSync(join(dir, "spex-packages", "acme")), ["crlf", "hello", "tools"], "[cli-23] no staging folder left");

  // The folder added by path, as a reader may: its skill now placed in
  // .agents/skills/ by Spex, which a refresh passes over.
  await ok(dir, "add", "acme/hello", "--path", "spex-packages/acme/hello");
  assert.ok(exportsIn(dir, ".agents/skills").includes("greet"));
  assert.ok(!exportsIn(dir, ".claude/skills").includes("greet"));
  // The project holds specs/: the spec is no skill (environments-41).
  assert.equal(existsSync(join(dir, ".claude", "skills", "acme-hello")), false, "[cli-2] the spec not exported as a skill where specs/ stands");

  // A second export after edits, naming no file: the manifest kept as
  // the author left it, the spec and the skill refreshed from the
  // project by identity.
  const meta = join(folder, "meta.yaml");
  const edited = `# Raised by hand\n${readFileSync(meta, "utf8").replace("version: 0.1.0", "version: 0.2.0")}`;
  writeFileSync(meta, edited);
  writeFileSync(join(dir, "specs/packages/hello.md"), `${CITING_MD}A line added later.\n`);
  writeFileSync(join(dir, ".claude/skills/greet/SKILL.md"), `${GREET_MD}Wave too.\n`);
  const refreshed = await ok(dir, "export", "acme/hello");
  assert.ok(refreshed.endsWith([
    "  If 0.2.0 is already published, raise version in spex-packages/acme/hello/meta.yaml before publishing again.",
    "  spex publish acme/hello --dry-run",
    "  spex publish acme/hello",
    "",
  ].join("\n")), "[cli-23] a refresh explains how to publish the changed files");
  assert.equal(readFileSync(meta, "utf8"), edited, "[cli-23] meta.yaml kept as the author left it");
  assert.equal(readFileSync(join(folder, "spec", "hello.md"), "utf8"), `${RELEASED_MD}A line added later.\n`, "[cli-23] the spec refreshed from specs/, its citations rewritten again");
  assert.equal(readFileSync(join(folder, "skills", "greet", "SKILL.md"), "utf8"), `${GREET_MD}Wave too.\n`, "[cli-23] the skill refreshed from the folder Spex did not place");
  assert.match(refreshed, /^Exported acme\/hello 0\.2\.0 to spex-packages\/acme\/hello\/\n {2}skill greet {2}from \.claude\/skills\/greet\/\n {2}spec hello {3}from specs\/packages\/hello\.md\nNext:$/m, "[cli-23] the refresh says what it holds");
  assert.equal(readFileSync(join(dir, "specs/packages/hello.md"), "utf8"), `${CITING_MD}A line added later.\n`, "[cli-23] the project's spec as written");

  // An export adding an artifact gains its entry; the rest is kept.
  mkdirSync(join(dir, ".agents/skills/notes"), { recursive: true });
  writeFileSync(join(dir, ".agents/skills/notes/SKILL.md"), "---\nname: notes\ndescription: Notes\n---\n");
  const adding = await ok(dir, "export", "acme/hello", "--skill", ".agents/skills/notes");
  assert.ok(readFileSync(meta, "utf8").startsWith("# Raised by hand\n"), "[cli-23] the author's comment kept");
  assert.deepEqual(readYaml(meta).main, ["skills/greet", "spec", "skills/notes"], "[cli-23] a new skill appended without reordering existing public paths");
  assert.equal(readFileSync(join(folder, "skills", "notes", "SKILL.md"), "utf8"), "---\nname: notes\ndescription: Notes\n---\n");
  assert.match(adding, /^ {2}skill notes {2}from \.agents\/skills\/notes\/$/m);
  await readPublishableRelease(folder);

  // An artifact found nowhere is reported and left as it was: the
  // folder Spex placed is not the author's.
  renameSync(join(dir, ".claude/skills/greet"), join(dir, ".claude/greet-aside"));
  const missing = await ok(dir, "export", "acme/hello");
  assert.match(missing, /^ {2}skill greet {2}not found in \.agents\/skills or \.claude\/skills — left as it was$/m, "[cli-23] a skill found nowhere reported");
  assert.equal(readFileSync(join(folder, "skills", "greet", "SKILL.md"), "utf8"), `${GREET_MD}Wave too.\n`, "[cli-23] and left as it was");
  renameSync(join(dir, ".claude/greet-aside"), join(dir, ".claude/skills/greet"));

  // A second package under development, of another org, providing a
  // spec tools.md too: the file two packages claim is no package's, its
  // citation removed and the warning naming both (environments-42).
  await ok(dir, "export", "other/tools", "--spec", "specs/packages/tools.md");
  assert.deepEqual(readYaml(join(dir, "spex-packages/other/tools/meta.yaml")).main, ["spec"]);
  const claimed = await spex(dir, "export", "acme/hello");
  assert.equal(claimed.code, 0, `${claimed.stdout}${claimed.stderr}`);
  assert.equal(readFileSync(join(folder, "spec", "hello.md"), "utf8"),
    `${RELEASED_MD.replace(" [[tools-1](spex:acme/tools#tools-1)]", "")}A line added later.\n`,
    "[cli-23] the citation two packages claim left out of the package, its phrase kept");
  assert.equal(claimed.stderr, [
    "Warning: hello-1 cites specs/packages/tools.md#tools-1, which acme/tools and other/tools both claim — left out of the package, its phrase kept",
    "Warning: hello-1 cites specs/packages/local.md#local-1, a spec of no package — left out of the package, its phrase kept",
    "Warning: hello-1 links DR-012 — the package keeps its text, not the link",
    "Warning: acme/hello cites demo/base. Citations do not install packages. If consumers need demo/base, add it under dependencies in spex-packages/acme/hello/meta.yaml.",
    "",
  ].join("\n"), "[cli-23] the warning naming the item, the target and both packages");
  assert.equal(readFileSync(join(dir, "specs/packages/hello.md"), "utf8"), `${CITING_MD}A line added later.\n`, "[cli-23] the project's spec as written");
});

test("cli-26: refresh skips the package's own placed spec, translated or original", async () => {
  for (const language of ["zh-Hans", undefined]) {
    const dir = project();
    const placed = join(dir, "specs/packages/hello.md");
    renameSync(placed, join(dir, "hello.md"));
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, language, packages: {} }));
    await ok(dir, "export", "acme/hello", "--spec", "hello.md", "--language", "en");
    const folder = "spex-packages/acme/hello";
    const translation = SPEC_MD.replace("This package states the greeting.", "这个包规定问候。");
    writeFileSync(join(dir, folder, "spec/hello.zh-Hans.md"), translation);
    await ok(dir, "add", "acme/hello", "--path", folder);
    const copy = readFileSync(placed, "utf8");
    assert.match(copy, /^<!-- Placed by Spex from acme\/hello /);
    assert.ok(copy.endsWith(language ? translation : SPEC_MD));

    const checkRefresh = async () => {
      const before = snapshot(dir);
      const output = await ok(dir, "export", "acme/hello");
      assert.match(output, /spec hello +no original hello\.md under specs\/ — left as it was/);
      assert.deepEqual(snapshot(dir), before, "[cli-23] original, language, translation and placement stay as they were");
    };
    await checkRefresh();
    // A fresh clone has only the marker. An edit can leave only the record.
    if (language) rmSync(join(dir, ".spex/placed.json"));
    else writeFileSync(placed, `${SPEC_MD}Edited placement.\n`);
    await checkRefresh();
  }
});

test("cli-26: refresh accepts equivalent spec and skill copies and ignores links beside originals", async () => {
  const dir = project();
  const spec = "specs/packages/hello.md";
  const skill = ".claude/skills/greet";
  const folder = join(dir, "spex-packages/acme/hello");
  await ok(dir, "export", "acme/hello", "--spec", spec, "--skill", skill);
  const changedSpec = `${SPEC_MD}Equivalent copies refreshed.\n`;
  const changedSkill = `${GREET_MD}Equivalent copies refreshed.\n`;
  writeFileSync(join(dir, spec), changedSpec);
  writeFileSync(join(dir, skill, "SKILL.md"), changedSkill);
  mkdirSync(join(dir, "specs/copies"));
  copyFileSync(join(dir, spec), join(dir, "specs/copies/hello.md"));
  mkdirSync(join(dir, ".agents/skills"), { recursive: true });
  cpSync(join(dir, skill), join(dir, ".agents/skills/greet"), { recursive: true });
  const before = outsidePackages(snapshot(dir));
  await ok(dir, "export", "acme/hello");
  assert.equal(readFileSync(join(folder, "spec/hello.md"), "utf8"), changedSpec);
  assert.deepEqual(snapshot(join(folder, "skills/greet")), snapshot(join(dir, skill)), "[cli-23] equivalent skills preserve companion paths, bytes and modes");
  assert.deepEqual(outsidePackages(snapshot(dir)), before);

  if (process.platform !== "win32") {
    rmSync(join(dir, "specs/copies/hello.md"));
    symlinkSync("../packages/hello.md", join(dir, "specs/copies/hello.md"));
    rmSync(join(dir, ".agents/skills/greet"), { recursive: true });
    symlinkSync("../../.claude/skills/greet", join(dir, ".agents/skills/greet"));
    const linked = snapshot(dir);
    const refreshed = await ok(dir, "export", "acme/hello");
    assert.ok(refreshed.includes(`from ${spec}`), refreshed);
    assert.ok(refreshed.includes(`from ${skill}/`), refreshed);
    assert.deepEqual(snapshot(dir), linked, "[cli-23] links are ignored and original sources remain unchanged");

    renameSync(join(dir, skill), join(dir, "greet"));
    const onlyLink = snapshot(dir);
    assert.match(await ok(dir, "export", "acme/hello"), /skill greet +not found .*left as it was/);
    assert.deepEqual(snapshot(dir), onlyLink, "[cli-23] a link alone is no skill source");
  }
});

test("cli-26: differing discovered specs refuse the whole refresh and --spec chooses the source", async () => {
  for (const difference of ["text", "target", "warning"]) {
    const dir = project();
    const paths = ["specs/packages/hello.md", "specs/copies/hello.md", "specs/third/hello.md"];
    const folder = join(dir, "spex-packages/acme/hello");
    await ok(dir, "export", "acme/hello", "--spec", paths[0]!, "--skill", ".claude/skills/greet");
    // The same relative citation is self-relative in packages/ and a
    // package address in copies/ and third/, despite identical text.
    // A removed citation can also leave identical output but warn
    // about a different target in each folder.
    const original = difference === "target" ? SPEC_MD.replace("(#hello-1)", "(../packages/hello.md#hello-1)")
      : difference === "warning" ? `${SPEC_MD}Consult [[other-1](other.md#other-1)].\n` : SPEC_MD;
    const chosen = difference === "text" ? `${SPEC_MD}Choose this original.\n` : original;
    writeFileSync(join(dir, paths[0]!), original);
    for (const path of paths.slice(1)) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), chosen);
    }
    writeFileSync(join(dir, ".claude/skills/greet/SKILL.md"), `${GREET_MD}Pending skill refresh.\n`);
    const before = snapshot(dir);
    const ran = await spex(dir, "export", "acme/hello");
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stdout, "");
    for (const path of paths) assert.ok(ran.stderr.includes(path), ran.stderr);
    assert.match(ran.stderr, /--spec <file>/);
    assert.deepEqual(snapshot(dir), before, "[cli-23] a competing spec leaves the entire release and pending skill unchanged");
    const chosenPath = paths[1]!;
    await ok(dir, "export", "acme/hello", "--spec", chosenPath);
    const expected = difference === "target" ? chosen.replace("(../packages/hello.md#hello-1)", "(spex:acme/hello#hello-1)")
      : difference === "warning" ? `${SPEC_MD}Consult.\n` : chosen;
    assert.equal(readFileSync(join(folder, "spec/hello.md"), "utf8"), expected);
    assert.equal(readFileSync(join(folder, "skills/greet/SKILL.md"), "utf8"), `${GREET_MD}Pending skill refresh.\n`);
    assert.deepEqual(outsidePackages(snapshot(dir)), outsidePackages(before), "[cli-23] choosing an explicit original leaves all sources unchanged");
  }
});

test("cli-26: differing skill companion bytes or executable flags require --skill before any refresh write", async () => {
  for (const mode of [false, ...(process.platform === "win32" ? [] : [true])]) {
    const dir = project();
    const paths = [".claude/skills/greet", ".agents/skills/greet"];
    const folder = join(dir, "spex-packages/acme/hello");
    await ok(dir, "export", "acme/hello", "--skill", paths[0]!, "--spec", "specs/packages/hello.md");
    mkdirSync(join(dir, ".agents/skills"), { recursive: true });
    cpSync(join(dir, paths[0]!), join(dir, paths[1]!), { recursive: true });
    const companion = join(dir, paths[1]!, "scripts/wave.sh");
    if (mode) chmodSync(companion, 0o644);
    else writeFileSync(companion, "#!/bin/sh\necho chosen\n");
    writeFileSync(join(dir, "specs/packages/hello.md"), `${SPEC_MD}Pending spec refresh.\n`);
    const before = snapshot(dir);
    const ran = await spex(dir, "export", "acme/hello");
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stdout, "");
    assert.match(ran.stderr, /greet/);
    for (const path of paths) assert.ok(ran.stderr.includes(path), ran.stderr);
    assert.match(ran.stderr, /--skill <folder>/);
    assert.deepEqual(snapshot(dir), before, "[cli-23] competing skill companions leave the entire release and pending spec unchanged");
    await ok(dir, "export", "acme/hello", "--skill", paths[1]!);
    assert.deepEqual(snapshot(join(folder, "skills/greet")), snapshot(join(dir, paths[1]!)));
    assert.equal(readFileSync(join(folder, "spec/hello.md"), "utf8"), `${SPEC_MD}Pending spec refresh.\n`);
    assert.deepEqual(outsidePackages(snapshot(dir)), outsidePackages(before));
  }
});

test("cli-26: explicit own placements warn and export without placement markers, preserving nested names and sources", async () => {
  const dir = project();
  const release = join(dir, "spex-packages/acme/hello");
  const original = ".claude/skills/greet";
  writeFileSync(join(dir, original, "scripts/.spex-placed"), "Ordinary nested companion.\n");
  renameSync(join(dir, "specs/packages/hello.md"), join(dir, "hello.md"));
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  await ok(dir, "export", "acme/hello", "--spec", "hello.md", "--skill", original);
  await ok(dir, "add", "acme/hello", "--path", "spex-packages/acme/hello");
  const spec = "specs/packages/hello.md";
  const skill = ".agents/skills/greet";
  assert.match(readFileSync(join(dir, spec), "utf8"), /^<!-- Placed by Spex from acme\/hello /);
  assert.ok(existsSync(join(dir, skill, ".spex-placed")));
  const before = outsidePackages(snapshot(dir));
  const ran = await spex(dir, "export", "acme/hello", "--spec", spec, "--skill", skill);
  assert.equal(ran.code, 0, ran.stdout + ran.stderr);
  for (const path of [spec, skill]) {
    const warning = ran.stderr.split("\n").find((line) => line.includes(path));
    assert.ok(warning, ran.stderr);
    assert.match(warning, /Warning:.*acme\/hello/);
    assert.match(warning, /original/i);
  }
  assert.equal(readFileSync(join(release, "spec/hello.md"), "utf8"), SPEC_MD);
  assert.equal(existsSync(join(release, "skills/greet/.spex-placed")), false);
  assert.equal(readFileSync(join(release, "skills/greet/scripts/.spex-placed"), "utf8"), "Ordinary nested companion.\n");
  assert.deepEqual(outsidePackages(snapshot(dir)), before, "[cli-23] explicit placement export leaves source files, markers and ownership records unchanged");

  // Old exports could already contain a second marker. A fresh clone
  // may have those lines but no placement record.
  rmSync(join(dir, ".spex/placed.json"));
  const marker = readFileSync(join(dir, spec), "utf8").split("\n")[0]!;
  const body = `${SPEC_MD}\n${marker}\n`;
  const stacked = `\uFEFF${marker}\r\n\r\n${marker}\n\n${body}`;
  writeFileSync(join(dir, spec), stacked);
  const fresh = await spex(dir, "export", "other/hello", "--spec", spec);
  assert.equal(fresh.code, 0, fresh.stderr);
  assert.match(fresh.stderr, /Warning:.*acme\/hello/);
  assert.equal(readFileSync(join(dir, "spex-packages/other/hello/spec/hello.md"), "utf8"), body);
  assert.equal(readFileSync(join(dir, spec), "utf8"), stacked);
});

test("cli-26: repeated skill path variants differ from distinct folders declaring one name", async () => {
  for (const refresh of [false, true]) {
    const dir = project();
    const source = ".claude/skills/greet";
    const twin = ".agents/skills/greet";
    mkdirSync(join(dir, ".agents/skills"), { recursive: true });
    cpSync(join(dir, source), join(dir, twin), { recursive: true });
    if (refresh) await ok(dir, "export", "acme/hello", "--skill", source);
    for (const duplicate of [source, `./${source}/`, ".claude/skills/../skills/greet", join(dir, source), twin]) {
      const before = snapshot(dir);
      const ran = await spex(dir, "export", "acme/hello", "--skill", source, "--skill", duplicate);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.equal(ran.stdout, "");
      for (const path of [source, duplicate]) assert.ok(ran.stderr.includes(path), ran.stderr);
      assert.match(ran.stderr, /greet/);
      if (duplicate === twin) assert.match(ran.stderr, /two skills|same (?:skill )?name|both.*named/);
      else {
        assert.match(ran.stderr, /repeat|twice|same folder/i);
        assert.match(ran.stderr, /once/);
      }
      assert.deepEqual(snapshot(dir), before, "[cli-23] duplicate flags refuse before writing on first export and refresh");
    }
  }
});

test("cli-26: refresh after a skill name change explains how to keep or add the skill", async () => {
  const dir = project();
  const pkg = "my-org/my-skill";
  const folder = ".claude/skills/greet";
  const source = join(dir, folder, "SKILL.md");
  const release = join(dir, "spex-packages", pkg);
  await ok(dir, "export", pkg, "--skill", folder);
  const updated = `${GREET_MD}Wave too.\n`;
  const renamed = updated.replace("name: greet", "name: greet2");
  writeFileSync(source, renamed);
  const before = snapshot(dir);
  for (const args of [[], ["--skill", folder]]) {
    const ran = await spex(dir, "export", pkg, ...args);
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, "spex export: the skill greet in .claude/skills/greet: its SKILL.md names greet2 — restore the name greet, or rename the folder to greet2 and export that folder with --skill\n");
    assert.deepEqual(snapshot(dir), before, "[cli-23] neither refusal changes the project or export");
  }

  writeFileSync(source, updated);
  await ok(dir, "export", pkg);
  const old = join(release, "skills/greet");
  assert.equal(readFileSync(join(old, "SKILL.md"), "utf8"), updated, "[cli-23] restoring the name refreshes the original skill");
  const kept = snapshot(old);
  writeFileSync(source, renamed);
  renameSync(join(dir, folder), join(dir, ".claude/skills/greet2"));
  const added = await ok(dir, "export", pkg, "--skill", ".claude/skills/greet2");
  assert.match(added, /skill greet +not found .*left as it was/);
  assert.deepEqual(snapshot(old), kept, "[cli-23] the old skill and its companions stay intact");
  assert.equal(readFileSync(join(release, "skills/greet2/SKILL.md"), "utf8"), renamed);
  assert.deepEqual(readYaml(join(release, "meta.yaml")).main, ["skills/greet", "skills/greet2"]);
});

test("cli-26: refresh keeps authored main order and support roles, refreshes sources by identity and leaves native companions unchanged", async () => {
  const dir = project();
  await ok(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md", "--skill", ".claude/skills/greet");
  const folder = join(dir, "spex-packages", "acme", "hello");
  const meta = join(folder, "meta.yaml");
  assert.deepEqual(readYaml(meta).main, ["spec", "skills/greet"], "[cli-23] spec before skill stays in argument order");
  const companions = {
    "spec/hello.zh-Hans.md": SPEC_MD.replace("This package states the greeting.", "这个包规定问候。"),
    "playbooks/flow/flow.md": "# Flow\n\nRun the authored flow.\n",
    "applets/greet/index.html": "<!doctype html><title>Greet</title>\n",
    "skills/absent/SKILL.md": "---\nname: absent\ndescription: Authored support\n---\n",
  };
  for (const [path, bytes] of Object.entries(companions)) {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), bytes);
  }
  const authored = `# Authored manifest\n${stringifyYaml({
    ...readYaml(meta), version: "0.2.0", language: "en-GB", repository: "https://example.test/acme/hello",
    dependencies: { "demo/base": "^1.0.0" }, main: ["applets/greet", "spec", "playbooks/flow", "skills/absent"],
    "x-note": "Keep the skill greet as support",
  })}`;
  writeFileSync(meta, authored);
  const held = Object.fromEntries(Object.keys(companions).map((path) => [path, readFileSync(join(folder, path), "base64")]));
  writeFileSync(join(dir, "specs", "packages", "hello.md"), `${SPEC_MD}Refreshed original.\n`);
  writeFileSync(join(dir, ".claude", "skills", "greet", "SKILL.md"), `${GREET_MD}Refreshed support.\n`);
  const refreshed = await ok(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md", "--language", "fr");
  assert.match(refreshed, /meta\.yaml keeps language: en-GB — edit language there/);
  assert.equal(readFileSync(meta, "utf8"), authored, "[cli-23] refresh preserves authored fields, main order, support roles and the existing original-spec language");
  assert.equal(readFileSync(join(folder, "spec", "hello.md"), "utf8"), `${SPEC_MD}Refreshed original.\n`, "[cli-23] the original refreshed by identity");
  assert.equal(readFileSync(join(folder, "skills", "greet", "SKILL.md"), "utf8"), `${GREET_MD}Refreshed support.\n`, "[cli-23] a support skill absent from main still refreshes by identity");
  assert.match(refreshed, /^ {2}skill absent {3}not found in \.agents\/skills or \.claude\/skills — left as it was$/m, "[cli-23] a missing source is reported");
  for (const [path, bytes] of Object.entries(held)) assert.equal(readFileSync(join(folder, path), "base64"), bytes, `[cli-23] ${path} stays byte-identical`);
  mkdirSync(join(dir, ".agents", "skills", "notes"), { recursive: true });
  writeFileSync(join(dir, ".agents", "skills", "notes", "SKILL.md"), "---\nname: notes\ndescription: Notes\n---\n");
  await ok(dir, "export", "acme/hello", "--skill", ".agents/skills/notes");
  assert.deepEqual(readYaml(meta), { ...parseYaml(authored), main: ["applets/greet", "spec", "playbooks/flow", "skills/absent", "skills/notes"] }, "[cli-23] only the newly supplied identity appends to main");
  await readPublishableRelease(folder);
});

test("cli-26: refresh reports an untagged original without adding the requested tag", async () => {
  const dir = project();
  const args = ["export", "acme/hello", "--spec", "specs/packages/hello.md"];
  await ok(dir, ...args);
  const meta = join(dir, "spex-packages/acme/hello/meta.yaml");
  const before = readFileSync(meta);
  const report = await ok(dir, ...args, "--language", "fr");
  assert.match(report, /meta\.yaml keeps the original spec untagged — add language: fr there/);
  assert.deepEqual(readFileSync(meta), before);
});

test("cli-26: adding an original spec labels it without language folders, and skill ids may match a spec or applet but not a playbook", async () => {
  const dir = project();
  mkdirSync(join(dir, ".claude", "skills", "hello"), { recursive: true });
  const hello = "---\nname: hello\ndescription: Same id as the spec\n---\n";
  writeFileSync(join(dir, ".claude", "skills", "hello", "SKILL.md"), hello);
  await ok(dir, "export", "acme/hello", "--skill", ".claude/skills/hello");
  const folder = join(dir, "spex-packages", "acme", "hello");
  const meta = join(folder, "meta.yaml");
  const report = await ok(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md", "--language", "zh-Hans", "--skill", ".claude/skills/greet");
  assert.doesNotMatch(report, /meta\.yaml keeps/);
  assert.deepEqual(readYaml(meta).main, ["skills/hello", "spec", "skills/greet"], "[cli-23] new entries append in flag order, even with a skill sharing the spec's id");
  assert.equal(readYaml(meta).language, "zh-Hans", "[cli-23] a newly added original receives the supplied language");
  assert.equal(readFileSync(join(folder, "spec", "hello.md"), "utf8"), SPEC_MD);
  assert.equal(readFileSync(join(folder, "skills", "hello", "SKILL.md"), "utf8"), hello);
  assert.equal(existsSync(join(folder, "spec", "zh-Hans")), false, "[cli-23] no language directory wraps the spec");
  mkdirSync(join(folder, "applets", "hello"), { recursive: true });
  writeFileSync(join(folder, "applets", "hello", "index.html"), "<!doctype html><title>Hello</title>\n");
  writeFileSync(meta, stringifyYaml({ ...readYaml(meta), main: [...readYaml(meta).main, "applets/hello"] }));
  await ok(dir, "export", "acme/hello");
  await readPublishableRelease(folder);
  mkdirSync(join(folder, "playbooks", "flow"), { recursive: true });
  writeFileSync(join(folder, "playbooks", "flow", "flow.md"), "# Flow\n");
  mkdirSync(join(dir, ".claude", "skills", "flow"), { recursive: true });
  writeFileSync(join(dir, ".claude", "skills", "flow", "SKILL.md"), "---\nname: flow\ndescription: Same id as a playbook\n---\n");
  const before = snapshot(dir);
  const collision = await spex(dir, "export", "acme/hello", "--skill", ".claude/skills/flow");
  assert.equal(collision.code, 1, collision.stdout + collision.stderr);
  assert.match(collision.stderr, /(?:skill.*flow.*playbook|playbook.*flow.*skill)/, "[cli-23] the shared skill/playbook id is named");
  assert.deepEqual(snapshot(dir), before, "[cli-23] a shared playbook id refuses before any write");
});

test("cli-26: skill capture skips real engine and Git directories, Git files and Finder metadata without following their contents", async () => {
  const dir = project();
  const skill = join(dir, ".claude", "skills", "greet");
  for (const path of ["node_modules/engine", ".git/objects", "scripts/node_modules/support"]) {
    mkdirSync(join(skill, path), { recursive: true });
    writeFileSync(join(skill, path, "ignored"), "Excluded bytes\n");
  }
  writeFileSync(join(skill, "scripts", ".git"), "gitdir: elsewhere\n");
  writeFileSync(join(skill, ".DS_Store"), "Finder metadata\n");
  if (process.platform !== "win32") symlinkSync(join(SCRATCH, "absent-engine"), join(skill, "node_modules", "engine", "link"));
  const before = snapshot(dir);
  await ok(dir, "export", "acme/hello", "--skill", ".claude/skills/greet");
  const release = await readPublishableRelease(join(dir, "spex-packages", "acme", "hello"));
  assert.deepEqual(release.files.map((file) => file.path), ["LICENSE", "README.md", "meta.yaml", "skills/greet/SKILL.md", "skills/greet/scripts/wave.sh"], "[cli-23] excluded subtrees and files never enter the release");
  assert.deepEqual(outsidePackages(snapshot(dir)), outsidePackages(before), "[cli-23] capture leaves source files and excluded links unchanged");
});

test("cli-26: export and refresh keep skill companions whose paths resemble release-root playbook output", async () => {
  const dir = project();
  const skill = join(dir, ".claude", "skills", "greet");
  const exported = join(dir, "spex-packages", "acme", "hello", "skills", "greet");
  const companions = ["playbooks/helper/helper.fsm.bundle.mjs", "playbooks/helper/.slc/keep.txt"];
  mkdirSync(join(skill, "playbooks", "helper", ".slc"), { recursive: true });
  mkdirSync(join(skill, "playbooks", "helper", "node_modules"), { recursive: true });
  writeFileSync(join(skill, "playbooks", "helper", "node_modules", "ignored.txt"), "Excluded bytes\n");
  for (const phase of ["first export", "refresh"]) {
    for (const path of companions) writeFileSync(join(skill, path), `${path}: ${phase}\n`);
    await okAt(HOME, dir, "export", "acme/hello", ...(phase === "first export" ? ["--skill", ".claude/skills/greet"] : []));
    for (const path of companions) {
      assert.equal(readFileSync(join(exported, path), "utf8"), `${path}: ${phase}\n`, `[cli-23] ${phase} preserves the skill companion ${path}`);
    }
    assert.equal(existsSync(join(exported, "playbooks", "helper", "node_modules")), false, `[cli-23] ${phase} still excludes real node_modules directories`);
  }
});

test("cli-26: export leaves out a citation of the project's own file, though an installed package's spec shares its basename", async () => {
  // demo/base's placement is blocked by the project's own base.md, so
  // that file is no package's spec (environments-42).
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  const own = "# base: Ours\n\n## Intent\n\nThe project's own base.\n\n## External Behavior\n\n### base-1\n\nOurs shall stand.\n";
  writeFileSync(join(dir, "specs/packages/base.md"), own);
  assert.match(await ok(dir, "add", "demo/base"), /^ {2}spec not placed — specs\/packages\/base\.md is in the way\. Move it outside specs\/, then run spex install$/m);
  writeFileSync(join(dir, "specs/packages/hello.md"), SPEC_MD.replace("The greeter shall greet.", "The greeter shall greet in our base's words [[base-1](base.md#base-1)]."));
  const ran = await spex(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md");
  assert.equal(ran.code, 0, `${ran.stdout}${ran.stderr}`);
  assert.equal(readFileSync(join(dir, "spex-packages", "acme", "hello", "spec", "hello.md"), "utf8"), SPEC_MD.replace("The greeter shall greet.", "The greeter shall greet in our base's words."), "[cli-23] the citation removed, its phrase kept, never written as demo/base's address");
  assert.equal(ran.stderr, "Warning: hello-1 cites specs/packages/base.md#base-1, a spec of no package — left out of the package, its phrase kept\n", "[cli-23] warned as a spec of no package");
  assert.equal(readFileSync(join(dir, "specs/packages/base.md"), "utf8"), own, "[cli-23] the project's file as it was");
});

test("cli-26: a first export reads its description and license from the project, and --language labels only the original spec", async () => {
  // A spec alone: the description from its Intent; MIT past a byte
  // order mark.
  const mit = project("﻿\n  MIT License\n\nCopyright (c) 2026\n");
  await ok(mit, "export", "acme/hello", "--spec", "specs/packages/hello.md");
  const spec = (await readPublishableRelease(join(mit, "spex-packages", "acme", "hello"))).manifest;
  assert.equal(spec.description, "This package states the greeting. It has two lines.", "[cli-23] the spec's first paragraph under its Intent heading");
  assert.equal(spec.license, "MIT", "[cli-23] MIT from the root's LICENSE");
  assert.deepEqual(spec.main, ["spec"]);
  assert.equal(spec.language, undefined, "[cli-23] an omitted language tag assumes no English");
  assert.equal(readFileSync(join(mit, "spex-packages", "acme", "hello", "spec", "hello.md"), "utf8"), SPEC_MD, "[cli-23] a spec citing nothing outside itself copied as it is");
  // --description and --license given; no LICENSE where the
  // root holds none.
  const bare = project(null);
  await ok(bare, "export", "acme/notes", "--skill", ".claude/skills/greet", "--description", 'Notes "quoted" #1: done', "--license", "MIT");
  const notes = await readPublishableRelease(join(bare, "spex-packages", "acme", "notes"));
  assert.equal(notes.manifest.description, 'Notes "quoted" #1: done', "[cli-23] --description");
  assert.equal(notes.manifest.license, "MIT", "[cli-23] --license");
  assert.deepEqual(notes.manifest.main, ["skills/greet"], "[cli-23] native skill path");
  assert.ok(notes.files.some((file) => file.path === "skills/greet/SKILL.md"), "[cli-23] the skill at skills/<id>/");
  assert.equal(existsSync(join(bare, "spex-packages", "acme", "notes", "LICENSE")), false, "[cli-23] no LICENSE where the root holds none");
  // No LICENSE and no --license: Apache-2.0.
  const plain = project(null);
  await ok(plain, "export", "acme/hello", "--spec", "specs/packages/hello.md", "--language", "zh-Hans");
  const placed = await readPublishableRelease(join(plain, "spex-packages", "acme", "hello"));
  assert.equal(placed.manifest.license, "Apache-2.0", "[cli-23] Apache-2.0 where the root holds no LICENSE");
  assert.equal(placed.manifest.language, "zh-Hans");
  assert.ok(placed.files.some((file) => file.path === "spec/hello.md"), "[cli-23] the original has no suffix");
});

test("cli-26: missing and blank skill descriptions warn about discovery through export, refresh and publication", async () => {
  for (const [kind, field] of [["missing", ""], ["blank", 'description: "  "\n']] as const) {
    const dir = project();
    const name = `acme/discovery-${kind}`;
    const source = ".claude/skills/greet/SKILL.md";
    const copy = `spex-packages/${name}/skills/greet/SKILL.md`;
    const text = `---\nname: greet\n${field}---\n\nSay hello.\n`;
    writeFileSync(join(dir, source), text);
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
    const warns = (ran: Ran, path: string): void => {
      assert.ok(ran.stderr.includes(path), ran.stderr);
      assert.match(ran.stderr, /warn/i);
      assert.match(ran.stderr, /agent.*discover|discover.*agent/i);
      assert.match(ran.stderr, /description/i);
    };
    const before = stamps(dir);
    const missing = await spex(dir, "export", name, "--skill", ".claude/skills/greet");
    assert.equal(missing.code, 1, missing.stdout + missing.stderr);
    warns(missing, source);
    assert.match(missing.stderr, /^spex export: no package description.*\nWarning:/, "[cli-23] the package refusal comes before the skill warning");
    assert.match(missing.stderr, /--description/);
    assert.deepEqual(stamps(dir), before, "[cli-23] asking for the package description writes nothing");

    const exported = await spex(dir, "export", name, "--skill", ".claude/skills/greet", "--description", "A greeting package");
    assert.equal(exported.code, 0, exported.stdout + exported.stderr);
    warns(exported, source);
    assert.deepEqual(outsidePackages(stamps(dir)), before, "[cli-23] warning-only export preserves project inputs");
    const refreshed = await spex(dir, "export", name);
    assert.equal(refreshed.code, 0, refreshed.stdout + refreshed.stderr);
    warns(refreshed, source);
    const released = stamps(dir);
    for (const extra of [["--dry-run"], []]) {
      const ran = await spexAt(PUBLISHER, dir, "publish", name, ...extra);
      assert.equal(ran.code, 0, ran.stdout + ran.stderr);
      warns(ran, copy);
      assert.deepEqual(stamps(dir), released, "[cli-9] warning-only preview and upload change no project files");
    }
    assert.equal(readFileSync(join(dir, source), "utf8"), text);
    assert.equal(readFileSync(join(dir, copy), "utf8"), text, "[cli-23] the warning does not repair the skill implicitly");
    writeFileSync(join(dir, source), GREET_MD);
    const corrected = await spex(dir, "export", name);
    assert.equal(corrected.code, 0, corrected.stdout + corrected.stderr);
    assert.equal(corrected.stderr, "", "[cli-23] a corrected skill clears the discovery warning");
    const preview = await spexAt(PUBLISHER, dir, "publish", name, "--dry-run");
    assert.equal(preview.code, 0, preview.stdout + preview.stderr);
    assert.equal(preview.stderr, "", "[cli-9] a corrected release clears the discovery warning");
    assert.equal(readYaml(join(dir, `spex-packages/${name}/meta.yaml`)).description, "A greeting package");
  }
});

test("cli-26: inferred Intent descriptions reduce Markdown to text while explicit descriptions stay verbatim", async () => {
  const paragraph = "Build **clear** _greetings_ with `hello`, per [DR-012](../decisions/012-spec-package-files.md).\nRead [the guide](https://example.com/guide).";
  const plain = "Build clear greetings with hello, per DR-012. Read the guide.";
  for (const explicit of [false, true]) {
    const dir = project();
    const source = SPEC_MD.replace("This package states the greeting.\nIt has two lines.", paragraph);
    writeFileSync(join(dir, "specs/packages/hello.md"), source);
    const before = stamps(dir);
    await ok(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md", ...(explicit ? ["--description", paragraph] : []));
    const description = explicit ? paragraph : plain;
    assert.equal(readYaml(join(dir, "spex-packages/acme/hello/meta.yaml")).description, description, "[cli-23] only inferred text is reduced");
    assert.ok(readFileSync(join(dir, "spex-packages/acme/hello/README.md"), "utf8").includes(description), "[cli-23] README uses the chosen description");
    assert.deepEqual(outsidePackages(stamps(dir)), before, "[cli-23] description inference preserves source files");
  }
});

test("cli-26: a mismatched spec basename names the actual source and offers an export that succeeds", async () => {
  const dir = project();
  const source = "specs/packages/base.md";
  const text = SPEC_MD.replaceAll("hello", "base");
  writeFileSync(join(dir, source), text);
  const before = stamps(dir);
  const ran = await spex(dir, "export", "acme/other", "--spec", source);
  assert.equal(ran.code, 1, ran.stdout + ran.stderr);
  assert.ok(ran.stderr.includes(source), ran.stderr);
  assert.match(ran.stderr, /other\.md/, "[cli-23] the requested basename is explained");
  assert.match(ran.stderr, /spex export acme\/base/, "[cli-23] the suggested package matches the actual spec");
  assert.doesNotMatch(ran.stderr, /(?:its items|items are)\s+other-<N>/i, "[cli-23] the diagnostic does not invent the source's item identity");
  assert.deepEqual(stamps(dir), before, "[cli-23] basename refusal changes nothing");
  await ok(dir, "export", "acme/base", "--spec", source);
  assert.equal(readFileSync(join(dir, "spex-packages/acme/base/spec/base.md"), "utf8"), text);
  assert.deepEqual(outsidePackages(stamps(dir)), before, "[cli-23] following the remedy preserves the original");
});

test("cli-26: translation item differences name both files and missing and extra ids before refresh or preview", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const source = "specs/packages/hello.md";
  const original = "spex-packages/acme/hello/spec/hello.md";
  const translation = "spex-packages/acme/hello/spec/hello.fr.md";
  await ok(dir, "export", "acme/hello", "--spec", source, "--language", "en");
  writeFileSync(join(dir, translation), SPEC_MD);
  const changed = SPEC_MD.replace("### hello-2", "### hello-3");
  writeFileSync(join(dir, source), changed);
  const differences = (ran: Ran, compared: string): void => {
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.ok(ran.stderr.includes(compared), ran.stderr);
    assert.ok(ran.stderr.includes(translation), ran.stderr);
    assert.match(ran.stderr, /missing[^\n;]*hello-3/i);
    assert.match(ran.stderr, /extra[^\n;]*hello-2/i);
  };
  const before = stamps(dir);
  const uploads = registry.script.requests.filter((request) => request.startsWith("PUT "));
  differences(await spex(dir, "export", "acme/hello"), source);
  assert.deepEqual(stamps(dir), before, "[cli-23] the retained translation blocks the whole refresh without writes");
  // Preview compares the retained translation to the captured original.
  writeFileSync(join(dir, original), changed);
  const previewBefore = stamps(dir);
  differences(await spexAt(PUBLISHER, dir, "publish", "acme/hello", "--dry-run"), original);
  assert.deepEqual(stamps(dir), previewBefore, "[cli-9] translation diagnosis during preview writes nothing");
  assert.deepEqual(registry.script.requests.filter((request) => request.startsWith("PUT ")), uploads);
  writeFileSync(join(dir, translation), changed);
  await ok(dir, "export", "acme/hello");
  await okAt(PUBLISHER, dir, "publish", "acme/hello", "--dry-run");
  assert.equal(readFileSync(join(dir, original), "utf8"), changed);
  assert.equal(readFileSync(join(dir, translation), "utf8"), changed, "[cli-23] the repaired translation stays as authored");
  assert.equal(readFileSync(join(dir, source), "utf8"), changed);
});

test("cli-26: first export and refresh report each source spec problem once before requesting a description", async () => {
  const source = "./specs/packages/hello.md";
  const args = ["export", "acme/hello", "--spec", source];
  const heading = 'the first heading must be "# hello: <Title>"';
  const sections = ["Intent", "External Behavior", "Verification"].map((title) => `missing required "## ${title}" section`);
  const duplicate = SPEC_MD.replace("# hello: Hello", "# hello").replace("## Verification", "### hello-1\n\nAgain.\n\n## Verification");
  for (const phase of ["first export", "explicit refresh", "discovered refresh"]) {
    const dir = project();
    if (phase !== "first export") await ok(dir, ...args);
    const invocation = phase === "discovered refresh" ? ["export", "acme/hello"] : args;
    const label = phase === "discovered refresh" ? "the spec specs/packages/hello.md" : `--spec ${source}`;
    for (const [content, problems] of [
      [duplicate, [heading, "item ID hello-1 is defined 2 times"]],
      ["# hello: Hello\n\nJust text.\n", sections],
      ["", [heading, ...sections]],
      [Buffer.from([0, 0xff, 0x80, 0]), [heading, ...sections]],
    ] as const) {
      writeFileSync(join(dir, source), content);
      const before = snapshot(dir);
      for (const extra of [[], ["--description", "A greeting"]]) {
        const ran = await spex(dir, ...invocation, ...extra);
        assert.equal(ran.code, 1, phase);
        assert.equal(ran.stdout, "");
        assert.equal(ran.stderr, `spex export: ${label}: ${problems.join("; ")} — fix the spec, then retry\n`, phase);
        assert.deepEqual(snapshot(dir), before, `[cli-23] ${phase} refused inputs stay unchanged`);
        assert.equal(existsSync(join(dir, "spex-packages")), phase !== "first export");
      }
    }
  }
  const dir = project();
  writeFileSync(join(dir, source), SPEC_MD.replace(/## Intent[\s\S]*?## External Behavior/, "## Intent\n\n## External Behavior"));
  const missing = await spex(dir, ...args);
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /pass --description <text>/);
  assert.equal(existsSync(join(dir, "spex-packages")), false);
  await ok(dir, ...args, "--description", "A greeting");
  const release = await readPublishableRelease(join(dir, "spex-packages/acme/hello"));
  assert.equal(release.manifest.description, "A greeting");
});

test("cli-26: invalid skill companions name their supplied or discovered sources before any export write", { skip: process.platform === "win32" ? "filesystem reserves these filenames" : false }, async () => {
  const source = "./.claude/skills/greet";
  for (const phase of ["first export", "explicit refresh", "discovered refresh"]) {
    const dir = project();
    const outside = join(SCRATCH, `outside-skill-${projects}`, "notes");
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "SKILL.md"), "---\nname: notes\ndescription: Notes\n---\n");
    const args = ["export", "acme/hello", "--skill", source, "--skill", outside];
    if (phase !== "first export") await ok(dir, ...args);
    writeFileSync(join(dir, source, "scripts/bad:name.txt"), "bad name\n");
    writeFileSync(join(outside, "CON.txt"), "reserved name\n");
    const before = snapshot(dir);
    const outsideBefore = snapshot(outside);
    const ran = await spex(dir, ...(phase === "discovered refresh" ? ["export", "acme/hello"] : args));
    const label = phase === "discovered refresh" ? "the skill greet in .claude/skills/greet" : `--skill ${source}`;
    assert.equal(ran.code, 1, phase);
    assert.equal(ran.stdout, "");
    assert.ok(ran.stderr.includes(`${label}/scripts/bad:name.txt: is not portable:`), ran.stderr);
    if (phase !== "discovered refresh") assert.ok(ran.stderr.includes(`--skill ${outside}/CON.txt: is not portable: has the Windows device name "CON.txt"`), ran.stderr);
    assert.doesNotMatch(ran.stderr, /spex-packages\/acme\/hello\/skills\//, "[cli-23] no proposed copy is presented as the input to repair");
    assert.deepEqual(snapshot(dir), before, `[cli-23] ${phase} writes nothing`);
    assert.deepEqual(snapshot(outside), outsideBefore);
  }
});

test("cli-26: colliding skill companions name both actual input paths", async (t) => {
  for (const phase of ["first export", "explicit refresh", "discovered refresh"]) {
    const dir = project();
    const source = "./.claude/skills/greet";
    const args = ["export", "acme/hello", "--skill", source];
    if (phase !== "first export") await ok(dir, ...args);
    writeFileSync(join(dir, source, "Notes.md"), "one\n");
    try { writeFileSync(join(dir, source, "notes.md"), "two\n", { flag: "wx" }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") { t.skip("filesystem folds these filenames"); return; }
      throw error;
    }
    const before = snapshot(dir);
    const ran = await spex(dir, ...(phase === "discovered refresh" ? ["export", "acme/hello"] : args));
    const label = phase === "discovered refresh" ? "the skill greet in .claude/skills/greet" : `--skill ${source}`;
    assert.equal(ran.code, 1, phase);
    assert.equal(ran.stdout, "");
    assert.ok(ran.stderr.includes(`${label}/notes.md: is not unique after NFC and case folding: it collides with ${label}/Notes.md`), ran.stderr);
    assert.deepEqual(snapshot(dir), before, `[cli-23] ${phase} writes nothing`);
  }
});

test("cli-26: refresh keeps diagnostics for retained translations and support entries beside source problems", async () => {
  const dir = project();
  const source = "./specs/packages/hello.md";
  await ok(dir, "export", "acme/hello", "--spec", source);
  const folder = join(dir, "spex-packages/acme/hello");
  writeFileSync(join(folder, "spec/hello.fr.md"), SPEC_MD.replace("### hello-2", "### hello-1"));
  mkdirSync(join(folder, "applets/manual"), { recursive: true });
  writeFileSync(join(folder, "applets/manual/notes.md"), "No entry page.\n");
  writeFileSync(join(dir, source), SPEC_MD.replace("# hello: Hello", "# hello"));
  const before = snapshot(dir);
  for (const args of [["--spec", source], []]) {
    const ran = await spex(dir, "export", "acme/hello", ...args);
    const label = args.length ? `--spec ${source}` : "the spec specs/packages/hello.md";
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.ok(ran.stderr.includes(`${label}: the first heading must be "# hello: <Title>"`), ran.stderr);
    assert.ok(ran.stderr.includes("spex-packages/acme/hello/spec/hello.fr.md: item ID hello-1 is defined 2 times"), ran.stderr);
    assert.equal(ran.stderr.split("item ID hello-1 is defined 2 times").length - 1, 1);
    assert.match(ran.stderr, /spex-packages\/acme\/hello\/spec\/hello\.fr\.md: a translation must keep the original item ids/);
    assert.match(ran.stderr, /spex-packages\/acme\/hello\/applets\/manual: applet manual has no index\.html/);
    assert.doesNotMatch(ran.stderr, /\(meta-\d+\)/);
    assert.deepEqual(snapshot(dir), before, "[cli-23] source and retained-file refusals write nothing");
  }
});

test("cli-26: first export accepts an empty destination and protects existing contents", async () => {
  const dir = project();
  const folder = join(dir, "spex-packages/acme/hello");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const mode = statSync(folder).mode;
  const empty = snapshot(dir);
  const invalid = await spex(dir, "export", "acme/hello");
  assert.equal(invalid.code, 1);
  assert.match(invalid.stderr, /name at least one skill or spec/);
  assert.deepEqual(snapshot(dir), empty);
  const args = ["export", "acme/hello", "--skill", ".claude/skills/greet"];
  if (process.platform !== "win32") {
    const link = join(folder, "../linked");
    symlinkSync("hello", link);
    const linked = snapshot(dir);
    const result = await spex(dir, "export", "acme/linked", "--skill", ".claude/skills/greet");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /is not a folder/);
    assert.deepEqual(snapshot(dir), linked);
    rmSync(link);
  }
  const hidden = join(folder, ".keep");
  writeFileSync(hidden, "authored\n");
  const before = snapshot(dir);
  const occupied = await spex(dir, ...args);
  assert.equal(occupied.code, 1);
  assert.match(occupied.stderr, /meta\.yaml is missing or not a regular file/);
  assert.deepEqual(snapshot(dir), before);
  rmSync(hidden);
  await ok(dir, ...args);
  assert.equal(statSync(folder).mode, mode);
  assert.deepEqual((await readPublishableRelease(folder)).manifest.main, ["skills/greet"]);
  assert.deepEqual(readdirSync(join(folder, "..")), ["hello"]);
});

test("cli-26: malformed skill YAML identifies the source and line before description or name advice", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const skill = ".claude/skills/greet";
  const source = join(dir, skill, "SKILL.md");
  const folder = join(dir, "spex-packages/acme/hello");
  const copy = join(folder, "skills/greet/SKILL.md");
  const broken = "---\nname: greet\ndescription: [unclosed\n---\n";
  const corrected = '---\nname: "greet"\ndescription: >-\n  Greet:\n  say hello\n---\n';
  const sent = registry.script.requests.length;
  const refuses = async (args: string[], path: string, cause: RegExp): Promise<void> => {
    const before = stamps(dir);
    const ran = await spexAt(PUBLISHER, dir, ...args);
    assert.equal(ran.code, 1, ran.stderr);
    assert.ok(ran.stderr.includes(path), ran.stderr);
    assert.match(ran.stderr, cause);
    assert.doesNotMatch(ran.stderr, /missing SKILL\.md|name differs|no name field|--description/);
    assert.deepEqual(stamps(dir), before, "[cli-23, cli-9] malformed skill leaves every file unchanged");
    assert.equal(registry.script.requests.length, sent, "[cli-9] malformed skill precedes registry access");
  };
  const first = ["export", "acme/hello", "--skill", skill];
  const syntax = /invalid YAML.*missing closing \] for \[ opened at line 3, column 14/;
  writeFileSync(source, "---\nname: greet\n");
  await refuses(first, skill + "/SKILL.md", /missing closing ---.*line 1, column 1/);
  writeFileSync(source, broken);
  for (const extra of [[], ["--description", "d"]]) {
    await refuses([...first, ...extra], skill + "/SKILL.md", syntax);
  }
  writeFileSync(source, corrected);
  await ok(dir, ...first);
  assert.equal((await readPublishableRelease(folder)).manifest.description, "Greet: say hello");
  assert.equal(readFileSync(copy, "utf8"), corrected);
  writeFileSync(source, broken.replaceAll("\n", "\r\n"));
  await refuses(first, skill + "/SKILL.md", syntax);
  await refuses(["export", "acme/hello"], skill + "/SKILL.md", syntax);
  writeFileSync(source, "---\nname: greet\nother: one\nother: two\n---\n");
  await refuses(first, skill + "/SKILL.md", /repeated key "other" at line 4, column 1/);
  writeFileSync(source, corrected);
  writeFileSync(copy, broken);
  for (const extra of [["--dry-run"], []]) {
    await refuses(["publish", "acme/hello", ...extra], "skills/greet/SKILL.md", syntax);
  }
  await ok(dir, "export", "acme/hello");
  assert.equal(readFileSync(copy, "utf8"), corrected);
  assert.match(await okAt(PUBLISHER, dir, "publish", "--dry-run"), /Local files validated/);
});

test("cli-26: export refuses each rule before writing anything", async () => {
  const dir = project();
  const skillAt = (name: string, text: string): void => {
    mkdirSync(join(dir, ".claude/skills", name), { recursive: true });
    writeFileSync(join(dir, ".claude/skills", name, "SKILL.md"), text);
  };
  mkdirSync(join(dir, ".claude/skills/empty"));
  writeFileSync(join(dir, ".claude/skills/empty/README.md"), "No skill here.\n");
  skillAt("spaced", "---\nname: Release Notes\ndescription: Spaced\n---\n");
  skillAt("unnamed", "---\ndescription: Unnamed\n---\n");
  skillAt("numeric", "---\nname: 123\ndescription: Numeric\n---\n");
  skillAt("twin", "---\nname: greet\ndescription: Twin\n---\n");
  skillAt("undescribed", "---\nname: undescribed\n---\n");
  skillAt("hello", "---\nname: hello\ndescription: Same id as the spec\n---\n");
  skillAt("marked", "﻿---\nname: marked\ndescription: Marked\n---\n");
  skillAt("colon", "---\nname: colon\ndescription: Greets: whoever asks\n---\n");
  writeFileSync(join(dir, "specs/packages/other.md"), "# other\n\n## Intent\n\nOther.\n");
  writeFileSync(join(dir, "specs/packages/plain.md"), "# plain: Plain\n\n## Intent\n\n## External Behavior\n\n## Verification\n");
  const links = process.platform !== "win32";
  if (links) {
    skillAt("linked", "---\nname: linked\ndescription: Linked\n---\n");
    symlinkSync("../greet/SKILL.md", join(dir, ".claude/skills/linked/other.md"));
    skillAt("piped", "---\nname: piped\ndescription: Piped\n---\n");
    execFileSync("mkfifo", [join(dir, ".claude/skills/piped/pipe")]);
  }
  const skill = [".claude/skills/greet"];
  const cases: [string, string[], RegExp][] = [
    ["a name of capitals", ["acme/Hello", "--skill", ...skill], /<org>\/<pkg>.*lowercase/],
    ["a name of one part", ["hello", "--skill", ...skill], /<org>\/<pkg>/],
    ["a name part past 64 characters", [`acme/${"a".repeat(65)}`, "--skill", ...skill], /at most 64 characters/],
    ["a first export naming no artifact", ["acme/hello"], /at least one skill or spec/],
    ["a skill folder that is not there", ["acme/hello", "--skill", ".claude/skills/absent"], /is not a folder holding a SKILL\.md/],
    ["a skill folder without SKILL.md", ["acme/hello", "--skill", ".claude/skills/empty"], /no SKILL\.md/],
    ["a SKILL.md behind a byte order mark", ["acme/hello", "--skill", ".claude/skills/marked"], /byte order mark/],
    ["a SKILL.md frontmatter that is no YAML", ["acme/hello", "--skill", ".claude/skills/colon"], /holds ": " unquoted/],
    ["an invalid skill name", ["acme/hello", "--skill", ".claude/skills/spaced"], /SKILL\.md name "Release Notes" is not an Agent Skills name.*lowercase/],
    ["an absent skill name", ["acme/hello", "--skill", ".claude/skills/unnamed"], /SKILL\.md has no name field.*lowercase/],
    ["a numeric skill name", ["acme/hello", "--skill", ".claude/skills/numeric"], /SKILL\.md needs a text value for name.*lowercase/],
    ["a manual playbook", ["acme/hello", "--playbook", "pb"], /unknown option --playbook.*playbooks\/<id>\/<id>\.md by hand under spex-packages\/<org>\/<pkg>\/.*list playbooks\/<id> in meta\.yaml's main/],
    ["a manual applet", ["acme/hello", "--applet=ap"], /unknown option --applet.*applets\/<id>\/index\.html by hand under spex-packages\/<org>\/<pkg>\/.*list applets\/<id> in meta\.yaml's main/],
    ["two skills of one id", ["acme/hello", "--skill", ...skill, "--skill", ".claude/skills/twin"], /two skills are named greet/],
    ["an invalid original-spec language tag", ["acme/hello", "--spec", "specs/packages/hello.md", "--language", "en_US"], /--language.*language tag/],
    ["an overlong language subtag", ["acme/hello", "--spec", "specs/packages/hello.md", "--language", "en-123456789"], /--language.*language tag/],
    ["a language tag without a spec", ["acme/hello", "--skill", ...skill, "--language", "zh-Hans"], /--language.*--spec/],
    ["a spec of another basename", ["acme/hello", "--spec", "specs/packages/other.md"], /must be named hello\.md/],
    ["no description from any source", ["acme/plain", "--skill", ".claude/skills/undescribed", "--spec", "specs/packages/plain.md"], /--description/],
    ...(links ? [
      ["a skill folder holding a link", ["acme/hello", "--skill", ".claude/skills/linked"], /holds a link at other\.md/],
      ["a skill folder holding a special file", ["acme/hello", "--skill", ".claude/skills/piped"], /holds a special file at pipe/],
    ] as [string, string[], RegExp][] : []),
  ];
  const refused = async (label: string, args: string[], cause: RegExp): Promise<void> => {
    const before = snapshot(dir);
    const ran = await spex(dir, "export", ...args);
    assert.equal(ran.code, 1, `${label}: ${ran.stdout}${ran.stderr}`);
    assert.match(ran.stderr, cause, `[cli-23] ${label}`);
    assert.match(ran.stderr, /^spex export: [a-z"-]/, `[cli-13] ${label} is a phrase in the CLI's voice`);
    assert.equal(ran.stdout, "", label);
    assert.deepEqual(snapshot(dir), before, `[cli-23] ${label} writes nothing`);
  };
  for (const [label, args, cause] of cases) {
    await refused(label, args, cause);
    assert.equal(existsSync(join(dir, "spex-packages")), false, `${label} makes no spex-packages/`);
  }
  // A folder whose meta.yaml names another package.
  await makeRelease(join(dir, "spex-packages", "acme", "hello"), manifestOf("acme/other", "0.1.0", ["skills/greet"]), { "skills/greet/SKILL.md": GREET_MD });
  await refused("a folder whose meta.yaml names another package", ["acme/hello", "--skill", ...skill], /^spex export: spex-packages\/acme\/hello holds acme\/other, not acme\/hello — set name: hello in its meta\.yaml, or move this folder to spex-packages\/acme\/other\/ and run spex export acme\/other$/m);
  renameSync(join(dir, "spex-packages/acme/hello"), join(dir, "spex-packages/acme/other"));
  assert.match(await ok(dir, "export", "acme/other"), /Exported acme\/other/);
  // A later export refreshing a skill folder that now holds a link.
  if (links) {
    await ok(dir, "export", "acme/kit", "--skill", ...skill);
    symlinkSync("SKILL.md", join(dir, ".claude/skills/greet/again.md"));
    await refused("a refreshed skill folder holding a link", ["acme/kit"], /^spex export: the skill greet in \.claude\/skills\/greet holds a link at again\.md — a package holds files only$/m);
  }
});

test("cli-16: a differing manifest name precedes spec layout errors on refresh, preview and publication", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const folder = join(dir, "spex-packages/acme/hello");
  const manifest = { ...manifestOf("acme/hello", "0.1.0", ["spec"]), language: "en" };
  await makeRelease(folder, manifest, { "spec/hello.md": SPEC_MD });
  const meta = join(folder, "meta.yaml");
  writeFileSync(meta, stringifyYaml({ ...manifest, name: "other" }));

  // The manifest is valid in isolation. Its different name would make
  // spec/hello.md appear outside the release layout and language: en
  // appear to lack an original spec if layout validation ran first.
  const before = stamps(dir);
  const sent = registry.script.requests.length;
  const cause = "spex-packages/acme/hello holds acme/other, not acme/hello — set name: hello in its meta.yaml and update the spec filenames, headings and item IDs to match, or move this folder to spex-packages/acme/other/ and run ";
  for (const args of [
    ["publish", "acme/hello", "--dry-run"],
    ["publish", "--dry-run"],
    ["publish", "acme/hello"],
    ["publish"],
    ["export", "acme/hello"],
    ["export", "acme/hello", "--spec", "specs/packages/hello.md"],
  ]) {
    const command = args[0]!;
    const retry = `spex ${command} acme/other${command === "publish" ? " --dry-run" : ""}`;
    const ran = await spexAt(PUBLISHER, dir, ...args);
    assert.deepEqual(ran, { code: 1, stdout: "", stderr: `spex ${command}: ${cause}${retry}\n` }, `[cli-13] ${args.join(" ")} reports only the identity mismatch`);
    assert.deepEqual(stamps(dir), before, "[cli-9, cli-23] refusal rewrites no source, release or environment file");
    assert.equal(registry.script.requests.length, sent, "[cli-9] identity refusal precedes every registry request and upload");
  }

  writeFileSync(meta, stringifyYaml(manifest));
  const corrected = stamps(dir);
  assert.match(await okAt(PUBLISHER, dir, "publish", "acme/hello", "--dry-run"), /Publishing acme\/hello@0\.1\.0/);
  assert.deepEqual(stamps(dir), corrected, "[cli-9] corrected preview writes nothing");
  assert.equal(registry.script.requests.slice(sent).some((request) => request.startsWith("PUT ")), false, "[cli-9] corrected preview uploads nothing");
});

test("cli-16: publish points to the matching folder or path request before suggesting another name", async () => {
  const dir = project();
  const configure = (packages: Record<string, { path: string }>): void => {
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages }));
  };
  const refused = async (cause: string, ...args: string[]): Promise<void> => {
    const before = snapshot(dir);
    const sent = registry.script.requests.length;
    const result = await spex(dir, "publish", ...args);
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "spex publish: " + cause + "\n");
    assert.deepEqual(snapshot(dir), before);
    assert.equal(registry.script.requests.length, sent);
  };
  const source = "spex-packages/acme/hello";
  const target = "spex-packages/zeta/hello";
  const custom = "local releases/hello";
  await makeRelease(join(dir, source), manifestOf("zeta/hello", "0.1.0", ["skills/greet"]), { "skills/greet/SKILL.md": GREET_MD });
  configure({});
  const fix = " holds zeta/hello, not acme/hello — set org: acme in its meta.yaml";
  const move = source + fix + ", or move this folder to " + target + "/ and run spex publish zeta/hello --dry-run";
  await refused(move, "acme/hello");
  await refused(move, "--dry-run");
  configure({ "zeta/hello": { path: custom } });
  await refused(source + fix, "acme/hello", "--dry-run");
  configure({});
  mkdirSync(join(dir, "spex-packages/zeta"));
  renameSync(join(dir, source), join(dir, target));
  assert.match(await ok(dir, "publish", "zeta/hello", "--dry-run"), /Publishing zeta\/hello@0\.1\.0/);

  mkdirSync(join(dir, "local releases"));
  renameSync(join(dir, target), join(dir, custom));
  configure({ "acme/hello": { path: custom } });
  const preview = ["--registry", registry.url, "--dry-run"];
  await refused(custom + fix + `, or rename the request in spex.yaml to zeta/hello and run spex publish zeta/hello --registry ${registry.url} --dry-run`, "acme/hello", ...preview);
  configure({ "acme/hello": { path: custom }, "zeta/hello": { path: "elsewhere" } });
  await refused(custom + fix, "acme/hello", "--dry-run");
  configure({ "zeta/hello": { path: custom } });
  assert.match(await ok(dir, "publish", "zeta/hello", ...preview), /Publishing zeta\/hello@0\.1\.0/);
});

function preparePublisher(): void {
  // The publisher's home lists another instance first, its default, and
  // is signed in at the stand-in, which spex.yaml names as its space.
  const elsewhere = "http://127.0.0.1:9";
  mkdirSync(PUBLISHER, { recursive: true });
  writeFileSync(join(PUBLISHER, "home.yaml"), stringifyYaml({
    format: 2, device: randomUUID(), origin: elsewhere, own: "pat", folders: [],
    instances: [
      { origin: elsewhere, clientId: "spex", account: { id: "7", login: "pat", displayName: "Pat" } },
      { origin: registry.url, clientId: "spex", account: { id: "7", login: "pat", displayName: "Pat" }, displayName: "Stand-in Space" },
    ],
  }));
  assert.ok(fileCredentialStore(PUBLISHER, registry.url, "registry").replace(null, { access: TOKEN, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${TOKEN}` }));
  registry.script.setPrivate("acme", [TOKEN]);
  registry.script.setOrgs(TOKEN, [{ name: "acme", path: "acme", role: "Owner" }]);
}

test("cli-16: publication checks core YAML tags and version length before contacting the registry", async () => {
  const dir = project();
  const name = "acme/core-tags";
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const folder = await makeRelease(join(dir, "spex-packages", name), manifestOf(name, "1.0.0", ["skills/help"]), skillFiles("help", "1.0.0"));
  const meta = join(folder, "meta.yaml");
  const skill = join(folder, "skills/help/SKILL.md");
  const text = readFileSync(meta, "utf8");
  const front = readFileSync(skill, "utf8");
  for (const [file, bad, cause] of [
    [meta, text + "x-t: !!binary aGVsbG8=\n", /meta\.yaml.*binary/i],
    [skill, front.replace("name: help", "name: help\nx-t: !!timestamp 2001-01-01"), /SKILL\.md.*timestamp/i],
    [meta, text.replace("1.0.0", "1.0.0-" + "a".repeat(300)), /meta\.yaml.*version.*256.*bytes/i],
  ] as const) {
    writeFileSync(file, bad);
    const before = stamps(dir);
    const sent = registry.script.requests.length;
    for (const extra of [["--dry-run"], []]) {
      const result = await spexAt(PUBLISHER, dir, "publish", name, ...extra);
      assert.equal(result.code, 1, result.stdout + result.stderr);
      assert.match(result.stderr, cause);
      assert.deepEqual(stamps(dir), before);
      assert.equal(registry.script.requests.length, sent);
    }
    writeFileSync(file, file === meta ? text : front);
  }
  writeFileSync(meta, text + "x-t: !!str aGVsbG8=\n");
  await okAt(PUBLISHER, dir, "publish", name, "--dry-run");
  await okAt(PUBLISHER, dir, "publish", name);
});

test("cli-16: publication warns about equal build precedence and exact add explains the selected build", async () => {
  const dir = project();
  const name = "acme/builds";
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const folder = await makeRelease(join(dir, "spex-packages", name), manifestOf(name, "0.3.0+b1", ["skills/builds"]), skillFiles("builds", "0.3.0+b1"));
  await okAt(PUBLISHER, dir, "publish", name);
  writeFileSync(join(folder, "meta.yaml"), stringifyYaml(manifestOf(name, "0.3.0+b2", ["skills/builds"])));
  const before = stamps(dir);
  for (const extra of [["--dry-run"], []]) {
    const result = await spexAt(PUBLISHER, dir, "publish", name, ...extra);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stderr, /0\.3\.0\+b1/);
    assert.match(result.stderr, /same precedence|equal precedence/i);
    assert.match(result.stderr, /build metadata/i);
    assert.deepEqual(stamps(dir), before);
  }
  // The stand-in lists the earlier build first. Keep the registry's tie order.
  await okAt(PUBLISHER, dir, "add", name + "@~0.3.0");
  const selected = () => readYaml(join(dir, "spex.lock")).packages[name].source.version;
  assert.equal(selected(), "0.3.0+b1");
  for (let i = 0; i < 2; i++) {
    const result = await okAt(PUBLISHER, dir, "add", name + "@0.3.0+b2");
    assert.match(result, /0\.3\.0\+b1/);
    assert.match(result, /0\.3\.0\+b2/);
    assert.match(result, /ignor.*build metadata|build metadata.*ignor/i);
    assert.equal(readYaml(join(dir, "spex.yaml")).packages[name].version, "0.3.0+b2");
    assert.equal(selected(), "0.3.0+b1");
  }
});

test("cli-16: publication checks declared dependencies only with rights and keeps advice separate from upload", async () => {
  const dir = project();
  const name = "acme/check-deps";
  const deps = { "demo/unlisted": "^1.0.0", "demo/tool": "^3.0.0", "demo/busy": "1.0.0", "demo/base": "^1.0.0" };
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  await makeRelease(join(dir, "spex-packages", name), manifestOf(name, "1.0.0", ["skills/check-deps"], deps), skillFiles("check-deps", "1.0.0"));
  const before = stamps(dir);
  const route = "/api/v1/packages/demo/busy";
  registry.script.answer(route, { status: 503, body: { error: { code: "provider_unavailable", message: "try later" } } });
  try {
    const start = registry.script.requests.length;
    await okAt(HOME, dir, "publish", name, "--dry-run");
    assert.ok(!registry.script.requests.slice(start).some((r) => r.includes("/api/v1/packages/")));
    for (const extra of [["--dry-run"], []]) {
      const at = registry.script.requests.length;
      const result = await spexAt(PUBLISHER, dir, "publish", name, ...extra);
      assert.equal(result.code, 0, result.stderr);
      assert.match(result.stderr, /demo\/unlisted.*missing or private/i);
      assert.match(result.stderr, /demo\/tool@\^3\.0\.0.*no matching/i);
      assert.match(result.stderr, /could not check.*demo\/busy/i);
      assert.doesNotMatch(result.stderr, /demo\/base|demo\/busy.*missing/);
      const sent = registry.script.requests.slice(at);
      assert.deepEqual(sent.filter((r) => r.startsWith("GET /api/v1/packages/")).sort(),
        Object.keys(deps).map((pkg) => "GET /api/v1/packages/" + pkg).sort());
      assert.equal(sent.filter((r) => r.startsWith("PUT ")).length, extra.length ? 0 : 1);
      assert.deepEqual(stamps(dir), before);
    }
  } finally { registry.script.answer(route, null); }
});

test("cli-16: publish by name to the registry spex.yaml names, named by its own display name, a dry run publishing nothing, each refusal before any upload", async () => {
  registry.script.clearRequests();
  const uploads = (): string[] => registry.script.requests.filter((request) => request.startsWith("PUT "));

  const dir = publishedFrom = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  await okAt(PUBLISHER, dir, "export", "acme/hello", "--skill", ".claude/skills/greet", "--spec", "specs/packages/hello.md");

  const files = ["LICENSE", "README.md", "meta.yaml", "skills/greet/SKILL.md", "skills/greet/scripts/wave.sh", "spec/hello.md"];
  const sizes = files.map((file) => readFileSync(join(dir, "spex-packages/acme/hello", file)).length);
  const previewOutput = (signedIn: boolean): string => [
    `Publishing acme/hello@0.1.0 to ${REGISTRY}`,
    ...(signedIn ? [] : [`Org not checked — sign in to ${REGISTRY} with spex login --registry ${registry.url} to check publishing rights`]),
    "Files (dry run, nothing published):",
    ...files.map((file, index) => `  ${file}  ${sizes[index]} ${sizes[index] === 1 ? "byte" : "bytes"}`),
    `Total: ${files.length} files, ${sizes.reduce((total, size) => total + size, 0)} bytes before packaging`,
    signedIn ? "Local files validated and publishing rights checked." : "Local files validated.",
    "On upload, the registry checks size limits, the file count and whether this version already exists.",
    "",
  ].join("\n");
  const dry = await okAt(PUBLISHER, dir, "publish", "acme/hello", "--dry-run");
  assert.equal(dry, previewOutput(true), "[cli-9] the registry's own name, captured sizes and totals, checked rights and upload-only checks");
  assert.deepEqual(uploads(), [], "[cli-9] a dry run publishes nothing");

  assert.ok(registry.script.requests.includes("GET /api/v1/account/orgs"), "the signed-in dry run checks publishing rights");
  const unsigned = await okAt(HOME, dir, "publish", "acme/hello", "--dry-run");
  assert.equal(unsigned, previewOutput(false), "[cli-9] unsigned preview reports local validation and unchecked rights");
  for (const orgs of [[], [{ name: "other", path: "acme", role: "Owner" }]]) {
    registry.script.setOrgs(TOKEN, orgs);
    for (const args of [["--dry-run"], []]) {
      const refused = await spexAt(PUBLISHER, dir, "publish", "acme/hello", ...args);
      assert.equal(refused.code, 1);
      assert.equal(refused.stderr, `spex publish: acme is not yours at ${REGISTRY} — claim it at ${registry.url}/account/orgs?scope=registry\n`);
      assert.deepEqual(uploads(), [], "an empty or nonmatching org list prevents any upload");
    }
  }
  registry.script.setOrgs(TOKEN, [{ name: "acme", path: "acme", role: "Owner" }]);
  registry.script.answer("/api/v1/account/orgs", { status: 200, body: { unreadable: true } });
  try {
    for (const args of [["--dry-run"], []]) {
      const refused = await spexAt(PUBLISHER, dir, "publish", "acme/hello", ...args);
      assert.equal(refused.code, 1, refused.stdout + refused.stderr);
      assert.match(refused.stderr, new RegExp(`(?:orgs at ${REGISTRY} could not be read|could not check publishing rights at ${REGISTRY})`), "[cli-9] an unavailable authorization answer is distinguished from denied rights");
      assert.deepEqual(uploads(), [], "[cli-9] unavailable rights authorize no preview or upload");
    }
  } finally {
    registry.script.answer("/api/v1/account/orgs", null);
  }
  registry.script.refuseTokens(TOKEN, "token_expired");
  try {
    for (const args of [["--dry-run"], []]) {
      const refused = await spexAt(PUBLISHER, dir, "publish", "acme/hello", ...args);
      assert.equal(refused.code, 1);
      assert.equal(refused.stderr, `spex publish: sign-in expired at ${REGISTRY} — spex login --registry ${registry.url}\n`);
      assert.deepEqual(uploads(), [], "an expired sign-in prevents any upload");
    }
  } finally {
    registry.script.refuseTokens(null);
  }

  const published = await okAt(PUBLISHER, dir, "publish", "acme/hello");
  assert.equal(published, `Publishing acme/hello@0.1.0 to ${REGISTRY}\nPublished: ${registry.url}/acme/hello\n`, "[cli-9] the package's page at the registry");
  assert.deepEqual(uploads(), ["PUT /api/v1/packages/acme/hello/0.1.0"]);
  const reader = new RegistryClient({ url: registry.url, token: async () => TOKEN });
  assert.deepEqual((await reader.index("acme/hello")).versions.map((entry) => entry.version), ["0.1.0"], "[cli-9] the release landed there");
  const previewStart = registry.script.requests.length;
  assert.equal(await okAt(PUBLISHER, dir, "publish", "acme/hello", "--dry-run"), previewOutput(true), "[cli-9] an existing version still passes local preview");
  const previewRequests = registry.script.requests.slice(previewStart);
  assert.ok(previewRequests.includes("GET /api/v1/account/orgs"), "the existing-version preview checks current publishing rights");
  assert.deepEqual(previewRequests.filter((request) => request.startsWith("PUT ") || request.includes("/api/v1/packages/")), [], "[cli-9] preview neither looks up a package or version nor uploads");

  // With no name and one package under spex-packages/, that package.
  const meta = join(dir, "spex-packages", "acme", "hello", "meta.yaml");
  writeFileSync(meta, readFileSync(meta, "utf8").replace("version: 0.1.0", "version: 0.2.0"));
  mkdirSync(join(dir, "spex-packages/acme/empty"));
  assert.match(await okAt(PUBLISHER, dir, "publish", "--dry-run"), /^Publishing acme\/hello@0\.2\.0 /, "[cli-9] an empty sibling is no package");
  assert.match(await okAt(PUBLISHER, dir, "publish"), new RegExp(`^Publishing acme/hello@0\\.2\\.0 to ${REGISTRY}$`, "m"), "[cli-9] the one package");
  assert.equal(uploads().length, 2);

  // A meta.yaml rewritten to name another package while the
  // registry answers the org check: what is uploaded is checked again as
  // captured, so nothing naming the other package goes up
  // (environments-74).
  const text = readFileSync(meta, "utf8");
  registry.script.delayOrgs(1_000);
  try {
    for (const [changed, expected] of [
      [text.replace("org: acme", "org: zeta"), /^spex publish: spex-packages\/acme\/hello holds zeta\/hello, not acme\/hello — set org: acme in its meta\.yaml, or move this folder to spex-packages\/zeta\/hello\/ and run spex publish zeta\/hello --dry-run$/m],
      [text.replace("name: hello", "name: other"), /^spex publish: spex-packages\/acme\/hello holds acme\/other, not acme\/hello — set name: hello in its meta\.yaml.*spex publish acme\/other --dry-run$/m],
    ] as const) {
      writeFileSync(meta, text);
      const before = registry.script.received.length;
      let ended = false;
      const running = spexAt(PUBLISHER, dir, "publish", "acme/hello").finally(() => { ended = true; });
      while (!ended && !registry.script.received.slice(before).some((request) => request.path === "/api/v1/account/orgs")) {
        await new Promise((resolveWait) => setTimeout(resolveWait, 5));
      }
      writeFileSync(meta, changed);
      const renamed = await running;
      assert.equal(renamed.code, 1, renamed.stdout + renamed.stderr);
      assert.match(renamed.stderr, expected, "[cli-9] a meta.yaml renamed meanwhile is refused naming both");
      assert.equal(uploads().length, 2, "[cli-9] nothing naming another package is uploaded");
    }
  } finally {
    registry.script.delayOrgs(0);
    writeFileSync(meta, text);
  }

  // Each refusal, before any upload.
  cpSync(join(dir, "spex-packages", "acme", "hello"), join(dir, "spex-packages", "acme", "other"), { recursive: true });
  await makeRelease(join(dir, "spex-packages", "acme", "bare"), { format: 3, org: "acme", name: "bare", version: "0.1.0", description: "Bare", main: ["skills/greet"] }, { "skills/greet/SKILL.md": GREET_MD });
  await makeRelease(join(dir, "spex-packages", "acme", "undescribed"), { format: 3, org: "acme", name: "undescribed", version: "0.1.0", license: "MIT", main: ["skills/greet"] }, { "skills/greet/SKILL.md": GREET_MD });
  mkdirSync(join(dir, "spex-packages", "acme", "broken"));
  writeFileSync(join(dir, "spex-packages", "acme", "broken", "meta.yaml"), "format: 3\n");
  const refusals: [string, string, string[], RegExp][] = [
    ["no folder", PUBLISHER, ["publish", "acme/nothing"], /^spex publish: no folder for acme\/nothing at spex-packages\/acme\/nothing — spex export acme\/nothing --spec <file> \| --skill <folder> builds one$/m],
    ["another package's manifest", PUBLISHER, ["publish", "acme/other"], /^spex publish: spex-packages\/acme\/other holds acme\/hello, not acme\/other — set name: other in its meta\.yaml and update the spec filenames, headings and item IDs to match$/m],
    ["a folder that is no release", PUBLISHER, ["publish", "acme/broken"], /^spex publish: spex-packages\/acme\/broken\/meta\.yaml: org .+missing version .+main must be a nonempty list/m],
    ["a missing license", PUBLISHER, ["publish", "acme/bare"], /^spex publish: spex-packages\/acme\/bare cannot be published: meta\.yaml: missing required field "license" — add it to its meta\.yaml$/m],
    ["a missing description", PUBLISHER, ["publish", "acme/undescribed"], /^spex publish: spex-packages\/acme\/undescribed cannot be published: meta\.yaml: missing required field "description" — add it to its meta\.yaml$/m],
    ["several packages and no name", PUBLISHER, ["publish"], /^spex publish: spex-packages\/ holds 5 packages: acme\/bare, acme\/broken, acme\/hello, acme\/other, acme\/undescribed — name one: spex publish <org>\/<pkg>$/m],
    ["a device signed out there", HOME, ["publish", "acme/hello"], new RegExp(`^${exactly(`spex publish: not signed in at ${REGISTRY} to publish — spex login --registry ${registry.url}, then retry`)}$`, "m")],
  ];
  for (const [label, home, args, cause] of refusals) {
    const before = uploads().length;
    const ran = await spexAt(home, dir, ...args);
    assert.equal(ran.code, 1, `${label}: ${ran.stdout}${ran.stderr}`);
    assert.match(ran.stderr, cause, `[cli-9] ${label}`);
    assert.equal(uploads().length, before, `[cli-9] ${label} uploads nothing`);
  }
});

test("cli-26: retained translations need the original structure before refresh, preview or upload, and localized sections pass", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const original = SPEC_MD.replaceAll("hello", "translated");
  writeFileSync(join(dir, "specs/packages/translated.md"), original);
  await ok(dir, "export", "acme/translated", "--spec", "specs/packages/translated.md", "--language", "en");
  const translation = "spex-packages/acme/translated/spec/translated.zh-CN.md";
  const localized = original.replace("## Intent", "## 意图").replace("## External Behavior", "## 外部行为").replace("## Verification", "## 验证");
  for (const [text, causes] of [
    [localized.replace("# translated: Hello", "# other: Hello"), [/first heading.*# translated: <Title>|H1 identifier.*other/]],
    [localized.replace("## 意图\n", "").replace("## 验证\n", ""), [/missing required.*Intent/, /missing required.*Verification/]],
    [original.replace("## Intent", "## Intention").replace("## Verification", "## Vérification"), [/missing required.*Intent/, /missing required.*Verification/]],
  ] as const) {
    writeFileSync(join(dir, translation), text);
    const before = stamps(dir);
    const uploads = registry.script.requests.filter((request) => request.startsWith("PUT "));
    for (const args of [["export", "acme/translated"], ["publish", "acme/translated", "--dry-run"], ["publish", "acme/translated"]]) {
      const ran = await spexAt(PUBLISHER, dir, ...args);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.ok(ran.stderr.includes(translation), ran.stderr);
      for (const cause of causes) assert.match(ran.stderr, cause);
      assert.deepEqual(stamps(dir), before, "[cli-23] invalid retained translations cause no writes");
      assert.deepEqual(registry.script.requests.filter((request) => request.startsWith("PUT ")), uploads, "[cli-9] invalid translations never upload");
    }
  }
  writeFileSync(join(dir, translation), localized);
  await ok(dir, "export", "acme/translated");
  assert.equal(readFileSync(join(dir, translation), "utf8"), localized, "[cli-23] refresh preserves the localized translation and its item IDs");
  await okAt(PUBLISHER, dir, "publish", "acme/translated", "--dry-run");
  await okAt(PUBLISHER, dir, "publish", "acme/translated");
  const consumer = workingFolder(join(SCRATCH, "translated-consumer"));
  writeFileSync(join(consumer, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, language: "zh-CN", packages: {} }));
  await ok(consumer, "scaffold");
  await okAt(PUBLISHER, consumer, "add", "acme/translated");
  assert.ok(readFileSync(join(consumer, "specs/packages/translated.md"), "utf8").endsWith(localized));
  await ok(consumer, "lint");
});

test("cli-26: absent same-file items fail export and publication while missing peer items warn without adding dependencies", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const missing = SPEC_MD.replace("[[hello-1](#hello-1)]", "[[hello-9](#hello-9)]");
  writeFileSync(join(dir, "specs/packages/hello.md"), missing);
  const before = stamps(dir);
  const exported = await spex(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md");
  assert.equal(exported.code, 1, exported.stdout + exported.stderr);
  assert.match(exported.stderr, /specs\/packages\/hello\.md.*hello-9/);
  assert.deepEqual(stamps(dir), before, "[cli-23] an absent same-file target is refused before export writes");
  await makeRelease(join(dir, "spex-packages/acme/hello"), manifestOf("acme/hello", "0.1.0", ["spec"]), { "spec/hello.md": missing });
  const held = stamps(dir);
  for (const extra of [[], ["--spec", "specs/packages/hello.md"]]) {
    const refreshed = await spex(dir, "export", "acme/hello", ...extra);
    assert.equal(refreshed.code, 1, refreshed.stdout + refreshed.stderr);
    assert.match(refreshed.stderr, /specs\/packages\/hello\.md.*hello-9/);
    assert.deepEqual(stamps(dir), held, "[cli-23] explicit and discovered refresh refuse absent same-file targets without writes");
  }
  const uploads = registry.script.requests.filter((request) => request.startsWith("PUT "));
  for (const extra of [["--dry-run"], []]) {
    const ran = await spexAt(PUBLISHER, dir, "publish", "acme/hello", ...extra);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.match(ran.stderr, /spex-packages\/acme\/hello\/spec\/hello\.md.*hello-9/);
    assert.deepEqual(stamps(dir), held, "[cli-9] direct-folder validation writes nothing");
    assert.deepEqual(registry.script.requests.filter((request) => request.startsWith("PUT ")), uploads, "[cli-9] an absent same-file target never uploads");
  }

  const citing = SPEC_MD.replace("The greeter shall greet.", "The greeter shall greet with tools [[tools-77](tools.md#tools-77)] and their valid behavior [[tools-1](tools.md#tools-1)].");
  writeFileSync(join(dir, "specs/packages/hello.md"), citing);
  writeFileSync(join(dir, "specs/packages/tools.md"), TOOLS_MD);
  await makeRelease(join(dir, "spex-packages/acme/tools"), manifestOf("acme/tools", "0.1.0", ["spec"]), { "spec/tools.md": TOOLS_MD });
  for (const source of ["development", "placement"]) {
    if (source === "placement") {
      rmSync(join(dir, "specs/packages/tools.md"));
      await ok(dir, "add", "acme/tools", "--path", "spex-packages/acme/tools");
    }
    const ran = await spex(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md");
    assert.equal(ran.code, 0, ran.stdout + ran.stderr);
    assert.match(ran.stderr, /^Warning: hello-1.*specs\/packages\/tools\.md#tools-77/m, source);
    assert.match(ran.stderr, /acme\/tools does not define that item/, source);
    assert.equal(ran.stderr.split("\n").filter((line) => line.includes("dependencies") && line.includes("acme/tools")).length, 1);
    assert.doesNotMatch(ran.stderr, /tools-1\b/, "[cli-23] the valid item itself produces no warning");
    const release = readFileSync(join(dir, "spex-packages/acme/hello/spec/hello.md"), "utf8");
    for (const id of ["tools-77", "tools-1"]) assert.ok(release.includes(`[[${id}](spex:acme/tools#${id})]`), source);
    assert.deepEqual(readYaml(join(dir, "spex-packages/acme/hello/meta.yaml")).dependencies ?? {}, {}, "[cli-23] citation warnings infer no dependency");
    assert.equal(readFileSync(join(dir, "specs/packages/hello.md"), "utf8"), citing);
  }
  const meta = join(dir, "spex-packages/acme/hello/meta.yaml");
  const declared = stringifyYaml({ ...readYaml(meta), dependencies: { "acme/tools": "^0.1.0" } });
  writeFileSync(meta, declared);
  const refreshed = await spex(dir, "export", "acme/hello");
  assert.equal(refreshed.code, 0, refreshed.stderr);
  assert.match(refreshed.stderr, /tools-77/);
  assert.doesNotMatch(refreshed.stderr, /dependencies/);
  assert.equal(readFileSync(meta, "utf8"), declared);
});

test("cli-26: enclosed section links pass initial export, both refresh forms, preview and publication", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  await ok(dir, "scaffold");
  const text = SPEC_MD.replaceAll("hello", "section-link") + "\n[[verification](#verification)]\n";
  writeFileSync(join(dir, "specs/packages/section-link.md"), text);
  await ok(dir, "lint");
  await ok(dir, "export", "acme/section-link", "--spec", "specs/packages/section-link.md");
  const folder = join(dir, "spex-packages/acme/section-link");
  writeFileSync(join(folder, "spec/section-link.fr.md"), text);
  await ok(dir, "export", "acme/section-link", "--spec", "specs/packages/section-link.md");
  await ok(dir, "export", "acme/section-link");
  await okAt(PUBLISHER, dir, "publish", "acme/section-link", "--dry-run");
  await okAt(PUBLISHER, dir, "publish", "acme/section-link");
  assert.equal(readFileSync(join(folder, "spec/section-link.md"), "utf8"), text);
  assert.equal(readFileSync(join(folder, "spec/section-link.fr.md"), "utf8"), text);
});

test("cli-26: leading spec BOMs survive publication bytes but not exported or placed derivations, and author and consumer lint pass", async () => {
  const dir = workingFolder(join(SCRATCH, "bom-author"));
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  await ok(dir, "scaffold");
  const original = SPEC_MD.slice(SPEC_MD.indexOf("# hello:")).replaceAll("hello", "bom-spec");
  const source = `\uFEFF${original.replace("(#bom-spec-1)", "(bom-spec.md#bom-spec-1)")}`;
  const sourcePath = join(dir, "specs/packages/bom-spec.md");
  writeFileSync(sourcePath, source);
  await ok(dir, "lint");
  const exported = await spex(dir, "export", "acme/bom-spec", "--spec", "specs/packages/bom-spec.md", "--language", "en");
  assert.equal(exported.code, 0, exported.stdout + exported.stderr);
  assert.equal(exported.stderr, "", "[cli-23] a leading BOM does not disturb citation edits");
  const folder = join(dir, "spex-packages/acme/bom-spec");
  assert.equal(readFileSync(join(folder, "spec/bom-spec.md"), "utf8"), original, "[cli-23] export removes the BOM and rewrites the same-file citation");
  assert.equal(readFileSync(sourcePath, "utf8"), source, "[cli-23] the author source stays byte-identical");
  const translated = `\uFEFF${original.replace("## Intent", "## 意图").replace("## External Behavior", "## 外部行为").replace("## Verification", "## 验证")}`;
  writeFileSync(join(folder, "spec/bom-spec.zh-CN.md"), translated);
  await ok(dir, "export", "acme/bom-spec");
  assert.equal(readFileSync(join(folder, "spec/bom-spec.zh-CN.md"), "utf8"), translated, "[cli-23] refresh leaves a retained translation's BOM as authored");
  const rawOriginal = `\uFEFF${original}`;
  writeFileSync(join(folder, "spec/bom-spec.md"), rawOriginal);
  const authored = stamps(folder);
  await okAt(PUBLISHER, dir, "publish", "acme/bom-spec");
  assert.deepEqual(stamps(folder), authored, "[cli-9] publication changes no release bytes");
  const reader = new RegistryClient({ url: registry.url, token: async () => TOKEN });
  for (const [path, text] of [["spec/bom-spec.md", rawOriginal], ["spec/bom-spec.zh-CN.md", translated]] as const) {
    assert.deepEqual(Buffer.from(await reader.file("acme/bom-spec", "0.1.0", path)), Buffer.from(text), "[cli-9] published original and translation keep their raw BOM bytes");
  }
  for (const language of ["en", "zh-CN"]) {
    const consumer = workingFolder(join(SCRATCH, "bom-consumer-" + language));
    writeFileSync(join(consumer, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, language, packages: {} }));
    await ok(consumer, "scaffold");
    await okAt(PUBLISHER, consumer, "add", "acme/bom-spec");
    const placed = readFileSync(join(consumer, "specs/packages/bom-spec.md"), "utf8");
    assert.equal(placed, `<!-- Placed by Spex from acme/bom-spec 0.1.0; an edit makes this file yours. -->\n\n${language === "en" ? original : translated.slice(1)}`, "[environments-41] placement removes only the leading BOM from the selected spec");
    assert.doesNotMatch(placed, /\uFEFF/);
    await ok(consumer, "lint");
    assert.equal(readFileSync(join(consumer, ".spex/packages/acme/bom-spec/spec/bom-spec.md"), "utf8"), rawOriginal, "[environments-1] installed original release bytes stay unchanged");
  }
  assert.deepEqual(stamps(folder), authored, "[environments-41] consumer derivations leave the author's release unchanged");
});

test("cli-16: publish points to the selected manifest for path requests, mistaken arguments and duplicate uploads", async () => {
  const dir = project();
  const pkg = "acme/pathy";
  const folder = "pkgs/pathy";
  const exported = `spex-packages/${pkg}`;
  const file = join(dir, "spex.yaml");
  writeFileSync(file, stringifyYaml({ format: 2, registry: registry.url, packages: { [pkg]: { path: folder } } }));
  const release = (path: string, version: string) =>
    makeRelease(join(dir, path), manifestOf(pkg, version, ["skills/help"]), skillFiles("help", version));
  await release(folder, "0.1.0");
  const target = ["--registry", registry.url];
  const preview = `spex publish ${pkg} --registry ${registry.url} --dry-run`;
  const refused = async (...args: string[]): Promise<string> => {
    const before = stamps(dir);
    registry.script.clearRequests();
    const ran = await spexAt(PUBLISHER, dir, "publish", ...args, ...target);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stdout, "");
    assert.deepEqual(stamps(dir), before, "[cli-9] no project writes");
    assert.deepEqual(registry.script.requests, [], "[cli-9] no registry requests");
    assert.ok(ran.stderr.includes(preview), ran.stderr);
    return ran.stderr;
  };
  assert.match(await refused("--dry-run"), /path request/);
  assert.match(await okAt(PUBLISHER, dir, ...preview.split(" ").slice(1)), /^Publishing acme\/pathy@0\.1\.0 /);
  for (const arg of [`${pkg}@9.9.9`, `./${folder}`]) {
    const hint = await refused(arg);
    assert.match(hint, /version.*pkgs\/pathy\/meta\.yaml.*0\.1\.0/);
  }
  await release(exported, "0.8.0");
  for (const arg of [exported, `./${exported}`]) {
    const hint = await refused(arg, "--dry-run");
    assert.match(hint, /path.*spex\.yaml.*spex-packages\/acme\/pathy/);
  }
  assert.match(await okAt(PUBLISHER, dir, "publish", ...target), /^Publishing acme\/pathy@0\.1\.0 /, "[cli-9] the inferred name uses the path request");
  const before = stamps(dir);
  const duplicate = await spexAt(PUBLISHER, dir, "publish", pkg, ...target);
  assert.equal(duplicate.code, 1);
  assert.equal(duplicate.stderr, `spex publish: ${pkg}@0.1.0 already exists at ${REGISTRY} — raise version in ${folder}/meta.yaml\n`);
  assert.deepEqual(stamps(dir), before);
  const meta = join(dir, folder, "meta.yaml");
  writeFileSync(meta, readFileSync(meta, "utf8").replace("version: 0.1.0", "version: 0.1.1"));
  assert.match(await okAt(PUBLISHER, dir, "publish", pkg, ...target, "--dry-run"), /^Publishing acme\/pathy@0\.1\.1 /);
  assert.match(await okAt(PUBLISHER, dir, "publish", pkg, ...target), /^Publishing acme\/pathy@0\.1\.1 /);
  writeFileSync(file, stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  for (const arg of [`${pkg}@0.1.1`, exported, `./${exported}`]) {
    assert.match(await refused(arg, "--dry-run"), /version.*spex-packages\/acme\/pathy\/meta\.yaml.*0\.8\.0/);
  }
  assert.match(await okAt(PUBLISHER, dir, ...preview.split(" ").slice(1)), /^Publishing acme\/pathy@0\.8\.0 /);
});

test("cli-16: publish distinguishes a missing requested folder before and after export, and follows path repair or removal", async () => {
  const dir = project();
  const file = join(dir, "spex.yaml");
  const requested = `format: 2\nregistry: ${registry.url}\npackages:\n  acme/hello:\n    path: local releases/hello\n`;
  writeFileSync(file, requested);
  const refused = async (inferred: boolean): Promise<void> => {
    const commands = [["publish", "acme/hello", "--dry-run"], ["publish", "acme/hello"]];
    if (inferred) commands.push(["publish", "--dry-run"]);
    for (const args of commands) {
      const before = snapshot(dir);
      registry.script.clearRequests();
      const ran = await spex(dir, ...args);
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.equal(ran.stderr, "spex publish: acme/hello: no folder at local releases/hello — fix its path in spex.yaml, or spex remove acme/hello\n");
      assert.deepEqual(snapshot(dir), before, "[cli-9] refusal writes nothing");
      assert.deepEqual(registry.script.requests, [], "[cli-9] refusal contacts no registry");
    }
  };
  await refused(false);
  const exported = await ok(dir, "export", "acme/hello", "--skill", ".claude/skills/greet");
  assert.ok(exported.endsWith([
    "  To publish this export, change the path for acme/hello in spex.yaml from local releases/hello to spex-packages/acme/hello",
    "  spex publish acme/hello --dry-run",
    "  spex publish acme/hello",
    "",
  ].join("\n")), "[cli-23] the path correction immediately precedes both publish commands");
  assert.equal(readFileSync(file, "utf8"), requested, "[cli-23] export leaves the request unchanged");
  await refused(true);

  writeFileSync(file, requested.replace("local releases/hello", "spex-packages/acme/hello"));
  assert.match(await ok(dir, "publish", "acme/hello", "--dry-run"), /Files \(dry run, nothing published\):/);
  assert.doesNotMatch(await ok(dir, "export", "acme/hello"), /To publish this export/);
  writeFileSync(file, requested);
  await ok(dir, "remove", "acme/hello");
  assert.equal(Object.hasOwn(readYaml(file).packages, "acme/hello"), false);
  assert.match(await ok(dir, "publish", "acme/hello", "--dry-run"), /Files \(dry run, nothing published\):/);
});

test("cli-16: publish defaults to the public registry and an explicit registry overrides the manifest", async () => {
  const publicOrigin = "https://spex.sublang.ai";
  const publicRegistry = await startStandinRegistry({ dir: join(SCRATCH, "public-publish"), displayName: "Public Registry" });
  try {
    // Route public-registry requests to a local HTTP fixture in this child
    // alone, and never permit the test to contact a real service.
    const preload = Buffer.from(`
      const realFetch = globalThis.fetch;
      globalThis.fetch = (input, options) => {
        const url = new URL(input);
        if (url.origin === ${JSON.stringify(publicOrigin)}) {
          return realFetch(${JSON.stringify(publicRegistry.url)} + url.pathname + url.search, options);
        }
        if (url.origin === ${JSON.stringify(registry.url)}) return realFetch(input, options);
        throw new Error("Unexpected registry request: " + url.origin);
      };
    `).toString("base64");
    const vars = { NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=data:text/javascript;base64,${preload}`].filter(Boolean).join(" ") };
    const home = join(SCRATCH, "routing-publisher");
    mkdirSync(home);
    writeFileSync(join(home, "home.yaml"), stringifyYaml({
      format: 2, device: randomUUID(), origin: registry.url, instances: [], own: "tester", folders: [],
    }));
    for (const [origin, fixture] of [[publicOrigin, publicRegistry], [registry.url, registry]] as const) {
      const access = `spex-at-${randomUUID()}`;
      assert.ok(fileCredentialStore(home, origin, "registry").replace(null, { access, refresh: `refresh-${access}`, accessExpiresAt: Date.now() + 86_400_000 }));
      fixture.script.setPrivate("routing", [access]);
      fixture.script.setOrgs(access, [{ name: "routing", path: "routing", role: "Owner" }]);
      fixture.script.clearRequests();
    }
    const dir = project();
    const manifest = join(dir, "spex.yaml");
    const name = "routing/hello";
    const run = (...args: string[]): Promise<Ran> => spexWith(vars, home, dir, ...args);
    const spaceOnly = `format: 2\nspace: ${registry.url}\npackages: {}\n`;

    for (const contents of [undefined, spaceOnly]) {
      if (contents !== undefined) writeFileSync(manifest, contents);
      const exported = await run("export", name, "--spec", "specs/packages/hello.md");
      assert.equal(exported.code, 0, exported.stderr);
      assert.ok(exported.stdout.includes(`${publicOrigin}/account/orgs?scope=registry`), "[cli-23] export advises the default publishing registry");
      const preview = await run("publish", name, "--dry-run");
      assert.equal(preview.code, 0, preview.stderr);
      assert.match(preview.stdout, /^Publishing routing\/hello@0\.1\.0 to Public Registry$/m);
    }
    assert.equal(registry.script.requests.length, 0, "[cli-9] the default and configured Space are never asked");
    assert.equal(publicRegistry.script.requests.filter((request) => request === "GET /api/v1/account/orgs").length, 2);
    assert.equal(publicRegistry.script.requests.some((request) => request.startsWith("PUT ")), false, "[cli-9] previews do not upload");

    const published = await run("publish", name);
    assert.equal(published.code, 0, published.stderr);
    assert.ok(published.stdout.includes(`Published: ${publicOrigin}/${name}`));
    assert.ok(publicRegistry.script.requests.includes("PUT /api/v1/packages/routing/hello/0.1.0"));
    assert.equal(readFileSync(manifest, "utf8"), spaceOnly);

    const requestsBeforeInvalid = { public: [...publicRegistry.script.requests], configured: [...registry.script.requests] };
    const filesBeforeInvalid = snapshot(dir);
    const invalid = await run("publish", name, "--registry", "https://example.test/not-an-origin");
    assert.equal(invalid.code, 1, invalid.stdout + invalid.stderr);
    assert.match(invalid.stderr, /--registry.*(?:origin|URL)/, "[cli-9] an invalid registry override names its rule");
    assert.deepEqual({ public: publicRegistry.script.requests, configured: registry.script.requests }, requestsBeforeInvalid, "[cli-9] an invalid override contacts no registry");
    assert.deepEqual(snapshot(dir), filesBeforeInvalid, "[cli-9] an invalid override changes no file");

    const configured = `format: 2\nregistry: ${publicOrigin}\npackages: {}\n`;
    writeFileSync(manifest, configured);
    publicRegistry.script.clearRequests();
    const override = await run("publish", name, "--registry", registry.url);
    assert.equal(override.code, 0, override.stderr);
    assert.ok(override.stdout.includes(`Published: ${registry.url}/${name}`));
    assert.ok(registry.script.requests.includes("GET /api/v1/account/orgs"));
    assert.ok(registry.script.requests.includes("PUT /api/v1/packages/routing/hello/0.1.0"));
    assert.deepEqual(publicRegistry.script.requests, [], "[cli-9] the configured registry is never asked with an override");
    assert.equal(readFileSync(manifest, "utf8"), configured, "[cli-9] an override is for this publish alone");
  } finally {
    await publicRegistry.close();
  }
});

test("cli-18: denied writes name the destination and a failed add restores both inputs", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `# keep this comment\nformat: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/tool");
  const inputs = () => ["spex.yaml", "spex.lock"].map((file) => readFileSync(join(dir, file)));
  const before = inputs();
  const denied = async (target: string, ...args: string[]) => {
    const ran = await spex(dir, ...args);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stderr, `spex ${args[0]}: cannot write ${target} — make the folder writable, then retry\n`, "[cli-13] name the destination and remedy");
    assert.deepEqual(inputs(), before, "[cli-2] the request and lock bytes stay as they were");
  };
  const internal = join(dir, ".spex");
  const specs = join(dir, "specs/packages");
  try {
    chmodSync(dir, 0o555);
    chmodSync(internal, 0o555);
    await denied("spex.yaml", "add", "demo/base");
    await denied(".spex/", "install");
    await denied("spex.yaml", "remove", "demo/tool");
  } finally {
    chmodSync(dir, 0o755);
    chmodSync(internal, 0o755);
  }
  try {
    chmodSync(specs, 0o555);
    await denied("specs/packages/base.md", "add", "demo/base");
  } finally {
    chmodSync(specs, 0o755);
  }
  await ok(dir, "add", "demo/base");
  assert.ok(existsSync(join(specs, "base.md")), "[cli-13] the suggested retry places the spec");
  const placed = inputs();
  try {
    chmodSync(specs, 0o555);
    const ran = await spex(dir, "remove", "demo/base");
    assert.equal(ran.code, 1);
    assert.equal(ran.stderr, "spex remove: cannot write specs/packages/base.md — make the folder writable, then retry\n");
    assert.deepEqual(inputs(), placed, "[cli-3] the failed remove restores both inputs");
  } finally {
    chmodSync(specs, 0o755);
  }
  await ok(dir, "remove", "demo/base");
  assert.ok(!existsSync(join(specs, "base.md")));
});

test("cli-18: a placement blocker names the obstacle, restores add inputs and gives truthful list and install advice", async (t) => {
  for (const kind of ["file", "broken link"] as const) {
    for (const state of ["absent", "prior", "requested"] as const) {
      await t.test(`placement blocker: ${kind}, ${state} inputs`, { skip: kind === "broken link" && process.platform === "win32" }, async () => {
        const dir = project();
        const skill = kind === "file";
        const name = skill ? "demo/tool" : "demo/base";
        const blocker = skill ? ".claude" : "specs/packages";
        const placed = skill ? ".claude/skills/tool/SKILL.md" : "specs/packages/base.md";
        await makeRelease(join(dir, "local"), manifestOf(name, "1.0.0", [skill ? "skills/tool" : "spec"]), skill ? skillFiles("tool", "1.0.0") : { "spec/base.md": OTHER_MD.replaceAll("other", "base") });
        const args = ["add", name, "--path", "local"];
        if (state !== "absent") {
          writeFileSync(join(dir, "spex.yaml"), `# keep this comment\nformat: 2\nregistry: ${registry.url}\npackages: {}\n`);
          await ok(dir, ...(state === "requested" ? args : ["add", skill ? "demo/base" : "demo/tool"]));
        }
        rmSync(join(dir, blocker), { recursive: true });
        if (skill) writeFileSync(join(dir, blocker), "keep me\n");
        else symlinkSync("missing-packages", join(dir, blocker));
        const obstacle = snapshot(dir)[blocker];
        const inputs = () => ["spex.yaml", "spex.lock"].map((file) => existsSync(join(dir, file)) ? readFileSync(join(dir, file)) : null);
        const before = inputs();
        if (state === "requested") {
          const files = snapshot(dir);
          const listed = await ok(dir, "list");
          assert.ok(listed.includes(blocker), listed);
          assert.match(listed, skill ? /\.claude is a file/ : /specs\/packages is a broken link/);
          assert.match(listed, /move|repair/i, "[cli-6] explain how to clear the blocker");
          assert.doesNotMatch(listed, /spex install places it|To place missing specs, run spex install/, "[cli-6] install alone cannot fix the placement");
          assert.deepEqual(snapshot(dir), files, "[cli-6] inspection writes nothing");
        }
        const ran = await spex(dir, ...(state === "requested" ? ["install"] : args));
        assert.equal(ran.code, 1, ran.stdout + ran.stderr);
        assert.equal(ran.stdout, "", "[cli-2] a failed placement announces no success");
        assert.match(ran.stderr, skill ? /\.claude is a file/ : /specs\/packages is a broken link/, "[cli-13] name the actual obstacle");
        assert.match(ran.stderr, /move|repair/i);
        assert.doesNotMatch(ran.stderr, /ENOTDIR|ENOENT|mkdir|Error:|node:|\.tmp|\.spex-staging-/, "[cli-13] no runtime or temporary-path text");
        assert.deepEqual(inputs(), before, "[cli-2] restore the exact prior bytes or absence of both inputs");
        assert.equal(snapshot(dir)[blocker], obstacle, "[cli-13] preserve the obstacle");
        renameSync(join(dir, blocker), join(dir, "saved-placement-blocker"));
        await ok(dir, ...(state === "requested" ? ["install"] : args));
        assert.ok(existsSync(join(dir, placed)), "[cli-13] moving the blocker aside makes the suggested retry work");
      });
    }
  }
});

test("cli-18: a link to a creatable agent folder is not a placement blocker", { skip: process.platform === "win32" }, async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/tool");
  rmSync(join(dir, ".agents/skills"), { recursive: true });
  rmSync(join(dir, ".claude/skills"), { recursive: true });
  symlinkSync("../.claude/skills", join(dir, ".agents/skills"));
  const listing = await ok(dir, "list");
  assert.doesNotMatch(listing, /broken link|placement blocked/);
  assert.match(listing, /not placed: missing from \.agents\/skills, \.claude\/skills — spex install/);
  await ok(dir, "install");
  assert.ok(existsSync(join(dir, ".claude/skills/tool/SKILL.md")));
});

test("cli-18: a placement blocker preserves concurrent edits while undoing the other add input", async () => {
  const preload = join(SCRATCH, "placement-blocker-edit.cjs");
  writeFileSync(preload, `
    const fs = require("node:fs");
    const path = require("node:path");
    const mkdir = fs.mkdirSync;
    fs.mkdirSync = function(file, ...rest) {
      if (path.resolve(file) === path.resolve(".claude/skills")) {
        fs.writeFileSync(process.env.EDIT_INPUT, "concurrent edit");
      }
      return mkdir(file, ...rest);
    };
    require("node:module").syncBuiltinESMExports();
  `);
  for (const edit of ["spex.yaml", "spex.lock"]) {
    const dir = project();
    await makeRelease(join(dir, "local"), manifestOf("demo/tool", "1.0.0", ["skills/tool"]), skillFiles("tool", "1.0.0"));
    rmSync(join(dir, ".claude"), { recursive: true });
    writeFileSync(join(dir, ".claude"), "keep me\n");
    const ran = await runPackedCli(CLI, dir, HOME, ["add", "demo/tool", "--path", "local"], { EDIT_INPUT: edit }, preload);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.match(ran.stderr, /\.claude is a file/);
    assert.ok(ran.stderr.includes(`${edit} changed meanwhile`), ran.stderr);
    assert.doesNotMatch(ran.stderr, /ENOTDIR|ENOENT|mkdir|Error:/, "[cli-13] the real blocker is expressed in the CLI's words");
    assert.equal(readFileSync(join(dir, edit), "utf8"), "concurrent edit", "[cli-2] preserve the other writer's bytes");
    assert.equal(existsSync(join(dir, edit === "spex.yaml" ? "spex.lock" : "spex.yaml")), false, "[cli-2] undo this add's other input");
    assert.equal(readFileSync(join(dir, ".claude"), "utf8"), "keep me\n");
  }
});

test("cli-18: a busy writer leaves the remove request available to retry", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(dir, "add", "demo/tool");
  const sidecar = join(dir, ".spex/packages.lock");
  writeFileSync(sidecar, JSON.stringify({ host: hostname(), pid: process.pid }));
  const before = snapshot(dir);
  const busy = await spex(dir, "remove", "demo/tool");
  assert.equal(busy.code, 1);
  assert.equal(busy.stderr, "spex remove: .spex/packages is busy — wait for the other writer to finish, then retry\n");
  assert.deepEqual(snapshot(dir), before);
  rmSync(sidecar);
  await ok(dir, "remove", "demo/tool");
});

test("cli-18: a denied lock or placement write undoes a first add and preserves concurrent edits", async () => {
  // Deny the write after the request alone, or after both inputs have been published.
  const preload = join(SCRATCH, "deny-write.cjs");
  writeFileSync(preload, `
    const fs = require("node:fs");
    const target = require("node:path").resolve(process.env.DENY_WRITE);
    const open = fs.openSync;
    fs.openSync = function(file, flags, ...rest) {
      if (flags === "wx" && file.startsWith(target + ".")) {
        if (process.env.EDIT_INPUT) fs.writeFileSync(process.env.EDIT_INPUT, "concurrent edit");
        const code = process.env.DENY_WRITE === "spex.lock" ? "EPERM" : "EROFS";
        throw Object.assign(new Error(code), { code, path: file });
      }
      return open(file, flags, ...rest);
    };
    require("node:module").syncBuiltinESMExports();
  `);
  const spec = "specs/packages/base.md";
  for (const [target, edit] of [["spex.lock", ""], [spec, ""], [spec, "spex.yaml"], [spec, "spex.lock"]] as const) {
    const dir = project();
    await makeRelease(join(dir, "local"), manifestOf("demo/base", "1.0.0", ["spec"]), { "spec/base.md": OTHER_MD.replaceAll("other", "base") });
    const ran = await runPackedCli(CLI, dir, HOME, ["add", "demo/base", "--path", "local"], { DENY_WRITE: target, EDIT_INPUT: edit }, preload);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stdout, "", "[cli-2] no creation announced for a failed add");
    assert.ok(ran.stderr.startsWith(`spex add: cannot write ${target}`), ran.stderr);
    if (target === "spex.lock") assert.match(ran.stderr, /close programs using it and check write access, then retry/);
    if (edit) assert.ok(ran.stderr.includes(`${edit} changed meanwhile`), ran.stderr);
    for (const file of ["spex.yaml", "spex.lock"]) {
      if (file === edit) assert.equal(readFileSync(join(dir, file), "utf8"), "concurrent edit", "[cli-2] preserve the other writer's bytes");
      else assert.equal(existsSync(join(dir, file)), false, "[cli-2] undo only this add's creation");
    }
  }
});

/** A locked project with a skill and a spec, as on a fresh checkout. */
async function lockedProject() {
  const seed = project();
  writeFileSync(join(seed, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(seed, "add", "demo/other");
  const dir = project();
  for (const file of ["spex.yaml", "spex.lock", ".gitattributes"]) copyFileSync(join(seed, file), join(dir, file));
  return { dir, expected: snapshot(seed) };
}

test("cli-18: concurrent installs preserve the tree that arrived during a download", async () => {
  const { dir, expected } = await lockedProject();
  const hold = registry.script.holdDownload();
  const pending = spexAt(join(SCRATCH, "cold"), dir, "install");
  let winner;
  try {
    await Promise.race([hold.reached, pending.then((ran) => assert.fail(ran.stdout + ran.stderr))]);
    await ok(dir, "install");
    winner = stamps(dir);
  } finally {
    hold.release();
  }
  const late = await pending;
  assert.equal(late.code, 1, late.stdout + late.stderr);
  assert.equal(late.stderr, "spex install: .spex/packages changed meanwhile — retry\n", "[cli-13] name the changed tree");
  assert.deepEqual(stamps(dir), winner, "[environments-7] the delayed installer replaced nothing");
  assert.deepEqual(snapshot(dir), expected);
  await ok(dir, "install");
  assert.deepEqual(stamps(dir), winner, "[cli-4] retry rewrites nothing");
});

test("cli-18: concurrent installs cannot take a skill between its placement and its ownership record", async () => {
  const { dir, expected } = await lockedProject();
  // Start a second packed CLI just as the first publishes the skill. The
  // CLI renames into the agent folder's real path, which on Windows spells
  // the temporary folder's short name long: compare real paths.
  const preload = join(SCRATCH, "race-placement.cjs");
  const result = join(SCRATCH, "racing-install.json");
  writeFileSync(preload, `
    const fs = require("node:fs");
    const rename = fs.renameSync;
    const real = (path) => { try { return fs.realpathSync.native(path); } catch { return null; } };
    fs.renameSync = function(from, to) {
      rename(from, to);
      const placed = real(require("node:path").resolve(".agents/skills/other"));
      if (placed !== null && real(to) === placed) {
        const child = require("node:child_process").spawnSync(process.execPath, [process.argv[1], "install"], { encoding: "utf8", timeout: 15000 });
        fs.writeFileSync(process.env.RESULT, JSON.stringify({ code: child.status, stderr: child.stderr }));
      }
    };
    require("node:module").syncBuiltinESMExports();
  `);
  const winner = await runPackedCli(CLI, dir, HOME, ["install"], { RESULT: result }, preload);
  assert.equal(winner.code, 0, winner.stdout + winner.stderr);
  assert.deepEqual(JSON.parse(readFileSync(result, "utf8")), {
    code: 1, stderr: "spex install: .spex/packages is busy — wait for the other writer to finish, then retry\n",
  }, "[cli-13] report the busy writer without claiming the tree changed");
  assert.deepEqual(snapshot(dir), expected, "[environments-78] both agent folders record the placed skill");
  const before = stamps(dir);
  await ok(dir, "install");
  assert.deepEqual(stamps(dir), before, "[cli-4] retry preserves the winning placements");
});

test("cli-18: exit 0, 1 and 130 with the cause on standard error, no token printed, an interrupted install leaving the last files and lock", async () => {
  // A refusal: 1, its cause on standard error naming the command.
  const unknown = await spex(WORK, "install", "--bogus");
  assert.equal(unknown.code, 1, "[cli-13] a refusal exits 1");
  assert.equal(unknown.stderr, "spex install: unknown option --bogus\nUsage: spex install\n", "[cli-13] the cause on standard error, in the CLI's words, then the command's usage");
  assert.equal(unknown.stdout, "");
  // A failure the registry answers, signed in: 1, its words, no token.
  const again = await spexAt(PUBLISHER, publishedFrom, "publish", "acme/hello");
  assert.equal(again.code, 1, again.stdout + again.stderr);
  assert.equal(again.stderr, `spex publish: acme/hello@0.2.0 already exists at ${REGISTRY} — raise version in spex-packages/acme/hello/meta.yaml\n`, "[cli-13] the registry's refusal named, with what to do");

  // An environment installed at demo/tool 1.1.0.
  const dir = workingFolder(join(SCRATCH, "interrupted"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n`);
  assert.match(await ok(dir, "install"), /^Installed demo\/tool 1\.1\.0$/m, "[cli-13] success exits 0");
  // A newer lock arrives with the code, resolved on another device whose
  // store holds its files, so this home fetches them.
  await publish("demo/tool", "1.2.0", ["skills/tool"], skillFiles("tool", "1.2.0"));
  const device = join(SCRATCH, "other-device");
  mkdirSync(device);
  copyFileSync(join(HOME, "home.yaml"), join(device, "home.yaml"));
  const elsewhere = workingFolder(join(SCRATCH, "elsewhere"));
  copyFileSync(join(dir, "spex.yaml"), join(elsewhere, "spex.yaml"));
  await okAt(device, elsewhere, "install");
  copyFileSync(join(elsewhere, "spex.lock"), join(dir, "spex.lock"));
  const lockBytes = readFileSync(join(dir, "spex.lock"), "utf8");
  assert.match(lockBytes, /version: 1\.2\.0/);
  const installed = snapshot(join(dir, ".spex", "packages"));
  const exported = snapshot(join(dir, ".claude", "skills"));

  // The install is interrupted while its download is held.
  const hold = registry.script.holdDownload();
  const env: NodeJS.ProcessEnv = { ...process.env, SPEX_HOME: HOME };
  delete env.SPEX_HOST_URL;
  const proc = spawn(process.execPath, [CLI, "install"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  proc.stdout.on("data", (data) => { stdout += String(data); });
  proc.stderr.on("data", (data) => { stderr += String(data); });
  const closed = new Promise<number | null>((resolveClose) => proc.on("close", resolveClose));
  try {
    assert.match(await hold.reached, /^\/(?:api\/v1\/packages\/)?demo\/tool\/1\.2\.0\//, "the download is held");
    proc.kill("SIGINT");
    const code = await closed;
    printed.push(stdout, stderr);
    // Windows ends a child on any kill without a signal for it to meet.
    if (process.platform !== "win32") {
      assert.equal(code, 130, `[cli-13] an interrupt exits 130: ${stdout}${stderr}`);
      assert.equal(stderr, "spex install: interrupted\n", "[cli-13] the interrupt said on standard error");
    }
  } finally {
    hold.release();
  }
  assert.equal(readFileSync(join(dir, "spex.lock"), "utf8"), lockBytes, "[cli-13] the lock stands");
  assert.deepEqual(snapshot(join(dir, ".spex", "packages")), installed, "[cli-13] the last installed files stand");
  assert.deepEqual(snapshot(join(dir, ".claude", "skills")), exported, "[cli-13] the last exports stand");
  // Run again, the install completes.
  assert.match(await ok(dir, "install"), /^Installed demo\/tool 1\.2\.0$/m);

  // No token, nor its refresh secret, in anything any run printed.
  assert.ok(printed.length > 0);
  for (const text of printed) {
    assert.ok(!text.includes(TOKEN), "[cli-13] no app token printed");
    assert.ok(!text.includes(`refresh-${TOKEN}`), "[cli-13] no refresh secret printed");
  }
});

test("cli-18: conflict origins distinguish an internal release, a local manifest and a missing dependency chain", async () => {
  const dir = workingFolder(join(SCRATCH, "conflict-origins"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const release = (id: string, dependencies: Record<string, string>, version = "1.0.0") =>
    publish(`origin/${id}`, version, [`skills/${id}`], skillFiles(id, version), dependencies);
  await release("c", {});
  await release("c", {}, "2.0.0");
  await release("x", { "origin/c": "^2.0.0" });
  await release("y", { "origin/c": "^1.0.0" });
  await release("xy", { "origin/x": "^1.0.0", "origin/y": "^1.0.0" });
  await release("miss", { "origin/nope": "~1.0.0" });
  await release("missb", { "origin/miss": "^1.0.0" });
  const refusal = async (...args: string[]) => {
    const before = stamps(dir);
    const ran = await spex(dir, ...args);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.deepEqual(stamps(dir), before, "[cli-13] diagnostics preserve every project file");
    return ran.stderr;
  };
  const internal = await refusal("add", "origin/xy");
  for (const detail of ["origin/xy@1.0.0", "origin/x@1.0.0 requires ^2.0.0", "origin/y@1.0.0 requires ^1.0.0", "publisher"]) {
    assert.ok(internal.includes(detail), internal);
  }
  assert.doesNotMatch(internal, /spex\.yaml/);
  const missing = await refusal("add", "origin/missb");
  assert.match(missing, /origin\/nope.*origin\/missb@1\.0\.0.*origin\/miss@1\.0\.0 requires ~1\.0\.0/);
  assert.match(missing, /choose another release of origin\/missb\b/);

  const meta = manifestOf("origin/loc", "0.1.0", ["skills/loc"], { "origin/c": "^1.0.0", "origin/x": "^1.0.0" });
  await makeRelease(join(dir, "loc"), meta, skillFiles("loc", "0.1.0"));
  assert.match(await refusal("add", "origin/loc", "--path", "loc"), /loc\/meta\.yaml/);
  writeFileSync(yaml, stringifyYaml({ format: 2, registry: registry.url, packages: { "origin/loc": { path: "loc" } } }));
  assert.match(await refusal("install"), /loc\/meta\.yaml/);
  writeFileSync(join(dir, "loc/meta.yaml"), stringifyYaml({ ...meta, dependencies: { "origin/c": "^2.0.0", "origin/x": "^1.0.0" } }));
  await ok(dir, "install");
});

test("cli-18: a missing dependency index warns once per skipped release on range add and update", async () => {
  const name = "dependency-fallback/tool";
  const dependency = "dependency-fallback/unlisted";
  await publish(name, "1.0.0", ["skills/fallback"], skillFiles("fallback", "1.0.0"));
  const skipped = [["1.1.0", "^1.0.0"], ["1.2.0", "~1.0.0"]] as const;
  for (const [version, requirement] of skipped) {
    await publish(name, version, ["skills/fallback"], skillFiles("fallback", version), { [dependency]: requirement });
  }
  const dir = workingFolder(join(SCRATCH, "dependency-index-fallback"));
  const home = join(SCRATCH, "dependency-index-fallback-home");
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  for (const args of [["add", `${name}@^1.0.0`], ["update"]]) {
    const ran = await spexAt(home, dir, ...args);
    assert.equal(ran.code, 0, ran.stdout + ran.stderr);
    const warnings = `${ran.stdout}\n${ran.stderr}`.split("\n").filter((line) => /^Warning:/i.test(line));
    assert.equal(warnings.length, skipped.length, "[cli-13] one warning for each higher release skipped for its dependency index");
    for (const [version, requirement] of skipped) {
      const lines = warnings.filter((line) => new RegExp(`${exactly(name)}(?:@|\\s+)${exactly(version)}\\b`).test(line));
      assert.equal(lines.length, 1, `[cli-13] ${name}@${version} reported exactly once`);
      const warning = lines[0]!;
      for (const fact of [dependency, requirement, REGISTRY]) assert.ok(warning.includes(fact), `[cli-13] warning names ${fact}: ${warning}`);
      assert.match(warning, /missing|not at|not found|absent/i, "[cli-13] the dependency may be missing");
      assert.match(warning, /private/i, "[cli-13] the warning leaves private access possible");
      assert.match(warning, /spex login/, "[cli-13] a signed-out reader can sign in");
    }
    assert.deepEqual(readYaml(join(dir, "spex.yaml")).packages, { [name]: { version: "^1.0.0" } });
    const locked = readYaml(join(dir, "spex.lock")).packages;
    assert.deepEqual(Object.keys(locked), [name]);
    assert.equal(locked[name].source.version, "1.0.0", "[cli-2] fallback stays within the supplied range");
  }
});

test("cli-18: a missing dependency index gives a verified bare-add pin and omits one when no eligible solution remains", async () => {
  const name = "dependency-pin/tool";
  const dependency = "dependency-pin/unlisted";
  for (const version of ["1.0.0", "1.0.1", "1.0.3", "1.0.4-beta.1"]) {
    await publish(name, version, ["skills/pin"], skillFiles("pin", version));
  }
  registry.script.yank(name, "1.0.1");
  registry.script.suppress(name, "1.0.3");
  registry.script.seed(name, "1.0.2", packFiles("tool", [
    { path: "meta.yaml", executable: false, data: Buffer.from(stringifyYaml({ format: 2, org: "dependency-pin", name: "tool", version: "1.0.2", description: "A historical release", artifacts: { pin: { kind: "skill", language: "en" } } })) },
    { path: "skills/en/pin/SKILL.md", executable: false, data: Buffer.from("---\nname: pin\ndescription: Historical\n---\n") },
  ]));
  for (const version of ["1.1.0", "1.2.0"]) {
    await publish(name, version, ["skills/pin"], skillFiles("pin", version), { [dependency]: "^1.0.0" });
  }
  const home = join(SCRATCH, "dependency-index-pin-home");
  const emptyProject = (suffix: string): string => {
    const dir = workingFolder(join(SCRATCH, `dependency-index-pin-${suffix}`));
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
    return dir;
  };
  const refuse = async (dir: string): Promise<Ran> => {
    const before = stamps(dir);
    const ran = await spexAt(home, dir, "add", name);
    assert.equal(ran.code, 1, ran.stdout + ran.stderr);
    assert.equal(ran.stdout, "");
    assert.deepEqual(stamps(dir), before, "[cli-2] a failed inferred caret writes no request, lock, installation or placement");
    for (const fact of [dependency, "^1.0.0", REGISTRY]) assert.ok(ran.stderr.includes(fact), `[cli-13] refusal names ${fact}: ${ran.stderr}`);
    assert.match(ran.stderr, new RegExp(`${exactly(name)}(?:@|\\s+)1\\.2\\.0\\b`), "[cli-13] refusal names the requiring release");
    assert.match(ran.stderr, /missing|not at|not found|absent/i);
    assert.match(ran.stderr, /private/i);
    assert.match(ran.stderr, /spex login/);
    return ran;
  };
  const dir = emptyProject("working");
  const refused = await refuse(dir);
  const offered = new RegExp(`spex add (${exactly(name)}@([0-9]+\\.[0-9]+\\.[0-9]+))\\b`).exec(refused.stderr);
  assert.ok(offered, `[cli-13] a concrete exact add is offered: ${refused.stderr}`);
  assert.equal(offered[2], "1.0.0", "[cli-13] the pin skips higher broken, incompatible, yanked, suppressed and prerelease options");
  const followed = await spexAt(home, dir, "add", offered[1]!);
  assert.equal(followed.code, 0, followed.stdout + followed.stderr);
  assert.deepEqual(readYaml(join(dir, "spex.yaml")).packages, { [name]: { version: "1.0.0" } });
  assert.equal(readYaml(join(dir, "spex.lock")).packages[name].source.version, "1.0.0", "[cli-13] the exact command really resolves and installs");
  assert.match(readFileSync(join(dir, ".agents", "skills", "pin", "SKILL.md"), "utf8"), /at 1\.0\.0/);

  const occupied = emptyProject("occupied");
  await publish("dependency-pin/other", "1.0.0", ["skills/pin"], skillFiles("pin", "1.0.0"));
  await okAt(home, occupied, "add", "dependency-pin/other");
  const conflict = await refuse(occupied);
  assert.doesNotMatch(conflict.stderr, /spex add\s+\S+@\d/, "[cli-13] the pin must also fit the other request's public names");

  registry.script.yank(name, "1.0.0");
  const noAlternative = await refuse(emptyProject("no-alternative"));
  assert.doesNotMatch(`${noAlternative.stdout}\n${noAlternative.stderr}`, /spex add\s+\S+@\d/, "[cli-13] no exact command is offered without a viable stable, non-yanked format 3 solution");
});

test("cli-18: a forbidden dependency index stops range add, bare add and update despite a usable older release", async () => {
  const name = "dependency-denied/tool";
  const dependency = "dependency-denied/private";
  const requirement = "^2.0.0";
  const home = join(SCRATCH, "dependency-index-denied-home");
  const project = (suffix: string): string => {
    const dir = workingFolder(join(SCRATCH, `dependency-index-denied-${suffix}`));
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
    return dir;
  };
  await publish(name, "1.0.0", ["skills/denied"], skillFiles("denied", "1.0.0"));
  const installed = project("update");
  await okAt(home, installed, "add", `${name}@^1.0.0`);
  assert.equal(readYaml(join(installed, "spex.lock")).packages[name].source.version, "1.0.0");
  await publish(name, "1.1.0", ["skills/denied"], skillFiles("denied", "1.1.0"), { [dependency]: requirement });
  const route = "/api/v1/packages/dependency-denied/private";
  registry.script.answer(route, { status: 403, body: { error: { code: "forbidden", message: "Denied" } } });
  try {
    for (const [dir, args] of [
      [project("range"), ["add", `${name}@^1.0.0`]],
      [project("bare"), ["add", name]],
      [installed, ["update"]],
    ] as const) {
      const before = stamps(dir);
      const ran = await spexAt(home, dir, ...args);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.equal(ran.stdout, "", "[cli-13] a denied index never reports successful fallback");
      for (const fact of [dependency, requirement, REGISTRY]) assert.ok(ran.stderr.includes(fact), `[cli-13] denial names ${fact}: ${ran.stderr}`);
      assert.match(ran.stderr, new RegExp(`${exactly(name)}(?:@|\\s+)1\\.1\\.0\\b`), "[cli-13] denial retains the requiring release");
      assert.match(ran.stderr, /denied|forbidden|not shared|no access/i, "[cli-13] the registry denied access");
      assert.match(ran.stderr, /check.*access|ask.*owner|permission/i, "[cli-13] the remedy concerns access");
      const output = `${ran.stdout}\n${ran.stderr}`;
      assert.doesNotMatch(output, /^Warning:|skipp|fall(?:ing)? back/im, "[cli-13] forbidden is terminal, with no fallback warning");
      assert.doesNotMatch(output, /spex add\s+\S+@\d|choose another release/i, "[cli-13] denial offers no alternative release");
      assert.deepEqual(stamps(dir), before, "[cli-13] denial preserves requests, lock, installed and placed files");
    }
  } finally {
    registry.script.answer(route, null);
  }
});

test("cli-18: each cause of the table names the registry by its name and ends in what to do", async () => {
  // A folder whose spex.yaml names the stand-in as its registry, and a
  // private org whose packages only one token reads.
  const dir = workingFolder(join(SCRATCH, "causes"));
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await publish("secret/tool", "1.0.0", ["skills/tool"], skillFiles("tool", "1.0.0"));
  registry.script.setPrivate("secret", [`spex-at-${randomUUID()}`]);
  const refusedWith = async (home: string, at: string, args: string[], cause: string, label: string): Promise<void> => {
    const before = snapshot(at);
    const ran = await spexAt(home, at, ...args);
    assert.equal(ran.code, 1, `${label}: ${ran.stdout}${ran.stderr}`);
    const { stderr } = ran;
    assert.equal(stderr, `spex ${args[0]}: ${cause}\n`, `[cli-13] ${label}`);
    assert.deepEqual(snapshot(at), before, `[cli-13] ${label} writes nothing`);
  };

  // Signed out there: absent or private, and sign in.
  await refusedWith(HOME, dir, ["add", "secret/tool"], `secret/tool: not at ${REGISTRY}, or private — spex login, then retry`, "a private package to a device signed out");

  // Signed in as an account the org does not share with.
  const other = `spex-at-${randomUUID()}`;
  const signedIn = join(SCRATCH, "causes-home");
  mkdirSync(signedIn, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(signedIn, "home.yaml"));
  assert.ok(fileCredentialStore(signedIn, registry.url, "registry").replace(null, { access: other, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${other}` }));
  registry.script.setAccount(other, { id: "8", login: "sam" });
  registry.script.setOrgs(other, []);
  const hidden = `secret/tool: not at ${REGISTRY}, or not shared with @sam — check the name, or ask its owner`;
  const denied = `secret/tool: not shared with @sam at ${REGISTRY} — ask its owner`;
  const route = "/api/v1/packages/secret/tool";
  const forbidden = { status: 403, body: { error: { code: "forbidden", message: "Denied" } } };
  await refusedWith(signedIn, dir, ["add", "secret/tool"], hidden, "a private package hidden from a signed-in account");
  registry.script.answer(route, forbidden);
  await refusedWith(signedIn, dir, ["add", "secret/tool"], denied, "a refused read (403)");
  registry.script.answer(route, null);
  await refusedWith(signedIn, dir, ["add", "demo/none"], `demo/none: not at ${REGISTRY}, or not shared with @sam — check the name, or ask its owner`, "a package the registry lists to no account signed in");
  await refusedWith(signedIn, publishedFrom, ["publish", "acme/hello"], `acme is not yours at ${REGISTRY} — claim it at ${registry.url}/account/orgs?scope=registry`, "a refused publish (403)");

  // The same package asked by spex.yaml, its spex.lock written by an
  // install or an update: the registry's answer, never a conflict of
  // versions.
  const asking = workingFolder(join(SCRATCH, "causes-asking"));
  writeFileSync(join(asking, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  secret/tool:\n    version: ^1.0.0\n`);
  for (const command of ["install", "update"]) {
    await refusedWith(HOME, asking, [command], `secret/tool: not at ${REGISTRY}, or private — spex login, then retry`, `a private package to a device signed out, at ${command}`);
    await refusedWith(signedIn, asking, [command], hidden, `a private package hidden from a signed-in account at ${command}`);
    registry.script.answer(route, forbidden);
    await refusedWith(signedIn, asking, [command], denied, `a refused read (403), at ${command}`);
    registry.script.answer(route, null);
  }

  // A valid Space-only credential grants no package access, even at the same origin.
  const legacy = workingFolder(join(SCRATCH, "causes-legacy"));
  writeFileSync(join(legacy, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  const spaceOnly = join(SCRATCH, "space-only-home");
  mkdirSync(spaceOnly, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(spaceOnly, "home.yaml"));
  const spaceGrant = { access: other, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${other}` };
  assert.ok(fileCredentialStore(spaceOnly, registry.url, "space").replace(null, spaceGrant));
  await refusedWith(spaceOnly, legacy, ["add", "secret/tool"], `secret/tool: not at ${REGISTRY}, or private — spex login, then retry`, "Space-only sign-in leaves the registry signed out");
  assert.deepEqual(await fileCredentialStore(spaceOnly, registry.url, "space").read(), spaceGrant);

  // The sign-in expired.
  registry.script.refuseTokens(other, "token_expired");
  try {
    await refusedWith(signedIn, dir, ["add", "demo/tool"], `sign-in expired at ${REGISTRY} — spex login`, "an expired sign-in (401)");
  } finally {
    registry.script.refuseTokens(null);
  }

  // A registry that cannot be reached, by its host where no descriptor
  // names it; one that is down, by its name.
  const unreachable = workingFolder(join(SCRATCH, "causes-unreachable"));
  writeFileSync(join(unreachable, "spex.yaml"), "format: 2\nregistry: http://127.0.0.1:1\npackages: {}\n");
  await refusedWith(HOME, unreachable, ["add", "demo/tool"], "127.0.0.1:1 could not be reached — check the connection, then retry", "an unreachable registry");
  registry.script.unavailable(1);
  await refusedWith(HOME, dir, ["add", "demo/tool"], `${REGISTRY} could not complete the request (HTTP 500) — retry later`, "a registry that is down");

  // A spex.lock from a newer Spex: update Spex, never rewritten.
  const newer = workingFolder(join(SCRATCH, "causes-newer"));
  writeFileSync(join(newer, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n`);
  writeFileSync(join(newer, "spex.lock"), "format: 3\n");
  for (const command of ["install", "update", "list"]) await refusedWith(HOME, newer, [command], "spex.lock is from a newer Spex — update Spex", `a lock from a newer Spex at ${command}`);

  // A spex.lock that does not read: spex update rewrites it.
  const unreadable = workingFolder(join(SCRATCH, "causes-unreadable"));
  writeFileSync(join(unreadable, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n`);
  writeFileSync(join(unreadable, "spex.lock"), "format: 2\nrequests: 5\npackages: {}\n");
  await refusedWith(HOME, unreadable, ["install"], "spex.lock cannot be read: requests is not a lowercase SHA-256 digest — spex update rewrites it", "a lock that does not read");
  const rewritten = await ok(unreadable, "update");
  assert.match(rewritten, /^Wrote spex\.lock\nLocked demo\/tool 1\.\d\.\d$/m, "[cli-5] spex update rewrites a lock that does not read");
  assert.ok(parseLock(readFileSync(join(unreadable, "spex.lock"), "utf8")).packages["demo/tool"]);

  // A spex.lock naming a package's registry by no address: never asked,
  // on a home whose store lacks the files.
  const text = `format: 2\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    version: ^1.0.0\n`;
  const made = workingFolder(join(SCRATCH, "causes-unasked-made"));
  writeFileSync(join(made, "spex.yaml"), text);
  await ok(made, "install");
  const unasked = workingFolder(join(SCRATCH, "causes-unasked"));
  writeFileSync(join(unasked, "spex.yaml"), text);
  const madeLock = readFileSync(join(made, "spex.lock"), "utf8");
  assert.ok(madeLock.includes(`registry: ${registry.url}\n`));
  writeFileSync(join(unasked, "spex.lock"), madeLock.replace(`registry: ${registry.url}\n`, "registry: spex-registry\n"));
  const bare = join(SCRATCH, "causes-bare-home");
  mkdirSync(bare, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(bare, "home.yaml"));
  await refusedWith(bare, unasked, ["install"], "demo/tool: spex.lock names no registry address for it — spex update writes spex.lock again", "a spex.lock naming its registry by no address");

  // A folder package whose folder is missing, holds no meta.yaml, or
  // holds one that does not read: the CLI's words and what to do.
  const folders = workingFolder(join(SCRATCH, "causes-folders"));
  writeFileSync(join(folders, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages:\n  demo/tool:\n    path: kit\n`);
  await refusedWith(HOME, folders, ["install"], "demo/tool: no folder at kit — fix its path in spex.yaml, or spex remove demo/tool", "a folder package whose folder is missing");
  mkdirSync(join(folders, "kit"));
  await refusedWith(HOME, folders, ["update"], "demo/tool: kit has no meta.yaml, so it is no package — fix its path in spex.yaml, or spex remove demo/tool", "a folder package whose folder holds no meta.yaml");
  writeFileSync(join(folders, "kit", "meta.yaml"), stringifyYaml(manifestOf("demo/tool", "1.0.0", [])));
  const notPackage = await spex(folders, "install");
  assert.equal(notPackage.code, 1, notPackage.stdout + notPackage.stderr);
  assert.match(notPackage.stderr, /^spex install: demo\/tool: kit is not a package: .+ — fix its meta\.yaml, then retry\n$/, `[cli-13] a folder that is no package: ${notPackage.stderr}`);
});

/** Built-in Users, whom a drive root's default descriptor grants. */
const USERS_SID = "s-1-5-32-545";

/** Whether Windows grants built-in Users read and execute access at `file`. */
const usersRead = (file: string): boolean => {
  const facts = readOwnerAndDacl(file);
  return facts.status === "supported" && facts.aces.some((ace) => ace.aceType === "allow" && ace.sid.toLowerCase() === USERS_SID && (ace.mask & 0xa9) === 0xa9);
};

test("environments-50: add writes the environment as ordinary files of a project folder granting another principal access", async () => {
  const dir = workingFolder(join(SCRATCH, "shared"));
  const yaml = join(dir, "spex.yaml");
  writeFileSync(yaml, `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  if (process.platform === "win32") execFileSync("icacls.exe", [dir, "/grant", `*${USERS_SID.toUpperCase()}:(OI)(CI)(RX)`], { windowsHide: true });
  else { chmodSync(dir, 0o755); chmodSync(yaml, 0o664); }
  await ok(dir, "scaffold");
  const added = await ok(dir, "add", "demo/other");
  assert.match(added, /^Added demo\/other 1\.2\.0$/m, "[environments-49] the add succeeds in a folder another principal may read");
  const lock = join(dir, "spex.lock");
  const placed = join(dir, ".spex", "placed.json");
  const installed = join(dir, ".spex", "packages", "demo", "other");
  assert.ok(readYaml(yaml).packages["demo/other"], "[environments-49] spex.yaml written");
  assert.ok(readYaml(lock).packages["demo/other"], "[environments-49] spex.lock written");
  assert.ok(existsSync(installed), "[environments-49] the installed files written");
  assert.ok(readPlacedRecord(dir)?.specs["demo/base"], "[environments-49] the placement record written");
  if (process.platform === "win32") {
    for (const file of [yaml, lock, placed]) assert.ok(usersRead(file), `[environments-49] ${file} carries the folder's inherited grant`);
  } else {
    assert.equal(statSync(yaml).mode & 0o777, 0o664, "[environments-49] an existing spex.yaml keeps its mode");
    for (const file of [lock, placed]) assert.equal(statSync(file).mode & 0o777, 0o644, `[environments-49] a new ${file} is written 0644`);
  }
});
