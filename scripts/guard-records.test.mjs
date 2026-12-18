// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
// The repository-system audit of the guard checks of a pull request
// (release-33, release-34, DR-265).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { changedRecords, recordMismatch, selectChecks, verifyArgs } from "./guard-records.mjs";

const script = join(import.meta.dirname, "guard-records.mjs");
const digest = c => c.repeat(64);
const record = (parts, versions = { spex: "5.0.0", tlc: "2.19", proofs: "e4d66f4" }) => {
  const out = { format: 2 };
  for (const [part, c] of Object.entries(parts)) out[part] = part === "model" ? { ...versions, sha256: digest(c) } : { sha256: digest(c) };
  return JSON.stringify(out, null, 2) + "\n";
};

test("release-33: only records directly in a guard's folder select it (release-34)", () => {
  const header = status => `:100644 100644 ${"1".repeat(7)} ${"2".repeat(7)} ${status}`;
  assert.deepEqual([...changedRecords([
    header("A"), "guards/a/checked.json",
    header("M"), "guards/b/checked.json",
    header("D"), "guards/c/checked.json",
    header("T"), "guards/d/checked.json",
    header("M"), "guards/e/guard.yaml",
    header("M"), "guards/bindings/checked.json",
    header("M"), "guards/f/faults/checked.json",
    header("M"), "src/checked.json",
  ])].sort(), ["a", "b", "c", "d"]);
  assert.throws(() => changedRecords([header("R100"), "guards/a/checked.json"]));
  assert.throws(() => changedRecords([header("M")]));
});

test("release-33: changed records run in full, the others plain, uncertainty all in full, removed folders nowhere (release-34)", () => {
  const guards = ["c", "a", "b", "d"];
  assert.deepEqual(selectChecks(guards, new Set(["b", "d", "gone"])), { full: ["b", "d"], plain: ["a", "c"] });
  assert.deepEqual(selectChecks(guards, new Set()), { full: [], plain: ["a", "b", "c", "d"] });
  assert.deepEqual(selectChecks(guards, null), { full: ["a", "b", "c", "d"], plain: [] });
  assert.deepEqual(selectChecks([], null), { full: [], plain: [] });
  assert.deepEqual(selectChecks(["a"], new Set(["gone"])), { full: [], plain: ["a"] });
});

test("release-33: an empty group runs no spex verify, which would check every guard (release-34)", () => {
  assert.equal(verifyArgs([], true), null);
  assert.equal(verifyArgs([], false), null);
  assert.deepEqual(verifyArgs(["a", "b"], true), ["verify", "--full", "a", "b"]);
  assert.deepEqual(verifyArgs(["a"], false), ["verify", "a"]);
});

test("release-33: a committed record must hold the parts and digests the full run writes (release-34)", () => {
  const all = record({ model: "a", code: "b", faults: "c" });
  assert.equal(recordMismatch(all, all), null, "equal");
  assert.equal(recordMismatch(all, record({ model: "a", code: "b", faults: "c" }, { spex: "6.0.0", tlc: "2.20", proofs: "0000000" })), null,
    "versions inside model are not compared");
  assert.equal(recordMismatch(record({ model: "a" }), record({ model: "a" })), null, "absent parts on both sides");
  assert.match(recordMismatch(all, record({ model: "a", code: "d", faults: "c" })), /`code` differs/, "differing digest");
  assert.match(recordMismatch(all, record({ model: "a", code: "b" })), /wrote no part `faults`/, "part missing from the run's record");
  assert.match(recordMismatch(record({ model: "a", code: "b" }), all), /lacks the part `faults`/, "extra part in the run's record");
  assert.match(recordMismatch(all, undefined), /wrote no check record/, "the run wrote none");
  assert.equal(recordMismatch(undefined, all), null, "a removed record is compared with nothing");
  assert.equal(recordMismatch(undefined, undefined), null);
  assert.match(recordMismatch("{bad", all), /not JSON/);
  assert.match(recordMismatch("", all), /not JSON/, "a record that is no file");
  assert.match(recordMismatch(JSON.stringify({ format: 2, code: { sha256: 1 } }), record({ code: "b" })), /`code` differs/);
});

// A pull request's tested merge, with guards in its working folder and a
// stand-in `dist/cli.js` that logs each call and writes, for each guard it
// runs in full, the record named in `writes` (undefined: none).
function fixture(t, files, change, writes = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "spex-guard-records-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  const write = (path, contents) => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), contents);
  };
  const apply = tree => {
    for (const [path, contents] of Object.entries(tree)) {
      if (contents === null) rmSync(join(cwd, path), { recursive: true, force: true });
      else write(path, contents);
    }
  };
  git("init", "-q", "-b", "main");
  git("config", "user.name", "test");
  git("config", "user.email", "test@example.com");
  git("config", "commit.gpgsign", "false");
  write("dist/cli.js", `const { appendFileSync, writeFileSync } = require("node:fs");
const args = process.argv.slice(2);
appendFileSync(".git/calls.log", JSON.stringify(args) + "\\n");
const writes = ${JSON.stringify(writes)};
if (args.includes("--full")) for (const g of args.slice(2)) if (writes[g] !== undefined) writeFileSync("guards/" + g + "/checked.json", writes[g]);
`);
  apply(files);
  git("add", "-A");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  git("switch", "-qc", "topic");
  apply(change);
  git("add", "-A");
  git("commit", "-qm", "topic", "--allow-empty");
  git("switch", "-q", "main");
  git("merge", "-q", "--no-ff", "topic", "-m", "merge");
  const head = git("rev-parse", "HEAD");
  const run = (b = base, h = head) => {
    const result = spawnSync(process.execPath, [script, b, h], { cwd, env, encoding: "utf8" });
    const log = join(cwd, ".git/calls.log");
    const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [];
    rmSync(log, { force: true });
    return { ...result, calls };
  };
  return { cwd, git, base, head, run };
}

const guard = name => ({ [`guards/${name}/guard.yaml`]: "binding: x\n" });
const old = record({ model: "a", code: "b", faults: "c" });
const fresh = record({ model: "a", code: "d", faults: "e" });

test("release-33: a pull request runs guards with added, changed or removed records in full and the others plain (release-34)", t => {
  const { run, cwd } = fixture(t, {
    ...guard("added"), ...guard("changed"), ...guard("removed"), ...guard("same"), ...guard("kept"), ...guard("gone"),
    "guards/changed/checked.json": old, "guards/removed/checked.json": old, "guards/same/checked.json": old,
    "guards/gone/checked.json": old, "guards/bindings/x/binding.yaml": "files: []\n",
  }, {
    "guards/added/checked.json": fresh, "guards/changed/checked.json": fresh, "guards/removed/checked.json": null,
    "guards/gone": null, "src/code.ts": "changed",
  }, { added: fresh, changed: fresh, removed: old });
  const result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(result.calls, [["verify", "--full", "added", "changed", "removed"], ["verify", "kept", "same"]]);
  assert.equal(readFileSync(join(cwd, "guards/changed/checked.json"), "utf8"), fresh, "the full run wrote its own record");
});

test("release-33: a committed record the full run does not write fails the check, every case named (release-34)", t => {
  const { run } = fixture(t, { ...guard("a"), ...guard("b"), ...guard("c"), ...guard("d") }, {
    "guards/a/checked.json": fresh, "guards/b/checked.json": fresh, "guards/c/checked.json": fresh,
    "guards/d/checked.json": fresh,
  }, { a: old, b: record({ model: "a", code: "d" }), c: fresh });
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "--full", "a", "b", "c", "d"]], "the plain group is empty and runs nothing");
  assert.match(result.stderr, /guards\/a\/checked\.json: the part `code` differs/);
  assert.match(result.stderr, /guards\/b\/checked\.json: the full run wrote no part `faults`/);
  assert.doesNotMatch(result.stderr, /guards\/c\//);
  assert.match(result.stderr, /guards\/d\/checked\.json: the full run wrote no check record/);
});

test("release-33: an uncertain comparison runs every guard in full and compares every committed record (release-34)", t => {
  const { run, base, head, git } = fixture(t, {
    ...guard("a"), ...guard("b"), "guards/a/checked.json": old,
  }, { "src/code.ts": "changed" }, { a: old });
  for (const [b, h] of [["", head], [head, head], [base, base], [git("rev-parse", "topic"), head]]) {
    const result = run(b, h);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /uncertain/);
    assert.deepEqual(result.calls, [["verify", "--full", "a", "b"]], `${b} ${h}`);
  }
  const fails = fixture(t, { ...guard("a"), "guards/a/checked.json": old }, { "src/code.ts": "changed" }, { a: fresh });
  const result = fails.run("", fails.head);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /guards\/a\/checked\.json: the part `code` differs/);
});

test("release-33: no changed record runs every guard plain and nothing in full (release-34)", t => {
  const { run } = fixture(t, { ...guard("a"), ...guard("b"), "guards/a/checked.json": old }, { "guards/a/guard.yaml": "changed" });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls, [["verify", "a", "b"]]);
});

test("release-33: a project with no guards runs no spex verify (release-34)", t => {
  const { run } = fixture(t, { "README.md": "a" }, { "README.md": "b" });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls, []);
});

test("release-33: a failing spex verify fails the check (release-34)", t => {
  const { cwd, run } = fixture(t, { ...guard("a"), ...guard("b"), "guards/a/checked.json": old }, { "guards/a/checked.json": fresh }, { a: fresh });
  writeFileSync(join(cwd, "dist/cli.js"), `${readFileSync(join(cwd, "dist/cli.js"), "utf8")}\nif (!process.argv.includes("--full")) process.exit(1);\n`);
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "--full", "a"], ["verify", "b"]], "the plain run still runs after the full one");
});
