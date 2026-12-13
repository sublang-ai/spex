// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { loadGuard as readGuard } from '../../../dist/guards/files.js';
import * as checks from '../../../dist/guards/checks.js';
import { findTools } from '../../../dist/guards/tlc.js';

export * from '../../../dist/guards/files.js';
export * from '../../../dist/guards/checks.js';

// Only the copy's verify.js sees this test boundary. The loader runs
// unchanged, with editor actions on either side of it. The adapters
// provide tool outcomes, never the decision to reuse or write a record.
const verifier = new URL('../../../dist/guards/verify.js', import.meta.url).href;
async function instrument() {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === verifier && ['./files.js', './checks.js', './proofs.js'].includes(specifier)) {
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

let run;
export function loadGuard(...args) {
  run.beforeLoad();
  const guard = readGuard(...args);
  run.afterLoad(guard);
  return guard;
}

export async function checkForm(shop, translation) {
  run.forms.push(translation.name);
  return [];
}

export async function checkCases() {
  run.cases = true;
  return { kind: 'done', failures: [] };
}

export async function compareTranslations() {
  run.compared = true;
  return run.outcome === 0 ? { kind: 'not compared', cause: 'comparison stopped' } : { kind: 'agreement' };
}

// Obtain a real step table once. All edits preserve the first
// translation, the declared vocabulary and the lock's behavior.
let table, toolsVersion;
export async function checkModel(shop, translation, stepsOnly = false) {
  run.listed = stepsOnly;
  if (!table) {
    table = await checks.checkModel(shop, translation);
    toolsVersion = shop.version.tlc;
  }
  assert.equal(table.kind, 'checked');
  shop.version.tlc = toolsVersion;
  return table;
}

export async function checkProofs(shop) {
  run.proofs = true;
  return run.outcome === 1
    ? { kind: 'not accepted', reason: 'unfinished derivation' }
    : { kind: 'accepted', translations: shop.guard.translations.map(t => t.name) };
}

let tools, checkGuard;
export async function check(root, actions) {
  checkGuard ??= await instrument();
  tools ??= await findTools();
  run = { ...actions, forms: [], cases: false, compared: false, proofs: false };
  const report = await checkGuard(root, 'lock-9', {
    keep: null,
    full: actions.full,
    tools: async () => ({
      ...tools,
      proof: { kind: 'found', version: 'fixture', solvers: [], pinned: false, variable: null },
    }),
  });
  assert.ok('notRunAgain' in report, JSON.stringify(report.cannot));
  assert.equal(report.notRunAgain, run.listed);
  assert.deepEqual(run.forms, run.listed ? [] : ['a', 'b']);
  assert.equal(run.cases, !run.listed);
  assert.equal(run.compared, !run.listed);
  assert.equal(run.proofs, !run.listed && run.outcome !== 0);
  return run.listed;
}
