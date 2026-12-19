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
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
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
      assert.ok(ran.stdout.startsWith(`${GUARD} — the guard item:\n`), ran.stdout);
      assert.ok(ran.stdout.includes(`\n${CASES.slice(1).join("\n")}\n`), ran.stdout);
      assert.ok(ran.stdout.endsWith(`\n\nSince the last approval:\n  changed: item lock-3\n${APPROVED}\n`), ran.stdout);
      for (const absent of [HEAD_LINE, "changed: item lock-3 —", "Unchanged, not printed here:", STEPS_LINE, CLOSING]) {
        assert.ok(!ran.stdout.includes(absent), `${args.join(" ")} prints no ${JSON.stringify(absent)}`);
      }
    }
  });

  it("with only the item the rule cites reworded, prints its entry alone and records its new digest alone", async () => {
    const dir = await fresh();
    const first = record(dir);
    write(dir, SPEC_FILE, swap(SPEC, "who comes first", "who stands first"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-4"), [
      `changed: item lock-4 — ${SPEC_FILE}`,
      "  …",
      "",
      "  When the holder leaves, the lock shall pass to the waiting user who [-comes-] {+stands+} first",
      "  among ann, bob and cy.",
    ]);
    assert.ok(ran.stdout.includes(`\nUnchanged, not printed here:\n  item lock-3 — ${SPEC_FILE}\n  item lock-9 — ${SPEC_FILE}\n`), ran.stdout);
    assert.ok(!ran.stdout.includes("While a user holds"), "no text of the rule");
    assert.ok(!ran.stdout.includes(`permitted — ${WAITS}`), "no case");
    const now = record(dir);
    assert.deepEqual(
      Object.keys(now.inputs).filter((label) => now.inputs[label] !== first.inputs[label]),
      ["item lock-4"],
    );
  });

  it("with the rule and a case's steps edited together, prints the rule's entry, no case, and that the steps are not compared", async () => {
    const dir = await fresh();
    write(dir, SPEC_FILE, RULE_DECLINES);
    write(dir, GUARD_FILE, swap(GUARD_YAML, "effect: { holder: bob, queue: 1 }", "effect: { holder: bob }"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.ok(ran.stdout.includes(`\nchanged: item lock-3 — ${SPEC_FILE}\n`), ran.stdout);
    assert.ok(!ran.stdout.includes("leave who=ann"), "no case's steps");
    assert.ok(!ran.stdout.includes(`permitted — ${NEXT}`), "no case");
    assert.ok(ran.stdout.includes(`\n\n${STEPS_LINE}\n\n${CLOSING}\n`), ran.stdout);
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
    write(again, SPEC_FILE, swap(many, "to the waiting user\nwho comes first\namong ann,", "to the user\nwho waits longest\nthat is, ann,"));
    const three = await spex(again, ["approve", GUARD]);
    assert.equal(three.code, 0, three.stderr);
    assert.deepEqual(entry(three.stdout, "changed: item lock-4"), [
      `changed: item lock-4 — ${SPEC_FILE}`,
      "  …",
      "  the lock shall pass",
      "  to the [-waiting-] user",
      "  who [-comes first among-] {+waits longest+}",
      "  {+that is,+} ann,",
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
    const order = ran.stdout.split("\n").filter((line) => /^(changed|added|gone): /.test(line));
    assert.deepEqual(order, [
      `changed: item lock-3 — ${SPEC_FILE}`,
      "gone: item lock-4",
      `added: item lock-5 — ${SPEC_FILE}`,
      `changed: item lock-9 — ${SPEC_FILE}`,
    ]);
    assert.deepEqual(entry(ran.stdout, "gone: item lock-4"), [
      "gone: item lock-4",
      "  ### lock-4",
      "",
      "  When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and",
      "  cy.",
    ]);
    assert.deepEqual(entry(ran.stdout, "added: item lock-5"), [`added: item lock-5 — ${SPEC_FILE}`, "  ### lock-5", "", "  The lock shall serve ann, bob and cy alike."]);
    assert.ok(!ran.stdout.includes("Unchanged, not printed here:"), ran.stdout);
    assert.ok(ran.stdout.includes(`\npermitted — ${WAITS}\n`), "the cases, the guard item having changed");
  });

  it("says the earlier wording is unavailable where it was never committed, and records all the same", async () => {
    const dir = await project();
    // The commit holds the record, but neither approved wording.
    write(dir, SPEC_FILE, swap(swap(SPEC, "refuse the taker", "turn away the taker"), "who comes first", "who stands first"));
    repository(dir);
    write(dir, SPEC_FILE, swap(swap(SPEC, "refuse the taker", "decline the taker"), ", as [[lock-4](#lock-4)] orders them.", "."));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(entry(ran.stdout, "changed: item lock-3").slice(0, 3), [
      `changed: item lock-3 — ${SPEC_FILE}`,
      "  earlier wording unavailable; as it stands:",
      "  ### lock-3",
    ]);
    assert.deepEqual(entry(ran.stdout, "gone: item lock-4"), ["gone: item lock-4", "  earlier wording unavailable"]);
    assert.ok(ran.stdout.endsWith(`${APPROVED}\n`), ran.stdout);
    assert.deepEqual(Object.keys(record(dir).inputs), ["item lock-3", "item lock-9"]);
  });

  it("says the earlier wording is unavailable with no repository and with no Git, and records all the same", async () => {
    const unavailable = (stdout: string): void => {
      assert.deepEqual(entry(stdout, "changed: item lock-3").slice(0, 3), [
        `changed: item lock-3 — ${SPEC_FILE}`,
        "  earlier wording unavailable; as it stands:",
        "  ### lock-3",
      ]);
    };
    const gone = await fresh();
    rmSync(join(gone, ".git"), { recursive: true, force: true });
    write(gone, SPEC_FILE, RULE_DECLINES);
    const noRepository = await spex(gone, ["approve", GUARD]);
    assert.equal(noRepository.code, 0, noRepository.stderr);
    unavailable(noRepository.stdout);
    assert.equal(record(gone).inputs["item lock-3"], sha(`### lock-3\n\n${STATEMENT.replace("refuse", "decline")}`));

    const dir = await fresh();
    write(dir, SPEC_FILE, RULE_DECLINES);
    const empty = join(scratch, "no-git");
    mkdirSync(empty, { recursive: true });
    const noGit = await spex(dir, ["approve", GUARD], { env: { PATH: empty } });
    assert.equal(noGit.code, 0, noGit.stderr);
    unavailable(noGit.stdout);
    assert.equal(record(dir).inputs["item lock-3"], sha(`### lock-3\n\n${STATEMENT.replace("refuse", "decline")}`));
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
    write(dir, SPEC_FILE, swap(SPEC, "stay with its holder,", "stay  with its owner,"));
    const ran = await spex(dir, ["approve", GUARD]);
    assert.equal(ran.code, 0, ran.stderr);
    const lines = entry(ran.stdout, "changed: item lock-3");
    assert.ok(lines.some((line) => line.endsWith("the lock shall stay  with its [-holder,-]")), lines.join("\n"));
    assert.equal(lines.at(-1), "  white space or line breaks also differ");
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
    assert.ok(ran.stdout.startsWith(`${GUARD} — the guard item:\n  When \`spex verify\` checks the lock`), ran.stdout);
    assert.ok(ran.stdout.includes("\n\nlock-3 — the rule:\n"), ran.stdout);
    assert.ok(ran.stdout.includes(`\n${CASES.slice(1).join("\n")}\n`), ran.stdout);
    assert.ok(ran.stdout.endsWith(`\n\nThe last record cannot be read — ${APPROVAL}: not readable as JSON.\n${APPROVED}\n`), ran.stdout);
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
