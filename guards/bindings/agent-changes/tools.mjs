// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { registerHooks } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import * as checks from '../../../dist/guards/checks.js';
import * as proofs from '../../../dist/guards/proofs.js';
import { tools } from '../../../dist/guards/guards-fixture.test.js';

export * from '../../../dist/guards/checks.js';

// The inner lock has the same vocabulary, steps and TLA+ throughout.
// Reuse actual tool answers only on equal inputs in this test process.
// In particular a judgment requires the same sequences AND record book.
function reuse(check) {
  const seen = [];
  return async (shop, ...args) => {
    const { binding, cases, translations, proofs } = shop.guard;
    // The words are an approval input. TLC receives the case steps.
    const steps = cases.map(({ label, kind, steps }) => ({ label, kind, steps }));
    const input = [binding.vocabulary, binding.events, steps, translations, proofs, args];
    const hit = seen.find(entry => isDeepStrictEqual(entry.input, input));
    if (hit) {
      shop.version.tlc ??= hit.tlc;
      return structuredClone(hit.result);
    }
    const saved = structuredClone(input);
    const result = await check(shop, ...args);
    seen.push({ input: saved, result: structuredClone(result), tlc: shop.version.tlc });
    return result;
  };
}

export const checkForm = reuse(checks.checkForm);
export const checkCases = reuse(checks.checkCases);
export const compareTranslations = reuse(checks.compareTranslations);
export const checkModel = reuse(checks.checkModel);
export const checkProofs = reuse(proofs.checkProofs);
export const judgeRecords = reuse(checks.judgeRecords);

// useFixture already discovered the real Java, TLC jar and proof system.
export async function findTools() { return tools; }

const command = new URL('../../../dist/guards/commands.js', import.meta.url).href;
const verifier = new URL('../../../dist/guards/verify.js', import.meta.url).href;
export async function loadCommand() {
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if ((context.parentURL === command && specifier === './tlc.js') ||
          (context.parentURL === verifier && ['./checks.js', './proofs.js'].includes(specifier))) {
        return { url: import.meta.url, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    return (await import(command)).verify;
  } finally {
    hook.deregister();
  }
}
