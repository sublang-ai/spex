// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-66), DR-260, DR-265: `spex verify`, without
 * `--revise` and with `SPEX_AGENT` unset, on the fixture committed to a
 * Git repository with the check record a first run wrote, where what was done since touches the
 * guard's model files or its items, or the record itself; `--full`;
 * and `--since`, an option the command no longer takes.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  A,
  B,
  BINDING_YAML,
  CODE_OK,
  DECLARATION,
  GUARD,
  GUARD_FILE,
  GUARD_YAML,
  PROOF_B,
  PROOF_B_FILE,
  PROVED,
  RECORD,
  RECORD_FORMAT,
  RECORD_WRITTEN,
  SPEC,
  SPEC_FILE,
  TRANSLATION_A,
  TRANSLATION_B,
  lineOf,
  read,
  spex,
  swap,
  useFixture,
  write,
} from "./guards-fixture.test.js";
import {
  DIFFERING_B,
  FAULTS_NOT_RUN_AGAIN,
  NOT_RUN_AGAIN,
  asUnchanged,
  codeMap,
  faultTried,
  faultsOf,
  fourLines,
  mapDigest,
  modelMap,
  recordOf,
  recordStat,
  recordText,
  recorded,
  rerun,
  saysThenFour,
} from "./guards-record-fixture.test.js";

useFixture();

const USAGE = "Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]";

/** A comment line added after a TLA+ file's `EXTENDS` line. */
function commented(text: string, extends_: string): string {
  return swap(text, `${extends_}\n`, `${extends_}\n\\* A comment.\n`);
}

/** The block holds no `Check record:` line. */
function noRecordLine(lines: string[]): void {
  assert.ok(!lines.some((line) => line.startsWith("  Check record:")), `no Check record line:\n${lines.join("\n")}`);
}

describe("spex verify: what a change to the model since the check record touches (guards-66)", { concurrency: 2 }, () => {
  it("with nothing done and --full, every step runs and the record is left as it was", async () => {
    const dir = await recorded();
    const before = recordStat(dir);
    const ran = await rerun(dir, ["--full"]);
    saysThenFour(ran.lines, null, PROVED);
    if (PROVED) {
      noRecordLine(ran.lines);
      assert.ok(recordStat(dir)?.bytes.equals(before?.bytes ?? Buffer.alloc(0)), "the record's bytes as they were");
    }
  });

  it("a comment added to a translation, a proof file, the guard file or binding.yaml touches the model, one in each run", async () => {
    const changes = [
      { [A]: commented(TRANSLATION_A, "EXTENDS Declaration, Naturals, FiniteSets") },
      { [PROOF_B_FILE]: commented(PROOF_B, "EXTENDS SpexStatements_b, TLAPS") },
      { [GUARD_FILE]: `${GUARD_YAML}# A comment.\n` },
      { [DECLARATION]: `${BINDING_YAML}# A comment.\n` },
    ];
    for (const change of changes) {
      const dir = await recorded();
      for (const [path, text] of Object.entries(change)) write(dir, path, text);
      const ran = await rerun(dir);
      saysThenFour(ran.lines, null, PROVED);
      faultTried(ran.lines);
      if (PROVED) {
        assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
        assert.equal(recordOf(dir)?.model?.sha256, mapDigest(modelMap(dir)), `the model digest is that of the files as they stand: ${Object.keys(change)[0]}`);
        assert.equal(recordOf(dir)?.faults?.sha256, faultsOf(dir), `the faults digest taken anew: ${Object.keys(change)[0]}`);
      }
    }
  });

  it("a third translation, untracked and named in a committed .gitignore, touches the model", async () => {
    const dir = await recorded({ ".gitignore": "guards/lock-9/translations/c.tla\n" });
    write(dir, "guards/lock-9/translations/c.tla", TRANSLATION_B.replace("---- MODULE b ----", "---- MODULE c ----"));
    saysThenFour((await rerun(dir)).lines, null, false);
  });

  it("a word of the item the rule cites changed touches the model and is not approved, the record's code part kept and no faults part", async () => {
    const dir = await recorded();
    const code = recordOf(dir)?.code;
    write(dir, SPEC_FILE, swap(SPEC, "who comes first", "who stands first"));
    const ran = await rerun(dir);
    saysThenFour(ran.lines, null, PROVED);
    assert.equal(ran.lines[3], "  Approval: not approved — changed: item lock-4", ran.stdout);
    if (PROVED) assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.deepEqual(recordOf(dir)?.code, code, "the code part as it was");
    assert.equal(recordOf(dir)?.faults, undefined, "no faults part");
  });

  it("a word changed of another item of the package file that neither item cites is no change", async () => {
    const other = swap(SPEC, "## Verification\n", "### lock-5\n\nWhen the lock is reset, the lock shall be free.\n\n## Verification\n");
    const dir = await recorded({ [SPEC_FILE]: other });
    write(dir, SPEC_FILE, swap(other, "shall be free", "shall be open"));
    asUnchanged((await rerun(dir)).lines);
  });

  it("another Spex version reuses the model without TLAPM, tests the code and takes the kept faults from the record", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    assert.ok(record?.model);
    const text = recordText({ ...record, model: { ...record.model, spex: "0.0.1" } });
    write(dir, RECORD, text);
    const ran = await rerun(dir, [], { env: { SPEX_TLAPM: null } });
    asUnchanged(ran.lines);
    assert.ok(ran.lines.includes(CODE_OK), ran.stdout);
    assert.ok(ran.lines.includes(FAULTS_NOT_RUN_AGAIN), ran.stdout);
    assert.equal(ran.code, 0);
    assert.equal(read(dir, RECORD), text);
  });

  it("format 1 requires fresh checks even with matching digests and Spex version", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    assert.ok(record?.model);
    write(dir, RECORD, recordText({ ...record, format: 1 }));
    const ran = await rerun(dir);
    assert.ok(ran.lines.includes(`  Check record: cannot be read — ${RECORD}: format must be 2`), ran.stdout);
    saysThenFour(ran.lines, null, PROVED);
    if (PROVED) assert.deepEqual(recordOf(dir), record);
  });

  it("the record's tlc and proofs changed to other versions: as with nothing done, the record left with them", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    assert.ok(record?.model !== undefined);
    const text = recordText({ ...record, model: { ...record.model, tlc: "0.1", proofs: "0000000" } });
    write(dir, RECORD, text);
    asUnchanged((await rerun(dir)).lines);
    assert.equal(read(dir, RECORD), text);
  });

  it("the record's model part removed: every step runs, the kept fault is tried and the record is written with its three parts", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    write(dir, RECORD, recordText({ code: record?.code, faults: record?.faults, format: RECORD_FORMAT }));
    const ran = await rerun(dir);
    saysThenFour(ran.lines, null, PROVED);
    faultTried(ran.lines);
    if (PROVED) {
      assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
      assert.deepEqual(recordOf(dir), record);
    }
  });

  it("the record's code part removed: the model and kept faults are taken from it, and the record is written with its three parts", async () => {
    const dir = await recorded();
    const record = recordOf(dir);
    write(dir, RECORD, recordText({ model: record?.model, faults: record?.faults, format: RECORD_FORMAT }));
    const ran = await rerun(dir);
    assert.ok(!ran.lines.some((line) => line.startsWith("  Not brought")), ran.stdout);
    assert.ok(ran.lines.includes(NOT_RUN_AGAIN), ran.stdout);
    assert.ok(ran.lines.includes(FAULTS_NOT_RUN_AGAIN), ran.stdout);
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.deepEqual(recordOf(dir), record);
    assert.equal(recordOf(dir)?.code?.sha256, mapDigest(codeMap(dir)));
  });

  it("a record that is not JSON, and one holding a key it may not hold, cannot be read, one in each run", async () => {
    for (const [text, why] of [
      ["{ not json\n", "not readable as JSON"],
      [`${JSON.stringify({ format: RECORD_FORMAT, when: "now" })}\n`, ""],
    ]) {
      const dir = await recorded();
      write(dir, RECORD, text);
      const ran = await rerun(dir);
      const cannot = ran.lines.findIndex((line) => line.startsWith(`  Check record: cannot be read — ${RECORD}: `));
      assert.ok(cannot >= 0, ran.stdout);
      if (why !== "") assert.equal(ran.lines[cannot], `  Check record: cannot be read — ${RECORD}: ${why}`);
      else assert.match(ran.lines[cannot], /when/);
      assert.ok(ran.lines[cannot - 1].startsWith("  Approval: ") || ran.lines[cannot - 1].startsWith("    "), ran.stdout);
      if (PROVED) assert.equal(ran.lines[cannot + 1], RECORD_WRITTEN, ran.stdout);
      saysThenFour(ran.lines, null, PROVED);
    }
  });

  it("translation b changed so that the translations differ: Inconclusive, and a record holding its code part alone", async () => {
    const dir = await recorded();
    const code = recordOf(dir)?.code;
    write(dir, B, DIFFERING_B);
    const ran = await rerun(dir);
    fourLines(ran.lines, false);
    assert.equal(lineOf(ran.lines, "  Result:"), "  Result: Inconclusive");
    assert.ok(ran.lines.includes(RECORD_WRITTEN), ran.stdout);
    assert.deepEqual(recordOf(dir), { code, format: RECORD_FORMAT });
  });

  it("a guard file that is not YAML: the guard's name and its Cannot be checked line alone, and the record left as it was", async () => {
    const dir = await recorded();
    const before = read(dir, RECORD);
    write(dir, GUARD_FILE, "format: [\n");
    const ran = await rerun(dir);
    assert.equal(ran.lines[0], GUARD, ran.stdout);
    assert.ok(ran.lines[1].startsWith("  Cannot be checked — "), ran.stdout);
    assert.ok(ran.lines.slice(2).every((line) => line.startsWith("    ")), ran.stdout);
    assert.equal(ran.code, 1);
    assert.equal(read(dir, RECORD), before);
  });

  it("--since is an option the command does not take", async () => {
    const dir = await recorded();
    const ran = await spex(dir, ["verify", "--since", "HEAD"], { env: { SPEX_AGENT: null } });
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, "");
    assert.equal(ran.stderr, `spex verify: unknown option --since\n${USAGE}\n`);
  });
});
