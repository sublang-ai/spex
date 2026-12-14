// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `publications` (DR-252): `spex publish`, the command
// line's own command as built in the copy, in a project whose three
// package folders the copy's own `spex export` built, on a home signed
// in for publishing at the library's stand-in registry on 127.0.0.1,
// which lets the account publish to every org of those packages. Every
// request passes through the global fetch, where this module rewrites
// the folder's meta.yaml when a publication asks the registry for the
// account's orgs, where a rename is to happen then, and keeps the body
// of every upload. A publication reports the packages named in the
// meta.yaml of each release an upload carried, read from the bytes
// sent; it holds no expected outcome.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { parse } from 'yaml';

import { exportPackage } from '../../../dist/commands/export.js';
import { credentialsOf } from '../../../dist/commands/home.js';
import { publish } from '../../../dist/commands/publish.js';
import { Refusal } from '../../../dist/commands/run.js';
import { startStandinRegistry } from '../../../dist/testing/standin-registry.js';

// The declared packages, each developed in the project.
const PACKAGES = ['acme/kit', 'acme/tool', 'zeta/kit'];
// The skill each folder is built from, as an author writes one.
const SKILL = '---\nname: greet\ndescription: Greet the reader.\n---\n\n# Greet\n\nSay hello.\n';
// The account's sign-in for publishing: an access secret that expires
// far beyond any run, so no publication refreshes it and nothing depends
// on the clock.
const TOKEN = 'spex-guard-publications-access';
const PAIR = { access: TOKEN, accessExpiresAt: Date.UTC(2999, 0, 1), refresh: 'spex-guard-publications-refresh' };
// The orgs the registry lets the account publish to: every org of the
// declared packages.
const ORGS = [...new Set(PACKAGES.map((name) => name.split('/')[0]))].map((org) => ({ name: org, path: org, role: 'Owner' }));
// The question a publication asks the registry before it uploads.
const ORGS_PATH = '/api/v1/account/orgs';

// Every request the code sends goes through the global fetch. A request
// to any origin but the stand-in of the running sequence is refused as a
// network failure and fails the event, so no run reaches a real service.
// While a publication runs, its question for the account's orgs first
// performs the rename the event asks for, once, and the body of each
// upload, a PUT under /api/v1/packages/, is kept as it was sent.
const allowed = new Set();
const strays = [];
let running = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let parsed = null;
  try { parsed = new URL(url); } catch { /* refused below */ }
  if (parsed === null || !allowed.has(parsed.origin)) {
    strays.push(url);
    throw new TypeError('fetch failed');
  }
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (running !== null && method === 'GET' && parsed.pathname === ORGS_PATH && running.rename !== null && !running.renamed) {
    running.renamed = true;
    rewrite(running.project, running.name, running.rename);
  }
  if (running !== null && method === 'PUT' && parsed.pathname.startsWith('/api/v1/packages/')) {
    const body = init?.body;
    if (body instanceof Uint8Array) running.uploads.push(new Uint8Array(body));
    else if (body instanceof ArrayBuffer) running.uploads.push(new Uint8Array(body.slice(0)));
    else running.unreadable = true;
  }
  return realFetch(input, init);
};

// The person rewrites the meta.yaml of `folder`'s folder to name
// `names`: its top-level org and name lines, every other line kept.
function rewrite(project, folder, names) {
  const file = join(project, 'spex-packages', ...folder.split('/'), 'meta.yaml');
  const text = readFileSync(file, 'utf8');
  const [org, name] = names.split('/');
  const next = text.replace(/^org:.*$/m, `org: ${org}`).replace(/^name:.*$/m, `name: ${name}`);
  const before = parse(text);
  const after = parse(next);
  if (after.org !== org || after.name !== name || JSON.stringify({ ...before, org, name }) !== JSON.stringify(after)) {
    throw new Error(`spex-packages/${folder}/meta.yaml could not be rewritten to name ${names}`);
  }
  writeFileSync(file, next);
}

// The package the meta.yaml at the root of a release archive names, read
// from the gzipped tarball itself: ustar entries, a pax `path` record
// standing for a long path.
function namedIn(tgz) {
  const tar = gunzipSync(tgz);
  const text = (bytes) => { const end = bytes.indexOf(0); return bytes.subarray(0, end < 0 ? bytes.length : end).toString('utf8'); };
  const manifests = [];
  let longPath = null;
  for (let at = 0; at + 512 <= tar.length;) {
    const header = tar.subarray(at, at + 512);
    if (header.every((byte) => byte === 0)) break;
    const size = parseInt(text(header.subarray(124, 136)).trim() || '0', 8);
    const type = header[156] === 0 ? '0' : String.fromCharCode(header[156]);
    const prefix = text(header.subarray(345, 500));
    const name = text(header.subarray(0, 100));
    const data = tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') {
      longPath = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(data.toString('utf8'))?.[1] ?? null;
      continue;
    }
    const path = longPath ?? (prefix ? `${prefix}/${name}` : name);
    longPath = null;
    if (type === '0' && /^[^/]+\/meta\.yaml$/.test(path)) manifests.push(parse(data.toString('utf8')));
  }
  if (manifests.length !== 1) throw new Error(`an uploaded release holds ${manifests.length} meta.yaml files at its root`);
  const named = `${manifests[0]?.org}/${manifests[0]?.name}`;
  if (!PACKAGES.includes(named)) throw new Error(`an uploaded release's meta.yaml names ${named}, no declared package`);
  return named;
}

// Run a command of the command line in `cwd`, as from a shell there,
// its printed lines discarded; a refusal is the command failing as it
// says, and anything else is the binding's to report.
async function run(cwd, command, args) {
  const saved = { cwd: process.cwd(), log: console.log, warn: console.warn, error: console.error };
  process.chdir(cwd);
  console.log = console.warn = console.error = () => {};
  try {
    await command(args, undefined);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
  } finally {
    process.chdir(saved.cwd);
    console.log = saved.log;
    console.warn = saved.warn;
    console.error = saved.error;
  }
}

// The three package folders, built once for the process by the copy's
// own `spex export`, each from the one skill, in a project of their own
// with a home of its own, and copied into every sequence's project.
let built = null;
function build() {
  built ??= (async () => {
    const base = mkdtempSync(join(tmpdir(), 'spex-guard-publications-built-'));
    const home = join(base, 'home');
    const project = join(base, 'project');
    mkdirSync(home);
    mkdirSync(join(project, '.git'), { recursive: true });
    mkdirSync(join(project, '.claude', 'skills', 'greet'), { recursive: true });
    writeFileSync(join(project, '.claude', 'skills', 'greet', 'SKILL.md'), SKILL);
    process.env.SPEX_HOME = home;
    delete process.env.SPEX_HOST_URL;
    for (const name of PACKAGES) {
      await run(project, exportPackage, [name, '--skill', '.claude/skills/greet', '--license', 'Apache-2.0']);
      const manifest = parse(readFileSync(join(project, 'spex-packages', ...name.split('/'), 'meta.yaml'), 'utf8'));
      if (`${manifest.org}/${manifest.name}` !== name) throw new Error(`spex export did not build ${name}`);
    }
    return join(project, 'spex-packages');
  })();
  return built;
}

// A fresh state for one sequence: a home signed in for publishing at a
// stand-in registry of its own, and a project naming that registry in
// its spex.yaml and holding the three folders as `spex export` built
// them, each naming its own package. The empty .git folder makes the
// project its own root.
export async function start() {
  const folders = await build();
  const base = mkdtempSync(join(tmpdir(), 'spex-guard-publications-'));
  const home = join(base, 'home');
  const project = join(base, 'project');
  mkdirSync(home);
  mkdirSync(join(project, '.git'), { recursive: true });
  process.env.SPEX_HOME = home;
  delete process.env.SPEX_HOST_URL;
  strays.length = 0;
  running = null;
  const dir = join(base, 'registry');
  mkdirSync(dir);
  const registry = await startStandinRegistry({ dir });
  allowed.add(registry.url);
  registry.script.setOrgs(TOKEN, ORGS);
  const store = credentialsOf(home, registry.url, 'registry');
  if (!store.replace(await store.read(), PAIR)) throw new Error('the sign-in changed while it was stored');
  writeFileSync(join(project, 'spex.yaml'), `format: 1\nregistry: ${registry.url}\npackages: {}\n`);
  cpSync(folders, join(project, 'spex-packages'), { recursive: true });
  return { base, project, registry };
}

export const events = {
  write(state, { folder, names }) {
    rewrite(state.project, folder, names);
  },

  // `spex publish <name>` in the project. The rename, where the event
  // has one, is performed when the publication asks the registry for
  // the account's orgs, or else just as the command ends.
  async publish(state, { name, rename }) {
    const publication = { project: state.project, name, rename, renamed: false, uploads: [], unreadable: false };
    running = publication;
    try {
      await run(state.project, publish, [name]);
    } finally {
      running = null;
    }
    if (rename !== null && !publication.renamed) rewrite(state.project, name, rename);
    if (strays.length > 0) throw new Error(`a request left the stand-in registry: ${strays[0]}`);
    if (publication.unreadable) throw new Error('an upload carried a body this binding cannot read');
    return { uploaded: [...new Set(publication.uploads.map(namedIn))].sort() };
  },
};

export async function stop(state) {
  if (!state) return;
  allowed.delete(state.registry.url);
  await state.registry.close();
  rmSync(state.base, { recursive: true, force: true });
}
