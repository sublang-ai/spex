// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { probe } from './probe.mjs';

const first = 'https://packages.invalid';
const second = 'https://packages.invalid:8443';
const both = { registries: [first], spaces: [first] };

test('a package read with only a Space sign-in', async (t) => {
  const client = probe(t, first, { spaces: [first] });
  await client.index();
  assert.equal(client.calls.length, 1);
});

test('two registries on the same host use one environment', async (t) => {
  const client = probe(t, first, { registries: [first, second] });
  await client.index();
  await client.index(second);
  assert.deepEqual(client.calls.map(c => c.to), [first, second]);
});

test('an older lock still names another registry', async (t) => {
  const client = probe(t, first, { registries: [first] });
  await client.index();
  // An earlier lock keeps its canonical source after the project registry changes.
  await client.locked(second);
  assert.deepEqual(client.calls.map(c => c.to), [first, second]);
  assert.match(client.calls[1].pathname, /\/download$/);
});

test('public descriptor and directory with both grants', async (t) => {
  const client = probe(t, first, both);
  await client.describe();
  await client.directory();
  assert.deepEqual(client.calls.map(c => c.pathname), ['/api/v1/registry', '/api/v1/spaces']);
});

test('a revoked registry grant leaves a Space sign-in for the next read', async (t) => {
  const client = probe(t, first, { ...both, revokeFirst: true });
  await assert.rejects(client.index(), { code: 'token_revoked' });
  await client.index();
  assert.equal(client.calls.length, 2);
});

// Every declared combination of the home's slots, request kind and
// destination. Reuse the same clients across the two kinds of calls.
const subsets = [[], [first], [second], [first, second]];
for (const registries of subsets) {
  for (const spaces of subsets) {
    test(`read and discover with registry grants [${registries}] and Space grants [${spaces}]`, async (t) => {
      const client = probe(t, first, { registries, spaces });
      for (const to of [first, second]) {
        await client.index(to);
        await client.describe(to);
      }
      assert.deepEqual(client.calls.map(c => c.to), [first, first, second, second]);
      assert.ok(client.calls.every(c => c.redirect === 'manual'));
    });
  }
}

test('refresh before search, read the result, check rights and upload at another host', async (t) => {
  const mirror = 'https://mirror.invalid';
  const client = probe(t, first, { registries: [first, mirror], spaces: [first, mirror], expired: mirror });
  await client.index();
  assert.equal(await client.packageCalls(mirror), 'reader');
  assert.deepEqual(client.calls.slice(1).map(c => `${c.method} ${c.pathname}`), [
    'POST /api/v1/auth/token',
    'GET /api/v1/search',
    'GET /api/v1/packages/acme/kit',
    'GET /api/v1/packages/acme/kit/1.0.0',
    'GET /acme/kit/1.0.0/meta.yaml',
    'GET /api/v1/account/orgs',
    'PUT /api/v1/packages/acme/kit/1.0.0',
    'GET /api/v1/whoami',
  ]);
  assert.ok(client.calls.slice(1).every(c => c.to === mirror));
  assert.ok(client.calls.every(c => c.redirect === 'manual'));
});
