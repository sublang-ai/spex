// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project } from './probe.mjs';

const WORDS = ['first', 'second'];
const APPROVED = [null, ...WORDS];
const DURING = [null, ...WORDS];
const FULL = [false, true];
const told = value => value ?? 'none';

// How a tool or a copy lets each condition fall short.
const CAUSES = {
  cases: ['allowed', 'refused', 'stopped'],
  agreement: ['differ', 'stopped'],
  result: ['proofs', 'broken', 'unapplied', 'unfinished', 'differs', 'violated', 'judging', 'tests'],
  caught: ['harmless', 'stopped'],
  reproduced: ['elsewhere'],
};
// Those a run that takes the model's checks from the record can meet.
const REUSED = {
  result: ['unfinished', 'differs', 'violated', 'judging', 'tests'],
  caught: CAUSES.caught,
  reproduced: CAUSES.reproduced,
};
const single = causes => Object.entries(causes).flatMap(([condition, how]) => how.map(cause => ({ [condition]: cause })));
const list = causes => Object.entries(causes).map(([condition, cause]) => `${condition} (${cause})`).join(' and ') || 'nothing';
const needsTests = causes => causes.result === 'tests';

// Approve `approved`, then leave `standing` in the project. Words the
// project already holds are not written again.
async function prepare(guard, approved, standing, now = 'first') {
  if (approved !== null) {
    if (now !== approved) guard.reword(approved);
    await guard.approve();
    now = approved;
  }
  if (now !== standing) guard.reword(standing);
}

// The steps the cases name, and longer histories around them.
const approve = during => guard => guard.approve(during);
const reword = to => guard => guard.reword(to);
const verify = options => guard => guard.verify(options);
const HISTORIES = {
  'approved and complete': [approve(), verify()],
  'other words than those approved': [approve(), reword('second'), verify(), verify()],
  'approved words brought back': [approve(), reword('second'), reword('first'), verify(), reword('second'), verify(), reword('first'), verify()],
  'never approved, checked twice, then in full': [verify(), verify(), verify({ full: true }), verify()],
  'never approved, reworded between runs': [verify(), reword('second'), verify(), verify(), reword('first'), verify()],
  'words changed during a run': [approve(), verify({ during: 'second' }), verify(), reword('first'), verify()],
  'words changed during a run and back in the next': [approve(), verify(), verify({ during: 'second' }), verify({ during: 'first' })],
  'words changed during the review': [approve('second'), verify(), verify(), reword('first'), verify()],
  'words written again during the review': [approve('first'), verify()],
  'approved again during a change': [approve(), reword('second'), approve('first'), verify(), reword('second'), verify()],
  'approved again with nothing changed': [approve(), approve('second'), verify(), approve(), verify()],
  'approval moved to other words': [approve(), verify(), reword('second'), verify(), approve(), verify(), reword('first'), verify()],
  'approved after a run found it not approved': [verify(), approve(), verify(), verify()],
  'words changed during a run, then approved': [verify(), verify({ during: 'second' }), approve(), verify({ during: 'second' }), verify({ during: 'first' })],
};
for (const [title, steps] of Object.entries(HISTORIES)) {
  test(title, async t => {
    const guard = project(t);
    for (const step of steps) await step(guard);
  });
}

test('approved, the copy times out after reporting completion', async t => {
  const guard = project(t, { slowExit: true });
  await guard.approve();
  const { trials } = await guard.verify({ causes: { result: 'slowExit' } });
  assert.equal(trials, 1);
});

test('approved and checked, then with everything taken from the check record', async t => {
  const guard = project(t);
  await guard.approve();
  await guard.verify();
  assert.deepEqual(await guard.verify(), { reused: true, trials: 0 });
  guard.reword('second');
  guard.reword('first');
  assert.deepEqual(await guard.verify({ during: 'first' }), { reused: true, trials: 0 });
});

// Each cause alone on an approved guard, in its first run, then on the
// next runs once it is gone.
for (const causes of single(CAUSES)) {
  test(`approved, a first run with ${list(causes)} short, then none`, async t => {
    const guard = project(t, { tests: needsTests(causes) });
    await guard.approve();
    await guard.verify({ causes });
    await guard.verify();
  });
}
// The same after a run that passed, whose record holds every part.
for (const causes of single(REUSED)) {
  test(`approved and checked, then a run with ${list(causes)} short`, async t => {
    const guard = project(t, { tests: needsTests(causes) });
    await guard.approve();
    await guard.verify();
    const { reused } = await guard.verify({ causes });
    assert.ok(reused, 'the model is not checked again');
  });
}

// Conditions found short together: a check that is clean beside
// another that is not says nothing for the guard.
const TOGETHER = [
  { cases: 'allowed', agreement: 'differ' },
  { cases: 'stopped', agreement: 'stopped' },
  { cases: 'refused', result: 'broken' },
  { cases: 'allowed', result: 'unfinished' },
  { agreement: 'differ', result: 'unapplied' },
  { agreement: 'stopped', result: 'broken' },
  { cases: 'refused', agreement: 'differ', result: 'unfinished' },
  { result: 'proofs', caught: 'harmless' },
  { result: 'judging', caught: 'stopped' },
  { result: 'tests', caught: 'harmless' },
  { result: 'proofs', reproduced: 'elsewhere' },
  { result: 'tests', reproduced: 'elsewhere' },
  { caught: 'harmless', reproduced: 'alone' },
  { caught: 'stopped', reproduced: 'elsewhere' },
  { result: 'proofs', caught: 'harmless', reproduced: 'alone' },
];
for (const causes of TOGETHER) {
  test(`approved, a first run with ${list(causes)} short`, async t => {
    const guard = project(t, { tests: needsTests(causes) });
    await guard.approve();
    await guard.verify({ causes });
  });
}
for (const causes of TOGETHER.filter(({ cases, agreement, result }) => !cases && !agreement && result !== 'proofs')) {
  test(`approved and checked, then a run with ${list(causes)} short`, async t => {
    const guard = project(t, { tests: needsTests(causes) });
    await guard.approve();
    await guard.verify();
    const { reused } = await guard.verify({ causes });
    assert.ok(reused, 'the model is not checked again');
  });
}

// Every approval, with the words standing and changed during the run,
// in a first run and in one after a record of the words it loads, each
// with nothing short and with single conditions in turn.
let turn = 0;
function next(causes) {
  const free = single(causes).filter(cause => !needsTests(cause));
  return free[turn++ % free.length];
}
for (const approved of APPROVED) {
  for (const standing of WORDS) {
    for (const during of DURING) {
      for (const full of FULL) {
        const state = `${told(approved)} approved, ${standing} standing, ${told(during)} during ${full ? 'a full' : 'the'} run`;
        for (const causes of [{}, next(CAUSES)]) {
          test(`${state}, first run, ${list(causes)} short`, async t => {
            const guard = project(t);
            await prepare(guard, approved, standing);
            await guard.verify({ full, during, causes });
          });
        }
        for (const causes of [{}, next(full ? CAUSES : REUSED)]) {
          test(`${state}, after a check record, ${list(causes)} short`, async t => {
            const guard = project(t);
            const loads = during ?? standing;
            if (loads !== 'first') guard.reword(loads);
            await guard.verify();
            await prepare(guard, approved, standing, loads);
            const { reused } = await guard.verify({ full, during, causes });
            assert.equal(reused, !full, 'the model is taken from the record, or checked in full');
          });
        }
      }
    }
  }
}
