// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Offline format 2 conversion through real folders (environments-79/85).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { after, test } from "node:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { FormatError, migrateRelease, readReleaseFolder } from "./index.js";

const scratches: string[] = [];
const scratch = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "spex-migrate-"));
  scratches.push(dir);
  return dir;
};
after(() => {
  for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

type Files = Record<string, string | Buffer>;
type Artifact = { kind: string; language?: string; from?: string; requires?: string[]; "generated-by"?: { agent: string; model: string } };
type Legacy = Record<string, unknown> & { artifacts: Record<string, Artifact> };
const skill = (id: string): string => `---\nname: ${id}\ndescription: Help with ${id}\nmetadata:\n  version: 1.2.3\n---\n\nUse ${id}.\n`;
const spec = (language = "en"): string => `# kit: Kit\n\n## Intent\n\nA ${language} kit.\n\n## External Behavior\n\n### kit-1\n\nThe kit shall report its result.\n\n## Verification\n\n### kit-2\n\nWhen run, the suite shall verify the result [[kit-1](#kit-1)].\n`;
function manifest(): Legacy {
  return {
    format: 2, org: "acme", name: "kit", version: "1.2.3-beta.1+original",
    description: "A migration fixture", license: "Apache-2.0", repository: "https://example.invalid/acme/kit",
    dependencies: { "absent/dependency": "^1.0.0" }, "x-review": { author: "fixture", retained: true },
    artifacts: {
      kit: { kind: "spec", language: "en" }, help: { kind: "skill", language: "en" },
      ship: { kind: "playbook", language: "en", requires: ["review"], "generated-by": { agent: "fixture", model: "fixture" } },
      review: { kind: "playbook", language: "en", requires: ["ship"] }, viewer: { kind: "applet" },
    },
  };
}
function allFiles(): Files {
  return {
    "README.md": "# Kit\n", LICENSE: "Fixture license\n",
    "specs/en/kit.md": spec(), "specs/zh-Hans/kit.md": spec("zh-Hans"),
    "skills/en/help/SKILL.md": skill("help"), "skills/en/help/scripts/run.sh": "#!/bin/sh\nprintf 'help\\n'\n",
    "skills/en/help/assets/data.bin": Buffer.from([0, 255, 13, 10, 128]),
    "playbooks/en/ship/ship.md": "# Ship\n\nRead skills/en/help/SKILL.md before shipping.\n",
    "playbooks/en/ship/ship.registry.mjs": "throw new Error('migration must never load release code');\n",
    "playbooks/en/review/review.md": "# Review\n", "applets/viewer/index.html": "<!doctype html><title>Kit</title>\n",
  };
}
function put(root: string, files: Files): void {
  for (const [path, data] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  }
}
function fixture(metadata: Legacy = manifest(), files: Files = allFiles()): { root: string; source: string; destination: string } {
  const root = scratch();
  const source = join(root, "source");
  put(source, { ...files, "meta.yaml": stringifyYaml(metadata) });
  put(root, { "spex.yaml": "format: 1\npackages: {}\n", "spex.lock": "unchanged lock\n", ".spex/packages/installed.txt": "unchanged installation\n" });
  return { root, source, destination: join(root, "converted") };
}

/** Snapshot ordinary files, modes and links without following any link. */
function snapshot(root: string, exclude: string[] = []): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const visit = (relative: string): void => {
    for (const name of readdirSync(join(root, relative)).sort()) {
      const path = relative ? `${relative}/${name}` : name;
      if (exclude.includes(path)) continue;
      const at = join(root, path);
      const info = lstatSync(at);
      if (info.isSymbolicLink()) result[path] = { link: readlinkSync(at) };
      else if (info.isDirectory()) { result[path] = "directory"; visit(path); }
      else if (info.isFile()) result[path] = { bytes: readFileSync(at).toString("base64"), executable: process.platform !== "win32" && Boolean(info.mode & 0o100) };
      else result[path] = "special";
    }
  };
  visit("");
  return result;
}
function convertedPath(path: string): string {
  if (path === "specs/en/kit.md") return "spec/kit.md";
  if (path.startsWith("specs/")) return `spec/kit.${path.split("/")[1]}.md`;
  return path.replace(/^(skills|playbooks)\/[^/]+\//, "$1/");
}

test("environments-85: migration preserves localized translations and dangling item citations", async () => {
  for (const [label, original, translated] of [
    ["French headings", spec(), spec("fr").replace("## Intent", "## Intention").replace("## Verification", "## Vérification")],
    ["localized title", spec(), spec("fr").replace("# kit:", "# trousse:")],
    ["missing translated section", spec(), spec("fr").replace("## Verification", "")],
    ["missing original item", spec() + "\n[[kit-9](#kit-9)]", spec("fr")],
    ["missing translated item", spec(), spec("fr") + "\n[[kit-9](#kit-9)]"],
    ["self address", spec() + "\n[[kit-9](spex:acme/kit#kit-9)]", spec("fr")],
  ]) {
    const metadata = { ...manifest(), dependencies: {}, artifacts: { kit: { kind: "spec", language: "en" } } };
    const { root, source, destination } = fixture(metadata, { "specs/en/kit.md": original, "specs/fr/kit.md": translated });
    const before = snapshot(root);
    await migrateRelease(source, destination);
    assert.deepEqual(snapshot(root, ["converted"]), before, label);
    await readReleaseFolder(destination);
    assert.equal(readFileSync(join(destination, "spec/kit.md"), "utf8"), original, label);
    assert.equal(readFileSync(join(destination, "spec/kit.fr.md"), "utf8"), translated, label);
  }
});
async function refusal(source: string, destination: string, entries: string[]): Promise<void> {
  await assert.rejects(() => migrateRelease(source, destination), (error: unknown) => {
    assert.ok(error instanceof Error);
    for (const entry of entries) assert.ok(error.message.includes(entry), `diagnostic must name ${entry}: ${error.message}`);
    return true;
  });
}

for (const variant of ["all kinds", "cross-kind support", "provides", "from"] as const) {
  test(`environments-85: ${variant} migrates whole, computes main and preserves source and environment`, async () => {
    const metadata = manifest();
    let main = ["applets/viewer", "playbooks/review", "playbooks/ship", "skills/help", "spec"];
    if (variant === "cross-kind support") { metadata.artifacts.ship!.requires!.push("help"); main = main.filter((path) => path !== "skills/help"); }
    if (variant === "provides") { metadata.provides = ["playbook"]; main = ["playbooks/review", "playbooks/ship"]; }
    if (variant === "from") { metadata.artifacts.ship!.from = "review"; main = main.filter((path) => path !== "playbooks/review"); }
    const files = allFiles();
    const { root, source, destination } = fixture(metadata, files);
    if (process.platform !== "win32") chmodSync(join(source, "skills/en/help/scripts/run.sh"), 0o755);
    const before = snapshot(root);
    const report = await migrateRelease(source, destination);
    if (process.platform !== "win32") assert.equal(lstatSync(destination).mode & 0o777, lstatSync(source).mode & 0o777, "the completed release has ordinary directory permissions");
    assert.equal(report.name, "acme/kit");
    assert.equal(report.destination, destination);
    assert.deepEqual(report.main, main);
    assert.deepEqual(report.removed, { artifacts: metadata.artifacts, ...(metadata.provides ? { provides: metadata.provides } : {}) });
    const mappings = Object.keys({ ...files, "meta.yaml": "" }).map((from) => ({ from, to: convertedPath(from) }));
    assert.deepEqual([...report.paths].sort((a, b) => a.from.localeCompare(b.from)), mappings.sort((a, b) => a.from.localeCompare(b.from)));
    assert.match(report.warnings.join("\n"), /embed|referenc|path/i);
    assert.match(report.warnings.join("\n"), /compil/i);
    assert.match(report.warnings.join("\n"), /version/i);
    assert.match(report.warnings.join("\n"), /new|fresh/i);
    const output = await readReleaseFolder(destination, "acme/kit");
    assert.deepEqual(output.manifest.main, main);
    assert.deepEqual(output.files.map((file) => file.path).sort(), mappings.map((item) => item.to).sort());
    const raw = parseYaml(readFileSync(join(destination, "meta.yaml"), "utf8")) as Record<string, unknown>;
    const { artifacts: _artifacts, provides: _provides, ...preserved } = metadata;
    assert.deepEqual(raw, { ...preserved, format: 3, main, language: "en" });
    for (const [oldPath, data] of Object.entries(files)) {
      const newPath = convertedPath(oldPath);
      assert.deepEqual(readFileSync(join(destination, newPath)), Buffer.from(data));
      if (process.platform !== "win32") assert.equal(Boolean(lstatSync(join(destination, newPath)).mode & 0o100), Boolean(lstatSync(join(source, oldPath)).mode & 0o100));
    }
    assert.equal(output.files.find((file) => file.path === "skills/help/scripts/run.sh")!.executable, process.platform !== "win32");
    assert.deepEqual(snapshot(root, ["converted"]), before, "source, environment and existing installation remain unchanged");
  });
}

test("environments-85: migration distinguishes manifest comments from literal hash characters", async () => {
  const text = stringifyYaml(manifest());
  for (const [label, yaml, count] of [
    ["leading", "# Hand-written release\n" + text, 1],
    ["inline", text.replace("format: 2", "format: 2 # original"), 1],
    ["nested", text.replace("kind: spec", "kind: spec # original"), 1],
    ["trailing", text + "# end\n", 1],
    ["scalar values", text + 'x-quoted: "value # one"\nx-block: |\n  # two\n', 0],
  ] as const) {
    const { root, source, destination } = fixture();
    writeFileSync(join(source, "meta.yaml"), yaml);
    const before = snapshot(root);
    const report = await migrateRelease(source, destination);
    assert.equal(report.warnings.filter(w => /comments in meta\.yaml.*copy/i.test(w)).length, count, label);
    const copy = parseYaml(readFileSync(join(destination, "meta.yaml"), "utf8"));
    if (label === "scalar values") {
      assert.equal(copy["x-quoted"], "value # one");
      assert.equal(copy["x-block"], "# two\n");
    }
    assert.deepEqual(snapshot(root, ["converted"]), before);
  }
});

test("environments-85: legacy empty dependencies migrate to a valid empty format 3 mapping", async () => {
  for (const dependencies of [undefined, null, {}]) {
    const metadata = manifest();
    if (dependencies === undefined) delete metadata.dependencies;
    else metadata.dependencies = dependencies;
    const { root, source, destination } = fixture(metadata);
    const before = snapshot(root);
    await migrateRelease(source, destination);
    const release = await readReleaseFolder(destination);
    assert.deepEqual(release.manifest.dependencies, {});
    const raw = parseYaml(readFileSync(join(destination, "meta.yaml"), "utf8")) as Record<string, unknown>;
    assert.deepEqual(raw.dependencies, dependencies === undefined ? undefined : {});
    assert.deepEqual(snapshot(root, ["converted"]), before);
  }
});

test("environments-85: a playbook-only release needs no artificial spec and runs no release code", async () => {
  const metadata = manifest();
  metadata.artifacts = { ship: { kind: "playbook", language: "en" } };
  const { root, source, destination } = fixture(metadata, { "playbooks/en/ship/ship.md": "# Ship\n" });
  const marker = join(root, "executed.txt");
  put(source, { "playbooks/en/ship/ship.registry.mjs": `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, 'executed');\nthrow new Error('executed');\n` });
  await migrateRelease(source, destination);
  const release = await readReleaseFolder(destination, "acme/kit");
  assert.deepEqual(release.manifest.main, ["playbooks/ship"]);
  assert.equal(release.manifest.language, undefined);
  assert.equal(existsSync(join(destination, "spec")), false);
  assert.equal(existsSync(marker), false);
});

test("environments-85: folder exclusions apply before the catalog check and keep editable compiler inputs", async (t) => {
  const { root, source, destination } = fixture();
  const base = "playbooks/en/ship/";
  const omitted: Files = {
    ".git/objects/stray": "ignored", ".DS_Store": "ignored", "skills/en/help/.git": "gitdir: elsewhere\n",
    "skills/en/help/.DS_Store": "ignored", "skills/en/help/node_modules/unused.txt": "ignored",
    [`${base}.slc/history.md`]: "ignored", [`${base}support/.slc-verify/check.js`]: "ignored",
    [`${base}ship.fsm.bundle.mjs`]: "ignored",
    [`${base}ship.playbook/build-manifest.json`]: "ignored", [`${base}ship.playbook/package.json`]: '{"type":"module","sublangArtifactEnvironment":1}\n',
    ...Object.fromEntries(["fsm.coverage", "fsm.introspect", "gears-fsm", "prompt-contract"].map((check) => [`${base}ship.playbook/ship.${check}.test.ts`, "ignored"])),
  };
  const kept: Files = {
    [`${base}ship.ts`]: "export default {};\n", [`${base}ship.playbook/ship.fsm.ts`]: "export {};\n",
    [`${base}ship.playbook/ship.gears.raw.md`]: "# Editable\n", [`${base}ship.playbook/custom.test.ts`]: "export {};\n",
    [`${base}support/ship.fsm.bundle.mjs`]: "export {};\n", [`${base}other.fsm.bundle.mjs`]: "export {};\n",
    [`${base}package.json`]: '{"type":"module","sublangArtifactEnvironment":1}\n', [`${base}support/build-manifest.json`]: "{}\n",
    "skills/en/help/vendor/kept.js": "export {};\n", "applets/viewer/vendor/kept.js": "export {};\n",
  };
  put(source, { ...omitted, ...kept });
  const target = join(root, "engine");
  put(target, { "untouched.txt": "engine target bytes" });
  try { symlinkSync(target, join(source, "skills/en/help/node_modules/engine"), process.platform === "win32" ? "junction" : "dir"); }
  catch (error) {
    if (!["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
    t.diagnostic("Directory links unavailable; ordinary directory exclusion still checked");
  }
  const before = snapshot(root);
  const report = await migrateRelease(source, destination);
  const release = await readReleaseFolder(destination);
  const expected = [...Object.keys(allFiles()), ...Object.keys(kept), "meta.yaml"].map(convertedPath).sort();
  assert.deepEqual(release.files.map((file) => file.path).sort(), expected);
  assert.deepEqual(report.paths.map((entry) => entry.from).sort(), [...Object.keys(allFiles()), ...Object.keys(kept), "meta.yaml"].sort());
  assert.deepEqual(snapshot(root, ["converted"]), before, "excluded directory contents and link targets stay intact");
});

test("environments-85: migration refuses a file or incompatible format with only the source issue", async () => {
  const { root, source, destination } = fixture();
  const file = join(source, "meta.yaml");
  put(source, { "spec/kit.md": spec() });
  for (const format of [1, 3, undefined]) {
    if (format) writeFileSync(file, `format: ${format}\n`);
    const before = snapshot(root);
    await assert.rejects(migrateRelease(format ? source : file, destination), (error: unknown) => {
      assert.ok(error instanceof FormatError);
      assert.equal(error.issues.length, 1, error.message);
      const [issue] = error.issues;
      assert.equal(issue.rule, format ? "format" : "folder");
      assert.equal(issue.path, format ? "meta.yaml" : file);
      assert.equal(issue.format, format);
      return true;
    });
    assert.deepEqual(snapshot(root), before);
  }
});

test("environments-85: manifest failures yield one FormatError diagnosis without side effects", async (t) => {
  const cases: [string, string | Buffer | undefined, string, string][] = [
    ["missing", undefined, "missing-manifest", "file is missing — add the package manifest"],
    ["empty manifest", "", "manifest", "expected a YAML mapping"],
    ["null manifest", "null\n", "manifest", "expected a YAML mapping"],
    ["scalar manifest", "hello\n", "manifest", "expected a YAML mapping"],
    ["sequence manifest", "[]\n", "manifest", "expected a YAML mapping"],
    ["binary manifest", Buffer.from([0xff]), "manifest", "expected UTF-8 YAML"],
    ["malformed YAML", "format: [\n", "yaml", "missing closing ] for [ opened at line 1, column 9"],
    ["repeated key", "format: 2\nformat: 3\n", "yaml", 'repeated key "format" at line 2, column 1'],
    ["missing format", "{}\n", "format", "missing format — add format: 2"],
    ["empty format", "format:\n", "format", "format has no value — write format: 2"],
    ["null format", "format: null\n", "format", "format has no value — write format: 2"],
    ["quoted format", 'format: "2"\n', "format", "format must be a number — write format: 2 without quotes"],
    ["format 1", "format: 1\n", "format", "migration requires format 2, found format 1"],
    ["format 3", "format: 3\n", "format", "already format 3"],
    ["newer format", "format: 4\n", "format", "format 4 is from a newer Spex — update Spex"],
    ["zero format", "format: 0\n", "format", "format 0 is unsupported — use a format 2 release"],
    ["quoted current format", 'format: "3"\n', "format", 'format "3" is unsupported — use a format 2 release'],
    ["fractional format", "format: 2.5\n", "format", "format 2.5 is unsupported — use a format 2 release"],
    ["NaN format", "format: .nan\n", "format", "format NaN is unsupported — use a format 2 release"],
    ["infinite format", "format: .inf\n", "format", "format Infinity is unsupported — use a format 2 release"],
    ["boolean format", "format: true\n", "format", "format true is unsupported — use a format 2 release"],
    ["sequence format", "format: [2]\n", "format", "format [2] is unsupported — use a format 2 release"],
    ["mapping format", "format: {value: 2}\n", "format", 'format {"value":2} is unsupported — use a format 2 release'],
  ];
  for (const [label, bytes, rule, message] of cases) {
    await t.test(label, async () => {
      const { root, source, destination } = fixture();
      if (bytes === undefined) rmSync(join(source, "meta.yaml"));
      else writeFileSync(join(source, "meta.yaml"), bytes);
      put(source, { "sources/stray.txt": "outside the legacy layout" });
      const before = snapshot(root);
      await assert.rejects(migrateRelease(source, destination), (error: unknown) => {
        assert.ok(error instanceof FormatError);
        assert.equal(error.issues.length, 1, error.message);
        assert.equal(error.issues[0]!.path, "meta.yaml");
        assert.equal(error.issues[0]!.rule, rule);
        assert.equal(error.issues[0]!.message, message);
        return true;
      });
      assert.deepEqual(snapshot(root), before);
    });
  }
});

test("environments-85: nonregular manifests retain their real cause before sibling reads", async (t) => {
  for (const kind of ["link", "directory", "special file"] as const) {
    await t.test(kind, { skip: kind === "special file" && process.platform === "win32" }, async (subtest) => {
      const { root, source, destination } = fixture();
      const file = join(source, "meta.yaml");
      rmSync(file);
      if (kind === "link") {
        const target = join(root, "target.yaml");
        writeFileSync(target, "format: 3\n");
        try { symlinkSync(target, file, "file"); }
        catch (error) {
          if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) return subtest.skip("Links unavailable");
          throw error;
        }
      } else if (kind === "directory") put(file, { "unread.txt": "not a manifest" });
      else execFileSync("mkfifo", [file]);
      const before = snapshot(root);
      const sibling = join(source, "README.md");
      const mode = lstatSync(sibling).mode & 0o777;
      if (process.platform !== "win32" && process.getuid?.() !== 0) chmodSync(sibling, 0);
      try {
        await assert.rejects(migrateRelease(source, destination), (error: unknown) => {
          assert.ok(error instanceof FormatError);
          assert.deepEqual(error.issues, [{ path: "meta.yaml", rule: "manifest-kind", message: `is a ${kind} — replace it with a regular format 2 manifest` }]);
          return true;
        });
      } finally { if (process.platform !== "win32") chmodSync(sibling, mode); }
      assert.deepEqual(snapshot(root), before);
    });
  }
});

test("environments-85: source links with or without a trailing slash give one link diagnosis", async (t) => {
  const { root, source, destination } = fixture();
  const link = join(root, "linkkit");
  try { symlinkSync(source, link, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) return t.skip("Links unavailable");
    throw error;
  }
  const before = snapshot(root);
  for (const input of [link, `${link}/`]) {
    await assert.rejects(migrateRelease(input, destination), (error: unknown) => {
      assert.ok(error instanceof FormatError);
      assert.deepEqual(error.issues, [{ path: link, rule: "link", message: "is a link — pass the real format 2 release folder" }]);
      return true;
    });
    assert.deepEqual(snapshot(root), before);
  }
  await migrateRelease(source, destination);
  assert.deepEqual(snapshot(root, ["converted"]), before, "the advised real folder succeeds without changing the link or source");
});

test("environments-85: unreadable manifests and wrong formats take priority over unreadable siblings", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, async () => {
  const { root, source, destination } = fixture();
  const file = join(source, "meta.yaml");
  const sibling = join(source, "README.md");
  writeFileSync(file, "format: 3\n");
  const before = snapshot(root);
  const manifestMode = lstatSync(file).mode & 0o777;
  const siblingMode = lstatSync(sibling).mode & 0o777;
  chmodSync(sibling, 0);
  try {
    for (const denied of [true, false]) {
      chmodSync(file, denied ? 0 : manifestMode);
      await assert.rejects(migrateRelease(source, destination), (error: unknown) => {
        assert.ok(error instanceof FormatError);
        assert.deepEqual(error.issues, [denied
          ? { path: "meta.yaml", rule: "manifest-read", message: "cannot read file — check read permissions" }
          : { path: "meta.yaml", rule: "format", format: 3, message: "already format 3" }]);
        return true;
      });
    }
  } finally { chmodSync(file, manifestMode); chmodSync(sibling, siblingMode); }
  assert.deepEqual(snapshot(root), before);
});

const invalid: { label: string; change: (metadata: Legacy, files: Files) => void; entries: string[] }[] = [
  { label: "source artifact", change: (m, f) => { m.artifacts.draft = { kind: "source", language: "en" }; f["sources/en/draft.md"] = "# Draft\n"; }, entries: ["draft"] },
  { label: "sources folder", change: (_m, f) => { f["sources/en/draft.md"] = "# Draft\n"; }, entries: ["sources"] },
  { label: "translated native folders", change: (_m, f) => { f["skills/fr/help/SKILL.md"] = skill("help"); f["playbooks/fr/ship/ship.md"] = "# Ship\n"; }, entries: ["help", "ship"] },
  { label: "unresolved sibling references", change: (m) => { m.artifacts.ship!.from = "missing-source"; m.artifacts.review!.requires = ["missing-peer"]; }, entries: ["missing-source", "missing-peer"] },
  { label: "stray and unaccounted files", change: (_m, f) => { f["notes.txt"] = "stray"; f["skills/en/extra/SKILL.md"] = skill("extra"); }, entries: ["notes.txt", "extra"] },
  { label: "missing originals", change: (_m, f) => { delete f["specs/en/kit.md"]; delete f["skills/en/help/SKILL.md"]; }, entries: ["kit", "help"] },
  { label: "empty public set", change: (m) => { m.provides = ["skill"]; m.artifacts.ship!.requires!.push("help"); }, entries: ["main"] },
  { label: "invalid skill output", change: (_m, f) => { f["skills/en/help/SKILL.md"] = skill("wrong-name"); }, entries: ["help"] },
  { label: "invalid format 3 playbook output", change: (_m, f) => { delete f["playbooks/en/review/review.md"]; f["playbooks/en/review/readme.md"] = "notes"; }, entries: ["review"] },
  { label: "missing applet entry", change: (_m, f) => { delete f["applets/viewer/index.html"]; f["applets/viewer/other.html"] = "other"; }, entries: ["viewer"] },
  { label: "nonportable path", change: (_m, f) => { f["skills/en/help/invalid\u007f.txt"] = "invalid"; }, entries: ["invalid\u007f.txt"] },
  { label: "invalid source format", change: (m) => { m.format = 3; }, entries: ["format"] },
  { label: "invalid manifest and unrelated stray files", change: (m, f) => { m.bad = 1; f["stray.txt"] = "stray"; }, entries: ["bad", "stray.txt"] },
  { label: "unknown manifest field", change: (m) => { m.unrecognized = true; }, entries: ["unrecognized"] },
  { label: "missing artifact language", change: (m) => { delete m.artifacts.ship!.language; }, entries: ["ship"] },
  { label: "empty artifact map", change: (m) => { m.artifacts = {}; }, entries: ["artifacts"] },
];
for (const entry of invalid) {
  test(`environments-85: refuses ${entry.label} without leaving a partial copy`, async () => {
    const metadata = manifest();
    const files = allFiles();
    entry.change(metadata, files);
    const { root, source, destination } = fixture(metadata, files);
    const before = snapshot(root);
    await refusal(source, destination, entry.entries);
    assert.deepEqual(snapshot(root), before);
  });
}

test("environments-85: refuses portable-path collisions on a filesystem that can represent both names", async (t) => {
  const { root, source, destination } = fixture();
  put(source, { "skills/en/help/Upper.txt": "first", "skills/en/help/upper.txt": "second" });
  if (readFileSync(join(source, "skills/en/help/Upper.txt"), "utf8") !== "first") return t.skip("Filesystem folds case before migration");
  const before = snapshot(root);
  await refusal(source, destination, ["Upper.txt", "upper.txt"]);
  assert.deepEqual(snapshot(root), before);
});

test("environments-85: refuses links even at excluded directory and file names", async (t) => {
  for (const path of ["node_modules", ".git", ".DS_Store", "skills/en/help/linked.md"]) {
    await t.test(path, async (subtest) => {
      const { root, source, destination } = fixture();
      const directory = path === "node_modules" || path === ".git";
      const target = join(root, directory ? "engine" : "target.md");
      if (directory) put(target, { "untouched.txt": "target bytes" });
      else writeFileSync(target, "target bytes");
      try { symlinkSync(target, join(source, path), directory ? (process.platform === "win32" ? "junction" : "dir") : "file"); }
      catch (error) {
        if (!["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
        return subtest.skip("Links unavailable");
      }
      const before = snapshot(root);
      await refusal(source, destination, [path]);
      assert.deepEqual(snapshot(root), before);
    });
  }
});

test("environments-85: refuses existing destinations, including empty folders, and destinations inside the source", async () => {
  for (const existing of ["empty", "populated", "file", "nested"] as const) {
    const { root, source, destination: output } = fixture();
    const destination = existing === "nested" ? join(source, "output") : output;
    if (existing === "empty") mkdirSync(destination);
    if (existing === "populated") put(destination, { "keep.txt": "existing destination" });
    if (existing === "file") writeFileSync(destination, "existing file");
    const before = snapshot(root);
    await refusal(source, destination, [destination]);
    assert.deepEqual(snapshot(root), before);
  }
});

test("environments-85: a destination through a symlink into the source is refused", async (t) => {
  const { root, source } = fixture();
  const alias = join(root, "alias");
  try { symlinkSync(source, alias, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) return t.skip("Links unavailable");
    throw error;
  }
  const before = snapshot(root);
  const nested = join(alias, "new", "destination");
  await refusal(source, nested, [nested]);
  assert.deepEqual(snapshot(root), before);
});

test("environments-85: concurrent conversions never overwrite the destination created by the winner", async () => {
  const { root, source, destination } = fixture();
  const before = snapshot(root);
  const results = await Promise.allSettled([migrateRelease(source, destination), migrateRelease(source, destination)]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const rejected = results.find((result) => result.status === "rejected");
  assert.ok(rejected?.status === "rejected" && rejected.reason instanceof Error);
  assert.ok(rejected.reason.message.includes(destination));
  const release = await readReleaseFolder(destination);
  assert.deepEqual(release.manifest.main, ["applets/viewer", "playbooks/review", "playbooks/ship", "skills/help", "spec"]);
  for (const [path, bytes] of Object.entries(allFiles())) assert.deepEqual(readFileSync(join(destination, convertedPath(path))), Buffer.from(bytes));
  assert.deepEqual(snapshot(root, ["converted"]), before, "the loser leaves no staging tree or changes to source/environment");
});

test("environments-85: permission failures preserve source and environment without a partial destination", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  for (const failure of ["unreadable source", "unwritable destination parent"] as const) {
    await t.test(failure, async () => {
      const { root, source, destination: output } = fixture();
      const blocked = failure === "unreadable source" ? join(source, "README.md") : join(root, "blocked");
      const destination = failure === "unreadable source" ? output : join(blocked, "output");
      if (failure === "unwritable destination parent") mkdirSync(blocked);
      const mode = lstatSync(blocked).mode & 0o777;
      const before = snapshot(root);
      chmodSync(blocked, failure === "unreadable source" ? 0o000 : 0o555);
      try { await refusal(source, destination, [failure === "unreadable source" ? "README.md" : blocked]); }
      finally { chmodSync(blocked, mode); }
      assert.deepEqual(snapshot(root), before);
    });
  }
});
