// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import * as checks from '../../../dist/guards/checks.js';
import { GETS, GUARD, WAITS } from '../../../dist/guards/guards-fixture.test.js';
import * as processes from '../../../dist/guards/processes.js';
import * as tlc from '../../../dist/guards/tlc.js';

export * from '../../../dist/guards/checks.js';
export { lastWords } from '../../../dist/guards/processes.js';

// Only the copy's commands.js and verify.js see these stand-ins. They
// give what TLC and the proof system report. The approval comparison,
// the digests, the records, the result, the reasons and the verdict
// are the code's own.
const commands = new URL('../../../dist/guards/commands.js', import.meta.url).href;
const seams = new Map([
  [commands, ['./tlc.js']],
  [new URL('../../../dist/guards/verify.js', import.meta.url).href, ['./checks.js', './proofs.js', './processes.js']],
]);
async function instrument() {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (seams.get(context.parentURL)?.includes(specifier)) return { url: import.meta.url, shortCircuit: true };
      return next(specifier, context);
    },
  });
  try {
    return await import(commands);
  } finally {
    hooks.deregister();
  }
}
// The real `approve` and `verify`. They import this file, so they are
// loaded at their first use.
let real;
export const command = async (name, words) => (await (real ??= instrument()))[name](words);

const PROOF = { kind: 'found', version: 'fixture', solvers: [], pinned: false, variable: null };
// Java and the jar are looked for once in the process, not in each run.
let tools;
export async function findTools() {
  return { ...(await (tools ??= tlc.findTools())), proof: PROOF };
}

const LIMIT = 'TLC was stopped after 60 seconds';
// A step of the fixture's model, for the stand-ins' own findings.
const TAKE = { event: 'take', params: { who: 'ann' } };

// One run of `spex verify`: `causes` says how each condition is to
// fall short, `meanwhile` is called while the other guard is checked.
// The rest is what the tools and the copies then reported of this
// guard, from which `found` tells the conditions found not to hold.
let run;
export function begin(causes, meanwhile) {
  run = { causes, meanwhile, forms: 0, model: null, cases: null, compared: null, proofs: null, judged: new Map() };
}
const caused = (condition, cause) => run.causes[condition] === cause;

// Observe the real timer and the runner's reply before verify reads it.
// The first runner drives the project, the next the patched lock.
const runner = fileURLToPath(new URL('../../../dist/guards/runner.js', import.meta.url));
export async function runProcess(program, args, options) {
  const ran = await processes.runProcess(program, args, options);
  if (caused('result', 'slowExit') && args[0] === runner) {
    if (run.timedOut === undefined) {
      const job = JSON.parse(readFileSync(args[1], 'utf8'));
      const lines = readFileSync(job.result, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line));
      assert.equal(lines.pop().kind, 'finished');
      assert.equal(lines.length, job.sequences.length);
      run.timedOut = ran.timedOut;
    } else assert.equal(ran.timedOut, false);
  }
  return ran;
}

// The other guard is checked first and TLC stops at its model, so that
// it needs no copy. Nothing of this guard may have been checked before.
function other(shop) {
  if (shop.guard.name === GUARD) return false;
  assert.ok(run.forms === 0 && run.model === null && run.judged.size === 0, 'the other guard is checked first');
  return true;
}

export async function checkForm(shop) {
  if (!other(shop)) run.forms += 1;
  return [];
}

const allowed = { case: GETS, kind: 'forbidden', translation: 'a', found: 'step 2 is not forbidden' };
const refused = { case: WAITS, kind: 'permitted', translation: 'b', found: 'step 2 is not legal' };
export async function checkCases(shop) {
  if (other(shop)) return { kind: 'done', failures: [] };
  assert.equal(run.cases, null);
  return (run.cases = caused('cases', 'stopped')
    ? { kind: 'stopped', cause: LIMIT }
    : { kind: 'done', failures: caused('cases', 'allowed') ? [allowed] : caused('cases', 'refused') ? [refused] : [] });
}

export async function compareTranslations() {
  assert.equal(run.compared, null);
  return (run.compared = caused('agreement', 'stopped')
    ? { kind: 'not compared', cause: LIMIT }
    : caused('agreement', 'differ')
      ? {
          kind: 'differ', about: 'applies', steps: [], last: TAKE, effect: null, model: null,
          answers: [{ translation: 'a', answer: 'yes' }, { translation: 'b', answer: 'no' }],
        }
      : { kind: 'agreement' });
}

// The real TLC checks the lock's model once and lists its steps. No
// sequence changes the first translation or the declared vocabulary.
let table;
export async function checkModel(shop, translation, stepsOnly = false) {
  if (other(shop)) {
    run.meanwhile?.();
    return { kind: 'not checked', cause: LIMIT };
  }
  table ??= checks.checkModel(shop, translation);
  const model = await table;
  assert.equal(model.kind, 'checked');
  shop.version.tlc = tlc.TLC_PIN.version;
  // A model on which the rule is broken is run once more, to list its
  // steps for the code. That run looks for no breach: the first one stands.
  if (run.model !== null) {
    assert.ok(stepsOnly && !run.model.listed && !run.model.holds && caused('result', 'broken'));
    return model;
  }
  run.model = { listed: stepsOnly, holds: false };
  if (caused('result', 'broken') && !stepsOnly) return { kind: 'broken', steps: [], last: TAKE, effect: 'granted: TRUE' };
  if (caused('result', 'unapplied') && !stepsOnly) return { ...model, applied: 0 };
  if (caused('result', 'unfinished')) return { kind: 'not checked', cause: LIMIT };
  run.model.holds = true;
  return model;
}

export async function checkProofs(shop) {
  assert.equal(run.proofs, null);
  return (run.proofs = caused('result', 'proofs')
    ? { kind: 'not accepted', reason: 'an obligation was not proved' }
    : { kind: 'accepted', translations: shop.guard.translations.map(t => t.name) });
}

// The copies are real: each fault is applied and the module drives the
// patched lock. The real TLC judges each distinct sequence of records
// once; the same records get the same answer on every later copy.
const answers = new Map();
export async function judgeRecords(shop, name, translation, sequences, book) {
  const texts = sequences.map(sequence => sequence.handed.map(index => book.records[index].text));
  const stopped = name === 'records' ? caused('result', 'judging') : caused('caught', 'stopped') && name === 'records-' + STOPPED;
  const result = { kind: 'judged', judged: sequences.map(() => null), halted: null, runs: 1 };
  if (stopped) result.halted = { kind: 'timeout', cause: `${LIMIT} while it judged the records` };
  else {
    const keys = texts.map(text => JSON.stringify([translation.text, text]));
    const fresh = [...new Map(keys.map((key, k) => [key, k]))].filter(([key]) => !answers.has(key));
    if (fresh.length > 0) {
      const given = await checks.judgeRecords(shop, name, translation, fresh.map(([, k]) => sequences[k]), book);
      assert.ok(given.kind === 'judged' && given.halted === null);
      fresh.forEach(([key], at) => answers.set(key, given.judged[at]));
    }
    result.judged = keys.map(key => structuredClone(answers.get(key)));
  }
  assert.ok(!run.judged.has(name));
  run.judged.set(name, sequences.map((sequence, k) => ({ source: sequence.source, texts: texts[k], answer: result.judged[k] })));
  return result;
}

// The kept fault whose records TLC is stopped at.
export const STOPPED = 'stopped';

// The records of a sequence up to the one the rule forbids, or null.
const breach = ({ texts, answer }) =>
  answer?.said === 'forbidden' ? JSON.stringify(texts.slice(0, answer.matched + 1)) : null;

// The conditions the checks of this run found not to hold, read from
// what the stand-ins and TLC answered, never from Spex's report. A
// check that was not made adds nothing. `failing`: the project's
// tests end with status 1.
export function found(failing) {
  const { model, cases, compared, proofs, judged } = run;
  assert.ok(model, 'the guard was checked');
  assert.equal(run.forms, model.listed ? 0 : 2);
  assert.equal(cases === null, model.listed);
  assert.equal(compared === null, model.listed);
  const short = [];
  if (cases !== null && (cases.kind === 'stopped' || cases.failures.length > 0)) short.push('cases');
  if (compared !== null && compared.kind !== 'agreement') short.push('agreement');
  const code = judged.get('records');
  if (caused('result', 'slowExit')) {
    assert.equal(run.timedOut, true);
    assert.ok(code?.length && code.every(({ answer }) => answer?.said === 'matched'));
    assert.equal(proofs?.kind, 'accepted');
  }
  const breaches = new Set((code ?? []).map(breach));
  if (
    run.timedOut ||
    !model.holds ||
    proofs?.kind === 'not accepted' ||
    code?.some(({ answer }) => answer?.said !== 'matched') ||
    (failing && code?.some(({ source }) => source === 'tests'))
  ) short.push('result');
  const copies = [...judged].filter(([name]) => name !== 'records').map(([, copy]) => copy);
  const own = sequence => breach(sequence) !== null && !breaches.has(breach(sequence));
  if (copies.some(copy => !copy.some(own))) short.push('caught');
  // The module takes the cases first, in the item's order: the one
  // forbidden case is its second sequence, of two takes.
  if (copies.length > 0 && !copies.some(copy => own(copy[1]) && copy[1].answer.matched === 1)) short.push('reproduced');
  return { short, reused: model.listed, trials: copies.length };
}
