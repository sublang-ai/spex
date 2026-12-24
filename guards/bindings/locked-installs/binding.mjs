// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `locked-installs` (DR-252): an install in a scratch
// project whose spex.yaml names one origin as its registry and its Space
// and whose lock records `team/kit` 1.0.0 from the registry at one
// origin, run by `spex install`, the command line's own command as built
// in the copy, by a host of the library that trusts one origin in the
// lock's registry's place, or by a host of the library that hands the
// install no registries, while the person signs in to the registry at
// either origin, an earlier version signed in to the Space there, or
// both. Each origin is the library's stand-in registry on 127.0.0.1,
// which answers for that origin's registry and its Space, holds the
// same private release of `team/kit` 1.0.0 as the other and records
// every request it receives, whatever it asks for. An install reports
// the origins that received a request while it ran, read from what each
// server received, and whether the package then stands installed as the
// lock records it; it holds no expected outcome.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';

import { credentialsOf } from '../../../dist/commands/home.js';
import { Environment } from '../../../dist/commands/environment.js';
import { install } from '../../../dist/commands/install.js';
import { Refusal } from '../../../dist/commands/run.js';
import { preparePublication } from '../../../dist/lib/environment/archive.js';
import { compositeRegistry } from '../../../dist/lib/environment/builtins.js';
import { install as libraryInstall, InstallError, installedPackages } from '../../../dist/lib/environment/install.js';
import { serializeLock } from '../../../dist/lib/environment/lock.js';
import { installRegistryOrder, unaskedRegistry } from '../../../dist/lib/environment/registries.js';
import { RegistryClient, RegistryError } from '../../../dist/lib/environment/registry.js';
import { parseRequests, requestsDigest } from '../../../dist/lib/environment/requests.js';
import { resolve } from '../../../dist/lib/environment/resolve.js';
import { credentialsPath } from '../../../dist/lib/git-host.js';
import { updateHomeFile } from '../../../dist/lib/home-file.js';
import { makeRelease, startStandinRegistry } from '../../../dist/testing/standin-registry.js';

// The declared origins, each served by a stand-in registry of this module.
const ORIGINS = ['acme.test', 'zeta.test'];
const NAME = 'team/kit';
const VERSION = '1.0.0';
// The release both registries hold: one skill, so that an install places
// it and nothing else.
const MANIFEST = {
  format: 3, org: 'team', name: 'kit', version: VERSION,
  description: 'The kit of the team', license: 'Apache-2.0',
  main: ['skills/greet'],
};
const FILES = { 'skills/greet/SKILL.md': '---\nname: greet\ndescription: Greet the reader.\n---\n\nHello.\n' };
// An access secret that expires far beyond any run, so no command
// refreshes it and nothing depends on the clock.
const EXPIRES = Date.UTC(2999, 0, 1);
// No request of this binding fetches a Git source.
const NO_GIT = { fetch: () => Promise.reject(new Error('no Git source in this binding')) };

// The secrets a sign-in at `origin` for `purpose` stores: each one
// distinct, and none part of another.
function secret(origin, purpose, part) {
  return `spex-guard-${origin}-${purpose}-${part}-secret`;
}

// Every request the code sends goes through the global fetch. A request
// to any origin but the stand-ins of the running sequence is refused as
// a network failure and fails the event, so no run reaches a real
// service: the declared origins are the whole world of a run.
const allowed = new Set();
const strays = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let origin = null;
  try { origin = new URL(url).origin; } catch { /* refused below */ }
  if (origin === null || !allowed.has(origin)) {
    strays.push(url);
    return Promise.reject(new TypeError('fetch failed'));
  }
  return realFetch(input, init);
};

// spex.yaml as the project writes it: the registry and the Space at
// `url`, and the request for `team/kit` 1.0.0.
function requestsText(url) {
  return `format: 2\nregistry: ${url}\nspace: ${url}\npackages:\n  ${NAME}: {version: ${VERSION}}\n`;
}

// The release a registry at `dir` serves from its start.
function holdRelease(dir, archive) {
  const folder = join(dir, ...NAME.split('/'), VERSION);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'release.tgz'), archive);
}

// The release's archive and the lock entry its real producer, the
// library's resolution, writes for it: made once for the process, the
// same for every sequence, from a stand-in of its own that is closed
// before any sequence starts.
let prepared = null;
function prepare() {
  prepared ??= (async () => {
    const base = mkdtempSync(join(tmpdir(), 'spex-guard-locked-installs-release-'));
    try {
      const folder = await makeRelease(join(base, 'kit'), MANIFEST, FILES);
      const { archive } = await preparePublication(folder);
      const dir = join(base, 'registry');
      holdRelease(dir, archive);
      const registry = await startStandinRegistry({ dir });
      allowed.add(registry.url);
      try {
        const text = requestsText(registry.url);
        const result = await resolve({ requests: parseRequests(text), requestsText: text, registry: new RegistryClient({ url: registry.url }), pathRoot: null, git: NO_GIT });
        if (!result.ok) throw new Error(`${NAME} ${VERSION} did not resolve`);
        return { archive, entry: result.lock.packages[NAME] };
      } finally {
        allowed.delete(registry.url);
        await registry.close();
      }
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  })();
  return prepared;
}

// A fresh state for one sequence: a home and a project under the OS temp
// folder, and a stand-in registry for each origin holding the release
// privately, readable with that origin's registry-purpose access secret
// alone. The empty .git folder keeps an install from writing the
// exclude file of a repository above the temp folder.
export async function start() {
  const { archive, entry } = await prepare();
  const base = mkdtempSync(join(tmpdir(), 'spex-guard-locked-installs-'));
  const home = join(base, 'home');
  const project = join(base, 'project');
  mkdirSync(home);
  mkdirSync(join(project, '.git'), { recursive: true });
  process.env.SPEX_HOME = home;
  delete process.env.SPEX_HOST_URL;
  strays.length = 0;
  const state = { base, home, project, entry, registries: {}, urls: {} };
  for (const origin of ORIGINS) {
    const dir = join(base, 'registries', origin);
    holdRelease(dir, archive);
    const registry = await startStandinRegistry({ dir, displayName: origin });
    const reader = secret(origin, 'registry', 'access');
    registry.script.setPrivate('team', [reader]);
    registry.script.setAccount(reader, { id: `${origin}-account`, login: 'reader' });
    state.registries[origin] = registry;
    state.urls[origin] = registry.url;
    allowed.add(registry.url);
  }
  return state;
}

// The pair a sign-in at `at` for `purpose` is issued.
function pairOf(at, purpose) {
  return { access: secret(at, purpose, 'access'), accessExpiresAt: EXPIRES, refresh: secret(at, purpose, 'refresh') };
}

// A host of the library that trusts `trusted` in the place of each
// lock's registry, as an IDE may: it reads the project's files through
// the command line's environment, which keeps the home's store and
// registry-purpose credentials, and hands the library's install() the
// registries installRegistryOrder() gives for the lock's registry with
// `trusted` among the trusted origins, composed with the device's seed
// as the command line composes its own (settle.ts and
// Environment.installRegistries), and the environment's own registry as
// its default.
async function hostInstall(folder, trusted) {
  const env = new Environment(folder);
  const instance = env.registryOf(env.readRequests().requests).origin;
  await libraryInstall({
    ...hostOptions(env, instance),
    registries: (source) => installRegistryOrder(instance, source.registry, [], { trusted: [trusted] })
      .map((entry) => ('origin' in entry ? env.registryAt(entry.origin) : compositeRegistry(env.seed(), unaskedRegistry(entry.unasked)))),
  });
}

// A host of the library that hands its install() no registries at all:
// the same reading of the project and the same options as hostInstall()
// and settle(), the environment's own registry as the default, and no
// `registries`, so which registries are asked is the library's own
// choice from that default and the lock.
async function defaultInstall(folder) {
  const env = new Environment(folder);
  const instance = env.registryOf(env.readRequests().requests).origin;
  await libraryInstall(hostOptions(env, instance));
}

// The options both hosts hand the library's install(), as settle() does,
// but for `registries`.
function hostOptions(env, instance) {
  const read = env.readRequests();
  const locked = env.readLock();
  return {
    root: env.root,
    lock: locked.lock,
    lockVersion: locked.version,
    store: env.store,
    cache: env.cache,
    registry: env.registryAt(instance),
    seed: env.seed(),
    git: env.git,
    pathRoot: env.root,
    requestsText: read.text,
  };
}

// The project's files as the reader leaves them before an install:
// spex.yaml naming `project`, and the lock resolved from it recording
// the release from the registry at `locked`. Then `run` installs from
// the project folder, as from a shell there; a refusal is the install
// failing as it says, and anything else is the binding's to report. The
// effect is read from what each stand-in received and from the project.
async function observeInstall(state, locked, project, run) {
  const text = requestsText(state.urls[project]);
  const lock = {
    format: 2,
    requests: requestsDigest(text),
    packages: { [NAME]: { ...state.entry, source: { ...state.entry.source, registry: state.urls[locked] } } },
  };
  writeFileSync(join(state.project, 'spex.yaml'), text);
  writeFileSync(join(state.project, 'spex.lock'), serializeLock(lock));
  const before = Object.fromEntries(ORIGINS.map((origin) => [origin, state.registries[origin].script.received.length]));
  const cwd = process.cwd();
  process.chdir(state.project);
  try {
    await run();
  } catch (error) {
    if (!(error instanceof Refusal || error instanceof InstallError || error instanceof RegistryError)) throw error;
  } finally {
    process.chdir(cwd);
  }
  if (strays.length > 0) throw new Error(`a request left the declared origins: ${strays[0]}`);
  return {
    asked: ORIGINS.filter((origin) => state.registries[origin].script.received.length > before[origin]),
    installed: installedPackages(state.project, lock).has(NAME),
  };
}

export const events = {
  async signin_registry(state, { at }) {
    // Through the store `spex login` stores the pair through.
    const store = credentialsOf(state.home, state.urls[at]);
    if (!store.replace(await store.read(), pairOf(at, 'registry'))) throw new Error(`the sign-in at ${at} changed while it was stored`);
  },

  // An earlier version signed in to a Space: its pair stands under the
  // bare origin in the credentials file, and home.yaml lists the Space,
  // signed in. This version writes neither, so the driver does.
  async signin_space(state, { at }) {
    const origin = state.urls[at];
    const file = credentialsPath(state.home);
    const hosts = existsSync(file) ? parse(readFileSync(file, 'utf8')).hosts : {};
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, stringify({ format: 1, hosts: { ...hosts, [origin]: pairOf(at, 'space') } }), { mode: 0o600 });
    const account = { id: `${at}-account`, login: 'reader', displayName: null };
    updateHomeFile(state.home, (current) => ({ ...current,
      instances: [...current.instances.filter((instance) => instance.origin !== origin), { origin, clientId: 'spex', account }] }), { env: {} });
  },

  // Where no origin is trusted, `spex install` runs in the project, as
  // from a shell there; otherwise a host of the library trusting
  // `trusted` installs it.
  async install(state, { locked, project, trusted }) {
    return observeInstall(state, locked, project, () => (trusted === null ? install([], undefined) : hostInstall(state.project, state.urls[trusted])));
  },

  // A host of the library that hands no registries installs the project.
  async default_install(state, { locked, project }) {
    return observeInstall(state, locked, project, () => defaultInstall(state.project));
  },
};

export async function stop(state) {
  if (!state) return;
  for (const registry of Object.values(state.registries)) {
    allowed.delete(registry.url);
    await registry.close();
  }
  rmSync(state.base, { recursive: true, force: true });
}
