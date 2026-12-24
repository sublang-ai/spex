// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse as parseYaml } from "yaml";
import { LegacyRequestsError, RequestsError, editRequests, parseRequests, readRequestsFile, requestsDigest, setRequest, writeRequests } from "./requests.js";
import { LockError, LegacyLockError, lockStaleness, parseLock, readLock, serializeLock, writeLock, type Lock } from "./lock.js";
import { parseReleaseManifest, sha256Hex } from "./format.js";

function scratch(): string { return mkdtempSync(join(tmpdir(), "spex-requests-lock-")); }
const requestsText = "# Keep this review note\nformat: 2\npackages:\n  acme/tool:\n    path: tool\n";
function liveLock(): Lock {
  return { format: 2, requests: requestsDigest(requestsText), packages: {
    "acme/tool": { source: { path: "tool", version: "1.0.0", dependencies: {} }, requiredBy: [], main: ["skills/run", "spec"], files: [] },
  } };
}

test("environments-20: invalid requests name the package and a valid version or mapping", () => {
  const root = scratch();
  try {
    const file = join(root, "spex.yaml");
    for (const [input, expected] of [
      ['{version: ">=1.0.0"}', '">=1.0.0" is not a version for acme/tool — use 1.2.3, ^1.2.3 or ~1.2.3'],
      ['"^2.3.4"', 'acme/tool needs a source mapping — write acme/tool: {version: ^2.3.4}'],
      ['false', 'acme/tool needs a source mapping — write acme/tool: {version: 1.2.3}'],
    ] as const) {
      const text = `format: 2\npackages:\n  acme/tool: ${input}\n`;
      writeFileSync(file, text);
      assert.throws(() => readRequestsFile(file), (error) =>
        error instanceof RequestsError && error.issues.some((issue) => issue.message === expected));
      assert.equal(readFileSync(file, "utf8"), text);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("environments-63: removing a request drops only its own comments and leaves an inline empty map", async () => {
  const root = scratch();
  try {
    const file = join(root, "spex.yaml");
    const header = "# project\nformat: 2\n# dependencies\npackages:";
    const tool = "  # the tool\n  # pinned for now\n  acme/tool:\n    version: 1.0.0 # tool version\n";
    const peer = "  # the peer\n  acme/peer:\n    path: peer # local copy\n";
    const tail = "language: en # keep\n";
    for (const first of ["tool", "peer"]) {
      writeFileSync(file, `${header}\n${tool}${peer}${tail}`);
      const remaining = first === "tool" ? peer : tool;
      await setRequest(file, `acme/${first}`, null);
      assert.equal(readFileSync(file, "utf8"), `${header}\n${remaining}${tail}`);
      await setRequest(file, first === "tool" ? "acme/peer" : "acme/tool", null);
      assert.equal(readFileSync(file, "utf8"), `${header} {}\n${tail}`);
    }
    for (const annotated of [` # all packages\n${tool}${peer}`, `\n${tool}  # all packages\n\n${peer}`]) {
      writeFileSync(file, `${header}${annotated}${tail}`);
      await setRequest(file, "acme/peer", null);
      await setRequest(file, "acme/tool", null);
      assert.equal(readFileSync(file, "utf8"), `${header} {} # all packages\n${tail}`);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("format 2 filesystem edits preserve comments and qualified aliases, and refuse invalid candidates without writes", async () => {
  const root = scratch();
  try {
    const file = join(root, "spex.yaml");
    writeFileSync(file, requestsText);
    await setRequest(file, "acme/tool", { path: "tool", alias: { "skills/run": "run-tool", spec: "tool-law" } });
    const text = readFileSync(file, "utf8");
    assert.match(text, /# Keep this review note/);
    assert.deepEqual(readRequestsFile(file)?.requests.packages["acme/tool"], { path: "tool", alias: { "skills/run": "run-tool", spec: "tool-law" } });
    const rejectsRule = (rule: string) => (error: unknown) =>
      error instanceof RequestsError && error.issues.some((issue) => issue.rule === rule);
    for (const [invalid, rule] of [
      [{}, "source"],
      [{ version: "1.0.0", extra: "unexpected" }, "field"],
      [{ version: "1.0.0", path: "tool" }, "source"],
      [{ version: "1.0.0", alias: "tool" }, "alias"],
      [{ path: "/outside" }, "path"],
      [{ git: "repo", rev: "HEAD", path: "../outside" }, "path"],
      [{ version: "1.0.0", alias: { "skills/run": "BAD_NAME" } }, "alias"],
      [{ version: "*" }, "version"],
      [{ path: "../outside" }, "path"],
      [{ git: "repo" }, "git"],
      [{ version: "1.0.0", alias: { run: "run" } }, "alias"],
      [{ version: "1.0.0", alias: { "applets/view": "view" } }, "alias"],
      [{ version: "1.0.0", select: [] }, "select"],
    ] as const) {
      await assert.rejects(editRequests(file, (doc) => doc.setIn(["packages", "acme/tool"], invalid)), rejectsRule(rule));
      assert.equal(readFileSync(file, "utf8"), text);
    }
    for (const [field, value, rule] of [["language", "bad_tag", "language"], ["extra", true, "field"], ["packages", { Bad: { path: "tool" } }, "name"]] as const) {
      await assert.rejects(editRequests(file, (doc) => doc.set(field, value)), rejectsRule(rule));
      assert.equal(readFileSync(file, "utf8"), text);
    }
    for (const origin of ["https://EXAMPLE.com", "https://example.com/"]) {
      await assert.rejects(editRequests(file, (doc) => doc.set("registry", origin)), rejectsRule("registry"));
      assert.equal(readFileSync(file, "utf8"), text);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("environments-20: any `space` is ignored, stays where it stands on an edit and leaves the lock fresh", async () => {
  const root = scratch();
  try {
    const file = join(root, "spex.yaml");
    const without = parseRequests(requestsText);
    for (const space of [" https://team.example", " https://EXAMPLE.com/", " 7", "", " { a: b }"]) {
      const text = requestsText.replace("packages:", `space:${space} # an earlier version's\npackages:`);
      writeFileSync(file, text);
      const read = readRequestsFile(file)!;
      assert.deepEqual(read.requests, without, `space:${space} is no part of the requests`);
      assert.equal(lockStaleness({ format: 2, requests: requestsDigest(text), packages: {} }, text, () => null).stale, false);
      await setRequest(file, "acme/tool", null);
      assert.equal(readFileSync(file, "utf8"), text.replace(/packages:\n[^]*$/, "packages: {}\n"));
      writeFileSync(file, text);
      await writeRequests(file, { ...without, language: "en" });
      assert.ok(readFileSync(file, "utf8").includes(`space:${space} # an earlier version's\n`));
    }
    await writeRequests(file, without);
    await writeRequests(join(root, "new.yaml"), without);
    assert.ok(!readFileSync(join(root, "new.yaml"), "utf8").includes("space"), "none is written");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("legacy inputs reject before edit callbacks, preserve both files and explain how to choose a version", async () => {
  const root = scratch();
  try {
    const file = join(root, "spex.yaml");
    const lockFile = join(root, "spex.lock");
    const old = "format: 1\npackages:\n  acme/tool:\n    version: ^1.0.0\n    select: []\n";
    writeFileSync(file, old);
    let called = false;
    await assert.rejects(editRequests(file, () => { called = true; }), (error) => {
      assert.ok(error instanceof LegacyRequestsError);
      assert.match(error.message, /main in meta\.yaml.*https:\/\/spex\.sublang\.ai\/acme\/tool\b.*compare select with main.*remove select/);
      assert.doesNotMatch(error.message, /<version>|candidate|alias/);
      return true;
    });
    assert.equal(called, false);
    assert.equal(readFileSync(file, "utf8"), old);
    await assert.rejects(writeRequests(file, { format: 2, packages: {} }), LegacyRequestsError);
    assert.equal(readFileSync(file, "utf8"), old);
    writeFileSync(file, requestsText);
    const oldLock = "format: 1\nrequests: prior\npackages: {}\n";
    writeFileSync(lockFile, oldLock);
    await assert.rejects(setRequest(file, "acme/tool", null), LegacyLockError);
    assert.equal(readFileSync(file, "utf8"), requestsText);
    assert.equal(readFileSync(lockFile, "utf8"), oldLock);
    for (const format of [0, 3, 99]) {
      writeFileSync(lockFile, `format: ${format}\npackages: {}\n`);
      await assert.rejects(editRequests(file, () => { called = true; }), /spex.lock.*format/);
      assert.equal(called, false);
      assert.equal(readFileSync(file, "utf8"), requestsText);
    }
    const selected = "format: 2\nregistry: https://registry.example\npackages:\n  acme/tool:\n    version: ^1.0.0\n    select: []\n";
    assert.throws(() => parseRequests(selected), /https:\/\/registry\.example\/acme\/tool(?!\/).*remove select/);
    assert.throws(() => parseRequests(selected.replace("registry.example", "secret@registry.example")), (error) => {
      assert.ok(error instanceof LegacyRequestsError);
      assert.match(error.message, /registry/);
      assert.doesNotMatch(error.message, /secret|spex\.sublang\.ai/);
      return true;
    });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("format 2 locks roundtrip exact public order, canonical sources and full sorted inventories", async () => {
  const root = scratch();
  try {
    const lock = liveLock();
    lock.packages["acme/immutable"] = {
      source: { registry: "https://registry.example", version: "1.0.0", checksum: sha256Hex("archive") }, requiredBy: ["acme/tool"],
      main: ["spec", "skills/do"], files: [
        { path: "spec/immutable.md", sha256: sha256Hex("spec"), executable: false },
        { path: "skills/do/SKILL.md", sha256: sha256Hex("skill"), executable: true },
        // UTF-16 sorts this supplementary character before the private-use
        // character. UTF-8 byte order puts it after.
        { path: "skills/do/\u{10000}", sha256: sha256Hex("supplementary"), executable: false },
        { path: "skills/do/\ue000", sha256: sha256Hex("private"), executable: false },
        { path: "meta.yaml", sha256: sha256Hex("manifest"), executable: false },
      ],
    };
    const text = await writeLock(join(root, "spex.lock"), lock);
    assert.equal(text, serializeLock(lock));
    const roundtrip = await readLock(join(root, "spex.lock"));
    assert.equal(roundtrip?.format, 2);
    assert.deepEqual(roundtrip?.packages["acme/tool"]?.main, ["skills/run", "spec"]);
    assert.deepEqual(roundtrip?.packages["acme/immutable"]?.files.map((file) => file.path), [
      "meta.yaml", "skills/do/SKILL.md", "skills/do/\ue000", "skills/do/\u{10000}", "spec/immutable.md",
    ]);
    assert.ok(!/artifacts:|exports:|requires:/.test(text));
    assert.ok(text.indexOf("acme/immutable:") < text.indexOf("acme/tool:"));
    const invalid: [string, (raw: any) => void][] = [
      ["requests", (raw) => { raw.requests = "SHA"; }],
      ["main", (raw) => { raw.packages["acme/immutable"].files.pop(); }],
      ["main", (raw) => { raw.packages["acme/immutable"].main.push("skills/missing"); }],
      ["field", (raw) => { raw.packages["acme/tool"].source.requires = {}; }],
      ["field", (raw) => { delete raw.packages["acme/tool"].main; }],
      ["main", (raw) => { raw.packages["acme/tool"].main = ["run"]; }],
      ["registry", (raw) => { raw.packages["acme/immutable"].source.registry += "/"; }],
      ["path", (raw) => { raw.packages["acme/immutable"].files[0].path = "../escape"; }],
      ["path", (raw) => { raw.packages["acme/immutable"].files[0].path = "NUL.txt"; }],
      ["path", (raw) => { raw.packages["acme/immutable"].files.push({ ...raw.packages["acme/immutable"].files[0], path: "META.YAML" }); }],
    ];
    for (const [rule, change] of invalid) {
      const raw = parseYaml(text);
      change(raw);
      // Parsing files from disk exercises the same boundary an installer reads.
      writeFileSync(join(root, "bad.lock"), JSON.stringify(raw));
      await assert.rejects(readLock(join(root, "bad.lock")), (error: unknown) =>
        error instanceof LockError && error.issues.some((issue) => issue.rule === rule));
      assert.equal(readFileSync(join(root, "spex.lock"), "utf8"), text);
    }
    assert.deepEqual(parseLock(text), roundtrip);
    // JavaScript callers can hand the library an old in-memory lock.
    await assert.rejects(writeLock(join(root, "spex.lock"), { ...lock, format: 1 } as unknown as Lock), LegacyLockError);
    assert.equal(readFileSync(join(root, "spex.lock"), "utf8"), text);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("live manifest identity, version, dependencies and ordered main mark a filesystem lock stale", async () => {
  const root = scratch();
  try {
    const lock = liveLock();
    await writeLock(join(root, "spex.lock"), lock);
    const manifestFile = join(root, "meta.yaml");
    const original = { format: 3, org: "acme", name: "tool", version: "1.0.0", dependencies: {}, main: ["skills/run", "spec"] };
    const source = () => {
      const result = parseReleaseManifest(parseYaml(readFileSync(manifestFile, "utf8")));
      assert.ok(result.manifest);
      return result.manifest;
    };
    writeFileSync(manifestFile, JSON.stringify(original));
    assert.deepEqual(lockStaleness(lock, requestsText, source), { stale: false });
    for (const change of [{ name: "other" }, { version: "1.0.1" }, { dependencies: { "acme/dep": "^1.0.0" } }, { main: ["spec", "skills/run"] }]) {
      writeFileSync(manifestFile, JSON.stringify({ ...original, ...change }));
      assert.equal(lockStaleness(lock, requestsText, source).stale, true);
    }
    assert.equal(lockStaleness(lock, `${requestsText}\n`, () => null).stale, true);
    assert.equal(lockStaleness(lock, requestsText, () => null).stale, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
