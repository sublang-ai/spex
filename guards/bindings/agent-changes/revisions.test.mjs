// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The runs of guards-82: each test is one sequence of records, written
// by probe.mjs. What the run said is judged by TLC against the model;
// a test here asserts only that the fixture did what it was meant to.
import { before, test } from 'node:test';
import { useFixture } from '../../../dist/guards/guards-fixture.test.js';
import { prepare, probe } from './probe.mjs';

useFixture();
before(prepare);

// Each run: what the stand-in changes (`code`, `fault`, `ownItem`,
// `otherItem`, `approval`), whether the guard's kept fault no longer
// applies before it (`broken`) and what a process it left changes late.
const runs = [
  // The cases of guards-82, in their order.
  ['nothing revised', {}],
  ['repair a broken kept fault and commit the check record', { broken: true, fault: true }],
  ['commit a change to the guard\'s code', { code: 'own' }],
  ['rewrite the kept fault that still applies', { fault: true }],
  ['commit the approved rule over a rule changed in the commit alone', { ownItem: 'commit' }],
  ['change the rule of the guard outside the run', { otherItem: true }],
  ['rewrite the approval record, its digests unchanged', { approval: 'rewrite' }],
  ['change the other rule and approve it', { otherItem: true, approval: 'sign' }],
  ['edit the approval record after the command returned', { late: 'approval' }],
  ['commit a change to the code after the command returned', { late: 'code' }],
  // Each other kind of change alone.
  ['leave a broken kept fault alone', { broken: true }],
  ['commit a change to code only the other guard depends on', { code: 'other' }],
  ['change a case of the guard', { ownItem: 'case' }],
  ['change an item the rule cites', { ownItem: 'cited' }],
  ['change the rule and approve it', { ownItem: 'rule', approval: 'sign' }],
  ['rewrite the other guard\'s approval record', { approval: 'other' }],
  // Two or three changes together. A late change needs the lock's code
  // validated after the command, so none follows a change that stops
  // the guard's checks.
  ['repair the kept fault and rewrite the approval record', { broken: true, fault: true, approval: 'rewrite' }],
  ['repair the kept fault and change a case', { broken: true, fault: true, ownItem: 'case' }],
  ['repair the kept fault and change the other rule', { broken: true, fault: true, otherItem: true }],
  ['repair the kept fault, then commit code late', { broken: true, fault: true, late: 'code' }],
  ['change the code over a broken kept fault', { broken: true, code: 'own' }],
  ['change the other rule over a broken kept fault', { broken: true, otherItem: true }],
  ['edit the approval record late over a broken kept fault', { broken: true, late: 'approval' }],
  ['change the code and rewrite the kept fault', { code: 'own', fault: true }],
  ['change the code and a case', { code: 'own', ownItem: 'case' }],
  ['rewrite the kept fault and change the other rule', { fault: true, otherItem: true }],
  ['rewrite the kept fault and the other approval record', { fault: true, approval: 'other' }],
  ['change a cited item and the other rule', { ownItem: 'cited', otherItem: true }],
  ['change the other rule, then edit the approval record late', { otherItem: true, late: 'approval' }],
  ['rewrite the approval record, then commit code late', { approval: 'rewrite', late: 'code' }],
  ['change a case, then commit code late', { ownItem: 'case', late: 'code' }],
  ['rewrite the other approval record, then edit this one late', { approval: 'other', late: 'approval' }],
];

for (const [name, action] of runs) test(name, async (t) => { await probe(t, action); });
