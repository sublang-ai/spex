// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Shared setup of the packed-CLI package command suites: the scratch
// home, the stand-in registry, the published fixtures and the helpers
// each suite file uses. Each file calls useFixture() and runs in its own
// process, so each has its own registry and scratch folder.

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
export const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const SCRATCH = realpathSync(mkdtempSync(join(tmpdir(), "spex-package-commands-")));
export const HOME = join(SCRATCH, "home");
/** A home signed in at the stand-in, which is not its default instance. */
export const PUBLISHER = join(SCRATCH, "publisher");
export const WORK = join(SCRATCH, "work");
/** The app token the stand-in accepts for the org `acme`. */
export const TOKEN = `spex-at-${randomUUID()}`;

export let CLI = "";
export let registry: StandinRegistry;
export let host = "";
/** The stand-in registry's display name, as its descriptor gives it. */
export const REGISTRY = "Stand-in Registry";
/** A pattern matching a text exactly. */
export const exactly = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** Everything every run printed. */
export const printed: string[] = [];

/** The packed CLI in `cwd` on the scratch home, or the one named. */
export function spex(cwd: string, ...args: string[]): Promise<Ran> {
  return spexAt(HOME, cwd, ...args);
}

export function spexAt(home: string, cwd: string, ...args: string[]): Promise<Ran> {
  return spexWith({}, home, cwd, ...args);
}

/** The packed CLI with variables of its environment set beside the home. */
export async function spexWith(vars: NodeJS.ProcessEnv, home: string, cwd: string, ...args: string[]): Promise<Ran> {
  const ran = await runPackedCli(CLI, cwd, home, args, vars);
  printed.push(ran.stdout, ran.stderr);
  return ran;
}

/** The LF rules an install keeps in a project's `.gitattributes`. */
export const LF_RULES = "spex.yaml text eol=lf\nspex.lock text eol=lf\nspecs/packages/*.md text eol=lf\n";

export async function ok(cwd: string, ...args: string[]): Promise<string> {
  return okAt(HOME, cwd, ...args);
}

export async function okAt(home: string, cwd: string, ...args: string[]): Promise<string> {
  const ran = await spexAt(home, cwd, ...args);
  assert.equal(ran.code, 0, `spex ${args.join(" ")}: ${ran.stdout}${ran.stderr}`);
  return ran.stdout;
}

/** A scratch Git working folder. */
export function workingFolder(dir: string): string {
  mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init", "--quiet", dir]);
  return dir;
}

/** Every file below a folder with its bytes, its modification time and
 * its inode: what a run that rewrites nothing leaves as it stood. */
export function stamps(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(snapshot(dir))) {
    if (path.endsWith("/")) continue;
    const stat = statSync(join(dir, ...path.split("/")));
    out[path] = `${bytes}:${stat.mtimeMs}:${stat.ino}`;
  }
  return out;
}

/** A local refusal must leave the project alone and make no registry request. */
export async function refusedLocally(dir: string, ...args: string[]): Promise<string> {
  const before = stamps(dir);
  const sent = registry.script.requests.length;
  const result = await spex(dir, ...args);
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.deepEqual(stamps(dir), before);
  assert.equal(registry.script.requests.length, sent);
  return result.stderr;
}

export function manifestOf(name: string, version: string, main: string[], dependencies?: Record<string, string>): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return { format: 3, org, name: pkg, version, description: `The ${name} spec package`, license: "Apache-2.0", ...(dependencies ? { dependencies } : {}), main };
}

export function skillFiles(id: string, version: string): Record<string, ReleaseFixture> {
  return { [`skills/${id}/SKILL.md`]: `---\nname: ${id}\ndescription: The ${id} skill at ${version}\n---\n\nDo ${id}.\n` };
}

export async function publish(name: string, version: string, main: string[], files: Record<string, ReleaseFixture>, dependencies?: Record<string, string>): Promise<void> {
  const dir = join(SCRATCH, "releases", `${name.replace("/", "-")}-${version}`);
  await makeRelease(dir, manifestOf(name, version, main, dependencies), files);
  await publishRelease(registry.publisher(name.split("/")[0]!), dir);
}

export const readYaml = (file: string): any => parseYaml(readFileSync(file, "utf8"));

/** demo/spec's spec, citing demo/other's and demo/absent's by address
 * and the specs root's meta.md relatively. */
export const DEMO_SPEC_MD = "# spec: Spec\n\n## Intent\n\nThe spec.\n\n## External Behavior\n\n### spec-1\n\nThe spec shall build on the other [[other-1](spex:demo/other#other-1)] and the absent [[absent-1](spex:demo/absent#absent-1)], one sentence per line [[meta-25](../meta.md#meta-25)].\n\n## Verification\n\n### spec-2\n\nWhen read, the suite shall assert it builds [[spec-1](#spec-1)].\n";
/** The spec a folder of demo/other provides. */
export const OTHER_MD = "# other: Other\n\n## Intent\n\nThe other.\n\n## External Behavior\n\n### other-1\n\nThe other shall stand.\n\n## Verification\n\n### other-2\n\nWhen read, the suite shall assert it stands [[other-1](#other-1)].\n";

/** Start the stand-in registry, install the packed CLI and prepare the
 * scratch home and publisher before the file's tests; remove them after. */
export function useFixture(): void {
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
  after(async () => {
    await registry?.close();
    rmSync(SCRATCH, { recursive: true, force: true });
  });
}

/** Git in a working folder, as a scratch committer. */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=Spex Test", "-c", "user.email=test@example.com", ...args], { cwd, encoding: "utf8" });
}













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




export const APACHE = "\n                                 Apache License\n                           Version 2.0, January 2004\n";
export const GREET_MD = '---\nname: greet\ndescription: "Greets: whoever asks"\n---\n\n# Greet\n\nSay hello.\n';
export const SPEC_MD = "<!-- SPDX-License-Identifier: Apache-2.0 -->\n\n# hello: Hello\n\n## Intent\n\nThis package states the greeting.\nIt has two lines.\n\nA second paragraph.\n\n## External Behavior\n\n### hello-1\n\nThe greeter shall greet.\n\n## Verification\n\n### hello-2\n\nWhen run, the suite shall assert it greets [[hello-1](#hello-1)].\n";
export let projects = 0;

/** A scratch Git working folder holding a LICENSE, a skill folder under
 * `.claude/skills/` with a nested executable script, and a spec file
 * under `specs/packages/`. The skill beside the
 * spec `hello` is `greet`. */
export function project(license: string | null = APACHE): string {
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
export const exportsIn = (dir: string, folder: string): string[] => {
  const file = join(dir, ...folder.split("/"), ".spex-exports.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).skills : [];
};

/** A snapshot with the packages under development left out: the
 * project's own files, its environment and its placements. */
export const outsidePackages = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith("spex-packages")));

/** The spec of a project's package under development, `acme/tools`. */
export const TOOLS_MD = "# tools: Tools\n\n## Intent\n\nThe tools' greeting.\n\n## External Behavior\n\n### tools-1\n\nThe tools shall greet.\n\n## Verification\n\n### tools-2\n\nWhen run, the suite shall assert they greet [[tools-1](#tools-1)].\n";
/** A spec of the project alone, of no package. */
export const LOCAL_MD = "# local: Local\n\n## Intent\n\nA note of this project alone.\n\n## External Behavior\n\n### local-1\n\nThe note shall stand.\n";
/** The spec `hello` citing an installed package's spec, a package's
 * under development, a spec of no package, a decision record, the specs
 * root's meta.md and itself, by a same-file citation and by its own
 * file. */
export const CITING_MD = [
  "# hello: Hello", "", "## Intent", "", "This package states the greeting.", "",
  "## External Behavior", "", "### hello-1", "",
  "The greeter shall greet in the base's words [[base-1](base.md#base-1)] with the tools' greeting [[tools-1](tools.md#tools-1)] as the local note says [[local-1](local.md#local-1)] ([DR-012](../decisions/012-spec-package-files.md)) [[meta-25](../meta.md#meta-25)].",
  "", "## Verification", "", "### hello-2", "",
  "When run, the suite shall assert it greets [[hello-1](#hello-1)] [[hello-1](hello.md#hello-1)].", "",
].join("\n");
/** CITING_MD as a release holds it (environments-42): its citation of
 * meta.md as it was. */
export const RELEASED_MD = CITING_MD
  .replace("(base.md#base-1)", "(spex:demo/base#base-1)")
  .replace("(tools.md#tools-1)", "(spex:acme/tools#tools-1)")
  .replace(" [[local-1](local.md#local-1)]", "")
  .replace("[DR-012](../decisions/012-spec-package-files.md)", "DR-012")
  .replace("(hello.md#hello-1)", "(#hello-1)");





























export function preparePublisher(): void {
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


















/** A locked project with a skill and a spec, as on a fresh checkout. */
export async function lockedProject() {
  const seed = project();
  writeFileSync(join(seed, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(seed, "add", "demo/other");
  const dir = project();
  for (const file of ["spex.yaml", "spex.lock", ".gitattributes"]) copyFileSync(join(seed, file), join(dir, file));
  return { dir, expected: snapshot(seed) };
}









/** Built-in Users, whom a drive root's default descriptor grants. */
export const USERS_SID = "s-1-5-32-545";

/** Whether Windows grants built-in Users read and execute access at `file`. */
export const usersRead = (file: string): boolean => {
  const facts = readOwnerAndDacl(file);
  return facts.status === "supported" && facts.aces.some((ace) => ace.aceType === "allow" && ace.sid.toLowerCase() === USERS_SID && (ace.mask & 0xa9) === 0xa9);
};
