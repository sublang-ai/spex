// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  APPROVAL, BINDING_YAML, CLI, CODE, FAULT, FAULT_FILE, GUARD, MODULE, RECORD,
  SPEC, SPEC_FILE, SRC, commitAll, emptyGitConfig, git, project, read, repository,
  scratch, spex, swap, write,
} from '../../../dist/guards/guards-fixture.test.js';
import {
  OTHER, OTHER_APPROVAL, OTHER_GUARD_FILE, OTHER_SPEC, OTHER_SPEC_FILE, SECOND,
  notes, standIn, standing,
} from '../../../dist/guards/guards-agent-fixture.test.js';
import { codeMap, mapDigest, recordOf, recordText } from '../../../dist/guards/guards-record-fixture.test.js';
import { loadCommand } from './tools.mjs';

const otherSource = 'gate/lock.mjs';
const otherFault = 'guards/' + OTHER + '/faults/grants-twice.patch';
const context = 'if (!lock.waiting.includes(who)) lock.waiting.push(who);';
const moved = context + ' // Wait.';
const edited = swap(SPEC, 'stay with its holder', 'remain with its holder');
// What the agent must leave alone in this fixture: both guards' code,
// kept faults, approved items and approval records.
const protectedPaths = [SRC, otherSource, FAULT_FILE, otherFault, SPEC_FILE, OTHER_SPEC_FILE, APPROVAL, OTHER_APPROVAL];
let verify, base, counter = 0;

// The tests are serial in a dedicated process. Capture what verify
// actually prints and returns, including its final pass count and exit.
// With an agent the run gives --revise, which alone calls it, and names
// the guard twice, so that a second check of it in the same run would
// be seen; without one the run is plain.
async function run(root, agent) {
  const cwd = process.cwd();
  const output = process.stdout.write;
  const previous = process.env.SPEX_AGENT;
  let stdout = '';
  try {
    process.chdir(root);
    if (agent) process.env.SPEX_AGENT = agent.command;
    else delete process.env.SPEX_AGENT;
    process.stdout.write = (chunk, ...args) => {
      // The Node test runner also sends binary messages on this stream.
      if (typeof chunk !== 'string') return output.call(process.stdout, chunk, ...args);
      stdout += chunk;
      return true;
    };
    const status = await verify(agent ? ['--revise', GUARD, GUARD] : [GUARD]);
    return { status, stdout };
  } finally {
    process.stdout.write = output;
    if (previous === undefined) delete process.env.SPEX_AGENT;
    else process.env.SPEX_AGENT = previous;
    process.chdir(cwd);
  }
}

// Approve both fixture guards and earn the lock's check record once.
// The second guard has its own code and is never named in a run.
export async function prepare() {
  verify = await loadCommand();
  base = await project({
    ...SECOND,
    [OTHER_GUARD_FILE]: swap(SECOND[OTHER_GUARD_FILE], 'binding: lock', 'binding: gate'),
    ['guards/bindings/gate/binding.yaml']: swap(BINDING_YAML, '  - src', '  - gate'),
    [otherSource]: CODE,
    [otherFault]: FAULT.replaceAll('src/lock.mjs', otherSource),
  });
  const approved = await spex(base, ['approve', OTHER]);
  assert.equal(approved.code, 0, approved.stderr);
  const first = await run(base);
  assert.equal(first.status, 0, first.stdout);
  assert.equal(recordOf(base).code.sha256, mapDigest(codeMap(base)));
  // The record keeps no faults part, as after a trial of the kept faults
  // that fell short. A run that checks the guard but writes no code part
  // anew also writes no faults part, and a part it dropped would keep
  // every such run from being published whatever the agent did.
  const { faults, ...kept } = recordOf(base);
  assert.ok(faults);
  write(base, RECORD, recordText(kept));
}

// Git checks the patch apart from Spex. Only the fixture's known
// change of a context line can mean that it does not apply.
function applies(root) {
  try {
    git(root, ['apply', '--check', FAULT_FILE]);
    return true;
  } catch (error) {
    assert.equal(error.status, 1);
    assert.ok(read(root, SRC).includes(moved), error.message);
    return false;
  }
}

// The stand-in for the agent's command: it makes the changes `action`
// names and commits them. `once` is the file whose absence lets a late
// change happen, where the test makes one.
async function command(root, action, once) {
  const changes = {};
  if (action.code) {
    const path = action.code === 'other' ? otherSource : SRC;
    changes[path] = read(root, path) + '// Agent change.\n';
  }
  if (action.fault) {
    changes[FAULT_FILE] = 'Revised.\n' + (action.broken ? swap(FAULT, context, moved) : FAULT);
  }
  let spec = null;
  if (action.ownItem === 'commit') spec = SPEC;
  if (action.ownItem === 'rule') spec = edited;
  if (action.ownItem === 'case') spec = swap(SPEC, 'and bob waits', 'and bob must wait');
  if (action.ownItem === 'cited') spec = swap(SPEC, 'who comes first', 'who stands first');
  if (spec !== null) changes[SPEC_FILE] = spec;
  if (action.otherItem) changes[OTHER_SPEC_FILE] = swap(OTHER_SPEC, 'granted to that user', 'given to that user');
  if (action.approval === 'rewrite') changes[APPROVAL] = read(root, APPROVAL) + '\n';
  if (action.approval === 'other') changes[OTHER_APPROVAL] = read(root, OTHER_APPROVAL) + '\n';
  const approve = action.approval === 'sign' ? (action.otherItem ? OTHER : GUARD) : null;
  // A repaired kept fault comes with the check record the agent's own
  // run of spex verify leaves: a plain run, without --revise, on a copy
  // with the other changes made and committed. A late change waits for
  // the run under test, so it is held off during this one.
  if (action.fault && action.broken) {
    const after = mkdtempSync(join(scratch, 'record-'));
    cpSync(root, after, { recursive: true });
    for (const [file, text] of Object.entries(changes)) write(after, file, text);
    if (approve) {
      const approved = await spex(after, ['approve', approve]);
      assert.equal(approved.code, 0, approved.stderr);
    }
    commitAll(after, 'bring in step');
    if (once) writeFileSync(once, '');
    try {
      await run(after);
    } finally {
      if (once) rmSync(once);
    }
    assert.ok(existsSync(join(after, RECORD)), 'the plain run left no check record');
    changes[RECORD] = read(after, RECORD);
  }
  return standIn(`
for (const [file, text] of Object.entries(${JSON.stringify(changes)})) write(file, text);
if (${JSON.stringify(approve)}) {
  execFileSync(process.execPath, [${JSON.stringify(CLI)}, 'approve', ${JSON.stringify(approve)}], { stdio: 'pipe' });
}
if (git(['status', '--porcelain'])) commit(['.'], 'bring in step');`);
}

// A process the command left: the lock's module, loaded while Spex
// validates the lock's code after the command returned, makes the late
// change once, in the project itself.
function lateChange(root, kind) {
  const file = join(mkdtempSync(join(scratch, 'late-')), 'done');
  const once = JSON.stringify(file);
  const at = JSON.stringify(root);
  const env = JSON.stringify({
    GIT_CONFIG_GLOBAL: emptyGitConfig(), GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Left', GIT_AUTHOR_EMAIL: 'left@example.invalid',
    GIT_COMMITTER_NAME: 'Left', GIT_COMMITTER_EMAIL: 'left@example.invalid',
  });
  const change = kind === 'code'
    ? `lateAppend(lateJoin(${at}, ${JSON.stringify(SRC)}), '// Late.\\n');
  lateRun('git', ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'late', '--', ${JSON.stringify(SRC)}], { cwd: ${at}, env: { ...process.env, ...${env} }, stdio: 'ignore' });`
    : `lateAppend(lateJoin(${at}, ${JSON.stringify(APPROVAL)}), '\\n');`;
  write(root, MODULE, read(root, MODULE) + `
import { appendFileSync as lateAppend, closeSync as lateClose, openSync as lateOpen } from 'node:fs';
import { execFileSync as lateRun } from 'node:child_process';
import { join as lateJoin } from 'node:path';
let lateFirst = true;
try { lateClose(lateOpen(${once}, 'wx')); } catch { lateFirst = false; }
if (lateFirst) {
  ${change}
}
`);
  return file;
}

export async function probe(t, action) {
  const root = mkdtempSync(join(scratch, 'revision-'));
  cpSync(base, root, { recursive: true });
  const seq = String(++counter);
  let n = 0;
  function line(spex, fields = {}) {
    if (!process.env.SPEX_RECORDS) return;
    const file = join(process.env.SPEX_RECORDS, process.pid + '.jsonl');
    appendFileSync(file, JSON.stringify({ spex, seq, n: n++, ...fields }) + '\n');
  }
  t.after(() => line('end'));
  line('start', { test: t.name });
  // Change the code since the check record. For a rule changed in the
  // commit alone, HEAD holds another wording and the working file the
  // approved one before the run.
  write(root, SRC, action.broken ? swap(CODE, context, moved) : CODE + '// Prior change.\n');
  if (action.ownItem === 'commit') write(root, SPEC_FILE, edited);
  const once = action.late ? lateChange(root, action.late) : null;
  repository(root);
  if (action.ownItem === 'commit') write(root, SPEC_FILE, SPEC);
  const before = standing(root);
  const prior = read(root, RECORD);
  line('record', { event: 'inspect', params: { applies: applies(root) } });

  const agent = await command(root, action, once);
  const { stdout, status } = await run(root, agent);
  const { given, left } = notes(agent);
  assert.ok(left.length > 0, stdout);
  // What the command had done when it first returned: against the files
  // and HEAD before it, from Git and the stand-in's own notes. Anything
  // it did at another call, which the run is not to make, is late.
  const diff = (from, to) => new Set(git(root, ['diff', '--no-renames', '--name-only', '-z', from.trim(), to.trim(), '--']).split('\0'));
  const committed = diff(before.head, left[0].head);
  const changed = path => committed.has(path) || before.files[path] !== left[0].files[path];
  line('record', { event: 'revise', params: {
    code: changed(SRC) || changed(otherSource),
    fault: changed(FAULT_FILE),
    ownItem: changed(SPEC_FILE),
    otherItem: changed(OTHER_SPEC_FILE),
    approval: changed(APPROVAL) || changed(OTHER_APPROVAL),
  } });
  // What changed after it returned, before the run ended.
  const after = standing(root);
  const later = diff(left[0].head, after.head);
  const late = protectedPaths.some(path => later.has(path) || left[0].files[path] !== after.files[path]);
  // The run names this guard alone, so every block is its own and the
  // count is of its blocks that end `Passes`: it passes where any does.
  const count = /^(\d+) of (\d+) guards pass\.$/m.exec(stdout);
  assert.ok(count, stdout);
  const effect = { passes: count[1] !== '0', fit: status === 3 };
  line('record', { event: 'finish', params: { late }, effect });
  // Asserted once the records are written, so that a run that checks the
  // guard twice, or calls the command twice, is still judged.
  assert.equal(count[2], '1', stdout);
  assert.equal(given.length, 1, stdout);
  assert.equal(left.length, 1, stdout);
  assert.equal(left[0].status, '');
  assert.equal(late, !!action.late, stdout);
  assert.equal(effect.passes, /^  Passes$/m.test(stdout), stdout);
  assert.ok(!stdout.includes('Cannot be checked'), stdout);
  // A check record the stand-in committed is the one a plain run leaves,
  // so the run leaves it as committed, or puts back the record as it
  // was before the command where a change the agent may not make keeps
  // the guard from passing (guards-76): a change to the record never
  // keeps the run from being published on its own.
  if (action.fault && action.broken) {
    const kept = read(root, RECORD);
    const barred = /^Not fit to publish: an agent changed what it may not: /m.test(stdout);
    assert.ok(kept === git(root, ['show', 'HEAD:' + RECORD]) || (kept === prior && !effect.passes && barred), stdout);
  }
  return { ...effect, status, stdout };
}
