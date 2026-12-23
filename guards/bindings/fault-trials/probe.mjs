// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  A, APPROVAL, B, BINDING, DECLARATION, FAULT_FILE, FILES, GUARD_FILE, MODULE,
  PROOF_A_FILE, PROOF_B_FILE, SPEC_FILE, SRC, read, swap, write,
} from '../../../dist/guards/guards-fixture.test.js';
import { mapDigest, recordOf } from '../../../dist/guards/guards-record-fixture.test.js';
import { check } from './tools.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');

// The lock fixture, its code using an installed package. No installed
// package is among the kept faults' inputs (guards-75), so what a run
// finds can change while those stay as they are.
const PACKAGE = 'node_modules/turnstile/index.mjs';
const PROJECT = {
  ...FILES,
  [SRC]: 'import { granted, next } from "turnstile";\n' + swap(FILES[SRC], 'lock.waiting.shift()', 'next(lock.waiting)'),
  [FAULT_FILE]: swap(FILES[FAULT_FILE], '+  return true;', '+  return granted(lock.waiting);'),
};
const turnstile = (granted, next = 'shift') =>
  `export const granted = waiting => ${granted};\nexport const next = waiting => waiting.${next}();\n`;

// More code, each file in the sequences that edit it alone: one at the
// root whose name an ordinary object does not hold as a key of its own,
// and one that a link in src reaches through a folder under guards/,
// where another link leads out again to lib/.
export const ROOT_FILE = '__proto__';
export const LINKED_FILE = 'src/shared/extra.mjs';
const LINKS = {
  'guards/bindings/links/extra.mjs': '../../../lib/extra.mjs',
  'src/shared': '../guards/bindings/links',
};
const CODE = [SRC, ROOT_FILE, LINKED_FILE];

// The project's texts for sequences that edit the file at `path`.
function textsFor(path) {
  if (path === ROOT_FILE) return { ...PROJECT, [DECLARATION]: PROJECT[DECLARATION] + `  - ${path}\n`, [path]: '// Extra.\n' };
  if (path === LINKED_FILE) return { ...PROJECT, [path]: '// Extra.\n' };
  return PROJECT;
}

// Why a run finds what it finds. `granted` answers a take of a held
// lock on the kept fault's copy, `next` picks the next holder on both.
const causes = {
  passes: { found: 2, turnstile: turnstile('true') },
  // The kept fault changes nothing the lock does.
  uncaught: { found: 0, turnstile: turnstile('false') },
  // Caught at the third user's take, never at the forbidden case's.
  unreproduced: { found: 0, turnstile: turnstile('waiting.length > 1') },
  // The kept fault's copy fails to run.
  failing: { found: 0, turnstile: turnstile('waiting.jammed.length') },
  // An input every copy holds is edited after the first copy, so the
  // kept fault's copy is refused.
  moved: { found: 0, turnstile: turnstile('true') },
  // No approval record.
  unapproved: { found: 1, turnstile: turnstile('true') },
  // The lock passes to the last waiting user, with or without the
  // kept fault: not what the model says, and nothing the rule forbids.
  differs: { found: 1, turnstile: turnstile('true', 'pop') },
};

// The item texts as guards-14 digests them.
function itemsOf(files) {
  const items = {};
  for (const item of files[SPEC_FILE].split(/\n(?=##)/)) {
    const id = /^### (lock-\d+)/.exec(item)?.[1];
    if (id) items['item ' + id] = hash(item.trimEnd());
  }
  assert.equal(Object.keys(items).length, 3);
  return items;
}

// Identify each edition from the project's texts, as guards-75 says.
// Do not use the checker's inputs or digests to identify an edition.
function digest(files) {
  const model = { ...itemsOf(files), 'guard.yaml': hash(files[GUARD_FILE]), 'binding.yaml': hash(files[DECLARATION]) };
  for (const path of [A, B, PROOF_A_FILE, PROOF_B_FILE]) model[path.slice('guards/lock-9/'.length)] = hash(files[path]);
  const code = Object.fromEntries(CODE.filter(path => Object.hasOwn(files, path)).map(path => [path, hash(files[path])]));
  assert.ok(Object.hasOwn(code, SRC));
  const inputs = { model: mapDigest(model), code: mapDigest(code) };
  for (const path of [DECLARATION, MODULE, FAULT_FILE]) inputs['file ' + path] = hash(files[path]);
  return mapDigest(inputs);
}

function edit(path, text) {
  if (path === FAULT_FILE) return swap(text, 'is granted.', 'is granted twice.');
  if (path === GUARD_FILE) return swap(text, 'seconds: 60', 'seconds: 61');
  if (path.endsWith('.yaml')) return text + '# Edited.\n';
  if (path.endsWith('.mjs') || path === ROOT_FILE) return text + '// Edited.\n';
  return swap(text, '====\n', '\\* Edited.\n====\n');
}

const copied = path => CODE.includes(path) || path.startsWith(BINDING + '/');

function line(sequence, spex, fields = {}) {
  if (!process.env.SPEX_RECORDS) return;
  const file = join(process.env.SPEX_RECORDS, process.pid + '.jsonl');
  appendFileSync(file, JSON.stringify({ spex, seq: sequence.seq, n: sequence.n++, ...fields }) + '\n');
}

let sequences = 0;

// Each sequence has its own project. Only checkGuard writes its check
// record, the one a later run reads included. `late` places the last
// edition after the kept fault's copy instead of after the first.
export async function probe(t, runs, path = FAULT_FILE) {
  const root = mkdtempSync(join(tmpdir(), 'spex-fault-trials-'));
  const sequence = { seq: String(++sequences), n: 0 };
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    line(sequence, 'end');
  });
  const project = textsFor(path);
  if (path === LINKED_FILE) {
    mkdirSync(join(root, 'lib'));
    for (const [link, target] of Object.entries(LINKS)) {
      mkdirSync(dirname(join(root, link)), { recursive: true });
      symlinkSync(target, join(root, link));
    }
  }
  for (const [file, text] of Object.entries(project)) write(root, file, text);
  write(root, 'node_modules/turnstile/package.json', '{ "type": "module", "exports": "./index.mjs" }\n');
  const texts = { original: project[path], edited: edit(path, project[path]) };
  const names = new Map(Object.entries(texts).map(([name, text]) => [digest({ ...project, [path]: text }), name]));
  assert.equal(names.size, 2);
  const approval = JSON.stringify({ format: 1, inputs: itemsOf(project) });
  line(sequence, 'start', { test: t.name });
  for (const { compared, loaded, left, full, cause, late = false } of runs) {
    const { found, turnstile } = causes[cause];
    write(root, PACKAGE, turnstile);
    write(root, APPROVAL, cause === 'unapproved' ? null : approval);
    let on;
    function place(edition) {
      on = edition;
      write(root, path, texts[edition]);
      assert.equal(read(root, path), texts[edition]);
    }
    place(compared);
    const { taken, reasons } = await check(root, {
      full,
      beforeLoad() { place(loaded); },
      afterLoad(guard) {
        // The run loaded the edition the editor had placed.
        const sha = hash(texts[loaded]);
        if (path === FAULT_FILE) assert.equal(guard.faultFiles.get(path), sha);
        else if (path.startsWith(BINDING + '/')) assert.equal(guard.binding.loaded[path], sha);
        else if (!CODE.includes(path)) assert.equal(guard.modelFiles.get(path.slice('guards/lock-9/'.length)), sha);
      },
      afterCopy(copy, number) {
        // The copy holds that edition too.
        if (number === 1) assert.equal(on, loaded);
        if (copied(path) && on === loaded) assert.equal(readFileSync(join(copy.folder, path), 'utf8'), texts[loaded]);
        if (number === (late ? 2 : 1)) place(left);
      },
    });
    assert.equal(on, left);
    assert.equal(read(root, path), texts[left]);
    // The run found what the cause was to make it find. One that took
    // the kept faults from the record shows only the other reasons.
    const short = reasons.some(reason => /^(kept fault|forbidden case) /.test(reason));
    if (!taken) assert.equal(short, found === 0, reasons.join('; '));
    if (taken || found !== 0) assert.equal(reasons.length > 0, found === 1, reasons.join('; '));
    // Keep an unfamiliar digest visible to TLC as a distinct value.
    const sha = recordOf(root)?.faults?.sha256;
    const recorded = sha === undefined ? null : names.get(sha) ?? sha;
    line(sequence, 'record', {
      event: 'verify',
      params: { full, compared, loaded, left, found },
      effect: { taken, recorded },
    });
  }
}
