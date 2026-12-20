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
// node:fs/promises passes through this module too, which holds the
// publication at the first such reading of the folder's README.md once
// the registry has answered, until `finish` lets it go on; the person's
// rewrite of README.md or of the description in meta.yaml is an event of
// its own. A publication reports
// whether it sent a release and what that release holds, compared file
// by file with the folder as it was when the publication began and as it
// is after the person's rewrites; it holds no expected outcome.

import { cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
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
// The text of the person's `n`th rewrite in a sequence, of README.md or
// of the description in meta.yaml: never one `spex export` wrote nor one
// an earlier rewrite wrote, so every rewrite changes the file.
const rewriteText = (n) => `# acme/kit\n\nRewritten by the person, rewrite ${n}.\n`;
const describeText = (n) => `Described anew by the person, rewrite ${n}.`;
// The line of meta.yaml holding the description, as `spex export` writes
// it: a key at the start of a line and its value on that line.
const DESCRIPTION = /^description: .*$/m;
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
// orgs arms the hold, and the body of each upload, a PUT under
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

// After a reading of `file` has returned through `readFile`: where the
// running publication has had the registry's answer, has not yet been
// held and `file` is its README.md, the publication waits here, before
// its caller gets the bytes, until `finish` lets it go on. The bytes that
// reading returned are the file's before any rewrite while it waits.
async function afterReading(file) {
  const publication = running;
  if (publication === null || !publication.answered || publication.reached) return;
  if (pathOf(file) !== publication.readme) return;
  publication.reached = true;
  publication.held.resolve();
  await publication.go.promise;
}

// Node's own reading, wrapped: it returns what Node returned, the
// publication waiting first where it is due to.
const realReadFile = fsp.readFile;
fsp.readFile = async function readFile(file, ...rest) {
  const bytes = await realReadFile.call(this, file, ...rest);
  await afterReading(file);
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
    const mode = parseInt(text(header.subarray(100, 108)).trim() || '0', 8);
    if (type === '0') files.set(path, { data: Buffer.from(data), executable: (mode & 0o100) !== 0 });
  }
  return files;
}

// The files of a folder, by path from it written with `/`: their bytes
// and executable bit, read without the publication's wrapped reading.
function filesOf(folder) {
  const files = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (stat.isDirectory()) walk(path);
      else files.set(relative(folder, path).split(sep).join('/'), { data: readFileSync(path), executable: (stat.mode & 0o100) !== 0 });
    }
  };
  walk(folder);
  return files;
}

// The files a release archive holds under its root `kit/`, as
// `filesOf` gives them; an entry outside that root counts as a file of
// its own, so that it matches no folder.
function releaseFiles(tgz) {
  const files = new Map();
  for (const [path, entry] of entriesOf(tgz)) {
    files.set(path.startsWith('kit/') ? path.slice('kit/'.length) : `../${path}`, entry);
  }
  return files;
}

// Whether two sets of files hold the same paths, bytes and executable
// bits.
function same(a, b) {
  if (a.size !== b.size) return false;
  for (const [path, file] of a) {
    const other = b.get(path);
    if (!other || other.executable !== file.executable || !Buffer.from(other.data).equals(Buffer.from(file.data))) return false;
  }
  return true;
}

// What the release sent holds: `begun` where it holds every file of the
// folder as the publication began, `edited` where it holds them as they
// are now and that differs, else `other`; null where none was sent.
function releaseOf(publication, folder) {
  if (publication.uploads.length > 1) throw new Error(`the publication sent ${publication.uploads.length} releases`);
  if (publication.uploads.length === 0) return null;
  const sent = releaseFiles(publication.uploads[0]);
  if (same(sent, publication.begun)) return 'begun';
  if (same(sent, filesOf(folder))) return 'edited';
  return 'other';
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
    if (!filesOf(folder).has('README.md')) throw new Error('spex export wrote no README.md');
    return { packages: join(project, 'spex-packages') };
  })();
  return built;
}

// A fresh state for one sequence: a home signed in for publishing at a
// stand-in registry of its own, and a project naming that registry in
// its spex.yaml and holding the folder as `spex export` built it. The
// empty .git folder makes the project its own root.
export async function start() {
  const { packages } = await build();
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
  const folder = realpathSync(join(project, 'spex-packages', ...PACKAGE.split('/')));
  return { base, project, registry, folder, readme: join(folder, 'README.md'), meta: join(folder, 'meta.yaml'), rewrites: 0, publication: null };
}

// Wait for the publication to be held or to end, whichever comes first.
async function heldOrEnded(publication) {
  return Promise.race([publication.held.promise.then(() => true), publication.call.then(() => false)]);
}

// The checks every event makes of what the publication did.
function checked(publication) {
  if (strays.length > 0) throw new Error(`a request left the stand-in registry: ${strays[0]}`);
  if (publication.unreadable) throw new Error('an upload carried a body this binding cannot read');
}

export const events = {
  // `spex publish acme/kit` in the project, until its capture's first
  // reading of README.md once the registry has answered, where it waits,
  // or until it ends.
  async publish(state) {
    const publication = {
      readme: state.readme,
      begun: filesOf(state.folder),
      answered: false,
      reached: false,
      held: Promise.withResolvers(),
      go: Promise.withResolvers(),
      uploads: [],
      unreadable: false,
    };
    running = publication;
    publication.call = run(state.project, publish, [PACKAGE]).finally(() => { if (running === publication) running = null; });
    state.publication = publication;
    const held = await heldOrEnded(publication);
    if (!held) {
      await publication.call;
      state.publication = null;
    }
    checked(publication);
    return { held, sent: publication.uploads.length > 0, release: releaseOf(publication, state.folder) };
  },
  // The person rewrites README.md, or the description in meta.yaml, with
  // a text it has not held before; the rest of meta.yaml stays as it was.
  rewrite(state, { file }) {
    state.rewrites += 1;
    if (file === 'readme') {
      writeFileSync(state.readme, rewriteText(state.rewrites));
    } else if (file === 'manifest') {
      const text = readFileSync(state.meta, 'utf8');
      if (!DESCRIPTION.test(text)) throw new Error('meta.yaml holds no description line');
      writeFileSync(state.meta, text.replace(DESCRIPTION, `description: ${describeText(state.rewrites)}`));
    } else {
      throw new Error(`no file ${file} to rewrite`);
    }
  },
  // The publication that waits goes on and ends.
  async finish(state) {
    const publication = state.publication;
    if (publication === null) throw new Error('no publication waits');
    publication.go.resolve();
    await publication.call;
    state.publication = null;
    checked(publication);
    return { sent: publication.uploads.length > 0, release: releaseOf(publication, state.folder) };
  },
};

export async function stop(state) {
  if (state?.publication) {
    state.publication.go.resolve();
    await Promise.allSettled([state.publication.call]);
  }
  running = null;
  if (!state) return;
  allowed.delete(state.registry.url);
  await state.registry.close();
  rmSync(state.base, { recursive: true, force: true });
}
