// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { stringify } from "yaml";

import { readReleaseFolder, FormatError, gunzip, packFiles, readTar } from "./index.js";
import { captureFolderSync } from "./capture.js";
import { validateRelease } from "./release.js";

const scratches: string[] = [];
after(() => { for (const dir of scratches) rmSync(dir, { recursive: true, force: true }); });

const manifest = { format: 3, org: "acme", name: "kit", version: "1.2.3", main: ["skills/help"] };
const skill = "---\nname: help\ndescription: Help with a task\nmetadata:\n  version: 2.1.0\n  custom: native\n---\n# Help\n";
const spec = `# kit: Toolkit

## Intent

Describe the toolkit.

## External Behavior

### kit-1

When invoked, the toolkit shall explain the task.

## Verification

### kit-2

When an integration suite invokes the toolkit, it shall verify the explanation [[kit-1](#kit-1)].
`;

function put(dir: string, path: string, text: string): void {
  const file = join(dir, ...path.split("/"));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function fixture(fields: Record<string, unknown> = {}, files: Record<string, string> = { "skills/help/SKILL.md": skill }): string {
  // The scratch basename deliberately differs from the package name.
  const dir = mkdtempSync(join(tmpdir(), "spex-release-folder-"));
  scratches.push(dir);
  put(dir, "meta.yaml", stringify({ ...manifest, ...fields }));
  for (const [path, text] of Object.entries(files)) put(dir, path, text);
  return dir;
}

async function refused(dir: string, location: string, cause: RegExp, expectedName = "acme/kit"): Promise<void> {
  await assert.rejects(readReleaseFolder(dir, expectedName), (error: unknown) => {
    assert.ok(error instanceof FormatError, String(error));
    assert.ok(error.issues.some((issue) => {
      const diagnostic = `${issue.path ?? ""}: ${issue.message}`;
      return diagnostic.includes(location) && cause.test(issue.message);
    }), `expected ${location} and ${cause}: ${error.message}`);
    return true;
  });
}

test("environments-19: tool-only releases keep native metadata and ignore manifest extensions", async () => {
  const dir = fixture();
  const first = await readReleaseFolder(dir, "acme/kit");
  assert.deepEqual(first.manifest, { ...manifest, dependencies: {} });
  assert.deepEqual(first.files.map((file) => file.path), ["meta.yaml", "skills/help/SKILL.md"]);
  assert.equal(readFileSync(join(dir, "skills/help/SKILL.md"), "utf8"), skill);

  put(dir, "meta.yaml", stringify({ ...manifest, "x-engine": { private: true }, "x-note": "ignored" }));
  const extended = await readReleaseFolder(dir, "acme/kit");
  assert.deepEqual(extended.manifest, first.manifest);
  assert.deepEqual(extended.files.filter((file) => file.path !== "meta.yaml"), first.files.filter((file) => file.path !== "meta.yaml"));
  assert.deepEqual(extended.files.map((file) => file.path), first.files.map((file) => file.path));
});

test("environments-19: check UTF-8 in the manifest bytes, including comments", async () => {
  const description = "A literal \uFFFD is valid text";
  const dir = fixture({ description });
  assert.equal((await readReleaseFolder(dir)).manifest.description, description);
  writeFileSync(join(dir, "meta.yaml"), "# café\n", { flag: "a", encoding: "latin1" });
  await refused(dir, "meta.yaml", /UTF-8/);
});

test("environments-19: all native kinds, translated spec and private supporting entries coexist", async () => {
  const files = {
    "README.md": "# Kit\n", "LICENSE": "Apache-2.0\n",
    "spec/kit.md": spec, "spec/kit.zh-Hans.md": spec
      .replace("## Intent", "## 意图").replace("## External Behavior", "## 外部行为").replace("## Verification", "## 验证"),
    "skills/help/SKILL.md": skill,
    "skills/help/i18n/zh-CN/SKILL.md": "---\nname: help\ndescription: Native translation\n---\n",
    "skills/support/SKILL.md": "---\nname: support\ndescription: Internal helper\n---\n",
    "playbooks/ship/ship.md": "# Ship source\n",
    "playbooks/ship/ship.registry.mjs": "throw new Error('release code must not run');\n",
    "applets/help/index.html": "<!doctype html><title>Help</title>\n",
    "applets/help/vendor/runtime.js": "export {};\n",
    "skills/help/vendor/runtime.js": "export {};\n",
  };
  files["spec/kit.md"] += "\n[[peer-1](spex:acme/peer#peer-1)] [[meta-1](../meta.md#meta-1)]\n";
  const main = ["spec", "skills/help", "playbooks/ship", "applets/help"];
  const release = await readReleaseFolder(fixture({ language: "en", main }, files), "acme/kit");
  assert.deepEqual(release.manifest.main, main);
  assert.deepEqual(release.files.map((file) => file.path).sort(), ["meta.yaml", ...Object.keys(files)].sort());
  assert.ok(!release.manifest.main.includes("skills/support"));
});

test("environments-19: playbooks need only a matching source or one recognized module", async (t) => {
  for (const path of ["ship.md", "ship.playbook/ship.registry.js", "ship.playbook/ship.registry.mjs", "ship.registry.mjs", "ship.registry.js"]) {
    await t.test(path, async () => {
      const file = `playbooks/ship/${path}`;
      const release = await readReleaseFolder(fixture({ main: ["playbooks/ship"] }, { [file]: "throw new Error('do not execute');\n" }));
      assert.deepEqual(release.files.map((entry) => entry.path), ["meta.yaml", file]);
    });
  }
});

test("environments-19: playbook capture omits compiler output and preserves editable and unrelated companions", async () => {
  const root = "playbooks/ship/";
  const kept = [
    "ship.md", "ship.ts", "ship.registry.ts", "ship.registry.mjs",
    "ship.playbook/ship.fsm.ts", "ship.playbook/ship.playbook.ts",
    "ship.playbook/ship.gears.md", "ship.playbook/ship.gears.raw.md", "ship.playbook/ship.gears.opt1.md",
    "ship.playbook/custom.test.ts", "ship.playbook/other.prompt-contract.test.ts",
    "other.fsm.bundle.mjs", "support/ship.fsm.bundle.mjs", "support/ship.prompt-contract.test.ts",
  ].map((path) => root + path);
  const omitted = [
    ".slc/builds/1/source.md", "ship.playbook/.slc/latest", "ship.playbook/.slc-verify/verify.js",
    "ship.fsm.bundle.mjs", ...["fsm.coverage", "fsm.introspect", "gears-fsm", "prompt-contract"].map((check) => `ship.playbook/ship.${check}.test.ts`),
  ].map((path) => root + path);
  kept.push("skills/help/SKILL.md", "skills/help/ship.fsm.bundle.mjs", "skills/help/ship.playbook/ship.prompt-contract.test.ts", "applets/view/index.html", "applets/view/ship.fsm.bundle.mjs");
  const files = Object.fromEntries([...kept, ...omitted].map((path) => [path, path.endsWith("SKILL.md") ? skill : "fixture bytes\n"]));
  const dir = fixture({ main: ["playbooks/ship"] }, files);
  const release = await readReleaseFolder(dir);
  assert.deepEqual(release.files.map((file) => file.path).sort(), ["meta.yaml", ...kept].sort());
  for (const path of omitted) assert.equal(readFileSync(join(dir, path), "utf8"), "fixture bytes\n");
});

test("environments-19: playbook capture omits the compiler's records of its machine and keeps every other file of those names", async () => {
  // As the playbook engine writes its environment manifest, and with
  // what the compiler's build record holds of the machine.
  const engine = `${JSON.stringify({ private: true, type: "module", sublangArtifactEnvironment: 1, sublangRuntimeRoots: { playbook: "/home/ada/app/node_modules/@sublang/playbook", xstate: "/home/ada/app/node_modules/xstate" } }, null, 2)}\n`;
  const build = `${JSON.stringify({ schema: "sublang.slc.build.v1", runtime: { playbook: { root: "/home/ada/app/node_modules/@sublang/playbook" } }, inputs: [{ path: "/home/ada/kit/playbooks/ship/ship.md" }] })}\n`;
  const root = "playbooks/ship/";
  const omitted = {
    [`${root}ship.playbook/package.json`]: engine, [`${root}ship.playbook/build-manifest.json`]: build,
    // Either record as an interrupted write left it, whole or cut short.
    [`${root}ship.playbook/package.json.6f1c2a34-0000-4000-8000-000000000001.tmp`]: engine.slice(0, 120),
    [`${root}ship.playbook/build-manifest.json.6f1c2a34-0000-4000-8000-000000000002.tmp`]: build,
    [`${root}ship.playbook/package.json.x.tmp`]: engine,
  };
  const kept = {
    [`${root}ship.md`]: "# Ship\n",
    // The same names anywhere but directly in the playbook's own artifact folder.
    [`${root}package.json`]: engine, [`${root}build-manifest.json`]: build,
    [`${root}other.playbook/package.json`]: engine, [`${root}other.playbook/build-manifest.json`]: build,
    [`${root}ship.playbook/support/package.json`]: engine, [`${root}ship.playbook/support/build-manifest.json`]: build,
    [`${root}ship.playbook/package.json.md`]: engine, [`${root}ship.playbook/notes.tmp`]: build, [`${root}package.json.1.tmp`]: engine,
    [`${root}ship.playbook/package.json.tmp`]: "{}\n", [`${root}ship.playbook/build-manifest.json.tmp`]: "{}\n",
    [`${root}ship.playbook/package.json..tmp`]: "{}\n",
    "skills/help/SKILL.md": skill, "skills/help/help.playbook/package.json": engine, "skills/help/help.playbook/build-manifest.json": build,
  };
  const dir = fixture({ main: ["playbooks/ship"] }, { ...kept, ...omitted });
  const release = await readReleaseFolder(dir);
  assert.deepEqual(release.files.map((file) => file.path).sort(), ["meta.yaml", ...Object.keys(kept)].sort());
  assert.deepEqual(captureFolderSync(dir, 3).files.map((file) => file.path), release.files.map((file) => file.path), "the synchronous reader omits the same files");
  for (const [path, text] of Object.entries(omitted)) assert.equal(readFileSync(join(dir, path), "utf8"), text, "the author's folder is left as it is");

  // The engine's mark omits the file whatever its value.
  for (const marked of ['{"sublangArtifactEnvironment":2,"sublangRuntimeRoots":{"playbook":"/home/ada/engine"}}', '{"sublangArtifactEnvironment":"1"}', '{"sublangArtifactEnvironment":null}']) {
    const path = `${root}ship.playbook/package.json`;
    const later = fixture({ main: ["playbooks/ship"] }, { [`${root}ship.md`]: "# Ship\n", [path]: marked });
    assert.deepEqual((await readReleaseFolder(later)).files.map((file) => file.path), ["meta.yaml", `${root}ship.md`], `omitted: ${marked}`);
    assert.deepEqual(captureFolderSync(later, 3).files.map((file) => file.path), ["meta.yaml", `${root}ship.md`], `omitted by the synchronous reader: ${marked}`);
  }

  // A `package.json` there without the engine's mark is the author's.
  for (const own of [
    '{ "type": "module" }\n', '{"sublangRuntimeRoots":{}}',
    '[{"sublangArtifactEnvironment":1}]', '{"nested":{"sublangArtifactEnvironment":1}}', "null", '{"sublangArtifactEnvironment":1', "",
  ]) {
    const path = `${root}ship.playbook/package.json`;
    const authored = await readReleaseFolder(fixture({ main: ["playbooks/ship"] }, { [`${root}ship.md`]: "# Ship\n", [path]: own }));
    assert.deepEqual(authored.files.map((file) => file.path), ["meta.yaml", `${root}ship.md`, path], `kept: ${own}`);
  }
});

test("environments-19: folder capture skips real engine directories and regular worktree metadata", async () => {
  const dir = fixture({}, {
    "skills/help/SKILL.md": skill,
    ".git": "gitdir: elsewhere\n", ".DS_Store": "desktop metadata",
    "skills/help/.git/config": "nested repository\n",
    "skills/help/node_modules/engine/index.js": "engine dependency\n",
    "applets/view/node_modules/runtime/index.js": "bundled dependency under excluded directory\n",
    "skills/help/vendor/runtime.js": "kept skill dependency\n",
    "applets/view/index.html": "<!doctype html>\n", "applets/view/vendor/runtime.js": "kept applet dependency\n",
  });
  assert.deepEqual((await readReleaseFolder(dir)).files.map((file) => file.path).sort(), [
    "meta.yaml", "skills/help/SKILL.md", "skills/help/vendor/runtime.js", "applets/view/index.html", "applets/view/vendor/runtime.js",
  ].sort());
});

test("environments-19: release manifest refusals identify the offending field", async (t) => {
  await t.test("missing manifest", async () => {
    const dir = fixture();
    rmSync(join(dir, "meta.yaml"));
    await refused(dir, "meta.yaml", /missing/i);
  });
  await t.test("numeric version keeps its YAML spelling", async () => {
    const dir = fixture();
    put(dir, "meta.yaml", stringify(manifest).replace("version: 1.2.3", "version: 1.0"));
    await refused(dir, "meta.yaml", /version 1\.0 is a number.*full version.*1\.0\.0/i);
  });
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ["format", { format: undefined }, /missing format.*add format: 3/i],
    ["format", { format: null }, /format has no value.*write format: 3/i],
    ["format", { format: "3" }, /format must be a number.*format: 3 without quotes/i],
    ["format", { format: 1 }, /format 1 is unsupported.*format 3 release/i],
    ["format", { format: 2 }, /requires spex migrate/i],
    ["format", { format: 4 }, /format 4 is from a newer Spex.*update Spex/i],
    ["surprise", { surprise: true }, /unknown|unexpected|field/i],
    ["name", { name: "other" }, /differs from acme\/kit/i],
    ["language", { language: "en" }, /spec|original/i],
    ["org", { org: "A bad org" }, /kebab-case/i],
    ["version", { version: undefined }, /missing version.*full version.*1\.0\.0/i],
    ["version", { version: "1.0" }, /version "1\.0" is incomplete.*full version.*1\.0\.0/i],
    ["description", { description: " " }, /nonempty/i],
    ["license", { license: "" }, /nonempty/i],
    ["repository", { repository: "not a url" }, /URL/],
    ["dependencies", { dependencies: [] }, /mapping/],
    ["acme/tools", { dependencies: { "acme/tools": "*" } }, /requirement/i],
    ["acme/base", { dependencies: { "acme/base": { version: "^0.1.0", mode: "include" } } }, /dependency acme\/base uses the retired mode field \(write acme\/base: \^0\.1\.0 instead\)/],
    ["acme/base", { dependencies: { "acme/base": { mode: "include" } } }, /retired mode field .*such as acme\/base: \^1\.2\.3/],
    ["main", { main: undefined }, /nonempty list/i],
    ["main", { main: [] }, /empty|nonempty|at least/i],
    ["main", { main: "skills/help" }, /list|array/i],
    ["main", { main: ["skills/help", "skills/help"] }, /duplicat|distinct|repeat/i],
    ["main", { main: ["skills/absent"] }, /is absent/i],
    ["main", { main: ["help"] }, /path|entry|spec|skills/i],
    ["main", { main: ["spec/kit.md"] }, /invalid main entry path "spec\/kit\.md" \(expected spec, skills\/<id>, playbooks\/<id> or applets\/<id>\)/],
    ["main", { main: ["../skills/help"] }, /path|entry|portable|invalid/i],
  ];
  for (const [field, fields, cause] of cases) await t.test(JSON.stringify(fields), () => refused(fixture(fields), field, cause));
});

test("environments-19: report independent invalid fields and paths together", async () => {
  const dir = fixture({ main: [], unusual: true }, { "loose.txt": "stray", "skills/help/notes": "missing entry" });
  await assert.rejects(readReleaseFolder(dir), (error: unknown) => {
    assert.ok(error instanceof FormatError);
    for (const cause of ["unusual", "main", "loose.txt", "skills/help/SKILL.md"]) assert.ok(error.message.includes(cause));
    return true;
  });
});

test("environments-19: malformed layouts and native identities are refused by cause", async (t) => {
  const cases: [string, Record<string, string>, string, RegExp][] = [
    ["stray file", { "notes.txt": "stray" }, "notes.txt", /layout|unexpected|outside|unknown|root/i],
    ["legacy folder", { "skills/en/help/SKILL.md": skill }, "skills/en", /missing SKILL\.md/i],
    ["missing skill entry", { "skills/support/notes.md": "notes" }, "skills/support", /SKILL\.md|missing/i],
    ["mismatched skill name", { "skills/help/SKILL.md": skill.replace("name: help", "name: other") }, "skills/help/SKILL.md", /name differs/i],
    ["shared native id", { "playbooks/help/help.md": "# Help\n" }, "help", /shar|colli|both|skill.*playbook|playbook.*skill/i],
    ["unrecognized module", { "playbooks/ship/other.registry.js": "export {};\n" }, "playbooks/ship", /source|module|ship\.md|registry/i],
    ["suffixed module", { "playbooks/ship/ship.zh.registry.mjs": "export {};\n" }, "playbooks/ship", /source|module|ship\.md|registry/i],
    ["missing applet entry", { "applets/view/nested/index.html": "<!doctype html>" }, "view", /index\.html|entry/i],
    ["invalid native id", { "playbooks/Bad_Name/Bad_Name.md": "# Invalid\n" }, "Bad_Name", /invalid Agent Skills name/i],
  ];
  for (const [label, files, path, cause] of cases) await t.test(label, () => refused(fixture({}, { "skills/help/SKILL.md": skill, ...files }), path, cause));
});

test("environments-19: spec identity, sections and translation item ids are validated", async (t) => {
  const cases: [string, Record<string, unknown>, Record<string, string>, string, RegExp][] = [
    ["wrong basename", {}, { "spec/other.md": spec }, "spec/other.md", /outside the release layout/i],
    ["orphan translation", {}, { "spec/kit.fr.md": spec }, "spec/kit.fr.md", /missing original/i],
    ["different item ids", {}, { "spec/kit.md": spec, "spec/kit.fr.md": spec.replaceAll("kit-2", "kit-3") }, "spec/kit.fr.md", /missing kit-2.*extra kit-3/i],
    ["malformed language", {}, { "spec/kit.md": spec, "spec/kit.zh_CN.md": spec }, "spec/kit.zh_CN.md", /zh_CN is not a BCP 47 tag.*use zh-CN/i],
    ["correction already in use", {}, { "spec/kit.md": spec, "spec/kit.zh_CN.md": spec, "spec/kit.ZH-cn.md": spec }, "spec/kit.zh_CN.md", /choose a valid tag distinct/i],
    ["same language", { language: "en" }, { "spec/kit.md": spec, "spec/kit.en.md": spec }, "spec/kit.en.md", /original.*language: en\b/i],
    ["same language ignoring case", { language: "en-US" }, { "spec/kit.md": spec, "spec/kit.EN-us.md": spec }, "spec/kit.EN-us.md", /original.*language: en-US\b/i],
    ["missing section", {}, { "spec/kit.md": spec.replace("## Verification", "## Checks") }, "spec/kit.md", /section|Verification/i],
    ["duplicate item", {}, { "spec/kit.md": spec.replaceAll("kit-2", "kit-1") }, "spec/kit.md", /item|duplicat|repeat/i],
    ["relative peer citation", {}, { "spec/kit.md": spec + "\n[[peer-1](peer.md#peer-1)]" }, "spec/kit.md", /citation/i],
    ["wrong item prefix", {}, { "spec/kit.md": spec.replaceAll("kit-", "other-") }, "spec/kit.md", /item|prefix|must start|expected/i],
  ];
  for (const [label, fields, files, path, cause] of cases) await t.test(label, () => refused(fixture(fields, { "skills/help/SKILL.md": skill, ...files }), path, cause));
  await t.test("duplicate tag", async (child) => {
    const dir = fixture({}, { "skills/help/SKILL.md": skill, "spec/kit.md": spec, "spec/kit.en-US.md": spec });
    try { writeFileSync(join(dir, "spec/kit.EN-us.md"), spec, { flag: "wx" }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") { child.skip("filesystem folds these filenames"); return; }
      throw error;
    }
    await refused(dir, "spec/kit.", /duplicate language tag/i);
  });
  await t.test("duplicate tag in an inventory on every host", () => {
    const files = new Map(Object.entries({
      "meta.yaml": stringify(manifest), "skills/help/SKILL.md": skill,
      "spec/kit.md": spec, "spec/kit.en-US.md": spec, "spec/kit.EN-us.md": spec,
    }).map(([path, text]) => [path, Buffer.from(text)]));
    assert.throws(() => validateRelease(files), (error: unknown) => {
      assert.ok(error instanceof FormatError);
      assert.ok(error.issues.some((issue) => issue.path === "spec/kit.EN-us.md"
        && /duplicate/i.test(issue.message) && issue.message.includes("spec/kit.en-US.md")), error.message);
      assert.ok(error.issues.some((issue) => /colli|unique/i.test(issue.message)), error.message);
      return true;
    });
  });
});

test("environments-19: ordinary reads retain localized translations and dangling same-file citations", async (t) => {
  for (const [label, original, translated] of [
    ["French sections", spec, spec.replace("## Intent", "## Intention").replace("## Verification", "## Vérification")],
    ["localized title", spec, spec.replace("# kit:", "# trousse:")],
    ["missing translated section", spec, spec.replace("## Verification", "")],
    ["missing original item", spec + "\n[[kit-9](#kit-9)]\n\n```\n### kit-9\n```\n", spec],
    ["missing translated item", spec, spec + "\n[[kit-9](#kit-9)]"],
    ["self address", spec + "\n[[kit-9](spex:acme/kit#kit-9)]", spec],
    ["section link", spec + "\n[[verification](#verification)]", spec],
    ["capitalized section label", spec + "\n[[Verification](#verification)]", spec],
  ]) await t.test(label, async () => {
    const files = { "spec/kit.md": original, "spec/kit.fr.md": translated };
    const dir = fixture({ main: ["spec"] }, files);
    assert.deepEqual((await readReleaseFolder(dir)).manifest.main, ["spec"]);
    for (const [path, text] of Object.entries(files)) assert.equal(readFileSync(join(dir, path), "utf8"), text);
  });
});

test("environments-19: immutable inventories retain excluded files and reject folded paths on every host", () => {
  // A tar archive can represent both spellings even on a case-insensitive volume.
  const inventory = (...paths: string[]) => {
    const files = { "meta.yaml": stringify(manifest), "skills/help/SKILL.md": skill,
      ...Object.fromEntries(paths.map((path) => [path, "content"])) };
    const archive = packFiles("kit", Object.entries(files).map(([path, text]) =>
      ({ path, executable: false, data: Buffer.from(text) })));
    return new Map(readTar(gunzip(archive)).map((entry) => [entry.path.slice("kit/".length), Buffer.from(entry.data)]));
  };
  const captured = inventory("skills/help/node_modules/kit/tool.js", "skills/help/.DS_Store");
  assert.deepEqual(validateRelease(captured).main, manifest.main);
  assert.throws(() => validateRelease(inventory("skills/help/node_modules/CON.txt")), /portable|device/i);
  for (const [a, b] of [["Readme", "README"], ["A/one", "a/two"], ["caf\u00e9/one", "cafe\u0301/two"]]) {
    assert.throws(() => validateRelease(inventory(`skills/help/${a}`, `skills/help/${b}`)), /colli|unique/i);
  }
});

test("environments-19: portable-path collisions are rejected on filesystems that can represent them", async (t) => {
  for (const [first, second] of [["Readme.txt", "README.txt"], ["caf\u00e9.txt", "cafe\u0301.txt"]]) {
    await t.test(`${first} / ${second}`, async (child) => {
      const dir = fixture();
      put(dir, `skills/help/${first}`, "one\n");
      try { writeFileSync(join(dir, "skills/help", second), "two\n", { flag: "wx" }); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") { child.skip("filesystem folds these filenames"); return; }
        throw error;
      }
      await refused(dir, "skills/help/", /colli|unique|NFC|fold/i);
    });
  }
  await t.test("reserved device name", { skip: process.platform === "win32" ? "filesystem reserves device filenames" : false }, async () => {
    await refused(fixture({}, { "skills/help/SKILL.md": skill, "skills/help/CON.txt": "device name\n" }), "CON.txt", /portable|device|reserved/i);
  });
});

test("environments-19: links are rejected even at skipped names, while skipped directories hide engine links", async (t) => {
  const target = fixture();
  for (const path of ["skills/help/link", "node_modules", "skills/help/.git", ".DS_Store", "playbooks/ship/.slc"]) {
    await t.test(path, async (child) => {
      const dir = fixture({}, { "skills/help/SKILL.md": skill, "playbooks/ship/ship.md": "# Ship\n" });
      const link = join(dir, path);
      mkdirSync(dirname(link), { recursive: true });
      try { symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir"); }
      catch (error) {
        if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) { child.skip("symlink creation unavailable"); return; }
        throw error;
      }
      await refused(dir, path, /link|symbolic/i);
    });
  }
  await t.test("engine link inside real node_modules", async (child) => {
    const dir = fixture();
    mkdirSync(join(dir, "skills/help/node_modules"), { recursive: true });
    try { symlinkSync(target, join(dir, "skills/help/node_modules/engine"), process.platform === "win32" ? "junction" : "dir"); }
    catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) { child.skip("symlink creation unavailable"); return; }
      throw error;
    }
    assert.deepEqual((await readReleaseFolder(dir)).files.map((file) => file.path), ["meta.yaml", "skills/help/SKILL.md"]);
  });
});

test("environments-19: a special file at an excluded name is refused before reading it", { skip: process.platform === "win32" ? "FIFOs are unavailable on Windows" : false }, async () => {
  const dir = fixture();
  execFileSync("mkfifo", [join(dir, ".DS_Store")]);
  await refused(dir, ".DS_Store", /special|regular|file|unsupported/i);
});
