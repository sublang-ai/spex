// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The sync loop of one spex repository over two homes (space-38): real
// cores with substitute agents on scratch homes, two homes syncing one
// spex repository through one bare remote, the repairs a half-applied
// selection leaves for startup, and the transport's stops — in a file
// budget of its own.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Store } from "./store.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createSessionStore } from "@sublang/playbook/session-store";
import { FIRST_SEGMENT, readSessionReplay } from "./testing/session-storage.js";
import { appendHistorySession, seedHistorySession } from "./testing/demo.js";
import { clonePath, createSpaceHarness, OWN_KEY, ownClone, placementOf, prefsOf, rowsOf } from "./testing/space-harness.js";

const fixture = createSpaceHarness();
const { scratch, git, bareRepo, otherDevice, sameNameFolder, addFolder, sleepingSsh, sleep, joinRemote, startHome, runTurn, peerClone, peerPush, turnRecords } = fixture;
test.after(() => fixture.dispose());

/** Land a session's replay from `from` over the one in `to`, as an apply
 * writes a session's other files before its root (storage-11). */
function landReplay(from: string, to: string, id: string): void {
  cpSync(join(from, "sessions", `${id}.replay`), join(to, "sessions", `${id}.replay`), { recursive: true });
}

// ---------------------------------------------------------------------------
// space-38: the sync loop of one spex repository over two homes
// ---------------------------------------------------------------------------

test("space-38: the global records repository joins with one Settings choice, and a project's session lands on the joining home", async (t) => {
  const bareOwn = bareRepo();
  const bareProject = bareRepo();
  const a = await startHome("a");
  t.after(() => a.stop());
  const identity = join(scratch, "b-gitconfig");
  writeFileSync(identity, "[user]\n\tname = Home B\n\temail = b@example.test\n[commit]\n\tgpgsign = true\n");
  const b = await startHome("b", { model: "claude-test-b", env: { GIT_CONFIG_GLOBAL: identity }, project: false });
  t.after(() => b.stop());
  // A pushes a project's spex repository with a session, and its global records.
  const { key } = await addFolder(a, a.projectDir);
  const sessionA = await runTurn(a, key, "Fix the login redirect");
  await a.client.expectOk("space.remote.set", { repository: key, url: bareProject });
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  await a.client.expectOk("space.remote.set", { repository: OWN_KEY, url: bareOwn });
  assert.equal((await a.client.settle("space.sync", { repository: OWN_KEY })).sync.phase, "done");
  // B's global records repository, begun under B's own identity with signing
  // turned off, holds a different configuration and an unrelated history.
  assert.equal(git(ownClone(b.dataDir), "log", "-1", "--format=%cn"), "Home B");
  await b.client.expectOk("space.remote.set", { repository: OWN_KEY, url: bareOwn });
  const unrelated = await b.client.settle("space.sync", { repository: OWN_KEY });
  assert.equal(unrelated.sync.phase, "unrelated", JSON.stringify(unrelated.sync));
  assert.equal(placementOf(unrelated, null).branch?.unrelated, true);
  assert.deepEqual(placementOf(unrelated, null).incoming, []);
  const choices = await b.client.settle("space.sync", { repository: OWN_KEY, placement: null, join: true });
  assert.equal(choices.sync.phase, "choices", JSON.stringify(choices.sync));
  assert.equal(choices.conflicts.length, 1);
  const conflict = choices.conflicts[0];
  assert.equal(conflict.unit.unit, "config/playbook.config.yaml");
  assert.equal(conflict.unit.kind, "settings");
  assert.equal(conflict.unit.label, "Settings changed");
  assert.equal(conflict.mine.change, "new");
  assert.equal(conflict.remote.change, "new");
  assert.ok(conflict.mine.diff && conflict.remote.diff);
  assert.ok(typeof conflict.mine.at === "number" && typeof conflict.remote.at === "number");
  await b.client.expectError("space.sync", { repository: OWN_KEY, placement: null, choices: { "sessions/nope": "mine" }, join: true }, "invalid_request", /^sessions\/nope is not among the changes — Check, then choose again$/);
  await b.client.expectError("space.sync", { repository: OWN_KEY, placement: null, choices: { ".gitignore": "mine" }, join: true }, "invalid_request", /needs no choice — Check, then choose again$/);
  const mineBytes = readFileSync(b.configPath);
  const joined = await b.client.settle("space.sync", { repository: OWN_KEY, placement: null, choices: { "config/playbook.config.yaml": "mine" }, join: true });
  assert.equal(joined.sync.phase, "done", JSON.stringify(joined.sync));
  assert.ok(joined.sync.phase === "done" && joined.sync.pushed);
  assert.deepEqual(readFileSync(b.configPath), mineBytes, "Keep mine leaves this home's file");
  assert.equal(placementOf(joined, null).branch?.unrelated, false);
  assert.equal(git(ownClone(b.dataDir), "log", "-1", "--format=%P").split(" ").length, 2, "one merge commit with two parents");
  assert.equal(git(bareOwn, "rev-parse", "spex"), git(ownClone(b.dataDir), "rev-parse", "spex"));
  assert.equal(git(ownClone(b.dataDir), "log", "-1", "--format=%cn"), "Home B");
  // B adds a folder of the same name: its local spex repository joins the
  // one A pushed, and A's session lists with its history (space-20).
  const bFolder = sameNameFolder(a.projectDir, "b");
  const { key: bKey, clone: bClone } = await addFolder(b, bFolder);
  assert.equal(bKey, key);
  const sessionB = await runTurn(b, key, "B's own work");
  await b.client.expectOk("space.remote.set", { repository: key, url: bareProject });
  const from = b.client.mark();
  await joinRemote(b, key);
  assert.equal(existsSync(join(bClone, "sessions", `${sessionA}.json`)), true);
  assert.equal(existsSync(join(bClone, "sessions", `${sessionA}.replay`, FIRST_SEGMENT)), true);
  const listed = (await b.client.expectOk("session.list", {})).find((s) => s.id === sessionA);
  assert.equal(listed?.title, "Fix the login redirect");
  assert.equal(listed?.projectId, key);
  const history = await b.client.expectOk("history.get", { sessionId: sessionA });
  assert.ok(history.records.some((r) => r.record.type === "turn_started"));
  await b.client.waitFor((m) => b.client.messages.indexOf(m) >= from && m.type === "intents.changed" && m.projectIds.includes(key));
  // A receives B's session.
  const back = await a.client.settle("space.sync", { repository: key });
  assert.equal(back.sync.phase, "done", JSON.stringify(back.sync));
  assert.equal(existsSync(join(clonePath(a.dataDir, key), "sessions", `${sessionB}.json`)), true);
  assert.ok((await a.client.expectOk("session.list", {})).some((s) => s.id === sessionB && s.projectId === key));
  // A takes B's kept configuration as a fast-forward; then Settings
  // diverge again: "Take host's" replaces the file whole and the
  // configuration reloads.
  const forwarded = await a.client.settle("space.sync", { repository: OWN_KEY });
  assert.ok(forwarded.sync.phase === "done" && forwarded.sync.received === 1 && forwarded.sync.sent === 0, JSON.stringify(forwarded.sync));
  assert.deepEqual(readFileSync(a.configPath), mineBytes, "A now holds the configuration B kept");
  await a.client.expectOk("config.edit", { op: { kind: "captain.set", patch: { model: "claude-test-a2" } } });
  assert.equal((await a.client.settle("space.sync", { repository: OWN_KEY })).sync.phase, "done");
  await b.client.expectOk("config.edit", { op: { kind: "captain.set", patch: { model: "claude-test-b2" } } });
  const diverged = await b.client.settle("space.sync", { repository: OWN_KEY });
  assert.equal(diverged.sync.phase, "choices");
  assert.deepEqual(diverged.conflicts.map((c) => c.unit.unit), ["config/playbook.config.yaml"]);
  assert.equal(diverged.conflicts[0].mine.change, "updated");
  const mine = await b.client.expectOk("space.diff", { repository: OWN_KEY, unit: "config/playbook.config.yaml", path: "config/playbook.config.yaml", side: "mine" });
  assert.match(mine.patch, /\+.*claude-test-b2/);
  const remote = await b.client.expectOk("space.diff", { repository: OWN_KEY, unit: "config/playbook.config.yaml", path: "config/playbook.config.yaml", side: "remote" });
  assert.match(remote.patch, /\+.*claude-test-a2/);
  const taken = await b.client.settle("space.sync", { repository: OWN_KEY, placement: null, choices: { "config/playbook.config.yaml": "remote" } });
  assert.equal(taken.sync.phase, "done", JSON.stringify(taken.sync));
  assert.match(readFileSync(b.configPath, "utf8"), /claude-test-a2/, "Take host's replaces the file");
  const configState = await b.client.expectOk("config.get", {});
  assert.ok(configState.status === "valid" && configState.summary.captain.model === "claude-test-a2", "the configuration reloaded");
});

test("space-38: an intent added on each home lists on the other with no choice asked, the older first; one edited on both is one choice taken whole", async (t) => {
  const bare = bareRepo();
  const a = await startHome("intents-a");
  t.after(() => a.stop());
  const b = await startHome("intents-b", { project: false, env: otherDevice("intents-b") });
  t.after(() => b.stop());
  const { key, clone: aClone } = await addFolder(a, a.projectDir);
  await a.client.expectOk("space.remote.set", { repository: key, url: bare });
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  const { clone: bClone } = await addFolder(b, sameNameFolder(a.projectDir, "intents-b"));
  await b.client.expectOk("space.remote.set", { repository: key, url: bare });
  await joinRemote(b, key);
  const older = await a.client.expectOk("intent.queue", { projectId: key, text: "Ship the parser" });
  await sleep(5);
  // B's was captured by a Spex that recorded no runtime: a format 1 file
  // naming none, so either home may run and edit it (storage-4, DR-134).
  const newer = { id: randomUUID(), text: "Document the parser", createdAt: Date.now() };
  mkdirSync(join(bClone, "intents"), { recursive: true });
  writeFileSync(join(bClone, "intents", `${newer.id}.json`), `${JSON.stringify({ format: 1, ...newer }, null, 2)}\n`);
  assert.ok(older.createdAt < newer.createdAt);
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  const merged = await b.client.settle("space.sync", { repository: key });
  assert.ok(merged.sync.phase === "done" && merged.sync.received === 1 && merged.sync.sent === 1, JSON.stringify(merged.sync));
  assert.deepEqual(merged.conflicts, [], "adding an intent never conflicts");
  const back = await a.client.settle("space.sync", { repository: key });
  assert.ok(back.sync.phase === "done" && back.sync.received === 1, JSON.stringify(back.sync));
  for (const home of [a, b]) {
    const queue = (await home.client.expectOk("ledger.get", {})).intents.filter((row) => row.intent.projectId === key && row.state === "queued");
    assert.deepEqual(queue.map((row) => row.intent.id), [older.id, newer.id], "the older reads first");
    // A's capture runs on A alone: next there, while B's next is the
    // oldest it may run, the one naming no runtime (core-service-107).
    if (home === a) {
      assert.ok(queue[0].next && !queue[1].next, "the oldest queued intent is next");
      assert.equal(queue[0].runsOn, undefined);
    } else {
      assert.ok(!queue[0].next && queue[1].next, "B's next is its own to run");
      assert.equal(queue[0].runsOn, older.runtime?.label);
      assert.ok(older.runtime && queue[0].runsOn, "A's capture names A's runtime");
    }
  }
  // The same intent edited on both homes is one choice, replaced whole.
  await a.client.expectOk("intent.edit", { intentId: newer.id, text: "Document the parser for users" });
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  await b.client.expectOk("intent.edit", { intentId: newer.id, text: "Document the parser in the README" });
  const choices = await b.client.settle("space.sync", { repository: key });
  assert.equal(choices.sync.phase, "choices", JSON.stringify(choices.sync));
  assert.deepEqual(choices.conflicts.map((c) => c.unit.unit), [`intents/${newer.id}`]);
  const row = choices.conflicts[0];
  assert.equal(row.unit.kind, "intent");
  assert.equal(row.unit.intentId, newer.id);
  assert.equal(row.unit.label, "Document the parser in the README");
  assert.equal(row.mine.change, "updated");
  assert.equal(row.remote.change, "updated");
  assert.ok(!row.mine.diff && !row.remote.diff);
  await b.client.expectError("space.diff", { repository: key, unit: `intents/${newer.id}`, path: `intents/${newer.id}.json`, side: "mine" }, "invalid_request", /no text diff/);
  const taken = await b.client.settle("space.sync", { repository: key, placement: null, choices: { [`intents/${newer.id}`]: "remote" } });
  assert.equal(taken.sync.phase, "done", JSON.stringify(taken.sync));
  assert.deepEqual(readFileSync(join(bClone, "intents", `${newer.id}.json`)), readFileSync(join(aClone, "intents", `${newer.id}.json`)));
  const ledger = (await b.client.expectOk("ledger.get", {})).intents.find((entry) => entry.intent.id === newer.id);
  assert.equal(ledger?.intent.text, "Document the parser for users");
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  assert.equal(git(bare, "rev-parse", "spex"), git(aClone, "rev-parse", "spex"));
});

test("space-38: the same session changed on both homes is one choice; the host's replaces the bundle and clears local marks; delete versus modify", async (t) => {
  const bare = bareRepo();
  const a = await startHome("a2");
  t.after(() => a.stop());
  const b = await startHome("b2", { project: false, env: otherDevice("b2") });
  t.after(() => b.stop());
  const { key, clone: aClone } = await addFolder(a, a.projectDir);
  const shared = await runTurn(a, key, "Shared session");
  const doomed = await runTurn(a, key, "Doomed session");
  await a.client.expectOk("space.remote.set", { repository: key, url: bare });
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  const bFolder = sameNameFolder(a.projectDir, "b2");
  const { clone: bClone } = await addFolder(b, bFolder);
  await b.client.expectOk("space.remote.set", { repository: key, url: bare });
  await joinRemote(b, key);
  assert.ok((await b.client.expectOk("session.list", {})).some((s) => s.id === shared));
  // Both change the shared session: A runs a turn; B appends its own and marks it viewed with hints.
  await runTurn(a, key, "A's second turn", shared);
  assert.equal((await a.client.settle("space.sync", { repository: key })).sync.phase, "done");
  await appendHistorySession(join(bClone, "sessions"), shared, turnRecords("B's second turn", 2));
  await b.client.expectOk("project.register", { path: bFolder });
  await b.client.waitFor((m) => m.type === "session.state" && m.session.id === shared && (m.session.turns ?? 0) === 2, 20_000);
  writeFileSync(join(bClone, "sessions", `${shared}.hints.json`), "{}");
  await b.client.expectOk("session.viewed", { sessionId: shared, turnId: 1 });
  const listedBefore = await b.client.repository(key);
  assert.ok(listedBefore.local.some((u) => u.sessionId === shared && u.change === "updated" && u.detail?.includes("2 turns")), JSON.stringify(listedBefore.local));
  const choices = await b.client.settle("space.sync", { repository: key });
  assert.equal(choices.sync.phase, "choices", JSON.stringify(choices.sync));
  assert.deepEqual(choices.conflicts.map((c) => c.unit.unit), [`sessions/${shared}`]);
  const row = choices.conflicts[0];
  assert.equal(row.unit.label, "Shared session");
  assert.equal(row.unit.sessionId, shared);
  assert.equal(row.mine.detail, "2 turns");
  assert.equal(row.remote.detail, "2 turns");
  assert.ok(typeof row.mine.at === "number" && typeof row.remote.at === "number");
  await b.client.expectError("space.diff", { repository: key, unit: `sessions/${shared}`, path: `sessions/${shared}.json`, side: "mine" }, "invalid_request", /no text diff/);
  const from = b.client.mark();
  const done = await b.client.settle("space.sync", { repository: key, placement: null, choices: { [`sessions/${shared}`]: "remote" } });
  assert.equal(done.sync.phase, "done", JSON.stringify(done.sync));
  assert.deepEqual(readFileSync(join(bClone, "sessions", `${shared}.json`)), readFileSync(join(aClone, "sessions", `${shared}.json`)));
  assert.deepEqual(await readSessionReplay(join(bClone, "sessions", `${shared}.json`)), await readSessionReplay(join(aClone, "sessions", `${shared}.json`)));
  assert.equal(existsSync(join(bClone, "sessions", `${shared}.hints.json`)), false, "hints cleared");
  assert.equal(prefsOf(b.dataDir)[`viewed:${shared}`], undefined, "viewed marker cleared");
  const messages = b.client.messages.slice(from);
  const replaced = messages.findIndex((m) => m.type === "session.history-replaced" && m.sessionId === shared);
  const summary = messages.findIndex((m, i) => i > replaced && m.type === "session.state" && m.session.id === shared);
  assert.ok(replaced >= 0 && summary > replaced, "history-replaced before the summary");
  const served = await b.client.expectOk("history.get", { sessionId: shared });
  assert.ok(served.records.some((r) => r.record.type === "turn_started" && (r.record as { turn?: { prompt?: string } }).turn?.prompt === "A's second turn"));
  assert.ok(!served.records.some((r) => r.record.type === "turn_started" && (r.record as { turn?: { prompt?: string } }).turn?.prompt === "B's second turn"));
  assert.equal(existsSync(join(bClone, ".git", "MERGE_HEAD")), false);
  // Delete versus modify: B deletes the doomed session, A modifies it; A takes the deleting side.
  await b.client.expectOk("session.delete", { sessionId: doomed });
  assert.equal((await b.client.settle("space.sync", { repository: key })).sync.phase, "done");
  await runTurn(a, key, "Still working on it", doomed);
  const conflict = await a.client.settle("space.sync", { repository: key });
  assert.equal(conflict.sync.phase, "choices", JSON.stringify(conflict.sync));
  const deleting = conflict.conflicts.find((c) => c.unit.unit === `sessions/${doomed}`);
  assert.equal(deleting?.remote.change, "deleted");
  assert.equal(deleting?.remote.detail, "deleted");
  assert.equal(deleting?.mine.change, "updated");
  const gone = await a.client.settle("space.sync", { repository: key, placement: null, choices: { [`sessions/${doomed}`]: "remote" } });
  assert.equal(gone.sync.phase, "done", JSON.stringify(gone.sync));
  assert.equal(existsSync(join(aClone, "sessions", `${doomed}.json`)), false);
  for (const folder of ["replay", "blobs"]) assert.equal(existsSync(join(aClone, "sessions", `${doomed}.${folder}`)), false, `no ${folder} folder is left`);
  assert.ok(!(await a.client.expectOk("session.list", {})).some((s) => s.id === doomed));
  assert.ok(a.client.messages.some((m) => m.type === "session.removed" && m.sessionId === doomed));
});

test("space-38: a marker with a half-written selection is repaired at startup into the recorded commit, and one whose file changed since records none", async (t) => {
  const first = await startHome("repair");
  const { key, clone } = await addFolder(first, first.projectDir);
  await first.stop();
  const dataDir = first.dataDir;
  const cwd = first.projectDir;
  const sessionId = await seedHistorySession(join(clone, "sessions"), cwd, turnRecords("Base turn", 1));
  const whole = await seedHistorySession(join(clone, "sessions"), cwd, turnRecords("Another base turn", 1));
  git(clone, "add", "-A", "--", ".");
  git(clone, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base");
  const base = git(clone, "rev-parse", "HEAD");
  const remote = bareRepo();
  git(clone, "remote", "add", "origin", remote);
  git(clone, "push", "-q", "-u", "origin", "spex");
  const theirsDir = peerClone(remote);
  await createSessionStore({ sessionsDir: join(theirsDir, "sessions") }).prepare();
  await seedHistorySession(join(theirsDir, "sessions"), cwd, turnRecords("Their second turn", 2), sessionId);
  await seedHistorySession(join(theirsDir, "sessions"), cwd, turnRecords("Their other second turn", 2), whole);
  git(theirsDir, "add", "-A", "--", ".");
  git(theirsDir, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "theirs");
  git(theirsDir, "push", "-q", "origin", "HEAD:spex");
  git(clone, "fetch", "-q", "origin");
  const theirs = git(clone, "rev-parse", "refs/remotes/origin/spex");
  const intentId = randomUUID();
  mkdirSync(join(clone, "intents"), { recursive: true });
  writeFileSync(join(clone, "intents", `${intentId}.json`), JSON.stringify({ format: 1, id: intentId, text: "Ours", createdAt: 1 }));
  writeFileSync(join(clone, "notes.txt"), "ours\n");
  git(clone, "add", "-A", "--", ".");
  git(clone, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "ours");
  const ours = git(clone, "rev-parse", "HEAD");
  // The interrupted apply: one session landed whole, its hint and viewed
  // marker not yet cleared; the other's replay landed and its manifest did
  // not; the marker stands.
  const marker = join(clone, ".spex-apply.json");
  landReplay(theirsDir, clone, whole);
  writeFileSync(join(clone, "sessions", `${whole}.json`), readFileSync(join(theirsDir, "sessions", `${whole}.json`)));
  writeFileSync(join(clone, "sessions", `${whole}.hints.json`), "{}");
  const prefsFile = join(dataDir, "local", "prefs.json");
  const prefs = existsSync(prefsFile) ? JSON.parse(readFileSync(prefsFile, "utf8")) : { format: 1, prefs: {} };
  writeFileSync(prefsFile, JSON.stringify({ ...prefs, prefs: { ...prefs.prefs, [`viewed:${whole}`]: Date.now() } }));
  landReplay(theirsDir, clone, sessionId);
  writeFileSync(marker, JSON.stringify({ v: 1, ours, theirs, base, choices: { [`sessions/${sessionId}`]: "theirs" }, at: Date.now() }));
  const home = await startHome("repair-start", { dataDir, project: false });
  t.after(() => home.stop());
  const state = await home.client.expectOk("space.get", {});
  assert.ok(!state.diagnostics.some((d) => d.file.endsWith(".spex-apply.json")), JSON.stringify(state.diagnostics));
  assert.equal(existsSync(marker), false);
  const head = git(clone, "rev-parse", "HEAD");
  assert.notEqual(head, ours);
  assert.deepEqual(git(clone, "log", "-1", "--format=%P").split(" "), [ours, theirs]);
  assert.deepEqual(readFileSync(join(clone, "sessions", `${sessionId}.json`)), readFileSync(join(theirsDir, "sessions", `${sessionId}.json`)));
  assert.equal(existsSync(join(clone, "sessions", `${whole}.hints.json`)), false, "the session landed before the crash loses its hint");
  assert.equal(prefsOf(dataDir)[`viewed:${whole}`], undefined, "and its viewed marker");
  assert.equal(git(clone, "show", "HEAD:notes.txt"), "ours");
  assert.equal(git(clone, "status", "--porcelain"), "");
  assert.equal(git(clone, "symbolic-ref", "--short", "HEAD"), "spex");
  const listed = (await home.client.expectOk("session.list", {})).find((s) => s.id === sessionId);
  assert.equal(listed?.turns, 2, "the clone's project lists the repaired session");
  assert.equal(listed?.projectId, key);
  // A marker left standing after its merge commit landed is cleared
  // with nothing re-applied: spex stays on the landed commit.
  await home.stop();
  writeFileSync(marker, JSON.stringify({ v: 1, ours, theirs, base, choices: { [`sessions/${sessionId}`]: "theirs" }, at: Date.now() }));
  const again = await startHome("repair-again", { dataDir, project: false });
  t.after(() => again.stop());
  const cleared = await again.client.expectOk("space.get", {});
  assert.ok(!cleared.diagnostics.some((d) => d.file.endsWith(".spex-apply.json")), JSON.stringify(cleared.diagnostics));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "rev-parse", "HEAD"), head);
  // A file the interrupted apply would write, changed since by another
  // hand, is left as it stands: the marker goes and no merge commit is recorded.
  await again.stop();
  writeFileSync(join(theirsDir, "other.txt"), "host\n");
  git(theirsDir, "add", "-A", "--", ".");
  git(theirsDir, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "theirs again");
  git(theirsDir, "push", "-q", "origin", "HEAD:spex");
  git(clone, "fetch", "-q", "origin");
  const theirsAgain = git(clone, "rev-parse", "refs/remotes/origin/spex");
  writeFileSync(join(clone, "other.txt"), "mine meanwhile\n");
  writeFileSync(marker, JSON.stringify({ v: 1, ours: head, theirs: theirsAgain, base: theirs, choices: {}, at: Date.now() }));
  const diverged = await startHome("repair-diverged", { dataDir, project: false });
  t.after(() => diverged.stop());
  const left = await diverged.client.expectOk("space.get", {});
  assert.ok(!left.diagnostics.some((d) => d.file.endsWith(".spex-apply.json")), JSON.stringify(left.diagnostics));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "rev-parse", "HEAD"), head, "no merge commit");
  assert.equal(readFileSync(join(clone, "other.txt"), "utf8"), "mine meanwhile\n");
  // The abandoned selection leaves an ordinary local change: the next sync
  // saves it and replans, the file now a choice between both sides.
  const replanned = await diverged.client.settle("space.sync", { repository: key });
  assert.equal(replanned.sync.phase, "choices", JSON.stringify(replanned.sync));
  assert.deepEqual(replanned.conflicts.map((c) => c.unit.unit), ["other.txt"]);
  assert.equal(git(clone, "show", "HEAD:other.txt"), "mine meanwhile");
  // A marker whose merge never landed, with spex moved on since — a commit
  // from a terminal — is obsolete: it goes with nothing written or committed.
  await diverged.stop();
  const movedOn = git(clone, "rev-parse", "HEAD");
  writeFileSync(marker, JSON.stringify({ v: 1, ours: head, theirs: theirsAgain, base: theirs, choices: {}, at: Date.now() }));
  const obsolete = await startHome("repair-obsolete", { dataDir, project: false });
  t.after(() => obsolete.stop());
  const read = await obsolete.client.expectOk("space.get", {});
  assert.ok(!read.diagnostics.some((d) => d.file.endsWith(".spex-apply.json")), JSON.stringify(read.diagnostics));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "rev-parse", "HEAD"), movedOn);
  assert.equal(readFileSync(join(clone, "other.txt"), "utf8"), "mine meanwhile\n");
});

test("space-38: Save commits the tree it validated on the HEAD it staged against; a HEAD moved meanwhile refuses it, and a file written after validation stays local", async (t) => {
  const home = await startHome("save-snapshot");
  t.after(() => home.stop());
  const { key, clone } = await addFolder(home, home.projectDir);
  const bare = bareRepo();
  await home.client.expectOk("space.remote.set", { repository: key, url: bare });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  // A terminal commit lands while Save validates: the stale tree is not
  // made a child of the new HEAD, and both the commit and the bytes stay.
  writeFileSync(join(clone, "notes.txt"), "first\n");
  let terminal = "";
  home.hooks.beforeStep = ({ step, repository, at }) => {
    if (step !== "save" || at !== "commit" || repository !== key) return;
    home.hooks.beforeStep = undefined;
    terminal = git(clone, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "from a terminal");
    git(clone, "update-ref", "refs/heads/spex", terminal);
  };
  const stale = await home.client.settle("space.sync", { repository: key });
  assert.ok(stale.sync.phase === "stopped" && stale.sync.step === "save" && stale.sync.retry, JSON.stringify(stale.sync));
  assert.equal(git(clone, "rev-parse", "HEAD"), terminal, "the terminal's commit stands");
  assert.equal(readFileSync(join(clone, "notes.txt"), "utf8"), "first\n");
  assert.throws(() => git(clone, "cat-file", "-e", "HEAD:notes.txt"), "nothing saved over it");
  // A file rewritten after validation stays a local change; the validated bytes are what Save commits.
  home.hooks.beforeStep = ({ step, repository, at }) => {
    if (step !== "save" || at !== "commit" || repository !== key) return;
    home.hooks.beforeStep = undefined;
    writeFileSync(join(clone, "notes.txt"), "late\n");
  };
  const saved = await home.client.settle("space.sync", { repository: key });
  assert.equal(saved.sync.phase, "done", JSON.stringify(saved.sync));
  assert.equal(git(clone, "show", "HEAD:notes.txt"), "first");
  assert.equal(git(clone, "rev-parse", "HEAD~1"), terminal);
  assert.equal(readFileSync(join(clone, "notes.txt"), "utf8"), "late\n");
  assert.match(git(clone, "status", "--porcelain", "--", "notes.txt"), /^ ?M/);
  // A file another process leaves invalid while an incoming change is
  // applied stands as the refresh's finding; it admits the next sync,
  // whose Save names the file, and once the reader repairs it the sync
  // after goes through with the core still running (space-20, space-15).
  await peerPush(peerClone(bare), (dir) => writeFileSync(join(dir, "incoming.txt"), "from the host\n"));
  const stray = join(clone, "intents", `${randomUUID()}.assets`);
  home.hooks.beforeStep = ({ step, repository }) => {
    if (step !== "refresh" || repository !== key) return;
    home.hooks.beforeStep = undefined;
    mkdirSync(stray, { recursive: true });
    writeFileSync(join(stray, "stray.png"), "no intent names this");
  };
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  const finding = (await home.client.expectOk("space.get", {})).diagnostics.find((d) => d.blocking && d.reason.includes("attachments without their intent"));
  assert.ok(finding, "the refresh's finding is reported");
  const named = await home.client.settle("space.sync", { repository: key });
  assert.ok(named.sync.phase === "stopped" && named.sync.step === "save" && /attachments without their intent/.test(named.sync.message), JSON.stringify(named.sync));
  rmSync(stray, { recursive: true, force: true });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done", "a repaired file admits the sync");
  assert.ok(!(await home.client.expectOk("space.get", {})).diagnostics.some((d) => d.reason.includes("attachments without their intent")));
});

test("space-38: Sync refuses an incoming write through a parent replaced after Save", async (t) => {
  const home = await startHome("unsafe-apply-parent"); t.after(() => home.stop());
  const { key, clone } = await addFolder(home, home.projectDir);
  mkdirSync(join(clone, "docs")); writeFileSync(join(clone, "docs", "notes.txt"), "base\n");
  const bare = bareRepo(); await home.client.expectOk("space.remote.set", { repository: key, url: bare });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  await peerPush(peerClone(bare), (dir) => writeFileSync(join(dir, "docs", "notes.txt"), "incoming\n"));
  const head = git(clone, "rev-parse", "HEAD"); const index = git(clone, "ls-files", "-s");
  const outside = join(scratch, "outside-unsafe-apply"); mkdirSync(outside);
  writeFileSync(join(outside, "notes.txt"), "base\n");
  home.hooks.beforeStep = ({ step, repository }) => {
    if (step !== "apply" || repository !== key) return;
    home.hooks.beforeStep = undefined;
    renameSync(join(clone, "docs"), join(scratch, "preserved-apply-docs"));
    symlinkSync(outside, join(clone, "docs"), "dir");
  };
  const result = await home.client.settle("space.sync", { repository: key });
  assert.ok(result.sync.phase === "stopped" && result.sync.step === "apply" && result.sync.cause === "validation", JSON.stringify(result.sync));
  assert.match(result.sync.message, /unsafe destination/);
  assert.equal(readFileSync(join(outside, "notes.txt"), "utf8"), "base\n");
  assert.equal(git(clone, "rev-parse", "HEAD"), head, "no merge was committed");
  assert.equal(git(clone, "ls-files", "-s"), index);
});

test("space-38: unsafe partial Apply defers refresh and repairs after restoring the parent", async (t) => {
  for (const refusal of ["destination", "changed"] as const) await t.test(refusal, async (t) => {
    const home = await startHome(`partial-unsafe-${refusal}`); t.after(() => home.stop());
    const { key, clone } = await addFolder(home, home.projectDir);
    const ids = [await seedHistorySession(join(clone, "sessions"), home.projectDir, turnRecords("Base", 1)),
      await seedHistorySession(join(clone, "sessions"), home.projectDir, turnRecords("Base", 1))].sort();
    const intent = await home.client.expectOk("intent.queue", { projectId: key, text: "Base intent" });
    const bare = bareRepo(); await home.client.expectOk("space.remote.set", { repository: key, url: bare });
    assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
    const peer = peerClone(bare);
    await peerPush(peer, async (dir) => {
      for (const id of ids) await seedHistorySession(join(dir, "sessions"), home.projectDir, turnRecords("Incoming", 2), id);
      const file = join(dir, "intents", `${intent.id}.json`);
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), text: "Incoming intent" }));
    });
    const head = git(clone, "rev-parse", "HEAD"); const index = git(clone, "ls-files", "-s");
    const outside = join(scratch, `partial-outside-${refusal}`); mkdirSync(outside);
    // A follow-through read would parse this canary and fail with SyntaxError.
    const canary = join(outside, `${randomUUID()}.json`); writeFileSync(canary, "not json: outside canary");
    const kept = join(scratch, `partial-intents-${refusal}`);
    const repository = (Reflect.get(home.service, "store") as Store).repository(key)!;
    const sessions = repository.store;
    const acquire = sessions.acquireManagement.bind(sessions);
    let replaced = false;
    repository.store = { ...sessions, acquireManagement: async (id) => {
      const lease = await acquire(id);
      if (!replaced && id === ids[1]) {
        assert.match((await readSessionReplay(join(clone, "sessions", `${ids[0]}.json`))).toString("utf8"), /Incoming/);
        renameSync(join(clone, "intents"), kept); symlinkSync(outside, join(clone, "intents"), "dir");
        if (refusal === "changed") {
          const file = join(clone, "sessions", `${id}.json`);
          writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), title: "Concurrent title" }));
        }
        replaced = true;
      }
      return lease;
    } };
    const result = await home.client.settle("space.sync", { repository: key });
    repository.store = sessions;
    assert.ok(replaced);
    assert.ok(result.sync.phase === "stopped" && result.sync.step === "apply" && result.sync.cause === "validation", JSON.stringify(result.sync));
    assert.match(result.sync.guidance, /Restore the reported path to its expected file or folder.*Refresh is deferred/);
    assert.equal(existsSync(join(clone, ".spex-apply.json")), true, "the recorded selection survives the unsafe stop");
    assert.equal(git(clone, "rev-parse", "HEAD"), head, "no merge or second Save");
    assert.equal(git(clone, "ls-files", "-s"), index, "the candidate index was not published");
    assert.equal(readFileSync(canary, "utf8"), "not json: outside canary");
    const state = await home.client.expectOk("space.get", {});
    assert.ok(state.diagnostics.some((d) => d.file.endsWith("/intents") && /unsafe destination/.test(d.reason)));
    rmSync(join(clone, "intents")); renameSync(kept, join(clone, "intents"));
    // Restore the concurrent unit to its recorded preimage for this repair.
    if (refusal === "changed") writeFileSync(join(clone, "sessions", `${ids[1]}.json`), execFileSync("git", ["-C", clone, "show", `HEAD:sessions/${ids[1]}.json`]));
    const repaired = await home.client.settle("space.sync", { repository: key });
    assert.equal(repaired.sync.phase, "done", JSON.stringify(repaired.sync));
    assert.equal(existsSync(join(clone, ".spex-apply.json")), false);
    assert.match(readFileSync(join(clone, "intents", `${intent.id}.json`), "utf8"), /Incoming intent/);
    assert.ok((await home.client.expectOk("session.list", {})).some((row) => row.id === ids[0] && row.turns === 2));
  });
});

test("space-38: a half-written selection whose startup repair a held session lease refused is finished by the Sync admitted once that lease is released", async (t) => {
  const first = await startHome("repair-held");
  const { key, clone } = await addFolder(first, first.projectDir);
  await first.stop();
  const dataDir = first.dataDir;
  const cwd = first.projectDir;
  const sessionId = await seedHistorySession(join(clone, "sessions"), cwd, turnRecords("Base turn", 1));
  git(clone, "add", "-A", "--", ".");
  git(clone, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base");
  const base = git(clone, "rev-parse", "HEAD");
  const remote = bareRepo();
  git(clone, "remote", "add", "origin", remote);
  git(clone, "push", "-q", "-u", "origin", "spex");
  const theirsDir = peerClone(remote);
  await createSessionStore({ sessionsDir: join(theirsDir, "sessions") }).prepare();
  await seedHistorySession(join(theirsDir, "sessions"), cwd, turnRecords("Their second turn", 2), sessionId);
  git(theirsDir, "add", "-A", "--", ".");
  git(theirsDir, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "theirs");
  git(theirsDir, "push", "-q", "origin", "HEAD:spex");
  git(clone, "fetch", "-q", "origin");
  const theirs = git(clone, "rev-parse", "refs/remotes/origin/spex");
  // This device ran its own second turn of that session: the session is
  // a choice, the host's side taken.
  await seedHistorySession(join(clone, "sessions"), cwd, turnRecords("Our second turn", 2), sessionId);
  writeFileSync(join(clone, "notes.txt"), "ours\n");
  git(clone, "add", "-A", "--", ".");
  git(clone, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "ours");
  const ours = git(clone, "rev-parse", "HEAD");
  // The interrupted apply: the host's replay landed and the manifest did
  // not, so this device's manifest no longer matches its replay; the
  // marker stands.
  const marker = join(clone, ".spex-apply.json");
  landReplay(theirsDir, clone, sessionId);
  writeFileSync(marker, JSON.stringify({ v: 1, ours, theirs, base, choices: { [`sessions/${sessionId}`]: "theirs" }, at: Date.now() }));
  // Another process holds that session across the core's start: the
  // startup repair is refused at its lease, and the half-written session
  // stands as a blocking diagnostic of the clone.
  const sessions = createSessionStore({ sessionsDir: join(clone, "sessions") });
  const held = await sessions.acquireManagement(sessionId);
  const home = await startHome("repair-held-start", { dataDir, project: false });
  t.after(() => home.stop());
  let released = false;
  try {
    const state = await home.client.expectOk("space.get", {});
    assert.ok(state.diagnostics.some((d) => d.blocking && d.file.endsWith(".spex-apply.json")), JSON.stringify(state.diagnostics));
    assert.ok(state.diagnostics.some((d) => d.blocking && d.file.endsWith(`${sessionId}.json`)), JSON.stringify(state.diagnostics));
    await held.release();
    released = true;
  } finally { if (!released) await held.release(); }
  // Released, the Sync is admitted: its own repair finishes the recorded
  // selection, and the clone's diagnostics read after it stand no more.
  const from = home.client.mark();
  const reply = await home.client.command("space.sync", { repository: key });
  assert.ok(reply.ok, JSON.stringify(reply));
  const done = await home.client.waitRepository(from, key, (repository) => repository.sync.phase === "done" || repository.sync.phase === "stopped" || repository.sync.phase === "choices", 30_000);
  assert.equal(done.sync.phase, "done", JSON.stringify(done.sync));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "log", "--merges", "--format=%P", `${ours}..HEAD`), `${ours} ${theirs}`, "the recorded merge on the Save commit");
  assert.deepEqual(readFileSync(join(clone, "sessions", `${sessionId}.json`)), readFileSync(join(theirsDir, "sessions", `${sessionId}.json`)));
  assert.deepEqual(await readSessionReplay(join(clone, "sessions", `${sessionId}.json`)), await readSessionReplay(join(theirsDir, "sessions", `${sessionId}.json`)));
  assert.equal(git(clone, "show", "HEAD:notes.txt"), "ours");
  assert.equal(git(remote, "rev-parse", "spex"), git(clone, "rev-parse", "spex"));
  const after = await home.client.expectOk("space.get", {});
  assert.ok(!after.diagnostics.some((d) => d.blocking && (d.file.endsWith(".spex-apply.json") || d.file.endsWith(`${sessionId}.json`))), JSON.stringify(after.diagnostics));
});

test("space-38: a marker left after a landed fast-forward is cleared at startup with spex on the host's commit", async (t) => {
  const first = await startHome("repair-ff");
  const { clone } = await addFolder(first, first.projectDir);
  await first.stop();
  const base = git(clone, "rev-parse", "HEAD");
  const remote = bareRepo();
  git(clone, "remote", "add", "origin", remote);
  git(clone, "push", "-q", "-u", "origin", "spex");
  const peer = peerClone(remote);
  const theirs = await peerPush(peer, (dir) => writeFileSync(join(dir, "notes.txt"), "theirs\n"));
  // The fast-forward landed — spex moved to the host's commit and the
  // tree followed — but the marker was never removed.
  git(clone, "fetch", "-q", "origin");
  git(clone, "reset", "-q", "--hard", "refs/remotes/origin/spex");
  assert.equal(git(clone, "rev-parse", "HEAD"), theirs);
  const marker = join(clone, ".spex-apply.json");
  writeFileSync(marker, JSON.stringify({ v: 1, ours: base, theirs, base, choices: {}, at: Date.now() }));
  const home = await startHome("repair-ff-start", { dataDir: first.dataDir, project: false });
  t.after(() => home.stop());
  const state = await home.client.expectOk("space.get", {});
  assert.ok(!state.diagnostics.some((d) => d.file.endsWith(".spex-apply.json")), JSON.stringify(state.diagnostics));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "rev-parse", "HEAD"), theirs);
  assert.equal(git(clone, "log", "-1", "--format=%P").split(" ").length, 1, "no merge commit");
  assert.equal(git(clone, "status", "--porcelain"), "");
  assert.equal(readFileSync(join(clone, "notes.txt"), "utf8"), "theirs\n");
});

test("space-38: two Syncs sent together over a marker a released lease left are one operation: one repair, one merge, and no state naming the marker as an issue", async (t) => {
  const home = await startHome("repair-twice");
  t.after(() => home.stop());
  const { key, clone } = await addFolder(home, home.projectDir);
  const bare = bareRepo();
  await home.client.expectOk("space.remote.set", { repository: key, url: bare });
  const sessionId = await seedHistorySession(join(clone, "sessions"), home.projectDir, turnRecords("Base turn", 1));
  await home.client.expectOk("project.register", { path: home.projectDir });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  // The host's newer turn of that session arrives beside a local change,
  // and the session is held through the Apply: the marker stays.
  const peer = peerClone(bare);
  await peerPush(peer, (dir) => seedHistorySession(join(dir, "sessions"), home.projectDir, turnRecords("Their second turn", 2), sessionId).then(() => undefined));
  writeFileSync(join(clone, "notes.txt"), "mine\n");
  const sessions = createSessionStore({ sessionsDir: join(clone, "sessions") });
  await sessions.prepare();
  const hold: { lease?: { release(): Promise<unknown> } } = {};
  home.hooks.beforeStep = async ({ step, repository }) => { if (step === "apply" && repository === key && !hold.lease) hold.lease = await sessions.acquireManagement(sessionId); };
  const stopped = await home.client.settle("space.sync", { repository: key }).finally(async () => {
    home.hooks.beforeStep = undefined;
    await hold.lease?.release();
  });
  assert.ok(hold.lease, "the lease was held through the Apply");
  assert.ok(stopped.sync.phase === "stopped" && stopped.sync.step === "apply" && stopped.sync.cause === "lease", JSON.stringify(stopped.sync));
  const marker = join(clone, ".spex-apply.json");
  assert.equal(existsSync(marker), true, "the recorded selection stands for the retry");
  const recorded = JSON.parse(readFileSync(marker, "utf8")) as { ours: string; theirs: string };
  assert.equal(git(clone, "rev-parse", "HEAD"), recorded.ours, "no merge commit");
  await home.client.expectOk("project.register", { path: home.projectDir });
  for (let i = 0; i < 200 && (await home.client.expectOk("session.list", {})).find((s) => s.id === sessionId)?.externalWriter; i += 1) await sleep(50);

  // Two Syncs sent together, with real Git and nothing held: both are
  // accepted, the second joining the first's operation, whose repair is
  // the only one (space-67, space-21).
  const from = home.client.mark();
  const [first, second] = await Promise.all([home.client.command("space.sync", { repository: key }), home.client.command("space.sync", { repository: key })]);
  assert.ok(first.ok && second.ok, JSON.stringify([first, second]));
  await home.client.waitRepository(from, key, (repository) => repository.sync.phase === "running");
  const running = home.client.messages.findIndex((message, index) => index >= from && message.type === "space.state" && rowsOf(message.state).some((repository) => repository.key === key && repository.sync.phase === "running"));
  const done = await home.client.waitRepository(running, key, (repository) => repository.sync.phase !== "running");
  assert.equal(done.sync.phase, "done", JSON.stringify(done.sync));
  // No state from the first send to that sync's end names the marker as
  // an issue: the repair never ran twice.
  const issues = home.client.messages.slice(from).flatMap((message) => message.type === "space.state" ? message.state.diagnostics.filter((d) => d.file.endsWith(".spex-apply.json")) : []);
  assert.deepEqual(issues, []);
  assert.ok(!(await home.client.expectOk("space.get", {})).diagnostics.some((d) => d.file.endsWith(".spex-apply.json")));
  assert.equal(existsSync(marker), false);
  assert.equal(git(clone, "log", "--merges", "--format=%P", `${recorded.ours}..HEAD`), `${recorded.ours} ${recorded.theirs}`, "one merge of the recorded sides on the Save commit");
  assert.deepEqual(await readSessionReplay(join(clone, "sessions", `${sessionId}.json`)), await readSessionReplay(join(peer, "sessions", `${sessionId}.json`)));
  assert.equal(git(clone, "show", "HEAD:notes.txt"), "mine");
  assert.equal(git(bare, "rev-parse", "spex"), git(clone, "rev-parse", "spex"));
});

test("space-38: a missing repository, an unreachable host and a sleeping transport stop with their causes", async (t) => {
  const { script } = sleepingSsh();
  const home = await startHome("transport", { env: { GIT_SSH_COMMAND: script }, extra: { spaceTransportTimeoutMs: 500 } });
  t.after(() => home.stop());
  const { key } = await addFolder(home, home.projectDir);
  const expectStop = async (url: string, cause: string, message: RegExp, retry: boolean): Promise<void> => {
    await home.client.expectOk("space.remote.set", { repository: key, url });
    const stopped = await home.client.settle("space.fetch", { repository: key });
    assert.ok(stopped.sync.phase === "stopped" && stopped.sync.op === "check" && stopped.sync.step === "check", JSON.stringify(stopped.sync));
    assert.equal(stopped.sync.phase === "stopped" ? stopped.sync.cause : "", cause, JSON.stringify(stopped.sync));
    assert.match(stopped.sync.phase === "stopped" ? stopped.sync.message : "", message);
    assert.ok(stopped.sync.phase === "stopped" && stopped.sync.guidance.length > 0);
    assert.equal(stopped.sync.phase === "stopped" && stopped.sync.retry, retry);
  };
  // The host answers alike for absent and for unreadable, so the report
  // names both causes, claims neither, and keeps Retry.
  await expectStop(join(scratch, "nonexistent", "path"), "gone", /No repository this computer can see at/, true);
  const localStop = await home.client.repository(key);
  // A local path has a folder to read, no account (space-50).
  assert.ok(
    localStop.sync.phase === "stopped" && /Check the path,.*let this user read the folder/.test(localStop.sync.guidance),
    JSON.stringify(localStop.sync),
  );
  const start = Date.now();
  await expectStop("ssh://localhost/x", "timeout", /No answer from localhost/, true);
  // Well under the 20 s the harness's homes give a transport, and above
  // what a loaded runner adds to the 500 ms limit's stop.
  assert.ok(Date.now() - start < 10_000, "the shortened limit ends the sleeping transport");
  // The unreachable case runs the machine's ssh with BatchMode, as the core sets it where none is given.
  const plain = await startHome("transport-plain");
  t.after(() => plain.stop());
  const { key: plainKey } = await addFolder(plain, plain.projectDir);
  await plain.client.expectOk("space.remote.set", { repository: plainKey, url: "ssh://127.0.0.1:1/x" });
  const refusedHost = await plain.client.settle("space.fetch", { repository: plainKey });
  assert.ok(refusedHost.sync.phase === "stopped" && refusedHost.sync.cause === "unreachable", JSON.stringify(refusedHost.sync));
  assert.match(refusedHost.sync.phase === "stopped" ? refusedHost.sync.message : "", /Could not reach 127\.0\.0\.1/);
  const synced = await plain.client.settle("space.sync", { repository: plainKey });
  assert.ok(synced.sync.phase === "stopped" && synced.sync.op === "sync" && synced.sync.step === "check" && synced.sync.cause === "unreachable", JSON.stringify(synced.sync));
  // Nothing stands before the host on http(s), with or without a colon,
  // so a bare token never reaches .git/config or the screen (space-5).
  for (const url of ["https://user:secret@example.com/x.git", "https://ghp_0123456789abcdef@example.com/x.git"]) {
    await plain.client.expectError("space.remote.set", { repository: plainKey, url }, "invalid_request", /^No credential in the URL/);
  }
  // An SSH form's user is the transport's own, not a credential; a
  // network failure turns on no identity, so its guidance names no act
  // of access (space-50).
  await plain.client.expectOk("space.remote.set", { repository: plainKey, url: "ssh://git@127.0.0.1:1/x" });
  const sshStop = await plain.client.settle("space.fetch", { repository: plainKey });
  assert.ok(sshStop.sync.phase === "stopped" && sshStop.sync.cause === "unreachable", JSON.stringify(sshStop.sync));
  assert.ok(!/SSH key|gh auth|[Ss]ign this computer in/.test(sshStop.sync.phase === "stopped" ? sshStop.sync.guidance : ""), JSON.stringify(sshStop.sync));
});

test("space-38: Save refuses an orphan replay or blob folder before committing or pushing", async (t) => {
  const remote = bareRepo();
  const home = await startHome("orphan-session-save"); t.after(() => home.stop());
  const { key, clone } = await addFolder(home, home.projectDir);
  await home.client.expectOk("space.remote.set", { repository: key, url: remote });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  const saved = git(clone, "rev-parse", "HEAD"); const pushed = git(remote, "rev-parse", "spex");
  const refused = async (folder: string): Promise<void> => {
    const result = await home.client.settle("space.sync", { repository: key });
    assert.equal(result.sync.phase, "stopped", JSON.stringify(result.sync));
    assert.equal(result.sync.step, "save");
    assert.match(result.sync.message ?? "", /root is missing/);
    assert.equal(git(clone, "rev-parse", "HEAD"), saved);
    assert.equal(git(remote, "rev-parse", "spex"), pushed);
    assert.ok(existsSync(folder), `${folder} is kept`);
  };
  // A session's replay folder without its root.
  const id = await runTurn(home, key, "Orphan validation fixture");
  const root = join(clone, "sessions", `${id}.json`);
  assert.equal(JSON.parse(readFileSync(root, "utf8")).schemaVersion, 9);
  rmSync(root);
  await refused(join(clone, "sessions", `${id}.replay`, FIRST_SEGMENT));
  rmSync(join(clone, "sessions", `${id}.replay`), { recursive: true });
  // A session's blob folder alone: a record past the per-file bound is
  // kept in blob parts.
  const large = await seedHistorySession(join(clone, "sessions"), home.projectDir, turnRecords(`Large ${"x".repeat(9 * 1024 * 1024)}`, 1));
  assert.ok(existsSync(join(clone, "sessions", `${large}.blobs`)));
  rmSync(join(clone, "sessions", `${large}.json`)); rmSync(join(clone, "sessions", `${large}.replay`), { recursive: true });
  await refused(join(clone, "sessions", `${large}.blobs`));
});

test("space-38: Save takes a tracked earlier-format session out of Git and leaves its files where they are", async (t) => {
  const remote = bareRepo();
  const home = await startHome("earlier-session-save"); t.after(() => home.stop());
  const { key, clone } = await addFolder(home, home.projectDir);
  await home.client.expectOk("space.remote.set", { repository: key, url: remote });
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done");
  // A schema 7 session an earlier release saved and synced: its root, its
  // record stream and an attachment, tracked in the clone's Git.
  const id = randomUUID();
  const stream = `${JSON.stringify({ v: 1, seq: 1, record: { type: "turn_started", turnId: 1, timestamp: 1000, turn: { id: 1, prompt: "Earlier" } } })}\n`;
  const files = new Map<string, string>([
    [`${id}.json`, JSON.stringify({ schemaVersion: 7, kind: "captain-session", sessionId: id, cwd: home.projectDir, createdAt: "2026-09-05T00:00:00.000Z", updatedAt: "2026-09-05T00:00:00.000Z", state: "history-only", reason: "earlier", contextSeq: null, replay: { seq: 1, sha256: "0".repeat(64), incomplete: false } })],
    [`${id}.records.jsonl`, stream],
    [`${id}.assets/attachment.bin`, "attachment\n"],
  ]);
  for (const [path, bytes] of files) {
    mkdirSync(join(clone, "sessions", ...path.split("/").slice(0, -1)), { recursive: true, mode: 0o700 });
    writeFileSync(join(clone, "sessions", path), bytes, { mode: 0o600 });
  }
  git(clone, "add", "-f", "--", "sessions");
  git(clone, "commit", "-qm", "An earlier release's session");
  git(clone, "push", "-q", "origin", "HEAD:spex");
  await home.service["syncForeignSessions"]();
  assert.equal((await home.client.expectOk("session.list", {})).some((session) => session.id === id), false, "the session is ignored as if absent");
  assert.equal((await home.client.expectOk("storage.diagnostics", {})).some((entry) => entry.file.includes(id)), false, "with no notice");
  const synced = await home.client.settle("space.sync", { repository: key });
  assert.equal(synced.sync.phase, "done", JSON.stringify(synced.sync));
  assert.equal(git(clone, "ls-files", "--", "sessions").includes(id), false, "the session left Git");
  assert.equal(git(remote, "ls-tree", "-r", "--name-only", "spex").includes(id), false, "and the pushed tree");
  for (const [path, bytes] of files) assert.equal(readFileSync(join(clone, "sessions", path), "utf8"), bytes, `${path} stays where it is`);
  assert.equal((await home.client.settle("space.sync", { repository: key })).sync.phase, "done", "a later sync has nothing of it to send");
});
