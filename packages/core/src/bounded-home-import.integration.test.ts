// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { createSessionStore } from "@sublang/playbook/session-store";
import { createAssetStore } from "@sublang/playbook/session-assets";
import { Store } from "./store.js";
import { Home } from "./home.js";
import { finishBoundedHomeSessions, holdEarlierHomeSessions, stageBoundedHomeSessions } from "./migrate-bounded-sessions.js";
import { reserveStorageHome } from "./storage-git.js";
import { sha256 } from "@sublang/spex/files";
import { seedHistorySession } from "./testing/demo.js";
import { readSessionManifest, readSessionReplay, writeSessionManifest } from "./testing/session-storage.js";
import { scratchDir } from "./testing/scratch.js";

const machineIdentity = "machine-id:v1:00000000-0000-4000-8000-0000000000aa";
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "Import Fixture", GIT_AUTHOR_EMAIL: "import@example.test", GIT_COMMITTER_NAME: "Import Fixture", GIT_COMMITTER_EMAIL: "import@example.test" };
function fixture() {
  const root = scratchDir("spex-bounded-import-"); const home = join(root, "home"); const cwd = join(root, "project");
  mkdirSync(home); mkdirSync(cwd); execFileSync("git", ["init", "-q", cwd], { env });
  return { root, home, cwd };
}
/** A CLI session in the home's root `sessions/`; `large`, it holds a
 * record past the per-file bound, which Playbook keeps in blob parts. */
async function source(home: string, cwd: string, options: { large?: boolean } = {}) {
  const sessionsDir = join(home, "sessions");
  const id = await seedHistorySession(sessionsDir, cwd, [
    { type: "turn_started", turnId: 1, timestamp: 1000, turn: { id: 1, prompt: "Bounded CLI history" } },
    ...(options.large ? [{ type: "captain_status", turnId: 1, timestamp: 1000, message: `large ${"x".repeat(9 * 1024 * 1024)}` }] : []),
    { type: "turn_finished", turnId: 1, timestamp: 1001 },
  ]);
  const assets = createAssetStore({ directory: join(sessionsDir, `${id}.assets`) }); await assets.prepare();
  const bytes = Buffer.from("synthetic session-owned asset\n");
  const asset = await assets.importAsset({ bytes, name: "fixture.bin", mimeType: "application/octet-stream" });
  const path = join(sessionsDir, `${id}.json`); const manifest = await readSessionManifest(path);
  manifest.assets = { version: 1, entries: [asset] }; await writeSessionManifest(path, manifest);
  const shared = createSessionStore({ sessionsDir }); await shared.prepare();
  const hints = "synthetic local continuation hint\n";
  writeFileSync(join(sessionsDir, `${id}.hints.json`), hints, { mode: 0o600 });
  const semantic = await shared.readManifest(id); const physical = readFileSync(path);
  assert.equal(JSON.parse(physical.toString()).schemaVersion, 9);
  const replay = await readSessionReplay(path);
  const blobsDir = join(sessionsDir, `${id}.blobs`);
  const blobs = new Map(existsSync(blobsDir) ? readdirSync(blobsDir).map((name) => [name, readFileSync(join(blobsDir, name))]) : []);
  assert.equal(blobs.size > 0, options.large === true);
  return { id, sessionsDir, shared, semantic, physical, replay, blobs, asset, bytes, hints };
}
function receipt(home: string) {
  const migrations = join(home, "local", "migrations");
  for (const id of readdirSync(migrations)) {
    const dir = join(migrations, id); const file = join(dir, "receipt.json");
    if (!existsSync(file)) continue;
    const value = JSON.parse(readFileSync(file, "utf8"));
    if (value.kind === "bounded-sessions") return { dir, value };
  }
  throw new Error("bounded import receipt missing");
}
function established(home: string, cwd: string): string {
  const store = new Store({ dir: home, own: "tester", machineIdentity, env });
  try { return store.registerProject(cwd, "Project").id; } finally { store.close(); }
}

test("storage-47: a bounded family is retained before the released former-home migration, then imported whole", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const project = randomUUID(); const alias = join(f.root, "former-project");
  mkdirSync(join(f.home, "local"), { mode: 0o700 });
  writeFileSync(join(f.home, "projects.json"), JSON.stringify({ v: 2, projects: [{ id: project, name: "Project", registeredAt: 1 }] }));
  writeFileSync(join(f.home, "local", "project-paths.json"), JSON.stringify({ v: 1, bindings: [{ id: project, path: f.cwd, aliases: [alias] }] }));
  const seeded = await source(f.home, alias, { large: true });
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close()); await store.initializeSessions();
  const key = store.home.keyForFolder(f.cwd)!;
  assert.equal(store.sessionRepository(seeded.id), key, "the recorded alias selects its project's clone");
  const destination = store.sessionStore(key);
  assert.deepEqual(await destination.readManifest(seeded.id), seeded.semantic);
  assert.deepEqual(readFileSync(join(destination.sessionsDir, `${seeded.id}.json`)), seeded.physical);
  assert.deepEqual(await readSessionReplay(join(destination.sessionsDir, `${seeded.id}.json`)), seeded.replay);
  for (const [name, bytes] of seeded.blobs) assert.deepEqual(readFileSync(join(destination.sessionsDir, `${seeded.id}.blobs`, name)), bytes);
  assert.equal((await destination.validate(seeded.id)).integrityValid, true);
  assert.deepEqual(Buffer.from(await destination.readAsset(seeded.id, seeded.asset)), seeded.bytes);
  assert.equal(readFileSync(join(destination.sessionsDir, `${seeded.id}.hints.json`), "utf8"), seeded.hints);
  assert.equal(existsSync(join(seeded.sessionsDir, `${seeded.id}.json`)), false);
  assert.equal(existsSync(join(seeded.sessionsDir, `${seeded.id}.replay`)), false);
  assert.equal(existsSync(join(seeded.sessionsDir, `${seeded.id}.blobs`)), false);
  const imported = receipt(f.home);
  assert.equal(imported.value.complete, true);
  assert.ok(readdirSync(join(f.home, "local", "migrations")).some((id) => {
    const path = join(f.home, "local", "migrations", id, "receipt.json");
    return existsSync(path) && JSON.parse(readFileSync(path, "utf8")).kind === "groups";
  }), "the released groups migration has its separate receipt");
  for (const file of imported.value.sessions[0].files) assert.equal(sha256(readFileSync(join(imported.dir, "inputs", seeded.id, file.path))), file.sha256);
  assert.equal(execFileSync("git", ["-C", dirname(destination.sessionsDir), "check-ignore", `${`sessions/${seeded.id}.hints.json`}`], { env, encoding: "utf8" }).trim(), `sessions/${seeded.id}.hints.json`);
});

test("storage-47: a later default-location bounded session respects a held source lease and resumes identical partial publication", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const key = established(f.home, f.cwd); const seeded = await source(f.home, f.cwd);
  const held = await seeded.shared.acquireManagement(seeded.id);
  try { await assert.rejects(() => Store.open({ dir: f.home, own: "tester", machineIdentity, env }), /lease|owner|active|held/i); }
  finally { await held.release(); }
  assert.deepEqual(readFileSync(join(seeded.sessionsDir, `${seeded.id}.json`)), seeded.physical);
  const release = reserveStorageHome(f.home, machineIdentity);
  try {
    await stageBoundedHomeSessions(f.home);
    const imported = receipt(f.home); const entry = imported.value.sessions[0];
    const segment = entry.files.find((file: { path: string }) => file.path.startsWith(`${seeded.id}.replay/`));
    assert.ok(segment);
    const sessions = join(Home.load(f.home).clonePath(key), "sessions");
    mkdirSync(dirname(join(sessions, segment.path)), { recursive: true, mode: 0o700 });
    writeFileSync(join(sessions, segment.path), readFileSync(join(imported.dir, "inputs", seeded.id, segment.path)), { mode: 0o600 });
  } finally { release(); }
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close()); await store.initializeSessions();
  assert.equal(store.sessionRepository(seeded.id), key);
  assert.deepEqual(await store.sessionStore(key).readManifest(seeded.id), seeded.semantic);
  assert.equal(receipt(f.home).value.complete, true);
});

test("storage-47: bounded CLI import follows the instances migration of a one-instance home", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const key = established(f.home, f.cwd);
  const file = join(f.home, "home.yaml"); const prior = parseYaml(readFileSync(file, "utf8"));
  writeFileSync(file, stringifyYaml({ format: 1, device: prior.device, host: { url: "https://spex.pub", clientId: "spex" }, own: prior.own, folders: prior.folders }), { mode: 0o600 });
  const seeded = await source(f.home, f.cwd);
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close()); await store.initializeSessions();
  assert.equal(parseYaml(readFileSync(file, "utf8")).format, 2);
  assert.equal(store.sessionRepository(seeded.id), key);
  assert.deepEqual(await store.sessionStore(key).readManifest(seeded.id), seeded.semantic);
  assert.equal(receipt(f.home).value.complete, true);
});

test("storage-47: divergent destination bytes and an unsafe destination parent stay unchanged with retained inputs", async (t) => {
  for (const defect of ["diverged", "linked"] as const) await t.test(defect, async () => {
    const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const key = established(f.home, f.cwd); const seeded = await source(f.home, f.cwd);
    const release = reserveStorageHome(f.home, machineIdentity);
    try {
      await stageBoundedHomeSessions(f.home);
      const home = Home.load(f.home); const sessions = join(home.clonePath(key), "sessions");
      const outside = join(f.root, "outside"); mkdirSync(outside); writeFileSync(join(outside, "canary"), "synthetic unchanged\n");
      const target = join(sessions, `${seeded.id}.json`);
      if (defect === "diverged") writeFileSync(target, "synthetic divergent root\n", { mode: 0o600 });
      else symlinkSync(outside, join(sessions, `${seeded.id}.replay`), "dir");
      await assert.rejects(() => finishBoundedHomeSessions(f.home, home), /changed|unsafe|link/i);
      if (defect === "diverged") assert.equal(readFileSync(target, "utf8"), "synthetic divergent root\n");
      assert.equal(readFileSync(join(outside, "canary"), "utf8"), "synthetic unchanged\n");
      const imported = receipt(f.home);
      assert.equal(imported.value.complete, false);
      assert.deepEqual(readFileSync(join(imported.dir, "inputs", seeded.id, `${seeded.id}.json`)), seeded.physical);
    } finally { release(); }
  });
});

test("storage-47: an inconsistent receipt refuses before bounded session publication", async (t) => {
  for (const defect of ["staged-without-retained", "complete-without-destination", "changed-cwd"] as const) await t.test(defect, async () => {
    const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const key = established(f.home, f.cwd); const seeded = await source(f.home, f.cwd);
    const release = reserveStorageHome(f.home, machineIdentity);
    try {
      await stageBoundedHomeSessions(f.home);
      const imported = receipt(f.home); const entry = imported.value.sessions[0];
      if (defect === "staged-without-retained") entry.retained = false;
      else if (defect === "complete-without-destination") entry.complete = true;
      else entry.cwd = join(f.root, "different-working-folder");
      const file = join(imported.dir, "receipt.json");
      writeFileSync(file, JSON.stringify(imported.value), { mode: 0o600 });
      const before = readFileSync(file);
      await assert.rejects(() => finishBoundedHomeSessions(f.home, Home.load(f.home)), /state|receipt|working directory/i);
      assert.deepEqual(readFileSync(file), before);
      assert.equal(existsSync(join(Home.load(f.home).clonePath(key), "sessions", `${seeded.id}.json`)), false);
      assert.deepEqual(readFileSync(join(imported.dir, "inputs", seeded.id, `${seeded.id}.json`)), seeded.physical);
    } finally { release(); }
  });
});

test("storage-47: a held destination lease refuses publication and a later open completes the retained import", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const key = established(f.home, f.cwd); const seeded = await source(f.home, f.cwd);
  const release = reserveStorageHome(f.home, machineIdentity);
  try {
    await stageBoundedHomeSessions(f.home);
    const home = Home.load(f.home); const sessions = join(home.clonePath(key), "sessions");
    const shared = createSessionStore({ sessionsDir: sessions }); await shared.prepare();
    const held = await shared.acquireManagement(seeded.id);
    try { await assert.rejects(() => finishBoundedHomeSessions(f.home, home), /lease|owner|active|held/i); }
    finally { await held.release(); }
    assert.equal(existsSync(join(sessions, `${seeded.id}.json`)), false);
    assert.equal(receipt(f.home).value.complete, false);
    await finishBoundedHomeSessions(f.home, home);
    assert.deepEqual(await shared.readManifest(seeded.id), seeded.semantic);
    assert.equal(receipt(f.home).value.complete, true);
  } finally { release(); }
});

test("storage-47: an earlier-format session in the root sessions folder waits in place for its conversion", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  established(f.home, f.cwd);
  const sessionsDir = join(f.home, "sessions"); mkdirSync(sessionsDir, { recursive: true, mode: 0o700 });
  const id = randomUUID();
  const stream = `${JSON.stringify({ v: 1, seq: 1, record: { type: "turn_started", turnId: 1, timestamp: 1000, turn: { id: 1, prompt: "Earlier" } } })}\n`;
  const root = JSON.stringify({ schemaVersion: 7, kind: "captain-session", sessionId: id, cwd: f.cwd, createdAt: "2026-09-05T00:00:00.000Z", updatedAt: "2026-09-05T00:00:00.000Z", state: "history-only", reason: "earlier", contextSeq: null, replay: { seq: 1, sha256: sha256(Buffer.from(stream)), incomplete: false } });
  writeFileSync(join(sessionsDir, `${id}.json`), root, { mode: 0o600 });
  writeFileSync(join(sessionsDir, `${id}.records.jsonl`), stream, { mode: 0o600 });
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close()); await store.initializeSessions();
  assert.equal(store.sessionRepository(id), undefined, "the earlier session is imported nowhere");
  assert.equal(readFileSync(join(sessionsDir, `${id}.json`), "utf8"), root);
  assert.equal(readFileSync(join(sessionsDir, `${id}.records.jsonl`), "utf8"), stream);
  assert.equal(existsSync(join(f.home, "local", "migrations")) && readdirSync(join(f.home, "local", "migrations")).some((entry) => {
    const file = join(f.home, "local", "migrations", entry, "receipt.json");
    return existsSync(file) && JSON.parse(readFileSync(file, "utf8")).kind === "bounded-sessions";
  }), false, "no import receipt is written for it");
});

/** Earlier-format families in a home's root `sessions/`: a schema 8 one
 * as Playbook 19 left it — root, replay descriptor, chunk, attachment and
 * hints — and a schema 7 one, a manifest and its record stream. */
function earlierFamilies(sessionsDir: string): { schema8: string; schema7: string; files: Map<string, string> } {
  mkdirSync(sessionsDir, { recursive: true, mode: 0o700 });
  const schema8 = randomUUID(); const schema7 = randomUUID();
  const stream = `${JSON.stringify({ v: 1, seq: 1, record: { type: "turn_started", turnId: 1, timestamp: 1000, turn: { id: 1, prompt: "Earlier" } } })}\n`;
  const files = new Map<string, string>([
    [`${schema8}.json`, JSON.stringify({ schemaVersion: 8, kind: "captain-session-storage", sessionId: schema8 })],
    [`${schema8}.replay.json`, JSON.stringify({ schemaVersion: 1, kind: "captain-session-replay", sessionId: schema8 })],
    [`${schema8}.chunks/${"a".repeat(64)}`, "chunk\n"],
    [`${schema8}.assets/${"b".repeat(64)}`, "attachment\n"],
    [`${schema8}.hints.json`, "{}\n"],
    [`${schema7}.json`, JSON.stringify({ schemaVersion: 7, kind: "captain-session", sessionId: schema7, cwd: "/earlier", createdAt: "2026-09-05T00:00:00.000Z", updatedAt: "2026-09-05T00:00:00.000Z", state: "history-only", reason: "earlier", contextSeq: null, replay: { seq: 1, sha256: sha256(Buffer.from(stream)), incomplete: false } })],
    [`${schema7}.records.jsonl`, stream],
  ]);
  for (const [path, bytes] of files) {
    mkdirSync(dirname(join(sessionsDir, path)), { recursive: true, mode: 0o700 });
    writeFileSync(join(sessionsDir, path), bytes, { mode: 0o600 });
  }
  return { schema8, schema7, files };
}
function heldReceipts(home: string): { sessions: { id: string }[]; complete: boolean }[] {
  return readdirSync(join(home, "local", "migrations")).map((entry) => join(home, "local", "migrations", entry, "receipt.json"))
    .filter((file) => existsSync(file)).map((file) => JSON.parse(readFileSync(file, "utf8"))).filter((receipt) => receipt.kind === "held-sessions");
}

test("storage-47: a former home's earlier-format families wait out the groups migration whole in the root sessions folder, out of Git", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const sessionsDir = join(f.home, "sessions");
  const { schema8, schema7, files } = earlierFamilies(sessionsDir);
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close());
  assert.ok(existsSync(join(f.home, "home.yaml")), "the groups migration established the home");
  for (const [path, bytes] of files) assert.equal(readFileSync(join(sessionsDir, path), "utf8"), bytes, `${path} waits in the root sessions folder`);
  const clone = store.home.clonePath(store.home.own());
  for (const id of [schema8, schema7]) assert.equal(existsSync(join(clone, "sessions", `${id}.json`)), false, "the migration carried none of it");
  const committed = execFileSync("git", ["-C", clone, "ls-tree", "-r", "--name-only", "HEAD"], { env, encoding: "utf8" });
  assert.equal(committed.includes(schema8) || committed.includes(schema7), false, "nor committed any of it");
  assert.deepEqual(heldReceipts(f.home).map(({ sessions, complete }) => ({ ids: sessions.map(({ id }) => id).sort(), complete })),
    [{ ids: [schema8, schema7].sort(), complete: true }]);
});

test("storage-47: a held source lease refuses a former home's open before any earlier-format file moves", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const sessionsDir = join(f.home, "sessions");
  const { schema8, files } = earlierFamilies(sessionsDir);
  const shared = createSessionStore({ sessionsDir, createSessionsDir: false }); await shared.prepare();
  const lease = await shared.acquireManagement(schema8);
  try {
    await assert.rejects(() => Store.open({ dir: f.home, own: "tester", machineIdentity, env }), /lease|owner|active|held/i);
    await lease.assertOwner();
    for (const [path, bytes] of files) assert.equal(readFileSync(join(sessionsDir, path), "utf8"), bytes, `${path} stays where it was`);
  } finally { await lease.release(); }
});

test("storage-47: held families return only once their files match the receipt, and a later open finishes", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  established(f.home, f.cwd);
  const sessionsDir = join(f.home, "sessions");
  const { schema8, files } = earlierFamilies(sessionsDir);
  await holdEarlierHomeSessions(f.home);
  const [held] = heldReceipts(f.home);
  const heldDir = join(f.home, "local", "migrations", readdirSync(join(f.home, "local", "migrations")).find((entry) =>
    existsSync(join(f.home, "local", "migrations", entry, "held")))!, "held");
  const chunk = `${schema8}.chunks/${"a".repeat(64)}`;
  rmSync(join(heldDir, chunk));
  await assert.rejects(() => Store.open({ dir: f.home, own: "tester", machineIdentity, env }), /differ from its receipt/);
  assert.equal(heldReceipts(f.home)[0].complete, false);
  assert.equal(existsSync(join(sessionsDir, `${schema8}.json`)), false, "no root returns without its files");
  writeFileSync(join(heldDir, chunk), files.get(chunk)!, { mode: 0o600 });
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close());
  for (const [path, bytes] of files) assert.equal(readFileSync(join(sessionsDir, path), "utf8"), bytes, `${path} is back`);
  assert.equal(heldReceipts(f.home)[0].complete, true);
  assert.deepEqual(held.sessions.map(({ id }) => id).length, 2);
});

test("storage-47: a temporary file a writer left in a session's folder stays there while the family imports", async (t) => {
  const f = fixture(); t.after(() => rmSync(f.root, { recursive: true, force: true }));
  established(f.home, f.cwd);
  const seeded = await source(f.home, f.cwd);
  const blobs = join(seeded.sessionsDir, `${seeded.id}.blobs`); mkdirSync(blobs, { recursive: true, mode: 0o700 });
  const leftover = join(blobs, `.${randomUUID()}.tmp`); writeFileSync(leftover, "partial\n", { mode: 0o600 });
  const store = await Store.open({ dir: f.home, own: "tester", machineIdentity, env });
  t.after(() => store.close()); await store.initializeSessions();
  assert.equal(store.sessionRepository(seeded.id), store.home.keyForFolder(f.cwd));
  assert.equal(existsSync(join(seeded.sessionsDir, `${seeded.id}.json`)), false, "the family left the root sessions folder");
  assert.equal(readFileSync(leftover, "utf8"), "partial\n", "a file the family does not own stays with its folder");
  assert.equal(receipt(f.home).value.complete, true);
});
