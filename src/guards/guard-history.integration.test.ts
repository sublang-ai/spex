// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Agent skills package (agent-skills-26), DR-267: the `guard-history`
 * skill's replay script round trip with the real CLI. On the guards'
 * fixture committed to a Git repository with the check record a first
 * run wrote, then given a defect and fixed, the script replays the guard
 * with `node dist/cli.js` on each past commit outside the project: the
 * commit with the defect is Violated on the code with the model taken
 * from the check record, the commit without it is Rule proved, code
 * validated, and the defect restored there with --fault, by the very
 * bytes and name the check record's faults part was taken of, is kept
 * under a name no record was taken of, so it is tried afresh, the
 * record unchanged, and caught, while one the rule does not forbid is not
 * caught and told with its first sequence. Each kept folder is then read
 * again with --read, which tells the same. What the script tells of the
 * guard is the report file the CLI leaves. The fast cases of the
 * script, with a stand-in for spex, are in scripts/guard-history.test.mjs.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  CLI,
  CODE,
  FAULT,
  GETS,
  GUARD,
  OTHER_FAULT,
  PACKAGE,
  SRC,
  WAITS,
  commitAll,
  filesOf,
  git,
  scratch,
  swap,
  tools,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { recorded } from "./guards-record-fixture.test.js";

useFixture();

const SCRIPT = join(PACKAGE, "skills", "guard-history", "scripts", "replay.mjs");

/** The lock's code granting a take of a held lock: the defect the rule
 * forbids. */
const GRANTS = swap(CODE, "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return false;", "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return true;");

type Finding = { sequence: string; case: { kind: string; label: string } | null; at: number };

/** The keys of the guard's report file these tests read (guards-97), as
 * the script keeps it in its summary. */
type ReportFile = {
  spex: string;
  result: string | null;
  model: { kind: string } | null;
  code: { violation: Finding | null } | null;
  faults: { name: string; outcome: string; caught?: Finding; reason?: { kind: string; differing?: number } }[] | null;
  forbidden: { case: string; onCode: string | null }[];
};

/** The report file in a replay's summary. */
const told = (summary: Record<string, unknown>) => summary.verify as ReportFile;

type Replayed = { code: number | null; stdout: string; stderr: string; report: string; summary: Record<string, unknown> };

let made = 0;

/** The project's files outside `.git`, its index's and `HEAD`'s state. */
function state(dir: string) {
  const files = Object.fromEntries(Object.entries(filesOf(dir)).filter(([path]) => !path.startsWith(".git/")));
  return { files, status: git(dir, ["status", "--porcelain", "--untracked-files=all"]), head: git(dir, ["rev-parse", "HEAD"]) };
}

/** Run the replay script in `dir` with the built CLI as its spex, the
 * suite's jar and a temp folder of its own, keeping it in a fresh folder
 * outside the project, and check that the project is left as it was. */
function replay(dir: string, args: string[]): Promise<Replayed> {
  made += 1;
  const keep = join(scratch, `replay-${made}`);
  const temp = mkdtempSync(join(scratch, "replay-tmp-"));
  const before = state(dir);
  const env = { ...process.env, SPEX_TLC_JAR: tools.jar, TMPDIR: temp, TMP: temp, TEMP: temp };
  const spex = `"${process.execPath}" "${CLI}"`;
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, [SCRIPT, "--guard", GUARD, ...args, "--output", keep, "--spex", spex, "--json"], {
      cwd: dir,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", failed);
    child.on("close", (code) => {
      try {
        assert.deepEqual(state(dir), before, "the replay leaves the project as it was");
        assert.deepEqual(readdirSync(temp), [], "the replay leaves nothing in the temp folder it was given");
        assert.equal(code, 0, `${stdout}\n${stderr}`);
        assert.deepEqual(readdirSync(join(keep, "temp")), [], "spex verify, run with a temp folder of the replay's own, leaves nothing there");
        const summary = JSON.parse(stdout) as Record<string, unknown>;
        const left = readFileSync(join(keep, "verify", GUARD, "report.json"), "utf8");
        assert.deepEqual(summary.verify, JSON.parse(left), "the report file, as spex verify left it");
        const kept = filesOf(keep);
        const again = spawnSync(process.execPath, [SCRIPT, "--read", keep, "--json"], { cwd: scratch, encoding: "utf8" });
        assert.equal(again.status, 0, again.stderr);
        assert.deepEqual(JSON.parse(again.stdout), summary, "--read tells what the run told");
        assert.deepEqual(filesOf(keep), kept, "--read leaves the folder as it was");
        done({ code, stdout, stderr, report: readFileSync(join(keep, "report.txt"), "utf8"), summary });
      } catch (error) {
        failed(error);
      }
    });
  });
}

describe("guard-history replay with the real CLI (agent-skills-26)", () => {
  it("a past commit with the defect is Violated on the code, the commit without it Rule proved, code validated, and the restored fault tried afresh and caught, one the rule does not forbid told with its first sequence", async () => {
    // The fixture with its check record, then the defect and its fix.
    const dir = await recorded();
    const clean = git(dir, ["rev-parse", "HEAD"]).trim();
    write(dir, SRC, GRANTS);
    commitAll(dir, "fix: Grant the lock to the newest taker");
    const defect = git(dir, ["rev-parse", "HEAD"]).trim();
    write(dir, SRC, CODE);
    commitAll(dir, "fix: Keep the lock with its holder");

    const violated = await replay(dir, ["--at", defect, "--sequence", GETS]);
    const v = violated.summary;
    const found = told(v);
    assert.equal(found.result, "Violated on the code", violated.report);
    assert.equal(found.model, null, "the model is taken from the check record");
    assert.equal(v.checkRecord, "carried");
    // Everything it read from the working folder is as HEAD holds it.
    assert.deepEqual(v.uncommitted, [], violated.report);
    assert.deepEqual(v.alsoReadThroughLinks, []);
    const version = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).version as string;
    assert.equal(v.verifier, `spex ${version}`);
    assert.equal(found.spex, version, "the version the run reports is read from its report file");
    const violation = found.code?.violation;
    assert.deepEqual([violation?.at, violation?.case], [2, { kind: "permitted", label: WAITS }], violated.report);
    assert.deepEqual(found.forbidden.filter(({ onCode }) => onCode !== null).map((one) => one.case), [GETS], violated.report);

    // The forbidden case carried out, and its sequence read from the
    // kept records: the code's effect judged forbidden at its last record.
    type Kept = { name: string; verdict: string; records: { call: string; effect: string | null; judged: string; model: string | null }[] };
    type Forbidden = { label: string; carriedOut: boolean; sequences: Kept[] };
    const gets = (v.forbiddenCases as Forbidden[]).find(({ label }) => label === GETS);
    assert.ok(gets !== undefined && gets.carriedOut, JSON.stringify(v.forbiddenCases));
    assert.ok(gets.sequences.length > 0 && gets.sequences.every(({ verdict }) => /^forbidden at record (\d+) of \1$/.test(verdict)), JSON.stringify(gets.sequences));
    // Each from a run of TLC Spex completed, its records all handed to TLC.
    type Counted = Kept & { completed: boolean; recorded: number; handed: number };
    assert.ok((gets.sequences as Counted[]).every(({ completed, recorded, handed }) => completed && recorded === handed && handed > 0), JSON.stringify(gets.sequences));
    const [asked] = v.sequences as { found: Kept[] }[];
    assert.ok(asked.found.length > 0, JSON.stringify(v.sequences));
    const last = asked.found[0].records.at(-1);
    assert.equal(last?.judged, "forbidden", JSON.stringify(asked.found[0]));
    assert.ok(last?.model !== null && last?.effect !== null, JSON.stringify(last));

    const proved = await replay(dir, ["--at", clean, "--sequence", GETS]);
    assert.equal(told(proved.summary).result, "Rule proved, code validated", proved.report);
    assert.equal(told(proved.summary).model, null, proved.report);
    const clean1 = (proved.summary.forbiddenCases as Forbidden[]).find(({ label }) => label === GETS);
    assert.ok(clean1 !== undefined && !clean1.carriedOut, JSON.stringify(proved.summary.forbiddenCases));
    assert.ok(clean1.sequences.length > 0 && clean1.sequences.every(({ verdict }) => /^the model's effect at each of its \d+ records$/.test(verdict)), JSON.stringify(clean1.sequences));

    // The fixture's own kept fault restored on the clean commit, by the
    // same name and bytes the check record's faults part was taken of,
    // on the same code: kept under another name, it is tried afresh, not
    // taken from the record, which goes unchanged.
    const folder = join(scratch, "restored-fault");
    write(folder, "grants-twice.patch", FAULT);
    const patch = join(folder, "grants-twice.patch");
    const restored = await replay(dir, ["--at", clean, "--fault", patch]);
    const r = restored.summary;
    assert.equal(r.checkRecord, "carried");
    const { faults, model } = told(r);
    assert.ok(faults !== null, "the kept faults are not taken from the check record");
    assert.deepEqual(faults.map(({ outcome }) => outcome), ["caught"], restored.report);
    assert.equal(r.fault, "grants-twice");
    assert.match(faults[0].name, /^grants-twice-replayed-[0-9a-f]{8}$/);
    assert.equal(r.faultFile, `guards/${GUARD}/faults/${faults[0].name}.patch`);
    assert.equal(model, null, restored.report);

    // A fault that gives another effect than the model's, which the rule
    // does not forbid: not caught, and told with the first such sequence.
    write(folder, "last-waiting.patch", OTHER_FAULT);
    const other = await replay(dir, ["--at", clean, "--fault", join(folder, "last-waiting.patch")]);
    const [missed] = told(other.summary).faults ?? [];
    assert.equal(missed.outcome, "not-caught", other.report);
    assert.equal(missed.reason?.kind, "nothing-forbidden", other.report);
    assert.ok((missed.reason?.differing ?? 0) > 0, other.report);
    const first = other.summary.differing as Record<string, Kept | null>;
    const differing = first[missed.name]?.records ?? [];
    assert.ok(differing.length > 0, JSON.stringify(first));
    assert.deepEqual(differing.slice(0, -1).filter(({ judged }) => judged !== "matched"), [], JSON.stringify(differing));
    const parted = differing[differing.length - 1];
    assert.equal(parted.judged, "differs", JSON.stringify(differing));
    assert.ok(parted.model !== null && parted.effect !== null && parted.model !== parted.effect, JSON.stringify(parted));
  });
});
