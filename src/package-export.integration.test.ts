// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The packed CLI exporting a project as a package (cli-26), on the
// shared package-command fixture.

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
  // A read of a pipe would wait for a writer.
  if (process.platform !== "win32") {
    execFileSync("mkfifo", [join(dir, ".spex/placed.json")]);
    const piped = await spex(dir, "export", "third/hello", "--spec", spec);
    assert.equal(piped.code, 0, piped.stderr);
    assert.match(piped.stderr, /Warning:.*acme\/hello/, "[cli-23] the marker alone names the package where the record is no file");
    const manifest = join(dir, ".agents/skills/.spex-exports.json");
    rmSync(manifest);
    execFileSync("mkfifo", [manifest]);
    const unowned = await spex(dir, "export", "fourth/hello", "--spec", spec, "--skill", skill);
    assert.equal(unowned.code, 0, unowned.stderr);
    assert.doesNotMatch(unowned.stderr, /\.agents\/skills\/greet/, "[cli-23] a record that is no file names no placed skill");
  }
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

test("cli-26: a refresh keeps an edit saved in the exported folder after it was read", async () => {
  // Save the edit as the staging folder is made, past every check.
  const preload = join(SCRATCH, "export-refresh-edit.cjs");
  writeFileSync(preload, `
    const fs = require("node:fs");
    const mkdir = fs.mkdirSync;
    fs.mkdirSync = function(file, ...rest) {
      if (/[\\\\/]\\.hello\\.export-[0-9a-f]+$/.test(String(file))) fs.writeFileSync(process.env.EDIT, "saved meanwhile\\n");
      return mkdir(file, ...rest);
    };
    require("node:module").syncBuiltinESMExports();
  `);
  const dir = project();
  await ok(dir, "export", "acme/hello", "--spec", "specs/packages/hello.md", "--skill", ".claude/skills/greet");
  mkdirSync(join(dir, ".agents/skills/notes"), { recursive: true });
  writeFileSync(join(dir, ".agents/skills/notes/SKILL.md"), "---\nname: notes\ndescription: Notes\n---\n");
  writeFileSync(join(dir, "specs/packages/hello.md"), `${SPEC_MD}Refreshed original.\n`);
  const args = ["export", "acme/hello", "--skill", ".agents/skills/notes"];
  const folder = "spex-packages/acme/hello";
  for (const path of ["meta.yaml", "spec/hello.md", "skills/greet/SKILL.md", "skills/greet/added.md", "skills/notes", "README.md"]) {
    const edited = `${folder}/${path}`;
    const file = join(dir, edited);
    const held = existsSync(file) ? readFileSync(file) : null;
    const before = snapshot(dir);
    const ran = await runPackedCli(CLI, dir, HOME, args, { EDIT: file }, preload);
    assert.equal(ran.code, 1, `${path}: ${ran.stdout}${ran.stderr}`);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, `spex export: ${edited} changed meanwhile — retry\n`, "[cli-23] name the file changed");
    assert.equal(readFileSync(file, "utf8"), "saved meanwhile\n", `[cli-23] the edit of ${path} stays`);
    if (held) writeFileSync(file, held);
    else rmSync(file);
    assert.deepEqual(snapshot(dir), before, `[cli-23] nothing but ${path} changed`);
  }
  await ok(dir, ...args);
  assert.deepEqual(readYaml(join(dir, folder, "meta.yaml")).main, ["spec", "skills/greet", "skills/notes"], "[cli-23] a retry refreshes");
  assert.equal(readFileSync(join(dir, folder, "spec/hello.md"), "utf8"), `${SPEC_MD}Refreshed original.\n`);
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
