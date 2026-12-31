// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';

import { Environment, registrySettings } from '../../../dist/commands/environment.js';
import { parseLock, serializeLock } from '../../../dist/lib/environment/lock.js';
import { credentialsPath, fileCredentialStore } from '../../../dist/lib/git-host.js';
import { homeFilePath, newHomeFile } from '../../../dist/lib/home-file.js';

const pkg = 'acme/kit';
const version = '1.0.0';
const checksum = '0'.repeat(64);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifest = `format: 3\norg: acme\nname: kit\nversion: ${version}\ndescription: Fixture package.\nlicense: Apache-2.0\nmain: [skills/greet]\n`;
const skill = '---\nname: greet\ndescription: Greet the reader.\n---\n';
const inventory = [['meta.yaml', manifest], ['skills/greet/SKILL.md', skill]].map(([path, bytes]) => ({
  path, size: Buffer.byteLength(bytes), sha256: digest(bytes), executable: false,
}));
const descriptor = '/api/v1/registry';
const token = '/api/v1/auth/token';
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

// Read the slots independently of the code choosing the credential. The
// next send can follow either a rotation or a removal of a refused pair.
function grants(home) {
  const file = credentialsPath(home);
  const slots = existsSync(file) ? Object.keys(parse(readFileSync(file, 'utf8')).hosts) : [];
  const registries = [];
  const spaces = [];
  for (const slot of slots) {
    if (slot.startsWith('registry:')) registries.push(slot.slice('registry:'.length));
    else spaces.push(slot);
  }
  return { registries, spaces };
}

// Attribute the credentials by their synthetic bytes, independently of
// the destination, requested scope, and which slots remain in the home.
function observe(request, body, issued) {
  const registry = new Set();
  const space = new Set();
  const wire = [request.url, ...request.headers.values(), body].join('\n');
  for (const [secret, grant] of issued) {
    if (wire.includes(secret)) (grant.scope === 'registry' ? registry : space).add(grant.origin);
  }
  const auth = request.headers.get('authorization');
  const refresh = new URL(request.url).pathname === token ? JSON.parse(body).refresh_token : undefined;
  const other = (auth !== null && (!auth.startsWith('Bearer ') || !issued.has(auth.slice(7)))) ||
    (refresh !== undefined && !issued.has(refresh)) ||
    request.headers.has('proxy-authorization') || request.headers.has('cookie');
  return { registryFrom: [...registry], spaceFrom: [...space], other };
}

// Keep both listeners alive until the fetch settles. A failed response
// from the second still counts as delivery. Name ports by fixture role,
// independently of which URL the client chose or which server saw traffic.
export async function redirectProbe(t, first, second) {
  const labels = new Map();
  const hops = [];
  async function listen(label, target) {
    const server = createServer(async (req, res) => {
      const hop = { url: at + req.url, headers: new Headers(req.headers), body: '' };
      hops.push(hop);
      for await (const bytes of req) hop.body += bytes.toString();
      if (target) {
        res.writeHead(302, { location: target + req.url });
        hop.redirect = true;
      } else res.writeHead(502);
      res.end();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server[Symbol.asyncDispose]());
    const at = 'http://127.0.0.1:' + server.address().port;
    labels.set(at, label);
    return at;
  }
  const target = await listen(second);
  const source = await listen(first, target);
  return probe(t, source, { receivers: { labels, hops } });
}

// A fresh environment and one transport per test. All client
// and credential lookup code runs as built in the copy.
export function probe(t, origin, { registries = [], spaces = [], expired, revokeFirst = false, homeOrigin = origin, receivers } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spex-registry-calls-'));
  const home = join(root, 'home');
  const calls = [];
  const previous = process.env.SPEX_HOME;
  const line = recorder(t.name);
  t.after(() => {
    if (previous === undefined) delete process.env.SPEX_HOME;
    else process.env.SPEX_HOME = previous;
    rmSync(root, { force: true, recursive: true });
    line('end');
    assert.ok(calls.length > 0, 'no registry dispatch');
  });
  process.env.SPEX_HOME = home;
  mkdirSync(home);
  const file = homeFilePath(home);
  const info = newHomeFile(file, { env: { SPEX_HOST_URL: homeOrigin }, own: 'reader' });
  const issued = new Map();
  function issue(at, scope) {
    const id = issued.size;
    const access = `fixture-${id}-access`;
    const refresh = `fixture-${id}-refresh`;
    issued.set(access, { origin: at, scope, kind: 'access' });
    issued.set(refresh, { origin: at, scope, kind: 'refresh' });
    return { access, refresh, accessExpiresAt: Number.MAX_SAFE_INTEGER };
  }
  // Seed registry slots before adding legacy entries, so a broken
  // fallback on read cannot defeat setup through replace(null, pair).
  for (const at of registries) {
    const pair = issue(at, 'registry');
    if (at === expired) pair.accessExpiresAt = 0;
    assert.ok(fileCredentialStore(home, at).replace(null, pair));
  }
  // What an earlier version left where it signed in to a Space: the pair
  // under the bare origin and the entry in home.yaml. No code writes
  // either any more.
  const account = { id: 'reader', login: 'reader', displayName: 'Reader' };
  info.instances = spaces.map(at => ({ origin: at, clientId: 'spex', account }));
  if (spaces.length > 0) {
    mkdirSync(join(home, 'local'), { mode: 0o700, recursive: true });
    const path = credentialsPath(home);
    const hosts = existsSync(path) ? parse(readFileSync(path, 'utf8')).hosts : {};
    for (const at of spaces) hosts[at] = issue(at, 'space');
    writeFileSync(path, stringify({ format: 1, hosts }), { mode: 0o600 });
  }
  writeFileSync(file, JSON.stringify(info));
  writeFileSync(join(root, 'spex.yaml'), `format: 2\nregistry: ${origin}\npackages: {}\n`);
  const env = new Environment(root);
  // Calls are awaited in order. Keep the input to each operation across
  // its internal sends (refresh, result indexes), before client lookup.
  let selected = origin;
  const current = env.registryOf(env.readRequests().requests).origin;
  const fetch = globalThis.fetch;
  line('start');

  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    const { origin: to, pathname } = new URL(request.url);
    const label = at => receivers?.labels.get(at) ?? at;
    const params = {
      to: label(selected), ...grants(home), discovery: pathname === descriptor,
      search: pathname === '/api/v1/search', redirect: false,
    };
    calls.push({ to, pathname, method: request.method, redirect: request.redirect });
    // Only these two controlled origins may reach the network. Node's
    // internal redirect hops bypass the wrapper but reach the listeners.
    if (receivers?.labels.has(to)) {
      const hops = receivers.hops;
      try {
        return await fetch(request);
      } finally {
        const received = hops.splice(0);
        params.redirect = received.some(hop => hop.redirect);
        const credentials = received.map(hop => observe(hop, hop.body, issued));
        const effect = {
          contacted: [...new Set(received.map(hop => label(new URL(hop.url).origin)))],
          registryFrom: [...new Set(credentials.flatMap(c => c.registryFrom))],
          spaceFrom: [...new Set(credentials.flatMap(c => c.spaceFrom))],
          other: credentials.some(c => c.other),
        };
        line('record', { event: 'call', params, effect });
      }
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    const body = new TextDecoder().decode(bytes);
    const effect = { contacted: [to], ...observe(request, body, issued) };
    line('record', { event: 'call', params, effect });
    if (revokeFirst && calls.length === 1) {
      return Response.json({ error: { code: 'token_revoked', message: 'The presented grant was revoked.' } }, { status: 401 });
    }
    switch (pathname) {
      case descriptor: return Response.json({ origin: to, display_name: 'Packages', providers: [] });
      case token: {
        const { scope, refresh_token } = JSON.parse(body);
        const grant = issued.get(refresh_token);
        if (grant?.kind !== 'refresh' || grant.scope !== scope || grant.origin !== to) {
          return Response.json({ error: 'invalid_grant' }, { status: 401 });
        }
        const pair = issue(to, scope);
        return Response.json({ access_token: pair.access, refresh_token: pair.refresh, expires_in: 3600 });
      }
      case '/api/v1/whoami': return Response.json({ id: 'reader', login: 'reader' });
      case '/api/v1/account/orgs': return Response.json({ orgs: [{ name: 'acme', path: 'acme', role: 'Owner' }] });
      case '/api/v1/search': return Response.json({ results: [{ org: 'acme', name: 'kit', description: 'Fixture package.' }] });
      case `/api/v1/packages/${pkg}`: return Response.json({
        org: 'acme', name: 'kit', latest: version,
        versions: [{ version, format: 3, checksum, dependencies: {}, yanked: false, suppressed: false }],
      });
      case `/api/v1/packages/${pkg}/${version}`:
        if (request.method === 'PUT') {
          return Response.json({ org: 'acme', name: 'kit', version, checksum: digest(bytes) }, { status: 201 });
        }
        return Response.json({
          org: 'acme', name: 'kit', format: 3, version, checksum,
          dependencies: {}, yanked: false, suppressed: false, files: inventory,
          dist: { tarball: `/api/v1/packages/${pkg}/${version}/download`, sha256: checksum },
        });
      case `/acme/kit/${version}/meta.yaml`: return new Response(manifest);
      default: return new Response('file bytes');
    }
  });

  return {
    calls,
    search() {
      selected = origin;
      const target = env.registryOf(registrySettings(env.requestsFile));
      return env.registryAt(target.origin).search('kit');
    },
    index(at) {
      selected = at ?? origin;
      return env.registryAt(at ?? current).index(pkg);
    },
    describe(at) {
      selected = at ?? origin;
      return env.registryClientAt(at ?? current).describe();
    },
    // Exercise the CLI's exact-install choice with a parsed lock entry.
    locked(at) {
      selected = at;
      const source = { registry: at, version, checksum };
      const entry = { source, requiredBy: [], main: ['skills/greet'], files: inventory.map(({ size, ...file }) => file) };
      const lock = parseLock(serializeLock({ format: 2, requests: checksum, packages: { [pkg]: entry } }));
      const [registry] = env.installRegistries(current, lock.packages[pkg].source);
      return registry.archive(pkg, version);
    },
    async packageCalls(at) {
      selected = at;
      const registry = env.registryAt(at);
      await registry.search('kit');
      await registry.version(pkg, version);
      await registry.file(pkg, version, 'meta.yaml');
      await env.registryClientAt(at).checkPublishOrg(pkg);
      await registry.publish(pkg, version, new Uint8Array([1, 2, 3]));
      return env.loginAt(at);
    },
  };
}
