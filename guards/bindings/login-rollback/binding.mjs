// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `login-rollback` (DR-252): `spex login --space <origin>
// --force`, the command line's own command as built in the copy, on a
// scratch home, at one Space this module answers through the global
// fetch. The Space confirms the device code at once, issues the pair a
// `signin` names and holds its display name back until `fail`, which
// turns home.yaml unreadable first, as the login's record then fails.
// Other processes' writes go through the library's own store of the
// slot. Each effect is read from the slot on disk and from the revoke
// requests the Space received; the module holds no expected outcome.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { login } from '../../../dist/commands/login.js';
import { fileCredentialStore } from '../../../dist/lib/git-host.js';
import { homeFilePath } from '../../../dist/lib/home-file.js';

const ORIGIN = 'https://space.example';
// The instant the sign-in's client reads as now, so a pair the Space
// issues carries the same expiry as one stored by another process:
// a pair is one value whoever stores it, and nothing depends on the clock.
const NOW = Date.UTC(2999, 0, 1);
const EXPIRES_IN = 3600;

/** The pair a value names, all three fields. */
function pairOf(name) {
  return { access: `${name}-access`, accessExpiresAt: NOW + EXPIRES_IN * 1000, refresh: `${name}-refresh` };
}

/** The value a stored pair is, read from its access secret; a pair no
 * value names throws, a failing binding. */
function nameOf(pair) {
  if (pair === null) return null;
  const match = /^(.+)-access$/.exec(pair.access);
  if (!match || JSON.stringify(pairOf(match[1])) !== JSON.stringify(pair)) throw new Error(`the slot holds a pair no value names: ${pair.access}`);
  return match[1];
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
      return Response.json({ access_token: pair.access, refresh_token: pair.refresh, expires_in: EXPIRES_IN });
    }
    case '/api/v1/host/me': return Response.json({ id: '1', login: 'reader', display_name: 'Reader' });
    case '/api/v1/auth/revoke': {
      const bearer = new Headers(init?.headers).get('authorization') ?? '';
      s.revoked.push(bearer.replace(/^Bearer /, ''));
      return Response.json({});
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
  const s = { home, issue: null, description: Promise.withResolvers(), outcome: null, revoked: [] };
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
  // home.yaml turns unreadable, the Space's name arrives, and the
  // login's record fails; the login ends.
  async fail(s) {
    const before = s.revoked.length;
    writeFileSync(homeFilePath(s.home), 'format: 999\n');
    s.description.resolve(Response.json({ display_name: 'Space', git_origin: ORIGIN }));
    try { await s.outcome; } catch { /* refused, as the record failed */ }
    s.outcome = null;
    console.log = realLog;
    rmSync(homeFilePath(s.home), { force: true });
    const revoked = [...new Set(s.revoked.slice(before).map((access) => {
      const match = /^(.+)-access$/.exec(access);
      if (!match) throw new Error(`the login revoked an access secret no value names: ${access}`);
      return match[1];
    }))];
    return { slot: await slotOf(s), revoked };
  },
};

export async function stop(s) {
  if (!s) return;
  if (s.outcome) {
    s.description.resolve(Response.json({ display_name: 'Space', git_origin: ORIGIN }));
    await Promise.allSettled([s.outcome]);
  }
  console.log = realLog;
  if (running === s) running = null;
  rmSync(s.home, { recursive: true, force: true });
}
