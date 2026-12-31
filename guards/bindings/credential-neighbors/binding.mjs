// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse, stringify } from 'yaml';

import { fileCredentialStore } from '../../../dist/lib/git-host.js';

const first = 'https://one.example';
const second = 'https://two.example';
const otherKey = `registry:${second}`;
const grant = (name, expiry) => ({ access: name, accessExpiresAt: expiry, refresh: `${name}-refresh` });
const space = grant('space', 100);
const pairs = [null, grant('second', 200), grant('renewed', 300)];

function neighbors(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { other: 0, spaceKept: false };
    throw error;
  }
  let doc;
  try {
    doc = parse(text, { logLevel: 'error' });
  } catch {
    return { other: 3, spaceKept: false };
  }
  const hosts = doc?.hosts;
  if (doc?.format !== 1 || !hosts || typeof hosts !== 'object' || Array.isArray(hosts)) {
    return { other: 3, spaceKept: false };
  }
  const entry = hosts[otherKey];
  const other = !Object.hasOwn(hosts, otherKey) ? 0
    : isDeepStrictEqual(entry, pairs[1]) ? 1
    : isDeepStrictEqual(entry, pairs[2]) ? 2 : 3;
  return { other, spaceKept: isDeepStrictEqual(hosts[first], space) };
}

// Keep the first changed reading, even when another publication restores the file.
function observe(file, action) {
  const before = neighbors(file);
  let changed;
  function sample() {
    const reading = neighbors(file);
    if (!isDeepStrictEqual(reading, before)) changed ??= reading;
  }
  const originals = {};
  try {
    for (const [name, target] of [
      ['renameSync', 1], ['copyFileSync', 1], ['rmSync', 0],
      ['unlinkSync', 0], ['writeFileSync', 0], ['appendFileSync', 0],
    ]) {
      originals[name] = fs[name];
      fs[name] = (...args) => {
        const result = originals[name](...args);
        if (args[target] === file) sample();
        return result;
      };
    }
    syncBuiltinESMExports();
    action();
    return changed ?? neighbors(file);
  } finally {
    Object.assign(fs, originals);
    syncBuiltinESMExports();
  }
}

export function start() {
  return { root: fs.mkdtempSync(join(tmpdir(), 'spex-neighbors-')) };
}

export const events = {
  async begin(state, { operation }) {
    const home = fs.mkdtempSync(join(state.root, 'home-'));
    fs.mkdirSync(join(home, 'local'), { mode: 0o700 });
    state.file = join(home, 'local', 'credentials.yaml');
    const hosts = { [first]: space, [otherKey]: pairs[1] };
    if (operation !== 0) hosts[`registry:${first}`] = operation === 3 ? {} : grant('first', 400);
    fs.writeFileSync(state.file, stringify({ format: 1, hosts }), { mode: 0o600 });

    const store = fileCredentialStore(home, first);
    state.other = fileCredentialStore(home, second);
    if (operation === 3) {
      await assert.rejects(store.read(), /malformed entry/);
      state.finish = () => store.removeMalformed();
    } else {
      const expected = await store.read();
      state.finish = () => store.replace(expected, operation === 2 ? null : grant('issued', 500));
    }
  },

  async change({ other }, { pair }) {
    assert.ok(other.replace(await other.read(), pairs[pair]));
  },

  commit({ file, finish }) {
    return observe(file, finish);
  },
};

export function stop(state) {
  if (state) fs.rmSync(state.root, { recursive: true, force: true });
}
