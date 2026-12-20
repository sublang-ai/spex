// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { parse } from "yaml";
import { documentationPath } from "./ci-scope.mjs";

const script = join(import.meta.dirname, "ci-scope.mjs");
const root = join(import.meta.dirname, "..");
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0");
const skillsSpec = "specs/packages/agent-skills.md";
const digest = "a".repeat(64);
const approval = (...items) => JSON.stringify({ format: 1, inputs: Object.fromEntries(items.map(id => [`item ${id}`, digest])) });

function fixture(t, files = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "spex-ci-scope-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const options = { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const git = (...args) => execFileSync("git", args, options).trim();
  const expect = (scope, ...args) => assert.equal(execFileSync(process.execPath, [script, ...args], options), scope + "\n", args.join(" "));
  const write = (path, contents = "new") => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), contents);
  };
  const commit = () => {
    git("add", "-A");
    git("commit", "--allow-empty", "-m", "change");
    return git("rev-parse", "HEAD");
  };
  git("init", "-b", "main");
  git("config", "user.name", "Scope test");
  git("config", "user.email", "scope@example.invalid");
  git("config", "commit.gpgsign", "false");
  for (const [path, contents] of Object.entries(files)) write(path, contents);
  const base = commit();
  git("update-ref", "refs/remotes/origin/main", base);
  const merge = () => {
    const head = git("commit-tree", git("write-tree"), "-p", base, "-p", "HEAD", "-m", "merge");
    git("update-ref", "HEAD", head);
    return head;
  };
  return { cwd, git, write, commit, base, merge, expect };
}

test("release-33: skill consolidation with translations, moved references, docs, decisions and Atlas tests", t => {
  const records = tracked.filter(path => /^guards\/[^/]+\/approval\.json$/.test(path));
  assert.ok(records.length > 0);
  const { cwd, write, commit, base, merge, expect } = fixture(t, {
    "skills/rule-miner/SKILL.md": "old",
    "skills/rule-miner/references/ranking.zh-CN.md": "translation",
    ...Object.fromEntries(records.map(path => [path, readFileSync(join(root, path))])),
    [skillsSpec]: "old",
  });
  for (const path of ["README.md", "CHANGELOG.md", "docs/skills.md", "docs/guard-candidates/evaluation.md",
    "scripts/skill-atlas.test.mjs", "skills/guard-candidates/SKILL.md", "skills/guard-candidates/SKILL.zh-CN.md",
    "skills/guard-candidates/references/ranking.md", "specs/decisions/261-candidates.md", "specs/map.md", skillsSpec]) write(path);
  renameSync(join(cwd, "skills/rule-miner/references/ranking.zh-CN.md"), join(cwd, "skills/guard-candidates/references/ranking.zh-CN.md"));
  rmSync(join(cwd, "skills/rule-miner/SKILL.md"));
  const topic = commit();
  expect("docs", "local");
  expect("standard", "pr", base, topic);
  const head = merge();
  expect("standard", "pr", topic, head);
  expect("standard", "pr", base, topic);
  expect("standard", "pr", "", head);
  expect("standard", "unknown");
  // CI has just the merge and its two parents.
  write(".git/shallow", `${base}\n${topic}\n`);
  expect("docs", "pr", base, head);
  expect("standard", "local");
});

test("release-33: README diagrams get reduced checks locally and on the tested merge", t => {
  const light = "docs/assets/formal-verification-light.svg";
  const dark = "docs/assets/formal-verification-dark.svg";
  const { write, base, commit, merge, expect } = fixture(t, { [light]: "old" });
  write(light);
  expect("docs", "local");
  write("README.md");
  write(dark);
  commit();
  expect("docs", "local");
  expect("docs", "pr", base, merge());
  write("src/cli.ts");
  expect("standard", "local");
  commit();
  expect("standard", "pr", base, merge());
});

test("release-33: moving an SVG out of a fixture still needs standard checks", t => {
  const source = "src/__fixtures__/example.svg";
  const { cwd, write, base, commit, merge, expect } = fixture(t, { [source]: "old" });
  write("docs/assets/guide.md");
  renameSync(join(cwd, source), join(cwd, "docs/assets/example.svg"));
  expect("standard", "local");
  commit();
  expect("standard", "pr", base, merge());
});

test("release-33: inspect the tested merge, including changes absent from the topic", t => {
  const { git, write, commit, base, merge, expect } = fixture(t);
  write("docs/guide.md");
  commit();
  write("src/cli.ts");
  git("add", "src/cli.ts");
  expect("standard", "pr", base, merge());
});

test("release-33: renaming code into docs and changing a Markdown file's mode require standard checks", t => {
  const { cwd, git, base, commit, merge, expect } = fixture(t, { "src/fixture.md": "old", "README.md": "old" });
  renameSync(join(cwd, "src/fixture.md"), join(cwd, "CHANGELOG.md"));
  commit();
  expect("standard", "pr", base, merge());
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("update-index", "--chmod=+x", "README.md");
  expect("standard", "local");
});

test("release-33: a symlink named like a guide is ineligible even before staging", { skip: process.platform === "win32" }, t => {
  const { cwd, base, write, commit, merge, expect } = fixture(t, { "README.md": "old" });
  symlinkSync("README.md", join(cwd, "CHANGELOG.md"));
  expect("standard", "local");
  write("docs/guide.md");
  commit();
  expect("standard", "pr", base, merge());
});

test("release-33: no changes or missing history cannot select reduced checks", t => {
  const { git, base, write, commit, merge, expect } = fixture(t);
  expect("standard", "local");
  commit();
  expect("standard", "pr", base, merge());
  git("update-ref", "-d", "refs/remotes/origin/main");
  write("README.md");
  expect("standard", "local");
});

test("release-33: a local comparison with two merge bases is ambiguous", t => {
  const { git, base, write, commit, expect } = fixture(t);
  const left = commit();
  const right = git("commit-tree", "HEAD^{tree}", "-p", base, "-m", "right");
  const combine = (a, b) => git("commit-tree", "HEAD^{tree}", "-p", a, "-p", b, "-m", "merge");
  git("update-ref", "HEAD", combine(left, right));
  git("update-ref", "refs/remotes/origin/main", combine(right, left));
  write("README.md");
  expect("standard", "local");
});

test("release-33: inspect untracked, unstaged, staged and committed paths even where changes cancel", t => {
  const { git, write, commit, expect } = fixture(t, { "src/cli.ts": "old", ".gitignore": "ignored\n" });
  write("ignored");
  write("docs/new.md");
  expect("docs", "local");
  commit();
  write("src/cli.ts");
  expect("standard", "local");
  git("add", "src/cli.ts");
  write("src/cli.ts", "old");
  expect("standard", "local");
  git("commit", "-m", "code");
  git("add", "src/cli.ts");
  expect("standard", "local");
  commit();
  expect("docs", "local");
  write("skills/skill-atlas/scripts/atlas.mjs");
  expect("standard", "local");
});

test("release-33: a guard's own item, a citation or an unreadable approval bars the skills spec", t => {
  const valid = JSON.parse(approval("guards-82", "guards-81"));
  for (const [guard, record] of [
    ["agent-skills-2", approval("agent-skills-2", "agent-skills-1")],
    ["guards-82", approval("guards-82", "guards-81", "agent-skills-13")],
    ["guards-82", "{bad"],
    ["guards-82", JSON.stringify({ ...valid, extra: true })],
    ["guards-82", JSON.stringify({ ...valid, inputs: { ...valid.inputs, "item guards-81": [digest] } })],
  ]) {
    const { write, base, commit, merge, expect } = fixture(t, { [`guards/${guard}/approval.json`]: record });
    write(skillsSpec);
    commit();
    expect("standard", "pr", base, merge());
  }
});

test("release-33: the allowlist excludes other Markdown, executable assets, CI and unusual names", () => {
  for (const path of ["notes.md", "specs/packages/release.md", "specs/meta.md", "specs/decisions/nested/1.md",
    "guards/bindings/x/review.md", "scaffold/README.md", "src/__fixtures__/README.md", "skills/a/assets/viewer.html",
    "skills/a/references/rules.json", "skills/a/assets/file.svg", "docs/file.svg", "docs/assets/nested/file.svg",
    "docs/assets/.svg", "docs/assets/file.SVG", "docs/assets/a b.svg", "docs/assets/file.svg.js",
    "docs/assets/file.png", "docs/assets/../file.svg", "scripts/ci-scope.mjs", "scripts/ci-workflow.test.mjs",
    ".github/workflows/ci.yml", "package-lock.json", "docs/../README.md", "docs/a\nREADME.md", "skills/a\\b.md"]) {
    assert.equal(documentationPath(path), false, path);
  }
});

test("release-33: guard bindings do not depend on any path eligible for reduced checks", () => {
  const eligible = tracked.filter(documentationPath);
  for (const path of tracked.filter(p => /^guards\/bindings\/[^/]+\/binding\.yaml$/.test(p))) {
    const { files = [], code = [], probes = [] } = parse(readFileSync(join(root, path), "utf8"));
    for (const input of [...files, ...code, ...probes]) {
      assert.ok(!eligible.some(p => p === input || p.startsWith(input + "/")), `${path} depends on ${input}`);
    }
  }
});

test("release-33: affected tests cover shared guard inputs and select scaffold helpers separately", t => {
  const { cwd, write, git, commit } = fixture(t, {
    "package.json": readFileSync(join(root, "package.json")),
    "scripts/run-tests.cjs": readFileSync(join(root, "scripts/run-tests.cjs")),
    "scripts/test-exit-guard.mjs": readFileSync(join(root, "scripts/test-exit-guard.mjs")),
    "dist/cli.test.js": 'console.log("ran CLI test")',
    "dist/copy-templates.test.js": 'console.log("ran scaffold test")',
    "dist/guards/model.test.js": 'console.log("ran guard test")',
  });
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_") && key !== "NODE_TEST_CONTEXT"));
  const check = (guards, scaffold = false) => {
    const output = execFileSync(process.execPath, ["scripts/run-tests.cjs", "affected"], { cwd, env, encoding: "utf8" });
    assert.match(output, /ran CLI test/);
    assert.equal(output.includes("ran guard test"), guards);
    assert.equal(output.includes("ran scaffold test"), scaffold);
  };
  write("src/commands/list.ts");
  commit();
  check(false);
  for (const path of ["src/cli.ts", "src/commands/run.ts", "src/commands/home.ts", "src/lint.ts", "src/resolve-base.ts", "src/lib/guards.ts", "specs/packages/guards.md"]) {
    write(path);
    check(true);
    rmSync(join(cwd, path));
  }
  write("src/guards/model.ts");
  check(true);
  git("add", "src/guards/model.ts");
  check(true);
  commit();
  check(true);
  write("scaffold/specs/meta.md");
  check(true, true);
});
