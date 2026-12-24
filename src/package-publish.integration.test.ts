// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The packed CLI publishing packages (cli-16), with the remaining export
// (cli-26), refusal (cli-18) and registry (environments-50) checks, on the
// shared package-command fixture.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import { installPackedCli, runPackedCli, snapshot, type Ran } from "./testing/packed-cli.test.js";
import { packFiles } from "./lib/environment/archive.js";
import { ContentStore, parseLock, publishRelease, readPlacedRecord, readPublishableRelease, RegistryClient, requestsDigest, seedBuiltinPackage, serializeLock, type RegistrySourceLock, type Resolution } from "./lib/environment/index.js";
import { readOwnerAndDacl } from "@openclaw/fs-safe/permissions";
import { fileCredentialStore } from "./lib/git-host.js";
import { spaceSignIn, storeSpaceSignIn } from "./testing/earlier-home.test.js";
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
/** The folder cli-16 published acme/hello from. */
let publishedFrom = "";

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

test("cli-16: a version raised while the registry answers is the one printed and uploaded", async () => {
  const dir = project();
  const name = "acme/moving";
  writeFileSync(join(dir, "spex.yaml"), stringifyYaml({ format: 2, registry: registry.url, packages: {} }));
  const folder = await makeRelease(join(dir, "spex-packages", name), manifestOf(name, "1.0.0", ["skills/help"]), skillFiles("help", "1.0.0"));
  const meta = join(folder, "meta.yaml");
  const start = registry.script.requests.length;
  const sent = (): string[] => registry.script.requests.slice(start);
  registry.script.delayOrgs(1_000);
  try {
    let ended = false;
    const running = spexAt(PUBLISHER, dir, "publish", name).finally(() => { ended = true; });
    while (!ended && !sent().includes("GET /api/v1/account/orgs")) await new Promise((resolveWait) => setTimeout(resolveWait, 5));
    writeFileSync(meta, readFileSync(meta, "utf8").replace("1.0.0", "2.0.0"));
    const ran = await running;
    assert.equal(ran.code, 0, ran.stdout + ran.stderr);
    assert.deepEqual(sent().filter((request) => request.startsWith("PUT ")), [`PUT /api/v1/packages/${name}/2.0.0`]);
    assert.equal(ran.stdout, `Publishing ${name}@2.0.0 to ${REGISTRY}\nPublished: ${registry.url}/${name}\n`, "[cli-9] the version printed is the one uploaded");
  } finally {
    registry.script.delayOrgs(0);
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
      assert.ok(fileCredentialStore(home, origin).replace(null, { access, refresh: `refresh-${access}`, accessExpiresAt: Date.now() + 86_400_000 }));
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
    assert.equal(registry.script.requests.length, 0, "[cli-9] the home's origin and the address spex.yaml gives as `space` are never asked");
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
  const fresh = project();
  for (const file of ["spex.yaml", "spex.lock"]) copyFileSync(join(dir, file), join(fresh, file));
  try {
    chmodSync(fresh, 0o555);
    const ran = await spex(fresh, "install");
    assert.equal(ran.stderr, "spex install: cannot write .spex/ — make the folder writable, then retry\n", "[cli-13]");
  } finally {
    chmodSync(fresh, 0o755);
  }
  const home = project();
  mkdirSync(join(home, "store"));
  try {
    chmodSync(join(home, "store"), 0o555);
    const ran = await runPackedCli(CLI, fresh, home, ["install"]);
    assert.equal(ran.stderr, "spex install: cannot write the Spex home — make the folder writable, then retry\n", "[cli-13] no path of the home");
  } finally {
    chmodSync(join(home, "store"), 0o755);
  }
  const git = join(dir, ".git");
  rmSync(git, { recursive: true });
  writeFileSync(git, "gitdir: elsewhere\n");
  try {
    chmodSync(git, 0o000);
    for (const args of [["add", "demo/base"], ["remove", "demo/tool"]]) {
      const ran = await spex(dir, ...args);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.equal(ran.stderr, `spex ${args[0]}: .git cannot be read — make .git readable, then retry\n`, "[cli-13] name the unreadable file and remedy");
      assert.deepEqual(inputs(), before, "[cli-2] [cli-3] the request and lock bytes stay as they were");
    }
    // The same file above a project below its work tree's top.
    const below = join(dir, "below");
    mkdirSync(below);
    for (const file of ["spex.yaml", "spex.lock"]) copyFileSync(join(dir, file), join(below, file));
    for (const args of [["add", "demo/base"], ["remove", "demo/tool"]]) {
      const ran = await spex(below, ...args);
      assert.equal(ran.stderr, `spex ${args[0]}: ../.git cannot be read — make ../.git readable, then retry\n`, "[cli-13] the path from the project");
      assert.deepEqual(["spex.yaml", "spex.lock"].map((file) => readFileSync(join(below, file))), before, "[cli-2] [cli-3] the request and lock bytes stay as they were");
    }
  } finally {
    rmSync(git);
    mkdirSync(git);
  }
  await ok(dir, "add", "demo/base");
  assert.ok(existsSync(join(specs, "base.md")), "[cli-13] the suggested retry places the spec");
  const placed = inputs();
  const record = join(internal, "placed.json");
  const linked = join(dir, "linked.json");
  for (const link of [false, true]) try {
    if (link) { renameSync(record, linked); symlinkSync(linked, record); }
    chmodSync(record, 0o000);
    for (const args of [["add", "demo/other"], ["remove", "demo/base"], ["install"], ["list"]]) {
      const ran = await spex(dir, ...args);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.equal(ran.stderr, `spex ${args[0]}: .spex/placed.json cannot be read — make .spex/placed.json readable, then retry\n`, "[cli-13] name the unreadable file and remedy");
      assert.deepEqual(inputs(), placed, "[cli-2] [cli-3] the request and lock bytes stay as they were");
    }
  } finally {
    chmodSync(record, 0o644);
    if (link) renameSync(linked, record);
  }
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
  const agent = "cannot write .claude/skills because .claude", specs = "cannot write specs/packages because specs/packages";
  for (const [kind, to, line, advice = line.slice(line.indexOf(" because ") + 9)] of [
    ["file", null, `${agent} is a file — move .claude aside`],
    // Placement writes where the link leads; list names the link.
    ["link to a file", "theirs", "cannot write theirs/skills because theirs is a file — move theirs aside", ".claude links to a file — point .claude to a folder or move it aside"],
    ["link to itself", ".claude", `${agent} is a broken link — repair .claude or move it aside`],
    ["broken link", "missing-packages", `${specs} is a broken link — repair specs/packages or move it aside`],
    ["broken link out of the project", "../../missing-packages", `${specs} is a broken link — repair specs/packages or move it aside`],
    ["spec link to itself", "packages", `${specs} is a broken link — repair specs/packages or move it aside`],
  ] as const) {
    for (const state of ["absent", "prior", "requested"] as const) {
      await t.test(`placement blocker: ${kind}, ${state} inputs`, { skip: kind !== "file" && process.platform === "win32" }, async () => {
        const dir = project();
        const skill = !line.startsWith(specs);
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
        if (to === "theirs") writeFileSync(join(dir, "theirs"), "keep me\n");
        if (to === null) writeFileSync(join(dir, blocker), "keep me\n");
        else symlinkSync(to, join(dir, blocker));
        const obstacle = snapshot(dir)[blocker];
        const inputs = () => ["spex.yaml", "spex.lock"].map((file) => existsSync(join(dir, file)) ? readFileSync(join(dir, file)) : null);
        const before = inputs();
        if (state === "requested") {
          const files = snapshot(dir);
          const listed = await ok(dir, "list");
          assert.ok(listed.includes(blocker), listed);
          assert.ok(listed.includes(`${advice}, then run spex install`), `[cli-6] explain how to clear the blocker: ${listed}`);
          assert.doesNotMatch(listed, /spex install places it|To place missing specs, run spex install/, "[cli-6] install alone cannot fix the placement");
          assert.deepEqual(snapshot(dir), files, "[cli-6] inspection writes nothing");
        }
        const ran = await spex(dir, ...(state === "requested" ? ["install"] : args));
        assert.equal(ran.code, 1, ran.stdout + ran.stderr);
        assert.equal(ran.stdout, "", "[cli-2] a failed placement announces no success");
        assert.equal(ran.stderr, `spex ${state === "requested" ? "install" : "add"}: ${line}, then retry\n`, "[cli-13] name the obstacle and the repair, no runtime or temporary-path text");
        assert.deepEqual(inputs(), before, "[cli-2] restore the exact prior bytes or absence of both inputs");
        assert.equal(snapshot(dir)[blocker], obstacle, "[cli-13] preserve the obstacle");
        renameSync(join(dir, blocker), join(dir, "saved-placement-blocker"));
        await ok(dir, ...(state === "requested" ? ["install"] : args));
        assert.ok(existsSync(join(dir, placed)), "[cli-13] moving the blocker aside makes the suggested retry work");
      });
    }
  }
});

test("cli-18: a file or link at .spex stops a command, which names it and restores the inputs", async (t) => {
  for (const kind of ["file", "link to a file", "link to a folder", "link to itself", "broken link"] as const) {
    await t.test(kind, { skip: kind !== "file" && process.platform === "win32" }, async () => {
      const cause = kind === "file" ? ".spex is a file — move .spex aside, then retry"
        : ".spex is a link — replace .spex with a folder or remove it, then retry";
      const block = (dir: string): void => {
        rmSync(join(dir, ".spex"), { recursive: true, force: true });
        if (kind === "file") writeFileSync(join(dir, ".spex"), "keep me\n");
        else {
          if (kind === "link to a file") writeFileSync(join(dir, "theirs"), "keep me\n");
          if (kind === "link to a folder") mkdirSync(join(dir, "theirs"), { recursive: true });
          symlinkSync(kind === "link to itself" ? ".spex" : "theirs", join(dir, ".spex"));
        }
      };
      const start = (requests: boolean): string => {
        const dir = project();
        if (requests) writeFileSync(join(dir, "spex.yaml"), `# keep this comment\nformat: 2\nregistry: ${registry.url}\npackages: {}\n`);
        return dir;
      };
      const [absent, empty, added] = [start(false), start(true), start(true)];
      await makeRelease(join(absent, "local"), manifestOf("demo/tool", "1.0.0", ["skills/tool"]), skillFiles("tool", "1.0.0"));
      await ok(empty, "install");
      await ok(added, "add", "demo/tool");
      for (const [dir, args] of [
        [empty, ["install"]], [empty, ["update"]], [empty, ["add", "demo/tool"]], [absent, ["add", "demo/tool", "--path", "local"]],
        [added, ["install"]], [added, ["update"]], [added, ["add", "demo/base"]], [added, ["remove", "demo/tool"]],
      ] as const) {
        block(dir);
        const before = snapshot(dir);
        const ran = await spex(dir, ...args);
        const which = `${dir === added ? "installed" : dir === empty ? "empty" : "absent"}, ${args.join(" ")}`;
        assert.equal(ran.code, 1, `${which}: ${ran.stdout}${ran.stderr}`);
        assert.equal(ran.stdout, "", which);
        assert.equal(ran.stderr, `spex ${args[0]}: ${cause}\n`, `[cli-13] ${which}: the obstacle and the repair, no runtime text`);
        assert.deepEqual(snapshot(dir), before, `[cli-2] [cli-3] ${which}: both inputs restored, the obstacle and its target kept`);
      }
      rmSync(join(added, ".spex"));
      await ok(added, "remove", "demo/tool");
      assert.ok(lstatSync(join(added, ".spex")).isDirectory(), "[cli-3] the remove succeeds once the obstacle is gone");
    });
  }
});

test("cli-18: a folder, link or special entry in the place of a file Spex keeps stops a command, which names it and restores the inputs", async (t) => {
  const prepared = project();
  writeFileSync(join(prepared, "spex.yaml"), `# keep this comment\nformat: 2\nregistry: ${registry.url}\npackages: {}\n`);
  mkdirSync(join(prepared, ".git/info"), { recursive: true });
  writeFileSync(join(prepared, ".git/HEAD"), "ref: refs/heads/main\n");
  await ok(prepared, "add", "demo/tool");
  const add = ["add", "demo/base"], remove = ["remove", "demo/tool"], install = ["install"], update = ["update"], list = ["list"];
  // The commands that meet what stands in each file's place.
  const cases: [file: string, commands: string[][], kind?: string, to?: string][] = [
    [".spex/.gitignore", [add, remove, install, update]],
    [".spex/packages.lock", [add, remove, install, update]],
    [".spex/placed.json", [add, remove, install, update, list]],
    [".gitattributes", [add, remove, install, update]],
    [".git/info/exclude", [add, remove, install, update]],
    [".claude/skills/.spex-exports.json", [["add", "demo/other"], remove, install, update]],
    ["spex.yaml.lock", [add, remove]],
    ["spex.lock.lock", [add, remove]],
    [".spex/packages.lock", [add, remove, install, update], "a link"],
    [".spex/placed.json", [add, remove, install, update, list], "a link to a folder"],
    [".gitattributes", [add, remove, install, update], "a link to a folder"],
    [".gitattributes", [add, remove, install, update], "a link to itself"],
    ["spex.yaml.lock", [add, remove], "a link"],
    [".gitattributes", [add, remove, install, update], "a link", "missing/file"],
    [".spex/placed.json", [add, remove, install, update, list], "a link", "../pipe"],
    [".git/info/exclude", [add, remove, install, update], "a link", "../HEAD/file"],
    // A read of a pipe would wait for a writer.
    [".spex/.gitignore", [add, remove, install, update], "neither a file nor a folder"],
    [".spex/placed.json", [add, remove, install, update, list], "neither a file nor a folder"],
    [".gitattributes", [add, remove, install, update], "neither a file nor a folder"],
    [".git/info/exclude", [add, remove, install, update], "neither a file nor a folder"],
    [".claude/skills/.spex-exports.json", [["add", "demo/other"], remove, install, update], "neither a file nor a folder"],
    ["spex.lock.lock", [add, remove], "neither a file nor a folder"],
  ];
  for (const [file, commands, kind = "a folder", to] of cases) {
    const link = kind.startsWith("a link");
    await t.test(`${file}, ${kind}${to ? ` to ${to}` : ""}`, { skip: kind !== "a folder" && process.platform === "win32" }, async () => {
      const dir = project();
      cpSync(prepared, dir, { recursive: true });
      rmSync(join(dir, file), { force: true });
      const folder = kind === "a folder" ? join(dir, file) : join(dir, "folder");
      mkdirSync(folder);
      writeFileSync(join(folder, "theirs"), "keep me\n");
      if (to === "../pipe") execFileSync("mkfifo", [join(dir, "pipe")]);
      if (link) symlinkSync(kind === "a link to itself" ? basename(file) : to ?? folder, join(dir, file));
      else if (kind !== "a folder") execFileSync("mkfifo", [join(dir, file)]);
      const stands = () => { const at = lstatSync(join(dir, file)); return [at.ino, at.mode]; };
      const stood = stands();
      const inputs = () => ["spex.yaml", "spex.lock"].map((name) => readFileSync(join(dir, name), "utf8"));
      const before = inputs();
      for (const args of commands) {
        const ran = await spex(dir, ...args);
        assert.equal(ran.code, 1, `${args.join(" ")}: ${ran.stdout}${ran.stderr}`);
        assert.equal(ran.stderr, `spex ${args[0]}: ${file} is ${kind} — move ${file} aside, then retry\n`, `[cli-13] ${args.join(" ")}: the obstacle and the repair, no runtime text`);
        assert.deepEqual(inputs(), before, `[cli-2] [cli-3] ${args.join(" ")}: both inputs restored`);
        assert.equal(readFileSync(join(folder, "theirs"), "utf8"), "keep me\n", `[cli-13] ${args.join(" ")}: what stands there kept`);
        assert.deepEqual(stands(), stood, `[cli-13] ${args.join(" ")}: what stands there kept`);
      }
      if (file.endsWith(".spex-exports.json")) assert.match(await ok(dir, "list"), /^ {2}demo\/tool /m, "[cli-6] list still answers");
      renameSync(join(dir, file), join(dir, "aside"));
      const retried = await ok(dir, ...commands[0]!);
      if (file.endsWith(".spex-exports.json")) assert.match(retried, /^ {2}other {2}\.agents\/skills, \.claude\/skills$/m, "[cli-2] the retry places the skill the failed add left nothing of");
    });
  }
});

test("cli-18: a folder, link or special entry in the place of home.yaml ends a command, which names it by its full path", { skip: process.platform === "win32" }, async () => {
  for (const [kind, to] of [["a folder"], ["neither a file nor a folder"], ["a link to a folder", "folder"], ["a link", "pipe"], ["a link to itself", "home.yaml"]] as const) {
    const home = project();
    mkdirSync(join(home, "folder"));
    execFileSync("mkfifo", [join(home, "pipe")]);
    const file = join(home, "home.yaml");
    if (to) symlinkSync(to, file);
    else renameSync(join(home, kind === "a folder" ? "folder" : "pipe"), file);
    for (const command of ["list", "whoami"]) {
      const ran = await runPackedCli(CLI, project(), home, [command]);
      assert.equal(ran.code, 1, ran.stdout + ran.stderr);
      assert.equal(ran.stderr, `spex ${command}: ${file} is ${kind} — move ${file} aside, then retry\n`, `[cli-13] ${kind}: the obstacle and the repair, no runtime text`);
    }
  }
});

test("cli-18: a project below its work tree's top names what blocks the Git folder above it and restores the inputs", async (t) => {
  const prepared = project();
  mkdirSync(join(prepared, "below"));
  mkdirSync(join(prepared, ".git/info"), { recursive: true });
  writeFileSync(join(prepared, ".git/HEAD"), "ref: refs/heads/main\n");
  writeFileSync(join(prepared, "below/spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  await ok(join(prepared, "below"), "add", "demo/tool");
  for (const [kind, line] of [
    ["file", "cannot write ../.git/info/exclude because ../.git/info is a file — move ../.git/info aside"],
    ["link to a file", "cannot write ../.git/info/exclude because ../.git/info links to a file — point ../.git/info to a folder or move it aside"],
    ["link to itself", "cannot write ../.git/info/exclude because ../.git/info is a broken link — repair ../.git/info or move it aside"],
    ["broken link", "cannot write ../.git/info because ../.git/info is a broken link — repair ../.git/info or move it aside"],
    ["folder at the file", "../.git/info/exclude is a folder — move ../.git/info/exclude aside"],
  ] as const) {
    await t.test(kind, { skip: kind.includes("link") && process.platform === "win32" }, async () => {
      const top = project();
      cpSync(prepared, top, { recursive: true });
      const dir = join(top, "below");
      const info = join(top, ".git/info");
      rmSync(info, { recursive: true });
      if (kind === "file") writeFileSync(info, "keep me\n");
      else if (kind === "folder at the file") mkdirSync(join(info, "exclude"), { recursive: true });
      else symlinkSync(kind === "link to a file" ? "HEAD" : kind === "link to itself" ? "info" : "missing", info);
      const before = snapshot(top);
      for (const args of [["add", "demo/other"], ["remove", "demo/tool"], ["install"]]) {
        // With nothing left to place, a missing file is no obstacle.
        if (kind === "broken link" && args[0] === "remove") continue;
        const ran = await spex(dir, ...args);
        assert.equal(ran.stderr, `spex ${args[0]}: ${line}, then retry\n`, `[cli-13] ${args.join(" ")}`);
        for (const name of ["below/spex.yaml", "below/spex.lock", ".git/info"]) assert.equal(snapshot(top)[name], before[name], `[cli-2] [cli-3] ${args.join(" ")}: ${name} as it was`);
      }
    });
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
      // Placement writes to the real path, which on Windows can differ
      // from the working folder's short (8.3) form; match the ending.
      if (/[\\\\/]\\.claude[\\\\/]skills$/.test(path.resolve(file))) {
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
    assert.equal(ran.stderr, `spex add: cannot write .claude/skills because .claude is a file, ${edit} changed meanwhile — review spex.yaml and spex.lock, move .claude aside, then retry\n`,
      "[cli-13] the blocker in the CLI's words, the repair naming it");
    assert.equal(readFileSync(join(dir, edit), "utf8"), "concurrent edit", "[cli-2] preserve the other writer's bytes");
    assert.equal(existsSync(join(dir, edit === "spex.yaml" ? "spex.lock" : "spex.yaml")), false, "[cli-2] undo this add's other input");
    assert.equal(readFileSync(join(dir, ".claude"), "utf8"), "keep me\n");
  }
});

test("cli-18: a file another process is changing ends an add that restores the request", async () => {
  const dir = project();
  writeFileSync(join(dir, "spex.yaml"), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  const sidecar = join(dir, "spex.lock.lock");
  writeFileSync(sidecar, JSON.stringify({ host: hostname(), pid: process.pid, createdAt: new Date().toISOString() }));
  const before = snapshot(dir);
  const busy = await spex(dir, "add", "demo/tool");
  assert.equal(busy.code, 1);
  assert.equal(busy.stderr, "spex add: spex.lock is busy — wait for the other writer to finish, then retry\n", "[cli-13] one line names the file");
  assert.deepEqual(snapshot(dir), before, "[cli-2] the request is restored and no other file changes");
  rmSync(sidecar);
  await ok(dir, "add", "demo/tool");
  assert.equal(existsSync(sidecar), false);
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
    if (target === "spex.lock") assert.match(ran.stderr, /close programs using spex\.lock and check write access, then retry/);
    if (edit) assert.ok(ran.stderr.includes(`${edit} changed meanwhile`), ran.stderr);
    for (const file of ["spex.yaml", "spex.lock"]) {
      if (file === edit) assert.equal(readFileSync(join(dir, file), "utf8"), "concurrent edit", "[cli-2] preserve the other writer's bytes");
      else assert.equal(existsSync(join(dir, file)), false, "[cli-2] undo only this add's creation");
    }
  }
});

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
        const child = require("node:child_process").spawnSync(process.execPath, [process.argv[1], "install"], { encoding: "utf8", timeout: 60000 });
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

  // An environment installed at demo/tool 1.1.0, this file's own release.
  await publish("demo/tool", "1.1.0", ["skills/tool"], skillFiles("tool", "1.1.0"));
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
  assert.ok(fileCredentialStore(signedIn, registry.url).replace(null, { access: other, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${other}` }));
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

  // A sign-in an earlier version stored for a Space grants no package
  // access, even at the same origin.
  const legacy = workingFolder(join(SCRATCH, "causes-legacy"));
  writeFileSync(join(legacy, "spex.yaml"), `format: 2\nspace: ${registry.url}\nregistry: ${registry.url}\npackages: {}\n`);
  const spaceOnly = join(SCRATCH, "space-only-home");
  mkdirSync(spaceOnly, { recursive: true });
  copyFileSync(join(HOME, "home.yaml"), join(spaceOnly, "home.yaml"));
  const spaceGrant = { access: other, accessExpiresAt: Date.now() + 86_400_000, refresh: `refresh-${other}` };
  storeSpaceSignIn(spaceOnly, registry.url, spaceGrant);
  await refusedWith(spaceOnly, legacy, ["add", "secret/tool"], `secret/tool: not at ${REGISTRY}, or private — spex login, then retry`, "Space-only sign-in leaves the registry signed out");
  assert.deepEqual(spaceSignIn(spaceOnly, registry.url), spaceGrant);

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
