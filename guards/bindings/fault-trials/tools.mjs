// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { registerHooks } from 'node:module';
import * as checks from '../../../dist/guards/checks.js';
import * as copies from '../../../dist/guards/copy.js';
import { loadGuard as readGuard } from '../../../dist/guards/files.js';
import { findTools } from '../../../dist/guards/tlc.js';

export * from '../../../dist/guards/files.js';
export * from '../../../dist/guards/checks.js';
export * from '../../../dist/guards/copy.js';

// Only the copy's verify.js sees this test boundary. The loader and
// the copying run unchanged, with editor actions on either side of
// them. The adapters answer for TLC and the proof system alone.
const verifier = new URL('../../../dist/guards/verify.js', import.meta.url).href;
const boundary = ['./files.js', './copy.js', './checks.js', './proofs.js'];
async function instrument() {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === verifier && boundary.includes(specifier)) {
        return { url: import.meta.url, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    return (await import(verifier)).checkGuard;
  } finally {
    hooks.deregister();
  }
}

// Tests run at once, so each call finds its own run here.
const running = new AsyncLocalStorage();

export function loadGuard(...args) {
  const run = running.getStore();
  run.beforeLoad();
  const guard = readGuard(...args);
  run.afterLoad(guard);
  return guard;
}

// The run's first copy is of the project's code, each later one of a
// kept fault's trial.
export function makeCopy(...args) {
  const run = running.getStore();
  const copy = copies.makeCopy(...args);
  run.copies += 1;
  run.afterCopy(copy, run.copies);
  return copy;
}

// Every check of the model succeeds. TLC lists the model's steps once,
// from the first translation, which no edit touches.
let table;
export async function checkModel(shop, translation) {
  table ??= checks.checkModel(shop, translation).then(found => ({ found, tlc: shop.version.tlc }));
  const { found, tlc } = await table;
  assert.equal(found.kind, 'checked');
  shop.version.tlc = tlc;
  return found;
}

export async function checkForm() {
  return [];
}

export async function checkCases() {
  return { kind: 'done', failures: [] };
}

export async function compareTranslations() {
  return { kind: 'agreement' };
}

export async function checkProofs(shop) {
  return { kind: 'accepted', translations: shop.guard.translations.map(t => t.name) };
}

// TLC judges a copy's records the first time they are seen. Copies
// that did the same get the same answer.
const judgments = new Map();
export async function judgeRecords(shop, name, translation, sequences, book) {
  assert.equal(translation.name, 'a');
  const key = JSON.stringify(sequences.map(s => [s.name, s.handed.map(k => book.records[k].text)]));
  if (!judgments.has(key)) judgments.set(key, checks.judgeRecords(shop, name, translation, sequences, book));
  return structuredClone(await judgments.get(key));
}

let verify, tools;
export async function check(root, { full, ...actions }) {
  verify ??= instrument();
  tools ??= findTools();
  const [checkGuard, found] = await Promise.all([verify, tools]);
  const run = { ...actions, copies: 0 };
  const report = await running.run(run, () => checkGuard(root, 'lock-9', {
    keep: null,
    full,
    tools: async () => ({
      ...found,
      proof: { kind: 'found', version: 'fixture', solvers: [], pinned: false, variable: null },
    }),
  }));
  assert.ok('reasons' in report, JSON.stringify(report.cannot));
  // Every run copies the code. A run that tries its one kept fault
  // makes one more copy, and one that takes it from the record none.
  assert.equal(run.copies, report.faultsNotRunAgain ? 1 : 2);
  assert.equal(report.faults.length, report.faultsNotRunAgain ? 0 : 1);
  return { taken: report.faultsNotRunAgain, reasons: report.reasons };
}
