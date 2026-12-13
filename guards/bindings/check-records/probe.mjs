// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  A, B, DECLARATION, FAULT_FILE, FILES, GUARD_FILE, MODULE, PROOF_A_FILE,
  PROOF_B_FILE, SPEC_FILE, read, write,
} from '../../../dist/guards/guards-fixture.test.js';
import { mapDigest, recordOf } from '../../../dist/guards/guards-record-fixture.test.js';
import { check } from './tools.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');

// Identify each edition from the lock fixture itself. Do not use the
// checker's inputs, digest or approval record to identify an edition.
function digest(files) {
  const labels = {
    'guard.yaml': hash(files[GUARD_FILE]),
    'binding.yaml': hash(files[DECLARATION]),
  };
  for (const path of [A, B, PROOF_A_FILE, PROOF_B_FILE]) {
    labels[path.slice('guards/lock-9/'.length)] = hash(files[path]);
  }
  for (const item of files[SPEC_FILE].split(/\n(?=##)/)) {
    const id = /^### (lock-\d+)/.exec(item)?.[1];
    if (id) labels['item ' + id] = hash(item.trimEnd());
  }
  assert.equal(Object.keys(labels).length, 9);
  return mapDigest(labels);
}

function edit(path) {
  const text = FILES[path];
  if (path === SPEC_FILE) return text.replace('who comes first', 'who stands first');
  if (path === GUARD_FILE) return text.replace('seconds: 60', 'seconds: 61');
  if (path.endsWith('.yaml')) return text + '# Edited.\n';
  return text.replace('====\n', '\\* Edited.\n====\n');
}

let sequences = 0;

// The tests run serially. Each sequence has its own project. Only
// checkGuard writes checked.json, including the entry for a later run.
export async function probe(t, runs, path = PROOF_B_FILE) {
  const root = mkdtempSync(join(tmpdir(), 'spex-check-record-'));
  const seq = String(++sequences);
  let n = 0;
  function line(spex, fields = {}) {
    if (!process.env.SPEX_RECORDS) return;
    const file = join(process.env.SPEX_RECORDS, process.pid + '.jsonl');
    appendFileSync(file, JSON.stringify({ spex, seq, n: n++, ...fields }) + '\n');
  }
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    line('end');
  });
  // No inner module or fault. This isolates the model part, which a
  // guard can earn before it has a working binding or approval.
  for (const [file, text] of Object.entries(FILES)) {
    if (file !== MODULE && file !== FAULT_FILE) write(root, file, text);
  }
  const edited = edit(path);
  const names = new Map([
    [digest(FILES), 'original'],
    [digest({ ...FILES, [path]: edited }), 'edited'],
  ]);
  assert.equal(names.size, 2);
  function place(edition) {
    const contents = edition === 'original' ? FILES[path] : edited;
    write(root, path, contents);
    assert.equal(read(root, path), contents);
  }
  line('start', { test: t.name });
  const results = [];
  for (const { initial, loaded, final, full, outcome, cause } of runs) {
    place(initial);
    line('record', { event: 'begin', params: { files: initial, full } });
    const skipped = await check(root, {
      full, outcome, cause,
      beforeLoad() { place(loaded); },
      afterLoad(guard) {
        // Check that the editor acted at the intended boundary.
        const text = loaded === 'original' ? FILES[path] : edited;
        if (path === SPEC_FILE) assert.ok(text.includes(guard.items.cited[0].text));
        else if (path === DECLARATION) assert.equal(guard.binding.loaded[path], hash(text));
        else if (path === GUARD_FILE) assert.equal(guard.limits.seconds, loaded === 'original' ? 60 : 61);
        else {
          const input = [...guard.translations, ...guard.proofs].find(f => f.file === path);
          assert.equal(input.text, text);
        }
        place(final);
      },
    });
    line('record', { event: 'load', params: { files: loaded }, effect: { skipped } });
    const sha = recordOf(root)?.model?.sha256;
    // Keep an unfamiliar digest visible to TLC as a distinct value.
    const recorded = sha === undefined ? null : names.get(sha) ?? sha;
    line('record', { event: 'finish', params: { files: final, outcome }, effect: { recorded } });
    results.push({ skipped, recorded });
  }
  return results;
}
