// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Bringing an environment that requests and locks no package to format 2
// (environments-110), called as a host calls it.
import assert from "node:assert/strict";
import fs, { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { VersionConflictError } from "../files.js";
import { inspectEnvironment, LegacyLockError, LegacyRequestsError, lockStaleness, parseLock, parseRequests, prepareProjectEnvironment, reformatEmptyEnvironment, serializeLock, sha256Hex } from "./index.js";

const YAML = "spex.yaml";
const LOCK = "spex.lock";
type Bytes = string | Buffer | null;

/** The bytes app 0.9.0-beta.31 wrote, with a reader's comment. */
const EARLIER = "# ours\nformat: 1\nregistry: https://spex.sublang.ai\npackages: {}\n";
const LATER = "# ours\nformat: 2\nregistry: https://spex.sublang.ai\npackages: {}\n";
const EARLIER_LOCK = `format: 1\nrequests: ${"a".repeat(64)}\npackages: {}\n`;
const lockOf = (requests: string): string => `format: 2\nrequests: ${sha256Hex(requests)}\npackages: {}\n`;

function scratch(t: TestContext, requests: Bytes, lock: Bytes): string {
  const root = mkdtempSync(join(tmpdir(), "spex-reformat-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, bytes] of [[YAML, requests], [LOCK, lock]] as const) if (bytes !== null) writeFileSync(join(root, name), bytes);
  return root;
}

const read = (root: string, name: string): Buffer | null => existsSync(join(root, name)) ? readFileSync(join(root, name)) : null;
const buffer = (bytes: Bytes): Buffer | null => bytes === null ? null : Buffer.from(bytes);
const left = (root: string): string[] => readdirSync(root).sort();

test("environments-110: an environment with no package becomes a current format 2 pair, only the format's value changed", (t) => {
  const windows = `\uFEFF${EARLIER.replaceAll("\n", "\r\n")}`;
  const cases: [string, string, Bytes, string, string[]][] = [
    ["both in format 1", EARLIER, EARLIER_LOCK, LATER, [YAML, LOCK]],
    ["no lock", EARLIER, null, LATER, [YAML, LOCK]],
    ["a format 2 lock", EARLIER, lockOf(EARLIER), LATER, [YAML, LOCK]],
    ["a lock already current", EARLIER, lockOf(LATER), LATER, [YAML]],
    ["the lock alone in format 1", LATER, EARLIER_LOCK, LATER, [LOCK]],
    ["a byte-order mark and CRLF", windows, EARLIER_LOCK, windows.replace("format: 1", "format: 2"), [YAML, LOCK]],
    ["spacing, an inline comment and no final newline", "---\npackages: {} # é 1\nformat:   1   # was 1", null, "---\npackages: {} # é 1\nformat:   2   # was 1", [YAML, LOCK]],
    ["flow style", "{format: 1, packages: {}}\n", EARLIER_LOCK, "{format: 2, packages: {}}\n", [YAML, LOCK]],
    ["a tagged value", "format: !!int 1\npackages: {}\n", null, "format: !!int 2\npackages: {}\n", [YAML, LOCK]],
  ];
  for (const [what, requests, lock, expected, files] of cases) {
    const root = scratch(t, requests, lock);
    assert.deepEqual(reformatEmptyEnvironment(root), files, `[environments-109] ${what}: the files written`);
    assert.deepEqual(read(root, YAML), Buffer.from(expected), `[environments-109] ${what}: every other byte kept`);
    assert.deepEqual(read(root, LOCK), Buffer.from(lockOf(expected)), `[environments-109] ${what}: the empty lock`);
    assert.equal(lockStaleness(parseLock(read(root, LOCK)!.toString()), read(root, YAML)!.toString(), () => null).stale, false);
    assert.deepEqual(reformatEmptyEnvironment(root), [], `[environments-109] ${what}: nothing left to convert`);
    assert.deepEqual(left(root), [LOCK, YAML].sort());
  }
  assert.equal(lockOf(LATER), serializeLock({ format: 2, requests: sha256Hex(LATER), packages: {} }));
  if (process.platform !== "win32") {
    const root = scratch(t, EARLIER, EARLIER_LOCK);
    chmodSync(join(root, YAML), 0o600);
    reformatEmptyEnvironment(root);
    assert.equal(statSync(join(root, YAML)).mode & 0o777, 0o600);
  }
});

test("environments-110: any other environment stays byte for byte and reports no file", (t) => {
  const request = EARLIER.replace("packages: {}", "packages:\n  acme/tool:\n    version: ^1.0.0");
  const cases: [string, Bytes, Bytes][] = [
    ["a request", request, EARLIER_LOCK],
    ["a scalar request", "format: 1\npackages:\n  acme/tool: 1.0.0\n", null],
    ["a format 2 request beside an old lock", request.replace("format: 1", "format: 2"), EARLIER_LOCK],
    ["a locked package", EARLIER, "format: 1\npackages:\n  acme/tool: {}\n"],
    ["a locked package beside format 2 requests", LATER, "format: 1\npackages:\n  acme/tool: {}\n"],
    ["newer requests", EARLIER.replace("format: 1", "format: 3"), EARLIER_LOCK],
    ["a newer lock", EARLIER, "format: 3\npackages: {}\n"],
    ["an unknown format", EARLIER.replace("format: 1", "format: 0"), null],
    ["a quoted format", EARLIER.replace("format: 1", 'format: "1"'), null],
    ["requests that do not parse", "format: 1\npackages: {\n", EARLIER_LOCK],
    ["a repeated key", `${EARLIER}format: 1\n`, null],
    ["two documents", `${EARLIER}---\n${EARLIER}`, null],
    ["a lock that does not parse", EARLIER, "format: 1\npackages: {\n"],
    ["an empty lock", EARLIER, ""],
    ["requests that are not UTF-8", Buffer.concat([Buffer.from([0x23, 0xe9, 0x0a]), Buffer.from(EARLIER)]), EARLIER_LOCK],
    ["a lock that is not UTF-8", EARLIER, Buffer.concat([Buffer.from([0x23, 0xe9, 0x0a]), Buffer.from(EARLIER_LOCK)])],
    ["an invalid registry", EARLIER.replace("sublang.ai", "sublang.ai/"), EARLIER_LOCK],
    ["an unknown field", `${EARLIER}x-note: 1\n`, null],
    ["an invalid field in format 2", `${LATER}x-note: 1\n`, EARLIER_LOCK],
    ["no packages", "format: 1\n", null],
    ["packages without a value", "format: 1\npackages:\n", null],
    ["packages as a list", "format: 1\npackages: []\n", null],
    ["no requests", null, EARLIER_LOCK],
    ["a pair in format 2", LATER, lockOf(LATER)],
    ["a stale pair in format 2", LATER, lockOf("other")],
    ["format 2 requests without a lock", LATER, null],
  ];
  for (const [what, requests, lock] of cases) {
    const root = scratch(t, requests, lock);
    assert.deepEqual(reformatEmptyEnvironment(root), [], `[environments-109] ${what}`);
    assert.deepEqual([read(root, YAML), read(root, LOCK)], [buffer(requests), buffer(lock)], `[environments-109] ${what}`);
  }
});

test("environments-110: a link at either file stays one, its target unchanged", { skip: process.platform === "win32" }, (t) => {
  for (const name of [YAML, LOCK]) for (const dangling of [false, true]) {
    const root = scratch(t, EARLIER, EARLIER_LOCK);
    const bytes = readFileSync(join(root, name));
    const target = join(root, "shared");
    linkSync(join(root, name), target);
    rmSync(join(root, name));
    if (dangling) rmSync(target);
    symlinkSync(target, join(root, name));
    assert.deepEqual(reformatEmptyEnvironment(root), [], "[environments-109]");
    assert.ok(lstatSync(join(root, name)).isSymbolicLink(), "[environments-109]");
    if (!dangling) assert.deepEqual(readFileSync(target), bytes, "[environments-109]");
    const other = name === YAML ? LOCK : YAML;
    assert.equal(readFileSync(join(root, other), "utf8"), other === YAML ? EARLIER : EARLIER_LOCK);
  }
});

/** Act as the library replaces a file, just before the rename or after. */
function atReplacement(t: TestContext, act: (target: string) => void, after: (target: string) => void = () => {}): void {
  const rename = fs.renameSync;
  const restore = (): void => { fs.renameSync = rename; syncBuiltinESMExports(); };
  t.after(restore);
  fs.renameSync = (from, to) => { act(String(to)); rename(from, to); after(String(to)); };
  syncBuiltinESMExports();
}

const denied = (path: string): Error => Object.assign(new Error(`EACCES: ${path}`), { code: "EACCES", path });

test("environments-110: an edit of the lock while either file is written stands, and the requests are restored", (t) => {
  // The edit comes as the library opens a file of its own beside the one
  // it writes: spex.yaml first, then the lock once spex.yaml is replaced.
  for (const during of [YAML, LOCK]) for (const lock of [EARLIER_LOCK, null]) {
    const root = scratch(t, EARLIER, lock);
    const edited = "format: 1\npackages:\n  acme/tool: {}\n";
    const open = fs.openSync;
    t.after(() => { fs.openSync = open; syncBuiltinESMExports(); });
    fs.openSync = (path, ...rest) => {
      if (String(path).startsWith(`${join(root, during)}.`)) writeFileSync(join(root, LOCK), edited);
      return open(path, ...rest);
    };
    syncBuiltinESMExports();
    assert.throws(() => reformatEmptyEnvironment(root), VersionConflictError);
    fs.openSync = open;
    syncBuiltinESMExports();
    assert.equal(readFileSync(join(root, LOCK), "utf8"), edited, "[environments-109] the edit stands");
    assert.equal(readFileSync(join(root, YAML), "utf8"), EARLIER, "[environments-109] the requests restored");
    assert.deepEqual(left(root), [LOCK, YAML].sort());
  }
});

test("environments-110: no lock is written for requests edited once they are converted", (t) => {
  for (const lock of [EARLIER_LOCK, null]) {
    const root = scratch(t, EARLIER, lock);
    const edited = `${LATER}# theirs\n`;
    atReplacement(t, () => {}, (target) => { if (target === join(root, YAML)) writeFileSync(target, edited); });
    assert.throws(() => reformatEmptyEnvironment(root), VersionConflictError);
    assert.equal(readFileSync(join(root, YAML), "utf8"), edited, "[environments-109] the edit stands");
    assert.deepEqual(read(root, LOCK), buffer(lock), "[environments-109] the lock as it stood");
  }
});

test("environments-110: a file that cannot be read fails the call and changes neither", (t) => {
  for (const name of [YAML, LOCK]) {
    const root = scratch(t, name === YAML ? null : EARLIER, name === LOCK ? null : EARLIER_LOCK);
    mkdirSync(join(root, name));
    assert.throws(() => reformatEmptyEnvironment(root), { code: "EISDIR" }, "[environments-109]");
    const other = name === YAML ? LOCK : YAML;
    assert.equal(readFileSync(join(root, other), "utf8"), other === YAML ? EARLIER : EARLIER_LOCK);
  }
});

test("environments-110: a lock that cannot be written restores the requests, and a failed restore reports both causes", (t) => {
  const edited = `${LATER}# theirs\n`;
  for (const mode of ["restored", "restore denied", "edited meanwhile"] as const) {
    const root = scratch(t, EARLIER, EARLIER_LOCK);
    let failed = false;
    atReplacement(t, (target) => {
      if (target === join(root, LOCK)) {
        failed = true;
        if (mode === "edited meanwhile") writeFileSync(join(root, YAML), edited);
        throw denied(target);
      }
      if (failed && target === join(root, YAML) && mode === "restore denied") throw denied(target);
    });
    assert.throws(() => reformatEmptyEnvironment(root), (error: unknown) => {
      if (mode === "restored") return (error as NodeJS.ErrnoException).code === "EACCES";
      assert.ok(error instanceof AggregateError, "[environments-109] both causes");
      assert.equal(error.errors.length, 2);
      assert.equal(error.errors[1] instanceof VersionConflictError, mode === "edited meanwhile");
      return true;
    });
    assert.equal(readFileSync(join(root, YAML), "utf8"),
      mode === "restored" ? EARLIER : mode === "edited meanwhile" ? edited : LATER, `[environments-109] ${mode}`);
    assert.equal(readFileSync(join(root, LOCK), "utf8"), EARLIER_LOCK, "[environments-109] the lock as it stood");
  }
});

test("environments-87: inspection and startup preparation refuse an empty format 1 pair and leave it unchanged", (t) => {
  const root = scratch(t, EARLIER, EARLIER_LOCK);
  assert.throws(() => inspectEnvironment(root), LegacyRequestsError, "[environments-80]");
  assert.throws(() => prepareProjectEnvironment(root), LegacyLockError, "[environments-80]");
  assert.throws(() => parseRequests(EARLIER), LegacyRequestsError, "[environments-80]");
  assert.deepEqual([read(root, YAML), read(root, LOCK)], [buffer(EARLIER), buffer(EARLIER_LOCK)]);
});
