// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The lock a versioned write and a home file change hold (storage-69),
// contended by real processes: no write is lost, and a lock left behind
// is taken over only where its holder has ended.

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs, { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { hostname, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { fileVersion, readVersioned, removeVersioned, VersionConflictError, writeVersionedBytes, writeWorkingBytes, WrongEntryError } from "./lib/files.js";
import { homeFilePath, readHomeFile, updateHomeFile } from "./lib/home-file.js";

const MINUTE = 60_000;
const FILES = JSON.stringify(new URL("./lib/files.js", import.meta.url).href);
const HOME_FILE = JSON.stringify(new URL("./lib/home-file.js", import.meta.url).href);
/** Run a step again after a busy lock and, for a caller that reads
 * again each time, after a conflict. */
const RETRY = `
  function retried(step, codes) {
    for (;;) {
      try { return step(); }
      catch (error) { if (!codes.includes(error.code ?? error.name)) throw error; }
    }
  }
`;

function scratch(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "spex-locks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Run one script in `count` processes at once, each given its number. */
async function together(count: number, script: string, ...args: string[]): Promise<void> {
  await Promise.all(Array.from({ length: count }, (_, id) => new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script, String(id), ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (text: string) => { stderr += text; });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`writer ${id} exited ${code}: ${stderr}`))));
  })));
}

/** The process ID of a process of this machine that has ended. */
function endedPid(): number {
  return Number(spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }).stdout);
}

/** Run `step` with every synchronous read of `file` first calling
 * `reading`: a versioned write reads its file once, to compare it. */
function whileReading(t: TestContext, file: string, reading: () => void, step: () => void): void {
  const read = fs.readFileSync;
  t.mock.method(fs, "readFileSync", ((...args: Parameters<typeof read>) => {
    if (args[0] === file) reading();
    return read(...args);
  }) as typeof read);
  syncBuiltinESMExports();
  try { step(); } finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
}

test("storage-70: versioned writes of several processes lose none", async (t) => {
  const dir = scratch(t);
  const file = join(dir, "spex.yaml");
  // They begin by taking over one ended lock, all at once.
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: endedPid(), host: hostname(), createdAt: new Date().toISOString() }));
  await together(6, `
    import { readVersioned, writeVersionedBytes } from ${FILES};
    ${RETRY}
    const [id, file] = process.argv.slice(1);
    for (let i = 0; i < 40; i += 1) retried(() => {
      const { bytes, version } = readVersioned(file);
      writeVersionedBytes(file, (bytes ?? "") + id + ":" + i + "\\n", version);
    }, ["VersionConflictError", "file_busy"]);
  `, file);
  const lines = readFileSync(file, "utf8").trimEnd().split("\n");
  assert.equal(lines.length, 240, "[storage-69] each write that returned stands");
  assert.equal(new Set(lines).size, 240);
  assert.deepEqual(readdirSync(dir), ["spex.yaml"], "[storage-69] no lock or temporary file is left");
});

test("storage-70: a versioned write cannot be made between another's check and its replacement", (t) => {
  const file = join(scratch(t), "spex.yaml");
  writeFileSync(file, "first\n");
  const version = fileVersion(file);
  const attempt = (): string => {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import { writeVersionedBytes } from ${FILES};
      try { writeVersionedBytes(process.argv[1], "theirs\\n", process.argv[2]); console.log("wrote"); }
      catch (error) { console.log(error.code ?? error.name); }
    `, file, String(version)], { encoding: "utf8" });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout.trim();
  };
  const rename = fs.renameSync;
  let during = "";
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === file) during = attempt();
    rename(from, to);
  });
  syncBuiltinESMExports();
  try { writeVersionedBytes(file, "ours\n", version); }
  finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
  assert.equal(during, "file_busy", "[storage-69] the lock covers the check and the replacement");
  assert.equal(attempt(), "VersionConflictError");
  assert.equal(readFileSync(file, "utf8"), "ours\n");
});

test("storage-70: home file changes of several processes all land", async (t) => {
  const home = join(scratch(t), "home");
  // No conflict is retried: each change reads the file under the lock.
  await together(6, `
    import { updateHomeFile } from ${HOME_FILE};
    ${RETRY}
    const [id, home] = process.argv.slice(1);
    const account = { id, login: "reader" + id, displayName: null };
    for (let i = 0; i < 10; i += 1) retried(() => updateHomeFile(home, (current) => ({ ...current,
      instances: [...current.instances, { origin: "https://space-" + id + "-" + i + ".example", clientId: "spex", account }] }), { env: {} }), ["file_busy"]);
  `, home);
  const origins = readHomeFile(home)!.instances.map((instance) => instance.origin).sort();
  const expected = Array.from({ length: 60 }, (_, n) => `https://space-${Math.floor(n / 10)}-${n % 10}.example`).sort();
  assert.deepEqual(origins, expected, "[storage-2] every instance stands");
  assert.deepEqual(readdirSync(home), ["home.yaml"], "[storage-69] no lock or temporary file is left");
});

test("storage-70: a file changed or locked by another writer is not removed", (t) => {
  const file = join(scratch(t), "spex.yaml");
  writeFileSync(file, "first\n");
  const version = fileVersion(file)!;
  writeFileSync(file, "theirs\n");
  assert.throws(() => removeVersioned(file, version), VersionConflictError);
  const theirs = fileVersion(file)!;
  // A running process holds the lock: its write may still follow.
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() }));
  assert.throws(() => removeVersioned(file, theirs), { code: "file_busy" });
  assert.equal(readFileSync(file, "utf8"), "theirs\n", "[storage-69] another writer's file stands");
  rmSync(`${file}.lock`);
  removeVersioned(file, theirs);
  assert.equal(existsSync(file), false);
  assert.throws(() => removeVersioned(file, theirs), VersionConflictError);
});

test("storage-70: a write that is refused or fails leaves no lock and no folder", (t) => {
  const dir = scratch(t);
  const file = join(dir, "spex.yaml");
  writeVersionedBytes(file, "first\n", null);
  assert.throws(() => writeVersionedBytes(file, "second\n", null), VersionConflictError);
  t.mock.method(fs, "renameSync", () => { throw Object.assign(new Error("disk"), { code: "EIO" }); });
  syncBuiltinESMExports();
  try { assert.throws(() => writeVersionedBytes(file, "second\n", fileVersion(file)), { code: "EIO" }); }
  finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
  assert.throws(() => writeVersionedBytes(join(dir, "gone", "spex.yaml"), "first\n", null), VersionConflictError);
  assert.throws(() => updateHomeFile(dir, () => { throw new Error("refused"); }, { env: {} }), /refused/);
  assert.deepEqual(readdirSync(dir), ["spex.yaml"], "[storage-69] the lock goes and no folder is made");
  assert.equal(readFileSync(file, "utf8"), "first\n");
});

test("storage-70: a folder, a pipe or a link to a pipe at the file, or anything but a file at its lock, is named and kept", (t) => {
  const dir = scratch(t);
  const file = join(dir, "spex.yaml");
  const named = (path: string, kind = "a folder") => (error: unknown): boolean => error instanceof WrongEntryError && error.code === "wrong_entry"
    && error.path === path && error.kind === kind && error.needs === "file" && error.message === `${path} is ${kind} where Spex needs a file: move it aside`;
  mkdirSync(file);
  assert.throws(() => writeWorkingBytes(file, "ours\n"), named(file), "[storage-73]");
  assert.throws(() => writeVersionedBytes(file, "ours\n", null), named(file), "[storage-73]");
  assert.throws(() => removeVersioned(file, "0".repeat(64)), named(file), "[storage-73]");
  if (process.platform !== "win32") {
    const pipe = join(dir, "pipe");
    execFileSync("mkfifo", [pipe]);
    assert.throws(() => writeVersionedBytes(pipe, "ours\n", null), named(pipe, "neither a file nor a folder"), "[storage-73] a pipe is refused, never waited for");
    assert.throws(() => removeVersioned(pipe, "0".repeat(64)), named(pipe, "neither a file nor a folder"), "[storage-73]");
    const link = join(dir, "link");
    symlinkSync(pipe, link);
    assert.throws(() => writeVersionedBytes(link, "ours\n", null), named(link, "a link"), "[storage-73] nor is one a link leads to");
    assert.throws(() => removeVersioned(link, "0".repeat(64)), named(link, "a link"), "[storage-73]");
    rmSync(link);
    rmSync(pipe);
  }
  assert.deepEqual(readdirSync(dir), ["spex.yaml"], "[storage-73] the folder stays and no other file is left");
  rmSync(file, { recursive: true });
  writeFileSync(file, "first\n");
  const lock = `${file}.lock`;
  const version = fileVersion(file)!;
  for (const kind of process.platform === "win32" ? ["a folder"] : ["a folder", "a link"]) {
    if (kind === "a folder") mkdirSync(lock);
    else symlinkSync("elsewhere", lock);
    assert.throws(() => writeVersionedBytes(file, "ours\n", version), named(lock, kind), "[storage-73]");
    assert.throws(() => removeVersioned(file, version), named(lock, kind), "[storage-73]");
    assert.equal(readFileSync(file, "utf8"), "first\n", "[storage-73] the file is unchanged");
    assert.deepEqual(readdirSync(dir), ["spex.yaml", "spex.yaml.lock"], "[storage-73] what stands at the lock stays");
    rmSync(lock, { recursive: true });
  }
});

/** Locks left on the file, and whether the next writer takes each over. */
const LEFT: [name: string, taken: boolean, lock: () => { payload: unknown; madeAt?: number }][] = [
  ["by a process that ended", true, () => ({ payload: { pid: endedPid(), host: hostname(), createdAt: new Date().toISOString() } })],
  ["before this machine started", true, () => ({ payload: { pid: process.ppid, host: hostname(), createdAt: new Date(Date.now() - uptime() * 1000 - MINUTE).toISOString() } })],
  ["by an earlier process with this one's ID", true, () => ({ payload: { pid: process.pid, host: hostname(), createdAt: new Date(Date.now() - process.uptime() * 1000 - 1000).toISOString() } })],
  ["just now by a running process", false, () => ({ payload: { pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() } })],
  ["for a while by a running process", false, () => ({ payload: { pid: process.ppid, host: hostname(), createdAt: new Date(Date.now() - Math.min(60 * MINUTE, uptime() * 500)).toISOString() } })],
  ["nine minutes ago on another machine", false, () => ({ payload: { pid: endedPid(), host: "elsewhere.invalid", createdAt: new Date(Date.now() - 9 * MINUTE).toISOString() } })],
  ["eleven minutes ago on another machine", true, () => ({ payload: { pid: process.ppid, host: "elsewhere.invalid", createdAt: new Date(Date.now() - 11 * MINUTE).toISOString() } })],
  ["nine minutes ago by an unnamed holder", false, () => ({ payload: "?", madeAt: Date.now() - 9 * MINUTE })],
  ["eleven minutes ago by an unnamed holder", true, () => ({ payload: "?", madeAt: Date.now() - 11 * MINUTE })],
];

for (const [name, taken, lock] of LEFT) {
  test(`storage-70: a lock left ${name} is ${taken ? "taken over" : "kept"}`, (t) => {
    const dir = scratch(t);
    const file = join(dir, "spex.yaml");
    writeFileSync(file, "first\n");
    const sidecar = `${file}.lock`;
    const { payload, madeAt } = lock();
    writeFileSync(sidecar, JSON.stringify(payload));
    if (madeAt !== undefined) utimesSync(sidecar, madeAt / 1000, madeAt / 1000);
    const write = () => writeVersionedBytes(file, "second\n", fileVersion(file));
    if (taken) write();
    else {
      assert.throws(write, { code: "file_busy", file, message: `Another Spex process is changing ${file} — nothing was changed; retry` });
      assert.equal(readFileSync(sidecar, "utf8"), JSON.stringify(payload));
    }
    assert.equal(readFileSync(file, "utf8"), taken ? "second\n" : "first\n");
    assert.deepEqual(readdirSync(dir), taken ? ["spex.yaml"] : ["spex.yaml", "spex.yaml.lock"]);
  });
}

test("storage-70: a writer that no longer holds the lock changes nothing", (t) => {
  const dir = scratch(t);
  const file = join(dir, "spex.yaml");
  writeFileSync(file, "first\n");
  const { version } = readVersioned(file);
  const sidecar = `${file}.lock`;
  whileReading(t, file, () => writeFileSync(sidecar, "another writer's"), () => {
    assert.throws(() => writeVersionedBytes(file, "second\n", version), { code: "file_busy" });
  });
  assert.equal(readFileSync(file, "utf8"), "first\n");
  assert.equal(readFileSync(sidecar, "utf8"), "another writer's", "[storage-69] the other writer's lock stands");
  assert.deepEqual(readdirSync(dir), ["spex.yaml", "spex.yaml.lock"]);
});

test("storage-70: a write under no version takes no lock", (t) => {
  const file = join(scratch(t), "spex.yaml");
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() }));
  writeWorkingBytes(file, "first\n");
  assert.equal(readFileSync(file, "utf8"), "first\n");
  assert.ok(existsSync(`${file}.lock`));
});

test("storage-70: a home file change waits for no longer than a write does and changes nothing", (t) => {
  const home = scratch(t);
  updateHomeFile(home, (current) => current, { env: {} });
  const file = homeFilePath(home);
  const before = readFileSync(file, "utf8");
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), createdAt: new Date().toISOString() }));
  assert.throws(() => updateHomeFile(home, (current) => ({ ...current, own: "other" })), { code: "file_busy" });
  assert.equal(readFileSync(file, "utf8"), before);
});
