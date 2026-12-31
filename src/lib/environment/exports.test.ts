// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// What an export places (environments-6, environments-8, environments-41,
// environments-55, DR-174), on scratch roots holding installed releases
// and a lock naming
// them: only what a release provides — no support skill copied, no
// support playbook's skill generated, no spec a release does not offer;
// a provided spec at `specs/packages/<pkg>.md` opening with the marker
// line naming its package and version, its addresses rewritten for the
// tree, recorded with its version, and derived again when the set of
// placed specs changes; an edited copy left standing, the newer
// release's version waiting; a removal taking an unedited copy and
// keeping an edited one; a file of the basename anywhere under `specs/`
// blocking the placement where it is neither the derivation nor the
// package's copy by the record or its marker line, the second package
// of one `<pkg>` included, a blocked copy's record kept, a recorded copy
// whose marker line the reader removed read as edited, one whose marker
// line names another selected package read as that package's, and a
// folder or a link where a copy stood read as no copy; an install that
// cannot read what it rests on failing with nothing changed; a committed copy holding the
// derivation adopted on a fresh clone, one at a newer release's version
// on a device whose record held the older hash, and one of a package
// whose files are not here standing for the links citing it; a project
// without `specs/` placing no spec and reporting it; the global environment
// writing the generated skill; and each state read back from the files.

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { stringify as stringifyYaml } from "yaml";

import { snapshot } from "../../testing/packed-cli.test.js";
import { sha256 } from "../files.js";
import { exportEnvironment, PLACED_MARK, PlacementReadError, placedSkills, readSpecPlacements, removeExports, type SpecPlacement } from "./exports.js";
import { INSTALL_RECORD, recordEntry } from "./install-record.js";
import type { Lock, Resolution } from "./lock.js";
import { placedMarker } from "./marker.js";
import { placedRecordPath, readPlacedRecord } from "./placed-record.js";

const scratches: string[] = [];
after(() => { for (const dir of scratches) rmSync(dir, { recursive: true, force: true }); });

/** A scratch working folder, a Git work tree, holding `specs/` where asked. */
function scratchRoot(specs: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "spex-place-"));
  scratches.push(root);
  writeFileSync(join(root, "spex.yaml"), requestsText);
  execFileSync("git", ["init", "--quiet", root]);
  if (specs) mkdirSync(join(root, "specs", "packages"), { recursive: true });
  return root;
}

/** A spec file whose External Behavior holds `<pkg>-1` and cites the
 * items given by address. */
function specText(pkg: string, cites: string[] = [], extra = ""): string {
  const citations = cites.map((name) => ` [[${name.split("/")[1]}-1](spex:${name}#${name.split("/")[1]}-1)]`).join("");
  return `# ${pkg}: ${pkg}\n\n## Intent\n\nThe ${pkg} package.${extra}\n\n## External Behavior\n\n### ${pkg}-1\n\nThe ${pkg} shall stand${citations}.\n\n## Verification\n\n### ${pkg}-2\n\nWhen read, the suite shall assert it stands [[${pkg}-1](#${pkg}-1)].\n`;
}

/** Install a format 3 release and its format 2 resolution with explicit public paths. */
function installRelease(root: string, name: string, version: string, main: string[], files: Record<string, string>): Resolution {
  const [org, pkg] = name.split("/") as [string, string];
  const dir = join(root, ".spex", "packages", org, pkg);
  rmSync(dir, { recursive: true, force: true });
  const manifest = {
    format: 3, org, name: pkg, version, description: `The ${name} package`, license: "Apache-2.0", main,
  };
  const contents = { "meta.yaml": stringifyYaml(manifest), ...files };
  for (const [path, text] of Object.entries(contents)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const source = { registry: "https://spex.sublang.ai", version, checksum: "0".repeat(64) };
  const resolution: Resolution = {
    source,
    requiredBy: [],
    main: [...main],
    files: Object.entries(contents).sort(([a], [b]) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
      .map(([path, text]) => ({ path, sha256: sha256(text), executable: false })),
  };
  // Record each installation once, independently of the lock later read.
  const recordPath = join(root, ".spex", "packages", INSTALL_RECORD);
  const record = existsSync(recordPath)
    ? JSON.parse(readFileSync(recordPath, "utf8")) as { format: number; packages: Record<string, unknown> }
    : { format: 3, packages: {} as Record<string, unknown> };
  record.packages[name] = recordEntry(resolution);
  writeFileSync(recordPath, JSON.stringify(record));
  return resolution;
}

/** A release providing one spec, `<pkg>`, citing the packages given. */
function specRelease(root: string, name: string, version: string, cites: string[] = [], extra = ""): Resolution {
  const pkg = name.split("/")[1]!;
  return installRelease(root, name, version, ["spec"], { [`spec/${pkg}.md`]: specText(pkg, cites, extra) });
}

const requestsText = "format: 2\npackages: {}\n";
const lockOf = (packages: Record<string, Resolution>): Lock => ({ format: 2, requests: sha256(requestsText), packages });

/** Export a project's environment: its root is its working folder. */
const place = (root: string, packages: Record<string, Resolution>) =>
  exportEnvironment({ root, lock: lockOf(packages), workingFolder: root, userHome: null, agents: [] });

const read = (root: string, path: string): string => readFileSync(join(root, ...path.split("/")), "utf8");
const stamp = (file: string): string => { const stat = statSync(file); return `${stat.mtimeMs}:${stat.ino}`; };
const placement = (name: string, state: SpecPlacement["state"], waiting: SpecPlacement["waiting"] = [], waitingVersion?: string): SpecPlacement =>
  ({ name, path: `specs/packages/${name.split("/")[1]}.md`, state, waiting,
    ...(state === "placed" ? { choice: { language: "original" } } : {}), ...(waitingVersion ? { waitingVersion } : {}) });
const blocked = (name: string, path: string, provider?: string): SpecPlacement =>
  ({ ...placement(name, "blocked"), blockedBy: { path, ...(provider ? { provider } : {}) } });
/** A placed copy of `<org>/<pkg>` at `version`: the marker line, a blank
 * line, then the spec as rewritten for the tree. */
const placedText = (name: string, version: string, text: string): string => `${placedMarker(name, version)}\n\n${text}`;

test("environments-41: a provided spec is placed in specs/packages/ under its marker line with its links rewritten and recorded, derived again when the set of placed specs changes", async () => {
  const root = scratchRoot(true);
  const tools = specRelease(root, "acme/tools", "1.0.0", ["acme/other", "acme/absent"]);
  assert.deepEqual(readSpecPlacements(root, lockOf({ "acme/tools": tools })), [placement("acme/tools", "pending")], "[environments-64] no language or waiting links before placement");
  const report = await place(root, { "acme/tools": tools });
  assert.deepEqual(report.specs, [placement("acme/tools", "placed", [{ name: "acme/absent", count: 1 }, { name: "acme/other", count: 1 }])], "[environments-41] placed, each package its links wait for counted");
  const text = read(root, "specs/packages/tools.md");
  assert.ok(text.startsWith("<!-- Placed by Spex from acme/tools 1.0.0; an edit makes this file yours. -->\n\n# tools: tools\n"), `[environments-41] the marker line naming the package and version, then a blank line: ${text}`);
  assert.equal(text, placedText("acme/tools", "1.0.0", specText("tools")), "[environments-41] each address of a spec not standing removed with its brackets, the phrase kept");
  assert.doesNotMatch(text, /spex:/, "[environments-41] specs/ holds no address");
  assert.deepEqual(readPlacedRecord(root), {
    format: 1,
    specs: { "acme/tools": { path: "specs/packages/tools.md", version: "1.0.0", sha256: sha256(text), waiting: { "acme/absent": 1, "acme/other": 1 } } },
  }, "[environments-41] the release's version, the written bytes' hash and the waiting links recorded");
  assert.deepEqual(report.skills, [], "[environments-8] no spec skill where the root holds specs/");
  assert.equal(existsSync(join(root, ".claude", "skills", "acme-tools")), false);
  assert.equal(existsSync(join(root, ".spex", "skills", "acme-tools")), false);
  assert.doesNotMatch(readFileSync(join(root, ".git", "info", "exclude"), "utf8"), /specs/, "[environments-41] the placed file left for the reader to commit");

  // The cited package added: its spec stands, so the link appears.
  const other = specRelease(root, "acme/other", "1.0.0");
  const both = await place(root, { "acme/other": other, "acme/tools": tools });
  assert.deepEqual(both.specs, [placement("acme/other", "placed"), placement("acme/tools", "placed", [{ name: "acme/absent", count: 1 }])]);
  assert.equal(read(root, "specs/packages/tools.md"), placedText("acme/tools", "1.0.0", specText("tools").replace("shall stand.", "shall stand [[other-1](other.md#other-1)].")), "[environments-41] derived again, the address now a relative link");
  assert.equal(read(root, "specs/packages/other.md"), placedText("acme/other", "1.0.0", specText("other")));

  // Placed again as it stands: no file rewritten.
  const before = [stamp(join(root, "specs", "packages", "tools.md")), stamp(join(root, "specs", "packages", "other.md")), stamp(placedRecordPath(root))];
  const again = await place(root, { "acme/other": other, "acme/tools": tools });
  assert.deepEqual(again.specs, both.specs);
  assert.deepEqual([stamp(join(root, "specs", "packages", "tools.md")), stamp(join(root, "specs", "packages", "other.md")), stamp(placedRecordPath(root))], before, "[environments-41] nothing rewritten");

  // A newer release replaces a copy holding the bytes recorded.
  const newer = specRelease(root, "acme/tools", "1.1.0", ["acme/other"], " Now newer.");
  await place(root, { "acme/other": other, "acme/tools": newer });
  const moved = read(root, "specs/packages/tools.md");
  assert.equal(moved, placedText("acme/tools", "1.1.0", specText("tools", [], " Now newer.").replace("shall stand.", "shall stand [[other-1](other.md#other-1)].")), "[environments-41] an unedited copy follows its release, its marker naming the new version");
  assert.deepEqual(readPlacedRecord(root)?.specs["acme/tools"], { path: "specs/packages/tools.md", version: "1.1.0", sha256: sha256(moved), waiting: {} }, "[environments-41] the new version recorded");
  assert.deepEqual(readSpecPlacements(root, lockOf({ "acme/other": other, "acme/tools": newer })), [placement("acme/other", "placed"), placement("acme/tools", "placed")], "[environments-64] each read placed from the files and the record");
});

test("environments-41: an edited copy stands across a re-placement, reported edited with its record kept and the newer release's version waiting", async () => {
  const root = scratchRoot(true);
  await place(root, { "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
  const recorded = readPlacedRecord(root);
  const edited = `${read(root, "specs/packages/tools.md")}\nThe reader's own line.\n`;
  writeFileSync(join(root, "specs", "packages", "tools.md"), edited);
  const lock = { "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer.") };
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), [placement("acme/tools", "edited", [], "1.1.0")], "[environments-64] read edited before any placement, the newer version waiting");
  const report = await place(root, lock);
  assert.deepEqual(report.specs, [placement("acme/tools", "edited", [], "1.1.0")], "[environments-41] reported edited, naming the version that waits");
  assert.equal(read(root, "specs/packages/tools.md"), edited, "[environments-41] the edited copy left standing, nothing placed over it");
  assert.deepEqual(readPlacedRecord(root), recorded, "[environments-41] its record kept, so it reads edited until the reader's bytes are Spex's again");
  assert.match(read(root, ".spex/packages/acme/tools/spec/tools.md"), /Now newer\./, "[environments-41] the newer release's file waits under .spex/");

  // Back at the version its marker names: edited, nothing waiting.
  const same = { "acme/tools": specRelease(root, "acme/tools", "1.0.0") };
  assert.deepEqual(readSpecPlacements(root, lockOf(same)), [placement("acme/tools", "edited")], "[environments-64] read edited, no version waiting");
  assert.deepEqual((await place(root, same)).specs, [placement("acme/tools", "edited")], "[environments-41] an edit of the same version waits for nothing");
  assert.equal(read(root, "specs/packages/tools.md"), edited);
});

test("environments-41: a recorded copy whose marker line the reader removed is edited, not blocked, its record kept", async () => {
  const root = scratchRoot(true);
  await place(root, { "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
  const recorded = readPlacedRecord(root);
  const unmarked = `${read(root, "specs/packages/tools.md").split("\n").slice(2).join("\n")}\nOur note.\n`;
  writeFileSync(join(root, "specs", "packages", "tools.md"), unmarked);
  const lock = { "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer.") };
  const expected = [placement("acme/tools", "edited", [], "1.1.0")];
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), expected, "[environments-64] read edited, the record vouching for the path, the newer version waiting by the record");
  assert.deepEqual((await place(root, lock)).specs, expected, "[environments-41] the package's copy by the record: edited, not blocked");
  assert.equal(read(root, "specs/packages/tools.md"), unmarked, "[environments-41] left standing");
  assert.deepEqual(readPlacedRecord(root), recorded, "[environments-41] its record kept, so the install still knows the file as this package's");
});

test("environments-41: a file of the basename in a collection under specs/ blocks the placement, nothing written at specs/packages/", async () => {
  const root = scratchRoot(true);
  mkdirSync(join(root, "specs", "packages", "core"), { recursive: true });
  writeFileSync(join(root, "specs", "packages", "core", "tools.md"), "# tools: the project's own\n");
  const lock = { "acme/tools": specRelease(root, "acme/tools", "1.0.0") };
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), [blocked("acme/tools", "specs/packages/core/tools.md")], "[environments-64] read blocked");
  const report = await place(root, lock);
  assert.deepEqual(report.specs, [blocked("acme/tools", "specs/packages/core/tools.md")], "[environments-41] blocked, reported");
  assert.equal(existsSync(join(root, "specs", "packages", "tools.md")), false, "[environments-41] no second file of one basename under specs/");
  assert.equal(read(root, "specs/packages/core/tools.md"), "# tools: the project's own\n", "[environments-41] the project's file as it was");
  assert.equal(existsSync(placedRecordPath(root)), false, "[environments-41] nothing recorded");
});

test("environments-43: a file of the basename blocks a standing copy's placement, its record kept, and the untouched copy follows its release once the file is gone", async () => {
  const root = scratchRoot(true);
  const placed = placedText("acme/tools", "1.0.0", specText("tools"));
  await place(root, { "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
  const recorded = readPlacedRecord(root);
  assert.equal(recorded?.specs["acme/tools"]?.sha256, sha256(placed), "[environments-41] the placed copy recorded");

  // A project file of the basename elsewhere under specs/, and a newer
  // release meanwhile: the block is the only report.
  mkdirSync(join(root, "specs", "notes"));
  writeFileSync(join(root, "specs", "notes", "tools.md"), "# tools: the project's own notes\n");
  const newer = { "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer.") };
  assert.deepEqual((await place(root, newer)).specs, [blocked("acme/tools", "specs/notes/tools.md")], "[environments-41] blocked whatever stands at the path, and nothing else reported");
  assert.equal(read(root, "specs/packages/tools.md"), placed, "[environments-41] the standing copy neither rewritten nor removed");
  assert.deepEqual(readPlacedRecord(root), recorded, "[environments-41] the package's entry in the placement record left as it was");

  // The file gone, the copy is still known as placed, not edited.
  rmSync(join(root, "specs", "notes"), { recursive: true });
  assert.deepEqual((await place(root, newer)).specs, [placement("acme/tools", "placed")], "[environments-41] placed, not edited");
  assert.equal(read(root, "specs/packages/tools.md"), placedText("acme/tools", "1.1.0", specText("tools", [], " Now newer.")), "[environments-41] the untouched copy follows its release");

  // Blocked again with the copy gone, nothing is recorded: a file of the
  // reader's own written there later is not read as the package's.
  mkdirSync(join(root, "specs", "notes"));
  writeFileSync(join(root, "specs", "notes", "tools.md"), "# tools: the project's own notes\n");
  rmSync(join(root, "specs", "packages", "tools.md"));
  assert.deepEqual((await place(root, newer)).specs, [blocked("acme/tools", "specs/notes/tools.md")]);
  assert.equal(existsSync(placedRecordPath(root)), false, "[environments-41] no entry kept for a copy that no longer stands");
  rmSync(join(root, "specs", "notes"), { recursive: true });
  writeFileSync(join(root, "specs", "packages", "tools.md"), "# tools: the project's own\n");
  assert.deepEqual((await place(root, newer)).specs, [blocked("acme/tools", "specs/packages/tools.md")], "[environments-41] the reader's own file blocks, not edited");
});

test("environments-43: a blocked package's standing copy keeps the links of other placed specs", async () => {
  const root = scratchRoot(true);
  const lock = () => ({ "acme/other": specRelease(root, "acme/other", "1.0.0", ["acme/tools"]), "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
  const linked = placedText("acme/other", "1.0.0", specText("other").replace("shall stand.", "shall stand [[tools-1](tools.md#tools-1)]."));
  await place(root, lock());
  assert.equal(read(root, "specs/packages/other.md"), linked, "[environments-41] the address a relative link");
  const recorded = readPlacedRecord(root);

  mkdirSync(join(root, "specs", "notes"));
  writeFileSync(join(root, "specs", "notes", "tools.md"), "# tools: the project's own notes\n");
  assert.deepEqual((await place(root, lock())).specs, [placement("acme/other", "placed"), blocked("acme/tools", "specs/notes/tools.md")], "[environments-41] blocked, and no link reported waiting for a spec that stands");
  assert.equal(read(root, "specs/packages/other.md"), linked, "[environments-41] the link to the standing copy kept");
  assert.deepEqual(readPlacedRecord(root), recorded, "[environments-41] nothing recorded anew");
  assert.deepEqual(readSpecPlacements(root, lockOf(lock())), [placement("acme/other", "placed"), blocked("acme/tools", "specs/notes/tools.md")], "[environments-64] read alike");

  // Blocked with no copy of its own standing, the spec stands for no link.
  rmSync(join(root, "specs", "packages", "tools.md"));
  assert.deepEqual((await place(root, lock())).specs, [placement("acme/other", "placed", [{ name: "acme/tools", count: 1 }]), blocked("acme/tools", "specs/notes/tools.md")], "[environments-41] the link waits once the copy is gone");
  assert.equal(read(root, "specs/packages/other.md"), placedText("acme/other", "1.0.0", specText("other")), "[environments-41] and is removed with its brackets");
});

test("environments-43: a copy whose marker line names one selected package and whose record another is the copy of the package its marker line names", async () => {
  const root = scratchRoot(true);
  const copy = join(root, "specs", "packages", "tools.md");
  await place(root, { "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
  assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/tools"], "the record names acme/tools for the path");
  // Another branch checked out: the committed copy is zeta/tools's.
  writeFileSync(copy, placedText("zeta/tools", "1.0.0", specText("tools")));
  const lock = () => ({
    "acme/other": specRelease(root, "acme/other", "1.0.0", ["zeta/tools", "acme/tools"]),
    "acme/tools": specRelease(root, "acme/tools", "1.0.0"),
    "zeta/tools": specRelease(root, "zeta/tools", "1.0.0"),
  });
  const linked = placedText("acme/other", "1.0.0", specText("other").replace("shall stand.", "shall stand [[tools-1](tools.md#tools-1)]."));
  const waits = placement("acme/other", "placed", [{ name: "acme/tools", count: 1 }]);

  // A file blocking the placement: the links follow the copy's package.
  mkdirSync(join(root, "specs", "notes"));
  writeFileSync(join(root, "specs", "notes", "tools.md"), "# tools: the project's own notes\n");
  const stood = stamp(copy);
  assert.deepEqual((await place(root, lock())).specs, [waits, blocked("acme/tools", "specs/packages/tools.md", "zeta/tools"), blocked("zeta/tools", "specs/notes/tools.md")], "[environments-41] each blocked, the link to the package whose copy does not stand waiting");
  assert.equal(read(root, "specs/packages/other.md"), linked, "[environments-41] the link to the package its marker line names resolves, the other's removed");
  assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/other"], "[environments-41] the entry of the package whose copy no longer stands there gone");
  assert.deepEqual(readSpecPlacements(root, lockOf(lock())), [waits, blocked("acme/tools", "specs/packages/tools.md", "zeta/tools"), blocked("zeta/tools", "specs/notes/tools.md")], "[environments-64] read alike");

  // The file gone: the copy is zeta/tools's, placed as it stands.
  rmSync(join(root, "specs", "notes"), { recursive: true });
  assert.deepEqual((await place(root, lock())).specs, [waits, blocked("acme/tools", "specs/packages/tools.md", "zeta/tools"), placement("zeta/tools", "placed")], "[environments-41] placed for the package its marker line names, the other blocked");
  assert.equal(stamp(copy), stood, "[environments-41] the copy holding the derivation not rewritten");
  assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/other", "zeta/tools"], "[environments-41] recorded as that package's");

  // The record naming a package the lock no longer holds: the file is
  // the selected package's alone, not also the other's edited copy.
  const fresh = scratchRoot(true);
  await place(fresh, { "acme/tools": specRelease(fresh, "acme/tools", "1.0.0") });
  writeFileSync(join(fresh, "specs", "packages", "tools.md"), placedText("zeta/tools", "1.0.0", specText("tools")));
  assert.deepEqual((await place(fresh, { "zeta/tools": specRelease(fresh, "zeta/tools", "1.0.0") })).specs, [placement("zeta/tools", "placed")], "[environments-41] nothing reported edited of an entry whose copy no longer stands there");
  assert.deepEqual(Object.keys(readPlacedRecord(fresh)?.specs ?? {}), ["zeta/tools"], "[environments-41] and the entry gone");

  // The record naming a selected package whose files are not here: its
  // entry holds no path where another selected package's copy stands.
  const absent = (path: string, main = ["spec"]): Resolution => ({
    source: { path, version: "1.0.0", dependencies: {} },
    requiredBy: [],
    main,
    files: [],
  });
  // Nor does a package whose files are not here own the file where its
  // lock entry selects no such spec: the record's package keeps it.
  {
    const away = scratchRoot(true);
    await place(away, { "acme/tools": specRelease(away, "acme/tools", "1.0.0") });
    writeFileSync(join(away, "specs", "packages", "tools.md"), placedText("zeta/tools", "1.0.0", specText("tools")));
    const kept = readPlacedRecord(away)?.specs["acme/tools"];
    const mixed = { "acme/other": specRelease(away, "acme/other", "1.0.0", ["zeta/tools", "acme/tools"]), "acme/tools": absent("kits/acme"), "zeta/tools": absent("kits/zeta", ["skills/notes"]) };
    const reported = [placement("acme/other", "placed", [{ name: "zeta/tools", count: 1 }])];
    assert.deepEqual((await place(away, mixed)).specs, reported, "[environments-41] the link to the record's package resolves, the other's waits");
    assert.deepEqual(readSpecPlacements(away, lockOf(mixed)), reported, "[environments-64] read alike");
    assert.deepEqual(readPlacedRecord(away)?.specs["acme/tools"], kept, "[environments-41] the entry of the package the record names kept as it was");
  }
  for (const here of [true, false]) {
    const away = scratchRoot(true);
    await place(away, { "acme/tools": specRelease(away, "acme/tools", "1.0.0") });
    writeFileSync(join(away, "specs", "packages", "tools.md"), placedText("zeta/tools", "1.0.0", specText("tools")));
    const zeta = here ? specRelease(away, "zeta/tools", "1.0.0") : absent("kits/zeta");
    const mixed = { "acme/other": specRelease(away, "acme/other", "1.0.0", ["zeta/tools", "acme/tools"]), "acme/tools": absent("kits/acme"), "zeta/tools": zeta };
    const reported = here ? [waits, placement("zeta/tools", "placed")] : [waits];
    assert.deepEqual((await place(away, mixed)).specs, reported, "[environments-41] the path not held for the package the record names, whose files are not here");
    assert.deepEqual(readSpecPlacements(away, lockOf(mixed)), reported, "[environments-64] read alike");
    assert.equal(read(away, "specs/packages/other.md"), linked, "[environments-41] the link to the package its marker line names resolves, the other's waits");
    assert.deepEqual(Object.keys(readPlacedRecord(away)?.specs ?? {}), here ? ["acme/other", "zeta/tools"] : ["acme/other"], "[environments-41] the entry of the package whose copy no longer stands there gone");
  }
});

test("environments-43: a folder or a link where a recorded copy stood is no copy: its entry goes unreported and the links to it wait", async () => {
  for (const kind of process.platform === "win32" ? ["folder"] : ["folder", "link"]) {
    const root = scratchRoot(true);
    const copy = join(root, "specs", "packages", "tools.md");
    const stand = (): void => {
      rmSync(copy, { recursive: true, force: true });
      if (kind === "folder") mkdirSync(copy);
      else symlinkSync("nowhere", copy);
    };
    const other = specRelease(root, "acme/other", "1.0.0", ["acme/tools"]);
    await place(root, { "acme/other": other, "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
    assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/other", "acme/tools"]);

    // Its package's files not here: the entry holds the path, the link waits.
    stand();
    const absent: Resolution = {
      source: { path: "kits/tools", version: "1.0.0", dependencies: {} },
      requiredBy: [],
      main: ["spec"],
      files: [],
    };
    const held = await place(root, { "acme/other": other, "acme/tools": absent });
    assert.deepEqual(held.specs, [placement("acme/other", "placed", [{ name: "acme/tools", count: 1 }])], `[environments-41] ${kind}: the link waits for a spec that does not stand`);
    assert.equal(read(root, "specs/packages/other.md"), placedText("acme/other", "1.0.0", specText("other")), `[environments-41] ${kind}: and is removed with its brackets`);

    // Its package gone from the lock: no copy, so nothing edited.
    assert.deepEqual((await place(root, { "acme/other": other })).specs, [placement("acme/other", "placed", [{ name: "acme/tools", count: 1 }])], `[environments-41] ${kind}: not reported edited`);
    assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/other"], `[environments-41] ${kind}: the entry of a copy that no longer stands gone`);

    // At a provided spec's path it blocks; of its basename elsewhere it does not.
    const tools = (): Record<string, Resolution> => ({ "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
    assert.deepEqual((await place(root, tools())).specs, [blocked("acme/tools", "specs/packages/tools.md")], `[environments-41] ${kind}: blocks the placement at the path`);
    rmSync(copy, { recursive: true, force: true });
    mkdirSync(join(root, "specs", "notes"));
    if (kind === "folder") mkdirSync(join(root, "specs", "notes", "tools.md"));
    else symlinkSync("nowhere", join(root, "specs", "notes", "tools.md"));
    assert.deepEqual((await place(root, tools())).specs, [placement("acme/tools", "placed")], `[environments-41] ${kind}: neither stands nor blocks elsewhere`);
  }
});

test("environments-43: an install that cannot read what the placement rests on fails naming it, nothing changed, and places once it can", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  // Each case makes one path unreadable; `named` is the path the failure names.
  const cases: { what: string; path: string; mode: number; named: RegExp; blocker?: boolean }[] = [
    { what: "the placed copy", path: "specs/packages/tools.md", mode: 0o000, named: /^specs\/packages\/tools\.md$/ },
    { what: "the placed copy, a file of its basename blocking", path: "specs/packages/tools.md", mode: 0o000, named: /^specs\/packages\/tools\.md$/, blocker: true },
    { what: "a file of its basename", path: "specs/notes/tools.md", mode: 0o000, named: /^specs\/notes\/tools\.md$/, blocker: true },
    { what: "a folder under specs/ that cannot be listed", path: "specs/notes", mode: 0o000, named: /^specs\/notes$/, blocker: true },
    { what: "a folder under specs/ that cannot be searched", path: "specs/notes", mode: 0o644, named: /^specs\/notes$/, blocker: true },
    { what: "the folder of placed specs", path: "specs/packages", mode: 0o644, named: /^specs\/packages$/ },
    { what: "the placement record", path: ".spex/placed.json", mode: 0o000, named: /^\.spex\/placed\.json$/ },
    { what: "the placement record, a file of the basename blocking", path: ".spex/placed.json", mode: 0o000, named: /^\.spex\/placed\.json$/, blocker: true },
  ];
  for (const { what, path, mode, named, blocker } of cases) {
    const root = scratchRoot(true);
    const at = (relative: string): string => join(root, ...relative.split("/"));
    await place(root, { "acme/leaving": specRelease(root, "acme/leaving", "1.0.0"), "acme/tools": specRelease(root, "acme/tools", "1.0.0") });
    if (blocker) {
      mkdirSync(at("specs/notes"));
      writeFileSync(at("specs/notes/tools.md"), "# tools: the project's own notes\n");
    }
    // What a readable install would do: update one copy, remove the other.
    const newer = { "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer.") };
    const kept = ["specs/packages/tools.md", "specs/packages/leaving.md", ".spex/placed.json"];
    const stood = kept.map((file) => stamp(at(file)));
    const record = read(root, ".spex/placed.json");
    const was = statSync(at(path)).mode & 0o777;
    chmodSync(at(path), mode);
    try {
      const fails = (error: unknown): boolean => error instanceof PlacementReadError && named.test(error.path) && error.message.startsWith(`${error.path} cannot be read`);
      await assert.rejects(place(root, newer), fails, `[environments-67] ${what}: the install fails naming the path`);
      assert.throws(() => readSpecPlacements(root, lockOf(newer)), fails, `[environments-64] ${what}: the inspection fails alike`);
    } finally {
      chmodSync(at(path), was);
    }
    assert.deepEqual(kept.map((file) => stamp(at(file))), stood, `[environments-67] ${what}: no placed spec and no record written or removed, the copy that would have left still standing`);
    assert.equal(read(root, ".spex/placed.json"), record, `[environments-67] ${what}: the record as it was`);

    // Readable again, and the blocking file gone: placed as though the failed install had not run.
    rmSync(at("specs/notes"), { recursive: true, force: true });
    assert.deepEqual((await place(root, newer)).specs, [placement("acme/tools", "placed")], `[environments-67] ${what}: placed, not edited`);
    assert.equal(read(root, "specs/packages/tools.md"), placedText("acme/tools", "1.1.0", specText("tools", [], " Now newer.")), `[environments-67] ${what}: the untouched copy follows its release`);
    assert.equal(existsSync(at("specs/packages/leaving.md")), false, `[environments-67] ${what}: the copy whose package left leaves`);
  }
});

test("environments-43: a file no selected package's spec takes is not read: unreadable at the path of a missing package's skill, the install and the inspection go on", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const root = scratchRoot(true);
  // zeta/tools's files are not here; its lock entry selects a skill `notes`,
  // locally or from a registry whose locked files hold no spec.
  const skill = (source: Resolution["source"], files: Resolution["files"]): Resolution => ({
    source,
    requiredBy: [],
    main: ["skills/notes", "skills/tools"],
    files,
  });
  const notes = join(root, "specs", "packages", "notes.md");
  writeFileSync(notes, "# notes: the project's own\n");
  chmodSync(notes, 0o000);
  try {
    for (const zeta of [
      skill({ path: "kits/zeta", version: "1.0.0", dependencies: {} }, []),
      skill({ registry: "https://spex.sublang.ai", version: "1.0.0", checksum: "0".repeat(64) }, [{ path: "skills/tools/SKILL.md", sha256: "0".repeat(64), executable: false }]),
    ]) {
      const lock = { "acme/other": specRelease(root, "acme/other", "1.0.0"), "zeta/tools": zeta };
      assert.deepEqual((await place(root, lock)).specs, [placement("acme/other", "placed")], "[environments-67] a path no provided spec takes is not read");
      assert.deepEqual(readSpecPlacements(root, lockOf(lock)), [placement("acme/other", "placed")], "[environments-64] nor by the inspection");
    }
  } finally {
    chmodSync(notes, 0o644);
  }
});

test("environments-41: on a fresh clone a committed copy of a package whose files are not here stands for the links citing it", async () => {
  const root = scratchRoot(true);
  const other = specRelease(root, "acme/other", "1.0.0", ["acme/tools"]);
  // A folder package whose folder this clone lacks.
  const tools: Resolution = {
    source: { path: "kits/tools", version: "1.0.0", dependencies: {} },
    requiredBy: [],
    main: ["spec"],
    files: [],
  };
  const committedTools = placedText("acme/tools", "1.0.0", specText("tools"));
  const committedOther = placedText("acme/other", "1.0.0", specText("other").replace("shall stand.", "shall stand [[tools-1](tools.md#tools-1)]."));
  writeFileSync(join(root, "specs", "packages", "tools.md"), committedTools);
  writeFileSync(join(root, "specs", "packages", "other.md"), committedOther);
  const lock = { "acme/other": other, "acme/tools": tools };
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), [placement("acme/other", "placed")], "[environments-64] read placed, its link's package standing by its marker line");
  const stamps = [stamp(join(root, "specs", "packages", "tools.md")), stamp(join(root, "specs", "packages", "other.md"))];
  const report = await place(root, lock);
  assert.deepEqual(report.specs, [placement("acme/other", "placed")], "[environments-41] the copy citing it is the derivation, not edited");
  assert.deepEqual(report.missing, ["acme/tools"], "[environments-8] the folder package reported missing");
  assert.deepEqual([stamp(join(root, "specs", "packages", "tools.md")), stamp(join(root, "specs", "packages", "other.md"))], stamps, "[environments-41] nothing rewritten, as on the device that committed them");
  assert.deepEqual(Object.keys(readPlacedRecord(root)?.specs ?? {}), ["acme/other"], "[environments-41] the copy whose files are not here recorded by no derivation");
});

test("environments-41: a copy is the package's by its marker line — a committed copy edited under it is edited, not blocked — and a file without it, or naming another package, blocks", async () => {
  // A fresh clone: committed copies, no record.
  const root = scratchRoot(true);
  const edited = `${placedText("acme/tools", "1.0.0", specText("tools"))}\nOur own note.\n`;
  writeFileSync(join(root, "specs", "packages", "tools.md"), edited);
  // The release's text with no marker line, as the project's own file.
  writeFileSync(join(root, "specs", "packages", "plain.md"), specText("plain"));
  // Another package's marker over a file of this package's name.
  const theirs = placedText("zeta/kit", "1.0.0", specText("kit"));
  writeFileSync(join(root, "specs", "packages", "kit.md"), theirs);
  const lock = {
    "acme/kit": specRelease(root, "acme/kit", "1.0.0"),
    "acme/plain": specRelease(root, "acme/plain", "1.0.0"),
    "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer."),
  };
  const expected = [blocked("acme/kit", "specs/packages/kit.md"), blocked("acme/plain", "specs/packages/plain.md"), placement("acme/tools", "edited", [], "1.1.0")];
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), expected, "[environments-64] read as an install finds them");
  const report = await place(root, lock);
  assert.deepEqual(report.specs, expected, "[environments-41] the marked copy edited with the newer release's version waiting; the unmarked file and another package's copy each blocking");
  assert.equal(read(root, "specs/packages/tools.md"), edited, "[environments-41] the edited copy left standing");
  assert.equal(read(root, "specs/packages/plain.md"), specText("plain"), "[environments-41] a blocking file as it was");
  assert.equal(read(root, "specs/packages/kit.md"), theirs);
  assert.equal(existsSync(placedRecordPath(root)), false, "[environments-41] nothing recorded: no copy is the package's by its bytes");

  // The same version: edited, nothing waiting.
  const same = { "acme/tools": specRelease(root, "acme/tools", "1.0.0") };
  assert.deepEqual((await place(root, same)).specs, [placement("acme/tools", "edited")], "[environments-41] an edited copy of the same version waits for nothing");
});

test("environments-41: a removal takes an unedited copy and keeps an edited one as the project's own, reported edited, as does a release no longer providing its spec", async () => {
  const root = scratchRoot(true);
  const one = specRelease(root, "acme/one", "1.0.0");
  const two = specRelease(root, "acme/two", "1.0.0");
  const three = specRelease(root, "acme/three", "1.0.0");
  const four = specRelease(root, "acme/four", "1.0.0");
  await place(root, { "acme/four": four, "acme/one": one, "acme/three": three, "acme/two": two });
  writeFileSync(join(root, "specs", "packages", "two.md"), "# two: mine now\n");
  writeFileSync(join(root, "specs", "packages", "four.md"), "# four: mine now\n");
  // acme/one and acme/two removed; acme/three and acme/four now provide
  // a skill alone.
  const skillOnly = (name: string): Resolution => {
    const pkg = name.split("/")[1]!;
    return installRelease(root, name, "2.0.0", ["skills/tip"], {
      [`spec/${pkg}.md`]: specText(pkg),
      "skills/tip/SKILL.md": "---\nname: tip\ndescription: A tip\n---\n",
    });
  };
  const report = await place(root, { "acme/four": skillOnly("acme/four"), "acme/three": skillOnly("acme/three") });
  assert.equal(existsSync(join(root, "specs", "packages", "one.md")), false, "[environments-41] an unedited copy leaves with its package");
  assert.equal(existsSync(join(root, "specs", "packages", "three.md")), false, "[environments-41] and with its spec no longer provided");
  assert.equal(read(root, "specs/packages/two.md"), "# two: mine now\n", "[environments-41] an edited copy stays");
  assert.equal(read(root, "specs/packages/four.md"), "# four: mine now\n");
  assert.deepEqual(report.specs, [placement("acme/four", "edited"), placement("acme/two", "edited")], "[environments-41] each left as the project's own, reported edited");
  assert.equal(existsSync(placedRecordPath(root)), false, "[environments-41] a record of nothing is removed");
  // The edited copies are the project's: no longer Spex's to remove.
  await place(root, {});
  assert.equal(read(root, "specs/packages/two.md"), "# two: mine now\n");
});

test("environments-41: a file of the name blocks the placement — the project's own, and the second package of one <pkg> — and one holding the derivation is taken as placed and recorded", async () => {
  const root = scratchRoot(true);
  writeFileSync(join(root, "specs", "packages", "git.md"), "# git: the project's own\n");
  const git = specRelease(root, "acme/git", "1.0.0");
  const first = specRelease(root, "acme/kit", "1.0.0");
  const second = specRelease(root, "zeta/kit", "1.0.0", [], " The second.");
  const tools = specRelease(root, "acme/tools", "1.0.0", ["acme/git", "acme/kit", "zeta/kit"]);
  const lock = { "acme/git": git, "acme/kit": first, "acme/tools": tools, "zeta/kit": second };
  const report = await place(root, lock);
  assert.deepEqual(report.specs, [
    blocked("acme/git", "specs/packages/git.md"),
    placement("acme/kit", "placed"),
    placement("acme/tools", "placed", [{ name: "acme/git", count: 1 }, { name: "zeta/kit", count: 1 }]),
    blocked("zeta/kit", "specs/packages/kit.md", "acme/kit"),
  ], "[environments-41] the project's file and the second of one <pkg> each block, the first by <org> placed");
  assert.equal(read(root, "specs/packages/git.md"), "# git: the project's own\n", "[environments-41] the project's file as it was");
  assert.equal(read(root, "specs/packages/kit.md"), placedText("acme/kit", "1.0.0", specText("kit")), "[environments-41] the copy of the first by <org>");
  assert.match(read(root, "specs/packages/tools.md"), /shall stand \[\[kit-1\]\(kit\.md#kit-1\)\]\./, "[environments-41] a blocked package's links wait, a placed one's resolve");
  const recorded = readPlacedRecord(root)!;
  assert.deepEqual(Object.keys(recorded.specs), ["acme/kit", "acme/tools"], "[environments-41] a blocked spec is not recorded");
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), report.specs, "[environments-64] each read back as the placement reported it");

  // A clone of committed copies: the files stand, the record does not;
  // each holding the derivation is adopted and recorded, nothing
  // rewritten.
  rmSync(placedRecordPath(root));
  const kit = stamp(join(root, "specs", "packages", "kit.md"));
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), report.specs, "[environments-64] committed copies read as placed with no record");
  const again = await place(root, lock);
  assert.deepEqual(again.specs, report.specs, "[environments-41] committed copies taken as placed");
  assert.equal(stamp(join(root, "specs", "packages", "kit.md")), kit, "[environments-41] and not rewritten");
  assert.deepEqual(readPlacedRecord(root), recorded, "[environments-41] each recorded as the package's copy, its version and hash");
});

test("environments-55: of two packages of one <pkg>, the one whose copy stands keeps its place and a later arrival first by <org> is blocked, by the record and by the marker line on a fresh clone; the copy gone with its package, the other is placed", async () => {
  const root = scratchRoot(true);
  const zeta = specRelease(root, "zeta/kit", "1.0.0", [], " Zeta's.");
  await place(root, { "zeta/kit": zeta });
  const standing = read(root, "specs/packages/kit.md");
  assert.equal(standing, placedText("zeta/kit", "1.0.0", specText("kit", [], " Zeta's.")), "[environments-41] zeta/kit placed alone");
  const acme = specRelease(root, "acme/kit", "1.0.0");
  const both = { "acme/kit": acme, "zeta/kit": zeta };
  const report = await place(root, both);
  assert.deepEqual(report.specs, [blocked("acme/kit", "specs/packages/kit.md", "zeta/kit"), placement("zeta/kit", "placed")], "[environments-55] the copy standing keeps its place; the arrival, first by <org>, is blocked");
  assert.equal(read(root, "specs/packages/kit.md"), standing, "[environments-55] the copy as it was");
  assert.deepEqual(Object.keys(readPlacedRecord(root)!.specs), ["zeta/kit"], "[environments-41] the blocked arrival not recorded");
  // A fresh clone: no record, and the marker line names the copy's package.
  rmSync(placedRecordPath(root));
  assert.deepEqual((await place(root, both)).specs, report.specs, "[environments-55] by the marker line alike");
  assert.equal(read(root, "specs/packages/kit.md"), standing, "[environments-55] and not rewritten");
  // zeta/kit leaves the lock: its unedited copy leaves, and acme/kit is placed.
  const after = await place(root, { "acme/kit": acme });
  assert.deepEqual(after.specs, [placement("acme/kit", "placed")], "[environments-41] the copy gone with its package, the other placed");
  assert.equal(read(root, "specs/packages/kit.md"), placedText("acme/kit", "1.0.0", specText("kit")), "[environments-41] acme/kit's derivation");
  assert.deepEqual(Object.keys(readPlacedRecord(root)!.specs), ["acme/kit"]);
});

test("environments-41: of two packages of one <pkg> with no copy standing, the first by <org> is placed where the whole names order the other way — org a before org a-b, though a-b/kit sorts before a/kit", async () => {
  // `-` sorts before `/`: the whole names and the orgs disagree.
  assert.ok("a" < "a-b" && "a-b/kit" < "a/kit");
  const root = scratchRoot(true);
  const first = specRelease(root, "a/kit", "1.0.0");
  const second = specRelease(root, "a-b/kit", "1.0.0", [], " The second.");
  const lock = { "a-b/kit": second, "a/kit": first };
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), [blocked("a-b/kit", "specs/packages/kit.md", "a/kit"), placement("a/kit", "pending")], "[environments-64] only the winning claim awaits placement");
  const report = await place(root, lock);
  assert.equal(read(root, "specs/packages/kit.md"), placedText("a/kit", "1.0.0", specText("kit")), "[environments-41] the copy of the first by <org>, a");
  // The report lists names as the lock does, by the whole name.
  assert.deepEqual(report.specs, [blocked("a-b/kit", "specs/packages/kit.md", "a/kit"), placement("a/kit", "placed")], "[environments-41] a/kit placed and a-b/kit reported blocked");
  assert.deepEqual(Object.keys(readPlacedRecord(root)!.specs), ["a/kit"], "[environments-41] the blocked spec not recorded");
  assert.deepEqual(readSpecPlacements(root, lockOf(lock)), report.specs, "[environments-64] each read back as the placement reported it");
  // A fresh clone on which nothing was placed yet decides alike.
  const clone = scratchRoot(true);
  const cloned = { "a-b/kit": specRelease(clone, "a-b/kit", "1.0.0", [], " The second."), "a/kit": specRelease(clone, "a/kit", "1.0.0") };
  assert.deepEqual((await place(clone, cloned)).specs, report.specs, "[environments-41] whatever order the releases were installed in");
  assert.equal(read(clone, "specs/packages/kit.md"), read(root, "specs/packages/kit.md"));
});

test("environments-43: a copy committed at a newer release's version reads as the package's, not edited, on a device whose record held the older hash", async () => {
  const root = scratchRoot(true);
  const older = specRelease(root, "acme/tools", "1.0.0");
  await place(root, { "acme/tools": older });
  const olderHash = readPlacedRecord(root)!.specs["acme/tools"]!.sha256;
  // Pulled: the lock and the copy another device placed at 1.1.0.
  const newer = placedText("acme/tools", "1.1.0", specText("tools", [], " Now newer."));
  writeFileSync(join(root, "specs", "packages", "tools.md"), newer);
  const pulled = { ...older, source: { ...older.source, version: "1.1.0" } } as Resolution;
  assert.deepEqual(readSpecPlacements(root, lockOf({ "acme/tools": pulled })), [], "[environments-64] left out while the files under .spex/ are not the release the lock locks");

  // Installed: the copy is the derivation of the release now there.
  const installed = { "acme/tools": specRelease(root, "acme/tools", "1.1.0", [], " Now newer.") };
  assert.deepEqual(readSpecPlacements(root, lockOf(installed)), [placement("acme/tools", "placed")], "[environments-64] read placed, not edited");
  const file = join(root, "specs", "packages", "tools.md");
  const before = stamp(file);
  const report = await place(root, installed);
  assert.deepEqual(report.specs, [placement("acme/tools", "placed")], "[environments-41] the package's copy, not edited");
  assert.equal(stamp(file), before, "[environments-41] nothing rewritten");
  const entry = readPlacedRecord(root)!.specs["acme/tools"]!;
  assert.deepEqual(entry, { path: "specs/packages/tools.md", version: "1.1.0", sha256: sha256(newer), waiting: {} }, "[environments-41] recorded at the newer version");
  assert.notEqual(entry.sha256, olderHash);
});

test("environments-8: a project without specs/ places its spec nowhere and reports it, and the global environment writes the generated skill", async () => {
  const project = scratchRoot(false);
  const release = specText("tools");
  const report = await place(project, { "acme/tools": specRelease(project, "acme/tools", "1.0.0") });
  assert.deepEqual(report.specs, [placement("acme/tools", "no-specs")], "[environments-41] reported waiting for specs/");
  assert.deepEqual(report.skills, [], "[environments-8] no generated skill in a project");
  for (const folder of [".claude", ".agents", ".spex"]) {
    assert.equal(existsSync(join(project, folder, "skills", "acme-tools")), false, `[environments-8] nothing in ${folder}/skills`);
  }
  assert.equal(existsSync(join(project, "specs")), false, "[environments-41] no specs/ made");
  assert.equal(existsSync(placedRecordPath(project)), false, "[environments-41] nothing recorded");
  assert.deepEqual(readSpecPlacements(project, lockOf({ "acme/tools": specRelease(project, "acme/tools", "1.0.0") })), [placement("acme/tools", "no-specs")]);

  // The global records repository: no working folder is its root.
  const clone = scratchRoot(true);
  const own = await exportEnvironment({ root: clone, lock: lockOf({ "acme/tools": specRelease(clone, "acme/tools", "1.0.0") }), workingFolder: null, userHome: null, agents: [] });
  assert.deepEqual(own.specs, [], "[environments-8] the global environment reports no spec placement");
  assert.deepEqual(own.skills, ["acme-tools"]);
  assert.equal(read(clone, ".spex/skills/acme-tools/tools.md"), release, "[environments-8] the generated skill, as before");
  assert.equal(existsSync(join(clone, "specs", "packages", "tools.md")), false, "[environments-8] nothing in its specs/");
});

test("environments-6: a support skill is not copied, a peer playbook gets its skill, and a spec a release does not provide is not placed", async () => {
  const root = scratchRoot(true);
  const widgets = installRelease(root, "acme/widgets", "1.0.0", ["playbooks/make", "playbooks/check"], {
    "spec/widgets.md": specText("widgets"),
    "playbooks/make/make.md": "Roles: maker\n",
    "playbooks/check/check.md": "Roles: checker\n",
    "skills/lint/SKILL.md": "---\nname: lint\ndescription: Lint\n---\n",
  });
  const tips = installRelease(root, "acme/tips", "1.0.0", ["skills/tip"], {
    "spec/tips.md": specText("tips"),
    "skills/tip/SKILL.md": "---\nname: tip\ndescription: A tip\n---\n",
  });
  const lock = { "acme/tips": tips, "acme/widgets": widgets };
  const exportsBefore = JSON.stringify(lock);
  const report = await place(root, lock);
  assert.deepEqual(report.skills, ["check", "make", "tip"], "[environments-6] the provided playbooks' and skill's alone");
  assert.equal(existsSync(join(root, ".spex", "skills", "lint")), false, "[environments-6] a skill a playbook requires is not copied");
  assert.ok(existsSync(join(root, ".spex", "skills", "check", "SKILL.md")), "[environments-6] a playbook a playbook requires is a peer, its skill placed");
  assert.equal(existsSync(join(root, ".claude", "skills", "lint")), false);
  assert.equal(existsSync(join(root, "specs", "packages", "widgets.md")), false, "[environments-6] a playbook's source spec is not placed");
  assert.equal(existsSync(join(root, "specs", "packages", "tips.md")), false, "[environments-6] a spec absent from main is not placed");
  assert.deepEqual(report.specs, [], "[environments-41] no spec placement to report");
  // The lock records the explicit public paths; supporting entries stay installed.
  assert.equal(JSON.stringify(lock), exportsBefore, "[environments-6] the lock placed as it stands, never rewritten by a placement");
  assert.ok(existsSync(join(root, ".spex", "packages", "acme", "widgets", "skills", "lint", "SKILL.md")), "[environments-6] installed with the rest");
});

test("environments-22: a playbook alone needs no other agent folder and a stale empty manifest leaves once", async () => {
  const root = scratchRoot(true);
  const releases = {
    "acme/kit": installRelease(root, "acme/kit", "1.0.0", ["playbooks/make"], { "playbooks/make/make.md": "Roles: maker\n" }),
  };
  const first = await place(root, releases);
  assert.deepEqual(first.folders.map(({ dir }) => dir), [join(root, ".claude", "skills")]);
  assert.equal(existsSync(join(root, ".agents")), false, "[environments-16] no playbook skill goes here");
  const dir = join(root, ".agents", "skills");
  mkdirSync(dir, { recursive: true });
  const manifest = join(dir, ".spex-exports.json");
  writeFileSync(manifest, JSON.stringify({ format: 2, skills: [] }));
  assert.equal((await place(root, releases)).changed, true, "[environments-92] removing just the empty manifest counts");
  assert.equal(existsSync(manifest), false, "[environments-78] removed the earlier empty manifest");
  assert.equal((await place(root, releases)).changed, false);
  writeFileSync(manifest, "The reader's file.\n");
  assert.equal((await place(root, releases)).changed, false);
  assert.equal(readFileSync(manifest, "utf8"), "The reader's file.\n", "[environments-8] no Spex manifest to remove");
});

test("environments-22: placement reports repairs even when the same releases stay installed", async () => {
  const root = scratchRoot(true);
  writeFileSync(join(root, ".git", "info", "exclude"), "");
  const packages = {
    "acme/tools": specRelease(root, "acme/tools", "1.0.0"),
    "acme/kit": installRelease(root, "acme/kit", "1.0.0", ["skills/kit"], {
      "skills/kit/SKILL.md": "---\nname: kit\ndescription: A kit\n---\n\nKit.\n",
    }),
  };
  const first = await place(root, packages);
  assert.equal(first.changed, true, "[environments-92] initial placement");
  assert.deepEqual(first.skillChanges?.map((change) => change.folder).sort(), [".agents/skills", ".claude/skills"]);
  const repeat = await place(root, packages);
  assert.equal(repeat.changed, false, "[environments-92] files match");
  assert.deepEqual(repeat.skillChanges ?? [], []);
  for (const file of [
    ".gitattributes", ".git/info/exclude", ".spex/.gitignore",
    ".agents/skills/kit/SKILL.md", ".spex/skills/kit/SKILL.md", "specs/packages/tools.md",
  ]) {
    const before = read(root, file);
    rmSync(join(root, file));
    const report = await place(root, packages);
    assert.equal(report.changed, true, `[environments-92] repaired ${file}`);
    assert.deepEqual(report.writtenSpecs, file.startsWith("specs/") ? [file] : []);
    assert.deepEqual(report.skillChanges ?? [], file.startsWith(".agents/") ? [{ name: "kit", folder: ".agents/skills", action: "placed" }] : []);
    assert.equal(read(root, file), before);
    assert.equal((await place(root, packages)).changed, false, `[environments-92] ${file} now matches`);
  }
  for (const file of [join(root, ".agents", "skills", ".spex-exports.json"), placedRecordPath(root)]) {
    const before = readFileSync(file, "utf8");
    writeFileSync(file, before + "\n");
    assert.equal((await place(root, packages)).changed, true, "[environments-92] rewrote only the record");
    assert.equal(readFileSync(file, "utf8"), before);
  }
});

test("environments-22: the reader's lines in .git/info/exclude stay where a closing marker is gone", async () => {
  const root = scratchRoot(true);
  const file = join(root, ".git", "info", "exclude");
  const kit = (id: string): Record<string, Resolution> => ({
    "acme/kit": installRelease(root, "acme/kit", "1.0.0", [`skills/${id}`], { [`skills/${id}/SKILL.md`]: `---\nname: ${id}\ndescription: A kit\n---\n` }),
  });
  const mine = "my-secret.env\n/private-notes/\n/.claude/skills/mine/\n";
  const engineLinks = "# >>> spex engine links (managed by Spex; do not edit)\n**/playbooks/*/node_modules/\n# <<< spex engine links\n";
  const close = "# <<< spex exports\n";
  writeFileSync(file, "*.log\n");
  await place(root, kit("old"));
  const old = readFileSync(file, "utf8").slice("*.log\n".length);
  assert.ok(old.endsWith(close));
  await place(root, kit("new"));
  const current = readFileSync(file, "utf8").slice("*.log\n".length);
  for (const rest of [mine, engineLinks + mine, mine + engineLinks]) {
    writeFileSync(file, `*.log\n${old.slice(0, -close.length)}${rest}`);
    await place(root, kit("new"));
    assert.equal(readFileSync(file, "utf8"), `*.log\n${rest}${current}`, "[environments-103] only the entries of the last placement are replaced");
    await place(root, kit("new"));
    assert.equal(readFileSync(file, "utf8"), `*.log\n${rest}${current}`);
  }
  // Two opening lines: the first block is the one left open.
  writeFileSync(file, old.slice(0, -close.length) + mine + current);
  removeExports(root);
  assert.equal(readFileSync(file, "utf8"), mine, "[environments-103] the removal keeps them too");
  // A block cut short keeps what cannot be told from the reader's own.
  writeFileSync(file, `${current.split("\n")[0]}\n/.claude/skills/mine/\n`);
  await place(root, kit("new"));
  assert.equal(readFileSync(file, "utf8"), `/.claude/skills/mine/\n${current}`);
});

test("environments-22: a working folder below its work tree's top, its path a pattern to Git, has its entries match that folder alone", async () => {
  const top = scratchRoot(false);
  const root = join(top, "s[u]b");
  mkdirSync(root);
  writeFileSync(join(root, "spex.yaml"), requestsText);
  const file = join(top, ".git", "info", "exclude");
  const kit = (folder: string, id: string): Record<string, Resolution> => ({
    "acme/kit": installRelease(folder, "acme/kit", "1.0.0", [`skills/${id}`], { [`skills/${id}/SKILL.md`]: `---\nname: ${id}\ndescription: A kit\n---\n` }),
  });
  await place(top, kit(top, "above"));
  const above = readFileSync(file, "utf8");
  await place(root, kit(root, "old"));
  const close = "# <<< spex exports /s[u]b/\n";
  const old = readFileSync(file, "utf8").slice(above.length);
  assert.ok(readFileSync(file, "utf8").startsWith(above), "[environments-106] the folder above keeps its block");
  assert.ok(old.startsWith("# >>> spex exports /s[u]b/ (managed by Spex; do not edit)\n") && old.endsWith(close), old);
  const entries = old.split("\n").filter((line) => line.startsWith("/"));
  assert.ok(entries.length > 0 && entries.every((line) => line.startsWith("/s\\[u]b/")), `[environments-106] ${old}`);
  // A sibling the unescaped path would match as a pattern.
  mkdirSync(join(top, "sub", ".claude", "skills", "old"), { recursive: true });
  writeFileSync(join(top, "sub", ".claude", "skills", "old", "SKILL.md"), "theirs\n");
  const reported = execFileSync("git", ["-C", top, "status", "--porcelain", "--untracked-files=all", "--", ":(literal)s[u]b/.claude", ":(literal)sub/.claude"], { encoding: "utf8" })
    .split("\n").filter(Boolean).map((line) => line.slice(3));
  assert.deepEqual(reported, ["sub/.claude/skills/old/SKILL.md"], "[environments-106] the folder's skills are ignored, the sibling's reported");

  await place(root, kit(root, "new"));
  const current = readFileSync(file, "utf8").slice(above.length);
  const mine = "/s[u]b/notes/\n";
  // As an earlier version wrote the block: the folder's path unescaped.
  const earlier = old.split("/s\\[u]b/").join("/s[u]b/");
  assert.notEqual(earlier, old);
  for (const left of [old.slice(0, -close.length), earlier.slice(0, -close.length), earlier]) {
    writeFileSync(file, `${above}${left}${mine}`);
    await place(root, kit(root, "new"));
    assert.equal(readFileSync(file, "utf8"), `${above}${mine}${current}`, "[environments-106] the block is replaced and the reader's line kept");
  }
});

test("environments-76: a folder the reader put where a skill was placed stays through later placements and an unpairing, while a placed folder the reader edited is written again", async () => {
  const root = scratchRoot(true);
  const skillMd = (name: string, note: string): string => `---\nname: ${name}\ndescription: The ${name} skill\n---\n\n${note}\n`;
  const kitRelease = (skills: string[]): Record<string, Resolution> => (skills.length === 0 ? {} : {
    "acme/kit": installRelease(root, "acme/kit", "1.0.0", skills.map((id) => `skills/${id}`),
      Object.fromEntries(skills.map((id) => [`skills/${id}/SKILL.md`, skillMd(id, "Placed.")]))),
  });
  const claude = join(root, ".claude", "skills");
  const agents = join(root, ".agents", "skills");
  const manifest = (dir: string): unknown => JSON.parse(readFileSync(join(dir, ".spex-exports.json"), "utf8"));

  await place(root, kitRelease(["kit", "tool"]));
  for (const dir of [claude, agents]) {
    for (const id of ["kit", "tool"]) {
      assert.equal(readFileSync(join(dir, id, "SKILL.md"), "utf8"), skillMd(id, "Placed."));
      assert.ok(statSync(join(dir, id, PLACED_MARK)).isFile(), `[environments-78] ${id} placed in ${dir} holds the mark`);
    }
    assert.deepEqual(manifest(dir), { format: 2, skills: ["kit", "tool"] });
  }

  // The reader removes the placed kit from .claude/skills and puts a
  // folder of their own in its place.
  rmSync(join(claude, "kit"), { recursive: true });
  mkdirSync(join(claude, "kit", "notes"), { recursive: true });
  writeFileSync(join(claude, "kit", "SKILL.md"), skillMd("kit", "The reader's own."));
  writeFileSync(join(claude, "kit", "notes", "more.md"), "More.\n");
  const own = (): string[] => [read(root, ".claude/skills/kit/SKILL.md"), read(root, ".claude/skills/kit/notes/more.md")];
  const ownBefore = own();
  const ownStamp = stamp(join(claude, "kit", "SKILL.md"));
  assert.deepEqual(placedSkills(claude), ["tool"], "[environments-78] a folder without the mark is not the placement's, before any placement reads it");

  const again = await place(root, kitRelease(["kit", "tool"]));
  assert.deepEqual(own(), ownBefore, "[environments-76] the reader's folder stands byte for byte where a skill was placed");
  assert.equal(stamp(join(claude, "kit", "SKILL.md")), ownStamp, "[environments-76] its file not written again");
  assert.equal(existsSync(join(claude, "kit", PLACED_MARK)), false, "[environments-76] nothing added to the reader's folder");
  assert.deepEqual(again.skipped, [{ name: "kit", folder: ".claude/skills" }], "[environments-76] the skill left out of that agent folder alone, and reported");
  assert.deepEqual(again.skillChanges ?? [], [], "[environments-92] neither skipped nor matching copies are writes");
  assert.equal(read(root, ".agents/skills/kit/SKILL.md"), skillMd("kit", "Placed."), "[environments-76] still placed in the other agent folder");
  assert.deepEqual(manifest(claude), { format: 2, skills: ["tool"] });

  // An install that no longer selects kit leaves the reader's folder.
  const dropped = await place(root, kitRelease(["tool"]));
  assert.deepEqual(own(), ownBefore, "[environments-76] the reader's folder stands when the skill is no longer placed");
  assert.equal(existsSync(join(agents, "kit")), false, "[environments-8] the placed kit leaves the other agent folder");
  assert.deepEqual(dropped.removed, ["kit"]);
  assert.deepEqual(dropped.skillChanges, [{ name: "kit", folder: ".agents/skills", action: "removed" }]);

  // A placed folder the reader edited stays the placement's: written again.
  writeFileSync(join(claude, "tool", "SKILL.md"), skillMd("tool", "Edited."));
  await place(root, kitRelease(["tool"]));
  assert.equal(read(root, ".claude/skills/tool/SKILL.md"), skillMd("tool", "Placed."), "[environments-78] a marked folder the reader edited is written again");

  // Unpairing removes what the placement placed and keeps the reader's.
  assert.deepEqual(removeExports(root), ["tool", "tool"]);
  assert.deepEqual(own(), ownBefore, "[environments-76] the reader's folder stands after an unpairing");
  assert.equal(existsSync(join(claude, "tool")), false);
});

const kitPackage = (root: string) => ({
  "acme/kit": installRelease(root, "acme/kit", "1.0.0", ["skills/kit"], { "skills/kit/SKILL.md": "---\nname: kit\ndescription: The kit skill\n---\n" }),
});

function putReaderKit(dir: string): Record<string, string> {
  mkdirSync(join(dir, "notes"), { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), "---\nname: kit\ndescription: The reader's own kit\n---\n");
  writeFileSync(join(dir, "notes", "more.md"), "More.\n");
  return snapshot(dir);
}

for (const action of ["placement", "removal"]) {
  test(`environments-78: ${action} leaves the reader's unmarked skill named in a format 1 manifest`, async () => {
    const root = scratchRoot(true);
    const claude = join(root, ".claude", "skills");
    const target = join(claude, "kit");
    const before = putReaderKit(target);
    writeFileSync(join(claude, ".spex-exports.json"), JSON.stringify({ format: 1, skills: ["kit"] }));
    const owned = placedSkills(claude);
    if (action === "placement") {
      const report = await place(root, kitPackage(root));
      assert.deepEqual(report.skipped, [{ name: "kit", folder: ".claude/skills" }]);
      assert.deepEqual(report.skillChanges, [{ name: "kit", folder: ".agents/skills", action: "placed" }]);
      assert.deepEqual(placedSkills(join(root, ".agents", "skills")), ["kit"]);
    } else {
      assert.deepEqual(removeExports(root), []);
    }
    assert.deepEqual(snapshot(target), before);
    assert.deepEqual(owned, []);
    assert.equal(existsSync(join(claude, ".spex-exports.json")), false);
  });
}

test("environments-76: the reader replaces an edited placement just as it moves aside", async () => {
  const root = scratchRoot(true);
  const packages = kitPackage(root);
  await place(root, packages);
  const claude = fs.realpathSync.native(join(root, ".claude", "skills"));
  const target = join(claude, "kit");
  writeFileSync(join(target, "SKILL.md"), "Edited.\n");
  let before: Record<string, string> | undefined;
  const report = await exportEnvironment({
    root, lock: lockOf(packages), workingFolder: root, userHome: null, agents: [],
    rename(from, to) {
      if (!before && from === target) {
        rmSync(target, { recursive: true });
        before = putReaderKit(target);
      }
      fs.renameSync(from, to);
    },
  });
  assert.ok(before, "the reader replaced the folder just before the move");
  assert.deepEqual(snapshot(target), before);
  assert.deepEqual(report.skipped, [{ name: "kit", folder: ".claude/skills" }]);
  assert.deepEqual(report.skillChanges ?? [], []);
  assert.equal(existsSync(join(claude, ".spex-exports.json")), false);
  assert.deepEqual(placedSkills(join(root, ".agents", "skills")), ["kit"]);
});

test("environments-76: a folder the reader puts under a free name while a placement stages that skill stays theirs", async (t) => {
  const root = scratchRoot(true);
  const claude = join(root, ".claude", "skills");
  const own = "---\nname: kit\ndescription: The reader's own kit\n---\n";
  const kit = installRelease(root, "acme/kit", "1.0.0", ["skills/kit"], { "skills/kit/SKILL.md": "---\nname: kit\ndescription: The kit skill\n---\n" });
  // The reader puts their folder in .claude/skills/ once the placement
  // has found the name free and copied the skill's first file into its
  // staging copy beside that agent folder.
  const staged = join(fs.realpathSync.native(root), ".claude", ".spex-staging-");
  const copyFile = fs.copyFileSync;
  let arrived = false;
  t.mock.method(fs, "copyFileSync", (...args: Parameters<typeof fs.copyFileSync>) => {
    copyFile(...args);
    if (!arrived && String(args[1]).startsWith(staged) && String(args[1]).endsWith(join("new", "kit", "SKILL.md"))) {
      arrived = true;
      mkdirSync(join(claude, "kit"), { recursive: true });
      writeFileSync(join(claude, "kit", "SKILL.md"), own);
    }
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  const report = await place(root, { "acme/kit": kit });
  assert.ok(arrived, "the reader's folder arrived during staging");
  assert.equal(read(root, ".claude/skills/kit/SKILL.md"), own, "[environments-76] the folder the reader put during staging stands as they wrote it");
  assert.equal(existsSync(join(claude, "kit", PLACED_MARK)), false, "[environments-76] nothing added to it");
  assert.deepEqual(report.skipped, [{ name: "kit", folder: ".claude/skills" }], "[environments-76] the skill left out of that agent folder alone, and reported");
  assert.ok(statSync(join(root, ".agents", "skills", "kit", PLACED_MARK)).isFile(), "placed in the other agent folder");
  assert.equal(existsSync(join(claude, ".spex-exports.json")), false, "[environments-78] no manifest for a skipped skill");
});
