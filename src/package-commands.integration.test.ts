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
import { chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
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

import {
  APACHE,
  CITING_MD,
  CLI,
  DEMO_SPEC_MD,
  GREET_MD,
  HOME,
  LF_RULES,
  LOCAL_MD,
  OTHER_MD,
  PUBLISHER,
  REGISTRY,
  RELEASED_MD,
  ROOT,
  SCRATCH,
  SPEC_MD,
  TOKEN,
  TOOLS_MD,
  USERS_SID,
  WORK,
  exactly,
  exportsIn,
  git,
  host,
  lockedProject,
  manifestOf,
  ok,
  okAt,
  outsidePackages,
  preparePublisher,
  printed,
  project,
  projects,
  publish,
  readYaml,
  refusedLocally,
  registry,
  skillFiles,
  spex,
  spexAt,
  spexWith,
  stamps,
  usersRead,
  workingFolder,
  useFixture,
} from "./package-commands-fixture.test.js";

useFixture();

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
      : command === "verify" ? ["--full", "--revise", "--output <folder>"]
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

test("environments-100: records and links a clone carries lead an install to nothing outside the project", async () => {
  const base = join(SCRATCH, "carried");
  const sha = (text: string): string => createHash("sha256").update(text).digest("hex");
  const manifest = (skills: string[], format: number): string => JSON.stringify({ format, skills });
  const cases: { what: string; carry: (dir: string) => void; code?: number; says?: RegExp; after?: (dir: string) => void }[] = [
    { what: "a format 1 manifest naming a path", carry: (dir) => writeFileSync(join(dir, ".claude", "skills", ".spex-exports.json"), manifest(["../../../outside/theirs"], 1)) },
    { what: "a format 2 manifest naming a path to a marked folder", carry: (dir) => writeFileSync(join(dir, ".claude", "skills", ".spex-exports.json"), manifest(["../../../outside/theirs"], 2)) },
    { what: "a placement record naming a file outside", carry: (dir) => {
      mkdirSync(join(dir, ".spex"));
      writeFileSync(join(dir, ".spex", "placed.json"), JSON.stringify({ format: 1, specs: { "acme/gone": { path: "../outside/notes.md", version: "1.0.0", sha256: sha("Notes.\n"), waiting: {} } } }));
    } },
    { what: "a linked .spex", code: 1, says: /\.spex is a link/, carry: (dir) => symlinkSync(join(dir, "..", "outside"), join(dir, ".spex"), "junction") },
    ...(process.platform === "win32" ? [] : [{ what: "linked files where Spex writes its own", carry: (dir: string): void => {
      mkdirSync(join(dir, ".spex"));
      symlinkSync("../../outside/notes.md", join(dir, ".spex", ".gitignore"));
      symlinkSync("../../../outside/notes.md", join(dir, ".claude", "skills", ".spex-exports.json"));
    }, after: (dir: string): void => {
      for (const path of [".spex/.gitignore", ".claude/skills/.spex-exports.json"]) assert.ok(lstatSync(join(dir, ...path.split("/"))).isFile(), `[environments-99] ${path} stands as Spex's own file`);
    } }, { what: "links to a pipe where Spex writes its own, and a pipe at the install record", carry: (dir: string): void => {
      mkdirSync(join(dir, ".spex", "packages"), { recursive: true });
      execFileSync("mkfifo", [join(dir, "pipe"), join(dir, ".spex", "packages", ".spex-install.json")]);
      symlinkSync(join(dir, "pipe"), join(dir, ".spex", ".gitignore"));
      symlinkSync(join(dir, "pipe"), join(dir, ".claude", "skills", ".spex-exports.json"));
    }, after: (dir: string): void => {
      for (const path of [".spex/.gitignore", ".claude/skills/.spex-exports.json"]) assert.ok(lstatSync(join(dir, ...path.split("/"))).isFile(), `[environments-99] ${path} stands as Spex's own file`);
    } }, { what: "links to nothing at files Spex reads through one", carry: (dir: string): void => {
      mkdirSync(join(dir, ".spex"));
      symlinkSync("nothing", join(dir, ".spex", "placed.json"));
      symlinkSync("attributes", join(dir, ".gitattributes"));
    }, after: (dir: string): void => {
      assert.match(readFileSync(join(dir, "attributes"), "utf8"), /^spex\.lock text eol=lf$/m, "[environments-99] a link leading below the root is followed");
    } }]),
  ];
  for (const [index, { what, carry, code = 0, says, after }] of cases.entries()) {
    const dir = workingFolder(join(base, String(index), "project"));
    const outside = join(base, String(index), "outside");
    mkdirSync(join(outside, "theirs"), { recursive: true });
    mkdirSync(join(outside, "skills", "mine"), { recursive: true });
    writeFileSync(join(outside, "notes.md"), "Notes.\n");
    writeFileSync(join(outside, "theirs", "work.md"), "Work.\n");
    writeFileSync(join(outside, "theirs", ".spex-placed"), "");
    writeFileSync(join(outside, "skills", "mine", "SKILL.md"), "Mine.\n");
    mkdirSync(join(dir, "specs"), { recursive: true });
    mkdirSync(join(dir, ".claude", "skills"), { recursive: true });
    mkdirSync(join(dir, "tools", "kit", "skills", "kit"), { recursive: true });
    writeFileSync(join(dir, "tools", "kit", "meta.yaml"), stringifyYaml({ format: 3, org: "acme", name: "kit", version: "1.0.0", main: ["skills/kit"] }));
    writeFileSync(join(dir, "tools", "kit", "skills", "kit", "SKILL.md"), "---\nname: kit\ndescription: The kit skill\n---\n");
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: { "acme/kit": { path: "tools/kit" } } }));
    carry(dir);
    const before = snapshot(outside);
    const ran = await spexAt(join(base, String(index), "home"), dir, "install");
    assert.equal(ran.code, code, `${what}: ${ran.stderr}`);
    if (says) assert.match(ran.stderr, says, `[environments-99] ${what}: named`);
    assert.deepEqual(snapshot(outside), before, `[environments-99] ${what}: nothing outside the project changed`);
    assert.doesNotMatch(ran.stdout, /Removed/, `[environments-99] ${what}: nothing reported removed`);
    if (code === 0) assert.ok(existsSync(join(dir, ".claude", "skills", "kit", "SKILL.md")), `${what}: the skill is placed`);
    after?.(dir);
  }
});

test("environments-100: a broken link that leaves the project through another link of it leads an install to nothing outside", async (t) => {
  const base = join(SCRATCH, "through");
  mkdirSync(base, { recursive: true });
  try {
    symlinkSync("nothing", join(base, "probe"));
  } catch (error) {
    // Windows asks for a privilege or its developer mode.
    if (process.platform !== "win32" || (error as NodeJS.ErrnoException).code !== "EPERM") throw error;
    return t.skip("this Windows account may not make links");
  }
  // A system follows `inner` before the `..` after it: each names a place beside the project.
  const cases = [
    { link: ".gitattributes", text: "inner/../escaped" },
    { link: ".claude/skills", text: "../inner/../escaped" },
    { link: ".claude", text: "inner/../escaped" },
    // By its text it leaves the project, though the junction's target is deeper in it.
    ...(process.platform === "win32" ? [{ link: ".gitattributes", text: "mods/kit/../../../escaped" }] : []),
  ];
  for (const [index, { link, text }] of cases.entries()) {
    const dir = workingFolder(join(base, String(index), "project"));
    await makeRelease(join(dir, "tools", "kit"), manifestOf("acme/kit", "1.0.0", ["skills/kit"]), skillFiles("kit", "1.0.0"));
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: { "acme/kit": { path: "tools/kit" } } }));
    symlinkSync(".", join(dir, "inner"));
    mkdirSync(join(dir, "mods", "deep", "a", "b"), { recursive: true });
    symlinkSync(join(dir, "mods", "deep", "a", "b"), join(dir, "mods", "kit"), "junction");
    mkdirSync(join(dir, link, ".."), { recursive: true });
    symlinkSync(text, join(dir, link));
    const said = await ok(dir, "install");
    assert.deepEqual(readdirSync(join(base, String(index))), ["project"], `[environments-99] ${link}: nothing made beside the project`);
    assert.equal(existsSync(join(dir, "escaped")), false, `[environments-99] ${link}: nor in it by the link's text`);
    assert.ok(said.includes(`Warning: ${link} is a link to a place that is not inside this project, so Spex changed nothing there — replace ${link} with a ${link === ".gitattributes" ? "file" : "folder"} or remove it, then run spex install\n`), `[cli-4] ${link}: named: ${said}`);
    assert.ok(existsSync(join(dir, ".agents", "skills", "kit", "SKILL.md")), `${link}: the skill is placed in the other folder`);
  }
});

test("environments-100, cli-18: a skills folder a link puts outside the project is named and left as it was, with nothing selected and with a skill and a spec to place", async () => {
  const base = join(SCRATCH, "linked-skills");
  const warning = (path: string): string => `Warning: ${path} is a link to a place that is not inside this project, so Spex changed nothing there — replace ${path} with a folder or remove it, then run spex install\n`;
  const cases = [".claude/skills", ".claude"].flatMap((link) => [1, 2].flatMap((format) => [false, true].map((select) => ({ link, format, select }))));
  for (const [index, { link, format, select }] of cases.entries()) {
    const what = `${link}, format ${format}, ${select ? "kit selected" : "nothing selected"}`;
    const dir = workingFolder(join(base, String(index), "project"));
    const outside = join(base, String(index), "outside");
    const skills = join(outside, "skills");
    for (const name of ["mine", "kit"]) {
      mkdirSync(join(skills, name), { recursive: true });
      writeFileSync(join(skills, name, "SKILL.md"), "Mine.\n");
      if (format === 2) writeFileSync(join(skills, name, ".spex-placed"), "");
    }
    writeFileSync(join(skills, ".spex-exports.json"), JSON.stringify({ format, skills: ["kit", "mine"] }));
    mkdirSync(join(dir, link, ".."), { recursive: true });
    symlinkSync(link === ".claude" ? outside : skills, join(dir, link), "junction");
    await makeRelease(join(dir, "tools", "kit"), manifestOf("acme/kit", "1.0.0", ["spec", "skills/kit"]), { "spec/kit.md": OTHER_MD.replaceAll("other", "kit"), ...skillFiles("kit", "1.0.0") });
    writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: select ? { "acme/kit": { path: "tools/kit" } } : {} }));
    const before = snapshot(outside);
    const said = await ok(dir, "install");
    assert.deepEqual(snapshot(outside), before, `[environments-99] ${what}: nothing outside the project changed`);
    assert.doesNotMatch(said, /Removed/, `[environments-99] ${what}: nothing reported removed`);
    assert.ok(said.includes(warning(link)), `[cli-4] ${what}: the link named with the repair: ${said}`);
    if (!select) continue;
    assert.match(said, /^ {2}kit {2}\.agents\/skills$/m, `[cli-4] ${what}: the skill placed in the other folder alone`);
    const listed = await ok(dir, "list");
    assert.ok(listed.includes(`\n${link} is a link to a place that is not inside this project — replace ${link} with a folder or remove it, then run spex install\n`), `[cli-6] ${what}: ${listed}`);
    assert.doesNotMatch(listed, /yours is there|missing from/, `[cli-6] ${what}: no other reason given`);
    rmSync(join(dir, link));
    assert.match(await ok(dir, "install"), /^ {2}kit {2}\.agents\/skills, \.claude\/skills$/m, `[cli-4] ${what}: placed once the link is gone`);
  }
  // The same for the specs, whose line names the link.
  const dir = join(base, "1", "project");
  const outside = join(base, "specs");
  mkdirSync(join(outside, "packages"), { recursive: true });
  symlinkSync(outside, join(dir, "specs"), "junction");
  const line = "  spec not placed — specs is a link to a place that is not inside this project. Replace specs with a folder or remove it, then run spex install\n";
  for (const command of ["install", "list"]) assert.ok((await ok(dir, command)).includes(line), `[${command === "install" ? "cli-4" : "cli-6"}] the spec's line names the link`);
  assert.deepEqual(snapshot(outside), { "packages/": "" }, "[environments-99] no spec placed outside the project");
});
