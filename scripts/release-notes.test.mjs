// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generatedChanges, releaseNotes } from "./release-notes.mjs";
import { parseVersion } from "./release-version.mjs";

const repository = "sublang-ai/spex";
const changelog = `# Changelog
## [Unreleased]
- Stale unreleased text must not leak.
## [1.2.3] - 2026-11-03
### Fixed
- Curated fix in [guide](docs/release-smoke.md), [README](README.md) and [external](https://example.com/guide).
## [1.2.2]
- Older text must not leak.
[1.2.3]: https://example.com/compare
`;
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "spex-release-notes-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-b", "main");
  git("config", "user.name", "Release test");
  git("config", "user.email", "release@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("config", "tag.gpgsign", "false");
  let n = 0;
  const commit = subject => {
    writeFileSync(join(root, "source"), String(++n));
    git("add", "source"); git("commit", "-m", subject);
    return git("rev-parse", "HEAD");
  };
  return { root, git, commit };
}
const published = (tag, day) => ({ tag_name: tag, published_at: `2026-11-${day}T00:00:00Z`, draft: false });

test("release-28: beta qualifications stay with the fixes they describe", () => {
  const source = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
  const sections = source.split(/^## \[.+\].*$/m).slice(1);
  assert.ok(sections.length, "expected changelog sections");
  for (const section of sections) {
    const fixes = section.split(/^### Fixed\s*$/m)[1]?.split(/^### /m)[0] ?? "";
    assert.doesNotMatch(fixes, /^(?![-\s]).*\b\d+\.\d+\.\d+-beta\.\d+\b/m);
  }
});

test("release-28: curated notes belong only to the exact version and links use the release tag", () => {
  const release = parseVersion("1.2.3");
  const notes = releaseNotes({ changelog, release, repository, generated: "fallback must not leak" });
  assert.match(notes, /Curated fix/);
  assert.doesNotMatch(notes, /Stale|Older|fallback|^\[1\.2\.3\]:/m);
  assert.match(notes, /blob\/cli-v1\.2\.3\/docs\/release-smoke\.md/);
  assert.match(notes, /blob\/cli-v1\.2\.3\/README\.md/);
  assert.match(notes, /https:\/\/example\.com\/guide/);
  assert.match(notes, /npm install -g @sublang\/spex@1\.2\.3/);
});

test("release-28: generated ranges use the newest published ancestor in the same channel", t => {
  const { root, git, commit } = fixture(t);
  commit("base"); git("tag", "cli-v1.2.0");
  commit("first change"); git("tag", "cli-v1.2.1");
  git("branch", "divergent");
  commit("second change"); git("tag", "other-v9.0.0"); git("tag", "cli-v1.2.2");
  const head = commit("final change");
  git("checkout", "divergent"); commit("unrelated branch"); git("tag", "cli-v8.0.0"); git("checkout", "main");
  const releases = [published("cli-v1.2.0", "01"), published("cli-v1.2.1", "02"),
    published("other-v9.0.0", "03"), { ...published("cli-v1.2.2", "04"), draft: true }, published("cli-v8.0.0", "05")];
  const generated = generatedChanges(root, parseVersion("1.2.3-beta.1"), repository, releases);
  assert.doesNotMatch(generated, /- base|first change|unrelated branch/);
  assert.match(generated, /second change/);
  assert.match(generated, /final change/);
  assert.match(generated, /compare\/cli-v1\.2\.1\.\.\.cli-v1\.2\.3-beta\.1/);
  assert.match(generated, new RegExp(`Source: \\[${head}\\]`));
  const beta = releaseNotes({ changelog, release: parseVersion("1.2.3-beta.1"), repository, generated });
  assert.match(beta, /npm install -g @sublang\/spex@1\.2\.3-beta\.1/);
  assert.doesNotMatch(beta, /Curated fix|Stale|waived|This beta ran/);
  git("tag", "cli-v1.2.3-beta.1");
  const next = generatedChanges(root, parseVersion("1.2.3-beta.2"), repository, [...releases, published("cli-v1.2.3-beta.1", "06")]);
  assert.match(next, /No source commits since the previous published version/);
  assert.doesNotMatch(next, /second change|final change/);
});

test("release-28: CLI notes use their own title/version and invalid forms are refused", () => {
  const release = parseVersion("5.0.1");
  assert.equal(release.title, "Spex CLI v5.0.1");
  const body = releaseNotes({ changelog, release, repository, generated: "## Changes\n\n- CLI change.\n" });
  assert.match(body, /CLI change/);
  assert.match(body, /npm install -g @sublang\/spex@5\.0\.1/);
  assert.doesNotMatch(body, /Desktop downloads|Stale|Curated/);
  for (const version of ["01.2.3", "1.2.3-beta.0", "1.2.3-rc.1", "1.2.3+build", "app-v1.2.3"]) assert.throws(() => parseVersion(version), /Invalid release version/);
  assert.throws(() => releaseNotes({ changelog: "## [Unreleased]\n- stale", release, repository }), /need a version section or generated/);
  const crlf = changelog.replaceAll("\n", "\r\n");
  assert.match(releaseNotes({ changelog: crlf, release: parseVersion("1.2.3"), repository }), /Curated fix/);
});
test("release-28: the notes command emits first-release notes before any tag and refuses a version already used", async t => {
  const { root, git, commit } = fixture(t);
  const version = "2.0.0-beta.1";
  const tag = `cli-v${version}`;
  const remote = `${root}-remote`;
  t.after(() => rmSync(remote, { recursive: true, force: true }));
  git("init", "-q", "--bare", remote);
  git("remote", "add", "origin", remote);
  const head = commit("first release");
  const records = join(root, "releases.json");
  const out = join(root, "notes.md");
  writeFileSync(records, "[]");
  const registry = createServer((_request, response) => {
    response.writeHead(404).end();
  });
  await new Promise((resolve, reject) => registry.once("error", reject).listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => registry.close(resolve)));
  const runNotes = () => promisify(execFile)(process.execPath, [
    join(import.meta.dirname, "release-notes.mjs"), "notes", `--version=${version}`, `--repository=${repository}`,
    `--out=${out}`, `--root=${root}`, `--releases=${records}`, `--registry=http://127.0.0.1:${registry.address().port}`,
  ]);
  const { stdout } = await runNotes();
  assert.equal(readFileSync(out, "utf8"), stdout);
  assert.match(stdout, /First release on this history for this channel/);
  assert.match(stdout, /npm install -g @sublang\/spex@2\.0\.0-beta\.1/);
  writeFileSync(records, JSON.stringify([published(tag, "03")]));
  await assert.rejects(runNotes(), /Release already exists/);
  writeFileSync(records, "[]");
  // A tag on the remote that this clone has not fetched.
  git("push", "-q", "origin", `${head}:refs/tags/${tag}`);
  assert.equal(git("tag"), "");
  await assert.rejects(runNotes(), /Tag already exists/);
  rmSync(remote, { recursive: true, force: true });
  await assert.rejects(runNotes(), /ls-remote/);
});

test("stable CLI notes include changes present in a beta promoted at the same commit", t => {
  const { root, git, commit } = fixture(t);
  commit("old stable"); git("tag", "cli-v6.0.0");
  commit("change the CLI contract"); git("tag", "cli-v7.0.0-beta.1");
  const notes = generatedChanges(root, parseVersion("7.0.0"), repository,
    [published("cli-v6.0.0", "01"), published("cli-v7.0.0-beta.1", "02")]);
  assert.match(notes, /change the CLI contract/);
  assert.match(notes, /compare\/cli-v6\.0\.0\.\.\.cli-v7\.0\.0/);
});

test("release-28: generated notes omit branch names from GitHub merge summaries", t => {
  const { root, git, commit } = fixture(t);
  commit("old stable"); git("tag", "cli-v6.0.0");
  const merge = commit("Merge pull request #12 from sublang-ai/claude/example");
  const notes = generatedChanges(root, parseVersion("6.0.1"), repository, [published("cli-v6.0.0", "01")]);
  assert.match(notes, /Merge pull request #12 \(/);
  assert.ok(notes.includes(`/commit/${merge}`));
  assert.doesNotMatch(notes, /sublang-ai\/claude\/example/);
});
