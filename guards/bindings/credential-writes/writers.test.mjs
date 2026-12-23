// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from './probe.mjs';

const first = { access: 'first', expiry: 'early', refresh: 'original' };
const access = { ...first, access: 'second' };
const expiry = { ...first, expiry: 'late' };
const refresh = { ...first, refresh: 'rotated' };

test('first sign-in', async t => {
  assert.equal((await run(t, 'sign-in', null)).access, 'issued-access');
});
test('current refresh', async t => {
  assert.equal((await run(t, 'refresh', first)).refresh, 'issued-refresh');
});
test('current sign-out removes the last pair', async t => {
  assert.equal(await run(t, 'sign-out', first), null);
});
test('late refresh after sign-out', async t => {
  assert.equal(await run(t, 'refresh', first, [null]), null);
});
test('registry refusal after the identical pair returns', async t => {
  assert.equal(await run(t, 'refusal', first, [null, first]), null);
});
test('another sign-in fills the empty slot first', async t => {
  assert.equal((await run(t, 'sign-in', null, [first])).access, 'fixture-first');
});
test('refresh after only the access secret changed', async t => {
  assert.equal((await run(t, 'refresh', first, [access])).access, 'fixture-second');
});
test('sign-out after only the expiry changed', async t => {
  assert.ok(await run(t, 'sign-out', first, [expiry]));
});
test('registry refusal after only the refresh secret changed', async t => {
  assert.equal((await run(t, 'refusal', first, [refresh])).refresh, 'fixture-rotated');
});
test('the client\'s own refused call removes the pair it presented', async t => {
  assert.equal(await run(t, 'call refused', first), null);
});
test('the client\'s own refused call after only the expiry changed', async t => {
  assert.equal((await run(t, 'call refused', first, [expiry])).accessExpiresAt, 4102444800001);
});
test('a denied Space refresh cannot remove a new sign-in beside a registry grant', async t => {
  assert.ok(await run(t, 'denied refresh', first, [null, refresh], { scope: 'space', neighbor: true }));
});
test('a current Space sign-out rewrites the file beside a registry grant', async t => {
  assert.equal(await run(t, 'sign-out', first, [], { scope: 'space', neighbor: true }), null);
});

// A rival signs in from another process at each moment of the writer's
// step, once on each client path: just after the writer read the slot to
// compare it, and just before its first change of the file. Each waits
// out the lock for about a second.
for (const rival of ['compared', 'changing']) {
  test(`a rival at a first sign-in, ${rival}`, async t => {
    assert.equal((await run(t, 'sign-in', null, [], { rival })).access, 'issued-access');
  });
  test(`a rival at a refresh, ${rival}`, async t => {
    assert.equal((await run(t, 'refresh', first, [], { rival })).refresh, 'issued-refresh');
  });
  test(`a rival at a sign-out that removes the last pair, ${rival}`, async t => {
    assert.equal(await run(t, 'sign-out', first, [], { rival }), null);
  });
  test(`a rival at a registry refusal, ${rival}`, async t => {
    assert.equal(await run(t, 'refusal', first, [], { rival }), null);
  });
  test(`a rival at the client's own refused call, ${rival}`, async t => {
    assert.equal(await run(t, 'call refused', first, [], { rival }), null);
  });
  test(`a rival at a denied Space refresh beside a registry grant, ${rival}`, async t => {
    assert.equal(await run(t, 'denied refresh', first, [], { scope: 'space', neighbor: true, rival }), null);
  });
  test(`a rival at a Space sign-out beside a registry grant, ${rival}`, async t => {
    assert.equal(await run(t, 'sign-out', first, [], { scope: 'space', neighbor: true, rival }), null);
  });
}

// Exercise every store comparison, including two empty slots. For
// each original read and final slot, also move from every intermediate
// slot to that final slot before trying the removal.
const slots = [null];
for (const access of ['first', 'second']) {
  for (const expiry of ['early', 'late']) {
    for (const refresh of ['original', 'rotated']) slots.push({ access, expiry, refresh });
  }
}
for (const [i, initial] of slots.entries()) {
  for (const [j, final] of slots.entries()) {
    test(`write from slot ${i} over ${j}`, t => run(t, 'store', initial, [final]));
    test(`remove from slot ${i} over ${j} after repeated changes`, t =>
      run(t, 'remove', initial, slots.flatMap(slot => [slot, final])));
  }
}

// The same rival at the store. A stale writer changes nothing, so no
// rival comes at its change: try every such comparison. A current one
// waits for the lock at either moment, as a stale one does once it read
// the slot: try the pairs that differ from `first` in one field.
for (const [i, initial] of slots.entries()) {
  for (const [j, final] of slots.entries()) {
    if (i === j) continue;
    test(`a rival at a write from slot ${i} over ${j}`, t => run(t, 'store', initial, [final], { rival: 'changing' }));
    test(`a rival at a removal from slot ${i} over ${j}`, t => run(t, 'remove', initial, [final], { rival: 'changing' }));
  }
}
for (const [name, slot] of Object.entries({ access, expiry, refresh })) {
  for (const rival of ['compared', 'changing']) {
    test(`a rival at a current write, another ${name}, ${rival}`, t => run(t, 'store', slot, [slot], { rival }));
    test(`a rival at a current removal, another ${name}, ${rival}`, t => run(t, 'remove', slot, [slot], { rival }));
  }
  test(`a rival at a stale write, another ${name}, compared`, t => run(t, 'store', first, [slot], { rival: 'compared' }));
  test(`a rival at a stale removal, another ${name}, compared`, t => run(t, 'remove', first, [slot], { rival: 'compared' }));
}
// A removal that read an empty slot has nothing to change and takes no
// lock: the rival gets in, and its pair stays.
test('a rival at a removal of an empty slot, compared', async t => {
  assert.ok(await run(t, 'remove', null, [null], { rival: 'compared' }));
});
