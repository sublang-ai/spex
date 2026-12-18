// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
// The repository-system audit of the guard checks of a pull request
// (release-33, release-34, DR-265).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { changedRecords, guardProblems, recordMismatch, selectChecks, unreadable, verifyArgs } from "./guard-records.mjs";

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
  assert.match(recordMismatch("{bad", all), /committed check record cannot be read: not readable as JSON/);
  assert.match(recordMismatch(all, "{bad"), /record the full run wrote cannot be read: not readable as JSON/);
  assert.match(recordMismatch({ why: "a link, not a file" }, all), /committed check record cannot be read: a link, not a file/, "a record that is no file");
  assert.match(recordMismatch(JSON.stringify({ format: 2, code: { sha256: 1 } }), record({ code: "b" })), /cannot be read: the part `code` holds no SHA-256/);
});

test("release-33: a record whose digests match but that guards-75 cannot read fails the comparison (release-34)", () => {
  const all = record({ model: "a", code: "b", faults: "c" });
  const edit = change => {
    const data = JSON.parse(all);
    change(data);
    return JSON.stringify(data, null, 2) + "\n";
  };
  const unreadables = {
    "format 1": edit(d => { d.format = 1; }),
    "no format": edit(d => { delete d.format; }),
    "an unknown part": edit(d => { d.extra = { sha256: digest("a") }; }),
    "an unknown key in a part": edit(d => { d.code.extra = 1; }),
    "an unknown key in the model": edit(d => { d.model.when = "now"; }),
    "an uppercase digest": edit(d => { d.code.sha256 = "B".repeat(64); }),
    "a short digest": edit(d => { d.faults.sha256 = "c".repeat(63); }),
    "a missing version": edit(d => { delete d.model.tlc; }),
    "an empty version": edit(d => { d.model.spex = ""; }),
    "a version that is no string": edit(d => { d.model.proofs = 1; }),
    "a part that is no object": edit(d => { d.code = [digest("b")]; }),
    "a list": "[]\n",
    "a __proto__ key": all.replace('"format": 2', '"format": 2, "__proto__": {}'),
  };
  for (const [name, text] of Object.entries(unreadables)) {
    assert.notEqual(unreadable(text), null, name);
    assert.match(recordMismatch(text, all), /^the committed check record cannot be read: /, name);
    assert.match(recordMismatch(all, text), /^the check record the full run wrote cannot be read: /, name);
  }
  assert.equal(unreadable(all), null);
  assert.equal(unreadable('{"format": 2}'), null, "a record may hold no part");
});

test("release-33: a guard named outside guards-1, or reached through a link, is refused (release-34)", () => {
  assert.deepEqual(guardProblems([{ name: "a.b_c-1", linked: false }]), []);
  for (const name of ["--help", "-x", ".hidden", "_a", "a b", "a:b"]) {
    assert.match(guardProblems([{ name, linked: false }])[0], /not a guard's name/, name);
  }
  assert.match(guardProblems([{ name: "a", linked: true }])[0], /guards\/a: a link to a folder/);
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
  assert.deepEqual(result.calls, [["verify", "--full", "added"], ["verify", "--full", "changed"], ["verify", "--full", "removed"], ["verify", "kept"], ["verify", "same"]]);
  assert.equal(readFileSync(join(cwd, "guards/changed/checked.json"), "utf8"), fresh, "the full run wrote its own record");
});

test("release-33: a committed record the full run does not write fails the check, every case named (release-34)", t => {
  const { run } = fixture(t, { ...guard("a"), ...guard("b"), ...guard("c"), ...guard("d") }, {
    "guards/a/checked.json": fresh, "guards/b/checked.json": fresh, "guards/c/checked.json": fresh,
    "guards/d/checked.json": fresh,
  }, { a: old, b: record({ model: "a", code: "d" }), c: fresh });
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "--full", "a"], ["verify", "--full", "b"], ["verify", "--full", "c"], ["verify", "--full", "d"]], "the plain group is empty and runs nothing");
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
    assert.deepEqual(result.calls, [["verify", "--full", "a"], ["verify", "--full", "b"]], `${b} ${h}`);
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
  assert.deepEqual(result.calls, [["verify", "a"], ["verify", "b"]]);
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

test("release-33: a guard folder no command line can name runs no spex verify and fails (release-34)", t => {
  const { run } = fixture(t, { ...guard("a"), ...guard("--help"), "guards/a/checked.json": old }, { "guards/a/checked.json": fresh }, { a: fresh });
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [], "neither group is run");
  assert.match(result.stderr, /guards\/--help: not a guard's name/);
});

test("release-33: a guard folder reached through a link fails the check rather than being passed over (release-34)", t => {
  const { run, cwd } = fixture(t, { ...guard("a"), "shared/b/guard.yaml": "binding: x\n", "notes.txt": "a" }, { "src/code.ts": "changed" });
  symlinkSync("../shared/b", join(cwd, "guards/b"));
  symlinkSync("../notes.txt", join(cwd, "guards/c"));
  symlinkSync("../nowhere", join(cwd, "guards/d"));
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, []);
  assert.match(result.stderr, /guards\/b: a link to a folder/);
  assert.doesNotMatch(result.stderr, /guards\/[cd]:/, "a link to a file or to nothing is no guard");
  rmSync(join(cwd, "guards/b"));
  const rest = run();
  assert.equal(rest.status, 0, rest.stderr);
  assert.deepEqual(rest.calls, [["verify", "a"]]);
});

test("release-33: the committed record comes from the tested tree, not the working folder (release-34)", t => {
  // A step before the check removed the record the pull request commits:
  // the full run is still compared with it.
  const removed = fixture(t, { ...guard("a"), "guards/a/checked.json": old }, { "guards/a/checked.json": fresh }, {});
  rmSync(join(removed.cwd, "guards/a/checked.json"));
  let result = removed.run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "--full", "a"]]);
  assert.match(result.stderr, /guards\/a\/checked\.json: the full run wrote no check record/);
  // A step rewrote it to what the run writes: still compared with the commit.
  const rewritten = fixture(t, { ...guard("a"), "guards/a/checked.json": old }, { "guards/a/checked.json": fresh }, { a: old });
  writeFileSync(join(rewritten.cwd, "guards/a/checked.json"), old);
  result = rewritten.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /guards\/a\/checked\.json: the part `code` differs/);
  // A committed link is no record, whatever it leads to.
  const linked = fixture(t, { ...guard("a"), "guards/a/elsewhere.json": fresh }, { "src/code.ts": "changed" }, { a: fresh });
  symlinkSync("elsewhere.json", join(linked.cwd, "guards/a/checked.json"));
  linked.git("add", "-A");
  linked.git("commit", "-qm", "link");
  result = linked.run("", linked.git("rev-parse", "HEAD"));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /guards\/a\/checked\.json: the committed check record cannot be read: a link, not a file/);
});

test("release-33: a plain run must start with the committed records (release-34)", t => {
  for (const alter of [
    cwd => writeFileSync(join(cwd, "guards/b/checked.json"), fresh),
    cwd => rmSync(join(cwd, "guards/b/checked.json")),
    cwd => writeFileSync(join(cwd, "guards/c/checked.json"), old),
  ]) {
    const { run, cwd } = fixture(t, { ...guard("a"), ...guard("b"), ...guard("c"), "guards/b/checked.json": old }, { "guards/a/checked.json": fresh }, { a: fresh });
    alter(cwd);
    const result = run();
    assert.equal(result.status, 1);
    assert.deepEqual(result.calls, [], "no guard is checked against records the pull request does not commit");
    assert.match(result.stderr, /guards\/[bc]\/checked\.json: the working folder does not hold the committed check record/);
  }
});

test("release-33: a guard the tested tree commits but the working folder lacks fails the check, even when uncertain (release-34)", t => {
  const { run, cwd, head } = fixture(t, { ...guard("a"), ...guard("b"), "guards/b/checked.json": old }, { "guards/a/checked.json": fresh }, { a: fresh, b: old });
  rmSync(join(cwd, "guards/b"), { recursive: true });
  for (const [b, h] of [[undefined, undefined], ["", head]]) {
    const result = run(b, h);
    assert.equal(result.status, 1);
    assert.deepEqual(result.calls, [], "no guard is checked while a committed one is missing");
    assert.match(result.stderr, /guards\/b: committed by the tested tree, but the working folder holds no folder for it/);
  }
});

test("release-33: the committed records and guards come from the merge named, not from HEAD (release-34)", t => {
  // HEAD moved past the tested merge and changed the record: the comparison
  // is uncertain, so the guard runs in full and is compared with the merge.
  const { run, cwd, git, base, head } = fixture(t, { ...guard("a"), "guards/a/checked.json": old }, { "src/code.ts": "changed" }, { a: old });
  writeFileSync(join(cwd, "guards/a/checked.json"), fresh);
  git("commit", "-qam", "later");
  let result = run(base, head);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /uncertain/);
  assert.deepEqual(result.calls, [["verify", "--full", "a"]]);
  // A guard the merge commits and HEAD has dropped is still required.
  git("rm", "-rqf", "guards/a");
  git("commit", "-qm", "drop");
  result = run(base, head);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /guards\/a: committed by the tested tree/);
});

test("release-33: a plain record the full run changes fails before the plain run reuses it (release-34)", t => {
  const { run, cwd } = fixture(t, { ...guard("a"), ...guard("b"), "guards/b/checked.json": old }, { "guards/a/checked.json": fresh }, { a: fresh });
  writeFileSync(join(cwd, "dist/cli.js"), `${readFileSync(join(cwd, "dist/cli.js"), "utf8")}\nif (process.argv.includes("--full")) require("node:fs").writeFileSync("guards/b/checked.json", ${JSON.stringify(fresh)});\n`);
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "--full", "a"]], "the plain run does not run on a record the pull request does not commit");
  assert.match(result.stderr, /guards\/b\/checked\.json: the working folder does not hold the committed check record/);
});

test("release-33: each plain guard's record is compared just before its own run, after earlier runs (release-34)", t => {
  const { run, cwd } = fixture(t, { ...guard("a"), ...guard("b"), ...guard("c"), "guards/b/checked.json": old }, { "src/code.ts": "changed" });
  writeFileSync(join(cwd, "dist/cli.js"), `${readFileSync(join(cwd, "dist/cli.js"), "utf8")}\nif (process.argv.slice(2).join(" ") === "verify a") require("node:fs").writeFileSync("guards/b/checked.json", ${JSON.stringify(fresh)});\n`);
  const result = run();
  assert.equal(result.status, 1);
  assert.deepEqual(result.calls, [["verify", "a"], ["verify", "c"]], "b is not run on a record the pull request does not commit; c still runs");
  assert.match(result.stderr, /guards\/b\/checked\.json: the working folder does not hold the committed check record/);
});

test("release-33: each full guard's record is compared just after its own run, before later runs (release-34)", t => {
  const { run, cwd } = fixture(t, { ...guard("a"), ...guard("b") }, { "guards/a/checked.json": fresh, "guards/b/checked.json": fresh }, { a: fresh, b: fresh });
  // The later run of b overwrites the record a's run wrote.
  writeFileSync(join(cwd, "dist/cli.js"), `${readFileSync(join(cwd, "dist/cli.js"), "utf8")}\nif (process.argv.slice(2).join(" ") === "verify --full b") require("node:fs").writeFileSync("guards/a/checked.json", ${JSON.stringify(old)});\n`);
  let result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(result.calls, [["verify", "--full", "a"], ["verify", "--full", "b"]]);
  // And a's own mismatch is caught even where b's run would hide it.
  writeFileSync(join(cwd, "dist/cli.js"), readFileSync(join(cwd, "dist/cli.js"), "utf8")
    .replace(`const writes = ${JSON.stringify({ a: fresh, b: fresh })};`, `const writes = ${JSON.stringify({ a: old, b: fresh })};`)
    .replace(JSON.stringify(old) + ");", JSON.stringify(fresh) + ");"));
  result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /guards\/a\/checked\.json: the part `code` differs/);
});
