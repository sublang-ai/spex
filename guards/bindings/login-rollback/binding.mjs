// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `login-rollback` (DR-252): `spex login --space <origin>
// --force`, the command line's own command as built in the copy, on a
// scratch home, at one Space this module answers through the global
// fetch. The Space confirms the device code at once, issues the pair a
// `signin` names and holds its display name back until `fail`, which
// turns home.yaml unreadable first, as the login's record then fails.
// Other processes' writes go through the library's own store of the
// slot; a busy credential file is a child process holding its lock
// through the library's own file lock. The Space holds back its answer
// to each revoke request until `answer`, so `fail` ends where the login
// asks a revocation and reads the slot at that moment. Each effect is
// read from the slot on disk and from the revoke requests the Space
// received; the module holds no expected outcome.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { login } from '../../../dist/commands/login.js';
import { credentialsPath, fileCredentialStore } from '../../../dist/lib/git-host.js';
import { homeFilePath } from '../../../dist/lib/home-file.js';

const ORIGIN = 'https://space.example';
// The instant the sign-in's client reads as now, so a pair the Space
// issues carries the same expiry as one stored by another process:
// a pair is one value whoever stores it, and nothing depends on the clock.
const NOW = Date.UTC(2999, 0, 1);
const EXPIRES_IN = 3600;

/** The pair each value names, all three fields: `renewed` and
 * `extended` are `issued` with one field changed. */
const PAIRS = {
  extended: { access: 'issued-access', accessExpiresAt: NOW + 2 * EXPIRES_IN * 1000, refresh: 'issued-refresh' },
  issued: { access: 'issued-access', accessExpiresAt: NOW + EXPIRES_IN * 1000, refresh: 'issued-refresh' },
  other: { access: 'other-access', accessExpiresAt: NOW + EXPIRES_IN * 1000, refresh: 'other-refresh' },
  prior: { access: 'prior-access', accessExpiresAt: NOW + EXPIRES_IN * 1000, refresh: 'prior-refresh' },
  renewed: { access: 'issued-access', accessExpiresAt: NOW + EXPIRES_IN * 1000, refresh: 'renewed-refresh' },
};
/** The values whose access secret is theirs alone to name. */
const OWN_SECRETS = ['issued', 'other', 'prior'];

function pairOf(name) {
  return { ...PAIRS[name] };
}

/** The value a stored pair is, compared in all three fields; a pair no
 * value names throws, a failing binding. */
function nameOf(pair) {
  if (pair === null) return null;
  const name = Object.keys(PAIRS).find((n) => JSON.stringify(PAIRS[n]) === JSON.stringify(pair));
  if (name === undefined) throw new Error(`the slot holds a pair no value names: ${pair.access}`);
  return name;
}

/** Answers every revoke request the Space holds, as done. */
function answerHeld(s) {
  for (const resolve of s.held.splice(0)) resolve(Response.json({}));
}

/** Waits until the login ends or asks the Space a revocation, then
 * reads the slot; resets the outcome where the login ended. */
async function settle(s) {
  s.asked = Promise.withResolvers();
  const ended = await Promise.race([s.outcome.then(() => true, () => true), s.asked.promise.then(() => false)]);
  if (ended) {
    s.outcome = null;
    console.log = realLog;
  }
}

/** The value a revoke request names by its access secret: the pair the
 * Space issued this login where the secret is that pair's, else the
 * value whose own secret it is; any other secret throws. */
function revokedOf(s, access) {
  if (s.issue !== null && PAIRS[s.issue].access === access) return s.issue;
  const name = OWN_SECRETS.find((n) => PAIRS[n].access === access);
  if (name === undefined) throw new Error(`the login revoked an access secret no value names: ${access}`);
  return name;
}

/** Another process of this device takes the credential file's lock
 * through the library's own file lock, as the store's writers do, and
 * holds it until released; resolves once it holds the lock. */
async function holdLock(s) {
  const held = join(s.home, 'lock-held');
  const released = join(s.home, 'lock-released');
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { existsSync, writeFileSync } from 'node:fs';
    import { hostname } from 'node:os';
    const { withFileLockSync } = await import(process.env.LOCK_MODULE);
    const wait = new Int32Array(new SharedArrayBuffer(4));
    withFileLockSync(process.env.LOCK_FILE, {
      payload: () => ({ pid: process.pid, host: hostname(), createdAt: new Date().toISOString() }),
      timeoutMs: 5000,
      staleMs: 60000,
    }, () => {
      writeFileSync(process.env.LOCK_HELD, '');
      while (!existsSync(process.env.LOCK_RELEASED)) Atomics.wait(wait, 0, 0, 5);
    });
  `], {
    env: { ...process.env, LOCK_MODULE: import.meta.resolve('@openclaw/fs-safe/file-lock'), LOCK_FILE: credentialsPath(s.home), LOCK_HELD: held, LOCK_RELEASED: released },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const exited = new Promise((resolve) => child.on('exit', resolve));
  while (!existsSync(held)) {
    if (child.exitCode !== null) throw new Error('the lock holder ended before it held the lock');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  return async () => {
    writeFileSync(released, '');
    const code = await exited;
    rmSync(held, { force: true });
    rmSync(released, { force: true });
    if (code !== 0) throw new Error(`the lock holder ended with status ${code}`);
  };
}

let running = null;
const realLog = console.log;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  if (running === null || url.origin !== ORIGIN) throw new TypeError('fetch failed');
  const s = running;
  switch (url.pathname) {
    case '/api/v1/host': return s.description.promise;
    case '/api/v1/auth/device': return Response.json({ device_code: 'device', user_code: 'code', verification_uri: ORIGIN, interval: 0.001, expires_in: 600 });
    case '/api/v1/auth/token': {
      const body = JSON.parse(init?.body ?? '{}');
      if (body.grant_type !== 'urn:ietf:params:oauth:grant-type:device_code' || s.issue === null) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      const pair = pairOf(s.issue);
      return Response.json({ access_token: pair.access, refresh_token: pair.refresh, expires_in: (pair.accessExpiresAt - NOW) / 1000 });
    }
    case '/api/v1/host/me': return Response.json({ id: '1', login: 'reader', display_name: 'Reader' });
    case '/api/v1/auth/revoke': {
      const bearer = new Headers(init?.headers).get('authorization') ?? '';
      s.revoked.push(bearer.replace(/^Bearer /, ''));
      if (s.stopping) return Response.json({});
      // Held until `answer`; the waiting `fail` learns of the request.
      const held = Promise.withResolvers();
      s.held.push(held.resolve);
      s.asked.resolve();
      return held.promise;
    }
    default: return new Response(null, { status: 404 });
  }
};

function slotOf(s) {
  return fileCredentialStore(s.home, ORIGIN).read().then(nameOf);
}

export function start() {
  const home = mkdtempSync(join(tmpdir(), 'spex-guard-login-rollback-'));
  process.env.SPEX_HOME = home;
  const s = { home, issue: null, description: Promise.withResolvers(), outcome: null, revoked: [], held: [], asked: Promise.withResolvers(), stopping: false };
  running = s;
  return s;
}

export const events = {
  // Another process stores the named pair, or removes the slot's pair.
  async outside(s, { pair }) {
    const store = fileCredentialStore(s.home, ORIGIN);
    const current = await store.read();
    if (!store.replace(current, pair === null ? null : pairOf(pair))) throw new Error('the outside write did not take');
  },
  // A forced Space login, run until its device flow has ended: the
  // command releases its first interrupt hold where the flow ends.
  async signin(s, { issued }) {
    s.issue = issued;
    s.description = Promise.withResolvers();
    const flowEnded = Promise.withResolvers();
    const realNow = Date.now;
    Date.now = () => NOW;
    console.log = () => {};
    try {
      s.outcome = login(['--space', ORIGIN, '--force'], { requested: false, hold: () => flowEnded.resolve });
      s.outcome.catch(() => undefined);
      await Promise.race([flowEnded.promise, s.outcome]);
    } finally {
      Date.now = realNow;
    }
    if (await Promise.race([s.outcome.then(() => true, () => true), Promise.resolve(false)])) {
      console.log = realLog;
      await s.outcome; // ended before its record: a failing binding
      throw new Error('the login ended before its record');
    }
    return { slot: await slotOf(s) };
  },
  // Where busy, another process takes the credential file's lock;
  // home.yaml turns unreadable, the Space's name arrives, and the
  // login's record fails; the login goes on until it asks a revocation
  // or ends; the slot is read then, and the lock is released.
  async fail(s, { busy }) {
    const before = s.revoked.length;
    const release = busy ? await holdLock(s) : null;
    let slot;
    try {
      writeFileSync(homeFilePath(s.home), 'format: 999\n');
      s.description.resolve(Response.json({ display_name: 'Space', git_origin: ORIGIN }));
      // The record fails here, so home.yaml goes before the login could
      // end, and a later login of the sequence starts as the first did.
      await settle(s);
      slot = await slotOf(s);
    } finally {
      if (release) await release();
      rmSync(homeFilePath(s.home), { force: true });
    }
    const revoked = [...new Set(s.revoked.slice(before).map((access) => revokedOf(s, access)))];
    return { slot, revoked };
  },
  // The Space answers the revocations it holds; the login goes on until
  // it ends, or asks another revocation, which is answered in turn.
  async answer(s) {
    if (s.outcome === null) throw new Error('no login awaits an answer');
    const before = s.revoked.length;
    answerHeld(s);
    while (s.outcome !== null) {
      await settle(s);
      answerHeld(s);
    }
    const revoked = [...new Set(s.revoked.slice(before).map((access) => revokedOf(s, access)))];
    return { slot: await slotOf(s), revoked };
  },
};

export async function stop(s) {
  if (!s) return;
  if (s.outcome) {
    s.description.resolve(Response.json({ display_name: 'Space', git_origin: ORIGIN }));
    s.stopping = true;
    answerHeld(s);
    await Promise.allSettled([s.outcome]);
  }
  console.log = realLog;
  if (running === s) running = null;
  rmSync(s.home, { recursive: true, force: true });
}
