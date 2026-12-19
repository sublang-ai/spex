// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const base = "a".repeat(40);
const head = "b".repeat(40);
const other = "c".repeat(40);
const credit = "Co-authored-by: GPT-6.2 Sol (coder) <cligent@sublang.ai>";
const footer = "🤖 Generated with [Claude Code](https://claude.com/claude-code)";
const pr = { number: 42, base: { sha: base, ref: "main" }, head: { sha: head }, title: "Improve Claude support", body: null };
const commit = (message, verification = { verified: true }, sha = head) => ({ sha, commit: { message, verification } });
const comparison = (page) => `compare/${base}...${head}?per_page=100&page=${page}`;
const open = (page) => `pulls?state=open&base=main&per_page=100&page=${page}`;

const prEvent = { number: 42, action: "edited", repository: { default_branch: "main", private: false }, pull_request: { base: { ref: "main" }, head: { sha: head } } };

function fixture(t, event = prEvent) {
  const dir = mkdtempSync(join(tmpdir(), "spex-artifact-policy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const eventPath = join(dir, "event.json");
  const recordsPath = join(dir, "records.json");
  const statusPath = join(dir, "statuses.txt");
  const notesPath = join(dir, "notes.md");
  writeFileSync(eventPath, JSON.stringify(event));
  writeFileSync(join(dir, "gh"), String.raw`#!/usr/bin/env node
const fs = require("node:fs");
const records = JSON.parse(fs.readFileSync(process.env.RECORDS, "utf8"));
const endpoint = process.argv[3];
const prefix = "repos/sublang-ai/spex/";
const request = endpoint?.startsWith(prefix) ? endpoint.slice(prefix.length) : "";
if (request.startsWith("statuses/") && process.argv[2] === "api") {
  fs.appendFileSync(process.env.STATUSES, [request, ...process.argv.slice(4)].join(" ") + "\n");
  process.stdout.write("{}");
  process.exit(0);
}
if (!Object.hasOwn(records, request) || process.argv[2] !== "api") process.exit(1);
process.stdout.write(JSON.stringify(records[request]));
`, { mode: 0o755 });
  return (command, records, notes = "## Fixed\n\n- Work with the Claude Code adapter.\n", commandArgs) => {
    writeFileSync(recordsPath, JSON.stringify(records));
    writeFileSync(notesPath, notes);
    writeFileSync(statusPath, "");
    const args = command === "commit-message" ? [notesPath, ...(commandArgs ?? [])] : commandArgs ?? {
      "commit": [head],
      "release": ["123"],
      "release-file": [head, notesPath],
    }[command] ?? [];
    const result = spawnSync(process.execPath, [join(import.meta.dirname, "artifact-policy.mjs"), command, ...args], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, GITHUB_EVENT_PATH: eventPath, GITHUB_REPOSITORY: "sublang-ai/spex", PATH: `${dir}:${process.env.PATH}`, RECORDS: recordsPath, STATUSES: statusPath },
    });
    return { ...result, statuses: readFileSync(statusPath, "utf8") };
  };
}

test("git-9, release-59: artifact policy checks current PR text and credits through the last commit page", t => {
  const run = fixture(t);
  const records = {
    [open(1)]: [{ ...pr, body: "Describe `Co-authored-by` handling. Links to [Claude Code](https://claude.ai/code) work.\nReviewer: Use the default mode for first-run setup." }],
    [comparison(1)]: { commits: [commit("chore: prepare the range", { verified: true }, other)], total_commits: 2 },
    [comparison(2)]: { commits: [commit(`feat: support Claude Code\n\n${credit}\nCo-authored-by: Claude Shannon <human@example.org>`)], total_commits: 2 },
  };
  const accepted = run("pr-status", records);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.statuses, new RegExp(`statuses/${head} -f state=success -f context=artifact-policy`));
  records[open(1)][0].body = `${footer}\nCredit to Coder &lt;claude-code-opus-5-5 medium&gt; and Reviewer &lt;gpt-sol-6 high&gt;.\nCo-authored-by: GPT-6.2 Sol (coder) &lt;cligent@sublang.ai&gt;\n**Claude-Session**: opaque`;
  records[comparison(2)].commits[0] = commit("feat: add the check\n\nReviewer: GPT-6.1 Sol", { verified: false, reason: "unsigned" });
  const rejected = run("pr-status", records);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /PR #42 description: line 1 has an AI attribution footer/);
  assert.match(rejected.stderr, /PR #42 description: line 2 has an AI attribution footer/);
  assert.match(rejected.stderr, /PR #42 description: line 3 has an AI co-author credit/);
  assert.match(rejected.stderr, /PR #42 description: line 4 has agent session metadata/);
  assert.match(rejected.stderr, new RegExp(`${head}.*AI attribution footer`));
  assert.doesNotMatch(rejected.stderr, /unsigned/);
  assert.match(rejected.statuses, new RegExp(`statuses/${head} -f state=failure -f context=artifact-policy`));
  delete records[comparison(2)];
  assert.equal(run("pr-status", records).status, 2, "a missing page cannot authorize a merge");
  records[open(1)][0].head = { sha: other };
  const absent = run("pr-status", records);
  assert.equal(absent.status, 0, absent.stderr);
  assert.equal(absent.statuses, "");
});

test("release-59: a clean PR cannot publish a green status for a shared head with another failing PR", t => {
  const run = fixture(t);
  const differentHeads = Array.from({ length: 99 }, (_, index) => ({ ...pr, number: 100 + index, head: { sha: other }, body: footer }));
  const records = {
    [open(1)]: [pr, ...differentHeads],
    [open(2)]: [{ ...pr, number: 43, body: "**Reviewer**: GPT-6.1 Sol" }],
    [comparison(1)]: { commits: [commit("fix: validate shared heads")], total_commits: 1 },
  };
  const blocked = run("pr-status", records);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /PR #43 description: line 1 has an AI attribution footer/);
  assert.match(blocked.statuses, new RegExp(`statuses/${head} -f state=failure -f context=artifact-policy`));
  assert.doesNotMatch(blocked.stderr, /PR #42|PR #1\d\d/);
  records[open(2)][0].body = "Supports the reviewer setting.\nReviewer: Devin Townsend";
  assert.equal(run("pr-status", records).status, 0);
});

test("release-59: refresh the old shared head after the event PR moves, closes or retargets", t => {
  const oldRecords = {
    [open(1)]: [{ ...pr, number: 43, body: "Made with [Cursor](https://cursor.com)" }],
    [comparison(1)]: { commits: [commit("fix: refresh the sibling policy")], total_commits: 1 },
  };
  const moved = { ...prEvent.pull_request, head: { sha: other } };
  for (const event of [
    prEvent,
    { ...prEvent, action: "synchronize", before: head, pull_request: moved },
    { ...prEvent, action: "closed" },
    { ...prEvent, changes: { base: { ref: { from: "main" } } }, pull_request: { ...prEvent.pull_request, base: { ref: "maintenance" } } },
  ]) {
    const run = fixture(t, event);
    const failed = run("pr-status", oldRecords, "", [head]);
    assert.equal(failed.status, 1, failed.stderr);
    assert.match(failed.stderr, /PR #43 description: line 1 has an AI attribution footer/);
    assert.match(failed.statuses, new RegExp(`statuses/${head} -f state=failure -f context=artifact-policy`));
    const clean = run("pr-status", { ...oldRecords, [open(1)]: [{ ...pr, number: 43 }] }, "", [head]);
    assert.equal(clean.status, 0, clean.stderr);
    assert.match(clean.statuses, new RegExp(`statuses/${head} -f state=success -f context=artifact-policy`));
  }
  const movedRun = fixture(t, { ...prEvent, action: "synchronize", before: head, pull_request: moved });
  const updated = movedRun("pr-status", {
    ...oldRecords,
    [open(1)]: [...oldRecords[open(1)], { ...pr, head: { sha: other }, title: "Reviewer: default" }],
    [`compare/${base}...${other}?per_page=100&page=1`]: { commits: [commit("fix: move the PR", undefined, other)], total_commits: 1 },
  }, "", [other]);
  assert.equal(updated.status, 1, updated.stderr);
  assert.match(updated.stderr, /PR #42 title: line 1 has an AI attribution footer/);
  assert.doesNotMatch(updated.stderr, /PR #43/);
  assert.match(updated.statuses, new RegExp(`statuses/${other} -f state=failure -f context=artifact-policy`));
});

test("release-59: a private repository requires GitHub verification of every introduced commit", t => {
  const run = fixture(t, { ...prEvent, repository: { ...prEvent.repository, private: true } });
  const records = {
    [open(1)]: [pr],
    [comparison(1)]: { commits: [commit("fix: check the signature", { verified: false, reason: "unsigned" }, other)], total_commits: 2 },
    [comparison(2)]: { commits: [commit("fix: retain the branch head")], total_commits: 2 },
  };
  const rejected = run("pr-status", records);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, new RegExp(`Commit ${other}: GitHub did not verify its signature \\(unsigned\\)`));
  assert.match(rejected.statuses, /state=failure -f context=artifact-policy/);
  records[comparison(1)].commits[0].commit.verification.verified = true;
  assert.equal(run("pr-status", records).status, 0);
});

test("release-59: a maintenance pull request receives its own status context", t => {
  const maintenance = "stable-maintenance";
  const run = fixture(t, { ...prEvent, pull_request: { ...prEvent.pull_request, base: { ref: maintenance } } });
  const accepted = run("pr-status", {
    "pulls/42": { ...pr, state: "open", base: { ...pr.base, ref: maintenance } },
    [comparison(1)]: { commits: [commit("fix: update the maintainer guide", null)], total_commits: 1 },
  });
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.statuses, new RegExp(`statuses/${head} -f state=success -f context=artifact-policy/pr-42`));
});

test("git-9, release-59: the prepared notes and release source both need to pass", t => {
  const run = fixture(t);
  const records = (source) => ({ [`commits/${head}`]: source });
  assert.equal(run("release-file", records(commit(`chore: prepare the release\n\n${credit}`))).status, 0);
  for (const [message, error] of [
    [`fix: trail the credit\n\n${credit}\n${credit.replace("GPT-6.2 Sol", "GPT-6")}`, /specific GPT-6 model/],
    [`fix: trail the credit\n\n${credit.replace("GPT-6.2 Sol", "default")}`, /actual versioned model/],
    [`fix: trail the credit\n\n${credit.replace("GPT-6.2 Sol", "default-6")}`, /actual versioned model/],
    [`fix: trail the credit\n\n${credit.replace("GPT-6.2 Sol", "default6")}`, /actual versioned model/],
    ["fix: trail the credit\n\nCo-authored-by: coder <cligent@sublang.ai>", /actual versioned model/],
    [`fix: trail the credit\n\n${credit} \n`, /actual versioned model/],
    [`fix: trail the credit\n\n${credit}\n\nA closing paragraph`, /Git's final trailer block/],
    [`fix: trail the credit\n\n${credit}\nA closing line\nCo-authored-by: Claude Shannon <human@example.org>`, /Git's final trailer block/],
    [`fix: trail the credit\n\n${credit}\n continued`, /Git's final trailer block/],
    ["fix: track the session\n\nClaude-Session: opaque", /agent session metadata/],
    ["fix: track the session\n\nSee https://claude.ai/code/session_example", /agent session link/],
    ["fix: report attribution\n\nCredit to reviewer GPT-6.1 Sol.", /AI attribution footer/],
    ["fix: report attribution\n\n**Generated with:** Claude Code", /AI attribution footer/],
    ["fix: report attribution\n\n**Reviewer**: GPT-6.1 Sol", /AI attribution footer/],
    ["fix: report attribution\n\n<sub>Generated by Cursor</sub>", /AI attribution footer/],
    ["fix: report attribution\n\nMade-with: Cursor", /AI attribution footer/],
    ["fix: report attribution\n\nCo-authored-by: Paperclip <noreply@paperclip.ing>", /actual versioned model/],
    [`fix: report attribution\n\n${footer}`, /AI attribution footer/],
  ]) {
    const rejected = run("release-file", records(commit(message)));
    assert.equal(rejected.status, 1, rejected.stderr);
    assert.match(rejected.stderr, error);
  }
  assert.match(run("release-file", records(commit("fix: verify the source", null))).stderr, /verification unavailable/);
  assert.match(run("commit", records(commit("fix: verify the source", { verified: false, reason: "unsigned" }))).stderr, /unsigned/);
  assert.equal(run("commit", records(commit("fix: verify the source"))).status, 0);
  assert.equal(run("commit", records(commit("fix: check the exact revision", { verified: true }, other))).status, 2);
  const badNotes = run("release-file", records(commit("chore: prepare the release")), `## Fixed\n\n${footer}`);
  assert.equal(badNotes.status, 1, badNotes.stderr);
  assert.match(badNotes.stderr, /Prepared release notes: line 3/);
});

test("git-11: the local message command checks retained message text", t => {
  const run = fixture(t);
  const body = `fix: credit the contributors\n\nReviewer: Use the default mode for first-run setup.\n\n${credit}\nCo-authored-by: Devin Townsend <devin@example.org>\n`;
  const accepted = run("commit-message", {}, body);
  assert.equal(accepted.status, 0, accepted.stderr);
  for (const model of ["GPT-6.3 Astra", "gpt-6.1-sol", "GPT-6.2 Sol[high]", "GPT-60"]) {
    const result = run("commit-message", {}, body.replace("GPT-6.2 Sol", model));
    assert.equal(result.status, 0, result.stderr);
  }
  const template = body + "# End of body\n";
  const retained = run("commit-message", {}, template);
  assert.equal(retained.status, 1, retained.stderr);
  assert.match(retained.stderr, /Git's final trailer block/);
  const stripped = run("commit-message", {}, template, ["--strip-comments"]);
  assert.equal(stripped.status, 0, stripped.stderr);
  for (const invalid of [
    "<sub>Generated by Cursor</sub>",
    "MadeWith:Cursor",
    "# Claude-Session: kept by Git",
    "_Claude-Session_: kept by Git",
    "See _Claude-Session_ for the retained session.",
    "Reviewer: _default_",
    ...["GPT-6", "gPt 6", "GPT6", "GPT_6[high]", "OpenAI GPT-6"].map(model => credit.replace("GPT-6.2 Sol", model)),
    credit.replace("GPT-6.2 Sol", "default6"),
    "Co-authored-by: default-6 <human@example.org>",
  ]) {
    const rejected = run("commit-message", {}, `fix: credit the contributors\n\n${invalid}\n`);
    assert.equal(rejected.status, 1, rejected.stderr);
    assert.match(rejected.stderr, /Commit message: line 3/);
  }
});

test("git-13: the offline range validates stored messages from the editor, -m, -F and a merge", t => {
  const dir = mkdtempSync(join(tmpdir(), "spex-artifact-history-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", [
    "-c", "user.name=Tester", "-c", "user.email=test@example.org", "-c", "commit.gpgsign=false",
    "-c", "core.hooksPath=/dev/null", "-c", "core.editor=node editor.cjs", "-c", "core.commentChar=#", ...args,
  ], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_EDITOR: "node editor.cjs" } }).trim();
  const run = (base, head) => spawnSync(process.execPath, [
    join(import.meta.dirname, "artifact-policy.mjs"), "commit-range", base, head,
  ], { cwd: dir, encoding: "utf8" });
  const edited = `fix: save the edited message\n\n# Claude-Session: removed by Git\n\n${credit}\n`;
  writeFileSync(join(dir, "editor.cjs"), `require("node:fs").writeFileSync(process.argv[2], ${JSON.stringify(edited)});\n`);
  git("init", "--initial-branch=main");
  git("commit", "--allow-empty", "-m", "chore: create the baseline\n\nMade-with: Cursor");
  const baseline = git("rev-parse", "HEAD");
  git("commit", "--allow-empty");
  const editedHead = git("rev-parse", "HEAD");
  assert.doesNotMatch(git("show", "-s", "--format=%B"), /Claude-Session/);
  const empty = run("main", "HEAD");
  assert.equal(empty.status, 0, empty.stderr);
  const editorRange = run(baseline, editedHead);
  assert.equal(editorRange.status, 0, editorRange.stderr);
  git("switch", "-c", "topic");
  git("commit", "--allow-empty", "-m", "fix: save the command message\n\n# Claude-Session: kept by Git");
  const flagMessage = git("rev-parse", "HEAD");
  writeFileSync(join(dir, "message.txt"), "fix: save the file message\n\n# Claude-Session: kept from file\n");
  git("commit", "--allow-empty", "-F", "message.txt");
  const fileMessage = git("rev-parse", "HEAD");
  git("commit", "--allow-empty", "-m", `fix: save the trailing comment\n\n${credit}\n# End of body`);
  const trailingComment = git("rev-parse", "HEAD");
  git("switch", "main");
  git("merge", "--no-ff", "-m", "fix: merge the topic\n\nMade-with: Cursor", "topic");
  const merge = git("rev-parse", "HEAD");
  const stored = run(baseline, "main");
  assert.equal(stored.status, 1, stored.stderr);
  assert.match(stored.stderr, new RegExp(`Commit ${flagMessage}: .*agent session metadata`));
  assert.match(stored.stderr, new RegExp(`Commit ${fileMessage}: .*agent session metadata`));
  assert.match(stored.stderr, new RegExp(`Commit ${trailingComment}: .*Git's final trailer block`));
  assert.match(stored.stderr, new RegExp(`Commit ${merge}: .*AI attribution footer`));
  assert.doesNotMatch(stored.stderr, new RegExp(`${baseline}|${editedHead}`));
  assert.equal(run("--not", "HEAD").status, 2);
  git("clone", "--depth=1", "file://" + dir, "shallow");
  const shallow = spawnSync(process.execPath, [
    join(import.meta.dirname, "artifact-policy.mjs"), "commit-range", "HEAD", "HEAD",
  ], { cwd: join(dir, "shallow"), encoding: "utf8" });
  assert.equal(shallow.status, 2, shallow.stderr);
  assert.match(shallow.stderr, /requires complete Git history/);
});

test("release-59: release audit reads the current published text after GitHub edits", t => {
  const run = fixture(t, { action: "edited", release: { id: 123, body: "Prior notes" } });
  const records = (body, draft = false) => ({ "releases/123": { name: "Spex CLI v7.0.0", body, draft } });
  assert.equal(run("release-event", records("- Work with [Claude Code](https://claude.ai/code).\n- `AI-Session` is a label.")).status, 0);
  assert.equal(run("release-event", records(footer, true)).status, 0);
  assert.equal(run("release-event", records("Reviewer: Use the default mode for first-run setup.")).status, 0);
  const session = run("release-event", records("_Claude-Session_: opaque"));
  assert.equal(session.status, 1, session.stderr);
  assert.match(session.stderr, /Release 123 notes: line 1 has agent session metadata/);
  const rejected = run("release-event", records("_Generated by [Claude Code](https://claude.ai/code)_"));
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /Release 123 notes: line 1 has an AI attribution footer/);
  const dispatched = run("release", records("Made with [Cursor](https://cursor.com)"));
  assert.equal(dispatched.status, 1, dispatched.stderr);
  assert.match(dispatched.stderr, /Release 123 notes: line 1 has an AI attribution footer/);
});
