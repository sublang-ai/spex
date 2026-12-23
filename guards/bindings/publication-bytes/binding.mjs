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
// module too. Once the registry has answered, it notes each file of the
// folder the publication reads, and holds the publication just after the
// `readFile` that brings it to the point `begin` names, until `finish`
// lets it go on; the registry's answer itself can be held back so. A
// publication reports whether it sent a release and
// what that release holds, compared file by file with the folder as it
// was when the publication began and as it is after the person's
// rewrites. The module holds no expected outcome.

import fs, { cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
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
// The text of the person's `n`th rewrite in a sequence: the text's last
// four letters give way to `n`, so it is never one `spex export` wrote
// nor one an earlier rewrite wrote, and as long as the one before.
const numbered = (text, n) => text.replace(/.{4}(?=\n*$)/, ` ${String(n).padStart(3, '0')}`);
// The line of meta.yaml holding the description, as `spex export` writes
// it: a key at the start of a line and its value on that line.
const DESCRIPTION = /^description: .*$/m;
// Its license line.
const LICENSE = /^license: .*\n/m;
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
  if (publication !== null && method === 'GET' && parsed.pathname === ORGS_PATH) {
    if (publication.at === 0) await wait(publication);
    publication.answered = true;
  }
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

// The file of the running publication's folder a reading names, by its
// absolute path, where the registry has answered; else null.
function folderFile(file) {
  const publication = running;
  if (publication === null || !publication.answered) return null;
  const path = pathOf(file);
  return path !== null && publication.paths.has(path) ? path : null;
}

// The publication has come to the point it is to wait at: it waits, once,
// until `finish` lets it go on.
async function wait(publication) {
  if (publication.reached) return;
  publication.reached = true;
  publication.held.resolve();
  await publication.go.promise;
}

// After a `readFile` of a file of the folder has returned: where the
// publication has now come to the point it is to wait at, it waits here,
// before its caller gets the bytes, until `finish` lets it go on.
async function afterReading() {
  const publication = running;
  if (publication.at === null || publication.at === 0 || publication.reached) return;
  const { read, manifest, skill, paths } = publication;
  const here = publication.at === 1 ? read.has(manifest) && !read.has(skill) : read.size === paths.size;
  if (here) await wait(publication);
}

// Node's own readings, wrapped: each returns what Node returned, the
// publication waiting where it is due to.
const realReadFile = fsp.readFile;
const realReadFileSync = fs.readFileSync;
fsp.readFile = async function readFile(file, ...rest) {
  const path = folderFile(file);
  const bytes = await realReadFile.call(this, file, ...rest);
  if (path !== null && folderFile(file) === path) {
    running.read.add(path);
    await afterReading();
  }
  return bytes;
};
fs.readFileSync = function readFileSync(file, ...rest) {
  const bytes = realReadFileSync.call(this, file, ...rest);
  const path = folderFile(file);
  if (path !== null) running.read.add(path);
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
      else files.set(relative(folder, path).split(sep).join('/'), { data: realReadFileSync(path), executable: (stat.mode & 0o100) !== 0 });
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

// Whether two files hold the same bytes.
const same = (a, b) => a !== undefined && b !== undefined && a.data.equals(b.data);

// What a publication sent: whether it sent a release and, where it did,
// the bytes the release holds of each of the folder's three files and
// whether it holds these files, executable bits included, and no more.
function sentBy(state, publication) {
  if (publication.uploads.length > 1) throw new Error(`the publication sent ${publication.uploads.length} releases`);
  if (publication.uploads.length === 0) return { sent: false, manifest: null, skill: null, readme: null, whole: null };
  const release = releaseFiles(publication.uploads[0]);
  const { before } = publication;
  const now = filesOf(state.folder);
  const bytes = (path) => (same(release.get(path), before.get(path)) ? 'before' : same(release.get(path), now.get(path)) ? 'after' : 'other');
  const whole = [...release.keys()].sort().join('\n') === [...now.keys()].sort().join('\n')
    && [...now].every(([path, { executable }]) => release.get(path).executable === executable);
  const { manifest, skill, readme } = state.files;
  return { sent: true, manifest: bytes(manifest), skill: bytes(skill), readme: bytes(readme), whole };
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
  writeFileSync(join(project, 'spex.yaml'), `format: 2\nregistry: ${registry.url}\npackages: {}\n`);
  cpSync(packages, join(project, 'spex-packages'), { recursive: true });
  const folder = realpathSync(join(project, 'spex-packages', ...PACKAGE.split('/')));
  const skill = [...filesOf(folder).keys()].find((path) => path.endsWith('/SKILL.md'));
  if (!skill) throw new Error('the folder holds no SKILL.md');
  if (filesOf(folder).size !== 3) throw new Error('the folder holds other files than its three');
  return { base, project, registry, folder, files: { manifest: 'meta.yaml', skill, readme: 'README.md' }, rewrites: 0, publication: null };
}

// Let the publication end, and give what it sent, once nothing it did
// goes unseen.
async function ended(state, publication) {
  await publication.call;
  state.publication = null;
  if (strays.length > 0) throw new Error(`a request left the stand-in registry: ${strays[0]}`);
  if (publication.unreadable) throw new Error('an upload carried a body this binding cannot read');
  return sentBy(state, publication);
}

// Begin `spex publish acme/kit` in the project, to wait where `at` says,
// or nowhere where it is null.
function begun(state, at) {
  if (state.publication !== null) throw new Error('a publication is not finished');
  const path = (file) => join(state.folder, ...file.split('/'));
  const before = filesOf(state.folder);
  const publication = {
    at,
    before,
    paths: new Set([...before.keys()].map(path)),
    manifest: path(state.files.manifest),
    skill: path(state.files.skill),
    answered: false,
    read: new Set(),
    reached: false,
    held: Promise.withResolvers(),
    go: Promise.withResolvers(),
    uploads: [],
    unreadable: false,
  };
  running = publication;
  publication.call = run(state.project, publish, [PACKAGE]).finally(() => { if (running === publication) running = null; });
  state.publication = publication;
  return publication;
}

// Rewrite a file of the folder from its text, to one it has not held,
// its times as they were: a rewrite shows in the bytes alone, so a
// publication comparing less than the bytes takes it for no change.
function rewrite(state, file, next) {
  state.rewrites += 1;
  const path = join(state.folder, ...file.split('/'));
  const text = realReadFileSync(path, 'utf8');
  const rewritten = next(text, state.rewrites);
  if (rewritten === text) throw new Error(`${file} is not as the folder was built`);
  const { atime, mtime } = lstatSync(path);
  writeFileSync(path, rewritten);
  utimesSync(path, atime, mtime);
}

export const events = {
  // `spex publish acme/kit` in the project, from beginning to end.
  publish(state) {
    return ended(state, begun(state, null));
  },
  // The same, until it waits at the point `at` names or ends; what it
  // sent, either way, is for `finish` to give.
  async begin(state, { at }) {
    const publication = begun(state, at);
    const waits = await Promise.race([publication.held.promise.then(() => true), publication.call.then(() => false)]);
    return { waits };
  },
  // The person rewrites the description in meta.yaml.
  rewriteManifest(state) {
    rewrite(state, state.files.manifest, (text, n) => text.replace(DESCRIPTION, (line) => numbered(line, n)));
  },
  // The person rewrites the body of the skill's SKILL.md.
  rewriteSkill(state) {
    rewrite(state, state.files.skill, (text, n) => numbered(text, n));
  },
  // The person rewrites a word of README.md.
  rewriteReadme(state) {
    rewrite(state, state.files.readme, (text, n) => numbered(text, n));
  },
  // The person takes the license out of meta.yaml.
  dropLicense(state) {
    rewrite(state, state.files.manifest, (text) => text.replace(LICENSE, ''));
  },
  // The publication begun goes on, where it waits, and ends.
  async finish(state) {
    const { publication } = state;
    if (publication === null) throw new Error('no publication was begun');
    publication.go.resolve();
    return ended(state, publication);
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
