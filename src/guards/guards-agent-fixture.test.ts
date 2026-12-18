// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-68, guards-69), DR-258, DR-260: what the
 * suites of an agent that brings a guard in step share. The fixture
 * project of `guards-fixture.test.ts` is committed to a Git repository
 * the suite makes with the check record a first run wrote, with a
 * comment then added to the lock's code and committed. `SPEX_AGENT`
 * names a stand-in: a Node program the suite writes outside the
 * project, which notes its words, its working folder, its standard
 * input and whether `SPEX_AGENT` is in its environment in a file beside
 * it, does what its scenario says, its own Git commands reading no
 * configuration of the machine but an empty file of the suite's, and
 * notes how it left the project. This file holds no test: it is named
 * as one so that it stays out of the published package.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLI,
  CODE,
  FAULT,
  RECORD,
  GUARD,
  TRANSLATION_A,
  TRANSLATION_B,
  block,
  commitAll,
  emptyGitConfig,
  git,
  read,
  repository,
  scratch,
  spex,
  swap,
  write,
  type Change,
  type Ran,
} from "./guards-fixture.test.js";
import { mapDigest, modelMap, recordOf, recordText, recorded } from "./guards-record-fixture.test.js";

/** A second file of the lock's code. */
export const NAMES = "src/names.mjs";
export const NAMES_CODE = `export const NAMES = ["ann", "bob", "cy"];\n`;

/** A comment added to a JavaScript file's text. */
export function commentedJs(text: string): string {
  return `${text}// A comment.\n`;
}

/** Translation b with a comment line added. */
export const COMMENTED_B = swap(TRANSLATION_B, "EXTENDS Declaration\n", "EXTENDS Declaration\n\\* A comment.\n");

/** The last two lines a run prints where an agent's command revised a
 * file, by whether it is fit to publish. */
export const FIT = "Guards were brought in step: run again on the committed revision.";
export const NOT_FIT = "Guards were brought in step, not fit to publish: do not publish the agent's commits.";

/** The second guard: `gate-2`, on the rule `gate-1` of a package of its
 * own, with the lock's binding, one translation and a kept fault. */
export const OTHER = "gate-2";
export const OTHER_SPEC_FILE = "specs/packages/gate.md";
export const OTHER_SPEC = `<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# gate: A Lock Taken Free

## Intent

This package defines what a take of a free lock gives.

## External Behavior

### gate-1

When a user takes the free lock, the lock shall be granted to that user.

## Verification

### gate-2

When \`spex verify\` checks the gate, it shall find that a free lock is granted [[gate-1](#gate-1)], reading the rule by these cases:

- permitted — a free take is granted: ann takes the free lock and gets it;
- forbidden — a free take is refused: ann takes the free lock and is refused.
`;
export const OTHER_GUARD_YAML = `format: 1
binding: lock
limits: { seconds: 60 }
cases:
  - case: a free take is granted
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
  - case: a free take is refused
    steps:
      - { event: take, params: { who: ann }, effect: { granted: false } }
`;
export const OTHER_FAULT_FILE = `guards/${OTHER}/faults/grants-twice.patch`;
export const OTHER_APPROVAL = `guards/${OTHER}/approval.json`;
export const OTHER_GUARD_FILE = `guards/${OTHER}/guard.yaml`;

/** The second guard's files. */
export const SECOND: Change = {
  [OTHER_SPEC_FILE]: OTHER_SPEC,
  [OTHER_GUARD_FILE]: OTHER_GUARD_YAML,
  [`guards/${OTHER}/translations/a.tla`]: TRANSLATION_A,
  [OTHER_FAULT_FILE]: FAULT,
};

/**
 * The fixture with `extra` made and approved, verified once, with
 * `model` then made, the second guard approved too where `extra` holds
 * it, `base` done, and all of it, the first run's check records among
 * it, committed; then a comment added to each of `files` of
 * the lock's code and committed.
 */
export async function changedSinceRecord(
  files: readonly string[] = ["src/lock.mjs"],
  extra: Change = {},
  options: { edit?: (text: string) => string; base?: (dir: string) => void; model?: Change } = {},
): Promise<string> {
  const dir = await recorded({ [NAMES]: NAMES_CODE, ...extra }, { git: false });
  // Model files changed after the first run, with the record's model
  // digest worked out again by the suite, as a run that passed on them
  // would write it (guards-75).
  if (options.model !== undefined) {
    for (const [path, text] of Object.entries(options.model)) write(dir, path, text);
    const record = recordOf(dir);
    assert.ok(record?.model !== undefined, "the first run recorded the model");
    write(dir, RECORD, recordText({ ...record, model: { ...record.model, sha256: mapDigest(modelMap(dir)) } }));
  }
  if (Object.hasOwn(extra, OTHER_SPEC_FILE)) {
    const approved = await spex(dir, ["approve", OTHER]);
    assert.equal(approved.code, 0, `the second guard is approved: ${approved.stderr}${approved.stdout}`);
  }
  options.base?.(dir);
  repository(dir);
  for (const file of files) write(dir, file, (options.edit ?? commentedJs)(read(dir, file)));
  commitAll(dir, "a change to the code");
  return dir;
}

/** How a folder stands: every file but those under `.git`, by the
 * digest of its bytes; `HEAD`; `git status --porcelain`; and what the
 * index stages. The stand-in notes the same when it is done. */
export type Standing = { files: Record<string, string>; head: string; status: string; index: string };

/** The stand-in's own code for `Standing`, the same as `standing`. */
const STANDING_JS = `
function standing() {
  const files = {};
  const walk = (folder, prefix) => {
    for (const name of readdirSync(folder).sort()) {
      if (prefix === "" && name === ".git") continue;
      const path = join(folder, name);
      if (lstatSync(path).isDirectory()) walk(path, prefix + name + "/");
      else files[prefix + name] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk(process.cwd(), "");
  const head = git(["rev-parse", "HEAD"]);
  const status = git(["status", "--porcelain"]);
  const index = git(["ls-files", "-s"]);
  return { files, head, status, index };
}
`;

/** How `dir` stands. */
export function standing(dir: string): Standing {
  const files: Record<string, string> = {};
  const walk = (folder: string, prefix: string): void => {
    for (const name of readdirSync(folder).sort()) {
      if (prefix === "" && name === ".git") continue;
      const path = join(folder, name);
      if (lstatSync(path).isDirectory()) walk(path, `${prefix}${name}/`);
      else files[`${prefix}${name}`] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk(dir, "");
  const status = git(dir, ["status", "--porcelain"]);
  return {
    files,
    head: git(dir, ["rev-parse", "HEAD"]),
    status,
    index: git(dir, ["ls-files", "-s"]),
  };
}

let made = 0;

/** A stand-in the suite wrote: the command `SPEX_AGENT` holds, and the
 * file it notes what it was given and how it left the project in. */
export type StandIn = { command: string; program: string; notes: string };

/**
 * Write a stand-in outside the project whose scenario is `body`, a
 * piece of JavaScript run at the root with `read`, `write`, `remove`
 * and `git` at hand, `git` committing with an identity of its
 * environment alone and signing nothing.
 */
export function standIn(body: string): StandIn {
  made += 1;
  const folder = join(scratch, `agent-${made}`);
  mkdirSync(folder, { recursive: true });
  const program = join(folder, "agent.mjs");
  const notes = join(folder, "notes.jsonl");
  writeFileSync(
    program,
    `import { appendFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { dirname, join } from "node:path";
const NOTES = ${JSON.stringify(notes)};
const input = readFileSync(0, "utf8");
appendFileSync(NOTES, JSON.stringify({ given: { words: process.argv.slice(1), cwd: process.cwd(), input, agent: "SPEX_AGENT" in process.env } }) + "\\n");
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: ${JSON.stringify(emptyGitConfig())},
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Stand-in",
  GIT_AUTHOR_EMAIL: "stand-in@example.invalid",
  GIT_COMMITTER_NAME: "Stand-in",
  GIT_COMMITTER_EMAIL: "stand-in@example.invalid",
};
function git(args) {
  return execFileSync("git", ["-c", "commit.gpgsign=false", ...args], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function read(path) {
  return readFileSync(path, "utf8");
}
function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
function remove(path) {
  rmSync(path, { recursive: true, force: true });
}
function commit(paths, message) {
  git(["add", "--", ...paths]);
  git(["commit", "-q", "-m", message]);
}
// Run the built spex verify on the guard, as an agent does before it
// commits, and commit \`paths\` with the check record that run leaves.
function commitWithRecord(paths, message) {
  try {
    execFileSync(process.execPath, [${JSON.stringify(CLI)}, "verify", ${JSON.stringify(GUARD)}], { stdio: "ignore" });
  } catch {
    // A guard that does not pass exits 1: the record is written all the same.
  }
  commit([...paths, ${JSON.stringify(RECORD)}], message);
}
${STANDING_JS}
${body}
appendFileSync(NOTES, JSON.stringify({ left: standing() }) + "\\n");
`,
  );
  return { command: `node ${program}`, program, notes };
}

/** What the stand-in noted: each time it was given its words, working
 * folder and input, and how it left the project where it ended. */
export function notes(agent: StandIn): { given: { words: string[]; cwd: string; input: string; agent: boolean }[]; left: Standing[] } {
  if (!existsSync(agent.notes)) return { given: [], left: [] };
  const lines = readFileSync(agent.notes, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as { given?: { words: string[]; cwd: string; input: string; agent: boolean }; left?: Standing });
  return {
    given: lines.flatMap((line) => (line.given === undefined ? [] : [line.given])),
    left: lines.flatMap((line) => (line.left === undefined ? [] : [line.left])),
  };
}

/** The text the stand-in reads on its standard input (guards-64). */
export const PROMPT = [
  `Bring the guard ${GUARD} in step with the code its rule lock-3 depends on.`,
  "That code has changed since the guard last passed.",
  "Follow the guard skill's step for bringing a guard in step.",
  "Commit what you revise, with the check record `spex verify` leaves.",
  "",
].join("\n");

/** A folder's standing without the guards' check records, the one
 * file `spex verify` writes (guards-28): its files but those, and the
 * lines of `git status --porcelain` but theirs. */
function withoutRecords(at: Standing): Standing {
  const record = /^guards\/[^/]+\/checked\.json$/;
  const files = Object.fromEntries(Object.entries(at.files).filter(([path]) => !record.test(path)));
  const status = at.status
    .split("\n")
    .filter((line) => !record.test(line.slice(3)))
    .join("\n");
  return { ...at, files, status };
}

/**
 * Run `spex verify --revise` with `args` in `dir`, `SPEX_AGENT` naming
 * the stand-in, and check that Spex itself changed nothing but the check
 * records: the project's files, `HEAD`, `git status --porcelain` and the
 * index are after the run as the stand-in left them, or, where it noted
 * nothing at its end, as they were before the run (guards-64,
 * guards-65).
 */
export async function withAgent(
  dir: string,
  args: string[],
  agent: StandIn | string,
  env: Record<string, string | null> = {},
): Promise<Ran & { lines: string[]; after: string[] }> {
  const before = standing(dir);
  const command = typeof agent === "string" ? agent : agent.command;
  const ran = await spex(dir, ["verify", "--revise", ...args], { env: { SPEX_AGENT: command, ...env } });
  const left = typeof agent === "string" ? [] : notes(agent).left;
  const expected = left.length === 0 ? before : left[left.length - 1];
  const now = withoutRecords(standing(dir));
  const was = withoutRecords(expected);
  assert.deepEqual(now.files, was.files, "the project's files are as the stand-in left them, but the check records");
  assert.equal(now.head, expected.head, "and HEAD");
  assert.equal(now.status, was.status, "and git status --porcelain");
  assert.equal(now.index, expected.index, "and the index");
  const lines = ran.stdout.split("\n");
  const count = lines.findIndex((line) => / of \d+ guards pass\.$/.test(line));
  assert.ok(count >= 0, ran.stdout);
  return { ...ran, lines: block(ran.stdout), after: lines.slice(count + 1).filter((line) => line !== "") };
}

export { CODE };
