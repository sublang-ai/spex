// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import fs, { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';

import { Environment } from '../../../dist/commands/environment.js';
import { credentialsPath, fileCredentialStore, GitHostClient } from '../../../dist/lib/git-host.js';

const origin = 'https://packages.invalid';
const expiry = { early: 4102444800000, late: 4102444800001 };
let sequences = 0;

function recorder(test) {
  const folder = process.env.SPEX_RECORDS;
  const seq = String(++sequences);
  let n = 0;
  return (spex, fields = {}) => {
    if (!folder) return;
    const line = { spex, seq, n: n++, ...(spex === 'start' ? { test } : {}), ...fields };
    appendFileSync(join(folder, `${process.pid}.jsonl`), JSON.stringify(line) + '\n');
  };
}

function pair(fields) {
  if (!fields) return null;
  return {
    access: `fixture-${fields.access}`,
    accessExpiresAt: expiry[fields.expiry],
    refresh: `fixture-${fields.refresh}`,
  };
}

// Decode only known synthetic inputs. A record never contains secret bytes.
function fields(slot) {
  if (!slot) return { access: null, expiry: null, refresh: null };
  const access = ['first', 'second'].find(a => slot.access === `fixture-${a}`);
  const refresh = ['original', 'rotated'].find(r => slot.refresh === `fixture-${r}`);
  const at = Object.keys(expiry).find(k => expiry[k] === slot.accessExpiresAt);
  assert.ok(access && refresh && at, 'unknown fixture credential');
  return { access, expiry: at, refresh };
}

// Watch successful publications, including an intermediate one undone
// before return. The store writes through renameSync or unlinks the last
// pair with rmSync; a write through copyFileSync, unlinkSync,
// writeFileSync or appendFileSync onto the file is watched as well. Read
// the published YAML independently of the store.
function observe(t, file, key, line) {
  const read = fs.readFileSync;
  function contents() {
    try { return read(file, 'utf8'); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  const slot = () => parse(contents() ?? '')?.hosts[key] ?? null;
  const effect = { wrote: false, removed: false };
  let active = true;
  let before = contents();
  // Capture the writer's first actual read, before any service answer.
  // A missing file is itself a read of an empty slot.
  let started = false;
  t.mock.method(fs, 'readFileSync', (...args) => {
    if (started || args[0] !== file) return read(...args);
    let bytes;
    try { bytes = read(...args); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      started = true;
      line('record', { event: 'read', params: fields(null) });
      throw error;
    }
    started = true;
    line('record', { event: 'read', params: fields(parse(String(bytes)).hosts[key]) });
    return bytes;
  });
  function published() {
    if (active) effect[slot() ? 'wrote' : 'removed'] = true;
  }
  for (const [name, target] of [
    ['renameSync', 1], ['copyFileSync', 1], ['rmSync', 0],
    ['unlinkSync', 0], ['writeFileSync', 0], ['appendFileSync', 0],
  ]) {
    const original = fs[name];
    t.mock.method(fs, name, (...args) => {
      const result = original(...args);
      if (args[target] === file) published();
      return result;
    });
  }
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  return {
    slot,
    get started() { return started; },
    outside(action) {
      active = false;
      try { action(); }
      finally { before = contents(); active = true; }
    },
    finish() {
      assert.ok(started, 'the writer read the credential file');
      // Also catch a lasting change made by a different file primitive.
      if (contents() !== before) published();
      return effect;
    },
  };
}

// One independent writer. On client paths the service yields to the
// competing writer only after receiving the outstanding request.
export async function run(t, writer, initial, changes = [], { scope = 'registry', neighbor = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spex-credential-writes-'));
  const home = join(root, 'home');
  const previous = process.env.SPEX_HOME;
  const line = recorder(t.name);
  t.after(() => {
    if (previous === undefined) delete process.env.SPEX_HOME;
    else process.env.SPEX_HOME = previous;
    rmSync(root, { recursive: true, force: true });
    line('end');
  });
  process.env.SPEX_HOME = home;
  const store = fileCredentialStore(home, origin, scope);
  const other = fileCredentialStore(home, origin, scope);
  const key = scope === 'registry' ? `registry:${origin}` : origin;
  const file = credentialsPath(home);
  const direct = writer === 'store' || writer === 'remove';
  // For the store matrix only, supply the outside file as fixture bytes
  // and check each input through the real reader. Client races below
  // also run the competing writer through the real store.
  if (direct) mkdirSync(join(home, 'local'), { recursive: true, mode: 0o700 });
  function supply(next) {
    if (!next) rmSync(file, { force: true });
    else writeFileSync(file, stringify({ format: 1, hosts: { [key]: pair(next) } }), { mode: 0o600 });
  }
  if (neighbor) assert.ok(fileCredentialStore(home, origin, scope === 'registry' ? 'space' : 'registry').replace(null, pair(initial)));
  if (direct) supply(initial);
  else if (initial) assert.ok(store.replace(null, pair(initial)));
  const observed = observe(t, file, key, line);
  const original = observed.slot();
  line('start');

  let answered = false;
  async function intervene() {
    assert.ok(observed.started, 'the original writer read before the competing store ran');
    assert.ok(!answered);
    answered = true;
    for (const next of changes) {
      observed.outside(() => {
        if (direct) supply(next);
        else assert.ok(other.replace(observed.slot(), pair(next)));
      });
      assert.deepEqual(await other.read(), pair(next));
      line('record', { event: 'outside', params: fields(observed.slot()) });
    }
  }

  const issued = { access_token: 'issued-access', refresh_token: 'issued-refresh', expires_in: 3600 };
  const remove = ['remove', 'refusal', 'call refused', 'sign-out', 'denied refresh'].includes(writer);
  const fetch = async (url, init) => {
    const request = new Request(url, init);
    switch (new URL(request.url).pathname) {
      case '/api/v1/auth/device':
        return Response.json({ device_code: 'device', user_code: 'test', verification_uri: origin, interval: 0.001 });
      case '/api/v1/auth/token':
        if (writer !== 'sign-in') assert.equal((await request.json()).refresh_token, original.refresh);
        await intervene();
        return writer === 'denied refresh' ? Response.json({ error: 'invalid_grant' }, { status: 401 }) : Response.json(issued);
      case '/api/v1/whoami':
        // The client's own call, refused once the competing writes land.
        if (writer === 'call refused') {
          assert.equal(request.headers.get('authorization'), `Bearer ${original.access}`);
          await intervene();
          return Response.json({ error: { code: 'invalid_token', message: 'The presented access token is invalid.' } }, { status: 401 });
        }
        return Response.json({ id: 'reader', login: 'reader' });
      case '/api/v1/auth/revoke':
      case '/api/v1/packages/acme/kit':
        assert.equal(request.headers.get('authorization'), `Bearer ${original.access}`);
        await intervene();
        return writer === 'refusal' ? Response.json({ error: { code: 'token_revoked', message: 'The presented grant was revoked.' } }, { status: 401 }) : Response.json({});
      default: throw new Error('unexpected service request');
    }
  };

  const client = new GitHostClient({
    url: origin, label: 'guard', credentials: store, scope, fetch,
    now: () => writer.includes('refresh') ? expiry.early : 0,
  });
  let error;
  try {
    switch (writer) {
      case 'sign-in': await (await client.startDeviceSignIn()).done; break;
      case 'sign-out': await client.signOut(); break;
      case 'call refused': await client.me(); break;
      case 'refresh':
      case 'denied refresh': await client.accessSecret(); break;
      case 'refusal': {
        t.mock.method(Date, 'now', () => 0);
        t.mock.method(globalThis, 'fetch', fetch);
        writeFileSync(join(root, 'spex.yaml'), 'format: 2\npackages: {}\n');
        await new Environment(root).registryClientAt(origin).index('acme/kit');
        break;
      }
      case 'store':
      case 'remove': {
        const expected = await store.read();
        assert.deepEqual(expected, original);
        await intervene();
        store.replace(expected, remove ? null : { access: issued.access_token, refresh: issued.refresh_token, accessExpiresAt: 3600000 });
        break;
      }
      default: throw new Error('unknown writer');
    }
  } catch (caught) { error = caught; }
  line('record', { event: 'commit', params: { remove }, effect: observed.finish() });
  assert.ok(answered, 'the writer reached its service or store');
  if (error && !['changed', 'token_revoked', 'invalid_token'].includes(error.code) && error.cause !== 'stopped') throw error;
  return observed.slot();
}
