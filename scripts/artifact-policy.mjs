// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const sessionField = /^(?:claude|codex|copilot|agent|ai)[ -]session(?:[ -]id)?[*_`]*\s*:/i;
const sessionLink = /(?:https?:\/\/(?:[^/?#@\s]+@)?(?:[a-z0-9-]+\.)*(?:(?:claude\.(?:ai|com)(?::\d+)?\/(?:code|chat|share))|(?:(?:chatgpt\.com|chat\.openai\.com)(?::\d+)?\/(?:codex|c|share)))|codex:\/\/threads)\/[^\s/?#<>()[\]"`]/i;
const aiName = /^(?:(?:Anthropic(?:'s)?\s+)?Claude\b|ChatGPT\b|OpenAI\b|Codex\b|GPT[ -]|(?:GitHub\s+)?Copilot\b|(?:Google\s+)?Gemini\b|Cursor\b|Devin\b|Cligent\b|Paperclip\b|AI(?:\b|[-_]))/i;
const claudeProduct = /^Claude(?:[ -](?:Code|Fable|Opus|Haiku|Sonnet|\d)\b|\s*(?=<|$))/i;
const generated = /^(?:generated|written|created|authored|co[- ]?authored|reviewed|made)[\s_-]*(?:with|by|using)(?:[*_`]*\s*:|(?=[\s*_`[]))[\s*_`[]*/i;
const creditLabel = /^co-authored-by[*_`]*\s*:\s*/i;
const aiAddress = /(?:\bcligent@sublang\.ai\b|\bnoreply@(?:anthropic\.com|paperclip\.ing)\b|\b(?:claude|copilot|codex|cursor)(?:\[bot\])?@users\.noreply\.github\.com\b)/i;
const roleFooter = /^(?:credits?(?:\s+to|:)\s+(?:coder|reviewer|maintainer)\b\s*:?|(?:coder|reviewer|maintainer)[*_`]*\s*:)[\s*_`[]*(?:<|&lt;)?/i;
const namedCredit = /^Co-authored-by: ([A-Za-z][A-Za-z0-9._-]*(?: [A-Za-z0-9._-]+)*)(?:\[[A-Za-z0-9]+\])? \((?:coder|reviewer|maintainer)\) <cligent@sublang\.ai>$/;
const placeholderAlias = /^(?:default|inherit|unknown|auto)\d*(?:[._-][a-z0-9]+)*\.?$/i;
const placeholder = /(?:^|[ ._-])(?:default|inherit|unknown|auto)(?=$|[0-9 ._-])/i;
const genericGpt6 = /^(?:openai[ ._-]+)?gpt[ ._-]*6[ ._-]*$/i;
const sha = /^[a-f0-9]{40}$/;

function lines(text) {
  return text.split(/\r?\n/);
}

function unwrap(line) {
  return line.trim()
    .replace(/^(?:<!--\s*)?(?:(?:[-*+>]+|#{1,6})\s+)*/u, "")
    .replace(/^(?:<(?:sub|sup|small|em|strong|p)>\s*)*(?:[🤖✨]\uFE0F?\s*)?[*_`[]*/iu, "");
}

function namedAgent(name) {
  const humanName = /^(?:Claude|Devin)\s+(?!AI\b)[\p{L}'-]+(?:\s+[\p{L}'-]+)*(?=\s+(?:<|&lt;)|\.?$)/iu;
  return aiName.test(name) && (!humanName.test(name) || claudeProduct.test(name));
}

function placeholderCredit(author) {
  const name = author.split(/\s*(?=<|&lt;)/i, 1)[0].trim().replace(/(?:[*_`>]|&gt;)+$/i, "").trimEnd();
  return placeholderAlias.test(name);
}

function aiCredit(line) {
  const label = creditLabel.exec(unwrap(line));
  if (!label) return false;
  const author = label.input.slice(label[0].length).replace(/^[*_`[]*/, "");
  return aiAddress.test(author) || /\((?:coder|reviewer|maintainer)\)/i.test(author) ||
    placeholderCredit(author) || namedAgent(author);
}

function textViolations(text, allowCredit, allowFooter = false) {
  const errors = [];
  for (const [index, line] of lines(text).entries()) {
    const mark = (reason) => errors.push(`line ${index + 1} has ${reason}`);
    const content = unwrap(line);
    const attribution = creditLabel.test(content) ? null : generated.exec(content);
    const roleCredit = roleFooter.exec(content);
    if (sessionField.test(content) || (allowCredit && /(?<![a-z0-9])claude-session(?![a-z0-9])/i.test(line))) mark("agent session metadata");
    if (sessionLink.test(line)) mark("an agent session link");
    const creditedAgent = (prefix) => prefix && namedAgent(content.slice(prefix[0].length));
    const placeholderRole = roleCredit && placeholderCredit(content.slice(roleCredit[0].length));
    if (!allowFooter && (creditedAgent(attribution) || creditedAgent(roleCredit) || placeholderRole)) mark("an AI attribution footer");
    if (!allowCredit && aiCredit(line)) mark("an AI co-author credit");
  }
  return errors;
}

function trailerViolations(message) {
  const errors = [];
  const originalLines = lines(message);
  const messageLines = originalLines.slice(0, originalLines.findLastIndex((line) => /\S/.test(line)) + 1);
  const credits = messageLines.flatMap((line, index) => aiCredit(line) ? [{ line, index }] : []);
  if (credits.length > 0) {
    const lastBlank = messageLines.findLastIndex((line) => /^\s*$/.test(line));
    const parsed = lines(execFileSync("git", ["-c", "trailer.separators=:", "interpret-trailers", "--only-input", "--only-trailers", "--no-unfold"], {
      input: message, encoding: "utf8",
    }).trimEnd());
    const contiguous = lastBlank >= 0 && parsed.length === messageLines.length - lastBlank - 1;
    for (const { line, index } of credits) {
      const model = namedCredit.exec(line)?.[1];
      if (!model || !/\d/.test(model) || placeholder.test(model)) {
        errors.push(`line ${index + 1} must credit the actual versioned model, role and cligent address`);
      } else if (genericGpt6.test(model)) {
        errors.push(`line ${index + 1} must name the specific GPT-6 model, for example GPT-6.3 Astra`);
      } else if (!contiguous || index <= lastBlank || !parsed.includes(line) || /^[\t ]/.test(messageLines[index + 1] ?? "")) {
        errors.push(`line ${index + 1} must be a single-line AI credit in Git's final trailer block`);
      }
    }
  }
  return errors;
}

function messageViolations(message) {
  return [...textViolations(message, true), ...trailerViolations(message)];
}

function checkMessageFile(path, cleanup) {
  if (cleanup !== undefined && cleanup !== "--strip-comments") {
    throw new Error("Use commit-message <file> [--strip-comments]");
  }
  const raw = readFileSync(path, "utf8");
  const message = cleanup
    ? execFileSync("git", ["stripspace", "--strip-comments"], { input: raw, encoding: "utf8" })
    : raw;
  return prefixed("Commit message", messageViolations(message));
}

function checkCommitRange(base, head) {
  if (!base || !head) throw new Error("Use commit-range <base> <head>");
  const git = (args) => execFileSync("git", args, {
    encoding: "utf8", maxBuffer: 32 * 1024 * 1024, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" },
  });
  if (git(["rev-parse", "--is-shallow-repository"]).trim() !== "false") {
    throw new Error("Commit range check requires complete Git history");
  }
  const resolve = (revision) => git(["rev-parse", "--verify", "--end-of-options", `${revision}^{commit}`]).trim();
  const revisions = git(["rev-list", `${resolve(base)}..${resolve(head)}`, "--"]).trim();
  if (!revisions) return [];
  return lines(revisions).flatMap((revision) => {
    const message = git(["show", "--no-patch", "--no-notes", "--no-show-signature", "--format=%B", revision, "--"]);
    return prefixed(`Commit ${revision}`, messageViolations(message));
  });
}

function commitViolations(commit, requireSignature = false) {
  const message = commit.commit?.message;
  if (!sha.test(commit.sha) || typeof message !== "string") throw new Error("GitHub returned an incomplete commit record");
  const errors = messageViolations(message);
  const verification = commit.commit.verification;
  if (requireSignature && verification?.verified !== true) errors.push(`GitHub did not verify its signature (${verification?.reason ?? "verification unavailable"})`);
  return prefixed(`Commit ${commit.sha}`, errors);
}

function api(path, args = []) {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? "")) throw new Error("GITHUB_REPOSITORY must name the GitHub repository");
  return JSON.parse(execFileSync("gh", ["api", `repos/${repository}/${path}`, ...args], {
    encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"],
  }));
}

function prefixed(label, errors) {
  return errors.map((error) => `${label}: ${error}`);
}

function pullRequestText(label, title, body) {
  if (typeof title !== "string" || (body !== null && typeof body !== "string")) {
    throw new Error("GitHub returned incomplete pull-request text");
  }
  return [
    ...prefixed(`${label} title`, textViolations(title, false)),
    // A description enters no commit or release; agent tools add footers to it (DR-145).
    ...prefixed(`${label} description`, textViolations(body ?? "", false, true)),
  ];
}

function openPullRequestsAt(expectedHead, baseRef) {
  const matches = [];
  for (let page = 1; ; page++) {
    const prs = api(`pulls?state=open&base=${encodeURIComponent(baseRef)}&per_page=100&page=${page}`);
    if (!Array.isArray(prs)) throw new Error("GitHub returned an incomplete open pull-request list");
    matches.push(...prs.filter((pr) => pr.head?.sha === expectedHead));
    if (prs.length < 100) return matches;
  }
}

function checkPullRequestCommits(base, head, requireSignature) {
  const errors = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const { commits, total_commits: total } = api(`compare/${base}...${head}?per_page=100&page=${page}`);
    if (!Array.isArray(commits) || !Number.isSafeInteger(total) || total < 0 || (seen.size < total && commits.length === 0)) {
      throw new Error("GitHub returned an incomplete pull-request commit range");
    }
    for (const commit of commits) {
      if (seen.has(commit.sha)) throw new Error("GitHub returned repeated commits in the pull-request range");
      seen.add(commit.sha);
      errors.push(...commitViolations(commit, requireSignature));
    }
    if (seen.size < total) continue;
    if (seen.size !== total || (total > 0 && !seen.has(head))) throw new Error("GitHub returned an incomplete pull-request commit range");
    return errors;
  }
}

function checkPullRequestStatus(event, sharedHead) {
  const { number, repository, pull_request: pr } = event;
  const defaultBranch = repository?.default_branch;
  if (!Number.isSafeInteger(number) || number < 1 || !sha.test(pr?.head?.sha) || !pr.base?.ref || !defaultBranch || typeof repository.private !== "boolean") {
    throw new Error("Missing pull-request identity in GitHub event");
  }
  const checkShared = sharedHead !== undefined || pr.base.ref === defaultBranch;
  let head = sharedHead ?? pr.head.sha;
  if (!sha.test(head)) throw new Error("Missing or invalid pull-request head SHA");
  const context = checkShared ? "artifact-policy" : `artifact-policy/pr-${number}`;
  const { GITHUB_RUN_ID: run, GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repo } = process.env;
  const details = run && server ? ["-f", `target_url=${server}/${repo}/actions/runs/${run}`] : [];
  const post = (state) => api(`statuses/${head}`, ["-f", `state=${state}`, "-f", `context=${context}`, ...details]);
  let errors;
  try {
    let prs;
    if (checkShared) {
      prs = openPullRequestsAt(head, defaultBranch);
    } else {
      const current = api(`pulls/${number}`);
      if (!["open", "closed"].includes(current.state) || !sha.test(current.head?.sha) || !current.base?.ref) {
        throw new Error("GitHub returned incomplete pull-request data");
      }
      if (current.state === "closed" || current.base.ref === defaultBranch) return [];
      prs = [current];
      head = current.head.sha;
    }
    if (!prs.length) return [];
    post("pending");
    const bases = new Set();
    errors = prs.flatMap((current) => {
      if (!sha.test(current.base?.sha) || !Number.isSafeInteger(current.number)) {
        throw new Error("GitHub returned incomplete pull-request data");
      }
      bases.add(current.base.sha);
      return pullRequestText(`PR #${current.number}`, current.title, current.body);
    });
    for (const base of bases) errors.push(...checkPullRequestCommits(base, head, repository.private === true));
  } catch (error) {
    post("error");
    throw error;
  }
  post(errors.length ? "failure" : "success");
  return errors;
}

function checkPublishedRelease(id) {
  if (!/^[1-9]\d*$/.test(id ?? "")) throw new Error("Missing or invalid GitHub release ID");
  const { name, body, draft } = api(`releases/${id}`);
  if (draft === true) return [];
  if (draft !== false || (name !== null && typeof name !== "string") || (body !== null && typeof body !== "string")) {
    throw new Error("GitHub returned incomplete release data");
  }
  return [
    ...prefixed(`Release ${id} title`, textViolations(name ?? "", false)),
    ...prefixed(`Release ${id} notes`, textViolations(body ?? "", false)),
  ];
}

function checkSourceCommit(revision) {
  if (!sha.test(revision)) throw new Error("Missing or invalid source commit SHA");
  const commit = api(`commits/${revision}`);
  if (commit.sha !== revision) throw new Error("GitHub returned a different source commit");
  return commitViolations(commit, true);
}

function checkReleaseFile(revision, path) {
  if (!path) throw new Error("Use release-file <source commit SHA> <notes file>");
  const notes = readFileSync(path, "utf8");
  return [...checkSourceCommit(revision), ...prefixed("Prepared release notes", textViolations(notes, false))];
}

try {
  const [command, revision, path] = process.argv.slice(2);
  let errors;
  if (command === "release-file") errors = checkReleaseFile(revision, path);
  else if (command === "release") errors = checkPublishedRelease(revision);
  else if (command === "commit") errors = checkSourceCommit(revision);
  else if (command === "commit-range") errors = checkCommitRange(revision, path);
  else if (command === "commit-message" && revision) errors = checkMessageFile(revision, path);
  else if (command === "pr-text") {
    const { headRefOid, title, body } = JSON.parse(readFileSync(0, "utf8"));
    if (!sha.test(revision) || headRefOid !== revision) throw new Error("The pull-request head moved; check the current pull request");
    errors = pullRequestText("Current PR", title, body);
  } else if (command === "pr-status" || command === "release-event") {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    errors = command === "pr-status" ? checkPullRequestStatus(event, revision) : checkPublishedRelease(event.release?.id);
  } else throw new Error("Use commit-message <file> [--strip-comments], commit-range <base> <head>, commit <sha>, pr-status [shared head SHA], pr-text <head SHA>, release-event, release <id> or release-file <source commit SHA> <notes file>");
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`Artifact policy could not run: ${error.message}`);
  process.exitCode = 2;
}
