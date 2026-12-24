// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-84), DR-260, DR-265: the kept faults taken from
 * the check record. On the fixture committed to a Git repository with
 * the check record a first run wrote, `spex verify` tries no kept fault
 * where nothing they depend on changed, tries every one where a kept
 * fault, the binding's module, a probe or the lock's code changed or
 * the record holds no `faults` part, and drops that part where a trial
 * falls short. A guard with no kept fault never passes, and `--full`
 * tries every kept fault.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  BINDING_MJS,
  CODE,
  FAULT,
  FAULT_FILE,
  MODULE,
  OTHER_FAULT,
  PROVED,
  RECORD,
  RECORD_FORMAT,
  RECORD_WRITTEN,
  SRC,
  lineOf,
  read,
  spex,
  swap,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import { HELPER, PBINDING, PGUARD, PROBE, TEST_ENV, pblock, probesProject } from "./guards-probes-fixture.test.js";
import {
  FAULTS_ASSUMED,
  FAULTS_NOT_RUN_AGAIN,
  noCodeChanged,
  asUnchanged,
  editAfterRead,
  faultTried,
  faultsMap,
  faultsOf,
  mapDigest,
  modelMap,
  recordOf,
  recordText,
  recorded,
  rerun,
} from "./guards-record-fixture.test.js";

useFixture();

/** The map of the probes fixture's code, built by the suite: each file
 * under `src` and `test` but the two probes, by its path from the root
 * (guards-75). */
function probesCode(dir: string): Record<string, string> {
  const map: Record<string, string> = {};
  const walk = (path: string): void => {
    const at = join(dir, ...path.split("/"));
    if (statSync(at).isDirectory()) for (const name of readdirSync(at).sort()) walk(`${path}/${name}`);
    else if (path !== PROBE && path !== HELPER) map[path] = createHash("sha256").update(readFileSync(at)).digest("hex");
  };
  walk("src");
  walk("test");
  return map;
}

/** The kept fault with a word of its description changed: the same
 * defect, other bytes. */
const COMMENTED_FAULT = swap(FAULT, "A take of a held lock is granted.", "A take of a held lock is granted twice.");

/** The lock's code granting a take of a held lock. */
const GRANTS = swap(CODE, "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return false;", "  if (!lock.waiting.includes(who)) lock.waiting.push(who);\n  return true;");

/** A run tries every kept fault, passes and writes the `faults` digest
 * of the files as they stand, which the next run takes the kept faults
 * from. */
async function triedAndRecorded(dir: string, lines: string[], code: number | null): Promise<void> {
  faultTried(lines);
  assert.ok(lines.includes(RECORD_WRITTEN), lines.join("\n"));
  assert.equal(lines.at(-1), "  Passes", lines.join("\n"));
  assert.equal(code, 0, lines.join("\n"));
  assert.equal(recordOf(dir)?.faults?.sha256, faultsOf(dir), "the faults digest of the files as they stand");
  asUnchanged((await rerun(dir)).lines);
}

describe("spex verify: kept faults taken from the check record (guards-84)", { concurrency: 2 }, () => {
  it("with nothing done, the kept faults are taken from the record, the ninth assumption says so, and the record is left as it was", async () => {
    const dir = await recorded();
    const before = read(dir, RECORD);
    const ran = await rerun(dir);
    asUnchanged(ran.lines);
    const at = ran.lines.findIndex((line) => line.startsWith("    Spex "));
    assert.equal(ran.lines[at - 1], FAULTS_ASSUMED, ran.stdout);
    assert.equal(ran.code, 0, ran.stdout);
    assert.equal(read(dir, RECORD), before);
  });

  it("a comment added to a kept fault, to the binding's module or to the lock's code, and a record with no faults part, each tries every kept fault again", async () => {
    const changes: ((dir: string) => void)[] = [
      (dir) => write(dir, FAULT_FILE, COMMENTED_FAULT),
      (dir) => write(dir, MODULE, `${BINDING_MJS}// A comment.\n`),
      (dir) => write(dir, SRC, `${CODE}// A comment.\n`),
      (dir) => {
        const { faults: _faults, ...rest } = recordOf(dir) ?? { format: RECORD_FORMAT };
        write(dir, RECORD, recordText(rest));
      },
    ];
    for (const change of changes) {
      const dir = await recorded();
      change(dir);
      const ran = await rerun(dir);
      await triedAndRecorded(dir, ran.lines, ran.code);
    }
  });

  it("a comment added to a probe outside the binding's folder tries every kept fault again", { skip: !PROVED && "the first run's record needs a proof system" }, async () => {
    const dir = await probesProject();
    const verify = async () => {
      const ran = await spex(dir, ["verify", PGUARD], { env: { ...TEST_ENV } });
      return { ...ran, lines: pblock(ran.stdout) };
    };
    const first = await verify();
    assert.equal(first.code, 0, first.stdout);
    const second = await verify();
    assert.ok(second.lines.includes(FAULTS_NOT_RUN_AGAIN), second.stdout);
    const recordFile = `guards/${PGUARD}/checked.json`;
    const before = JSON.parse(read(dir, recordFile)) as { faults?: { sha256: string } };
    write(dir, PROBE, `${read(dir, PROBE)}// A comment.\n`);
    const third = await verify();
    faultTried(third.lines);
    assert.equal(third.lines.at(-1), "  Passes", third.stdout);
    const after = JSON.parse(read(dir, recordFile)) as { faults?: { sha256: string } };
    assert.ok(after.faults !== undefined && after.faults.sha256 !== before.faults?.sha256, "a faults digest taken anew");
    // The digest the suite works out of the files as they stand, the
    // changed probe among them (guards-75).
    const model = mapDigest(modelMap(dir, PGUARD, PBINDING));
    const code = mapDigest(probesCode(dir));
    assert.equal(after.faults.sha256, mapDigest(faultsMap(dir, model, code, [PROBE, HELPER], PGUARD, PBINDING)));
    const fourth = await verify();
    assert.ok(fourth.lines.includes(FAULTS_NOT_RUN_AGAIN), fourth.stdout);
  });

  it("a comment added to a kept fault between the comparison with the record and loading tries every kept fault all the same", async () => {
    const dir = await recorded();
    const ran = await editAfterRead(dir, FAULT_FILE, COMMENTED_FAULT, [], { trigger: FAULT_FILE });
    await triedAndRecorded(dir, ran.lines, ran.code);
  });

  it("a kept fault not caught drops the faults part, and the run after it, with the fault put back, tries every kept fault again", async () => {
    const dir = await recorded();
    const before = recordOf(dir);
    write(dir, FAULT_FILE, OTHER_FAULT);
    const ran = await rerun(dir);
    assert.ok(lineOf(ran.lines, "  Kept fault grants-twice:").startsWith("  Kept fault grants-twice: not caught — "), ran.stdout);
    assert.ok(ran.lines.at(-1)?.startsWith("  Does not pass — "), ran.stdout);
    assert.ok(ran.lines.at(-1)?.includes("kept fault grants-twice not caught"), ran.stdout);
    // The code is as recorded, whatever the checks found (guards-70).
    noCodeChanged(ran.lines);
    assert.equal(ran.code, 1);
    assert.deepEqual(recordOf(dir), { code: before?.code, format: RECORD_FORMAT, model: before?.model }, "the record holds no faults part");
    write(dir, FAULT_FILE, FAULT);
    const again = await rerun(dir);
    await triedAndRecorded(dir, again.lines, again.code);
  });

  it("a change to the code that grants a take of a held lock drops the faults part; undone, every kept fault is tried and the part written again", async () => {
    const dir = await recorded();
    write(dir, SRC, GRANTS);
    const violated = await rerun(dir);
    assert.equal(lineOf(violated.lines, "  Result:"), "  Result: Violated on the code", violated.stdout);
    assert.equal(recordOf(dir)?.faults, undefined, "the faults part dropped");
    write(dir, SRC, CODE);
    const undone = await rerun(dir);
    await triedAndRecorded(dir, undone.lines, undone.code);
  });

  it("with every kept fault removed and a matching faults digest, the guard does not pass, for no kept fault", async () => {
    const dir = await recorded();
    write(dir, FAULT_FILE, null);
    const record = recordOf(dir);
    assert.ok(record?.model && record.code);
    const faults = mapDigest(faultsMap(dir, record.model.sha256, record.code.sha256));
    write(dir, RECORD, recordText({ ...record, faults: { sha256: faults } }));
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(FAULTS_NOT_RUN_AGAIN), ran.stdout);
    assert.equal(ran.lines.at(-1), "  Does not pass — no kept fault", ran.stdout);
    assert.equal(ran.code, 1);
  });

  it("with --full, every kept fault is tried whatever the record holds", async () => {
    const dir = await recorded();
    const ran = await rerun(dir, ["--full"]);
    faultTried(ran.lines);
    assert.ok(!ran.lines.includes(FAULTS_ASSUMED), ran.stdout);
  });
});
