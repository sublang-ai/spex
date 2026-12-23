// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { describe, it } from 'node:test';
import {
  B, DECLARATION, GUARD_FILE, MODULE, PROOF_B_FILE, SRC,
} from '../../../dist/guards/guards-fixture.test.js';
import { LINKED_FILE, ROOT_FILE, probe } from './probe.mjs';

const editions = ['original', 'edited'];
const run = (compared, loaded, left, cause = 'passes', more = {}) => ({ compared, loaded, left, full: false, cause, ...more });
const stable = (files, cause, more) => run(files, files, files, cause, more);
const FULL = { full: true };

// Each sequence has a project of its own, so three run at once, each
// with a process of its copy beside this one.
describe('successive runs of spex verify on one guard', { concurrency: 3 }, () => {
  // Begin with no record or one written by a real earlier run. Edit
  // the kept fault at every moment and give every finding.
  for (const prior of [null, ...editions]) {
    for (const full of [false, true]) {
      for (const compared of editions) {
        for (const loaded of editions) {
          for (const left of editions) {
            for (const cause of ['uncaught', 'unapproved', 'passes']) {
              const title = `${full ? 'full' : 'ordinary'} run after ${prior ?? 'no record'}, ${compared} / ${loaded} / ${left}, ${cause}`;
              it(title, t => probe(t, [...(prior ? [stable(prior)] : []), run(compared, loaded, left, cause, { full })]));
            }
          }
        }
      }
    }
  }

  // The other causes of the findings 0 and 1.
  for (const prior of [null, 'original']) {
    for (const full of [false, true]) {
      for (const left of editions) {
        for (const cause of ['unreproduced', 'failing', 'differs']) {
          const title = `${full ? 'full' : 'ordinary'} run after ${prior ?? 'no record'}, original / original / ${left}, ${cause}`;
          it(title, t => probe(t, [...(prior ? [stable(prior)] : []), run('original', 'original', left, cause, { full })]));
        }
      }
    }
  }

  // What a run leaves, as the runs after it meet it.
  for (const cause of ['uncaught', 'unreproduced', 'failing', 'unapproved', 'differs']) {
    it(`runs around a full one, ${cause}`, t => probe(t, [
      stable('original'), stable('original', cause), stable('original', cause, FULL),
      stable('original', cause), stable('original'), stable('original'),
    ]));
  }

  // The other inputs, one at a time.
  for (const path of [B, PROOF_B_FILE, GUARD_FILE, DECLARATION, MODULE, SRC, ROOT_FILE, LINKED_FILE]) {
    const copied = [DECLARATION, MODULE, SRC, ROOT_FILE, LINKED_FILE].includes(path);
    // An edit of a file every copy holds comes after the last copy, or
    // after the first, which has the kept fault's copy refused.
    const after = { full: true, late: copied };
    it(`edits to ${path}`, t => probe(t, [
      stable('original'), stable('original'), run('original', 'edited', 'edited'), stable('edited'),
      run('edited', 'original', 'original'), run('original', 'original', 'edited', 'passes', after), stable('original'),
    ], path));
    it(`an edit to ${path} during the first run`, t => probe(t, [
      run('original', 'original', 'edited', 'passes', after), stable('edited'), stable('original'),
    ], path));
    if (copied) {
      it(`an edit to ${path} between the copies`, t => probe(t, [
        run('original', 'original', 'edited', 'moved'), stable('original'),
        run('original', 'original', 'edited', 'moved'), run('original', 'original', 'edited', 'moved', FULL),
      ], path));
    }
  }
});
