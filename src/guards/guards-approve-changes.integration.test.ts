// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-87), DR-258: `spex approve` with a last
 * approval record prints what changed since it, each item's earlier
 * wording taken from the Git history the project already holds and
 * marked against the current one. Each scenario starts from a fresh
 * copy of the fixture project of `guards-fixture.test.ts`, made a Git
 * repository whose one commit holds the record `spex approve` first
 * wrote.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  APPROVAL,
  GETS,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  NEXT,
  SPEC,
  SPEC_FILE,
  STATEMENT,
  WAITS,
  commitAll,
  git,
  project,
  read,
  repository,
  scratch,
  spex,
  swap,
  useFixture,
  write,
  type Change,
} from "./guards-fixture.test.js";

useFixture();

/** The fixture with `change` made, approved through the CLI, then made
 * a Git repository whose one commit holds what it holds, the record
 * among it. */
async function fresh(change: Change = {}): Promise<string> {
  const dir = await project(change);
  repository(dir);
  return dir;
}

type Record = { format: number; inputs: { [label: string]: string } };

function record(dir: string): Record {
  return JSON.parse(read(dir, APPROVAL)) as Record;
}

/** The digest of an item's text, as guards-14 takes it. */
function sha(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

const HEAD_LINE = `${GUARD} — checks the rule lock-3. Since the last approval:`;
const STEPS_LINE = `Not an approved input, not compared: the steps of its cases — ${GUARD_FILE}`;
const CLOSING = `To see the rule and every case with its steps: spex approve --full ${GUARD}`;
const APPROVED = `Approved ${GUARD} — commit ${APPROVAL}.`;
const LOCK_4 = "When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.";
const RULE_DECLINES = swap(SPEC, "refuse the taker", "decline the taker");

/** The lines of the review between `opening` and the next blank line. */
function entry(stdout: string, opening: string): string[] {
  const lines = stdout.split("\n");
  const at = lines.findIndex((line) => line.startsWith(opening));
  assert.ok(at >= 0, `the review holds ${JSON.stringify(opening)}:\n${stdout}`);
  const end = lines.findIndex((line, index) => index > at && line === "" && !lines[index + 1]?.startsWith("  "));
  return lines.slice(at, end < 0 ? undefined : end);
}

/** Each case as the whole review prints it (guards-16 step 3). */
const CASES = [
  "",
  `permitted — ${WAITS}`,
  "  ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and",
  "  bob waits",
  "    1. take who=ann -> granted=true",
  "    2. take who=bob -> granted=false holder=ann waiting={bob}",
  "",
  `forbidden — ${GETS}`,
  "  the same two takes, ending with the lock granted",
  "    1. take who=ann",
  "    2. take who=bob -> granted=true",
  "",
  `permitted — ${NEXT}`,
  "  ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits",
  "    1. take who=ann",
  "    2. take who=cy",
  "    3. take who=bob",
  "    4. leave who=ann -> holder=bob queue=1",
];

/** The rule's sentence as the whole review prints it, and with
 * `refuse` turned to `decline`. */
const RULE_SAID = [
  "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
  "  refuse the taker and report the taker among those waiting, as [lock-4] orders them.",
];
const RULE_DECLINED_SAID = RULE_SAID.map((line) => line.replace("refuse", "decline"));

/** The whole review (guards-16) with the rule's sentence `rule` and,
 * as step 5 prints, `standing`, then the `Approved` line. */
function wholeReview(rule: readonly string[], standing: readonly string[]): string {
  return [
    `${GUARD} — the guard item:`,
    "  When `spex verify` checks the lock, it shall find that a held lock stays with its holder [lock-3],",
    "  reading the rule by these cases:",
    "",
    "lock-3 — the rule:",
    ...rule,
    ...CASES,
    "",
    "Also recorded, not printed here:",
    "  item lock-4",
    "",
    ...standing,
    APPROVED,
    "",
  ].join("\n");
}

/** The environment with a stand-in for Git first on `PATH`, which hands
 * each command to the real one and lists it in `log`. An `old` one is as
 * Git before 2.45: it does not know `--no-lazy-fetch`, nor the variable
 * that says the same. Any other knows the option, whatever the real Git. */
function standInGit(old: boolean): { env: { PATH: string }; log: string } {
  const bin = mkdtempSync(join(scratch, "git-"));
  const log = join(bin, "log");
  const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  const refuses = 'unset GIT_NO_LAZY_FETCH\n[ "$1" = --no-lazy-fetch ] && { echo "unknown option: --no-lazy-fetch" >&2; exit 129; }';
  const takes = '[ "$1" = --no-lazy-fetch ] && shift';
  write(bin, "git", `#!/bin/sh\necho "$*" >> "${log}"\n${old ? refuses : takes}\nexec "${real}" "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  return { env: { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` }, log };
}

describe("spex approve: what changed since the last approval", { concurrency: 4 }, () => {
  it("prints only that nothing changed, leaving the record's file untouched", async () => {
    const dir = await fresh();
    const before = read(dir, APPROVAL);
    const written = statSync(join(dir, ...APPROVAL.split("/"))).mtimeMs;
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(ran.stdout, `Nothing changed since the last approval: ${APPROVAL} stands as it was.\n`);
    assert.equal(read(dir, APPROVAL), before);
    assert.equal(statSync(join(dir, ...APPROVAL.split("/"))).mtimeMs, written);
  });

  it("marks the one word of the rule replaced and lists the unchanged items by their files", async () => {
    const dir = await fresh();
    const first = record(dir);
    write(dir, SPEC_FILE, RULE_DECLINES);
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(
      ran.stdout,
      [
        HEAD_LINE,
        "",
        `changed: item lock-3 — ${SPEC_FILE}`,
        "  …",
        "",
        "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
        "  [-refuse-] {+decline+} the taker and report the taker among those waiting, as [[lock-4](#lock-4)]",
        "  orders them.",
        "",
        "Unchanged, not printed here:",
        `  item lock-4 — ${SPEC_FILE}`,
        `  item lock-9 — ${SPEC_FILE}`,
        "",
        STEPS_LINE,
        "",
        CLOSING,
        APPROVED,
        "",
      ].join("\n"),
    );
    const now = record(dir);
    assert.equal(now.inputs["item lock-3"], sha(`### lock-3\n\n${STATEMENT.replace("refuse", "decline")}`));
    assert.deepEqual({ ...now.inputs, "item lock-3": "" }, { ...first.inputs, "item lock-3": "" });
  });

  it("prints the whole review with --full, before or after the guard and given twice", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, RULE_DECLINES);
    const before = read(dir, APPROVAL);
    for (const args of [["approve", "--full", GUARD], ["approve", GUARD, "--full", "--full"]]) {
      write(dir, APPROVAL, before);
      const ran = await spex(dir, args);
      assert.equal(ran.code, 0, ran.stderr);
      assert.equal(ran.stdout, wholeReview(RULE_DECLINED_SAID, ["Since the last approval:", "  changed: item lock-3"]), args.join(" "));
    }
  });

  it("with only the item the rule cites reworded, prints its entry alone and records its new digest alone", async () => {
    const dir = await fresh();
    const first = record(dir);
    write(dir, SPEC_FILE, swap(SPEC, "who comes first", "who stands first"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(
      ran.stdout,
      [
        HEAD_LINE,
        "",
        `changed: item lock-4 — ${SPEC_FILE}`,
        "  …",
        "",
        "  When the holder leaves, the lock shall pass to the waiting user who [-comes-] {+stands+} first",
        "  among ann, bob and cy.",
        "",
        "Unchanged, not printed here:",
        `  item lock-3 — ${SPEC_FILE}`,
        `  item lock-9 — ${SPEC_FILE}`,
        "",
        STEPS_LINE,
        "",
        CLOSING,
        APPROVED,
        "",
      ].join("\n"),
    );
    assert.deepEqual(record(dir), { ...first, inputs: { ...first.inputs, "item lock-4": sha(`### lock-4\n\n${LOCK_4.replace("comes", "stands")}`) } });
  });

  it("with the rule and a case's steps edited together, prints the rule's entry, no case, and that the steps are not compared", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, RULE_DECLINES);
    write(dir, GUARD_FILE, swap(GUARD_YAML, "effect: { holder: bob, queue: 1 }", "effect: { holder: bob }"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(
      ran.stdout,
      [
        HEAD_LINE,
        "",
        `changed: item lock-3 — ${SPEC_FILE}`,
        "  …",
        "",
        "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
        "  [-refuse-] {+decline+} the taker and report the taker among those waiting, as [[lock-4](#lock-4)]",
        "  orders them.",
        "",
        "Unchanged, not printed here:",
        `  item lock-4 — ${SPEC_FILE}`,
        `  item lock-9 — ${SPEC_FILE}`,
        "",
        STEPS_LINE,
        "",
        CLOSING,
        APPROVED,
        "",
      ].join("\n"),
    );
  });

  it("in an item of many lines, keeps each marked line with the lines next to it, and closes a mark at each line it spans", async () => {
    const lines = ["When the holder leaves,", "the lock shall pass", "to the waiting user", "who comes first", "among ann,", "bob", "and cy,", "one at a time,", "in this order."];
    const many = swap(SPEC, LOCK_4, lines.join("\n"));
    const dir = await fresh({ [SPEC_FILE]: many });
    write(dir, SPEC_FILE, swap(many, "among ann,", "among ann alone,"));
    const one = await spex(dir, ["approve", GUARD]);
    assert.equal(one.code, 0, one.stderr);
    assert.deepEqual(entry(one.stdout, "changed: item lock-4"), [
      `changed: item lock-4 — ${SPEC_FILE}`,
      "  …",
      "  who comes first",
      "  among [-ann,-] {+ann alone,+}",
      "  bob",
      "  …",
    ]);

    const again = await fresh({ [SPEC_FILE]: many });
    // One run of words replaced, from the end of one line through the
    // next to the start of the third, no word between kept.
    write(again, SPEC_FILE, swap(many, "waiting user\nwho comes first\namong ann,", "waiting client\nthat waits longest\nof ann,"));
    const three = await spex(again, ["approve", GUARD]);
    assert.equal(three.code, 0, three.stderr);
    assert.deepEqual(entry(three.stdout, "changed: item lock-4"), [
      `changed: item lock-4 — ${SPEC_FILE}`,
      "  …",
      "  the lock shall pass",
      "  to the waiting [-user-]",
      "  [-who comes first-]",
      "  {+client+}",
      "  {+that waits longest+}",
      "  [-among-] {+of+} ann,",
      "  bob",
      "  …",
    ]);
  });

  it("says that only white space or line breaks differ, over the rule's current text", async () => {
    const dir = await fresh();
    const moved = swap(SPEC, "stay with its holder, refuse", "stay with its holder,\nrefuse").replace("the lock shall", "the  lock shall");
    write(dir, SPEC_FILE, moved);
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-3"), [
      `changed: item lock-3 — ${SPEC_FILE}`,
      "  only white space or line breaks differ; as it stands:",
      "  ### lock-3",
      "",
      "  While a user holds the lock, when another user takes it, the  lock shall stay with its holder,",
      "  refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.",
    ]);
  });

  it("escapes the rule's own marks, backslashes and a line of … alone, and leaves out the lines far from a mark", async () => {
    const rule = [
      "\u2026",
      "While a user holds the lock, the lock shall refuse the taker,",
      "Near: [-a-] {+b+} \\ c",
      "as [[lock-4](#lock-4)] orders them.",
      "",
      "Far: [-x-] {+y+} \\ d",
      "\u2026",
    ].join("\n");
    const marked = swap(SPEC, STATEMENT, rule);
    const dir = await fresh({ [SPEC_FILE]: marked });
    write(dir, SPEC_FILE, swap(marked, "refuse the taker", "decline the taker"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-3"), [
      `changed: item lock-3 — ${SPEC_FILE}`,
      "  …",
      "  \\\u2026",
      "  While a user holds the lock, the lock shall [-refuse-] {+decline+} the taker,",
      "  Near: \\[-a\\-] \\{+b\\+} \\\\ c",
      "  …",
    ]);
    assert.ok(!ran.stdout.includes("Far:"), "the far line is left out");
  });

  it("after an edit to a case's plain words, prints the guard item's entry and every case with its steps", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, swap(SPEC, "ending with the lock granted", "ending with the lock given"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    const lines = entry(ran.stdout, "changed: item lock-9");
    assert.equal(lines[0], `changed: item lock-9 — ${SPEC_FILE}`);
    const at = lines.indexOf(`  - forbidden — ${GETS}: the same two takes, ending with the lock [-granted;-]`);
    assert.ok(at > 0, lines.join("\n"));
    assert.equal(lines[at + 1], "  {+given;+}", "wrapped at 100 columns");
    const cases = CASES.map((line) => line.replace("ending with the lock granted", "ending with the lock given"));
    assert.ok(ran.stdout.includes(`\n${lines.join("\n")}\n${cases.join("\n")}\n\nUnchanged, not printed here:\n  item lock-3 — ${SPEC_FILE}\n  item lock-4 — ${SPEC_FILE}\n\n${CLOSING}\n`), ran.stdout);
    assert.ok(!ran.stdout.includes("Not an approved input"), ran.stdout);
  });

  it("prints added and gone items in label order, and no unchanged list where nothing is unchanged", async () => {
    const dir = await fresh();
    const changed = swap(
      swap(swap(SPEC, ", as [[lock-4](#lock-4)] orders them.", ", as [[lock-5](#lock-5)] says."), "## Verification", "### lock-5\n\nThe lock shall serve ann, bob and cy alike.\n\n## Verification"),
      "it shall find that a held lock stays",
      "it shall find that a held lock remains",
    );
    write(dir, SPEC_FILE, changed);
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(
      ran.stdout,
      [
        HEAD_LINE,
        "",
        `changed: item lock-3 — ${SPEC_FILE}`,
        "  …",
        "",
        "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
        "  refuse the taker and report the taker among those waiting, as [-[[lock-4](#lock-4)] orders them.-]",
        "  {+[[lock-5](#lock-5)] says.+}",
        "",
        "gone: item lock-4",
        "  ### lock-4",
        "",
        "  When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and",
        "  cy.",
        "",
        `added: item lock-5 — ${SPEC_FILE}`,
        "  ### lock-5",
        "",
        "  The lock shall serve ann, bob and cy alike.",
        "",
        `changed: item lock-9 — ${SPEC_FILE}`,
        "  …",
        "",
        "  When `spex verify` checks the lock, it shall find that a held lock [-stays-] {+remains+} with its",
        "  holder [[lock-3](#lock-3)], reading the rule by these cases:",
        "",
        "  …",
        ...CASES,
        "",
        CLOSING,
        APPROVED,
        "",
      ].join("\n"),
    );
  });

  it("says the earlier wording is unavailable where it was never committed, and records all the same", async () => {
    const dir = await project();
    const first = record(dir);
    // The commit holds the record, but neither approved wording.
    write(dir, SPEC_FILE, swap(swap(SPEC, "refuse the taker", "turn away the taker"), "who comes first", "who stands first"));
    repository(dir);
    write(dir, SPEC_FILE, swap(swap(SPEC, "refuse the taker", "decline the taker"), ", as [[lock-4](#lock-4)] orders them.", "."));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    const rule = "While a user holds the lock, when another user takes it, the lock shall stay with its holder, decline the taker and report the taker among those waiting.";
    assert.equal(
      ran.stdout,
      [
        HEAD_LINE,
        "",
        `changed: item lock-3 — ${SPEC_FILE}`,
        "  earlier wording unavailable; as it stands:",
        "  ### lock-3",
        "",
        "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
        "  decline the taker and report the taker among those waiting.",
        "",
        "gone: item lock-4",
        "  earlier wording unavailable",
        "",
        "Unchanged, not printed here:",
        `  item lock-9 — ${SPEC_FILE}`,
        "",
        STEPS_LINE,
        "",
        CLOSING,
        APPROVED,
        "",
      ].join("\n"),
    );
    assert.deepEqual(record(dir), { ...first, inputs: { "item lock-3": sha(`### lock-3\n\n${rule}`), "item lock-9": first.inputs["item lock-9"] } });
  });

  it("says the earlier wording is unavailable with no repository and with no Git, and records all the same", async () => {
    const unavailable = (stdout: string): void => {
      assert.equal(
        stdout,
        [
          HEAD_LINE,
          "",
          `changed: item lock-3 — ${SPEC_FILE}`,
          "  earlier wording unavailable; as it stands:",
          "  ### lock-3",
          "",
          "  While a user holds the lock, when another user takes it, the lock shall stay with its holder,",
          "  decline the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.",
          "",
          "Unchanged, not printed here:",
          `  item lock-4 — ${SPEC_FILE}`,
          `  item lock-9 — ${SPEC_FILE}`,
          "",
          STEPS_LINE,
          "",
          CLOSING,
          APPROVED,
          "",
        ].join("\n"),
      );
    };
    const declined = (first: Record): Record => ({
      ...first,
      inputs: { ...first.inputs, "item lock-3": sha(`### lock-3\n\n${STATEMENT.replace("refuse", "decline")}`) },
    });
    const gone = await fresh();
    const goneFirst = record(gone);
    rmSync(join(gone, ".git"), { recursive: true, force: true });
    write(gone, SPEC_FILE, RULE_DECLINES);
    const noRepository = await spex(gone, ["approve", GUARD]);
    assert.equal(noRepository.code, 0, noRepository.stderr);
    unavailable(noRepository.stdout);
    assert.deepEqual(record(gone), declined(goneFirst));

    const dir = await fresh();
    const dirFirst = record(dir);
    write(dir, SPEC_FILE, RULE_DECLINES);
    const empty = join(scratch, "no-git");
    mkdirSync(empty, { recursive: true });
    const noGit = await spex(dir, ["approve", GUARD], { env: { PATH: empty } });
    assert.equal(noGit.code, 0, noGit.stderr);
    unavailable(noGit.stdout);
    assert.deepEqual(record(dir), declined(dirFirst));
  });

  it("finds the earlier wording with a Git that knows --no-lazy-fetch, given with every command, and with one that does not", { skip: process.platform === "win32" }, async () => {
    for (const old of [false, true]) {
      const dir = await fresh();
      write(dir, SPEC_FILE, RULE_DECLINES);
      const { env, log } = standInGit(old);
      const ran = await spex(dir, ["approve", GUARD], { env });
      assert.equal(ran.code, 0, ran.stderr);
      assert.ok(ran.stdout.includes("\n  [-refuse-] {+decline+} the taker"), ran.stdout);
      // The command first finds the project's root, which reads no object.
      const commands = readFileSync(log, "utf8").trimEnd().split("\n").filter((command) => command !== "rev-parse --show-toplevel");
      const flagged = commands.filter((command) => command.startsWith("--no-lazy-fetch ")).length;
      assert.equal(flagged, old ? 1 : commands.length, commands.join("\n"));
    }
  });

  it("says the earlier wording is unavailable in a partial clone with a Git that does not know --no-lazy-fetch, fetching nothing", { skip: process.platform === "win32" }, async () => {
    const origin = await fresh();
    const wording = git(origin, ["rev-parse", `HEAD:${SPEC_FILE}`]).trim();
    write(origin, SPEC_FILE, RULE_DECLINES);
    commitAll(origin, "the rule reworded");
    git(origin, ["config", "uploadpack.allowFilter", "true"]);
    const dir = join(mkdtempSync(join(scratch, "partial-")), "clone");
    git(scratch, ["clone", "-q", "--filter=blob:none", pathToFileURL(origin).href, dir]);
    const missing = (): string[] => git(dir, ["rev-list", "--objects", "--missing=print", "HEAD"]).split("\n").filter((line) => line.startsWith("?"));
    const before = missing();
    assert.ok(before.includes(`?${wording}`), before.join("\n"));
    const ran = await spex(dir, ["approve", GUARD], { env: standInGit(true).env });
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(entry(ran.stdout, "changed: item lock-3")[1], "  earlier wording unavailable; as it stands:");
    assert.notDeepEqual(record(dir), record(origin));
    assert.deepEqual(missing(), before);
  });

  it("takes each setting by which Git may fetch a missing object for a partial clone, wherever Git reads it", { skip: process.platform === "win32" }, async () => {
    const dir = await fresh();
    const last = read(dir, APPROVAL);
    write(dir, SPEC_FILE, RULE_DECLINES);
    const { env } = standInGit(true);
    const elsewhere = mkdtempSync(join(scratch, "config-"));
    write(elsewhere, "partial", '[remote "up"]\n\tpromisor = true\n');
    write(elsewhere, "none", "");
    const found = async (more: { [name: string]: string } = {}): Promise<boolean> => {
      write(dir, APPROVAL, last);
      const ran = await spex(dir, ["approve", GUARD], { env: { GIT_CONFIG_GLOBAL: join(elsewhere, "none"), ...env, ...more } });
      assert.equal(ran.code, 0, ran.stderr);
      return ran.stdout.includes("[-refuse-] {+decline+}");
    };
    git(dir, ["config", "remote.origin.url", "https://example.invalid/partialclonefilter.git"]);
    assert.equal(await found(), true);
    for (const [name, value] of [
      ["extensions.partialClone", "origin"],
      ["remote.origin.promisor", "true"],
      ["remote.origin.partialCloneFilter", "blob:none"],
      ["include.path", join(elsewhere, "partial")],
    ]) {
      git(dir, ["config", name, value]);
      assert.equal(await found(), false, name);
      // A file `git config` alone would read in place of Git's own.
      assert.equal(await found({ GIT_CONFIG: join(elsewhere, "none") }), false, `${name}, with GIT_CONFIG`);
      git(dir, ["config", "--unset", name]);
    }
    assert.equal(await found({ GIT_CONFIG_GLOBAL: join(elsewhere, "partial") }), false, "the user's configuration");
    // The configuration of the worktree alone.
    git(dir, ["config", "extensions.worktreeConfig", "true"]);
    git(dir, ["config", "--worktree", "remote.origin.promisor", "true"]);
    assert.equal(await found(), false, "the worktree's configuration");
    git(dir, ["config", "--worktree", "--unset", "remote.origin.promisor"]);
    assert.equal(await found(), true);
  });

  it("draws the marked text against the wording whose digest the record holds, held only by a commit before HEAD", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, swap(SPEC, "refuse the taker", "turn away the taker"));
    commitAll(dir, "the rule once");
    write(dir, SPEC_FILE, RULE_DECLINES);
    commitAll(dir, "the rule twice");
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(ran.stdout.includes("\n  [-refuse-] {+decline+} the taker"), ran.stdout);
    assert.ok(!ran.stdout.includes("turn away"), ran.stdout);
  });

  it("puts the last word pair turned around as the word added, the word kept and the word gone", async () => {
    const plain = swap(SPEC, STATEMENT, `${STATEMENT.slice(0, -1)} alpha beta`);
    const again = await fresh({ [SPEC_FILE]: plain });
    write(again, SPEC_FILE, swap(plain, "alpha beta", "beta alpha"));
    const ran = await spex(again, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(entry(ran.stdout, "changed: item lock-3").join("\n").endsWith("{+beta+} alpha [-beta-]"), ran.stdout);
  });

  it("keeps the line of a line break moved beside a word change, and ends the entry with the notice", async () => {
    const lines = ["When the holder leaves,", "the lock shall pass", "to the waiting user", "who comes first", "among ann,", "bob", "and cy,", "one at a time,", "in this order."];
    const many = swap(SPEC, LOCK_4, lines.join("\n"));
    const dir = await fresh({ [SPEC_FILE]: many });
    write(dir, SPEC_FILE, swap(swap(many, "among ann,", "among ann alone,"), "one at a time,\nin this", "one at a time, in\nthis"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-4"), [
      `changed: item lock-4 — ${SPEC_FILE}`,
      "  …",
      "  who comes first",
      "  among [-ann,-] {+ann alone,+}",
      "  bob",
      "  and cy,",
      "  one at a time, in",
      "  this order.",
      "  white space or line breaks also differ",
    ]);
  });

  it("keeps a line's doubled space beside a word change, and ends the entry with the notice", async () => {
    const dir = await fresh();
    // `A B C` turned to `A  B D`.
    write(dir, SPEC_FILE, swap(SPEC, "with its holder,", "with  its owner,"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-3"), [
      `changed: item lock-3 — ${SPEC_FILE}`,
      "  …",
      "",
      "  While a user holds the lock, when another user takes it, the lock shall stay with  its [-holder,-]",
      "  {+owner,+} refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)]",
      "  orders them.",
      "  white space or line breaks also differ",
    ]);
  });

  it("draws the marked text against the wording held only by a merge's second parent, under another path of the specs tree", async () => {
    const dir = await project();
    // The first commit holds the record, but not the approved wording.
    write(dir, SPEC_FILE, swap(SPEC, "refuse the taker", "turn away the taker"));
    repository(dir);
    const main = git(dir, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
    git(dir, ["checkout", "-q", "-b", "side"]);
    git(dir, ["rm", "-q", SPEC_FILE]);
    write(dir, "specs/packages/held/lock.md", SPEC);
    commitAll(dir, "the approved wording elsewhere");
    git(dir, ["checkout", "-q", main]);
    git(dir, ["-c", "maintenance.auto=false", "merge", "-q", "-s", "ours", "--no-edit", "side"]);
    git(dir, ["branch", "-q", "-D", "side"]);
    write(dir, SPEC_FILE, RULE_DECLINES);
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(ran.stdout.includes("\n  [-refuse-] {+decline+} the taker"), ran.stdout);
    assert.ok(!ran.stdout.includes("turn away"), ran.stdout);
  });

  it("prints the whole review where the last record cannot be read, and writes the record in its place", async () => {
    const dir = await fresh();
    const first = read(dir, APPROVAL);
    write(dir, APPROVAL, "not json\n");
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.equal(ran.stdout, wholeReview(RULE_SAID, [`The last record cannot be read — ${APPROVAL}: not readable as JSON.`]));
    assert.equal(read(dir, APPROVAL), first);
  });

  it("after an edit to the rule, with the output pipe closed at the review of what changed, leaves the record byte for byte and exits 1", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, RULE_DECLINES);
    const before = read(dir, APPROVAL);
    write(dir, "pipe.cjs", `
const { Writable } = require("node:stream");
const pipe = new Writable({
  write(chunk, encoding, done) {
    done(Object.assign(new Error("write EPIPE"), { code: "EPIPE" }));
  },
});
Object.defineProperty(process, "stdout", { value: pipe });
`);
    const ran = await spex(dir, ["approve", GUARD], { node: ["--require", join(dir, "pipe.cjs")] });
    assert.equal(ran.code, 1);
    assert.equal(ran.stderr, "spex approve: write EPIPE\n");
    assert.equal(read(dir, APPROVAL), before);
  });

  it("refuses --full with no guard and an option it does not take, with the usage line", async () => {
    const dir = await fresh();
    for (const [args, said] of [
      [["approve", "--full"], "spex approve: missing <guard>\nUsage: spex approve [--full] <guard>\n"],
      [["approve", "--since", GUARD], "spex approve: unknown option --since\nUsage: spex approve [--full] <guard>\n"],
    ] as const) {
      const ran = await spex(dir, [...args]);
      assert.equal(ran.code, 1, args.join(" "));
      assert.equal(ran.stderr, said);
      assert.equal(ran.stdout, "");
    }
  });
});
