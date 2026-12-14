// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { B, DECLARATION, GUARD_FILE, SPEC_FILE } from '../../../dist/guards/guards-fixture.test.js';
import { probe } from './probe.mjs';
import { causes } from './tools.mjs';

const editions = ['original', 'edited'];
const stable = files => ({ initial: files, loaded: files, final: files, full: false, outcome: 2 });

// Begin with no record or one written by a real earlier run. Exercise
// every timing of an edit and every response from the tools, outcome 0
// with each of its causes.
const responses = [...causes.map(cause => ({ outcome: 0, cause })), { outcome: 1 }, { outcome: 2 }];

for (const prior of [null, ...editions]) {
  for (const full of [false, true]) {
    for (const initial of editions) {
      for (const loaded of editions) {
        for (const final of editions) {
          for (const { outcome, cause } of responses) {
            const title = `${full ? 'full' : 'ordinary'} run after ${prior ?? 'no entry'}, ${initial} / ${loaded} / ${final}, outcome ${outcome}${cause ? ` (${cause})` : ''}`;
            test(title, async t => {
              const runs = prior ? [stable(prior)] : [];
              runs.push({ initial, loaded, final, full, outcome, cause });
              const result = (await probe(t, runs)).at(-1);
              if (full || prior !== loaded) assert.equal(result.skipped, false);
              if (outcome !== 2 && !result.skipped) assert.equal(result.recorded, null);
            });
          }
        }
      }
    }
  }
}

for (const file of [B, GUARD_FILE, DECLARATION, SPEC_FILE]) {
  test(`check edits to ${file} on both sides of loading and then reuse`, async t => {
    const first = stable('original');
    const second = stable('edited');
    const results = await probe(t, [first, { ...second, initial: 'original', final: 'original' }, second, second], file);
    assert.deepEqual(results, [
      { skipped: false, recorded: 'original' },
      { skipped: false, recorded: 'original' },
      { skipped: false, recorded: 'edited' },
      { skipped: true, recorded: 'edited' },
    ]);
  });
}
