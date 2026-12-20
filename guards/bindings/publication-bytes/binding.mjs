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
// module too. Once the registry has answered, it notes whether a reading
// of a file of the folder returned other bytes than the publication's
// first reading of that file; it holds the publication just after the
// `readFile` by which it has read every file of the folder once, until
// `proceed` or `finish` lets it go on, and, on `proceed`, again just
// before its next `readFile` of a file it has read, until `finish`. The
// person's rewrite of a file, and putting a file back as it was, are
// events of their own. A publication reports whether it sent a release,
// what that release holds, compared file by file with the folder as it
// was when the publication began and as it is after the person's
// rewrites, and whether a reading returned other bytes; it holds no
// expected outcome. A host's publication through the library with a
// supplied org and license, as the app makes one, is an event of its
// own, observed by the same uploads.

import fs, { cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parse as parseYaml } from 'yaml';

import { exportPackage } from '../../../dist/commands/export.js';
import { credentialsOf } from '../../../dist/commands/home.js';
import { publish } from '../../../dist/commands/publish.js';
import { preparePublication } from '../../../dist/lib/environment/archive.js';
import { FormatError } from '../../../dist/lib/environment/format.js';
import { RegistryClient, RegistryError } from '../../../dist/lib/environment/registry.js';
import { Refusal } from '../../../dist/commands/run.js';
import { startStandinRegistry } from '../../../dist/testing/standin-registry.js';

// The package the project develops.
const PACKAGE = 'acme/kit';
// The skill its folder is built from, as an author writes one.
const SKILL = '---\nname: greet\ndescription: Greet the reader.\n---\n\n# Greet\n\nSay hello.\n';
// The text of the person's `n`th rewrite in a sequence, of README.md, of
// the description in meta.yaml or of the body of the skill's SKILL.md:
// never one `spex export` wrote nor one an earlier rewrite wrote, so
// every rewrite changes the file.
const rewriteText = (n) => `# acme/kit\n\nRewritten by the person, rewrite ${n}.\n`;
const skillText = (n) => SKILL.replace('Say hello.', `Say hello, rewrite ${n}.`);
const describeText = (n) => `Described anew by the person, rewrite ${n}.`;
// The line of meta.yaml holding the description, as `spex export` writes
// it: a key at the start of a line and its value on that line.
const DESCRIPTION = /^description: .*$/m;
// The account's sign-in for publishing: an access secret that expires
// far beyond any run, so no publication refreshes it and nothing depends
// on the clock.
const TOKEN = 'spex-guard-publication-bytes-access';
const PAIR = { access: TOKEN, accessExpiresAt: Date.UTC(2999, 0, 1), refresh: 'spex-guard-publication-bytes-refresh' };
// The org and license a host supplies when it publishes the package's
// folder through the library: the org the folder already names, and a
// license other than the one `spex export` wrote.
const SUPPLIED = { org: 'acme', license: 'MIT' };
// The comment the person keeps in meta.yaml.
const NOTE = '# Kept by the person: the release notes live in README.md.';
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

// The file of the running publication's folder a reading names, by its
// absolute path, where the registry has answered; else null.
function folderFile(file) {
  const publication = running;
  if (publication === null || !publication.answered) return null;
  const path = pathOf(file);
  return path !== null && publication.paths.has(path) ? path : null;
}

// What a reading of the folder's file `path` returned: the publication's
// first reading of it is kept, and a later one returning other bytes is
// seen.
function noted(path, bytes) {
  const publication = running;
  const data = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const first = publication.first.get(path);
  if (first === undefined) publication.first.set(path, data);
  else if (!first.equals(data)) publication.seen = true;
}

// Before a `readFile` of the folder's file `path`: where `proceed` asked
// for it and the publication has read that file before, it waits here,
// before reading, until `finish` lets it go on.
async function beforeReading(path) {
  const publication = running;
  if (!publication.again || publication.reachedAgain || !publication.first.has(path)) return;
  publication.reachedAgain = true;
  publication.heldAgain.resolve();
  await publication.goAgain.promise;
}

// After a `readFile` of the folder's file `path` has returned: where the
// publication has now read every file of the folder and has not been
// held yet, it waits here, before its caller gets the bytes, until
// `proceed` or `finish` lets it go on.
async function afterReading() {
  const publication = running;
  if (publication.reached || publication.first.size < publication.paths.size) return;
  publication.reached = true;
  publication.held.resolve();
  await publication.go.promise;
}

// Node's own readings, wrapped: each returns what Node returned, the
// publication waiting where it is due to.
const realReadFile = fsp.readFile;
const realReadFileSync = fs.readFileSync;
fsp.readFile = async function readFile(file, ...rest) {
  const path = folderFile(file);
  if (path === null) return realReadFile.call(this, file, ...rest);
  await beforeReading(path);
  const bytes = await realReadFile.call(this, file, ...rest);
  if (running !== null && folderFile(file) === path) {
    noted(path, bytes);
    await afterReading();
  }
  return bytes;
};
fs.readFileSync = function readFileSync(file, ...rest) {
  const bytes = realReadFileSync.call(this, file, ...rest);
  const path = folderFile(file);
  if (path !== null) noted(path, typeof bytes === 'string' ? Buffer.from(bytes, typeof rest[0] === 'string' ? rest[0] : rest[0]?.encoding ?? 'utf8') : bytes);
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

// The bytes environments-93 allows a host's upload of meta.yaml to hold
// where the org and license in SUPPLIED are supplied, worked out from
// the bytes the folder held, as this driver's folder writes them: one
// top-level entry to a line, a value with no comment after it. A field
// whose line holds the supplied value keeps its line as it is; one
// holding another value has that value's text replaced by the value
// written as a JSON string; an absent one is added as a line
// `<field>: <value as a JSON string>`, indented as the first key and in
// the file's first line ending, right before the line of that key, the
// first line neither blank, a comment, a directive nor `---`, the org's
// line before the license's.
function suppliedMeta(original) {
  const eol = /\r\n|\n/.exec(original)?.[0] ?? '\n';
  let text = original;
  const added = [];
  for (const [field, value] of Object.entries(SUPPLIED)) {
    const line = new RegExp(`^(${field}: )(.*?)(\r?\n|$)`, 'm').exec(text);
    if (line === null) {
      added.push(`${field}: ${JSON.stringify(value)}${eol}`);
      continue;
    }
    if (parseYaml(`${field}: ${line[2]}`)[field] === value) continue;
    const at = line.index + line[1].length;
    text = text.slice(0, at) + JSON.stringify(value) + text.slice(at + line[2].length);
  }
  if (added.length === 0) return text;
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const first = lines.findIndex((line) => !/^\uFEFF?(?:\s*|#.*|%.*|---(?:\s.*)?)\r?\n?$/.test(line));
  const bom = first === 0 && lines[0].startsWith('\uFEFF') ? '\uFEFF' : '';
  const indent = /^\uFEFF? */.exec(lines[first])[0].replace('\uFEFF', '');
  lines[first] = lines[first].slice(bom.length);
  lines.splice(first, 0, bom + added.map((line) => indent + line).join(''));
  return lines.join('');
}

// Whether `sent` holds every file of `begun` as it was but meta.yaml,
// which holds exactly the bytes `suppliedMeta` gives for it.
function supplied(sent, begun) {
  const meta = sent.get('meta.yaml');
  const before = begun.get('meta.yaml');
  if (!meta || !before || meta.executable !== before.executable) return false;
  const rest = new Map(sent);
  const was = new Map(begun);
  rest.delete('meta.yaml');
  was.delete('meta.yaml');
  return same(rest, was) && meta.data.equals(Buffer.from(suppliedMeta(before.data.toString('utf8')), 'utf8'));
}

// What the release sent holds: `begun` where it holds every file of the
// folder as the publication began, `edited` where it holds them as they
// are now and that differs, `supplied` where it holds them as begun but
// for the supplied org and license in meta.yaml, else `other`; null
// where none was sent.
function releaseOf(publication, folder) {
  if (publication.uploads.length > 1) throw new Error(`the publication sent ${publication.uploads.length} releases`);
  if (publication.uploads.length === 0) return null;
  const sent = releaseFiles(publication.uploads[0]);
  if (same(sent, publication.begun)) return 'begun';
  if (same(sent, filesOf(folder))) return 'edited';
  if (supplied(sent, publication.begun)) return 'supplied';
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
    // The person keeps a note in meta.yaml, and the folder is checked out
    // with Windows line endings, as a manifest often stands.
    const meta = join(folder, 'meta.yaml');
    const text = realReadFileSync(meta, 'utf8');
    if (text.includes('\r') || !text.endsWith('\n')) throw new Error('spex export wrote another meta.yaml than expected');
    writeFileSync(meta, `${text}${NOTE}\n`.replaceAll('\n', '\r\n'));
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
  const skill = [...filesOf(folder).keys()].find((path) => path.endsWith('/SKILL.md'));
  if (!skill) throw new Error('the folder holds no SKILL.md');
  const files = { readme: join(folder, 'README.md'), manifest: join(folder, 'meta.yaml'), skill: join(folder, ...skill.split('/')) };
  return { base, project, registry, folder, files, last: filesOf(folder), rewrites: 0, publication: null };
}

// Wait for the publication to be held where `held` says, or to end,
// whichever comes first.
async function heldOrEnded(publication, held) {
  return Promise.race([held.promise.then(() => true), publication.call.then(() => false)]);
}

// What a publication that ended, or waits, sent so far.
function sentBy(publication, folder) {
  return { sent: publication.uploads.length > 0, release: releaseOf(publication, folder) };
}

// The checks every event makes of what the publication did.
function checked(publication) {
  if (strays.length > 0) throw new Error(`a request left the stand-in registry: ${strays[0]}`);
  if (publication.unreadable) throw new Error('an upload carried a body this binding cannot read');
}

export const events = {
  // `spex publish acme/kit` in the project, until it has read every file
  // of the folder once since the registry answered, where it waits, or
  // until it ends.
  async publish(state) {
    const begun = filesOf(state.folder);
    state.last = begun;
    const publication = {
      begun,
      paths: new Set([...begun.keys()].map((path) => join(state.folder, ...path.split('/')))),
      answered: false,
      first: new Map(),
      seen: false,
      reached: false,
      held: Promise.withResolvers(),
      go: Promise.withResolvers(),
      again: false,
      reachedAgain: false,
      heldAgain: Promise.withResolvers(),
      goAgain: Promise.withResolvers(),
      uploads: [],
      unreadable: false,
    };
    running = publication;
    publication.call = run(state.project, publish, [PACKAGE]).finally(() => { if (running === publication) running = null; });
    state.publication = publication;
    const held = await heldOrEnded(publication, publication.held);
    if (!held) {
      await publication.call;
      state.publication = null;
    }
    checked(publication);
    return { held, ...sentBy(publication, state.folder) };
  },
  // A host, as the app does, publishes the folder of acme/kit through
  // the library with an explicitly supplied org and license: it captures
  // the release with preparePublication, refuses a capture naming
  // another package, and uploads the archive through the registry
  // client under the name its manifest gives, signed in as the account.
  async supply(state) {
    const begun = filesOf(state.folder);
    state.last = begun;
    const publication = { begun, paths: new Set(), answered: false, first: new Map(), seen: false, reached: true, uploads: [], unreadable: false };
    running = publication;
    try {
      const prepared = await preparePublication(state.folder, SUPPLIED);
      if (`${prepared.source.org}/${prepared.source.name}` === PACKAGE) {
        const client = new RegistryClient({ url: state.registry.url, token: async () => TOKEN });
        await client.publish(`${prepared.manifest.org}/${prepared.manifest.name}`, prepared.manifest.version, prepared.archive);
      }
    } catch (error) {
      // A refusal of the capture or of the registry sends nothing more;
      // anything else is the binding's to report.
      if (!(error instanceof FormatError) && !(error instanceof RegistryError)) throw error;
    } finally {
      running = null;
    }
    checked(publication);
    return sentBy(publication, state.folder);
  },
  // The person rewrites README.md, the description in meta.yaml or the
  // body of the skill's SKILL.md with a text it has not held before; the
  // rest of meta.yaml and of SKILL.md stays as it was.
  rewrite(state, { file }) {
    state.rewrites += 1;
    if (file === 'readme') {
      writeFileSync(state.files.readme, rewriteText(state.rewrites));
    } else if (file === 'manifest') {
      const text = realReadFileSync(state.files.manifest, 'utf8');
      if (!DESCRIPTION.test(text)) throw new Error('meta.yaml holds no description line');
      writeFileSync(state.files.manifest, text.replace(DESCRIPTION, `description: ${describeText(state.rewrites)}`));
    } else if (file === 'skill') {
      if (!realReadFileSync(state.files.skill, 'utf8').includes('Say hello')) throw new Error('SKILL.md is not the one the folder was built from');
      writeFileSync(state.files.skill, skillText(state.rewrites));
    } else {
      throw new Error(`no file ${file} to rewrite`);
    }
  },
  // The person puts `file` back as it was when the last publication
  // began, or as the sequence started before any.
  restore(state, { file }) {
    const path = state.files[file];
    if (path === undefined) throw new Error(`no file ${file} to restore`);
    const before = state.last.get(relative(state.folder, path).split(sep).join('/'));
    if (!before) throw new Error(`the folder held no ${file}`);
    writeFileSync(path, before.data);
  },
  // The publication that waits after reading every file goes on, until it
  // is about to read through `readFile` a file it has read, where it waits
  // again, or until it ends.
  async proceed(state) {
    const publication = state.publication;
    if (publication === null || publication.again) throw new Error('no publication waits to go on');
    publication.again = true;
    publication.go.resolve();
    const held = await heldOrEnded(publication, publication.heldAgain);
    if (!held) {
      await publication.call;
      state.publication = null;
    }
    checked(publication);
    return { held, ...sentBy(publication, state.folder) };
  },
  // The publication that waits goes on and ends.
  async finish(state) {
    const publication = state.publication;
    if (publication === null) throw new Error('no publication waits');
    publication.go.resolve();
    publication.goAgain.resolve();
    await publication.call;
    state.publication = null;
    checked(publication);
    return { ...sentBy(publication, state.folder), seen: publication.seen };
  },
};

export async function stop(state) {
  if (state?.publication) {
    state.publication.go.resolve();
    state.publication.goAgain.resolve();
    await Promise.allSettled([state.publication.call]);
  }
  running = null;
  if (!state) return;
  allowed.delete(state.registry.url);
  await state.registry.close();
  rmSync(state.base, { recursive: true, force: true });
}
