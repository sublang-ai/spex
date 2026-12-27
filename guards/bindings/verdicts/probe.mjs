// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  APPROVAL, BINDING_YAML, CODE, DECLARATION, FAULT, FILES, GUARD, GUARD_FILE, GUARD_YAML, MODULE, OTHER_FAULT, SLOW_EXIT, SPDX,
  SPEC, SPEC_FILE, SRC, TRANSLATION_A, WAITING_FAULT, block, read, swap, write,
} from '../../../dist/guards/guards-fixture.test.js';
import { STOPPED, begin, command, found } from './tools.mjs';

// The rule's item in its two wordings, all else of the spec the same.
const PHRASES = { first: 'refuse the taker', second: 'decline the taker' };
const SPECS = { first: SPEC, second: swap(SPEC, PHRASES.first, PHRASES.second) };

// The second guard, before the first in name order. It has a rule of
// its own and only what a run needs to check it.
const OTHER = 'bolt-2';
const OTHER_FILES = {
  'specs/packages/bolt.md': `${SPDX}
# bolt: A Free Lock Goes to Its Taker

## Intent

This package defines whom a free lock goes to.

## External Behavior

### bolt-1

When a user takes the free lock, the lock shall pass to that user.

## Verification

### ${OTHER}

When \`spex verify\` checks the lock, it shall find that its taker gets it [[bolt-1](#bolt-1)], reading the rule by these cases:

- permitted — a taker gets it: ann takes the free lock and gets it;
- forbidden — a taker is refused: ann takes the free lock and is refused.
`,
  [`guards/${OTHER}/guard.yaml`]: `format: 1
binding: lock
limits: { seconds: 60 }
cases:
  - case: a taker gets it
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
  - case: a taker is refused
    steps:
      - { event: take, params: { who: ann }, effect: { granted: false } }
`,
  [`guards/${OTHER}/translations/a.tla`]: TRANSLATION_A,
};

// The project's own tests, where a sequence has them: a probe that
// records two takes and ends with status 0, or with status 1.
const TESTS = 'src/takes.mjs';
const WITH_TESTS = swap(BINDING_YAML, 'files:\n  - src\n', `files: [src]\nprobes: [${TESTS}]\ntests: [node, ${TESTS}]\n`);
const TAKES = `import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { create, take } from "./lock.mjs";
const lock = create();
const line = fields => appendFileSync(join(process.env.SPEX_RECORDS, "takes.jsonl"), JSON.stringify({ seq: "1", ...fields }) + "\\n");
line({ spex: "start", n: 0 });
["ann", "bob"].forEach((who, at) => {
  const granted = take(lock, who);
  line({ spex: "record", n: at + 1, event: "take", params: { who }, effect: { granted, holder: lock.holder, waiting: lock.waiting } });
});
line({ spex: "end", n: 3 });
`;

// What is in the project for a condition to fall short. The lock as it
// stands passes to the last waiting user, which the rule allows and
// the model does not give; or it grants a third user's take, which the
// rule forbids.
const CODES = {
  differs: swap(CODE, 'lock.waiting.shift()', 'lock.waiting.pop()'),
  violated: swap(CODE, 'if (lock.holder === null) {', 'if (lock.holder === null || lock.waiting.length === 2) {'),
};
const FAULTS = `guards/${GUARD}/faults`;
// The kept faults: `grants-twice` breaks the rule at the forbidden
// case, `waiting-take` breaks it elsewhere, `last-waiting` nowhere.
function faultsFor({ caught, reproduced }) {
  const faults = reproduced === 'alone' ? {} : reproduced ? { 'waiting-take': WAITING_FAULT } : { 'grants-twice': FAULT };
  if (caught === 'harmless') faults['last-waiting'] = OTHER_FAULT;
  if (caught === 'stopped') faults[STOPPED] = WAITING_FAULT;
  return faults;
}

// Run one of the two commands in the project, with what it prints.
// `hear` is called with all it has printed, after each piece and
// before the command goes on. The test runner writes bytes, the
// commands write text: only text is taken.
async function spex(root, name, words, hear) {
  const { stdout } = process;
  const from = process.cwd();
  const write = stdout.write;
  let text = '';
  stdout.write = function (chunk, ...rest) {
    if (typeof chunk !== 'string') return write.call(stdout, chunk, ...rest);
    text += chunk;
    hear?.(text);
    const told = rest.at(-1);
    if (typeof told === 'function') process.nextTick(told);
    return true;
  };
  process.chdir(root);
  try {
    return { status: await command(name, words), text };
  } finally {
    process.chdir(from);
    stdout.write = write;
  }
}

let sequences = 0;

// One sequence: a fresh project, neither approved nor checked, and its
// three events. The tests run one at a time. `tests`: the lock's
// binding also has tests of its own.
export function project(t, { tests = false, slowExit = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'spex-verdicts-')));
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
  for (const [file, text] of Object.entries({ ...FILES, ...OTHER_FILES })) write(root, file, text);
  if (slowExit) {
    write(root, MODULE, SLOW_EXIT);
    write(root, GUARD_FILE, swap(GUARD_YAML, 'seconds: 60', 'seconds: 5'));
  }
  if (tests) {
    write(root, DECLARATION, WITH_TESTS);
    write(root, TESTS, TAKES);
  }

  let words, approved;
  function place(to) {
    write(root, SPEC_FILE, SPECS[to]);
    assert.equal(read(root, SPEC_FILE), SPECS[to]);
    words = to;
  }
  place('first');
  const record = () => (existsSync(join(root, APPROVAL)) ? read(root, APPROVAL) : null);
  assert.equal(record(), null);
  line('start', { test: t.name });

  return {
    reword(to) {
      place(to);
      line('record', { event: 'reword', params: { to } });
    },

    async approve(during = null) {
      const [standing, before] = [words, record()];
      let changed = false;
      // The review of a rule approved already prints it with --full.
      const args = during !== null && approved === standing ? ['--full', GUARD] : [GUARD];
      const { status, text } = await spex(root, 'approve', args, printed => {
        if (during === null || changed) return;
        if (!printed.replace(/\s+/g, ' ').includes(PHRASES[standing])) return;
        assert.equal(record(), before, 'the review is printed before the record is written');
        place(during);
        changed = true;
      });
      assert.equal(status, 0, text);
      assert.equal(changed, during !== null, 'the words changed during the review');
      approved = standing;
      line('record', { event: 'approve', params: { during } });
    },

    // `causes` names each condition that is to fall short and how.
    async verify({ full = false, during = null, causes = {} } = {}) {
      const short = Object.keys(causes);
      write(root, SRC, CODES[causes.result] ?? CODE);
      write(root, FAULTS, null);
      for (const [name, patch] of Object.entries(faultsFor(causes))) write(root, `${FAULTS}/${name}.patch`, patch);
      const failing = causes.result === 'tests';
      assert.ok(tests || !failing);
      if (tests) write(root, TESTS, TAKES + (failing ? 'process.exitCode = 1;\n' : ''));

      let changed = false;
      begin(causes, () => {
        if (during === null) return;
        place(during);
        changed = true;
      });
      // A run that names no guard checks both, the other one first.
      const args = [...(full ? ['--full'] : []), ...(during === null ? [GUARD] : [])];
      const { status, text } = await spex(root, 'verify', args);
      assert.equal(changed, during !== null, 'the words changed while the other guard was checked');
      // The checks this run made found these conditions short and no
      // other, whatever Spex says of the guard.
      const { short: seen, ...how } = found(failing);
      assert.deepEqual(seen.sort(), [...short].sort());
      const last = block(text).at(-1);
      assert.ok(last === '  Passes' || last.startsWith('  Does not pass — '), text);
      // What a person reads, or what CI does: a run that ends with status
      // 0 passed every guard it checked.
      const passes = last === '  Passes' || status === 0;
      line('record', { event: 'verify', params: { full, during, short }, effect: { passes } });
      if (full) assert.equal(how.reused, false);
      return how;
    },
  };
}
