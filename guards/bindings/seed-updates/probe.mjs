// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { scaffold } from '../../../dist/scaffold.js';

const root = process.cwd();
const read = fs.readFileSync;
const write = fs.writeFileSync;
const history = JSON.parse(read(join(root, 'scaffold/.file-history.json')));
const bundle = (path, lang) => read(join(root, 'scaffold', lang === 'zh' ? 'i18n/zh' : '', path));
const map = 'specs/map.md';
const late = Buffer.from('# My new entry\r\n');
// The modification time the seed is given before the run and after a
// save: any write by the run, even of the same bytes, sets another.
const OLD = 981158400; // 2001-02-03T00:00:00Z, in seconds
let sequences = 0;

function recorder(test) {
  const folder = process.env.SPEX_RECORDS;
  const seq = String(++sequences);
  let n = 0;
  return (spex, fields = {}) => {
    if (!folder) return;
    const line = { spex, seq, n: n++, ...(spex === 'start' ? { test } : {}), ...fields };
    fs.appendFileSync(join(folder, `${process.pid}.jsonl`), JSON.stringify(line) + '\n');
  };
}

// Identify the input from the bytes on disk and the shipped histories,
// independently of refreshSeed's classification and choice of language.
function contents(path, bytes) {
  if (!bytes) return 0;
  const canonical = bytes.includes(0) ? bytes : bytes.toString().replace(/\r\n?/g, '\n');
  const hash = 'sha256-' + createHash('sha256').update(canonical).digest('hex');
  const en = history[path];
  const zh = history['i18n/zh/' + path];
  assert.ok(!en.some(entry => zh.includes(entry)));
  if (en.includes(hash)) return en.at(-1) === hash ? 4 : 3;
  if (zh.includes(hash)) return zh.at(-1) === hash ? 6 : 5;
  return bytes.equals(bundle('specs/packages/git.md', 'en')) ? 2 : 1;
}

function seed(path, kind) {
  switch (kind) {
    case 'missing': return null;
    case 'edit': return Buffer.concat([bundle(path, 'en'), Buffer.from('\r\nMy edit\r\n')]);
    // One blank line added at the end of the current or an older map.
    case 'blank': return Buffer.concat([bundle(path, 'en'), Buffer.from('\n')]);
    case 'old-blank': return Buffer.concat([seed(path, 'old-en'), Buffer.from('\n')]);
    case 'binary': return Buffer.from('one\0two\r\n');
    case 'neighbor': return bundle('specs/packages/git.md', 'en');
    case 'old-en': return read(join(root, 'src/__fixtures__/legacy-scaffold', map));
    case 'old-zh': return read(join(root, 'src/__fixtures__/zh-scaffold-5.0.0', map));
    case 'en': case 'zh': return Buffer.from(bundle(path, kind).toString().replace(/\r?\n/g, '\r\n'));
    default: throw new Error(kind);
  }
}

// What stands at the path, read from outside the code: identity,
// modification time and raw bytes. A write through any primitive or
// process changes the time or the identity, even where it leaves the
// bytes as they were.
function snapshot(file) {
  const stat = fs.lstatSync(file, { bigint: true, throwIfNoEntry: false });
  if (!stat) return null;
  return { dev: stat.dev, ino: stat.ino, mtime: stat.mtimeNs, bytes: stat.isFile() ? read(file) : null };
}

function age(file) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) fs.utimesSync(file, OLD, OLD);
}

// Watch the seed even when the CLI acts on another path. Restoring the
// bytes later must not clear a write seen while the update was running.
function watch(t, file, template, save, line) {
  let baseline = snapshot(file);
  let touched = false;
  let saved = false;
  function observe() {
    const now = snapshot(file);
    // Any change, the modification time included, is a touch. What
    // stands is the original file where its identity and bytes are the
    // baseline's, as after bytes restored in place.
    if (!isDeepStrictEqual(now, baseline)) touched = true;
    const original = now && baseline && isDeepStrictEqual({ ...now, mtime: 0 }, { ...baseline, mtime: 0 });
    const standing = !now ? 0 : original ? 1 : now.bytes?.equals(template) ? 2 : 3;
    return { touched, standing };
  }
  for (const method of ['copyFileSync', 'renameSync', 'writeFileSync', 'unlinkSync', 'rmSync', 'truncateSync']) {
    const original = fs[method];
    t.mock.method(fs, method, (...args) => {
      const result = original(...args);
      const dest = method === 'copyFileSync' || method === 'renameSync' ? args[1] : args[0];
      if (dest === file) touched = true;
      observe();
      return result;
    });
  }

  // The application keeps its actual read result (including ENOENT).
  // Let the person save before refreshSeed can act on that result.
  if (save) {
    t.mock.method(fs, 'readFileSync', (path, ...args) => {
      if (path !== file || saved) return read(path, ...args);
      try {
        return read(path, ...args);
      } finally {
        saved = true;
        write(file, late);
        age(file);
        baseline = snapshot(file);
        assert.deepEqual(baseline.bytes, late);
        line('record', { event: 'save' });
      }
    });
  }
  syncBuiltinESMExports();
  return () => {
    const effect = observe();
    line('record', { event: 'finish', effect });
    assert.equal(saved, save);
    return effect;
  };
}

class Exit extends Error {
  constructor(code) {
    super(`spex scaffold exited with status ${code}`);
    this.code = code;
  }
}

// `spex scaffold <args>` as from a shell at the repository's root, its
// exit returned as a status rather than ending the test process.
function runScaffold(args) {
  const exit = process.exit;
  process.exit = code => { throw new Exit(code ?? 0); };
  try {
    scaffold(args);
    return 0;
  } catch (error) {
    if (error instanceof Exit) return error.code;
    throw error;
  } finally {
    process.exit = exit;
  }
}

export function update(t, { from, to, kind, save = false, path = map, links = false }) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'spex-seed-')));
  const file = join(dir, path);
  const line = recorder(t.name);
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    process.chdir(root);
    fs.rmSync(dir, { recursive: true, force: true });
    line('end');
  });
  fs.mkdirSync(dirname(file), { recursive: true });
  const bytes = seed(path, kind);
  if (bytes) fs.writeFileSync(file, bytes);
  if (links) {
    fs.mkdirSync(join(dir, 'specs/decisions'));
    fs.linkSync(file, join(dir, 'specs/decisions/000-spec-structure-format.md'));
    fs.linkSync(file, join(dir, 'AGENTS.md'));
  }
  // Every row runs the whole command in a committed Git repository,
  // whose meta file gives the source language.
  fs.writeFileSync(join(dir, 'specs/meta.md'), bundle('specs/meta.md', from));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.com',
      '-c', 'core.hooksPath=.git/no-hooks', 'commit', '--no-gpg-sign', '--no-verify', '-qm', 'Project specs');
  process.chdir(dir);
  age(file);
  const template = bundle(path, to);
  const input = contents(path, snapshot(file)?.bytes);
  assert.equal(contents(path, late), 1);
  line('start');
  line('record', { event: 'inspect', params: { fromChinese: from === 'zh', toChinese: to === 'zh', contents: input } });
  for (const method of ['log', 'warn', 'error']) t.mock.method(console, method, () => {});
  const finish = watch(t, file, template, save, line);
  const status = runScaffold(['--update', '--agents=codex', ...(from === to ? [] : ['--lang', to])]);
  return { effect: finish(), status };
}
