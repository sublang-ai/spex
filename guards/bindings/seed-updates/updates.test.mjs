// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { update } from './probe.mjs';

const kept = { touched: false, standing: 1 };
const refreshed = { touched: true, standing: 2 };

function expect(t, options, effect) {
  const result = update(t, options);
  assert.equal(result.status, 0);
  assert.deepEqual(result.effect, effect);
}

// Each row runs `spex scaffold --update`, with `--lang` on a switch.
// Exercise every combination again with an intervening save at the seed
// read.
for (const [from, to, refresh] of [
  ['en', 'en', ['missing', 'old-en']],
  ['en', 'zh', ['missing', 'old-en', 'en', 'old-zh']],
  ['zh', 'zh', ['missing', 'old-en', 'en', 'old-zh']],
  ['zh', 'en', ['missing', 'old-en', 'old-zh', 'zh']],
]) {
  for (const kind of ['edit', 'blank', 'old-blank', 'neighbor', 'missing', 'old-en', 'en', 'old-zh', 'zh']) {
    for (const save of [false, true]) {
      test(`${from} to ${to}, ${kind}${save ? ', late save' : ''}`, t => {
        expect(t, { from, to, kind, save }, !save && refresh.includes(kind) ? refreshed : kept);
      });
    }
  }
}

for (const path of ['specs/packages/git.md', 'specs/packages/licensing.md', 'specs/intents/000-spdx-headers.md']) {
  test(`edited ${path} during a switch`, t => {
    expect(t, { path, from: 'en', to: 'zh', kind: 'edit' }, kept);
  });
}

test('a framework file and agent instructions share the edited seed', t => {
  expect(t, { from: 'en', to: 'en', kind: 'edit', links: true }, kept);
});

test('a seed with a NUL byte keeps its raw contents', t => {
  expect(t, { from: 'en', to: 'en', kind: 'binary' }, kept);
});
