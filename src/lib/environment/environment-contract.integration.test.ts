// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Package format, resolution and installation against scratch projects and a real HTTP registry.

import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { fileVersion, removeTree, VersionConflictError, WrongEntryError } from "../files.js";
import { instanceFolder } from "../instance.js";
import {
  ContentStore,
  defaultRunGit,
  exportEnvironment,
  FormatError,
  gitSource,
  gunzip,
  install,
  inspectEnvironment,
  InstallError,
  InstalledTreeBusyError,
  LockMismatchError,
  lockStoreKeys,
  moduleLocations,
  ORGS_TIMEOUT_MS,
  packFiles,
  PlacementReadError,
  parseRequests,
  parseRequirement,
  portablePathIssues,
  preparePublication,
  publishRelease,
  readTar,
  readLock,
  readReleaseFolder,
  RegistryClient,
  RegistryError,
  removeExports,
  requestsDigest,
  resolve,
  satisfies,
  setPublicationFields,
  setRequest,
  serializeManifest,
  sha256Hex,
  writeLock,
  type InstallOptions,
  type Lock,
  type RegistrySource,
  type RegistrySourceLock,
  type ResolveResult,
  type RunGit,
} from "./index.js";
import { makeRelease, startStandinRegistry, type ReleaseFixture, type StandinRegistry } from "../../testing/index.js";

const scratchDirs: string[] = [];
function scratchDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratchDirs.push(dir);
  return dir;
}

let registry: StandinRegistry;

let client: RegistryClient;

before(async () => {
  registry = await startStandinRegistry({ dir: scratchDir("spex-standin-") });
  client = new RegistryClient({ url: registry.url });
});

after(async () => {
  await registry.close();
  for (const dir of scratchDirs) removeTree(dir);
});

function manifestOf(name: string, version: string, main: string[], dependencies?: Record<string, string>): Record<string, unknown> {
  const [org, pkg] = name.split("/");
  return {
    format: 3, org, name: pkg, version, description: `The ${name} spec package`, license: "Apache-2.0",
    ...(dependencies ? { dependencies } : {}),
    main,
  };
}

function skillText(id: string, body = `Use ${id}.`): string {
  return `---\nname: ${id}\ndescription: The ${id} skill\n---\n\n${body}\n`;
}

function skillFiles(id: string, body?: string): Record<string, ReleaseFixture> {
  return { [`skills/${id}/SKILL.md`]: skillText(id, body) };
}

function playbookFiles(id: string): Record<string, ReleaseFixture> {
  return {
    [`playbooks/${id}/${id}.md`]: `# ${id}\n\nRoles:\n\n- Worker\n`,
    [`playbooks/${id}/${id}.playbook/${id}.registry.mjs`]: `export default { id: ${JSON.stringify(id)} };\n`,
  };
}

/** Publish a release to the stand-in through the real publish path. */
async function publish(manifest: Record<string, unknown>, files: Record<string, ReleaseFixture>, through: RegistryClient = registry.publisher(String(manifest.org))): Promise<void> {
  const dir = join(scratchDir("spex-release-"), "release");
  await makeRelease(dir, manifest, files);
  await publishRelease(through, dir);
}

/** A package with one skill named after it, depending as given. */
async function publishSimple(name: string, version: string, dependencies?: Record<string, string>, skill = name.split("/")[1]!): Promise<void> {
  await publish(manifestOf(name, version, [`skills/${skill}`], dependencies), skillFiles(skill, `${name} ${version}`));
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
  return install({ ...options, lockVersion: fileVersion(join(options.root, "spex.lock")) });
}

function locked(result: ResolveResult): Lock {
  if (!result.ok) assert.fail(`resolution failed: ${JSON.stringify(result.conflicts)}`);
  return result.lock;
}

/** Every entry under a folder: a file's mode bit and digest, a link's target. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(dir)) return out;
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(dir, relative)).sort()) {
      const path = relative ? `${relative}/${name}` : name;
      const stat = lstatSync(join(dir, path));
      if (stat.isSymbolicLink()) out[path] = `link:${readlinkSync(join(dir, path))}`;
      else if (stat.isDirectory()) walk(path);
      else out[path] = `file:${stat.mode & 0o100 ? "x" : "-"}:${sha256Hex(readFileSync(join(dir, path)))}`;
    }
  };
  walk("");
  return out;
}

/** A registry's folder under `cache/registry/`: its scheme's, holding
 * its instance's folder (environments-7). */
const cacheFolderOf = (url: string): string => join(new URL(url).protocol.slice(0, -1), instanceFolder(url));

const requestsYaml = (packages: Record<string, unknown>, language?: string): string =>
  `# The environment's requests.\nformat: 2\n${language ? `language: ${language}\n` : ""}packages:\n${Object.entries(packages)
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

const SPEC_EN = "# widgets: Widgets\n\n## Intent\n\nWidgets spin.\n\n## External Behavior\n\n### widgets-1\n\nThe widget shall spin.\n\n### widgets-2\n\nThe widget shall stop.\n\n## Verification\n\n### widgets-3\n\nWhen spun, the suite shall assert it spins [[widgets-1](#widgets-1)] and stops [[widgets-2](#widgets-2)].\n";

const SPEC_ZH = "# widgets: 部件\n\n## Intent\n\n部件旋转。\n\n## External Behavior\n\n### widgets-1\n\n部件应旋转。\n\n### widgets-2\n\n部件应停止。\n\n## Verification\n\n### widgets-3\n\n旋转时，测试应断言其旋转 [[widgets-1](#widgets-1)] 并停止 [[widgets-2](#widgets-2)]。\n";

function widgetsManifest(): Record<string, unknown> {
  return {
    ...manifestOf("acme/widgets", "1.0.0", ["playbooks/build", "spec", "applets/viewer"]),
    language: "en",
    repository: "https://example.invalid/acme/widgets",
    "x-note": "an x- field a reader ignores",
  };
}

function widgetsFiles(): Record<string, ReleaseFixture> {
  return {
    "README.md": "# Widgets\n",
    LICENSE: "Apache-2.0\n",
    "spec/widgets.md": SPEC_EN,
    "spec/widgets.zh-Hans.md": SPEC_ZH,
    ...skillFiles("lint"),
    "skills/lint/SKILL.zh-Hans.md": skillText("lint", "使用 lint。"),
    "skills/lint/scripts/run.sh": { data: "#!/bin/sh\necho lint\n", executable: true },
    ...playbookFiles("build"),
    "applets/viewer/index.html": "<!doctype html>\n<title>Viewer</title>\n",
  };
}

test("environments-19: the format accepts a whole release and refuses each broken rule by name", async () => {
  // A release with every kind and two languages is accepted whole.
  const accepted = await makeRelease(join(scratchDir("spex-format-"), "widgets"), widgetsManifest(), widgetsFiles());
  const release = await readReleaseFolder(accepted);
  assert.deepEqual(release.manifest.main, ["playbooks/build", "spec", "applets/viewer"]);
  assert.deepEqual(release.files.map((file) => file.path), Object.keys(widgetsFiles()).concat("meta.yaml").sort());
  if (process.platform !== "win32") {
    assert.equal(release.files.find((file) => file.path === "skills/lint/scripts/run.sh")!.executable, true);
  }
  assert.equal(release.files.find((file) => file.path === "skills/lint/SKILL.md")!.executable, false);
  let fileLinks = true;
  if (process.platform === "win32") {
    try { symlinkSync("meta.yaml", join(accepted, "link-probe"), "file"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
      fileLinks = false;
    }
  }
  const nonportable = ["a:b.md", "aux.md", "notes."];
  const cases: { label: string; rule: string; change: (manifest: Record<string, unknown>, files: Record<string, ReleaseFixture>) => void }[] = [
    { label: "a manifest without format 3", rule: "format", change: (manifest) => { manifest.format = 1; } },
    { label: "an unknown field", rule: "field", change: (manifest) => { manifest.colour = "red"; } },
    { label: "a file under no artifact", rule: "layout", change: (_manifest, files) => { files["notes.txt"] = "stray\n"; } },
    { label: "a missing public entry", rule: "main", change: (manifest) => { manifest.main = ["skills/extra"]; } },
    { label: "a skill whose SKILL.md name differs from its id", rule: "skill-md", change: (_manifest, files) => { files["skills/lint/SKILL.md"] = skillText("linter"); } },
    { label: "a skill and a playbook sharing an id", rule: "shared-id", change: (_manifest, files) => { files["playbooks/lint/lint.md"] = "# lint\n"; } },
    { label: "a translation whose item ids differ", rule: "translation", change: (_manifest, files) => { files["spec/widgets.zh-Hans.md"] = SPEC_ZH.replace("### widgets-2", "### widgets-9"); } },
    { label: "invalid playbook id", rule: "name", change: (_manifest, files) => { files["playbooks/Build_It/Build_It.md"] = "# Build\n"; } },
    { label: "invalid spec tag", rule: "language", change: (_manifest, files) => { files["spec/widgets.not_a_tag.md"] = SPEC_ZH; } },
    // An applet is entered at `index.html` at its folder's root
    // (DR-161): one elsewhere in the folder is no entry.
    { label: "an applet without index.html at its folder's root", rule: "applet-entry", change: (_manifest, files) => {
      delete files["applets/viewer/index.html"];
      files["applets/viewer/pages/index.html"] = "<!doctype html>\n";
    } },
  ];
  if (process.platform !== "win32") {
    for (const name of nonportable) {
      cases.push({ label: name, rule: "path", change: (_manifest, files) => { files[`skills/lint/${name}`] = "invalid name\n"; } });
    }
  }
  if (fileLinks) {
    cases.push({ label: "a link", rule: "link", change: (_manifest, files) => { files["skills/lint/link.md"] = { symlink: "SKILL.md" }; } });
  }
  for (const { label, rule, change } of cases) {
    const manifest = widgetsManifest();
    const files = widgetsFiles();
    change(manifest, files);
    const dir = await makeRelease(join(scratchDir("spex-format-"), "widgets"), manifest, files);
    await assert.rejects(readReleaseFolder(dir), (error: unknown) => {
      assert.ok(error instanceof FormatError, `${label}: ${String(error)}`);
      assert.ok(error.issues.some((issue) => issue.rule === rule), `${label} is refused as ${rule}: ${JSON.stringify(error.issues)}`);
      return true;
    }, label);
  }
  // An applet's missing entry is refused naming the applet, a link
  // standing in its place too (environments-1).
  for (const entry of [undefined, { symlink: "other.html" }] as const) {
    if (entry && !fileLinks) continue;
    const files = widgetsFiles();
    delete files["applets/viewer/index.html"];
    files["applets/viewer/other.html"] = "<!doctype html>\n";
    if (entry) files["applets/viewer/index.html"] = entry;
    const dir = await makeRelease(join(scratchDir("spex-format-"), "widgets"), widgetsManifest(), files);
    await assert.rejects(readReleaseFolder(dir), (error: unknown) => {
      assert.ok(error instanceof FormatError);
      assert.ok(error.issues.some((issue) => issue.rule === "applet-entry" && /applet viewer/.test(issue.message)), JSON.stringify(error.issues));
      return true;
    });
  }

  // Paths unique only before NFC and case folding are refused, here and
  // at the registry, which checks an archive as the core reads a release.
  assert.ok(portablePathIssues(["skills/lint/Notes.md", "skills/lint/notes.md"]).some((issue) => /case folding/.test(issue.message)));
  assert.ok(portablePathIssues(["skills/lint/café.md", "skills/lint/café.md"]).some((issue) => /NFC/.test(issue.message)));
  const colliding = packFiles("collide", [
    { path: "meta.yaml", executable: false, data: Buffer.from(`format: 3\norg: acme\nname: collide\nversion: 1.0.0\nmain: [skills/tip]\ndescription: Tip\nlicense: MIT\n`) },
    { path: "skills/tip/SKILL.md", executable: false, data: Buffer.from(skillText("tip")) },
    { path: "skills/tip/A.md", executable: false, data: Buffer.from("a") },
    { path: "skills/tip/a.md", executable: false, data: Buffer.from("b") },
    // Archives can express these names even on a host whose filesystem cannot.
    ...nonportable.map(name => ({ path: `skills/tip/${name}`, executable: false, data: Buffer.from("invalid name") })),
  ]);
  await assert.rejects(registry.publisher("acme").publish("acme/collide", "1.0.0", colliding), (error: unknown) => {
    assert.ok(error instanceof RegistryError && error.kind === "rejected" && error.code === "invalid_artifact");
    const pathIssues = (error.details as { code: string; path: string }[]).filter(issue => issue.code === "path");
    for (const name of ["a.md", ...nonportable]) {
      assert.ok(pathIssues.some(issue => issue.path === `skills/tip/${name}`), name);
    }
    return true;
  });
  // A dependency carrying the retired `mode` is refused by name.
  const moded = widgetsManifest();
  moded.dependencies = { "acme/base": { version: "^1.0.0", mode: "include" } };
  await assert.rejects(readReleaseFolder(await makeRelease(join(scratchDir("spex-format-"), "widgets"), moded, widgetsFiles())),
    (error: unknown) => error instanceof FormatError && error.issues.some((issue) => /mode/.test(issue.message)));
});

test("environments-93: a publication reads each file once for what it checks and uploads, refusing a file that differs when read again", async () => {
  const dir = await makeRelease(join(scratchDir("spex-capture-"), "capture"),
    manifestOf("acme/capture", "1.0.0", ["skills/capture"]), skillFiles("capture"));
  const skill = join(dir, "skills", "capture", "SKILL.md");
  const original = readFileSync(skill);
  const rewritten = Buffer.from(skillText("capture", "Rewritten meanwhile."));
  const sent: string[] = [];
  const publisher = registry.publisher("acme");
  const counting = Object.create(publisher) as RegistryClient;
  counting.publish = async (name, version, archive) => { sent.push(`${name}@${version}`); return publisher.publish(name, version, archive); };
  // Every reading of the skill by the publication, through either API
  // the library reads files with, and a hook after each asynchronous one.
  const realReadFile = fsp.readFile;
  const realReadFileSync = fs.readFileSync;
  let readings: Buffer[] = [];
  let after: (count: number) => void = () => {};
  let before: (count: number) => void = () => {};
  fsp.readFile = (async (...args: Parameters<typeof realReadFile>) => {
    if (String(args[0]) === skill) before(readings.length);
    const bytes = await realReadFile(...args);
    if (String(args[0]) === skill) { readings.push(Buffer.from(bytes as Buffer)); after(readings.length); }
    return bytes;
  }) as typeof realReadFile;
  fs.readFileSync = ((...args: Parameters<typeof realReadFileSync>) => {
    if (String(args[0]) === skill) before(readings.length);
    const bytes = realReadFileSync(...args);
    if (String(args[0]) === skill) readings.push(Buffer.from(bytes as Buffer));
    return bytes;
  }) as typeof realReadFileSync;
  syncBuiltinESMExports();
  try {
    // Rewritten after its first reading: the second reading differs.
    after = (count) => { if (count === 1) writeFileSync(skill, rewritten); };
    await assert.rejects(publishRelease(counting, dir),
      (error: unknown) => error instanceof FormatError && error.issues.some((issue) => issue.path === "skills/capture/SKILL.md" && issue.rule === "changed"),
      "[environments-93] a file that differs when read again is refused");
    assert.equal(readings.length, 2, "[environments-93] the skill is read once, then once again to compare");
    assert.deepEqual(sent, [], "[environments-93] nothing is uploaded");

    // Removed after its first reading: there is no second reading.
    writeFileSync(skill, original);
    readings = [];
    after = (count) => { if (count === 1) fs.unlinkSync(skill); };
    await assert.rejects(publishRelease(counting, dir),
      (error: unknown) => error instanceof FormatError && error.issues.some((issue) => issue.path === "skills/capture/SKILL.md" && issue.rule === "changed"),
      "[environments-93] a file gone when read again is refused");
    assert.deepEqual(sent, [], "[environments-93] nothing is uploaded where a file is gone");

    // Rewritten after its first reading and put back just before the
    // next: no reading lies in between, so every reading returns what
    // goes up.
    writeFileSync(skill, original);
    readings = [];
    after = (count) => { if (count === 1) writeFileSync(skill, rewritten); };
    before = (count) => { if (count === 1) writeFileSync(skill, original); };
    await publishRelease(counting, dir);
    assert.equal(readings.length, 2);
    assert.ok(readings.every((bytes) => bytes.equals(original)), "[environments-93] no reading of the capture returned other bytes");
    assert.deepEqual(sent, ["acme/capture@1.0.0"], "[environments-93] the release goes up as read");
  } finally {
    fsp.readFile = realReadFile;
    fs.readFileSync = realReadFileSync;
    syncBuiltinESMExports();
  }
});

test("environments-101: an explicitly supplied org and license change only their own values in the captured meta.yaml", async () => {
  const dir = await makeRelease(join(scratchDir("spex-supplied-"), "kit"),
    manifestOf("kit/kit", "1.0.0", ["skills/kit"]), skillFiles("kit"));
  const metaOf = (archive: Uint8Array): string =>
    Buffer.from(readTar(gunzip(archive)).find((entry) => entry.path === "kit/meta.yaml")!.data).toString("utf8");
  const mainList = "main:\r\n  - skills/kit\r\n";
  const write = (text: string): void => writeFileSync(join(dir, "meta.yaml"), text);

  // The values already supplied: the captured bytes go up unchanged,
  // CRLF line endings and comments included.
  const same = `format: 3\r\norg: acme # the owner\r\nname: kit\r\nversion: 1.0.0\r\ndescription: Kit\r\nlicense: MIT\r\n${mainList}`;
  write(same);
  assert.equal(metaOf((await preparePublication(dir, { org: "acme", license: "MIT" })).archive), same,
    "[environments-101] supplied values the manifest holds change no byte");

  // Other values: only their text changes; an absent license is a line
  // of its own in the file's line ending.
  write(`format: 3\r\norg: 'kit' # the owner\r\nname: kit\r\nversion: 1.0.0\r\ndescription: Kit\r\n${mainList}`);
  const prepared = await preparePublication(dir, { org: "acme", license: "Apache-2.0" });
  assert.equal(metaOf(prepared.archive),
    `license: "Apache-2.0"\r\nformat: 3\r\norg: "acme" # the owner\r\nname: kit\r\nversion: 1.0.0\r\ndescription: Kit\r\n${mainList}`,
    "[environments-101] only the supplied values' text changes");
  assert.equal(`${prepared.manifest.org}/${prepared.manifest.name}`, "acme/kit");

  // A document opened by `---` and ending with an end marker and a
  // comment: the absent license is added before the first key, inside
  // the document.
  const ended = `format: 3\norg: acme\nname: kit\nversion: 1.0.0\ndescription: Kit\n${mainList.replaceAll("\r\n", "\n")}`;
  write(`---\n${ended}...\n# footer\n`);
  assert.equal(metaOf((await preparePublication(dir, { org: "acme", license: "MIT" })).archive),
    `---\nlicense: "MIT"\n${ended}...\n# footer\n`, "[environments-101] an added license lands before the first key, every other byte kept");

  // Supplied values the manifest already holds as an anchor or block
  // value leave them as they are.
  const anchored = `format: 3\norg: &owner acme\nname: kit\nversion: 1.0.0\ndescription: Kit\nlicense: >-\n  MIT\n${mainList.replaceAll("\r\n", "\n")}`;
  write(anchored);
  assert.equal(metaOf((await preparePublication(dir, { org: "acme", license: "MIT" })).archive), anchored,
    "[environments-101] equal anchored or block values stay intact");

  // An org another field is tied to by an alias cannot be set alone:
  // the publication is refused, never sent as another package.
  write(`format: 3\norg: &owner kit\nname: *owner\nversion: 1.0.0\ndescription: Kit\nlicense: MIT\n${mainList.replaceAll("\r\n", "\n")}`);
  await assert.rejects(preparePublication(dir, { org: "acme", license: "MIT" }),
    (error: unknown) => error instanceof FormatError && error.issues.some((issue) => issue.path === "meta.yaml" && /org/.test(issue.message)),
    "[environments-101] an aliased org is refused rather than renaming the package");

  // A license written as a block scalar is refused, as is a flow mapping
  // lacking a supplied field.
  write(`format: 3\norg: kit\nname: kit\nversion: 1.0.0\ndescription: Kit\nlicense: |\n  MIT\n${mainList.replaceAll("\r\n", "\n")}`);
  await assert.rejects(preparePublication(dir, { org: "acme", license: "Apache-2.0" }), FormatError);
  write(`format: 3\norg: kit\nname: kit\nversion: 1.0.0\ndescription: Kit\nlicense: !!str MIT\n${mainList.replaceAll("\r\n", "\n")}`);
  await assert.rejects(preparePublication(dir, { org: "acme", license: "Apache-2.0" }),
    (error: unknown) => error instanceof FormatError && error.issues.some((issue) => /license/.test(issue.message)),
    "[environments-101] a tagged license is refused rather than rewritten");
  write(`? format\n: 3\norg: kit\nname: kit\nversion: 1.0.0\ndescription: Kit\n${mainList.replaceAll("\r\n", "\n")}`);
  await assert.rejects(preparePublication(dir, { org: "acme", license: "MIT" }),
    (error: unknown) => error instanceof FormatError && error.issues.some((issue) => issue.path === "meta.yaml" && /first entry/.test(issue.message)),
    "[environments-101] a first key that does not start its line is refused when a field must be added");
  write(`{format: 3, org: kit, name: kit, version: 1.0.0, description: Kit, main: [skills/kit]}\n`);
  await assert.rejects(preparePublication(dir, { org: "acme", license: "MIT" }), FormatError);
});

test("environments-101: a missing supplied field is added before the mapping's first key and nothing else changes, for every opening, last entry and ending", async () => {
  const supplied = { org: "acme", license: "MIT" };
  const dir = await makeRelease(join(scratchDir("spex-supplied-matrix-"), "kit"),
    manifestOf("acme/kit", "1.0.0", ["skills/kit"]), skillFiles("kit"));
  const metaOf = (archive: Uint8Array): string =>
    Buffer.from(readTar(gunzip(archive)).find((entry) => entry.path === "kit/meta.yaml")!.data).toString("utf8");
  // What comes before the mapping's first key, and that key's indent.
  const openings: Record<string, { lead: (eol: string) => string; indent: string }> = {
    none: { lead: () => "", indent: "" },
    "byte-order mark": { lead: () => "\uFEFF", indent: "" },
    "document start": { lead: (eol) => `---${eol}`, indent: "" },
    "document start and comment": { lead: (eol) => `--- # the kit${eol}`, indent: "" },
    "directive": { lead: (eol) => `%YAML 1.2${eol}---${eol}`, indent: "" },
    "comments and a blank line": { lead: (eol) => `# the kit${eol}# by acme${eol}${eol}`, indent: "" },
    "indented mapping": { lead: () => "", indent: "  " },
  };
  const mainLines = ["main:", "  - skills/kit"];
  // The mapping's last entry, as lines; `description` where it is not last.
  const lastEntries: Record<string, string[]> = {
    "extension's empty requires": [...mainLines, "x-kit:", "  requires:"],
    "extension's generated-by map": [...mainLines, "x-kit:", "  generated-by:", "    agent: claude", "    model: opus"],
    "repository after main": [...mainLines, "repository: https://example.com/acme/kit"],
    "empty extension": [...mainLines, "x-note:"],
    "extension of empty values": [...mainLines, "x-note:", "  a:", "  b:"],
    "flow dependencies": [...mainLines, "dependencies: {acme/base: ^1.0.0}"],
    "value and comment": [...mainLines, "x-note: 1 # the person's note"],
    "quoted with a hash": [...mainLines, 'x-note: "q # not a comment"'],
    ...Object.fromEntries(["|", "|-", "|+", ">", ">-", ">+"].map((indicator) =>
      [`description ${indicator}`, [...mainLines, `description: ${indicator}`, "  Kit", "", "   ", "  more"]])),
  };
  // What follows the last entry's last line, and whether it ends that line.
  const endings: Record<string, { ended: boolean; tail: (eol: string) => string }> = {
    "no final newline": { ended: false, tail: () => "" },
    "one newline": { ended: true, tail: () => "" },
    "blank lines": { ended: true, tail: (eol) => `${eol}${eol}` },
    "whitespace-only lines": { ended: true, tail: (eol) => `  ${eol}      ${eol}` },
    "trailing comment": { ended: true, tail: (eol) => `# footer${eol}` },
    "end marker": { ended: true, tail: (eol) => `...${eol}` },
    "end marker and comment": { ended: true, tail: (eol) => `...${eol}# footer${eol}` },
  };
  // The manifest's org and license: added, replaced or kept.
  const states: Record<string, { org: string; license: string | null }> = {
    "license missing": { org: "acme", license: null },
    "license missing, org other": { org: "kit", license: null },
    "both other": { org: "kit", license: "Apache-2.0" },
  };
  // The manifest's text: the opening, any added lines, then its own
  // lines at the mapping's indent, and the ending.
  const render = (lead: string, indent: string, lines: string[], tail: string, ended: boolean, eol: string, added: string[] = []): string =>
    `${lead}${added.map((field) => `${indent}${field}: ${JSON.stringify(supplied[field as "org" | "license"])}${eol}`).join("")}`
    + `${lines.map((line) => (line === "" ? "" : `${indent}${line}`)).join(eol)}${ended ? eol : ""}${tail}`;
  // A supplied value replacing another, in its value's text alone.
  const replaced = (lines: string[]): string[] =>
    lines.map((line) => (line === "org: kit" ? 'org: "acme"' : line === "license: Apache-2.0" ? 'license: "MIT"' : line));
  let cases = 0;
  for (const [openingName, opening] of Object.entries(openings)) {
    for (const [entryName, entry] of Object.entries(lastEntries)) {
      const describedLast = entryName.startsWith("description");
      for (const [endingName, ending] of Object.entries(endings)) {
        for (const eol of ["\n", "\r\n"]) {
          const lead = opening.lead(eol);
          const tail = ending.tail(eol);
          // Through the whole publication, which a manifest lacking its
          // org never reaches, so the field added there is the license.
          for (const [stateName, state] of Object.entries(states)) {
            const lines = ["format: 3", `org: ${state.org}`, "name: kit", "version: 1.0.0",
              ...(describedLast ? [] : ["description: Kit"]), ...(state.license ? [`license: ${state.license}`] : []), ...entry];
            writeFileSync(join(dir, "meta.yaml"), render(lead, opening.indent, lines, tail, ending.ended, eol));
            const expected = render(lead, opening.indent, replaced(lines), tail, ending.ended, eol, state.license ? [] : ["license"]);
            assert.equal(metaOf((await preparePublication(dir, supplied)).archive), expected,
              `[environments-101] ${openingName}, ${entryName}, ${endingName}, ${JSON.stringify(eol)}, ${stateName}: only the supplied lines are added and values replaced`);
            cases += 1;
          }
          // A manifest lacking its org, which the library function alone
          // takes, with the org or both fields missing.
          for (const missing of [["org"], ["org", "license"]]) {
            const lines = ["format: 3", "name: kit", "version: 1.0.0",
              ...(describedLast ? [] : ["description: Kit"]), ...(missing.includes("license") ? [] : ["license: Apache-2.0"]), ...entry];
            const input = render(lead, opening.indent, lines, tail, ending.ended, eol);
            const expected = render(lead, opening.indent, replaced(lines), tail, ending.ended, eol, missing);
            assert.equal(Buffer.from(setPublicationFields(Buffer.from(input), supplied)).toString("utf8"), expected,
              `[environments-101] ${openingName}, ${entryName}, ${endingName}, ${JSON.stringify(eol)}, ${missing.join(" and ")} missing`);
            cases += 1;
          }
        }
      }
    }
  }
  assert.equal(cases, 7 * 14 * 7 * 2 * 5);
});

test("environments-101: every manifest the project's own serializer writes takes a supplied org and license as stated", async () => {
  const supplied = { org: "acme", license: "MIT" };
  const dir = await makeRelease(join(scratchDir("spex-supplied-serialized-"), "kit"),
    manifestOf("acme/kit", "1.0.0", ["skills/kit"]), skillFiles("kit"));
  const metaOf = (archive: Uint8Array): string =>
    Buffer.from(readTar(gunzip(archive)).find((entry) => entry.path === "kit/meta.yaml")!.data).toString("utf8");
  const descriptions = ["Kit", "Kit\n", "Kit\n\n", "Kit\n\n\n", "one\ntwo", "one\n\ntwo\n", " lead", "trail ", "a\n \nb\n\n",
    "  indented\nnot\n", "# not a comment", "key: value", "- item", "\ttab", "x".repeat(200), "ünïcode\n"];
  let cases = 0;
  for (const description of descriptions) {
    for (const org of ["acme", "kit"]) {
      for (const license of [undefined, "Apache-2.0", "MIT"]) {
        for (const extra of [{}, { repository: "https://example.com/acme/kit" }]) {
          const text = serializeManifest({
            format: 3, org, name: "kit", version: "1.0.0", description,
            ...(license ? { license } : {}), dependencies: {},
            main: ["skills/kit"], ...extra,
          });
          writeFileSync(join(dir, "meta.yaml"), text);
          const lines = text.split("\n");
          const replaced = lines.map((line) => line === "org: kit" ? 'org: "acme"' : line === "license: Apache-2.0" ? 'license: "MIT"' : line).join("\n");
          const expected = `${license ? "" : 'license: "MIT"\n'}${replaced}`;
          assert.equal(metaOf((await preparePublication(dir, supplied)).archive), expected,
            `[environments-101] serialized with description ${JSON.stringify(description)}, org ${org}, license ${license}`);
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 16 * 2 * 3 * 2);
});

test("environments-20: version requirements admit and refuse the table's versions", async () => {
  const table: [string, string, boolean][] = [
    ["1.2.3", "1.2.3", true], ["1.2.3+build.7", "1.2.3", true], ["1.2.4", "1.2.3", false],
    ["1.2.3", "^1.2.3", true], ["1.9.0", "^1.2.3", true], ["2.0.0", "^1.2.3", false], ["1.2.2", "^1.2.3", false],
    ["0.2.9", "^0.2.3", true], ["0.3.0", "^0.2.3", false],
    ["0.0.3", "^0.0.3", true], ["0.0.4", "^0.0.3", false],
    ["1.2.9", "~1.2.3", true], ["1.3.0", "~1.2.3", false],
    ["1.3.0-beta.1", "^1.2.3", false], ["1.3.0-beta.2", "^1.3.0-beta.1", true], ["1.3.0", "^1.3.0-beta.1", true],
    ["1.4.0-alpha.1", "^1.3.0-beta.1", false], ["1.3.0-alpha.1", "^1.3.0-beta.1", false],
  ];
  for (const [version, requirement, expected] of table) {
    assert.equal(satisfies(version, requirement), expected, `${version} against ${requirement}`);
  }
  for (const malformed of [">=1.0.0", "1.2", "^1", "1.2.3 || 2.0.0", "*"]) assert.throws(() => parseRequirement(malformed), malformed);

  for (const version of ["0.9.0", "1.0.0", "1.0.5", "1.2.0", "1.3.0-beta.1", "2.0.0"]) await publishSimple("acme/base", version);
  const home = makeHome();
  const pick = async (requirement: string): Promise<string | null> => {
    const result = await resolveText(home.clone, requestsYaml({ "acme/base": { version: requirement } }));
    if (!result.ok) return null;
    const source = result.lock.packages["acme/base"]!.source;
    return "version" in source ? source.version : null;
  };
  assert.equal(await pick("^1.0.0"), "1.2.0");
  assert.equal(await pick("~1.0.0"), "1.0.5");
  assert.equal(await pick("1.2.0"), "1.2.0");
  assert.equal(await pick("^0.9.0"), "0.9.0");
  assert.equal(await pick("^1.3.0-beta.1"), "1.3.0-beta.1");
  assert.equal(await pick("^2.0.0"), "2.0.0");
  assert.equal(await pick("^3.0.0"), null);
});

test("environments-20: a graph resolves to the highest solution from the version index, yanked, suppressed and cycles", async () => {
  for (const version of ["1.0.0", "1.1.0", "1.2.0", "1.3.0", "2.0.0"]) await publishSimple("acme/lib", version);
  registry.script.yank("acme/lib", "1.2.0");
  registry.script.suppress("acme/lib", "1.3.0");
  for (const version of ["1.0.0", "1.1.0"]) await publishSimple("acme/app", version, { "acme/lib": "^1.0.0" });

  const home = makeHome();
  registry.script.clearRequests();
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/app": { version: "^1.0.0" } })));
  assert.deepEqual(lock.packages["acme/app"]!.source, { registry: registry.url, version: "1.1.0", checksum: (lock.packages["acme/app"]!.source as { checksum: string }).checksum });
  assert.equal((lock.packages["acme/lib"]!.source as { version: string }).version, "1.1.0");
  assert.deepEqual(lock.packages["acme/lib"]!.requiredBy, ["acme/app"]);
  assert.deepEqual(lock.packages["acme/app"]!.requiredBy, []);
  // The graph was picked from the version index alone: a version
  // resource was read only for each version picked.
  const reads = registry.script.requests.filter((line) => /^GET \/api\/v1\/packages\/acme\/(app|lib)/.test(line));
  assert.deepEqual(reads.sort(), [
    "GET /api/v1/packages/acme/app",
    "GET /api/v1/packages/acme/app/1.1.0",
    "GET /api/v1/packages/acme/lib",
    "GET /api/v1/packages/acme/lib/1.1.0",
  ]);

  // A yanked version: skipped by caret, taken by exact. A suppressed one: never.
  const yanked = locked(await resolveText(home.clone, requestsYaml({ "acme/lib": { version: "1.2.0" } })));
  assert.equal((yanked.packages["acme/lib"]!.source as { version: string }).version, "1.2.0");
  registry.script.clearRequests();
  const caret = await resolveText(home.clone, requestsYaml({ "acme/lib": { version: "^1.2.0" } }));
  assert.deepEqual(caret, { ok: false, conflicts: [{
    name: "acme/lib", requirements: [{ by: "spex.yaml", requirement: "^1.2.0" }],
    versions: ["1.0.0", "1.1.0", "1.2.0", "1.3.0", "2.0.0"].map((version) =>
      ({ version, yanked: version === "1.2.0", suppressed: version === "1.3.0" })),
  }] }, "[environments-5] the index explains the failed requirement");
  assert.deepEqual(registry.script.requests, ["GET /api/v1/packages/acme/lib"]);
  const suppressed = await resolveText(home.clone, requestsYaml({ "acme/lib": { version: "1.3.0" } }));
  assert.equal(suppressed.ok, false);

  // A cycle resolves.
  await publishSimple("acme/ping", "1.0.0", { "acme/pong": "^1.0.0" });
  await publishSimple("acme/pong", "1.0.0", { "acme/ping": "^1.0.0" });
  const cycle = locked(await resolveText(home.clone, requestsYaml({ "acme/ping": { version: "^1.0.0" } })));
  assert.deepEqual(cycle.packages["acme/ping"]!.requiredBy, ["acme/pong"]);
  assert.deepEqual(cycle.packages["acme/pong"]!.requiredBy, ["acme/ping"]);

  // Conflicting requirements are reported by name before anything is installed.
  await publishSimple("acme/left", "1.0.0", { "acme/lib": "^1.0.0" });
  await publishSimple("acme/right", "1.0.0", { "acme/lib": "^2.0.0" });
  const conflicted = await resolveText(home.clone, requestsYaml({ "acme/left": { version: "^1.0.0" }, "acme/right": { version: "^1.0.0" } }));
  assert.equal(conflicted.ok, false);
  if (!conflicted.ok) {
    const lib = conflicted.conflicts.find((conflict) => conflict.name === "acme/lib");
    assert.ok(lib, JSON.stringify(conflicted.conflicts));
    assert.deepEqual(lib.requirements.filter((entry) => entry.by !== "spex.yaml").sort((a, b) => a.by.localeCompare(b.by)),
      [{ by: "acme/left", version: "1.0.0", requirement: "^1.0.0" }, { by: "acme/right", version: "1.0.0", requirement: "^2.0.0" }]);
  }
  assert.equal(existsSync(join(home.clone, ".spex", "packages")), false);
});

test("environments-20: a missing dependency retains the registry answer and its requiring release", async () => {
  const home = makeHome();
  await publishSimple("acme/parent", "1.1.0", { "acme/absent": "~2.0.0" });
  await assert.rejects(resolveText(home.clone, requestsYaml({ "acme/parent": { version: "^1.0.0" } })), (error) => {
    assert.ok(error instanceof RegistryError && error.kind === "not_found" && error.status === 404);
    assert.equal(error.packageName, "acme/absent");
    assert.ok("requiredBy" in error);
    assert.deepEqual(error.requiredBy, [{ by: "acme/parent", version: "1.1.0", requirement: "~2.0.0" }]);
    return true;
  });
  assert.equal(existsSync(join(home.clone, "spex.lock")), false);
});

test("environments-20: language and aliases leave main, support and translations intact", async () => {
  await publish(widgetsManifest(), widgetsFiles());
  const home = makeHome();
  const original = locked(await resolveText(home.clone, requestsYaml({ "acme/widgets": { version: "1.0.0" } })));
  const changed = locked(await resolveText(home.clone, requestsYaml({
    "acme/widgets": { version: "1.0.0", alias: { "playbooks/build": "ship", spec: "notes" } },
  }, "zh-Hans")));
  assert.notEqual(changed.requests, original.requests);
  assert.deepEqual(changed.packages, original.packages);
  const pkg = changed.packages["acme/widgets"]!;
  assert.deepEqual(pkg.main, ["playbooks/build", "spec", "applets/viewer"]);
  assert.deepEqual(pkg.files.map((file) => file.path), ["meta.yaml", ...Object.keys(widgetsFiles())].sort());
});

test("environments-20: the lock is exactly its encoding, and a second home installs it byte for byte resolving nothing", async () => {
  await publish(manifestOf("acme/press", "1.0.0", ["playbooks/roll"]), {
    ...skillFiles("press"),
    "skills/press/bin/press.sh": { data: "#!/bin/sh\necho press\n", executable: true },
    ...playbookFiles("roll"),
    "README.md": "# Press\n",
  });
  const first = makeHome();
  const text = requestsYaml({ "acme/press": { version: "^1.0.0" }, "acme/app": { version: "^1.0.0" } });
  const lock = locked(await resolveText(first.clone, text));
  const written = await writeLock(join(first.clone, "spex.lock"), lock);
  const raw = parseYaml(written) as Record<string, unknown>;
  assert.deepEqual(Object.keys(raw), ["format", "requests", "packages"]);
  assert.equal(raw.format, 2);
  assert.equal(raw.requests, requestsDigest(readFileSync(join(first.clone, "spex.yaml"))));
  for (const [name, resolution] of Object.entries(raw.packages as Record<string, Record<string, unknown>>)) {
    assert.deepEqual(Object.keys(resolution), ["source", "required-by", "main", "files"], name);
    assert.deepEqual(Object.keys(resolution.source as object), ["registry", "version", "checksum"]);
    for (const file of resolution.files as Record<string, unknown>[]) assert.deepEqual(Object.keys(file), ["path", "sha256", "executable"]);
    assert.deepEqual(resolution.main, lock.packages[name]!.main);
  }
  assert.deepEqual(await readLock(join(first.clone, "spex.lock")), lock);
  const firstReport = await installAsOnDisk({ root: first.clone, lock, store: first.store, cache: first.cache, registry: client, git: gitSource(first.cache), pathRoot: null });
  assert.deepEqual(firstReport.installed, ["acme/app", "acme/lib", "acme/press"]);

  const second = makeHome();
  mkdirSync(second.clone, { recursive: true });
  cpSync(join(first.clone, "spex.yaml"), join(second.clone, "spex.yaml"));
  cpSync(join(first.clone, "spex.lock"), join(second.clone, "spex.lock"));
  registry.script.clearRequests();
  const secondLock = (await readLock(join(second.clone, "spex.lock")))!;
  const report = await installAsOnDisk({ root: second.clone, lock: secondLock, store: second.store, cache: second.cache, registry: client, git: gitSource(second.cache), pathRoot: null });
  assert.equal(report.unchanged, false);
  // Installing from the lock resolves nothing: no version index is read.
  assert.deepEqual(registry.script.requests.filter((line) => /^GET \/api\/v1\/packages\/[^/]+\/[^/]+$/.test(line)), []);
  // A store lacking every file takes the release archive.
  assert.ok(registry.script.requests.some((line) => /^GET \/api\/v1\/packages\/acme\/press\/1\.0\.0\/download$/.test(line)));
  assert.deepEqual(snapshot(join(second.clone, ".spex", "packages")), snapshot(join(first.clone, ".spex", "packages")));
  assert.equal(readFileSync(join(second.clone, "spex.lock"), "utf8"), written);
  // A second install of the same lock changes nothing.
  const again = await installAsOnDisk({ root: second.clone, lock: secondLock, store: second.store, cache: second.cache, registry: client, git: gitSource(second.cache), pathRoot: null });
  assert.equal(again.unchanged, true);
});

test("environments-21: a managed folder cannot supply a project request even when .spex is a link", async () => {
  const { clone } = makeHome();
  const file = join(clone, "spex.yaml");
  const name = "acme/kit";
  const path = "build-cache/kit";
  await makeRelease(join(clone, path), manifestOf(name, "1.0.0", ["skills/kit"]), skillFiles("kit"));
  symlinkSync(join(clone, "build-cache"), join(clone, ".spex"), "junction");
  const before = snapshot(clone);
  const cause = /acme\/kit.*build-cache\/kit.*outside \.spex/;
  await assert.rejects(setRequest(file, name, { path }), cause);
  assert.deepEqual(snapshot(clone), before);
  const text = requestsYaml({ [name]: { path } });
  await assert.rejects(resolveText(clone, text, { workingFolder: clone }), cause);
  assert.throws(() => inspectEnvironment(clone), cause);
  await setRequest(file, name, null);
  assert.deepEqual(parseRequests(readFileSync(file, "utf8")).packages, {});
});

test("environments-21: lock requirements hold before reuse or replacement, including cycles and cold stores", async () => {
  const a = "acme/cycle-a", b = "acme/cycle-b", c = "acme/leaf", other = "acme/independent";
  await publishSimple(a, "1.0.0", { [b]: "^1.0.0" });
  await publishSimple(b, "1.0.0", { [a]: "^1.0.0", [c]: "~1.0.0" });
  await publishSimple(c, "1.0.0");
  await publishSimple(c, "2.0.0");
  await publishSimple(other, "1.0.0");
  await publishSimple(other, "2.0.0");
  const text = requestsYaml({ [a]: { version: "1.0.0" }, [other]: { version: "1.0.0" } });
  const home = makeHome();
  const good = locked(await resolveText(home.clone, text));
  const donor = locked(await resolveText(makeHome().clone, requestsYaml({ [c]: { version: "2.0.0" }, [other]: { version: "2.0.0" } })));
  const installAt = (h: Home, lock: Lock) => installAsOnDisk({
    root: h.clone, store: h.store, cache: h.cache, registry: client, git: gitSource(h.cache), lock, pathRoot: null,
  });
  await writeLock(join(home.clone, "spex.lock"), good);
  await installAt(home, good);
  assert.equal((await installAt(home, good)).unchanged, true);
  assert.equal(inspectEnvironment(home.clone).packages.get(a)?.state, "installed");

  const cases: [label: string, affected: string, damage: (lock: Lock) => void, cause: RegExp][] = [
    ["missing", c, (lock) => { delete lock.packages[c]; }, /cycle-b 1\.0\.0.*leaf ~1\.0\.0.*missing/],
    ["version", c, (lock) => { lock.packages[c] = { ...donor.packages[c]!, requiredBy: [b] }; }, /cycle-b 1\.0\.0.*leaf ~1\.0\.0.*2\.0\.0/],
    ["parent", c, (lock) => { lock.packages[c]!.requiredBy = [a]; }, /cycle-b.*leaf ~1\.0\.0.*required-by.*cycle-a/],
    ["extra parent", c, (lock) => { lock.packages[c]!.requiredBy = [a, b]; }, /cycle-a.*required-by.*leaf/],
    ["missing request", other, (lock) => { delete lock.packages[other]; }, /spex\.yaml.*independent 1\.0\.0.*missing/],
    ["incompatible request", other, (lock) => { lock.packages[other] = donor.packages[other]!; }, /spex\.yaml.*independent 1\.0\.0.*2\.0\.0/],
  ];
  for (const [label, affected, damage, cause] of cases) {
    const lock = structuredClone(good);
    damage(lock);
    for (const h of [home, makeHome()]) {
      mkdirSync(h.clone, { recursive: true });
      writeFileSync(join(h.clone, "spex.yaml"), text);
      await writeLock(join(h.clone, "spex.lock"), lock);
      const before = snapshot(h.clone);
      registry.script.clearRequests();
      await assert.rejects(installAt(h, lock), (error) => error instanceof LockMismatchError && cause.test(error.message), label);
      const state = inspectEnvironment(h.clone, { store: h.store });
      assert.match(state.dependencyIssues?.get(affected) ?? "", cause);
      if (h === home && affected === c) {
        assert.equal(state.packages.get(other)?.state, "installed");
        for (const name of [a, b]) assert.equal(state.packages.get(name)?.state, "not installed");
      }
      assert.deepEqual(snapshot(h.clone), before, label);
      assert.ok(!registry.script.requests.some((request) => /^GET \/api\/v1\/packages\/[^/]+\/[^/]+$/.test(request)));
    }
  }
});

test("environments-21: a missing path source still imposes its locked dependencies", async () => {
  const home = makeHome();
  const folder = scratchDir("spex-live-");
  await publishSimple("acme/needed", "1.0.0");
  await makeRelease(join(folder, "kit"), manifestOf("acme/path-kit", "1.0.0", ["skills/kit"], { "acme/needed": "^1.0.0" }), skillFiles("kit"));
  const text = requestsYaml({ "acme/path-kit": { path: "kit" } });
  const lock = locked(await resolveText(home.clone, text, { workingFolder: folder }));
  delete lock.packages["acme/needed"];
  await writeLock(join(home.clone, "spex.lock"), lock);
  registry.script.clearRequests();
  const report = inspectEnvironment(home.clone, { pathRoot: null });
  assert.match(report.dependencyIssues?.get("acme/needed") ?? "", /path-kit 1\.0\.0.*needed \^1\.0\.0.*missing/);
  await assert.rejects(installAsOnDisk({ root: home.clone, store: home.store, cache: home.cache,
    registry: client, git: gitSource(home.cache), lock, pathRoot: null }), LockMismatchError);
  assert.deepEqual(registry.script.requests, []);
  assert.equal(existsSync(join(home.clone, ".spex/packages")), false);
});

test("environments-21: files land with bytes and flags as copies from a store keeping each once, verified, atomic, collected", async () => {
  // A registry archive carries an executable flag on every host, including
  // Windows, where a file's mode cannot express that bit.
  const kitFiles: Record<string, string> = {
    "meta.yaml": JSON.stringify(manifestOf("acme/kit", "1.0.0", ["skills/tidy"])),
    "skills/tidy/SKILL.md": skillText("tidy"),
    "skills/tidy/same-a.txt": "same bytes\n",
    "skills/tidy/same-b.txt": "same bytes\n",
    "skills/tidy/same-x.sh": "same bytes\n",
    "skills/tidy/other.txt": "other\n",
  };
  await registry.publisher("acme").publish("acme/kit", "1.0.0", packFiles("kit", Object.entries(kitFiles).map(([path, text]) => ({
    path, data: Buffer.from(text), executable: path.endsWith("/same-x.sh"),
  }))));
  await publish(manifestOf("acme/kit", "1.1.0", ["skills/tidy"]), { ...skillFiles("tidy", "newer"), "skills/tidy/same-a.txt": "same bytes\n" });
  await publish(manifestOf("acme/peer", "1.0.0", ["skills/peer"]), { ...skillFiles("peer"), "skills/peer/same.txt": "same bytes\n" });
  const home = makeHome("me/kit-spex");
  const text = requestsYaml({ "acme/kit": { version: "1.0.0" } });
  const lock = locked(await resolveText(home.clone, text));
  await writeLock(join(home.clone, "spex.lock"), lock);
  const base = { root: home.clone, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null };
  // A first install overtaken while staging publishes nothing, even
  // when the new lock has identical selections.
  const lockFile = join(home.clone, "spex.lock");
  const editedLock = `# concurrent edit\n${readFileSync(lockFile, "utf8")}`;
  await assert.rejects(installAsOnDisk({ ...base, lock, beforeReplace: () => writeFileSync(lockFile, editedLock) }),
    (error: unknown) => error instanceof VersionConflictError && error.file === lockFile);
  assert.equal(readFileSync(lockFile, "utf8"), editedLock);
  assert.equal(existsSync(join(home.clone, ".spex")), false, "[environments-7] no install directory created");
  const report = await installAsOnDisk({ ...base, lock });
  assert.deepEqual(report, { installed: ["acme/kit"], missingPaths: [], unchanged: false, engineKept: [] });

  // Every selected file with its bytes and executable flag, under the
  // root's `.spex/`, whose `.gitignore` ignores everything in it
  // (environments-26).
  assert.equal(readFileSync(join(home.clone, ".spex", ".gitignore"), "utf8"), "*\n");
  const root = join(home.clone, ".spex", "packages", "acme", "kit");
  for (const file of lock.packages["acme/kit"]!.files) {
    const installed = join(root, ...file.path.split("/"));
    assert.equal(sha256Hex(readFileSync(installed)), file.sha256, file.path);
    assert.equal(file.executable, file.path.endsWith("/same-x.sh"), file.path);
    if (process.platform !== "win32") assert.equal((statSync(installed).mode & 0o100) !== 0, file.executable, file.path);
  }
  // Each distinct file once in the store, read-only, whichever paths
  // and executable flags select it; each installed file an ordinary
  // writable file sharing nothing with the store.
  const same = sha256Hex("same bytes\n");
  const distinct = new Set(lock.packages["acme/kit"]!.files.map((file) => file.sha256));
  assert.deepEqual(new Set(home.store.keys()), distinct);
  assert.equal(existsSync(join(home.store.root, "x")), false, "no executable copy apart");
  const stored = statSync(home.store.pathOf(same));
  const modeMask = process.platform === "win32" ? 0o600 : 0o777;
  assert.equal(stored.mode & modeMask, 0o444 & modeMask, "a stored file is read-only");
  for (const [name, mode] of [["same-a.txt", 0o644], ["same-b.txt", 0o644], ["same-x.sh", 0o755]] as const) {
    const installed = statSync(join(root, "skills/tidy", name));
    assert.notEqual(installed.ino, stored.ino, `${name} is a copy, no link into the store`);
    assert.equal(installed.nlink, 1, `${name} shares its bytes with no other file`);
    assert.equal(installed.mode & modeMask, mode & modeMask, `${name} is an ordinary writable file`);
  }

  // A wrong digest installs nothing and is reported.
  const before = snapshot(join(home.clone, ".spex", "packages"));
  const tampered = structuredClone(lock);
  tampered.packages["acme/kit"]!.files.find((file) => file.path === "skills/tidy/other.txt")!.sha256 = "0".repeat(64);
  await assert.rejects(installAsOnDisk({ ...base, lock: tampered }), (error: unknown) =>
    error instanceof InstallError && error.packageName === "acme/kit" && /other\.txt/.test(error.message));
  assert.deepEqual(snapshot(join(home.clone, ".spex", "packages")), before);
  // A store lacking every file takes the release archive at the locked
  // checksum; a file in it that differs from the lock's digest is stored
  // by no path, and the install fails naming it.
  const fresh = makeHome("me/kit-spex");
  mkdirSync(fresh.clone, { recursive: true });
  writeFileSync(join(fresh.clone, "spex.yaml"), text);
  await writeLock(join(fresh.clone, "spex.lock"), tampered);
  // Let the version record agree with the bad lock, so verification of
  // the archive itself must catch the substituted digest.
  const route = "/api/v1/packages/acme/kit/1.0.0";
  const version = await client.version("acme/kit", "1.0.0");
  version.files!.find((file) => file.path === "skills/tidy/other.txt")!.sha256 = "0".repeat(64);
  registry.script.answer(route, { status: 200, body: version });
  registry.script.clearRequests();
  await assert.rejects(installAsOnDisk({ ...base, root: fresh.clone, store: fresh.store, cache: fresh.cache, git: gitSource(fresh.cache), lock: tampered }), (error: unknown) =>
    error instanceof InstallError && error.packageName === "acme/kit" && /archive content differs from the registry's record.*other\.txt.*retry/.test(error.message) && !/restore spex\.lock/.test(error.message));
  registry.script.answer(route, null);
  assert.ok(registry.script.requests.includes("GET /api/v1/packages/acme/kit/1.0.0/download"), "the release archive is taken");
  assert.equal(registry.script.requests.some((line) => line.endsWith("/other.txt")), false, "no raw download is taken");
  assert.equal(fresh.store.has("0".repeat(64)), false, "[environments-72] the differing file is not stored");
  assert.equal(existsSync(join(fresh.clone, ".spex", "packages")), false, "[environments-72] nothing is installed");

  // Atomic: a failure between fetch and replace leaves the last files whole.
  const newer = locked(await resolveText(home.clone, requestsYaml({ "acme/kit": { version: "1.1.0" } })));
  const primaryFailure = new Error("power cut");
  await assert.rejects(installAsOnDisk({ ...base, lock: newer, beforeReplace: () => { throw primaryFailure; } }),
    (error: unknown) => error instanceof InstallError && error.cause === primaryFailure);
  assert.deepEqual(snapshot(join(home.clone, ".spex", "packages")), before);
  assert.deepEqual(existsSync(join(home.cache, "staging")) ? readdirSync(join(home.cache, "staging")) : [], []);

  // A file leaves the store only when no lock on the device selects it.
  writeFileSync(join(home.clone, "spex.yaml"), text);
  const peerHome = cloneOf(home, "me/peer-spex");
  const peerLock = locked(await resolveText(peerHome, requestsYaml({ "acme/peer": { version: "1.0.0" } })));
  await installAsOnDisk({ ...base, root: peerHome, lock: peerLock });
  assert.deepEqual(home.store.gc(lockStoreKeys([lock, newer, peerLock])), []);
  const removed = home.store.gc(lockStoreKeys([peerLock]));
  for (const sha of distinct) assert.equal(removed.includes(sha), sha !== same, "every file no lock selects leaves, and no other");
  assert.ok(home.store.has(same), "a file another lock selects stays");
  // An installed tree reads whole after its store files are removed.
  assert.deepEqual(snapshot(join(home.clone, ".spex", "packages")), before);

  // cache/ may be deleted: an install that needs it rebuilds it.
  rmSync(home.cache, { recursive: true, force: true });
  rmSync(join(home.clone, ".spex", "packages"), { recursive: true, force: true });
  registry.script.clearRequests();
  const rebuilt = await installAsOnDisk({ ...base, lock });
  // Half the files or fewer missing: fetched as raw files.
  assert.ok(registry.script.requests.includes("GET /acme/kit/1.0.0/skills/tidy/other.txt"), JSON.stringify(registry.script.requests));
  assert.equal(rebuilt.unchanged, false);
  assert.ok(existsSync(join(home.cache, "registry", cacheFolderOf(registry.url), "acme", "kit", "1.0.0.json")));
  assert.deepEqual(snapshot(join(home.clone, ".spex", "packages")), before);

  // A changed spex.yaml marks the lock stale: nothing new is installed.
  const edited = await setRequest(join(home.clone, "spex.yaml"), "acme/peer", { version: "^1.0.0" });
  assert.match(edited.text, /^# The environment's requests\.\n/);
  assert.deepEqual(Object.keys(edited.requests.packages), ["acme/kit", "acme/peer"]);
  const stale = await installAsOnDisk({ ...base, lock: newer });
  assert.equal(stale.installed.length, 0);
  assert.ok(stale.stale?.some((reason) => /spex\.yaml changed/.test(reason)));
  assert.deepEqual(snapshot(join(home.clone, ".spex", "packages")), before);
});

test("environments-21: two environments hold independent copies, an update fetches only what the store lacks, and a stored file changed behind the store installs nothing", async () => {
  const kept = Object.fromEntries([1, 2, 3, 4].map((n) => [`skills/pair/kept-${n}.txt`, `kept ${n}\n`]));
  const shared = { ...kept, "skills/pair/shared.txt": "shared\n", "skills/pair/run.sh": { data: "echo shared\n", executable: true } };
  await publish(manifestOf("acme/pair", "1.0.0", ["skills/pair"]), { ...skillFiles("pair", "first"), ...shared });
  await publish(manifestOf("acme/pair", "1.1.0", ["skills/pair"]), { ...skillFiles("pair", "second"), ...shared, "skills/pair/added.txt": "added\n" });
  const home = makeHome("me/one-spex");
  const environment = (key: string) => ({ root: cloneOf(home, key), store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null });
  const installAt = async (key: string, version: string): Promise<Lock> => {
    const lock = locked(await resolveText(cloneOf(home, key), requestsYaml({ "acme/pair": { version } })));
    await writeLock(join(cloneOf(home, key), "spex.lock"), lock);
    registry.script.clearRequests();
    assert.deepEqual((await installAsOnDisk({ ...environment(key), lock })).installed, ["acme/pair"]);
    return lock;
  };
  /** The registry's requests since they were last cleared. */
  const requests = (): string[] => [...registry.script.requests];
  const fileOf = (key: string, name: string): string => join(cloneOf(home, key), ".spex", "packages", "acme", "pair", "skills", "pair", name);
  const first = await installAt("me/one-spex", "1.0.0");
  await installAt("me/two-spex", "1.0.0");
  assert.deepEqual(requests(), [], "[environments-7] a second environment installs from the store alone");

  // An edit in one environment, and its tree's removal, reach neither
  // the other environment nor the store.
  const stored = home.store.pathOf(sha256Hex("shared\n"));
  writeFileSync(fileOf("me/one-spex", "shared.txt"), "edited\n");
  assert.equal(readFileSync(fileOf("me/two-spex", "shared.txt"), "utf8"), "shared\n", "[environments-7] the other environment's file is as it was");
  assert.equal(readFileSync(stored, "utf8"), "shared\n", "[environments-7] the stored file is as it was");
  rmSync(join(cloneOf(home, "me/one-spex"), ".spex"), { recursive: true, force: true });
  assert.equal(readFileSync(fileOf("me/two-spex", "shared.txt"), "utf8"), "shared\n", "[environments-7] a removed tree leaves the other environment's file");
  assert.equal(readFileSync(stored, "utf8"), "shared\n", "[environments-7] and the stored file");
  registry.script.clearRequests();
  assert.deepEqual((await installAsOnDisk({ ...environment("me/one-spex"), lock: first })).installed, ["acme/pair"]);
  assert.deepEqual(requests(), [], "[environments-7] the tree is built again from stored bytes");
  assert.equal(readFileSync(fileOf("me/one-spex", "shared.txt"), "utf8"), "shared\n");

  // An update fetches only the files the store lacks.
  const second = await installAt("me/one-spex", "1.1.0");
  const fetched = requests().filter((request) => request.startsWith("GET /acme/pair/1.1.0/"));
  assert.deepEqual(new Set(fetched), new Set(["meta.yaml", "skills/pair/SKILL.md", "skills/pair/added.txt"].map((path) => `GET /acme/pair/1.1.0/${path}`)),
    "[environments-7] only the files the store lacks are fetched");

  // A stored file changed behind the store is never installed: it is
  // removed and reported, and the next install fetches it again.
  const added = home.store.pathOf(sha256Hex("added\n"));
  chmodSync(added, 0o644);
  writeFileSync(added, "changed\n");
  const third = cloneOf(home, "me/three-spex");
  mkdirSync(third, { recursive: true });
  writeFileSync(join(third, "spex.yaml"), requestsYaml({ "acme/pair": { version: "1.1.0" } }));
  await writeLock(join(third, "spex.lock"), second);
  await assert.rejects(installAsOnDisk({ ...environment("me/three-spex"), lock: second }), (error: unknown) =>
    error instanceof InstallError && error.packageName === "acme/pair" && /added\.txt no longer matched/.test(error.message));
  assert.equal(existsSync(join(third, ".spex", "packages")), false, "[environments-72] nothing is installed");
  assert.deepEqual(existsSync(join(home.cache, "staging")) ? readdirSync(join(home.cache, "staging")) : [], [], "[environments-7] no staged tree stays");
  assert.equal(existsSync(added), false, "[environments-72] the stored file that no longer matches is removed");
  registry.script.clearRequests();
  assert.deepEqual((await installAsOnDisk({ ...environment("me/three-spex"), lock: second })).installed, ["acme/pair"]);
  assert.deepEqual(requests().filter((request) => request.startsWith("GET /acme/pair/1.1.0/skills/")), ["GET /acme/pair/1.1.0/skills/pair/added.txt"], "[environments-72] the next install fetches it again");
  assert.equal(readFileSync(fileOf("me/three-spex", "added.txt"), "utf8"), "added\n");
});

test("environments-21: obsolete-tree cleanup cannot fail a committed install or prevent its exports", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, async (t) => {
  await publish(manifestOf("acme/cleanup-kit", "1.0.0", ["skills/tidy"]), skillFiles("tidy", "old release"));
  await publish(manifestOf("acme/cleanup-kit", "1.1.0", ["skills/tidy"]), skillFiles("tidy", "new release"));
  const home = makeHome("me/cleanup-spex");
  const scratch = scratchDir("spex-cleanup-export-");
  const workingFolder = join(scratch, "project");
  const { git } = hermeticGit(scratch);
  git(scratch, ["init", "--quiet", "-b", "main", workingFolder]);
  const base = { root: home.clone, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null };
  const installAndExport = async (lock: Lock) => {
    const report = await installAsOnDisk({ ...base, lock });
    await exportEnvironment({ root: home.clone, lock, workingFolder, userHome: null, agents: ["claude", "codex"] });
    return report;
  };
  const first = locked(await resolveText(home.clone, requestsYaml({ "acme/cleanup-kit": { version: "1.0.0" } })));
  await writeLock(join(home.clone, "spex.lock"), first);
  await installAndExport(first);
  const folder = join(home.clone, ".spex/packages/acme/cleanup-kit/skills/tidy");
  const oldMode = statSync(folder).mode & 0o777;
  // Restore only this test's directories, including the moved old tree,
  // even if an assertion fails before ordinary scratch cleanup runs.
  const restore = (dir: string): void => {
    chmodSync(dir, 0o700);
    for (const name of readdirSync(dir)) {
      const child = join(dir, name);
      if (lstatSync(child).isDirectory()) restore(child);
    }
  };
  try {
    chmodSync(folder, 0o555);
    const diagnostics = t.mock.method(console, "error", () => {});
    const next = locked(await resolveText(home.clone, requestsYaml({ "acme/cleanup-kit": { version: "1.1.0" } })));
    await writeLock(join(home.clone, "spex.lock"), next);
    const report = await installAndExport(next);
    assert.deepEqual(report.installed, ["acme/cleanup-kit"]);
    assert.equal(report.unchanged, false);
    for (const file of next.packages["acme/cleanup-kit"]!.files) {
      assert.equal(sha256Hex(readFileSync(join(home.clone, ".spex/packages/acme/cleanup-kit", file.path))), file.sha256);
    }
    for (const dir of [join(home.clone, ".spex", "skills"), join(workingFolder, ".claude/skills"), join(workingFolder, ".agents/skills")]) {
      assert.match(readFileSync(join(dir, "tidy/SKILL.md"), "utf8"), /new release/);
    }
    const obsolete = readdirSync(join(home.cache, "trash"));
    assert.equal(obsolete.length, 1, "the failed garbage collection retains its obsolete tree");
    const retained = join(home.cache, "trash", obsolete[0]!, "acme/cleanup-kit/skills/tidy");
    assert.match(readFileSync(join(retained, "SKILL.md"), "utf8"), /old release/);
    assert.equal(statSync(retained).mode & 0o777, 0o555);
    const diagnostic = diagnostics.mock.calls.map((call) => String(call.arguments[0]))
      .find((message) => message.includes(join(home.cache, "trash", obsolete[0]!)));
    assert.ok(diagnostic, "the retained tree is named in the cleanup diagnostic");
    assert.match(diagnostic, /could not be removed:.*(?:EACCES|EPERM|ENOTEMPTY)/);
    // The current installation does not inherit the old tree's mode.
    assert.equal(statSync(folder).mode & 0o777, oldMode);
  } finally {
    restore(home.root);
  }
});

test("environments-21: a path source is used in place per working folder, missing reported, its manifest change stale", async () => {
  await publishSimple("acme/solid", "1.0.0");
  const home = makeHome("acme/proj-spex");
  const local = (folder: string, version: string, note: string, withTidy = true): Promise<string> => makeRelease(
    join(folder, "tools", "local"),
    manifestOf("acme/local", version, withTidy ? ["playbooks/pave", "skills/tidy", "skills/sweep"] : ["playbooks/pave"]),
    { ...playbookFiles("pave"), ...(withTidy ? { ...skillFiles("tidy", note), ...skillFiles("sweep") } : {}) });
  const first = scratchDir("spex-wf-");
  const second = scratchDir("spex-wf-");
  execFileSync("git", ["init", "--quiet", second]);
  const bare = scratchDir("spex-wf-");
  await local(first, "0.1.0", "the first folder's copy");
  await local(second, "0.1.0", "the second folder's copy");
  const text = requestsYaml({ "acme/local": { path: "tools/local" }, "acme/solid": { version: "^1.0.0" } });
  const lock = locked(await resolveText(home.clone, text, { workingFolder: first }));
  assert.deepEqual(lock.packages["acme/local"]!.source, { path: "tools/local", version: "0.1.0", dependencies: {} });
  assert.deepEqual(lock.packages["acme/local"]!.files, []);
  const base = { root: home.clone, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), lock };

  const report = await installAsOnDisk({ ...base, pathRoot: first });
  assert.deepEqual(report.missingPaths, []);
  assert.equal(existsSync(join(home.clone, ".spex", "packages", "acme", "local")), false, "a path source copies nothing");
  assert.equal(moduleLocations(lock, home.clone, first).get("pave")!.module, join(first, "tools/local/playbooks/pave/pave.playbook/pave.registry.mjs"));
  // A second working folder of the same project runs its own copy.
  assert.equal(moduleLocations(lock, home.clone, second).get("pave")!.module, join(second, "tools/local/playbooks/pave/pave.playbook/pave.registry.mjs"));
  await exportEnvironment({ root: home.clone, lock, workingFolder: second, userHome: null, agents: ["claude"] });
  assert.match(readFileSync(join(second, ".claude/skills/tidy/SKILL.md"), "utf8"), /the second folder's copy/);
  // A device whose working folder lacks it reports it missing; the rest installs.
  rmSync(join(home.clone, ".spex", "packages"), { recursive: true, force: true });
  const missing = await installAsOnDisk({ ...base, pathRoot: bare });
  assert.deepEqual(missing.missingPaths, ["acme/local"]);
  assert.ok(existsSync(join(home.clone, ".spex", "packages", "acme", "solid", "meta.yaml")));

  // A changed path-source manifest and a missing selected artifact mark the lock stale.
  await local(first, "0.2.0", "bumped");
  const bumped = await installAsOnDisk({ ...base, pathRoot: first });
  assert.ok(bumped.stale?.some((reason) => /^acme\/local changed in tools\/local: version 0\.1\.0 is now 0\.2\.0$/.test(reason)), JSON.stringify(bumped));
  rmSync(join(first, "tools", "local"), { recursive: true, force: true });
  await local(first, "0.1.0", "", false);
  const lacking = await installAsOnDisk({ ...base, pathRoot: first });
  assert.ok(lacking.stale?.some((reason) => /^acme\/local changed in tools\/local: its main public paths$/.test(reason)), JSON.stringify(lacking));
});

test("environments-21: a private namespace installs with the device's app token and refuses without, naming the spec package", async () => {
  registry.script.setPrivate("vault", new Set(["app-token-1"]));
  const member = new RegistryClient({ url: registry.url, token: async () => "app-token-1" });
  const stranger = new RegistryClient({ url: registry.url, token: async () => "someone-else" });
  const anonymous = new RegistryClient({ url: registry.url });
  await publish(manifestOf("vault/secrets", "1.0.0", ["skills/keep"]), skillFiles("keep"));

  const home = makeHome();
  const text = requestsYaml({ "vault/secrets": { version: "^1.0.0" } });
  const lock = locked(await resolveText(home.clone, text, { through: member }));
  const report = await installAsOnDisk({ root: home.clone, lock, store: home.store, cache: home.cache, registry: member, git: gitSource(home.cache), pathRoot: null });
  assert.deepEqual(report.installed, ["vault/secrets"]);

  const other = makeHome();
  mkdirSync(other.clone, { recursive: true });
  writeFileSync(join(other.clone, "spex.yaml"), text);
  await assert.rejects(installAsOnDisk({ root: other.clone, lock, store: other.store, cache: other.cache, registry: anonymous, git: gitSource(other.cache), pathRoot: null }),
    (error: unknown) => error instanceof InstallError && error.packageName === "vault/secrets" && /vault\/secrets/.test(error.message));
  await assert.rejects(resolveText(other.clone, text, { through: stranger }),
    (error: unknown) => error instanceof RegistryError && error.kind === "not_found" && error.status === 404 && error.packageName === "vault/secrets");
  // One the registry does not list to a reader is its answer, never a
  // conflict of versions (environments-5).
  await assert.rejects(resolveText(other.clone, text, { through: anonymous }),
    (error: unknown) => error instanceof RegistryError && error.kind === "not_found" && error.packageName === "vault/secrets",
    "[environments-5] the registry's answer naming the package");
  // An outage is reported naming what could not be read.
  registry.script.unavailable(1);
  await assert.rejects(resolveText(other.clone, text, { through: member }),
    (error: unknown) => error instanceof RegistryError && error.kind === "unavailable" && error.packageName === "vault/secrets");
});

test("environments-28: the orgs scripted for the device's app token read sorted by name, and every other answer reads as none", async () => {
  const asked = (): number => registry.script.requests.filter((request) => request === "GET /api/v1/account/orgs").length;
  registry.script.setOrgs("publisher-token", [
    { name: "workshop", path: "acme/workshop", role: "developer" },
    { name: "alpha", path: "alpha", role: "owner" },
  ]);
  const publisher = new RegistryClient({ url: registry.url, token: async () => "publisher-token" });
  let before = asked();
  assert.deepEqual(await publisher.orgs(), [
    { name: "alpha", path: "alpha", role: "owner" },
    { name: "workshop", path: "acme/workshop", role: "developer" },
  ]);
  assert.equal(asked() - before, 1, "one request");

  // Another token, or none, is refused 401; an outage answers 500.
  assert.equal(await new RegistryClient({ url: registry.url, token: async () => "someone-else" }).orgs(), null);
  assert.equal(await client.orgs(), null);
  registry.script.unavailable(1);
  assert.equal(await publisher.orgs(), null);

  // An answer delayed a second past the timeout is none, once the
  // timeout has passed.
  registry.script.delayOrgs(ORGS_TIMEOUT_MS + 1_000);
  try {
    before = asked();
    const started = Date.now();
    assert.equal(await publisher.orgs(), null);
    const waited = Date.now() - started;
    assert.ok(waited >= ORGS_TIMEOUT_MS - 50 && waited < ORGS_TIMEOUT_MS + 1_000, `waited ${waited} ms`);
    assert.equal(asked() - before, 1, "one request");
  } finally {
    registry.script.delayOrgs(0);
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

test("environments-5, environments-3: a lock's registry is kept only as an instance's canonical origin — another spelling of an origin kept as that origin, a path, a file URL, a user or no URL at all giving way to the registry asked", async () => {
  const scratch = scratchDir("spex-keep-origin-");
  const [r1, r2] = await ownRegistries(scratch, 2);
  try {
    const one = new RegistryClient({ url: r1.url });
    await publishRelease(r1.publisher("acme"), await makeRelease(join(scratch, "same"), manifestOf("acme/same", "1.0.0", ["skills/same"]), skillFiles("same")));
    const home = makeHome();
    const text = requestsYaml({ "acme/same": { version: "^1.0.0" } });
    const resolveAt = async (previous?: Lock): Promise<Lock> => locked(await resolve({
      requests: parseRequests(text), requestsText: text, registry: one, pathRoot: null, git: gitSource(home.cache), ...(previous ? { previous } : {}),
    }));
    const first = await resolveAt();
    assert.equal(registrySourceOf(first, "acme/same").registry, r1.url);
    /** The same lock, its release recorded at `registry`. */
    const recording = (registry: string): Lock => {
      const copy = structuredClone(first);
      (copy.packages["acme/same"]!.source as RegistrySourceLock).registry = registry;
      return copy;
    };
    const port = new URL(r2.url).port;
    r2.script.clearRequests();

    // Another spelling of the second's origin, for the release the first
    // reproduces at that version and checksum, is kept as the second's
    // canonical origin (environments-5, environments-3).
    for (const spelling of [`HTTP://127.0.0.1:${port}/`, `http://127.0.0.1:0${port}`]) {
      const kept = await resolveAt(recording(spelling));
      assert.deepEqual(registrySourceOf(kept, "acme/same"), { ...registrySourceOf(first, "acme/same"), registry: r2.url }, spelling);
    }

    // A recorded registry that names no origin is not kept: the
    // resolution records the registry it asked (environments-3).
    for (const recorded of [`${r2.url}/api/v1`, "file:///srv/registry", `http://reader@127.0.0.1:${port}`, "_"]) {
      const asked = await resolveAt(recording(recorded));
      assert.deepEqual(registrySourceOf(asked, "acme/same"), registrySourceOf(first, "acme/same"), recorded);
    }
    assert.deepEqual(r2.script.requests, [], "the recorded registry is asked nothing");
  } finally {
    await Promise.all([r1.close(), r2.close()]);
  }
});

test("environments-7: an install takes each registry package from the first registry serving its locked checksum", async () => {
  const scratch = scratchDir("spex-candidates-");
  const [r1, r2, r3] = await ownRegistries(scratch, 3);
  try {
    const [one, two, three] = [r1, r2, r3].map((registry) => new RegistryClient({ url: registry.url })) as [RegistryClient, RegistryClient, RegistryClient];
    // The first holds `acme/kept` and `acme/both`; the second neither; the
    // third `acme/kept` as another release at that version, and `acme/both`
    // as the first holds it.
    const keptRelease = await makeRelease(join(scratch, "kept"), manifestOf("acme/kept", "1.0.0", ["skills/kept"]), {
      ...skillFiles("kept"),
      "skills/kept/notes.txt": "kept notes\n",
    });
    await publishRelease(r1.publisher("acme"), keptRelease);
    await publish(manifestOf("acme/kept", "1.0.0", ["skills/kept"]), skillFiles("kept", "another release"), r3.publisher("acme"));
    const bothRelease = await makeRelease(join(scratch, "both"), manifestOf("acme/both", "1.0.0", ["skills/both"]), skillFiles("both"));
    await publishRelease(r1.publisher("acme"), bothRelease);
    await publishRelease(r3.publisher("acme"), bothRelease);

    const text = requestsYaml({ "acme/kept": { version: "1.0.0" }, "acme/both": { version: "1.0.0" } });
    const home = makeHome();
    const lock = locked(await resolveText(home.clone, text, { through: one }));
    await writeLock(join(home.clone, "spex.lock"), lock);
    const kept = registrySourceOf(lock, "acme/kept");
    const both = registrySourceOf(lock, "acme/both");
    /** A home of its own holding the environment's files, sharing `cache`
     * where given. */
    const homeWith = (cache?: string): Home => {
      const made = makeHome();
      mkdirSync(made.clone, { recursive: true });
      cpSync(join(home.clone, "spex.yaml"), join(made.clone, "spex.yaml"));
      cpSync(join(home.clone, "spex.lock"), join(made.clone, "spex.lock"));
      return cache === undefined ? made : { ...made, cache };
    };
    const installAt = (at: Home, registries: readonly RegistrySource[], asked: RegistrySourceLock[] = []) => installAsOnDisk({
      root: at.clone, lock, store: at.store, cache: at.cache, registry: one, git: gitSource(at.cache), pathRoot: null,
      registries: (source) => { asked.push(source); return registries; },
    });
    const clear = (): void => { for (const registry of [r1, r2, r3]) registry.script.clearRequests(); };
    const version = (name: string): string => `GET /api/v1/packages/${name}/1.0.0`;
    const download = (name: string): string => `GET /api/v1/packages/${name}/1.0.0/download`;
    const installedAsLocked = (at: Home): void => {
      for (const name of ["acme/both", "acme/kept"]) {
        for (const file of lock.packages[name]!.files) {
          assert.equal(sha256Hex(readFileSync(join(at.clone, ".spex", "packages", ...name.split("/"), ...file.path.split("/")))), file.sha256, `${name} ${file.path}`);
        }
      }
    };

    // Asked in turn — the second lacking both, the third holding `acme/kept`
    // at another checksum — each spec package comes from the first
    // registry serving its locked checksum: `acme/both` from the third,
    // `acme/kept` from the first, the third's other release fetched not.
    clear();
    const asked: RegistrySourceLock[] = [];
    const report = await installAt(home, [two, three, one], asked);
    assert.deepEqual(report.installed, ["acme/both", "acme/kept"]);
    assert.deepEqual(asked, [both, kept]);
    installedAsLocked(home);
    assert.deepEqual(r2.script.requests, [version("acme/both"), version("acme/kept")]);
    assert.deepEqual(r3.script.requests, [version("acme/both"), download("acme/both"), version("acme/kept")]);
    assert.deepEqual(r1.script.requests, [version("acme/kept"), download("acme/kept")]);

    // The cache holds each registry's answer under that registry's folder,
    // and each archive under the checksum it was verified at.
    const resourceAt = (registry: StandinRegistry, cache: string, name: string): string => join(cache, "registry", cacheFolderOf(registry.url), ...name.split("/"), "1.0.0.json");
    const archivesOf = (cache: string, name: string): string[] => readdirSync(join(cache, "archives", ...name.split("/"), "1.0.0")).sort();
    for (const [registry, name] of [[r1, "acme/kept"], [r3, "acme/kept"], [r3, "acme/both"]] as const) assert.ok(existsSync(resourceAt(registry, home.cache, name)), `${registry.url} ${name}`);
    assert.notEqual(JSON.parse(readFileSync(resourceAt(r3, home.cache, "acme/kept"), "utf8")).checksum, kept.checksum);
    assert.ok(!existsSync(join(home.cache, "registry", cacheFolderOf(r2.url))), "a registry lacking the release leaves nothing cached");
    assert.deepEqual(archivesOf(home.cache, "acme/kept"), [`${kept.checksum}.tgz`]);
    assert.deepEqual(archivesOf(home.cache, "acme/both"), [`${both.checksum}.tgz`]);

    // A home sharing that cache: an answer cached with the locked checksum
    // and an archive cached at it serve without a request, an answer
    // cached with another checksum is asked again.
    clear();
    const sharing = homeWith(home.cache);
    await installAt(sharing, [two, three, one]);
    installedAsLocked(sharing);
    assert.deepEqual(r1.script.requests, []);
    assert.deepEqual(r3.script.requests, [version("acme/kept")]);
    assert.deepEqual(r2.script.requests, [version("acme/both"), version("acme/kept")]);

    // An outage moves on as well.
    clear();
    r2.script.unavailable(1);
    const afterOutage = homeWith();
    assert.deepEqual((await installAt(afterOutage, [two, one])).installed, ["acme/both", "acme/kept"]);
    installedAsLocked(afterOutage);
    assert.deepEqual(r2.script.requests, [version("acme/both"), version("acme/kept")]);
    assert.deepEqual(r1.script.requests, [version("acme/both"), download("acme/both"), version("acme/kept"), download("acme/kept")]);

    // Where none serves it at the locked checksum, the install fails naming
    // the spec package and each registry's answer, and installs nothing.
    const unserved = homeWith();
    await assert.rejects(installAt(unserved, [two, three]), (error: unknown) => {
      assert.ok(error instanceof InstallError, String(error));
      assert.equal(error.packageName, "acme/kept");
      assert.match(error.message, /^acme\/kept 1\.0\.0: no registry has it as spex\.lock records it: /);
      assert.ok(error.message.includes(`${new URL(r2.url).host}: not found`), error.message);
      assert.ok(error.message.includes(`${new URL(r3.url).host} has it, but its format or archive checksum differs from spex.lock`), error.message);
      return true;
    });
    assert.equal(existsSync(join(unserved.clone, ".spex", "packages")), false);

    // cache/ deleted, an install that needs it rebuilds it in that layout.
    rmSync(home.cache, { recursive: true, force: true });
    const rebuilt = homeWith(home.cache);
    await installAt(rebuilt, [two, three, one]);
    installedAsLocked(rebuilt);
    assert.ok(existsSync(resourceAt(r1, home.cache, "acme/kept")));
    assert.deepEqual(archivesOf(home.cache, "acme/kept"), [`${kept.checksum}.tgz`]);
  } finally {
    await Promise.all([r1.close(), r2.close(), r3.close()]);
  }
});

test("environments-7: two registries at one loopback host and port, apart by scheme alone, cache their answers apart, so one's answer never counts for the other", async () => {
  const scratch = scratchDir("spex-scheme-cache-");
  const [r1, r2] = await ownRegistries(scratch, 2);
  try {
    const one = new RegistryClient({ url: r1.url });
    const two = new RegistryClient({ url: r2.url });
    // The first holds the release the lock records; the second another
    // release at that version, answering as `https` at the first's host
    // and port, so the two registries' instances share one folder.
    const manifest = manifestOf("acme/kept", "1.0.0", ["skills/kept"]);
    await publishRelease(r1.publisher("acme"), await makeRelease(join(scratch, "kept"), manifest, skillFiles("kept")));
    await publish(manifest, skillFiles("kept", "another release"), r2.publisher("acme"));
    const secure = `https://127.0.0.1:${new URL(r1.url).port}`;
    assert.equal(instanceFolder(secure), instanceFolder(r1.url));
    const apart: RegistrySource = {
      url: secure,
      index: (name) => two.index(name),
      version: (name, version) => two.version(name, version),
      file: (name, version, path) => two.file(name, version, path),
      archive: (name, version) => two.archive(name, version),
      publish: (name, version, tgz) => two.publish(name, version, tgz),
      search: (query) => two.search(query),
    };

    const text = requestsYaml({ "acme/kept": { version: "1.0.0" } });
    const home = makeHome();
    const lock = locked(await resolveText(home.clone, text, { through: one }));
    await writeLock(join(home.clone, "spex.lock"), lock);
    const kept = registrySourceOf(lock, "acme/kept");
    const installAt = (at: Home) => installAsOnDisk({
      root: at.clone, lock, store: at.store, cache: at.cache, registry: one, git: gitSource(at.cache), pathRoot: null,
      registries: () => [apart, one],
    });
    const clear = (): void => { for (const registry of [r1, r2]) registry.script.clearRequests(); };
    const version = "GET /api/v1/packages/acme/kept/1.0.0";

    // Asked first, the `https` registry answers another checksum and the
    // `http` one serves the release; each answer is cached apart, under
    // its scheme's folder.
    clear();
    assert.deepEqual((await installAt(home)).installed, ["acme/kept"]);
    const cachedAt = (url: string): string => (JSON.parse(readFileSync(join(home.cache, "registry", cacheFolderOf(url), "acme", "kept", "1.0.0.json"), "utf8")) as { checksum: string }).checksum;
    assert.equal(cachedAt(r1.url), kept.checksum);
    assert.notEqual(cachedAt(secure), kept.checksum);
    assert.deepEqual(r2.script.requests, [version]);

    // A home sharing that cache: the `https` registry's own answer, at
    // another checksum, has it asked again, the `http` one's answer and
    // archive serving with no request; the `http` answer never counts for
    // the `https` registry.
    clear();
    const sharing = { ...makeHome(), cache: home.cache };
    mkdirSync(sharing.clone, { recursive: true });
    for (const file of ["spex.yaml", "spex.lock"]) cpSync(join(home.clone, file), join(sharing.clone, file));
    assert.deepEqual((await installAt(sharing)).installed, ["acme/kept"]);
    assert.deepEqual(r2.script.requests, [version]);
    assert.deepEqual(r1.script.requests, []);
  } finally {
    await Promise.all([r1.close(), r2.close()]);
  }
});

test("environments-12: a registry answering invalid_token, token_revoked or reauth_required reports the token it refused and fails the call; token_expired, another 401 and a call without a token report none", async () => {
  const scratch = scratchDir("spex-refused-");
  const [registryAt, spare] = await ownRegistries(scratch, 2);
  try {
    const release = await makeRelease(join(scratch, "open"), manifestOf("acme/open", "1.0.0", ["skills/open"]), skillFiles("open"));
    await publishRelease(registryAt.publisher("acme"), release);
    await publishRelease(spare.publisher("acme"), release);
    const reported: [string, string][] = [];
    const presenting = (registry: StandinRegistry, token: string | null): RegistryClient =>
      new RegistryClient({ url: registry.url, token: async () => token, refused: (refused, code) => { reported.push([refused, code]); } });
    const failedAs = (kind: string, code?: string) => (error: unknown): boolean => {
      assert.ok(error instanceof RegistryError, String(error));
      assert.equal(error.kind, kind, error.message);
      assert.equal(error.code, code, error.message);
      return true;
    };

    // Each sign-out code, on every call presenting the token: the call
    // fails, the token it presented and the code reported once per call;
    // the orgs still read as no answer.
    for (const code of ["invalid_token", "token_revoked", "reauth_required"]) {
      const token = `refused-as-${code}`;
      registryAt.script.refuseTokens(token, code);
      const client = presenting(registryAt, token);
      reported.length = 0;
      await assert.rejects(client.index("acme/open"), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      await assert.rejects(client.version("acme/open", "1.0.0"), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      await assert.rejects(client.file("acme/open", "1.0.0", "skills/open/SKILL.md"), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      await assert.rejects(client.archive("acme/open", "1.0.0"), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      await assert.rejects(client.search("open"), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      await assert.rejects(publishRelease(client, release), failedAs(code === "reauth_required" ? "forbidden" : "unauthenticated", code));
      assert.equal(await client.orgs(), null);
      assert.deepEqual(reported, Array.from({ length: 7 }, () => [token, code]), code);
    }

    // A resolution presenting it fails, the refusal reported; an install
    // presenting it there moves on to the next registry serving the
    // release, as it does past a token that cannot be had, which reaches
    // no registry and is reported as no refusal.
    const revoked = "refused-as-token_revoked";
    const home = makeHome();
    const text = requestsYaml({ "acme/open": { version: "^1.0.0" } });
    reported.length = 0;
    await assert.rejects(resolveText(home.clone, text, { through: presenting(registryAt, revoked) }), failedAs("unauthenticated", "token_revoked"));
    assert.deepEqual(reported, [[revoked, "token_revoked"]]);
    const lock = locked(await resolveText(home.clone, text, { through: presenting(registryAt, null) }));
    await writeLock(join(home.clone, "spex.lock"), lock);
    const unhad = new RegistryClient({ url: registryAt.url, token: async () => { throw new Error("the instance could not be reached"); }, refused: () => { reported.push(["", "unhad"]); } });
    registryAt.script.clearRequests();
    await assert.rejects(unhad.index("acme/open"), (error: unknown) => {
      assert.ok(error instanceof RegistryError, String(error));
      assert.equal(error.kind, "unavailable");
      assert.equal(error.packageName, "acme/open");
      assert.match(error.message, /the instance could not be reached/);
      return true;
    });
    assert.deepEqual(registryAt.script.requests, []);
    reported.length = 0;
    const report = await installAsOnDisk({
      root: home.clone, lock, store: home.store, cache: home.cache, registry: presenting(registryAt, revoked), git: gitSource(home.cache), pathRoot: null,
      registries: () => [presenting(registryAt, revoked), unhad, presenting(spare, null)],
    });
    assert.deepEqual(report.installed, ["acme/open"]);
    assert.deepEqual(reported, [[revoked, "token_revoked"]]);

    // An expired access secret fails its call, reporting nothing; so does
    // another 401 — the orgs refused to a token none are scripted for, and
    // to a call without a token, which a public spec package answers.
    registryAt.script.refuseTokens("expired", "token_expired");
    reported.length = 0;
    await assert.rejects(presenting(registryAt, "expired").index("acme/open"), failedAs("unauthenticated", "token_expired"));
    assert.equal(await presenting(registryAt, "unscripted").orgs(), null);
    assert.equal(await presenting(registryAt, null).orgs(), null);
    assert.deepEqual((await presenting(registryAt, null).index("acme/open")).versions.map((entry) => entry.version), ["1.0.0"]);
    assert.deepEqual(reported, []);
  } finally {
    await Promise.all([registryAt.close(), spare.close()]);
  }
});

test("environments-21: a busy install throws the public error without changing the environment", async () => {
  await publishSimple("acme/busy-install", "1.0.0");
  const home = makeHome();
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/busy-install": { version: "1.0.0" } })));
  await writeLock(join(home.clone, "spex.lock"), lock);
  const options = { root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null };
  mkdirSync(join(home.clone, ".spex"), { recursive: true });
  const file = join(home.clone, ".spex", "packages.lock");
  writeFileSync(file, JSON.stringify({ host: "another-machine", pid: 1, createdAt: new Date().toISOString() }));
  const before = snapshot(home.clone);
  const started = Date.now();
  await assert.rejects(installAsOnDisk(options), (error: unknown) => {
    assert.ok(error instanceof InstalledTreeBusyError);
    assert.equal(error.code, "installed_tree_busy");
    assert.equal(error.file, join(home.clone, ".spex", "packages"));
    return true;
  });
  assert.ok(Date.now() - started < 5000, "a busy writer has a bounded wait");
  assert.deepEqual(snapshot(home.clone), before, "the install leaves the writer and environment intact");
  rmSync(file);
  await installAsOnDisk(options);
  assert.ok(existsSync(join(home.clone, ".spex", "packages", "acme", "busy-install", "meta.yaml")), "retry succeeds after the writer finishes");
});

test("environments-21: writer sidecars bound busy waits, recover dead, self and aged holders, and keep fresh live owners", async () => {
  const { hostname } = await import("node:os");
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const { utimesSync } = await import("node:fs");
  await publishSimple("acme/writer-lock", "1.0.0");
  const home = makeHome();
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/writer-lock": { version: "1.0.0" } })));
  await writeLock(join(home.clone, "spex.lock"), lock);
  await installAsOnDisk({ root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null });
  const options = { root: home.clone, lock, workingFolder: home.clone, userHome: null, agents: [] };
  const file = join(home.clone, ".spex", "packages.lock");
  const live = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  const dead = Number(execFileSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }));
  const payload = (host: string, pid: number): string => JSON.stringify({ host, pid, createdAt: new Date(0).toISOString() });
  try {
    assert.ok(live.pid);
    // Age is the observed sidecar's mtime, including records touched by
    // tools; an old payload timestamp cannot retire a fresh live owner.
    for (const [raw, age] of [[payload(hostname(), live.pid), 60_000], [payload("another-machine", live.pid), 0], ["{}", 0]] as const) {
      writeFileSync(file, raw);
      const since = new Date(Date.now() - age);
      utimesSync(file, since, since);
      const before = snapshot(home.clone);
      const started = Date.now();
      await assert.rejects(exportEnvironment(options), (error: unknown) => {
        assert.ok(error instanceof InstalledTreeBusyError);
        assert.equal(error.file, join(home.clone, ".spex", "packages"));
        assert.equal(error.code, "installed_tree_busy");
        return true;
      });
      assert.ok(Date.now() - started < 5000, "a busy writer has a bounded wait");
      assert.deepEqual(snapshot(home.clone), before, "busy means no environment or ownership change");
      assert.equal(readFileSync(file, "utf8"), raw, "the fresh owner's sidecar stays");
      rmSync(file);
    }
    for (const [raw, age] of [
      [payload(hostname(), dead), 0],
      [payload(hostname(), process.pid), 0],
      [payload(hostname(), live.pid), 11 * 60_000],
      [payload("another-machine", live.pid), 11 * 60_000],
      ["{}", 31_000],
    ] as const) {
      writeFileSync(file, raw);
      const since = new Date(Date.now() - age);
      utimesSync(file, since, since);
      await exportEnvironment(options);
      assert.equal(existsSync(file), false, "the recovered sidecar is released by its new owner");
      assert.deepEqual(JSON.parse(readFileSync(join(home.clone, ".agents", "skills", ".spex-exports.json"), "utf8")), { format: 2, skills: ["writer-lock"] });
    }
  } finally {
    const exited = once(live, "exit");
    live.kill();
    await exited;
    rmSync(file, { force: true });
  }
});

test("environments-100: a host's placement names what stands in the place of a file it keeps, places no skill beside it and goes on once it is gone", async () => {
  await publishSimple("acme/kept-file", "1.0.0");
  const cases: [file: string, kind: string][] = [".claude/skills/.spex-exports.json", ".spex/placed.json", ".gitattributes", ".git/info/exclude"].map((file) => [file, "a folder"]);
  if (process.platform !== "win32") cases.push([".spex/placed.json", "a link to a folder"], [".gitattributes", "neither a file nor a folder"]);
  for (const [file, kind] of cases) {
    const home = makeHome();
    const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/kept-file": { version: "1.0.0" } })));
    await writeLock(join(home.clone, "spex.lock"), lock);
    await installAsOnDisk({ root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null });
    const options = { root: home.clone, lock, workingFolder: home.clone, userHome: null, agents: [] };
    const at = join(home.clone, ...file.split("/"));
    rmSync(at, { force: true });
    const folder = kind === "a folder" ? at : join(home.clone, "folder");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "theirs"), "keep me\n");
    if (kind === "a link to a folder") symlinkSync(folder, at);
    if (kind === "neither a file nor a folder") execFileSync("mkfifo", [at]);
    const stood = lstatSync(at).ino;
    mkdirSync(join(home.clone, "specs"), { recursive: true });
    await assert.rejects(exportEnvironment(options), (error) => error instanceof WrongEntryError && error.code === "wrong_entry"
      && error.path === at && error.kind === kind && error.needs === "file", `[environments-99] ${file}, ${kind}`);
    assert.equal(lstatSync(at).ino, stood, `[environments-99] ${file}, ${kind}: what stands there stays`);
    assert.equal(readFileSync(join(folder, "theirs"), "utf8"), "keep me\n", `[environments-99] ${file}, ${kind}: with what it holds`);
    const skill = join(home.clone, ".claude", "skills", "kept-file");
    if (file.endsWith(".spex-exports.json")) assert.equal(existsSync(skill), false, "[environments-99] no skill placed beside it");
    rmSync(at, { recursive: true });
    await exportEnvironment(options);
    assert.ok(existsSync(skill), `${file}: the skill is placed once it is gone`);
  }
});

test("environments-22: a Git file that leads to the exclude file and cannot be read fails a placement and a removal, which name it", async () => {
  await publishSimple("acme/unread-git", "1.0.0");
  const denies = process.platform !== "win32" && process.getuid?.() !== 0;
  for (const above of [false, true]) for (const file of denies ? ["commondir", ".git"] : ["commondir"]) {
    const home = makeHome();
    const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/unread-git": { version: "1.0.0" } })));
    await writeLock(join(home.clone, "spex.lock"), lock);
    await installAsOnDisk({ root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null });
    const options = { root: home.clone, lock, workingFolder: home.clone, userHome: null, agents: [] };
    const top = above ? dirname(home.clone) : home.clone;
    const dotGit = join(top, ".git");
    rmSync(join(home.clone, ".git"), { recursive: true, force: true });
    writeFileSync(dotGit, "gitdir: linked\n");
    mkdirSync(join(top, "linked"));
    const common = join(top, "linked", "commondir");
    if (file === "commondir") mkdirSync(common);
    else chmodSync(dotGit, 0o000);
    const named = `${above ? "../" : ""}${file === "commondir" ? "linked/commondir" : ".git"}`;
    const fails = (error: unknown): boolean => error instanceof PlacementReadError && error.path === named;
    await assert.rejects(exportEnvironment(options), fails, `[environments-107] a placement names ${named}`);
    assert.throws(() => removeExports(home.clone), fails, `[environments-107] a removal names ${named}`);
    if (file === "commondir") rmSync(common, { recursive: true });
    else chmodSync(dotGit, 0o644);
    await exportEnvironment(options);
    assert.match(readFileSync(join(top, "linked", "info", "exclude"), "utf8"), /\.claude\/skills\/unread-git\/$/m, `[environments-107] ${named}: the placement succeeds once it reads`);
  }
});

test("environments-21: an overlapping install and placement preserve the winner's tree, skill marks and ownership records", async () => {
  const { renameSync } = await import("node:fs");
  await publishSimple("acme/overlap-owner", "1.0.0");
  await publishSimple("acme/overlap-owner", "1.1.0");
  const home = makeHome();
  const first = locked(await resolveText(home.clone, requestsYaml({ "acme/overlap-owner": { version: "1.0.0" } })));
  const base = { root: home.clone, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null };
  await writeLock(join(home.clone, "spex.lock"), first);
  await installAsOnDisk({ ...base, lock: first });
  await exportEnvironment({ root: home.clone, lock: first, workingFolder: home.clone, userHome: null, agents: [] });
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/overlap-owner": { version: "1.1.0" } })));
  await writeLock(join(home.clone, "spex.lock"), lock);
  const options = { root: home.clone, lock, workingFolder: home.clone, userHome: null, agents: [] };
  const expected = makeHome();
  mkdirSync(expected.clone, { recursive: true });
  for (const file of ["spex.yaml", "spex.lock"]) cpSync(join(home.clone, file), join(expected.clone, file));
  await installAsOnDisk({ ...base, root: expected.clone, lock });
  await exportEnvironment({ ...options, root: expected.clone, workingFolder: expected.clone });

  let tried = false;
  let winner: Record<string, string> | undefined;
  const childHome = scratchDir("spex-overlap-child-home-");
  const library = new URL("./index.js", import.meta.url).href;
  await assert.rejects(installAsOnDisk({ ...base, lock, beforeReplace: async () => {
    // This install started staging against the previous tree; a second
    // install publishes and places the same lock before it can commit.
    await installAsOnDisk({ ...base, lock });
    await exportEnvironment({ ...options, rename: (from, to) => {
      if (!tried) {
        tried = true;
        const script = `const { exportEnvironment } = await import(${JSON.stringify(library)}); try { await exportEnvironment(JSON.parse(process.argv[1])); process.exitCode = 2; } catch (error) { process.stdout.write(JSON.stringify({ code: error.code, file: error.file })); }`;
        const reply = execFileSync(process.execPath, ["--input-type=module", "-e", script, JSON.stringify(options)], {
          encoding: "utf8", timeout: 60000, env: { ...process.env, SPEX_HOME: childHome },
        });
        assert.deepEqual(JSON.parse(reply), { code: "installed_tree_busy", file: join(home.clone, ".spex", "packages") });
      }
      renameSync(from, to);
    } });
    winner = snapshot(home.clone);
  } }), (error: unknown) => error instanceof VersionConflictError && error.file === join(home.clone, ".spex", "packages"));
  assert.ok(tried, "another process attempted placement while the winner held the lock");
  assert.deepEqual(snapshot(home.clone), winner, "the overtaken install leaves the entire winning project intact");
  for (const folder of [".spex/packages", ".spex/skills", ".agents/skills", ".claude/skills"]) {
    assert.deepEqual(snapshot(join(home.clone, folder)), snapshot(join(expected.clone, folder)), `${folder}: same files and ownership as one install`);
  }
  for (const folder of [".agents", ".claude"]) {
    assert.deepEqual(JSON.parse(readFileSync(join(home.clone, folder, "skills", ".spex-exports.json"), "utf8")), { format: 2, skills: ["overlap-owner"] });
    assert.ok(existsSync(join(home.clone, folder, "skills", "overlap-owner", ".spex-placed")));
  }
});

test("environments-21: active self ownership is kept on nested placement and a replacement sidecar survives release", async () => {
  const { renameSync } = await import("node:fs");
  await publishSimple("acme/sidecar-owner", "1.0.0");
  const home = makeHome();
  const lock = locked(await resolveText(home.clone, requestsYaml({ "acme/sidecar-owner": { version: "1.0.0" } })));
  await writeLock(join(home.clone, "spex.lock"), lock);
  await installAsOnDisk({ root: home.clone, lock, store: home.store, cache: home.cache, registry: client, git: gitSource(home.cache), pathRoot: null });
  const options = { root: home.clone, lock, workingFolder: home.clone, userHome: null, agents: [] };
  const file = join(home.clone, ".spex", "packages.lock");
  const replacement = JSON.stringify({ host: "a-new-owner", pid: 1 });
  let nested: Promise<unknown> | undefined;
  await exportEnvironment({ ...options, rename: (from, to) => {
    if (!nested) {
      const owned = readFileSync(file, "utf8");
      nested = assert.rejects(exportEnvironment(options), InstalledTreeBusyError);
      assert.equal(readFileSync(file, "utf8"), owned, "an active self writer is never reclaimed");
      // A path replacement after acquisition is not ours to release.
      rmSync(file);
      writeFileSync(file, replacement);
    }
    renameSync(from, to);
  } });
  await nested;
  assert.equal(readFileSync(file, "utf8"), replacement, "release checks the creator's ownership receipt");
  rmSync(file);
});
