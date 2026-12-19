// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `publication-bytes` (DR-252): `spex publish acme/kit`, the
// command line's own command as built in the copy, in a project whose
// package folder the copy's own `spex export` built, on a home signed in
// for publishing at the library's stand-in registry on 127.0.0.1, which
// lets the account publish to `acme`. Every request passes through the
// global fetch, where this module notes the registry's answer to which
// orgs the account may publish to and keeps the body of every upload.
// Every reading of a file's bytes through Node's `readFile` of
// node:fs/promises or `readFileSync` of node:fs passes through this
// module too, which, where the event asks for a rewrite, rewrites the
// folder's README.md just after the publication's first reading of it
// once the registry has answered. A publication reports whether it sent
// a release and whether that release's README.md holds the rewrite,
// read from the bytes sent; it holds no expected outcome.

import fs, { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { exportPackage } from '../../../dist/commands/export.js';
import { credentialsOf } from '../../../dist/commands/home.js';
import { publish } from '../../../dist/commands/publish.js';
import { Refusal } from '../../../dist/commands/run.js';
import { startStandinRegistry } from '../../../dist/testing/standin-registry.js';

// The package the project develops.
const PACKAGE = 'acme/kit';
// The skill its folder is built from, as an author writes one.
const SKILL = '---\nname: greet\ndescription: Greet the reader.\n---\n\n# Greet\n\nSay hello.\n';
// The text the person writes over README.md where it holds the text
// `spex export` wrote; where it holds this text, the person writes back
// what `spex export` wrote, so every rewrite changes the file.
const OTHER = '# acme/kit\n\nRewritten by the person while the publication ran.\n';
// The account's sign-in for publishing: an access secret that expires
// far beyond any run, so no publication refreshes it and nothing depends
// on the clock.
const TOKEN = 'spex-guard-publication-bytes-access';
const PAIR = { access: TOKEN, accessExpiresAt: Date.UTC(2999, 0, 1), refresh: 'spex-guard-publication-bytes-refresh' };
// The org the registry lets the account publish to.
const ORGS = [{ name: 'acme', path: 'acme', role: 'Owner' }];
// The question a publication asks the registry before it uploads.
const ORGS_PATH = '/api/v1/account/orgs';

// The publication running, or null.
let running = null;

// Every request the code sends goes through the global fetch. A request
// to any origin but the stand-in of the running sequence is refused as a
// network failure and fails the event, so no run reaches a real service.
// While a publication runs, the answer to its question for the account's
// orgs arms the rewrite, and the body of each upload, a PUT under
// /api/v1/packages/, is kept as it was sent.
const allowed = new Set();
const strays = [];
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
  const publication = running;
  if (publication !== null && method === 'PUT' && parsed.pathname.startsWith('/api/v1/packages/')) {
    const body = init?.body;
    if (body instanceof Uint8Array) publication.uploads.push(new Uint8Array(body));
    else if (body instanceof ArrayBuffer) publication.uploads.push(new Uint8Array(body.slice(0)));
    else publication.unreadable = true;
  }
  const response = await realFetch(input, init);
  if (publication !== null && method === 'GET' && parsed.pathname === ORGS_PATH) publication.answered = true;
  return response;
};

// The path a reading names, as an absolute path with links followed
// where it exists; null for a file handle or a descriptor.
function pathOf(file) {
  let path;
  if (typeof file === 'string') path = file;
  else if (file instanceof URL) path = fileURLToPath(file);
  else if (Buffer.isBuffer(file)) path = file.toString('utf8');
  else return null;
  const full = resolve(path);
  try { return realpathSync(full); } catch { return full; }
}

// After a reading of `file` has returned: where the running publication
// asks for a rewrite, has had the registry's answer and has not yet been
// rewritten, and `file` is its README.md, the person rewrites it now.
function afterReading(file) {
  const publication = running;
  if (publication === null || !publication.rewrite || !publication.answered || publication.written !== null) return;
  if (pathOf(file) !== publication.readme) return;
  const before = realReadFileSync(publication.readme, 'utf8');
  const text = before === OTHER ? publication.authored : OTHER;
  realWriteFileSync(publication.readme, text);
  publication.written = text;
}

// Node's own readings, wrapped: each returns what Node returned, and the
// rewrite, where due, follows it before the caller sees the bytes.
const realReadFileSync = fs.readFileSync;
const realWriteFileSync = fs.writeFileSync;
const realReadFile = fsp.readFile;
fs.readFileSync = function readFileSync(file, ...rest) {
  const bytes = realReadFileSync.call(this, file, ...rest);
  afterReading(file);
  return bytes;
};
fsp.readFile = async function readFile(file, ...rest) {
  const bytes = await realReadFile.call(this, file, ...rest);
  afterReading(file);
  return bytes;
};
syncBuiltinESMExports();

// The files a gzipped tarball holds at `<pkg>/<path>`: ustar entries, a
// pax `path` record standing for a long path.
function entriesOf(tgz) {
  const tar = gunzipSync(tgz);
  const text = (bytes) => { const end = bytes.indexOf(0); return bytes.subarray(0, end < 0 ? bytes.length : end).toString('utf8'); };
  const files = new Map();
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
    if (type === '0') files.set(path, Buffer.from(data));
  }
  return files;
}

// The README.md at the root of a release archive, as text.
function readmeIn(tgz) {
  const readmes = [...entriesOf(tgz)].filter(([path]) => /^[^/]+\/README\.md$/.test(path));
  if (readmes.length !== 1) throw new Error(`an uploaded release holds ${readmes.length} README.md files at its root`);
  return readmes[0][1].toString('utf8');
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

// The package folder, built once for the process by the copy's own
// `spex export` from the one skill, in a project of its own with a home
// of its own, and copied into every sequence's project.
let built = null;
function build() {
  built ??= (async () => {
    const base = mkdtempSync(join(tmpdir(), 'spex-guard-publication-bytes-built-'));
    const home = join(base, 'home');
    const project = join(base, 'project');
    mkdirSync(home);
    mkdirSync(join(project, '.git'), { recursive: true });
    mkdirSync(join(project, '.claude', 'skills', 'greet'), { recursive: true });
    writeFileSync(join(project, '.claude', 'skills', 'greet', 'SKILL.md'), SKILL);
    process.env.SPEX_HOME = home;
    delete process.env.SPEX_HOST_URL;
    await run(project, exportPackage, [PACKAGE, '--skill', '.claude/skills/greet', '--license', 'Apache-2.0']);
    const folder = join(project, 'spex-packages', ...PACKAGE.split('/'));
    const authored = readFileSync(join(folder, 'README.md'), 'utf8');
    if (authored === OTHER) throw new Error('spex export wrote the rewrite text into README.md');
    return { packages: join(project, 'spex-packages'), authored };
  })();
  return built;
}

// A fresh state for one sequence: a home signed in for publishing at a
// stand-in registry of its own, and a project naming that registry in
// its spex.yaml and holding the folder as `spex export` built it. The
// empty .git folder makes the project its own root.
export async function start() {
  const { packages, authored } = await build();
  const base = mkdtempSync(join(tmpdir(), 'spex-guard-publication-bytes-'));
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
  cpSync(packages, join(project, 'spex-packages'), { recursive: true });
  const readme = realpathSync(join(project, 'spex-packages', ...PACKAGE.split('/'), 'README.md'));
  return { base, project, registry, readme, authored };
}

export const events = {
  // `spex publish acme/kit` in the project, the person rewriting its
  // README.md just after the publication's first reading of it once the
  // registry has answered, where `rewrite` asks for it.
  async publish(state, { rewrite }) {
    const publication = { rewrite, readme: state.readme, authored: state.authored, answered: false, written: null, uploads: [], unreadable: false };
    running = publication;
    try {
      await run(state.project, publish, [PACKAGE]);
    } finally {
      running = null;
    }
    if (strays.length > 0) throw new Error(`a request left the stand-in registry: ${strays[0]}`);
    if (publication.unreadable) throw new Error('an upload carried a body this binding cannot read');
    if (rewrite && publication.written === null) {
      throw new Error(`the publication ${publication.answered ? 'read README.md no more once the registry had answered' : 'never had the registry\'s answer'}, so the person's rewrite could not be made as declared`);
    }
    if (publication.uploads.length > 1) throw new Error(`the publication sent ${publication.uploads.length} releases`);
    const sent = publication.uploads.length === 1;
    const rewritten = sent && publication.written !== null && readmeIn(publication.uploads[0]) === publication.written;
    return { sent, rewritten };
  },
};

export async function stop(state) {
  running = null;
  if (!state) return;
  allowed.delete(state.registry.url);
  await state.registry.close();
  rmSync(state.base, { recursive: true, force: true });
}
