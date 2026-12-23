// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `request-files` (DR-252): `spex add <package>` and
// `spex update`, the command line's own commands as built in the copy,
// each in a fresh project whose spex.yaml and spex.lock someone else
// rewrites or removes with plain writes that take no lock. Every request
// passes through the global fetch, where this module hands each one for
// the public package registry to the library's stand-in registry on
// 127.0.0.1 and holds the answers back: the one an add words its request
// from until the early edit, if any, is made, those a resolution reads
// until `resolve`, a release's archive until `finish`. A denied
// placement meets a broken link where the folder of the placed specs is
// needed. A late edit comes inside the command's first synchronous call
// of node:fs that would make something in that folder, and an edit at a
// write inside the first that would make the file written or its
// temporary file, before the call itself. An event reports what each file holds, by its bytes, once the
// command waits or has ended; the module holds no expected outcome.

import fs, { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve as resolvePath, sep } from 'node:path';

import { add } from '../../../dist/commands/add.js';
import { Refusal } from '../../../dist/commands/run.js';
import { update } from '../../../dist/commands/update.js';
import { preparePublication } from '../../../dist/lib/environment/archive.js';
import { serializeLock } from '../../../dist/lib/environment/lock.js';
import { RegistryClient } from '../../../dist/lib/environment/registry.js';
import { parseRequests, PUBLIC_REGISTRY_ORIGIN } from '../../../dist/lib/environment/requests.js';
import { resolve } from '../../../dist/lib/environment/resolve.js';
import { makeRelease, startStandinRegistry } from '../../../dist/testing/standin-registry.js';

// The package each declared text requests, in spex.yaml, or records, in
// spex.lock, and its release there: older than any a command finds.
const REQUESTED = { first: 'acme/kit', second: 'acme/tool' };
const OLDEST = '1.0.0';
// The two files, by the names of this module's params and effects.
const FILES = { requests: 'spex.yaml', lock: 'spex.lock' };
// The bytes someone else gives spex.yaml. They name the registry a new
// spex.yaml names too, the public one.
const requestsText = (text) => `format: 2\nregistry: ${PUBLIC_REGISTRY_ORIGIN}\npackages:\n  ${REQUESTED[text]}: {version: ^${OLDEST}}\n`;
// No request of this binding fetches a Git source.
const NO_GIT = { fetch: () => Promise.reject(new Error('no Git source in this binding')) };
// How long an event waits for the command to come to its next waiting
// point or its end: far longer than either takes, and reached only where
// the binding is broken, which then fails.
const LIMIT_MS = 60_000;

// The command running, or null, and where requests for the public
// registry go.
let running = null;
let registryUrl = null;

// Something the command comes to and waits at until it is let through.
function gate() {
  return { reached: Promise.withResolvers(), open: Promise.withResolvers() };
}

// Every request the code sends goes through the global fetch. One for
// the public registry is answered by the stand-in of the running
// sequence. While a command runs, the answer is held back: a release's
// archive, or a single file an install may ask for in its place, at
// `archive`, and any other, those resolution reads, at `index`: a
// package's index, a version's record and its meta.yaml. The first answer
// of an add is held at `words`: with it the add words its request, and
// only then reads spex.lock for the last time and resolves. A request to
// any other origin is refused as a network failure and fails the event,
// so no run reaches a real service.
const strays = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let parsed = null;
  try { parsed = new URL(url); } catch { /* refused below */ }
  if (registryUrl !== null && parsed !== null && parsed.origin === new URL(registryUrl).origin) return realFetch(input, init);
  if (registryUrl === null || parsed === null || parsed.origin !== PUBLIC_REGISTRY_ORIGIN) {
    strays.push(url);
    throw new TypeError('fetch failed');
  }
  const command = running;
  const response = await realFetch(`${registryUrl}${parsed.pathname}${parsed.search}`, init);
  if (command !== null) {
    const installs = parsed.pathname.startsWith('/api/') ? parsed.pathname.endsWith('/download') : !parsed.pathname.endsWith('/meta.yaml');
    const at = command.words !== null ? command.words : installs ? command.archive : command.index;
    if (at === command.words) command.words = null;
    at.reached.resolve();
    await at.open.promise;
  }
  return response;
};

// The write awaited, as a test of the path it makes, with what to do just
// before it, or null.
let awaited = null;

// Node's synchronous calls that make an entry, by the place of its path
// among the arguments. Where that path is one awaited, what is to come
// before the first such call is done, once, and the call then goes on as
// Node's own.
const MAKES = { mkdirSync: 0, openSync: 0, writeFileSync: 0, copyFileSync: 1, cpSync: 1, renameSync: 1, symlinkSync: 1 };
for (const [name, at] of Object.entries(MAKES)) {
  const real = fs[name];
  fs[name] = function (...args) {
    if (awaited !== null && typeof args[at] === 'string' && !(name === 'openSync' && (args[1] ?? 'r') === 'r')) {
      const { makes, before } = awaited;
      if (makes(resolvePath(args[at]))) {
        awaited = null;
        before();
      }
    }
    return real.apply(this, args);
  };
}
syncBuiltinESMExports();

// The archive of a release of `name`, which provides one spec: made once
// for the process, the same for every sequence.
const archives = new Map();
function archiveOf(name, version) {
  const release = `${name} ${version}`;
  if (!archives.has(release)) archives.set(release, (async () => {
    const [org, pkg] = name.split('/');
    const folder = mkdtempSync(join(tmpdir(), 'spex-guard-request-files-release-'));
    try {
      await makeRelease(folder, {
        format: 3, org, name: pkg, version,
        description: `The ${pkg} of the team`, license: 'Apache-2.0', language: 'en', main: ['spec'],
      }, {
        [`spec/${pkg}.md`]: `# ${pkg}: ${pkg}\n\n## Intent\n\nThe ${pkg} of ${release}.\n\n## External Behavior\n\n### ${pkg}-1\n\nIt shall stand at release ${version}.\n\n## Verification\n\n### ${pkg}-2\n\nAn install shall verify the release stands [[${pkg}-1](#${pkg}-1)].\n`,
      });
      return (await preparePublication(folder)).archive;
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  })());
  return archives.get(release);
}

// A stand-in registry holding the oldest release of each package a text
// requests, in place of the public one.
async function openRegistry(dir) {
  mkdirSync(dir);
  const registry = await startStandinRegistry({ dir });
  registryUrl = registry.url;
  for (const name of Object.values(REQUESTED)) registry.script.seed(name, OLDEST, await archiveOf(name, OLDEST));
  return registry;
}

// The bytes someone else gives each file, by declared text: those of
// spex.lock as the library's own resolution of that spex.yaml writes it
// while the registry holds the oldest releases alone. Made once for the
// process, the same for every sequence.
let prepared = null;
function prepare() {
  prepared ??= (async () => {
    const base = mkdtempSync(join(tmpdir(), 'spex-guard-request-files-texts-'));
    try {
      const registry = await openRegistry(join(base, 'registry'));
      try {
        const texts = { requests: {}, lock: {} };
        for (const text of Object.keys(REQUESTED)) {
          const bytes = requestsText(text);
          const result = await resolve({
            requests: parseRequests(bytes), requestsText: bytes, pathRoot: null, git: NO_GIT,
            registry: new RegistryClient({ url: PUBLIC_REGISTRY_ORIGIN }),
          });
          if (!result.ok) throw new Error(`the spex.yaml of ${text} did not resolve`);
          texts.requests[text] = Buffer.from(bytes);
          texts.lock[text] = Buffer.from(serializeLock(result.lock));
        }
        return texts;
      } finally {
        registryUrl = null;
        await registry.close();
      }
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  })();
  return prepared;
}

// What a file of the project holds: its bytes, or null where none stands.
function held(state, file) {
  try {
    return readFileSync(join(state.project, FILES[file]));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
const both = (state) => ({ requests: held(state, 'requests'), lock: held(state, 'lock') });
// Whether two readings of a file are the same bytes, or both absence.
const same = (a, b) => (a === null || b === null ? a === b : a.equals(b));

// Someone else writes a file, or removes it where `bytes` is null.
function give(state, file, bytes) {
  const path = join(state.project, FILES[file]);
  if (bytes === null) rmSync(path, { force: true });
  else writeFileSync(path, bytes);
  state.given[file] = bytes;
}

// A fresh state for one sequence: a home and a project under the OS temp
// folder, the project's own Git repository, holding specs/ and `first`
// in both files, and a stand-in registry of its own.
export async function start() {
  const texts = await prepare();
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'spex-guard-request-files-')));
  const home = join(base, 'home');
  const project = join(base, 'project');
  mkdirSync(home);
  mkdirSync(join(project, 'specs', 'packages'), { recursive: true });
  // As `git init` leaves it, so the project is its own root where no
  // spex.yaml stands.
  mkdirSync(join(project, '.git', 'objects'), { recursive: true });
  mkdirSync(join(project, '.git', 'refs'));
  writeFileSync(join(project, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  process.env.SPEX_HOME = home;
  delete process.env.SPEX_HOST_URL;
  strays.length = 0;
  running = null;
  awaited = null;
  const registry = await openRegistry(join(base, 'registry'));
  const state = { base, project, registry, texts, names: Object.values(REQUESTED), begun: false, given: {}, command: null };
  for (const file of Object.keys(FILES)) give(state, file, texts[file].first);
  return state;
}

// Run a command of the command line in the project, as from a shell
// there, its printed lines discarded. Gives whether it succeeded: a
// refusal is the command failing as it says, and anything else is the
// binding's to report.
async function run(cwd, command, args) {
  const saved = { cwd: process.cwd(), log: console.log, warn: console.warn, error: console.error };
  process.chdir(cwd);
  console.log = console.warn = console.error = () => {};
  try {
    await command(args, undefined);
    return true;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return false;
  } finally {
    process.chdir(saved.cwd);
    console.log = saved.log;
    console.warn = saved.warn;
    console.error = saved.error;
  }
}

// Note what the command wrote since the files were last looked at.
// Nobody else wrote one meanwhile, so bytes a file did not hold then are
// the command's own; it wrote them for its request or its lock unless
// they are the ones it found there when it began, which it then put
// back.
function note(state, command) {
  const now = both(state);
  for (const file of Object.keys(FILES)) {
    if (now[file] !== null && !same(now[file], command.seen[file]) && !same(now[file], command.began[file])) command.wrote[file] = now[file];
  }
  command.seen = now;
}

// Let the command go on until it waits at `at`, where one is given, or
// ends: whether it waits there.
async function goOn(state, at) {
  const { command } = state;
  let timer;
  const waits = await Promise.race([
    ...(at ? [at.reached.promise.then(() => true)] : []),
    command.call.then(() => false),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`the command neither waited nor ended within ${LIMIT_MS / 1000} seconds`)), LIMIT_MS); }),
  ]).finally(() => clearTimeout(timer));
  if (!waits) {
    state.command = null;
    if (strays.length > 0) throw new Error(`a request left the public registry: ${strays[0]}`);
  }
  note(state, command);
  return waits;
}

// What each file holds, against what someone else last gave it and what
// this command wrote there.
function effect(state, command) {
  const now = both(state);
  const content = (file) => {
    if (same(now[file], state.given[file])) return 'kept';
    return command.wrote[file] !== undefined && same(now[file], command.wrote[file]) ? 'written' : 'other';
  };
  return { requests: content('requests'), lock: content('lock') };
}

// The command that waits at `phase`, about to go on, and whether both
// files stand as it left them when it came to wait.
function waiting(state, phase) {
  const { command } = state;
  if (command === null || command.phase !== phase) throw new Error(`no command waits for the ${phase}`);
  const now = both(state);
  command.untouched = Object.keys(FILES).every((file) => same(now[file], command.seen[file]));
  command.seen = now;
  return command;
}

export const events = {
  // Someone else writes a file in place, or removes it, with no lock.
  edit(state, { lock, to }) {
    const file = lock ? 'lock' : 'requests';
    give(state, file, to == null ? null : state.texts[file][to]);
  },
  // The command begins, once the registry holds a release of every
  // package that no text of the lock records, so the command writes a
  // lock of its own and needs an archive. An add names a package no text
  // holds, and waits first for that package's index, when the early edit
  // comes. The lock it finds then is the one it goes on from.
  async begin(state, { add: adds, fresh, early }) {
    if (early != null && !adds) throw new Error('an update words no request');
    if (state.begun) throw new Error('a sequence holds one command');
    state.begun = true;
    if (fresh) for (const file of Object.keys(FILES)) give(state, file, null);
    const added = 'acme/added';
    if (adds) state.names.push(added);
    for (const name of state.names) {
      const version = '1.1.0';
      state.registry.script.seed(name, version, await archiveOf(name, version));
    }
    const began = both(state);
    const command = { phase: 'index', words: adds ? gate() : null, index: gate(), archive: gate(), began, adds, outdated: false, seen: began, wrote: {} };
    state.command = running = command;
    command.call = run(state.project, ...(adds ? [add, [added]] : [update, []])).finally(() => { running = null; });
    command.call.catch(() => { /* reported by the event that awaits it */ });
    command.archive.reached.promise.then(() => { command.early = command.phase === 'index'; });
    if (adds) {
      const { words } = command;
      if (!await goOn(state, words)) throw new Error('the add ended before it worded its request');
      if (early != null) {
        give(state, early, state.texts[early].second);
        command.seen = both(state);
        if (early === 'lock') command.began.lock = command.seen.lock;
        else command.outdated = true;
      }
      words.open.resolve();
    }
    if (!await goOn(state, command.index)) throw new Error('the command ended before it waited for the index');
  },
  // The index arrives. An edit at a write comes just before the command
  // makes the file named or the temporary file beside it that is to take
  // its place. A command whose files stand as it read them has to come to
  // that write.
  async resolve(state, { atWrite }) {
    const command = waiting(state, 'index');
    if (atWrite === 'requests' && !command.adds) throw new Error('an update writes no spex.yaml');
    if (command.early) throw new Error('the command asked for an archive before the index arrived');
    command.phase = 'archive';
    let came = false;
    if (atWrite != null) {
      const file = join(state.project, FILES[atWrite]);
      awaited = {
        makes: (path) => path === file || (path.startsWith(`${file}.`) && path.endsWith('.tmp')),
        before() {
          came = true;
          note(state, command);
          give(state, atWrite, state.texts[atWrite].second);
          command.seen = both(state);
        },
      };
    }
    command.index.open.resolve();
    let waits;
    try {
      waits = await goOn(state, command.archive);
    } finally {
      awaited = null;
    }
    if (atWrite != null && !came && command.untouched && !command.outdated) throw new Error('the command wrote a file by a call the binding does not watch');
    return { waits, ...effect(state, command) };
  },
  // The archive arrives. A denied placement finds a broken link where it
  // needs the folder specs/packages, which cannot be made there whoever
  // runs the command; the specs placed before stand aside meanwhile. A
  // late edit comes just before the first write there, made or denied. A
  // command whose files stand as it left them has to come to that write.
  async finish(state, { denied, late }) {
    const command = waiting(state, 'archive');
    const folder = join(state.project, 'specs', 'packages');
    const aside = join(state.base, 'packages-aside');
    if (denied) {
      renameSync(folder, aside);
      symlinkSync(join(state.base, 'nothing-here'), folder);
    }
    let came = false;
    awaited = {
      makes: (path) => path === folder || path.startsWith(folder + sep),
      before() {
        came = true;
        if (late == null) return;
        note(state, command);
        give(state, late, state.texts[late].second);
        command.seen = both(state);
      },
    };
    command.archive.open.resolve();
    try {
      await goOn(state, null);
    } finally {
      awaited = null;
    }
    if (command.untouched && !came) throw new Error('the command ended before its first write of a placed spec, though nobody else had written a file');
    if (denied) {
      if (!lstatSync(folder).isSymbolicLink() || existsSync(folder)) throw new Error('the command wrote where its placement was denied');
      if (await command.call) throw new Error('the command placed nothing and yet succeeded');
      unlinkSync(folder);
      renameSync(aside, folder);
    }
    return effect(state, command);
  },
};

export async function stop(state) {
  const command = state?.command;
  if (command) {
    command.index.open.resolve();
    command.archive.open.resolve();
    await Promise.allSettled([command.call]);
  }
  running = null;
  awaited = null;
  registryUrl = null;
  if (!state) return;
  await state.registry.close();
  rmSync(state.base, { recursive: true, force: true });
}
