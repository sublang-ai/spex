// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Recovery and offline conversion through the installed npm archive
// (cli-27/28). Every child uses a scratch SPEX_HOME. The audit preload
// records attempted network access, including attempts a command catches;
// migration also audits reads and writes below its unused Spex home.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import { packFiles } from "./lib/environment/index.js";
import { fileCredentialStore } from "./lib/git-host.js";
import { startStandinRegistry, type StandinRegistry } from "./testing/index.js";
import { installPackedCli, runPackedCli, snapshot, type Ran } from "./testing/packed-cli.test.js";

const SCRATCH = realpathSync(mkdtempSync(join(tmpdir(), "spex-package-upgrade-")));
const HOME = join(SCRATCH, "home");
const AUDIT = join(SCRATCH, "audit.cjs");
const priorHome = process.env.SPEX_HOME;
let cli = "";
let registry: StandinRegistry;
let serial = 0;

type Files = Record<string, string | Buffer>;

function put(root: string, files: Files): void {
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  }
}

function folder(label: string): string {
  const root = join(SCRATCH, `${++serial}-${label}`);
  mkdirSync(root);
  return root;
}

function skill(id: string): string {
  return `---\nname: ${id}\ndescription: Help with ${id}\n---\n\nUse ${id}.\n`;
}

function legacyManifest(): Record<string, unknown> {
  return {
    format: 2, org: "acme", name: "kit", version: "1.2.3", description: "An old release", license: "MIT",
    repository: "https://example.invalid/acme/kit", dependencies: { "absent/dependency": "^1.0.0" },
    "x-review": { keep: true }, provides: ["spec", "skill", "playbook", "applet"],
    artifacts: {
      kit: { kind: "spec", language: "en" }, help: { kind: "skill", language: "en" },
      ship: { kind: "playbook", language: "en", requires: ["help"], "generated-by": { agent: "fixture", model: "fixture" } },
      viewer: { kind: "applet" },
    },
  };
}

function legacyFiles(): Files {
  const spec = (intent: string): string => `# kit: Kit\n\n## Intent\n\n${intent}\n\n## External Behavior\n\n### kit-1\n\nThe kit shall report its result.\n\n## Verification\n\n### kit-2\n\nWhen run, the suite shall verify the result [[kit-1](#kit-1)].\n`;
  return {
    "README.md": "# Kit\n", LICENSE: "Fixture license\n",
    "specs/en/kit.md": spec("The kit."), "specs/fr/kit.md": spec("Le kit."),
    "skills/en/help/SKILL.md": skill("help"),
    "skills/en/help/run.sh": "#!/bin/sh\nprintf 'help\\n'\n",
    "skills/en/help/data.bin": Buffer.from([0, 255, 13, 10]),
    "playbooks/en/ship/ship.md": "# Ship\n\nRead skills/en/help/SKILL.md.\n",
    "playbooks/en/ship/ship.registry.mjs": "throw new Error('release code must never run');\n",
    "applets/viewer/index.html": "<!doctype html><title>Kit</title>\n",
  };
}

function legacy(root: string): void {
  put(root, { ...legacyFiles(), "meta.yaml": stringifyYaml(legacyManifest()) });
}

function environment(root: string, packages: Record<string, unknown>, format = 2): void {
  put(root, { "spex.yaml": stringifyYaml({ format, registry: registry.url, packages }) });
}

/** Last installation, placement and lock bytes that no refusal may touch. */
function standingFiles(root: string): void {
  put(root, {
    "spex.lock": "format: 1\nrequests: old-inputs\npackages:\n  ghost/old:\n    source:\n      version: 99.0.0\n",
    ".spex/packages/acme/kit/keep.txt": "installed bytes\n",
    ".spex/packages/.spex-install.json": "previous installation record\n", ".spex/placed.json": "previous placement record\n",
    ".claude/skills/keep/SKILL.md": skill("keep"), ".agents/skills/keep/SKILL.md": skill("keep"),
    "specs/packages/kit.md": "My edited placed spec\n",
  });
}

async function run(root: string, args: string[], options: { offline?: boolean; noHome?: boolean; home?: string } = {}): Promise<Ran> {
  const audit = join(SCRATCH, `audit-${++serial}.txt`);
  const result = await runPackedCli(cli, root, options.home ?? HOME, args, {
    SPEX_UPGRADE_AUDIT: audit, SPEX_UPGRADE_OFFLINE: options.offline ? "1" : "",
    SPEX_UPGRADE_NO_HOME: options.noHome ? "1" : "",
  }, AUDIT);
  assert.equal(existsSync(audit), false, `spex ${args.join(" ")} attempted prohibited access: ${existsSync(audit) ? readFileSync(audit, "utf8") : ""}`);
  return result;
}

async function refused(root: string, args: string[], patterns: RegExp[], offline = true): Promise<Ran> {
  const before = snapshot(root);
  const ran = await run(root, args, { offline });
  assert.equal(ran.code, 1, `spex ${args.join(" ")}: ${ran.stdout}${ran.stderr}`);
  assert.equal(ran.stdout, "", "a refusal prints its cause only on standard error");
  for (const pattern of patterns) assert.match(ran.stderr, pattern);
  assert.deepEqual(snapshot(root), before, "requests, lock, installed files and placements stay unchanged");
  return ran;
}

function seed(name: string, version: string, format: number, dependencies?: Record<string, string>): void {
  const [org, pkg] = name.split("/");
  const manifest = { format, org, name: pkg, version, dependencies, description: "A registry fixture", license: "MIT",
    ...(format === 3 ? { main: [`skills/${pkg}`] } : { artifacts: { [pkg!]: { kind: "skill", language: "en" } } }),
  };
  const files = { "meta.yaml": stringifyYaml(manifest), [`skills/${format === 3 ? "" : "en/"}${pkg}/SKILL.md`]: skill(pkg!) };
  registry.script.seed(name, version, packFiles(pkg!, Object.entries(files).map(([path, data]) => ({ path, data: Buffer.from(data), executable: false }))));
}

before(async () => {
  process.env.SPEX_HOME = HOME;
  // Audit before loading the packed entry point, then synchronize named
  // ESM imports so library fs/fetch/net calls use the same audit hooks.
  writeFileSync(AUDIT, `
const fs = require('node:fs');
const path = require('node:path');
const append = fs.appendFileSync.bind(fs);
const home = path.resolve(process.env.SPEX_HOME);
function prohibited(message) {
  append(process.env.SPEX_UPGRADE_AUDIT, message + '\\n');
  throw new Error('Prohibited test access: ' + message);
}
function check(value) {
  if (!process.env.SPEX_UPGRADE_NO_HOME) return;
  if (value instanceof URL) value = require('node:url').fileURLToPath(value);
  if (Buffer.isBuffer(value)) value = value.toString();
  if (typeof value !== 'string') return;
  const at = path.resolve(value);
  if (at === home || at.startsWith(home + path.sep)) prohibited('Spex home ' + at);
}
const methods = ['access', 'appendFile', 'chmod', 'chown', 'copyFile', 'cp', 'exists', 'lstat', 'mkdir', 'mkdtemp', 'open', 'opendir', 'readFile', 'readdir', 'readlink', 'realpath', 'rename', 'rm', 'rmdir', 'stat', 'symlink', 'truncate', 'unlink', 'utimes', 'watch', 'writeFile'];
for (const object of [fs, fs.promises]) {
  for (const method of methods.flatMap(name => [name, name + 'Sync']).concat(['createReadStream', 'createWriteStream'])) {
    const original = object[method];
    if (typeof original !== 'function') continue;
    const wrapped = function (...args) {
      check(args[0]);
      if (['copyFile', 'copyFileSync', 'cp', 'cpSync', 'rename', 'renameSync', 'symlink', 'symlinkSync'].includes(method)) check(args[1]);
      return original.apply(this, args);
    };
    if (original.native) wrapped.native = function (...args) { check(args[0]); return original.native.apply(this, args); };
    object[method] = wrapped;
  }
}
if (process.env.SPEX_UPGRADE_OFFLINE) {
  for (const [module, methods] of [
    ['node:http', ['request', 'get']], ['node:https', ['request', 'get']],
    ['node:net', ['connect', 'createConnection']], ['node:tls', ['connect']],
    ['node:dns', ['lookup', 'resolve']],
  ]) for (const method of methods) require(module)[method] = () => prohibited(module + '.' + method);
  require('node:net').Socket.prototype.connect = () => prohibited('Socket.connect');
  globalThis.fetch = () => prohibited('fetch');
}
require('node:module').syncBuiltinESMExports();
`);
  cli = installPackedCli(SCRATCH).cli;
  registry = await startStandinRegistry({ dir: join(SCRATCH, "registry") });
  seed("acme/current", "1.0.0", 3);
  seed("acme/current", "1.9.0", 2);
  seed("acme/old", "1.0.0", 2);
  seed("acme/old", "1.1.0", 1);
});

after(async () => {
  await registry?.close();
  if (priorHome === undefined) delete process.env.SPEX_HOME;
  else process.env.SPEX_HOME = priorHome;
  rmSync(SCRATCH, { recursive: true, force: true });
});

test("cli-27: migrate identifies missing and empty paths before accessing either folder", async () => {
  const root = folder("migration-arguments");
  const options = { offline: true, noHome: true, home: join(root, "unused-home") };
  legacy(join(root, "old"));
  const before = snapshot(root);
  for (const [args, cause] of [
    [[], "missing <source> <destination>"],
    [["old"], "missing <destination>"],
    [["", "new"], "<source> is empty"],
    [["old", ""], "<destination> is empty"],
    [["absent", ""], "<destination> is empty"],
    [["old", "new", "extra"], "unexpected argument extra"],
  ] as const) {
    assert.deepEqual(await run(root, ["migrate", ...args], options), {
      code: 1, stdout: "", stderr: `spex migrate: ${cause}\nUsage: spex migrate <source> <destination>\n`,
    });
    assert.deepEqual(snapshot(root), before);
  }
});

test("cli-27: migrate keeps the supplied paths and warns once about lost manifest comments", async () => {
  const root = folder("migration-comments");
  const options = { offline: true, noHome: true, home: join(root, "unused-home") };
  const source = join(root, "old");
  legacy(source);
  const file = join(source, "meta.yaml");
  const text = readFileSync(file, "utf8").replace("version: 1.2.3", "version: 1.2.3  # keep me");
  writeFileSync(file, "# Hand-written release\n" + text);
  const before = snapshot(source);
  for (const destination of ["./review/kit", join(root, "another copy")]) {
    const ran = await run(root, ["migrate", "./old", destination], options);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(ran.stdout.startsWith(`Migrated acme/kit to ${destination}\n`));
    assert.ok(ran.stdout.includes(`\nReview ${destination}, then replace ./old with the copy`));
    assert.doesNotMatch(ran.stdout, /Comments in meta\.yaml|keep me|Hand-written/);
    assert.deepEqual(ran.stderr.split("\n").filter(line => /comments/i.test(line)), [
      "Warning: Comments in meta.yaml were not kept — copy any you need from the source.",
    ]);
    assert.deepEqual(snapshot(source), before);
  }
  assert.equal(existsSync(options.home), false);
});

test("cli-27: migrate resolves invoking-relative paths, copies bytes and reports the entire conversion offline without a home", async () => {
  const root = folder("migrate");
  const source = join(root, "old");
  const destination = join(root, "new");
  const home = join(SCRATCH, "unused-migration-home");
  legacy(source);
  if (process.platform !== "win32") chmodSync(join(source, "skills/en/help/run.sh"), 0o755);
  const before = snapshot(source);
  registry.script.clearRequests();
  const ran = await run(root, ["migrate", "old", "new"], { offline: true, noHome: true, home });
  assert.equal(ran.code, 0, ran.stdout + ran.stderr);
  assert.equal(ran.stderr, "Warning: Review embedded paths, including references in compiled code. They have not been rewritten.\n"
    + "Warning: Publish the migrated package at a new version.\n");
  assert.doesNotMatch(ran.stdout, /^Warning:/m);
  assert.ok(ran.stdout.startsWith("Migrated acme/kit to new\n"));
  assert.match(ran.stdout, /main.*applets\/viewer.*playbooks\/ship.*spec/);
  const { artifacts, provides, ...preserved } = legacyManifest();
  const removed = ran.stdout.match(/Removed metadata:\n([\s\S]+)\n\nReview new, then replace old with the copy or update the path for acme\/kit in spex\.yaml\.\n$/);
  assert.ok(removed, "removed metadata followed by the next step");
  assert.match(removed[1], /^artifacts:\n  kit:\n    kind: spec\n/);
  assert.deepEqual(parseYaml(removed[1]), { artifacts, provides });
  const main = ["applets/viewer", "playbooks/ship", "spec"];
  const raw = parseYaml(readFileSync(join(destination, "meta.yaml"), "utf8"));
  assert.deepEqual(raw, { ...preserved, format: 3, language: "en", main });
  const mapped = (path: string): string => path === "specs/en/kit.md" ? "spec/kit.md"
    : path === "specs/fr/kit.md" ? "spec/kit.fr.md" : path.replace(/^(skills|playbooks)\/[^/]+\//, "$1/");
  for (const [from, bytes] of Object.entries(legacyFiles())) {
    const to = mapped(from);
    assert.deepEqual(readFileSync(join(destination, to)), Buffer.from(bytes));
    assert.ok(ran.stdout.includes(`${from} -> ${to}`), `reports ${from} -> ${to}`);
    if (process.platform !== "win32") assert.equal(lstatSync(join(destination, to)).mode & 0o111, lstatSync(join(source, from)).mode & 0o111);
  }
  assert.ok(ran.stdout.includes("meta.yaml -> meta.yaml"));
  assert.deepEqual(snapshot(source), before);
  assert.equal(existsSync(home), false);
  assert.equal(existsSync(join(root, "spex.yaml")), false);
  assert.equal(existsSync(join(root, ".spex")), false);
  assert.deepEqual(registry.script.requests, []);
});

test("cli-16: publish recognizes a migrated sibling before suggesting an identity edit", async () => {
  const root = folder("migration-sibling");
  const source = "spex-packages/acme/kit";
  const copy = "spex-packages/acme/kit-format3";
  legacy(join(root, source));
  environment(root, {});
  const migrated = await run(root, ["migrate", source, copy], { offline: true, noHome: true });
  assert.equal(migrated.code, 0, migrated.stderr);
  await refused(root, ["publish", "--dry-run"], [/acme\/kit, acme\/kit-format3/, /spex publish <org>\/<pkg>/]);
  await refused(root, ["publish", "acme/kit", "--dry-run"], [/uses format 2/, /replace the old folder/]);
  for (const flags of [["--dry-run"], []]) {
    const ran = await refused(root, ["publish", "acme/kit-format3", ...flags], [
      /acme\/kit-format3/, /acme\/kit in format 3/, /review.*replace spex-packages\/acme\/kit with it/, /new version/,
    ]);
    assert.doesNotMatch(ran.stderr, /set name|set org|rename|spex publish acme\/kit/);
  }
  environment(root, { "acme/kit": { path: "elsewhere" } });
  await refused(root, ["publish", "acme/kit-format3", "--dry-run"], [/set name: kit-format3/]);
  environment(root, {});
  renameSync(join(root, source), join(root, "backup"));
  renameSync(join(root, copy), join(root, source));
  const preview = await run(root, ["publish", "--dry-run"]);
  assert.equal(preview.code, 0, preview.stderr);
  assert.match(preview.stdout, /Publishing acme\/kit@1\.2\.3/);
});

test("cli-27: migrate names the supplied source and its single cause before checking the format 2 layout", async () => {
  const root = folder("migration-input");
  const options = { offline: true, noHome: true, home: join(SCRATCH, "unused-input-home") };
  legacy(join(root, "old"));
  const converted = await run(root, ["migrate", "old", "new/kit"], options);
  assert.equal(converted.code, 0, converted.stderr);
  put(root, { "v1/meta.yaml": "format: 1\n", "v1/spec/kit.md": "# Kit\n" });
  const before = snapshot(root);
  for (const [source, cause] of [
    ["new/kit", "is already format 3 — nothing to migrate"],
    ["./v1", "uses format 1 — pass a format 2 release folder"],
    ["new/kit/meta.yaml", "is not a folder — pass a format 2 release folder"],
    ["./absent", "does not exist — check the source path"],
  ]) {
    const ran = await run(root, ["migrate", source, "out"], options);
    assert.equal(ran.code, 1, source);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, `spex migrate: ${source} ${cause}\n`);
    assert.deepEqual(snapshot(root), before, "unchanged source and no partial destination");
  }
  mkdirSync(join(root, "empty"));
  put(root, { "no-manifest/stray.txt": "not a release\n" });
  const cases: [string, string | Buffer | undefined, string][] = [
    ["empty", undefined, "file is missing — add the package manifest"],
    ["no-manifest", undefined, "file is missing — add the package manifest"],
    ["empty-manifest", "", "expected a YAML mapping — fix it, then retry"],
    ["scalar-manifest", "hello\n", "expected a YAML mapping — fix it, then retry"],
    ["sequence-manifest", "[]\n", "expected a YAML mapping — fix it, then retry"],
    ["binary-manifest", Buffer.from([0xff]), "expected UTF-8 YAML — fix it, then retry"],
    ["invalid-yaml", "format: 2\nformat: 3\n", 'repeated key "format" at line 2, column 1 — fix it, then retry'],
    ["missing-format", "{}\n", "missing format — add format: 2"],
    ["quoted-format", 'format: "2"\n', "format must be a number — write format: 2 without quotes"],
    ["newer-format", "format: 4\n", "format 4 is from a newer Spex — update Spex"],
    ["zero-format", "format: 0\n", "format 0 is unsupported — use a format 2 release"],
    ["empty-format", "format:\n", "format has no value — write format: 2"],
    ["null-format", "format: null\n", "format has no value — write format: 2"],
    ["quoted-current-format", 'format: "3"\n', 'format "3" is unsupported — use a format 2 release'],
    ["fractional-format", "format: 2.5\n", "format 2.5 is unsupported — use a format 2 release"],
    ["nan-format", "format: .nan\n", "format NaN is unsupported — use a format 2 release"],
    ["infinite-format", "format: .inf\n", "format Infinity is unsupported — use a format 2 release"],
    ["boolean-format", "format: true\n", "format true is unsupported — use a format 2 release"],
    ["sequence-format", "format: [2]\n", "format [2] is unsupported — use a format 2 release"],
    ["mapping-format", "format: {value: 2}\n", 'format {"value":2} is unsupported — use a format 2 release'],
  ];
  registry.script.clearRequests();
  for (const [source, metadata, cause] of cases) {
    if (metadata !== undefined) put(root, { [`${source}/meta.yaml`]: metadata, [`${source}/sources/stray.txt`]: "not a legacy layout\n" });
    const unchanged = snapshot(root);
    const ran = await run(root, ["migrate", `./${source}`, "out"], options);
    assert.equal(ran.code, 1, source);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, `spex migrate: ./${source}/meta.yaml: ${cause}\n`, source);
    assert.deepEqual(snapshot(root), unchanged, `${source}: unchanged source and no partial destination or staging folder`);
  }
  assert.equal(existsSync(options.home), false);
  assert.deepEqual(registry.script.requests, []);
});

test("cli-27: migrate diagnoses nonregular manifests before sibling reads", async (t) => {
  for (const kind of ["link", "directory", "special file"] as const) {
    await t.test(kind, { skip: kind === "special file" && process.platform === "win32" }, async (subtest) => {
      const root = folder("migration-manifest-kind");
      const options = { offline: true, noHome: true, home: join(root, "unused-home") };
      const file = join(root, "old/meta.yaml");
      put(root, { "old/README.md": "# Kit\n", "old/sources/stray.txt": "outside the legacy layout", "target.yaml": "format: 3\n" });
      if (kind === "link") {
        try { symlinkSync(join(root, "target.yaml"), file, "file"); }
        catch (error) {
          if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) return subtest.skip("Links unavailable");
          throw error;
        }
      } else if (kind === "directory") put(file, { "unread.txt": "not a manifest" });
      else execFileSync("mkfifo", [file]);
      const before = snapshot(root);
      const sibling = join(root, "old/README.md");
      const mode = lstatSync(sibling).mode & 0o777;
      if (process.platform !== "win32" && process.getuid?.() !== 0) chmodSync(sibling, 0);
      registry.script.clearRequests();
      try {
        const ran = await run(root, ["migrate", "./old", "out"], options);
        assert.equal(ran.code, 1);
        assert.equal(ran.stdout, "");
        assert.equal(ran.stderr, `spex migrate: ./old/meta.yaml: is a ${kind} — replace it with a regular format 2 manifest\n`);
      } finally { if (process.platform !== "win32") chmodSync(sibling, mode); }
      assert.deepEqual(snapshot(root), before);
      assert.equal(existsSync(options.home), false);
      assert.deepEqual(registry.script.requests, []);
    });
  }
});

test("cli-27: migrate names source links including a trailing slash and the real-folder remedy works", async (t) => {
  const root = folder("migration-source-link");
  const options = { offline: true, noHome: true, home: join(root, "unused-home") };
  legacy(join(root, "old"));
  try { symlinkSync(join(root, "old"), join(root, "linkkit"), process.platform === "win32" ? "junction" : "dir"); }
  catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) return t.skip("Links unavailable");
    throw error;
  }
  const before = snapshot(root);
  registry.script.clearRequests();
  for (const source of ["linkkit", "linkkit/"]) {
    const ran = await run(root, ["migrate", source, "out"], options);
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, `spex migrate: ${source} is a link — pass the real format 2 release folder\n`);
    assert.deepEqual(snapshot(root), before);
  }
  const corrected = await run(root, ["migrate", "old", "out"], options);
  assert.equal(corrected.code, 0, corrected.stderr);
  assert.equal(parseYaml(readFileSync(join(root, "out/meta.yaml"), "utf8")).format, 3);
  const after = snapshot(root);
  for (const path of Object.keys(after)) if (path.startsWith("out/")) delete after[path];
  assert.deepEqual(after, before);
  assert.equal(existsSync(options.home), false);
  assert.deepEqual(registry.script.requests, []);
});

test("cli-27: migrate diagnoses the manifest before reading other release files", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, async () => {
  const root = folder("migration-permissions");
  const options = { offline: true, noHome: true, home: join(SCRATCH, "unused-permissions-home") };
  put(root, { "old/meta.yaml": "format: 3\n", "old/README.md": "# Kit\n" });
  const before = snapshot(root);
  for (const [name, cause] of [
    ["meta.yaml", "./old/meta.yaml: cannot read file — check read permissions"],
    ["README.md", "./old is already format 3 — nothing to migrate"],
  ]) {
    const blocked = join(root, "old", name);
    const mode = lstatSync(blocked).mode & 0o777;
    chmodSync(blocked, 0);
    try {
      const ran = await run(root, ["migrate", "./old", "out"], options);
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.equal(ran.stderr, `spex migrate: ${cause}\n`);
    } finally { chmodSync(blocked, mode); }
    assert.deepEqual(snapshot(root), before);
  }
  assert.equal(existsSync(options.home), false);
});

test("cli-27: migrate names unreadable source entries and succeeds after permission repair", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, async () => {
  const root = folder("migration-nested-permissions");
  const options = { offline: true, noHome: true, home: join(root, "unused-home") };
  legacy(join(root, "old"));
  const before = snapshot(root);
  for (const name of ["skills/en/help/SKILL.md", "skills/en/help"]) {
    const blocked = join(root, "old", name);
    const mode = lstatSync(blocked).mode & 0o777;
    chmodSync(blocked, 0);
    try {
      const ran = await run(root, ["migrate", "./old", "out"], options);
      assert.equal(ran.code, 1);
      assert.equal(ran.stdout, "");
      assert.equal(ran.stderr, `spex migrate: cannot read ${name} in ./old — check read permissions, then retry\n`);
    } finally { chmodSync(blocked, mode); }
    assert.deepEqual(snapshot(root), before);
  }
  const corrected = await run(root, ["migrate", "./old", "out"], options);
  assert.equal(corrected.code, 0, corrected.stderr);
  assert.equal(readFileSync(join(root, "out/skills/help/SKILL.md"), "utf8"), skill("help"));
  assert.equal(existsSync(options.home), false);
});

test("cli-27: migrate refuses existing destinations and invalid sources with no partial copy, home or network access", async () => {
  for (const variant of ["existing empty", "existing populated", "existing file", "inside source", "unaccounted file", "wrong format", "missing source", "missing applet folder", "translated skill", "source artifact"] as const) {
    const root = folder("migration-refusal");
    const source = join(root, "old");
    const home = join(SCRATCH, `unused-home-${serial}`);
    legacy(source);
    let destination = "new";
    let cause: RegExp;
    if (variant.startsWith("existing")) {
      if (variant === "existing file") writeFileSync(join(root, destination), "existing destination\n");
      else mkdirSync(join(root, destination));
      if (variant === "existing populated") put(join(root, destination), { "keep.txt": "reader's destination\n" });
      cause = /already exists.*choose a new destination/;
    } else if (variant === "inside source") { destination = "old/new"; cause = /outside.*source/; }
    else if (variant === "unaccounted file") { put(source, { "stray.txt": "unaccounted\n" }); cause = /stray\.txt/; }
    else if (variant === "wrong format") { put(source, { "meta.yaml": stringifyYaml({ ...legacyManifest(), format: 3 }) }); cause = /format/; }
    else if (variant === "missing source") { rmSync(source, { recursive: true }); cause = /old does not exist/; }
    else if (variant === "missing applet folder") { rmSync(join(source, "applets/viewer"), { recursive: true }); cause = /applets\/viewer: applet viewer has no folder/; }
    else if (variant === "translated skill") { put(source, { "skills/fr/help/SKILL.md": skill("help") }); cause = /help/; }
    else {
      const metadata = legacyManifest();
      (metadata.artifacts as Record<string, unknown>).draft = { kind: "source", language: "en" };
      put(source, { "meta.yaml": stringifyYaml(metadata), "sources/en/draft.md": "# Draft\n" });
      cause = /draft|sources/;
    }
    const before = snapshot(root);
    registry.script.clearRequests();
    const ran = await run(root, ["migrate", "old", destination], { offline: true, noHome: true, home });
    assert.equal(ran.code, 1, `${variant}: ${ran.stdout}${ran.stderr}`);
    assert.equal(ran.stdout, "");
    assert.match(ran.stderr, cause, variant);
    assert.deepEqual(snapshot(root), before, `${variant} preserves every source and existing destination byte, leaving no staging folder`);
    assert.equal(existsSync(home), false);
    assert.deepEqual(registry.script.requests, []);
  }
});

for (const interruption of ["SIGINT", "empty destination", "populated destination", "file destination", "write failure"] as const) {
  test(`cli-27: migration held during a real write preserves the destination on ${interruption}`, { timeout: 30_000 }, async (t) => {
    const root = folder("migration-write");
    const source = join(root, "old");
    const destination = join(root, "new");
    const home = join(SCRATCH, `unused-write-home-${serial}`);
    const audit = join(SCRATCH, `write-audit-${serial}.txt`);
    const preload = join(SCRATCH, `hold-write-${serial}.cjs`);
    legacy(source);
    const before = snapshot(root);
    // Hold after the first file's real write. The IPC notification makes
    // interruption and a competing destination deterministic, without a
    // large release or a timing-dependent delay.
    writeFileSync(preload, `
require(${JSON.stringify(AUDIT)});
const fs = require('node:fs');
const open = fs.promises.open;
let held = false;
fs.promises.open = async function (...args) {
  const handle = await open.apply(this, args);
  if (!held && args[1] === 'wx') {
    held = true;
    const write = handle.writeFile.bind(handle);
    handle.writeFile = async function (...values) {
      await write(...values);
      const continued = new Promise(resolve => process.once('message', resolve));
      process.send({ file: String(args[0]) });
      const action = await continued;
      if (action === 'fail') throw Object.assign(new Error('injected disk write failure'), { code: 'EIO' });
    };
  }
  return handle;
};
require('node:module').syncBuiltinESMExports();
`);
    const env: NodeJS.ProcessEnv = { ...process.env, SPEX_HOME: home, SPEX_UPGRADE_AUDIT: audit, SPEX_UPGRADE_OFFLINE: "1", SPEX_UPGRADE_NO_HOME: "1" };
    delete env.SPEX_SERVER_URL;
    delete env.SPEX_HOST_URL;
    const child = spawn(process.execPath, ["--require", preload, cli, "migrate", "old", "new"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe", "ipc"] });
    let stdout = "";
    let stderr = "";
    child.stdout!.on("data", (data) => { stdout += String(data); });
    child.stderr!.on("data", (data) => { stderr += String(data); });
    const closed = new Promise<Ran>((done, reject) => {
      child.on("error", reject);
      child.on("close", (code) => done({ code, stdout, stderr }));
    });
    try {
      const message = await Promise.race([
        once(child, "message", { signal: t.signal }).then(([value]) => value as { file: string }),
        closed.then((ran) => { throw new Error(`migration exited before its held write: ${ran.stdout}${ran.stderr}`); }),
      ]);
      assert.equal(existsSync(destination), false, "the destination does not exist while its copy is incomplete");
      assert.ok(existsSync(message.file), "a real output file has already been written to staging");
      if (interruption === "empty destination" || interruption === "populated destination") mkdirSync(destination);
      if (interruption === "populated destination") put(destination, { "keep.txt": "competing writer's bytes\n" });
      if (interruption === "file destination") writeFileSync(destination, "competing writer's file\n");
      const expected = { ...before };
      for (const [path, bytes] of Object.entries(snapshot(root))) {
        if (path === "new" || path.startsWith("new/")) expected[path] = bytes;
      }
      if (interruption === "SIGINT") child.kill("SIGINT");
      else child.send(interruption === "write failure" ? "fail" : "continue");
      const ran = await closed;
      if (interruption === "SIGINT") {
        if (process.platform !== "win32") {
          assert.equal(ran.code, 130, ran.stdout + ran.stderr);
          assert.equal(ran.stderr, "spex migrate: interrupted\n");
        }
      } else {
        assert.equal(ran.code, 1, ran.stdout + ran.stderr);
        assert.match(ran.stderr, interruption === "write failure" ? /cannot copy/ : /already exists.*choose a new destination/);
      }
      assert.equal(ran.stdout, "");
      const actual = snapshot(root);
      if (process.platform === "win32" && interruption === "SIGINT") {
        // Windows terminates a child without running its exit handlers.
        // Its sibling staging tree may remain; the destination stays absent.
        for (const path of Object.keys(actual)) if (path.startsWith(".spex-migrate-")) delete actual[path];
      }
      assert.deepEqual(actual, expected, "the source, environment and competing destination stay intact, without a partial destination");
      assert.equal(existsSync(home), false);
      assert.equal(existsSync(audit), false);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await closed;
    }
  });
}

const commands: string[][] = [
  ["add", "acme/current"], ["remove", "acme/old"], ["install"], ["update"], ["list"],
  ["export", "acme/kit"], ["publish", "acme/kit"], ["publish", "acme/kit", "--dry-run"],
];

for (const format of [1, 2]) {
  test(`cli-28 R16: format ${format}${format === 2 ? " with select" : ""} allows discovery but requires review before using packages`, async () => {
    const root = folder("request-review");
    environment(root, {
      "acme/old": { version: "^1.0.0", select: ["old"], alias: { old: "old-alias" } },
      "acme/folder": { path: "vendor/folder", select: [] },
      "acme/git": { git: "https://example.invalid/acme/git", rev: "old-revision", path: "release", select: [] },
    }, format);
    legacy(join(root, "vendor/folder"));
    standingFiles(root);
    const before = snapshot(root);
    registry.script.clearRequests();
    const found = await run(root, ["search", "current"]);
    assert.equal(found.code, 0, found.stderr);
    assert.match(found.stdout, /acme\/current .*1\.0\.0/);
    assert.doesNotMatch(found.stdout, /1\.9\.0/);
    assert.deepEqual(registry.script.received.map(({ path }) => path), ["/api/v1/search", "/api/v1/packages/acme/current"],
      "only the search result needs an index, independent of the old requests");
    assert.deepEqual(snapshot(root), before);
    for (const args of commands) {
      registry.script.clearRequests();
      const ran = await refused(root, args, [
        format === 1 ? /spex\.yaml uses format 1/ : /spex\.yaml still uses select/,
        /acme\/old/, /acme\/folder/, /acme\/git/, /review main in meta\.yaml/, /spex update/,
        /If vendor\/folder uses format 2, run spex migrate vendor\/folder <new-folder>/,
        /review the copy/, /change.*path/,
        /acme\/git: .*"release".*Git revision.*format 3.*old-revision/, /format 3 version you choose/,
        /alias key "old"/, /public paths/, /skills\/<id>/, /playbooks\/<id>/,
        /https:\/\/github\.com\/sublang-ai\/spex\/blob\/main\/docs\/upgrading\.md#spec-package-format-3/,
      ]);
      assert.equal((ran.stderr.match(/review main in meta\.yaml/g) ?? []).length, 3, "each affected package gets a manifest review");
      assert.equal((ran.stderr.match(/compare[\s\S]*?main[\s\S]*?remove select/gi) ?? []).length, 3,
        "every selection, including an empty one, is compared with main before removal");
      assert.equal((ran.stderr.match(/spex migrate/g) ?? []).length, 1, "only the folder source gets a local migration command");
      assert.doesNotMatch(ran.stderr, /reader-chosen|candidate|<version>|through the IDE|update sources|spex migrate release /);
      assert.ok(ran.stderr.includes(`${registry.url}/acme/old`), "registry guidance links the package page without a version lookup");
      assert.ok(!ran.stderr.includes(`${registry.url}/acme/old/`), "the registry link has no version or manifest suffix");
      if (format === 1) assert.match(ran.stderr, /set format: 2/);
      else assert.doesNotMatch(ran.stderr, /set format: 2/);
      assert.deepEqual(registry.script.requests, [], "no registry index, manifest, update or descriptor requested");
    }
  });
}

test("cli-28: an explicit update brings a project with no package to format 2 without a review, and other commands point to it", async () => {
  const root = folder("empty-earlier");
  const earlier = `\uFEFF# ours\r\nformat: 1 # why\r\nregistry: ${registry.url}\r\npackages: {}\r\n`;
  const later = earlier.replace("format: 1", "format: 2");
  const earlierLock = `format: 1\nrequests: ${"a".repeat(64)}\npackages: {}\n`;
  const laterLock = `format: 2\nrequests: ${createHash("sha256").update(later).digest("hex")}\npackages: {}\n`;
  const pair = (): string[] => ["spex.yaml", "spex.lock"].map((name) => readFileSync(join(root, name), "utf8"));
  for (const [requests, line, files] of [
    [earlier, "spex.yaml uses format 1 and requests no package — run spex update", "spex.yaml and spex.lock"],
    [later, "spex.lock uses format 1 and holds no package — run spex update", "spex.lock"],
  ] as const) {
    put(root, { "spex.yaml": requests, "spex.lock": earlierLock });
    registry.script.clearRequests();
    for (const args of commands.filter(([name]) => name !== "update")) {
      // Export and publication read requests but no lock.
      if (requests === later && (args[0] === "export" || args[0] === "publish")) continue;
      const ran = await refused(root, args, []);
      assert.equal(ran.stderr, `spex ${args[0]}: ${line}\n`, `[cli-25] ${args.join(" ")}`);
    }
    await refused(root, ["update", "acme/current"], [/takes no package name/]);
    mkdirSync(join(root, "below"), { recursive: true });
    const updated = await run(join(root, "below"), ["update"], { offline: true });
    assert.equal(updated.code, 0, updated.stderr);
    assert.equal(updated.stdout, `Brought ${files} to format 2\nUp to date\n`, "[cli-5] the files written");
    assert.deepEqual(pair(), [later, laterLock], "[cli-5] only the format's value changed");
    assert.equal((await run(root, ["update"], { offline: true })).stdout, "Up to date\n", "[cli-5] nothing left to convert");
    assert.deepEqual(pair(), [later, laterLock]);
    assert.deepEqual(registry.script.requests, [], "no package needs a lookup");
  }
  const added = await run(root, ["add", "acme/current"]);
  assert.equal(added.code, 0, added.stderr);
  assert.match(added.stdout, /acme\/current 1\.0\.0/);

  const stopped = folder("empty-earlier-stopped");
  put(stopped, { "spex.yaml": earlier, "spex.lock": earlierLock, ".spex": "a file in the folder's place\n" });
  const failed = await run(stopped, ["update"], { offline: true });
  assert.equal(failed.code, 1, failed.stdout);
  assert.equal(failed.stderr, "spex update: cannot write .spex/ because .spex is a file — move it aside, then retry\n", "[cli-13] the obstacle and the repair");
  assert.equal(failed.stdout, "Brought spex.yaml and spex.lock to format 2\n", "[cli-5] a failed update still names the files written");
  assert.deepEqual(["spex.yaml", "spex.lock"].map((name) => readFileSync(join(stopped, name), "utf8")), [later, laterLock]);

  const locked = "format: 1\npackages:\n  acme/current: {}\n";
  const unlocked = folder("empty-earlier-kept");
  for (const files of [
    { "spex.yaml": earlier, "spex.lock": locked },
    { "spex.yaml": earlier.replace("packages: {}", "packages: {acme/current: {version: ^1.0.0}}"), "spex.lock": earlierLock },
    { "spex.yaml": earlier.replace(`${registry.url}\r`, `${registry.url}/\r`), "spex.lock": earlierLock },
  ]) {
    put(unlocked, files);
    for (const command of ["update", "list"]) await refused(unlocked, [command], [/spex\.yaml uses format 1\n/, /After review, set format: 2/]);
  }
  if (process.platform === "win32") return;
  const linked = folder("empty-earlier-linked");
  put(linked, { "shared.yaml": earlier, "spex.lock": earlierLock });
  symlinkSync("shared.yaml", join(linked, "spex.yaml"));
  for (const command of ["update", "list"]) await refused(linked, [command], [/After review, set format: 2/]);
  if (process.getuid?.() === 0) return;
  const denied = folder("empty-earlier-denied");
  put(denied, { "spex.yaml": earlier, "spex.lock": earlierLock });
  chmodSync(denied, 0o555);
  try { await refused(denied, ["update"], [/cannot write spex\.yaml — make the folder writable, then retry/]); }
  finally { chmodSync(denied, 0o755); }
});

test("cli-28: changing only the request format identifies the package with the old alias key", async () => {
  const root = folder("old-alias");
  const packages = { "acme/current": { version: "^1.0.0", alias: { current: "hello" } }, "acme/other": { version: "^1.0.0" } };
  environment(root, packages, 1);
  registry.script.clearRequests();
  const old = await refused(root, ["list"], [/acme\/current/, /alias key "current"/, /public paths/, /set format: 2/, /spex update/]);
  assert.doesNotMatch(old.stderr, /compare|remove select|spex migrate|reader-chosen|candidate|<version>|update sources/);
  environment(root, packages);
  const current = await refused(root, ["update"], [/acme\/current: alias key "current" must be spec, skills\/<id> or playbooks\/<id>/]);
  assert.doesNotMatch(current.stderr, /compare|remove select|spex migrate|set format: 2/);
  assert.deepEqual(registry.script.requests, [], "alias recovery needs no registry lookup");
  const found = await run(root, ["search", "current"]);
  assert.equal(found.code, 0, found.stderr);
  assert.match(found.stdout, /acme\/current/);
});

test("cli-28: request review gives only the steps needed by plain registry and select-only requests", async () => {
  for (const format of [1, 2]) {
    const root = folder("focused-request-review");
    environment(root, {
      "acme/old": { version: "^1.0.0", ...(format === 2 ? { select: [], alias: { "skills/old": "hello" } } : {}) },
      ...(format === 2 ? { "acme/unrelated": { path: "unrelated" } } : {}),
    }, format);
    standingFiles(root);
    registry.script.clearRequests();
    const ran = await refused(root, [format === 1 ? "list" : "update"], [
      format === 1 ? /spex\.yaml uses format 1/ : /spex\.yaml still uses select/,
      /acme\/old/, /review main in meta\.yaml/, /format 3 version you choose/, /spex update/,
      /https:\/\/github\.com\/sublang-ai\/spex\/blob\/main\/docs\/upgrading\.md#spec-package-format-3/,
    ]);
    assert.ok(ran.stderr.includes(`${registry.url}/acme/old`));
    assert.ok(!ran.stderr.includes(`${registry.url}/acme/old/`));
    assert.doesNotMatch(ran.stderr, /alias|public paths|spex migrate|acme\/unrelated|reader-chosen|candidate|<version>|update sources/);
    if (format === 1) {
      assert.match(ran.stderr, /set format: 2/);
      assert.doesNotMatch(ran.stderr, /compare|remove select/);
    } else {
      assert.match(ran.stderr, /compare[\s\S]*?main[\s\S]*?remove select/i);
      assert.doesNotMatch(ran.stderr, /set format: 2/);
    }
    assert.deepEqual(registry.script.requests, [], "request review needs no registry traffic");
  }
});

test("cli-28: registry-only commands refuse invalid settings before contacting a service", async () => {
  const root = folder("invalid-settings");
  for (const [text, cause] of [
    [`format: 1\nregistry: ${registry.url}/\npackages: {}\n`, /registry ends in a slash/],
    [`format: 1\nregistry: ${registry.url}\nregistry: ${registry.url}\n`, /repeated key "registry"/],
    [`format: 99\nregistry: ${registry.url}\n`, /from a newer Spex/],
  ] as const) {
    put(root, { "spex.yaml": text });
    for (const args of [["search", "current"], ["login"], ["whoami"], ["logout"]]) {
      await refused(root, args, [cause]);
    }
  }
});

test("cli-18: incompatible request and lock formats refuse even explicit update", async () => {
  const root = folder("unknown-formats");
  environment(root, {}, 99);
  standingFiles(root);
  await refused(root, ["update"], [/spex\.yaml is from a newer Spex — update Spex/]);
  environment(root, {});
  for (const format of [0, 99]) {
    put(root, { "spex.lock": `format: ${format}\n` });
    await refused(root, ["update"], [format === 0 ? /spex\.lock uses unsupported format 0/ : /spex\.lock is from a newer Spex — update Spex/]);
  }
});

test("cli-28: add and remove resolve the proposed requests before replacing either file", async () => {
  const root = folder("candidate");
  environment(root, { "acme/current": { version: "^1.0.0" } });
  const installed = await run(root, ["install"]);
  assert.equal(installed.code, 0, installed.stdout + installed.stderr);
  // A new direct request resolves to a release with a legacy-only dependency.
  put(root, {
    "child/meta.yaml": stringifyYaml({
      format: 3, org: "acme", name: "child", version: "1.0.0", main: ["skills/child"],
      dependencies: { "acme/old": "^1.0.0" },
    }),
    "child/skills/child/SKILL.md": skill("child"),
  });
  const guidance = [/acme\/old: incompatible releases/, /choose a published format 3 release/];
  await refused(root, ["add", "acme/child", "--path", "child"], guidance, false);
  environment(root, { "acme/current": { version: "^1.0.0" }, "acme/child": { path: "child" } });
  await refused(root, ["remove", "acme/current"], guidance, false);
});

test("cli-28: a live path replaced by an old folder refuses inspection and installation", async () => {
  const root = folder("path-replaced");
  environment(root, { "acme/kit": { path: "kit" } });
  put(root, {
    "kit/meta.yaml": stringifyYaml({ format: 3, org: "acme", name: "kit", version: "1.0.0", main: ["skills/check"] }),
    "kit/skills/check/SKILL.md": skill("check"),
  });
  const installed = await run(root, ["install"], { offline: true });
  assert.equal(installed.code, 0, installed.stdout + installed.stderr);
  rmSync(join(root, "kit"), { recursive: true });
  legacy(join(root, "kit"));
  for (const command of ["list", "install", "update"]) {
    await refused(root, [command], [/kit uses format 2 — spex migrate kit <new-folder>/]);
  }
});

test("cli-28: a legacy lock requires explicit update, failed resolution preserves it and success reports newly locked versions", async () => {
  const root = folder("lock-review");
  environment(root, { "acme/current": { version: "^1.0.0" } });
  standingFiles(root);
  for (const args of [["add", "acme/old"], ["remove", "acme/current"], ["install"], ["list"]]) {
    registry.script.clearRequests();
    await refused(root, args, [/spex\.lock uses format 1/, /review spex\.yaml.*format 2/, /spex update/]);
    assert.deepEqual(registry.script.requests, [], "no implicit update or lookup against the old lock");
  }
  environment(root, { "acme/old": { version: "1.0.0" } });
  await refused(root, ["update"], [/acme\/old/, /1\.0\.0/, /format 2/, /published format 3 release/], false);
  environment(root, { "acme/current": { version: "^1.0.0" } });
  const requestBefore = readFileSync(join(root, "spex.yaml"), "utf8");
  registry.script.clearRequests();
  const updated = await run(root, ["update"]);
  assert.equal(updated.code, 0, updated.stdout + updated.stderr);
  assert.match(updated.stdout, /acme\/current 1\.0\.0/);
  assert.match(updated.stdout, /^Placed skill current in \.agents\/skills, \.claude\/skills$/m);
  assert.doesNotMatch(updated.stdout, /ghost\/old|99\.0\.0|Up to date/);
  const lock = parseYaml(readFileSync(join(root, "spex.lock"), "utf8"));
  assert.equal(lock.format, 2);
  assert.deepEqual(Object.keys(lock.packages), ["acme/current"]);
  assert.equal(lock.packages["acme/current"].source.version, "1.0.0");
  assert.deepEqual(lock.packages["acme/current"].main, ["skills/current"]);
  assert.equal(readFileSync(join(root, "spex.yaml"), "utf8"), requestBefore);
  assert.ok(existsSync(join(root, ".spex/packages/acme/current/skills/current/SKILL.md")));
  assert.ok(registry.script.requests.every((path) => !path.includes("ghost/old") && !path.includes("/1.9.0")), "neither old lock entries nor incompatible registry releases are used");
  const lockedBytes = readFileSync(join(root, "spex.lock"));
  registry.script.clearRequests();
  const installed = await run(root, ["install"], { offline: true });
  assert.equal(installed.code, 0, installed.stdout + installed.stderr);
  assert.deepEqual(readFileSync(join(root, "spex.lock")), lockedBytes, "a current lock is installed without rewriting it");
  assert.deepEqual(registry.script.requests, []);
});

test("cli-28: old path, export and publication folders require migration without writes or uploads", async () => {
  for (const action of ["add", "export", "preview", "upload"] as const) {
    const root = folder(`folder-${action}`);
    const path = action === "export" ? "spex-packages/acme/kit" : "vendor/kit";
    legacy(join(root, path));
    environment(root, action === "preview" || action === "upload" ? { "acme/kit": { path } } : {});
    const args = action === "add" ? ["add", "acme/kit", "--path", path]
      : action === "export" ? ["export", "acme/kit"]
        : ["publish", "acme/kit", ...(action === "preview" ? ["--dry-run"] : [])];
    registry.script.clearRequests();
    const ran = await refused(root, args, [/uses format 2/, /spex migrate/, /review.*copy/, /replace.*old folder.*change.*(request )?path/i, /(republish|publish).*new version/i], false);
    assert.ok(ran.stderr.includes(path), "the offending folder is named");
    assert.ok(registry.script.requests.every((request) => request.startsWith("GET ")), "a legacy folder uploads no release");
  }
});

test("cli-28: a signed-in upload of a legacy folder still refuses migration before any publication", async () => {
  const root = folder("signed-publication");
  const home = folder("publisher-home");
  const token = "spex-at-upgrade-fixture";
  legacy(join(root, "vendor/kit"));
  environment(root, { "acme/kit": { path: "vendor/kit" } });
  assert.ok(fileCredentialStore(home, registry.url, "registry").replace(null, {
    access: token, refresh: "upgrade-refresh-fixture", accessExpiresAt: Date.now() + 86_400_000,
  }));
  registry.script.setOrgs(token, [{ name: "acme", path: "acme", role: "Owner" }]);
  const before = snapshot(root);
  const homeBefore = snapshot(home);
  registry.script.clearRequests();
  const ran = await run(root, ["publish", "acme/kit"], { home });
  assert.equal(ran.code, 1, ran.stdout + ran.stderr);
  assert.match(ran.stderr, /vendor\/kit uses format 2/);
  assert.match(ran.stderr, /spex migrate/);
  assert.deepEqual(snapshot(root), before);
  assert.deepEqual(snapshot(home), homeBefore);
  assert.ok(registry.script.requests.every((request) => request.startsWith("GET ")), "even a signed-in author uploads no legacy release");
  assert.ok(!`${ran.stdout}${ran.stderr}`.includes(token));
});

test("cli-28: an old Git release requests a format 3 revision and preserves the environment", async () => {
  const root = folder("git-consumer");
  const source = folder("git-source");
  legacy(source);
  const git = (...args: string[]): string => execFileSync("git", ["-C", source,
    "-c", "user.name=Spex Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args,
  ], { encoding: "utf8", env: { ...process.env, SPEX_HOME: HOME } });
  git("init", "--quiet");
  git("add", ".");
  git("commit", "--quiet", "-m", "Legacy release fixture");
  const revision = git("rev-parse", "HEAD").trim();
  environment(root, { "acme/kit": { git: source, rev: revision } });
  registry.script.clearRequests();
  const ran = await refused(root, ["update"], [/acme\/kit/, /uses format 2/, /Git revision.*format 3/]);
  assert.ok(ran.stderr.includes(revision), "the offending revision is named");
  assert.deepEqual(registry.script.requests, []);
});

test("cli-28: update reports incompatible releases alongside version conflicts in either search order", async () => {
  seed("acme/a", "1.0.0", 3, { "acme/c": "^2.0.0" });
  seed("acme/c", "2.0.0", 2);
  for (const [pkg, rejected] of [["z", "1.1.0"], ["y", "1.0.0"]]) {
    const root = folder("mixed-conflicts");
    for (const version of ["1.1.0", "1.0.0"]) {
      seed(`acme/${pkg}`, version, 3, version === rejected ? { "acme/a": "^2.0.0" } : {});
    }
    environment(root, { "acme/a": { version: "^1.0.0" }, [`acme/${pkg}`]: { version: "^1.0.0" } });
    standingFiles(root);
    const ran = await refused(root, ["update"], [
      /acme\/c: incompatible releases 2\.0\.0 \(format 2\) — choose a published format 3 release/,
      /no version of acme\/a meets all requirements \(spex\.yaml requests \^1\.0\.0, acme\/[zy]@1\.[01]\.0 requires \^2\.0\.0\)/,
    ], false);
    assert.ok(ran.stderr.includes(`acme/${pkg}@${rejected} requires ^2.0.0`));
  }
});

test("cli-28: incompatible exact, range and default registry adds name versions and formats without local migration guidance; search omits them", async () => {
  const root = folder("registry-incompatible");
  environment(root, {});
  put(root, { ".spex/packages/keep.txt": "previous install", ".claude/skills/keep/SKILL.md": skill("keep") });
  for (const request of ["acme/old@1.0.0", "acme/old@^1.0.0", "acme/old"]) {
    registry.script.clearRequests();
    const ran = await refused(root, ["add", request], [/acme\/old: incompatible releases/, /1\.0\.0.*format 2/, /choose a published format 3 release/], false);
    if (request !== "acme/old@1.0.0") assert.match(ran.stderr, /1\.1\.0.*format 1/);
    assert.doesNotMatch(ran.stderr, /spex migrate/);
    assert.ok(registry.script.requests.some((path) => path === "GET /api/v1/packages/acme/old"));
    assert.ok(registry.script.requests.every((path) => !/\/1\.[01]\.0(?:\/|$)/.test(path)), "the incompatible releases' manifests, archives and version records are never fetched");
  }
  const before = snapshot(root);
  const searched = await run(root, ["search", "old"]);
  assert.equal(searched.code, 0, searched.stdout + searched.stderr);
  assert.doesNotMatch(searched.stdout, /acme\/old/);
  assert.deepEqual(snapshot(root), before);
});
