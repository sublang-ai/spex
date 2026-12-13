// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as checks from '../../../dist/guards/checks.js';
import { readItems } from '../../../dist/guards/items.js';
import { findTools } from '../../../dist/guards/tlc.js';
import { write } from '../../../dist/guards/guards-fixture.test.js';
import { PGUARD } from '../../../dist/guards/guards-probes-fixture.test.js';

export * from '../../../dist/guards/checks.js';

// Observe the records and the actual answers before assess chooses a
// sequence. Only verify.js in this test process sees the wrapper.
const verifier = new URL('../../../dist/guards/verify.js', import.meta.url).href;
async function instrument() {
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === verifier && specifier === './checks.js') {
        return { url: import.meta.url, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    return (await import(verifier)).checkGuard;
  } finally {
    hook.deregister();
  }
}

let checkGuard;
const judgments = new Map();

export async function judgeRecords(shop, name, translation, sequences, book) {
  const result = await checks.judgeRecords(shop, name, translation, sequences, book);
  if (result.kind === 'judged' && name.startsWith('records-')) {
    const inputs = sequences.map((sequence, k) => ({
      source: sequence.source,
      records: sequence.handed.map(index => book.records[index]),
      answer: result.judged[k],
    }));
    judgments.set(name, structuredClone(inputs));
  }
  return result;
}

// Only the module's run of the forbidden case (second in item order)
// and the tests' three-take sequences. The other tests are shorter.
function observations(fault) {
  const key = 'records-' + fault;
  const first = judgments.get(key);
  const second = judgments.get(key + '@b');
  const steps = [];
  for (const [k, { source, records, answer }] of first.entries()) {
    if (source === 'module' ? k !== 1 : records.length < 3) continue;
    assert.deepEqual(records.map(r => r.call.event), ['take', 'take', 'take']);
    const [ann, bob, last] = records;
    assert.equal(ann.call.params.who, 'ann');
    assert.equal(ann.effect.granted, true);
    assert.equal(bob.call.params.who, 'bob');
    assert.ok(['cy', 'bob'].includes(last.call.params.who));
    const other = second?.[k]?.answer;
    steps.push({
      bobAlone: bob.effect.waiting.length === 1 && bob.effect.waiting[0] === 'bob',
      cyAsked: last.call.params.who === 'cy',
      granted: last.effect.granted,
      stillAnn: last.effect.holder === 'ann',
      matched: answer.matched,
      forbidden: answer.said === 'forbidden',
      disputed: !!second && (other?.matched !== answer.matched || other?.said !== answer.said),
    });
  }
  return steps;
}

let counter = 0;
export async function probe(t, files, groups) {
  const root = mkdtempSync(join(tmpdir(), 'spex-fault-credit-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) write(root, file, text);
  checkGuard ??= await instrument();
  judgments.clear();
  const report = await checkGuard(root, PGUARD, { index: () => readItems(root), keep: null, full: true, tools: findTools });
  assert.ok('forbidden' in report, JSON.stringify(report.cannot));
  assert.equal(report.forbidden.length, 1);
  assert.deepEqual(report.faults.map(f => f.name), groups.flat());
  const credited = report.forbidden[0].by.map(entry => entry.fault);
  for (const group of groups) {
    // Each fault has a fresh copy. Keep consecutive decisions together
    // for the test of credit carrying from one copy to the next.
    const seq = String(++counter);
    let n = 0;
    function line(spex, fields = {}) {
      if (!process.env.SPEX_RECORDS) return;
      const path = join(process.env.SPEX_RECORDS, process.pid + '.jsonl');
      appendFileSync(path, JSON.stringify({ spex, seq, n: n++, ...fields }) + '\n');
    }
    line('start', { test: t.name + ' / ' + group.join(' then ') });
    for (const fault of group) {
      for (const params of observations(fault)) line('record', { event: 'observe', params });
      line('record', { event: 'decide', effect: { reproduced: credited.includes(fault) } });
    }
    line('end');
  }
  return report;
}
