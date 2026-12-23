// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
// The repository-system audit of the guards a change selects (release-33,
// release-65, DR-265).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..");

const binding = (...code) => `format: 1\nevents: { tick: }\nfiles: [src]\ncode: [${code}]\ncommands: []\n`;
const PROBED = `${binding("src/z.ts")}probes: [src/probe.ts, guards/bindings/last/probe.mjs]\ntests: [node, --test]\n`;
const guard = (name, uses) => ({
  [`guards/${name}/guard.yaml`]: `format: 1\nbinding: ${uses}\nlimits: { seconds: 60 }\ncases: []\n`,
  [`guards/${name}/translations/a.tla`]: "---- MODULE a ----\n====\n",
});

// A branch whose guards `x` and `y` share a binding on src/shared.ts and
// src/x/, and whose guard `z` has one on src/z.ts with a probe in the
// binding's folder and one outside it. The built CLI is the project's, but
// for a stand-in `spex` that logs its arguments.
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "spex-affected-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  const write = files => {
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, path)), { recursive: true });
      writeFileSync(join(cwd, path), contents);
    }
  };
  const commit = files => {
    write(files);
    git("add", "-A");
    git("commit", "-qm", "change");
  };
  git("init", "-q", "-b", "topic");
  git("config", "user.name", "test");
  git("config", "user.email", "test@example.com");
  git("config", "commit.gpgsign", "false");
  write({
    ".git/info/exclude": "/dist/\n",
    "dist/cli.js": `require("node:fs").appendFileSync(".git/calls", process.argv.slice(2).join(" ") + "\\n");\nprocess.exit(Number(process.env.VERIFY_STATUS ?? 0));\n`,
  });
  mkdirSync(join(cwd, "scripts"));
  copyFileSync(join(root, "scripts/affected-guards.mjs"), join(cwd, "scripts/affected-guards.mjs"));
  symlinkSync(join(root, "dist/guards"), join(cwd, "dist/guards"), "junction");
  commit({
    "src/shared.ts": "1", "src/x/one.ts": "1", "src/z.ts": "1", "src/other.ts": "1", "src/probe.ts": "1",
    "guards/bindings/both/binding.yaml": binding("src/shared.ts", "src/x"),
    "guards/bindings/last/binding.yaml": PROBED,
    "guards/bindings/last/probe.mjs": "1",
    ...guard("x", "both"), ...guard("y", "both"), ...guard("z", "last"),
    "guards/z/checked.json": "{}", "guards/z/approval.json": "{}",
  });
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  const run = (vars = {}) => {
    const calls = join(cwd, ".git/calls");
    rmSync(calls, { force: true });
    const { status, stdout, stderr } = spawnSync(process.execPath, ["scripts/affected-guards.mjs"], { cwd, env: { ...env, ...vars }, encoding: "utf8" });
    return { status, stdout, stderr, calls: existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [] };
  };
  const selects = (...names) => {
    const { status, stderr, calls } = run();
    assert.equal(status, 0, stderr);
    assert.deepEqual(calls, names.length ? [`verify ${names.join(" ")}`] : []);
  };
  return { cwd, git, write, commit, run, selects };
}

test("release-33: a change to a guard's code selects that guard, committed or not (release-65)", t => {
  const { cwd, git, write, commit, selects } = fixture(t);
  write({ "src/z.ts": "2" });
  selects("z");
  git("add", "-A");
  selects("z");
  commit({});
  selects("z");
  commit({ "src/x/new.ts": "1" });
  selects("x", "y", "z");
  commit({ "src/z.ts": "1" });
  selects("x", "y");
  rmSync(join(cwd, "src/x/new.ts"));
  rmSync(join(cwd, "src/x/one.ts"));
  selects("x", "y");
});

test("release-33: a change to a guard's own files selects that guard, committed or not (release-65)", t => {
  const { cwd, git, write, commit, selects } = fixture(t);
  // The files of a guard's folder, each alone.
  for (const [path, contents] of Object.entries({
    "guards/z/guard.yaml": guard("z", "last")["guards/z/guard.yaml"].replace("60", "61"),
    "guards/z/translations/a.tla": "---- MODULE a ----\n\n====\n",
    "guards/z/translations/b.tla": "---- MODULE b ----\n====\n",
    "guards/z/proofs/a_proofs.tla": "",
    "guards/z/faults/one.patch": "--- a/src/z.ts\n+++ b/src/z.ts\n@@ -1 +1 @@\n-1\n+2\n",
    "guards/z/approval.json": "{ }",
    "guards/z/checked.json": "{ }",
    // The binding's folder and its probe among the project's files.
    "guards/bindings/last/binding.yaml": `${PROBED}# note\n`,
    "guards/bindings/last/binding.mjs": "",
    "guards/bindings/last/probe.mjs": "2",
    "guards/bindings/last/review.md": "",
    "src/probe.ts": "2",
  })) {
    write({ [path]: contents });
    selects("z");
    git("add", "-A");
    selects("z");
    commit({});
    selects("z");
    git("reset", "-q", "--hard", "origin/main");
    selects();
  }
  // A file taken away, a binding two guards share and two guards at once.
  rmSync(join(cwd, "guards/z/checked.json"));
  selects("z");
  commit({ "guards/bindings/both/review.md": "" });
  selects("x", "y", "z");
  git("reset", "-q", "--hard", "origin/main");
  commit({ "guards/x/checked.json": "{}", "guards/z/checked.json": "{ }" });
  selects("x", "z");
});

test("release-33: a change to no guard's files or code runs no spex verify (release-65)", t => {
  const { commit, run } = fixture(t);
  commit({ "src/other.ts": "2", "README.md": "2", "guards/README.md": "2", "guards/bindings/unused/review.md": "2", "guards/z/.DS_Store": "2" });
  const { status, stdout, calls } = run();
  assert.equal(status, 0);
  assert.deepEqual(calls, []);
  assert.match(stdout, /^No guard's files or code differ from [a-f0-9]{40}: none to verify\.$/m);
});

test("release-33: a new guard, a binding that names other code and unreadable code select the guard (release-65)", t => {
  const { git, write, commit, selects } = fixture(t);
  commit(guard("new", "last"));
  selects("new");
  commit({ "guards/bindings/last/binding.yaml": binding("src/z.ts", "src/other.ts") });
  selects("new", "z");
  git("reset", "-q", "--hard", "origin/main");
  write({ "guards/bindings/both/binding.yaml": binding("src/gone.ts") });
  selects("x", "y");
  git("reset", "-q", "--hard", "origin/main");
  git("rm", "-rq", "guards/z");
  selects();
});

test("release-33: each guard a change removes is named in a warning, and none where it removes none (release-65)", t => {
  const { git, commit, run } = fixture(t);
  commit({ "src/z.ts": "2" });
  assert.doesNotMatch(run().stdout, /::warning::/);
  git("rm", "-rq", "guards/x");
  const { status, stdout, calls } = run();
  assert.equal(status, 0);
  assert.match(stdout, /^::warning::guards\/x: this change removes the guard/m);
  assert.doesNotMatch(stdout, /guards\/(y|z|bindings): this change/);
  assert.deepEqual(calls, ["verify z"]);
});

test("release-33: the guards are compared with the merge base, not with a later main (release-65)", t => {
  const { git, commit, selects } = fixture(t);
  const base = git("rev-parse", "HEAD");
  commit({ "src/z.ts": "2" });
  git("switch", "-qc", "later", base);
  commit({ "src/x/one.ts": "2" });
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-q", "topic");
  selects("z");
  // GitHub's test merge of the branch with that main.
  git("merge", "-q", "--no-edit", "later");
  selects("z");
});

test("release-33: a failed spex verify or a missing merge base fails the command (release-65)", t => {
  const { git, commit, run } = fixture(t);
  commit({ "src/z.ts": "2" });
  assert.equal(run({ VERIFY_STATUS: "1" }).status, 1);
  git("update-ref", "-d", "refs/remotes/origin/main");
  const missing = run();
  assert.notEqual(missing.status, 0);
  assert.deepEqual(missing.calls, []);
});
