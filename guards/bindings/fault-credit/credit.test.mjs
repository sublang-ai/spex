// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CODE, SPEC_FILE, SRC, TRANSLATION_A, TRANSLATION_B, WAITS, swap,
} from '../../../dist/guards/guards-fixture.test.js';
import {
  BOTH, PBINDING_YAML, PDECLARATION, PGUARD, PGUARD_FILE, PROBE, PROBE_MJS,
  PSPEC, TESTS, TESTS_LINE, PROBES_LINE,
} from '../../../dist/guards/guards-probes-fixture.test.js';
import { probe } from './probe.mjs';

const target = 'Cy gets a held lock';
const third = 'export const callers = ["cy"];';
const transfer = 'if (who === "cy") { lock.holder = who; return true; } return false;';

// Each fixture patch changes the lock's behavior and, where needed,
// the requests made by its callers. Never patch the recorder.
function fault(body, callers = ['cy']) {
  return `--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -13,1 +13,1 @@
-  return false;
+  ${body}
@@ -20,1 +20,1 @@
-${third}
+export const callers = ${JSON.stringify(callers)};
`;
}

// Both readings of the lock rule allow a grant of a held lock while
// "zed", a user outside the declared ones, waits. Every declared effect
// of the forbidden case's last step stays forbidden, so the cases hold
// without the code, and a copy that grants Cy with zed waiting gives a
// result that matches every stated field and that the rule allows.
const ALLOWED = 'Shall(s, e, f) == (~f.granted \\/ "zed" \\in f.waiting)';

// The installed lock fixture, with one permitted and one forbidden
// case. Only one copy introduces a fourth user. There both readings
// of the lock rule must judge every sequence (guards-61).
function fixture(faults) {
  const files = {
    [SRC]: CODE + third + '\n',
    [SPEC_FILE]: PSPEC.slice(0, PSPEC.lastIndexOf('- forbidden')) +
      `- forbidden — ${target}: Ann gets the lock, Bob asks and waits alone, then Cy gets it while Ann remains the holder.\n`,
    [PGUARD_FILE]: `format: 1
binding: lock-tests
limits: { seconds: 60 }
cases:
  - case: ${WAITS}
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
      - { event: take, params: { who: bob }, effect: { granted: false, holder: ann, waiting: [bob] } }
  - case: ${target}
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
      - { event: take, params: { who: bob }, effect: { waiting: [bob] } }
      - { event: take, params: { who: cy }, effect: { granted: true, holder: ann } }
`,
    [PDECLARATION]: swap(swap(PBINDING_YAML, TESTS_LINE, `tests: [node, ${TESTS}]`), PROBES_LINE, `probes: [${PROBE}, ${TESTS}]`),
    [PROBE]: PROBE_MJS,
    [TESTS]: `import { create, take, callers } from '../src/lock.mjs';
import { begin, record, end } from './lock-probe.mjs';

function run(index, names) {
  const lock = create();
  lock.index = index;
  const seq = begin('lock ' + index);
  for (const who of names) {
    const granted = take(lock, who);
    record(seq, 'take', { who }, { granted, holder: lock.holder, waiting: lock.waiting });
  }
  end(seq);
}

run(-1, ['ann', 'bob']);
callers.forEach((who, i) => run(i, who === 'zed' ? [who] : ['ann', 'bob', who]));
`,
    [`guards/${PGUARD}/translations/a.tla`]: swap(TRANSLATION_A, 'Shall(s, e, f) == ~f.granted', ALLOWED),
    [`guards/${PGUARD}/translations/b.tla`]: swap(swap(TRANSLATION_B, 'While(s, e) == Holder(s) # Missing',
      'While(s, e) == ~("zed" \\in User /\\ e.who = "cy") /\\ Holder(s) # Missing'), 'Shall(s, e, f) == ~f.granted', ALLOWED),
  };
  for (const [name, patch] of Object.entries(faults)) files[`guards/${PGUARD}/faults/${name}.patch`] = patch;
  return files;
}

test('credit on separate lock copies', async t => {
  const files = fixture({
    disputed: fault('return who === "cy";', ['cy', 'zed']),
    early: fault('return true;'),
    empty: fault('return true;', []),
    holder: fault(transfer),
    missing: fault('if (who === "bob") lock.waiting = []; return who === "cy";'),
    refusal: fault('if (who === "cy") lock.waiting.pop(); return false;'),
    repeat: fault('if (lock.asked) return true; lock.asked = true; return false;', ['bob']),
    split: fault('if (lock.index === 0) return true; ' + transfer, ['cy', 'cy']),
    // Every stated field matches, but TLC says "differs" at Cy's grant
    // under both readings: the rule allows it while zed waits.
    unforbidden: fault('if (who === "cy") { lock.waiting.push("zed"); return true; } return false;'),
    // Keep the qualifying faults last. The only transition from a
    // qualifying copy to an unqualified one is recorded below in full.
    valid: fault('return who === "cy";'),
    'valid-later': fault('if (lock.index === 0 && who === "cy") lock.holder = who; return who === "cy";', ['cy', 'cy']),
    // The first sequence qualifies. On later attempts Bob asks again
    // and Cy is refused normally. Neither may undo the earlier credit.
    'valid-many': fault('return lock.index === 0 && who === "cy";', ['cy', 'bob', 'cy']),
  });
  const report = await probe(t, files, [
    ['disputed'], ['early'], ['empty'], ['holder'], ['missing'], ['refusal'],
    ['repeat'], ['split'], ['unforbidden'], ['valid'], ['valid-later'], ['valid-many'],
  ]);
  assert.deepEqual(report.forbidden[0].by.map(entry => entry.fault), ['valid', 'valid-later', 'valid-many']);
  assert.match(report.forbidden[0].by[1].sequence, /"lock 1"/);
  assert.ok(report.faults.find(f => f.name === 'disputed').dispute);
});

test('credit from the module and the next copy', async t => {
  const files = fixture({
    fallback: fault('if (lock.index === undefined && who === "cy") lock.holder = who; return who === "cy";'),
    grant: fault('return who === "cy";', []),
    transfer: fault(transfer, []),
  });
  const report = await probe(t, { ...files, ...BOTH }, [['fallback'], ['grant', 'transfer']]);
  const [fallback, ...rest] = report.forbidden[0].by;
  assert.equal(fallback.fault, 'fallback');
  assert.match(fallback.sequence, /"lock 0"/);
  assert.deepEqual(rest, [{ fault: 'grant', sequence: `the module, the forbidden case "${target}"` }]);
});
