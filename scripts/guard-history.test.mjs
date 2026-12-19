// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// guard-history replay integration tests: the real script run as a child
// process in a fixture Git repository built in a temporary directory, with a
// stand-in for `spex` that prints a report according to the tree it runs in.
// A round trip with the real CLI is in src/guards/guard-history.integration.test.ts.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(REPO, 'skills', 'guard-history', 'scripts', 'replay.mjs');
const RUN_TIMEOUT_MS = 30_000; // a replay of the fixture with the stand-in takes well under a second

// The temp folder as given, which on macOS is a link to /private/var: the
// script must see that a --keep under it is inside the project all the same.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-history-test-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const project = path.join(tmp, 'project');
const outside = path.join(tmp, 'outside');
fs.mkdirSync(project);
fs.mkdirSync(outside);

function gitIn(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}
const git = (...args) => gitIn(project, ...args);

function write(root, file, text) {
  const full = path.join(root, ...file.split('/'));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

function commit(message) {
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
}

const hex = (word) => createHash('sha256').update(word).digest('hex');

// The stand-in for `spex verify --keep <folder> <guard>` and `spex --version`:
// it records what it sees of the tree and of its environment in
// <folder>/seen.json and prints a guard's block in the report's form, its
// result chosen by the code file of the tree, the model taken from a check
// record that holds one unless --full is given.
const STANDIN = path.join(outside, 'standin.mjs');
fs.writeFileSync(STANDIN, `
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
if (args[0] === '--version') {
  if (process.env.STANDIN_NO_VERSION) process.exit(1);
  console.log('spex 0.0.0-standin');
  process.exit(0);
}
const keep = args[args.indexOf('--keep') + 1];
const guard = args[args.length - 1];
const has = (file) => { try { fs.lstatSync(file); return true; } catch { return false; } };
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
const faults = has(\`guards/\${guard}/faults\`) ? fs.readdirSync(\`guards/\${guard}/faults\`).sort() : null;
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => !e.isDirectory()).map((e) => path.relative('.', path.join(e.parentPath, e.name)).split(path.sep).join('/'));
const kind = (file) => {
  if (!has(file)) return null;
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink()) return { link: fs.readlinkSync(file) };
  return { file: stat.isFile(), executable: (stat.mode & 0o111) !== 0 };
};
let record = null;
try { record = JSON.parse(read(\`guards/\${guard}/checked.json\`)); } catch {}
const repository = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
fs.mkdirSync(keep, { recursive: true });
fs.writeFileSync(path.join(keep, 'seen.json'), JSON.stringify({
  cwd: process.cwd(), args, faults, record, files: files('.').filter((f) => !f.startsWith('node_modules/')).sort(),
  modules: has('node_modules') ? fs.realpathSync('node_modules') : null,
  env: { git: Object.fromEntries(Object.entries(process.env).filter(([n]) => n.startsWith('GIT_'))), agent: 'SPEX_AGENT' in process.env },
  repository: repository.status === 0 ? repository.stdout.trim() : null,
  kinds: Object.fromEntries(['bin/run.sh', 'link.txt', 'vendor/sub', 'test/apart.test.mjs'].map((f) => [f, kind(f)])),
  read: Object.fromEntries(['src/store.js', 'specs/packages/demo.md', 'guards/demo-1/checked.json', 'test/probe.mjs',
    'test/helper.mjs', 'test/adapter.mjs', 'test/apart.test.mjs', 'test/missing.mjs', 'notes/absent.txt', 'src/parts/new.js',
    'ignored.txt', 'subst.txt', 'src/parts/probe.mjs'].map((f) => [f, read(f)])),
}, null, 2));
const out = ['Protect critical behavior on every change', ''];
const code = read('src/store.js');
const mode = process.env.STANDIN_MODE;
if (code === null) {
  out.push(guard, "  Cannot be checked — guards/bindings/demo/binding.yaml: code: 'src/store.js' is not in the project");
} else if (mode === 'broken') {
  out.push(\`\${guard} — checks the rule demo-1:\`, '  The store shall keep every value it is given.', '  Approval: approved',
    '  Cases, without the code: each of 2 translations allows the 1 permitted case and forbids the 1 forbidden case',
    '  Translations against each other: 2 translations, in agreement at every step TLC reached',
    '  On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a',
    '    1. put value=a -> kept={a}', '    2. put value=b', '       the model gives kept={b}', '       forbidden by the rule',
    '  Proofs: not checked — the rule is broken on the model',
    '  On the code: not validated — the rule is broken on the model',
    '  Result: Rule broken on the model',
    '    assumes: the translations say what the rule\\'s item says and what the code does: checked by the cases',
    '  Does not pass — the result is Rule broken on the model');
} else {
  out.push(\`\${guard} — checks the rule demo-1:\`, '  The store shall keep every value it is given.', '  Approval: approved');
  if (record?.model && !args.includes('--full')) out.push('  Not run again: the model check and the proofs, as the check record holds them.');
  else out.push('  Cases, without the code: each of 2 translations allows the 1 permitted case and forbids the 1 forbidden case',
    '  Translations against each other: 2 translations, in agreement at every step TLC reached',
    '  On the model: TLC 2.19 checked every state the model of translation a reaches: 3 states, 4 steps; the rule applied at 2 steps',
    '  Proofs: accepted — the proof system 1.6 proved, for any values, that each model keeps the rule and b agrees with a');
  const bad = code.includes('DEFECT');
  out.push(bad
    ? '  On the code: 4 steps tested, each after a shortest sequence from a fresh start: 3 gave the model\\'s effect, 1 an effect the rule forbids, 0 another effect, 0 not reached'
    : '  On the code: 4 steps tested, each after a shortest sequence from a fresh start: each gave the model\\'s effect');
  out.push(bad ? '    0 of 1 permitted cases went as their steps state' : '    the 1 permitted case went as its steps state');
  if (bad) {
    out.push('    Violated on the code — found at step 2 of the permitted case "a value is kept"',
      '      1. put value=a -> kept={a}', '      2. put value=b', '         the model gives kept={a, b}', '         the code gave   kept={b}', '         forbidden by the rule',
      '    Case failed — case "a value is kept", step 2, field kept: stated {a, b}, observed {b}');
  }
  out.push(\`  Result: \${bad ? 'Violated on the code' : 'Rule proved, code validated'}\`,
    '    assumes: the translations say what the rule\\'s item says and what the code does: checked by the cases',
    '             the check record is true of this model: not checked',
    '    Spex 0.0.0, Node 22, TLC 2.19 (the pinned copy), no proof system, Java 21');
  for (const patch of faults ?? []) {
    out.push(\`  Kept fault \${patch.replace(/\\.patch$/, '')}: caught at step 2 of the permitted case "a value is kept"\`,
      '    1. put value=a -> kept={a}', '    2. put value=b', '       the model gives kept={a, b}', '       the code gave   kept={b}', '       forbidden by the rule');
  }
  if (bad) out.push('  Forbidden case "a value is lost": the code as it stands does this', '    the module, the forbidden case "a value is lost"');
  else out.push('  Forbidden case "a value is lost": reproduced by no kept fault');
  out.push(bad ? '  Does not pass — the result is Violated on the code' : '  Passes');
}
out.push('', '0 of 1 guards pass.');
console.log(out.join('\\n'));
process.exitCode = 1;
`);
const SPEX = `"${process.execPath}" "${STANDIN}"`;

// The binding as Spex reads it, with its code, a probe outside it and a test
// held apart; the check record in the form `spex verify` writes.
const BINDING_YAML = `format: 1
values:
  value:
    declared: [a, b]
    order: text
events:
  put:
    params: { value: value }
    effect: { kept: set of value }
files:
  - src
  - test
code:
  - src/store.js # the store
  - src/parts
probes:
  - test/probe.mjs
  - src/parts/probe.mjs
tests: [node, --test]
apart: [test/apart.test.mjs]
sinks: ["put("]
`;
const RECORD = {
  code: { sha256: hex('code') },
  faults: { sha256: hex('faults') },
  format: 2,
  model: { proofs: '1.6', sha256: hex('model'), spex: '5.0.0', tlc: '2.19' },
};
const RECORD_TEXT = `${JSON.stringify(RECORD, null, 2)}\n`;
const BINDING_FILE = 'guards/bindings/demo/binding.yaml';
const GUARD_FILE = 'guards/demo-1/guard.yaml';
const RECORD_FILE = 'guards/demo-1/checked.json';

// The project's history: the store under an earlier path, moved, given a
// defect, a tree with what a checkout keeps that an archive would not, a tree
// whose test folder leads out of it, one whose apart path is a dangling link,
// then fixed with the guard drafted.
const LINK_TARGET = path.join(outside, 'link-target');
fs.mkdirSync(LINK_TARGET);
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Fixture');
git('config', 'user.email', 'fixture@example.com');
write(project, 'lib/store.js', 'export const put = (kept, v) => [...kept, v]; // first\n');
write(project, 'specs/packages/demo.md', 'then\n');
write(project, 'specs/old.md', 'then\n');
write(project, 'guards/demo-1/guard.yaml', 'binding: then\n');
const EARLIER = commit('feat: Add the store');
fs.rmSync(path.join(project, 'lib'), { recursive: true });
write(project, 'src/store.js', 'export const put = (kept, v) => [...kept, v];\n');
const MOVED = commit('refactor: Move the store');
write(project, 'src/store.js', 'export const put = (kept, v) => [v]; // DEFECT\n');
const DEFECT = commit('fix: Keep the newest value');
write(project, '.gitattributes', 'ignored.txt export-ignore\nsubst.txt export-subst\n');
write(project, 'ignored.txt', 'kept by a checkout\n');
write(project, 'subst.txt', '$Format:%H$\n');
write(project, 'bin/run.sh', '#!/bin/sh\n');
fs.chmodSync(path.join(project, 'bin/run.sh'), 0o755);
fs.symlinkSync('subst.txt', path.join(project, 'link.txt'));
git('add', '-A');
git('update-index', '--add', '--cacheinfo', `160000,${MOVED},vendor/sub`);
git('commit', '-q', '-m', 'build: Add what a checkout keeps');
const EXPORTED = git('rev-parse', 'HEAD');
fs.symlinkSync(LINK_TARGET, path.join(project, 'test'));
const LINKED = commit('test: Link the tests out');
fs.rmSync(path.join(project, 'test'));
fs.mkdirSync(path.join(project, 'test'));
fs.symlinkSync(path.join(outside, 'nowhere', 'apart.mjs'), path.join(project, 'test', 'apart.test.mjs'));
const DANGLING = commit('test: Link the apart test to nothing');
fs.rmSync(path.join(project, 'test'), { recursive: true });
write(project, 'src/store.js', 'export const put = (kept, v) => [...kept, v]; // fixed\n');
fs.rmSync(path.join(project, 'specs/old.md'));
write(project, 'specs/packages/demo.md', 'today\n');
write(project, GUARD_FILE, 'format: 1\nbinding: demo  # the store\n');
write(project, RECORD_FILE, RECORD_TEXT);
write(project, 'guards/demo-1/faults/x.patch', '--- a/src/store.js\n+++ b/src/store.js\n');
write(project, BINDING_FILE, BINDING_YAML);
write(project, 'src/parts/probe.mjs', 'export const partsProbe = 1;\n');
write(project, 'test/probe.mjs', 'export const probe = 1;\n');
write(project, 'test/helper.mjs', 'export const helper = 1;\n');
commit('fix: Keep every value');

const ADAPTER = path.join(outside, 'adapter');
write(ADAPTER, 'test/adapter.mjs', 'export const adapter = 1;\n');
write(ADAPTER, 'src/parts/new.js', 'export const part = 1;\n');
const OVER_CODE = path.join(outside, 'over-code');
write(OVER_CODE, 'src/store.js', 'export const put = () => [];\n');
const OVER_PROBES = path.join(outside, 'over-probes');
write(OVER_PROBES, 'src/parts/probe.mjs', 'export const partsProbe = 2;\n');
write(OVER_PROBES, 'test/probe.mjs', 'export const probe = 2;\n');
const OVER_FAULTS = path.join(outside, 'over-faults');
write(OVER_FAULTS, 'guards/demo-1/faults/other.patch', '--- a/src/store.js\n+++ b/src/store.js\n');
const FAULT = path.join(outside, 'y.patch');
fs.writeFileSync(FAULT, '--- a/src/store.js\n+++ b/src/store.js\n');

/** The project's working folder and Git state, its index's bytes among
 * them, which no run may change. */
function state() {
  const files = fs.readdirSync(project, { recursive: true }).filter((f) => !f.split(path.sep).includes('.git')).sort();
  return {
    status: git('status', '--porcelain', '--untracked-files=all', '--ignored'),
    index: hex(fs.readFileSync(path.join(project, '.git', 'index'))),
    head: git('rev-parse', 'HEAD'),
    branches: git('branch', '--list', '--all'),
    worktrees: git('worktree', 'list', '--porcelain'),
    stashes: git('stash', 'list'),
    files: Object.fromEntries(files.map((f) => {
      const full = path.join(project, f);
      const stat = fs.lstatSync(full);
      return [f, stat.isSymbolicLink() ? `-> ${fs.readlinkSync(full)}` : stat.isFile() ? fs.readFileSync(full, 'utf8') : null];
    })),
  };
}

let keeps = 0;
function replay(args, { keep = path.join(outside, `keep-${(keeps += 1)}`), spex = SPEX, env = {}, cwd = project } = {}) {
  const before = state();
  const childEnv = { ...process.env };
  for (const [name, value] of Object.entries(env)) {
    if (value === null) delete childEnv[name];
    else childEnv[name] = value;
  }
  const r = spawnSync(process.execPath, [SCRIPT, ...args, ...(keep ? ['--keep', keep] : []), ...(spex ? ['--spex', spex] : [])], {
    cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: childEnv,
  });
  assert.deepEqual(state(), before, 'the run changed the project');
  const seenFile = keep && path.join(keep, 'verify', 'seen.json');
  const seen = seenFile && fs.existsSync(seenFile) ? JSON.parse(fs.readFileSync(seenFile, 'utf8')) : null;
  const summaryFile = keep && path.join(keep, 'replay.json');
  const summary = summaryFile && fs.existsSync(summaryFile) ? JSON.parse(fs.readFileSync(summaryFile, 'utf8')) : null;
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, keep, seen, summary };
}

/** Run `run` with a working-folder file holding `text` (null: a link
 * to `link`), and put it back after. */
function withFile(file, text, run, link = null) {
  const full = path.join(project, ...file.split('/'));
  const before = fs.readFileSync(full);
  fs.rmSync(full);
  if (link !== null) fs.symlinkSync(link, full);
  else fs.writeFileSync(full, text);
  try {
    return run();
  } finally {
    fs.rmSync(full);
    fs.writeFileSync(full, before);
  }
}

/** A refusal: exit 2, one line and the usage pointer at most, no stack,
 * and spex not run. */
function refused(r, message) {
  assert.equal(r.status, 2, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stderr, message);
  assert.doesNotMatch(r.stderr, /^\s+at /m, 'no stack');
  assert.equal(r.seen, null, 'spex is not run');
}

test('on the commit with the defect: Violated on the code, the forbidden case and its sequence', () => {
  const r = replay(['--guard', 'demo-1', '--at', DEFECT]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, new RegExp(`^Code of: ${DEFECT.slice(0, 12)} fix: Keep the newest value$`, 'm'));
  assert.match(r.stdout, /^Verifier: spex 0\.0\.0-standin$/m);
  assert.match(r.stdout, /^Check record: carried$/m);
  assert.match(r.stdout, /^Result: Violated on the code$/m);
  assert.match(r.stdout, /^Violated on the code — found at step 2 of the permitted case "a value is kept"\n  1\. put value=a -> kept=\{a\}\n  2\. put value=b\n     the model gives kept=\{a, b\}\n     the code gave   kept=\{b\}\n     forbidden by the rule$/m);
  assert.match(r.stdout, /^Case failed — case "a value is kept", step 2/m);
  assert.match(r.stdout, /^Forbidden case "a value is lost": this code does this\n  the module, the forbidden case "a value is lost"$/m);
  assert.match(r.stdout, /^On the code: 4 steps tested.*1 an effect the rule forbids.*\n  0 of 1 permitted cases went as their steps state$/m);
  assert.match(r.stdout, /^Model check and proofs: taken from the check record$/m);
  assert.match(r.stdout, /^Time: \d+(\.\d)? s$/m);
  assert.match(r.stdout, /^The kept faults were left behind, so the report's "Does not pass"/m);
  const reportFile = path.join(r.keep, 'report.txt');
  assert.match(r.stdout, new RegExp(`^Report: ${reportFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(fs.readFileSync(reportFile, 'utf8'), /Result: Violated on the code/);
  const { summary } = r;
  assert.deepEqual(summary.forbiddenCasesDone, [{ label: 'a value is lost', sequence: ['the module, the forbidden case "a value is lost"'] }]);
  assert.equal(summary.findings.length, 2);
  assert.match(summary.findings[0], /^Violated on the code — .*\n1\. put value=a -> kept=\{a\}\n2\. put value=b\n   the model gives kept=\{a, b\}/);
  assert.equal(summary.fault, null);
  assert.equal(summary.model, 'taken from the check record');
  assert.equal(summary.proofs, null);
});

test('on the commit without it: Rule proved, code validated, in a tree of that code and today\'s guard', () => {
  const r = replay(['--guard', 'demo-1', '--at', MOVED, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.result, 'Rule proved, code validated');
  assert.deepEqual(summary.forbiddenCasesDone, []);
  assert.deepEqual(summary.findings, []);
  assert.equal(summary.model, 'taken from the check record');
  assert.equal(summary.spexExit, 1);
  assert.equal(summary.commit, MOVED);
  assert.equal(summary.checkRecord, 'carried');
  assert.equal(summary.verifier, 'spex 0.0.0-standin');
  assert.deepEqual(summary.submodules, []);
  assert.ok(fs.existsSync(summary.report));
  assert.deepEqual(r.summary, summary);

  // The tree outside the project: the commit's code, today's specs, guard,
  // binding and probes, the check record as it is and no kept fault.
  const { seen } = r;
  assert.equal(fs.realpathSync(seen.cwd), fs.realpathSync(path.join(r.keep, 'tree')));
  assert.ok(!fs.realpathSync(seen.cwd).startsWith(fs.realpathSync(project) + path.sep));
  assert.equal(seen.read['src/store.js'], 'export const put = (kept, v) => [...kept, v];\n');
  assert.equal(seen.read['specs/packages/demo.md'], 'today\n');
  assert.ok(!seen.files.includes('specs/old.md'), 'the commit\'s own specs are replaced');
  assert.equal(seen.read[RECORD_FILE], RECORD_TEXT);
  assert.equal(seen.read['test/probe.mjs'], 'export const probe = 1;\n');
  assert.equal(seen.read['src/parts/probe.mjs'], 'export const partsProbe = 1;\n');
  assert.ok(seen.files.includes(BINDING_FILE));
  assert.ok(seen.files.includes(GUARD_FILE));
  assert.equal(seen.faults, null, 'no kept fault goes with the tree');
  assert.equal(seen.read['test/helper.mjs'], null, 'nothing is carried unasked');
  assert.ok(!seen.files.includes('index'), 'the replay\'s own index is not in the tree');
  assert.ok(!fs.existsSync(path.join(r.keep, 'index')), 'and is removed');

  // The binding's apart path the tree lacks gets a placeholder, reported.
  assert.equal(seen.read['test/apart.test.mjs'], 'export {};\n');
  assert.deepEqual(summary.placeholders, ['test/apart.test.mjs']);
});

test('the tree is the commit\'s as a checkout writes it: attributes of an archive ignored, modes and links kept, a submodule left out and reported', () => {
  const r = replay(['--guard', 'demo-1', '--at', EXPORTED]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.seen.read['ignored.txt'], 'kept by a checkout\n', 'export-ignore does not apply');
  assert.equal(r.seen.read['subst.txt'], '$Format:%H$\n', 'export-subst does not apply');
  assert.deepEqual(r.seen.kinds['bin/run.sh'], { file: true, executable: true });
  assert.deepEqual(r.seen.kinds['link.txt'], { link: 'subst.txt' });
  assert.equal(r.seen.kinds['vendor/sub'], null, 'no folder stands for the submodule');
  assert.match(r.stdout, /^Submodules left out:\n  vendor\/sub$/m);
  assert.deepEqual(r.summary.submodules, ['vendor/sub']);
});

test('spex verify runs with no GIT_ variable but the ceiling at the kept folder, finds no repository above it, has no agent and its version is recorded', () => {
  // The kept folder under another repository, which the run must not find.
  const outer = path.join(outside, 'outer');
  fs.mkdirSync(outer);
  gitIn(outer, 'init', '-q');
  const keep = path.join(outer, 'keep');
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], {
    keep,
    env: { GIT_SPEX_REPLAY_TEST: 'leaks', SPEX_AGENT: 'an-agent --flag' },
  });
  assert.equal(r.status, 0, r.stderr);
  const ceiling = r.seen.env.git.GIT_CEILING_DIRECTORIES.split(path.delimiter);
  assert.deepEqual(Object.keys(r.seen.env.git), ['GIT_CEILING_DIRECTORIES']);
  assert.ok(ceiling.includes(keep) && ceiling.includes(fs.realpathSync(keep)), ceiling.join(' '));
  assert.equal(r.seen.repository, null, 'no repository is found from the tree');
  assert.equal(r.seen.env.agent, false, 'SPEX_AGENT is taken away');
  assert.equal(r.summary.verifier, 'spex 0.0.0-standin');

  const unknown = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_NO_VERSION: '1' } });
  assert.equal(unknown.status, 0, unknown.stderr);
  assert.match(unknown.stdout, /^Verifier: unknown$/m);
  assert.equal(unknown.summary.verifier, 'unknown');
});

test('--map, --carry, --with and --absent are each seen in the tree', () => {
  const r = replay(['--guard', 'demo-1', '--at', EARLIER, '--map', 'lib/store.js=src/store.js', '--carry', 'test/helper.mjs',
    '--with', ADAPTER, '--absent', 'test/missing.mjs', '--absent', './notes/absent.txt']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Result: Rule proved, code validated$/m);
  assert.equal(r.seen.read['src/store.js'], 'export const put = (kept, v) => [...kept, v]; // first\n');
  assert.ok(!r.seen.files.includes('lib/store.js'));
  assert.equal(r.seen.read['test/helper.mjs'], 'export const helper = 1;\n');
  assert.equal(r.seen.read['test/adapter.mjs'], 'export const adapter = 1;\n');
  assert.equal(r.seen.read['src/parts/new.js'], 'export const part = 1;\n');
  assert.equal(r.seen.read['test/missing.mjs'], 'export {};\n');
  assert.equal(r.seen.read['notes/absent.txt'], '');
  assert.match(r.stdout, /^Placeholders written:\n  test\/missing\.mjs\n  notes\/absent\.txt\n  test\/apart\.test\.mjs$/m);
  assert.match(r.stdout, /^Added under code:\n  src\/parts\/new\.js$/m);
  const { summary } = r;
  assert.deepEqual(summary.options.map, [{ then: 'lib/store.js', now: 'src/store.js' }]);
  assert.deepEqual(summary.options.carry, ['test/helper.mjs']);
  assert.deepEqual(summary.options.absent, ['test/missing.mjs', 'notes/absent.txt']);
  assert.equal(summary.options.full, false);
  assert.equal(summary.options.spex, SPEX);
  assert.deepEqual(summary.addedUnderCode, ['src/parts/new.js']);
});

test('--map onto a path the tree holds is refused, and the tree keeps it', () => {
  const r = replay(['--guard', 'demo-1', '--at', EARLIER, '--map', 'lib/store.js=specs/old.md']);
  refused(r, /--map: the tree of [0-9a-f]{12} already holds specs\/old\.md/);
  assert.equal(fs.readFileSync(path.join(r.keep, 'tree', 'specs', 'old.md'), 'utf8'), 'then\n');
  assert.ok(fs.existsSync(path.join(r.keep, 'tree', 'lib', 'store.js')));
});

test('the --name=value form reads as --name value, and a value may hold spaces', () => {
  const keep = path.join(outside, 'with space', 'equals');
  const r = replay([`--guard=demo-1`, `--at=${EARLIER}`, '--map=lib/store.js=src/store.js', `--keep=${keep}`, `--spex=${SPEX}`], { keep: null, spex: null });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Result: Rule proved, code validated$/m);
  assert.equal(fs.readFileSync(path.join(keep, 'tree', 'src', 'store.js'), 'utf8'), 'export const put = (kept, v) => [...kept, v]; // first\n');
  assert.ok(fs.existsSync(path.join(keep, 'replay.json')));
  const own = replay(['--guard', 'demo-1', '--at', 'HEAD', '--full', '--keep', path.join(outside, 'with space', 'own')], { keep: null });
  assert.equal(own.status, 0, own.stderr);
  assert.match(own.stdout, /^Result: Rule proved, code validated$/m);
});

test('--fault is kept as the only kept fault, after --with, and the record\'s faults part is dropped so it is tried afresh', () => {
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_FAULTS, '--fault', FAULT]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.seen.faults, ['y.patch'], 'the --with patch does not stay beside it');
  assert.match(r.stdout, /^Kept fault y: caught at step 2 of the permitted case "a value is kept"\n  1\. put value=a -> kept=\{a\}/m);
  assert.doesNotMatch(r.stdout, /kept faults were left behind/);
  const { faults: _faults, ...rest } = RECORD;
  assert.deepEqual(r.seen.record, rest, 'the model part stays');
  assert.match(r.stdout, /^Check record: carried without its faults part$/m);
  assert.match(r.stdout, /^Model check and proofs: taken from the check record$/m);
  assert.equal(r.summary.options.fault, FAULT);

  const without = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_FAULTS]);
  assert.equal(without.status, 0, without.stderr);
  assert.equal(without.seen.faults, null, 'no kept fault without --fault');
  assert.deepEqual(without.seen.record, RECORD);
});

test('a check record that is a link is not carried', () => {
  const linked = path.join(outside, 'linked-record.json');
  fs.writeFileSync(linked, RECORD_TEXT);
  const r = withFile(RECORD_FILE, null, () => replay(['--guard', 'demo-1', '--at', 'HEAD']), linked);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Check record: linked, not carried$/m);
  assert.equal(r.seen.read[RECORD_FILE], null);
  assert.equal(r.summary.checkRecord, 'linked, not carried');
  assert.match(r.stdout, /^Model check and proofs: checked here; Proofs: accepted — the proof system 1\.6 proved/m);
});

test('the model checked here is told with the proofs\' own line, and a finding on the model kept with its sequence', () => {
  const full = replay(['--guard', 'demo-1', '--at', 'HEAD', '--full', '--json']);
  assert.equal(full.status, 0, full.stderr);
  assert.ok(full.seen.args.includes('--full'));
  assert.equal(full.summary.model, 'checked here');
  assert.equal(full.summary.proofs, 'accepted — the proof system 1.6 proved, for any values, that each model keeps the rule and b agrees with a');
  assert.equal(full.summary.options.full, true);

  const broken = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_MODE: 'broken' } });
  assert.equal(broken.status, 0, broken.stderr);
  assert.match(broken.stdout, /^Result: Rule broken on the model$/m);
  assert.match(broken.stdout, /^Model check and proofs: checked here; Proofs: not checked — the rule is broken on the model$/m);
  assert.equal(broken.summary.proofs, 'not checked — the rule is broken on the model');
  assert.deepEqual(broken.summary.findings, [
    'On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a\n1. put value=a -> kept={a}\n2. put value=b\n   the model gives kept={b}\n   forbidden by the rule',
  ]);
  assert.match(broken.stdout, /^On the model: Rule broken on the model — .*\n  1\. put value=a -> kept=\{a\}\n  2\. put value=b\n     the model gives kept=\{b\}$/m);
});

test('--modules is linked as the tree\'s node_modules', () => {
  const modules = path.join(outside, 'modules');
  fs.mkdirSync(modules, { recursive: true });
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', modules]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.seen.modules, fs.realpathSync(modules));
});

test('what is laid from the working folder and not committed is reported', () => {
  const extra = path.join(project, 'specs', 'draft.md');
  fs.writeFileSync(extra, 'draft\n');
  try {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Uncommitted in the working folder:\n  specs\/draft\.md$/m);
    assert.equal(r.seen.files.includes('specs/draft.md'), true);
  } finally {
    fs.rmSync(extra);
  }
});

test('a git status that fails is told as unknown, not as nothing uncommitted', { skip: process.platform === 'win32' && 'a shell stand-in for git' }, () => {
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const bin = path.join(outside, 'failing-status');
  write(bin, 'git', `#!/bin/sh\nfor a in "$@"; do [ "$a" = status ] && { echo "fatal: status refused" >&2; exit 128; }; done\nexec "${real}" "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Uncommitted in the working folder: unknown — git status failed: fatal: status refused$/m);
  assert.equal(r.summary.uncommitted, 'unknown');
});

test('a guard that cannot be checked gives exit 1 with its cause', () => {
  const r = replay(['--guard', 'demo-1', '--at', EARLIER]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /^Cannot be checked — guards\/bindings\/demo\/binding\.yaml: code: 'src\/store\.js' is not in the project$/m);
  assert.doesNotMatch(r.stdout, /^Result:/m);
  assert.match(r.stdout, /^Model check and proofs: not reached$/m);
});

test('a file laid over code the tree holds is refused with exit 2; a probe, even under code, may be replaced', () => {
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', OVER_CODE]), /src\/store\.js: is code the rule depends on; a replay checks the past code as it was/);
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--carry', 'src']), /src\/store\.js: is code the rule depends on/);
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--absent', 'src/store.js']), /--absent: the tree holds src\/store\.js/);
  const probes = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_PROBES]);
  assert.equal(probes.status, 0, probes.stderr);
  assert.equal(probes.seen.read['src/parts/probe.mjs'], 'export const partsProbe = 2;\n');
  assert.equal(probes.seen.read['test/probe.mjs'], 'export const probe = 2;\n');
  assert.deepEqual(probes.summary.addedUnderCode, []);
});

test('where the binding names no code, every file under its files but the probes is code', () => {
  const noCode = BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, '');
  assert.doesNotMatch(noCode, /^code:/m);
  withFile(BINDING_FILE, noCode, () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--carry', 'test/helper.mjs']), /test\/helper\.mjs: is code the rule depends on/);
    const probes = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_PROBES]);
    assert.equal(probes.status, 0, probes.stderr);
    assert.equal(probes.seen.read['test/probe.mjs'], 'export const probe = 2;\n');
  });
  withFile(BINDING_FILE, BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: []\n'), () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--carry', 'test/helper.mjs']), /test\/helper\.mjs: is code the rule depends on/);
  });
});

test('binding.yaml\'s lists are read in the forms the script knows, and any other form of them is refused naming the key', () => {
  // A one-line list between brackets, quoted entries among them.
  const flow = BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: ["src/store.js", \'src/parts\'] # the store\n');
  withFile(BINDING_FILE, flow, () => {
    refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', OVER_CODE]), /src\/store\.js: is code the rule depends on/);
  });
  const forms = [
    [BINDING_YAML.replace(/^code:/m, '"code":'), /binding\.yaml: code: the key is quoted/],
    [BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src/store.js,\n  src/parts]\n'), /binding\.yaml: code: a list between brackets over several lines/],
    [BINDING_YAML.replace(/^code:\n/m, 'code: &code\n'), /binding\.yaml: code: '&code' is not a list/],
    [BINDING_YAML.replace(/^apart: .*$/m, 'apart: [*tests]'), /binding\.yaml: apart: '\*tests' is not a path/],
    [BINDING_YAML.replace(/^ {2}- test\/probe\.mjs$/m, '  - test/\n    probe.mjs'), /binding\.yaml: probes: 'probe\.mjs' is not an entry/],
    [BINDING_YAML.replace(/^files:/m, "'files':"), /binding\.yaml: files: the key is quoted/],
    [BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src\\store.js]\n'), /binding\.yaml: code: not a path inside the project, written with '\/': src\\store\.js/],
  ];
  for (const [text, message] of forms) {
    withFile(BINDING_FILE, text, () => refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), message));
  }
});

test('a write is never made through a link that leads out of the tree, and a dangling link is not written through', () => {
  // The past tree's test folder is a link out of it: the probe laid there
  // would land outside.
  const linked = replay(['--guard', 'demo-1', '--at', LINKED]);
  refused(linked, /test\/probe\.mjs: a folder of it in the tree leads out of the tree through a link; nothing is written there/);
  assert.deepEqual(fs.readdirSync(LINK_TARGET), [], 'nothing is written where the link leads');

  // The past tree's apart test is a link to nothing: it stands, so no
  // placeholder is written through it.
  const dangling = replay(['--guard', 'demo-1', '--at', DANGLING]);
  assert.equal(dangling.status, 0, dangling.stderr);
  assert.ok(!fs.existsSync(path.join(outside, 'nowhere')), 'nothing is made where the link leads');
  assert.deepEqual(dangling.summary.placeholders, []);
  assert.deepEqual(dangling.seen.kinds['test/apart.test.mjs'], { link: path.join(outside, 'nowhere', 'apart.mjs') });
});

test('--keep must be a new or empty folder outside the project; the default temp folder is checked before anything is made', () => {
  const full = path.join(outside, 'full-keep');
  write(full, 'mine.txt', 'not the replay\'s\n');
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD'], { keep: full }), /--keep: .*full-keep is not empty: name a new or empty folder/);
  assert.deepEqual(fs.readdirSync(full), ['mine.txt']);
  assert.equal(fs.readFileSync(path.join(full, 'mine.txt'), 'utf8'), 'not the replay\'s\n');

  const empty = path.join(outside, 'empty-keep');
  fs.mkdirSync(empty);
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { keep: empty });
  assert.equal(r.status, 0, r.stderr);

  // The system's temp folder inside the project: refused before a folder
  // is made there, which the unchanged project shows.
  const inside = replay(['--guard', 'demo-1', '--at', 'HEAD'], {
    keep: null,
    env: { TMPDIR: path.join(project, 'tmp-inside'), TMP: path.join(project, 'tmp-inside'), TEMP: path.join(project, 'tmp-inside') },
  });
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /the system's temp folder .* is inside the project: name a folder outside it with --keep/);

  // A --keep inside the project, named through the temp folder's link.
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD'], { keep: path.join(project, 'out') }), /--keep: name a folder outside the project/);
  assert.ok(!fs.existsSync(path.join(project, 'out')));
});

test('a file system failure while preparing exits 2 with one line', () => {
  const file = path.join(outside, 'a-file');
  fs.writeFileSync(file, '');
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { keep: path.join(file, 'keep') });
  refused(r, /^replay: ENOTDIR: not a directory/);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
});

test('usage errors are refused with exit 2', () => {
  const cases = [
    [['--guard', 'demo-1', '--at', 'no-such-commit'], /no commit: no-such-commit/],
    [['--guard', 'nothing-9', '--at', 'HEAD'], /guards\/nothing-9\/guard\.yaml: no such guard/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--carry', '../outside'], /--carry: not a path inside the project, written with '\/': \.\.\/outside/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--map', 'lib/../..=src'], /not a path inside the project/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--carry', 'test\\helper.mjs'], /--carry: not a path inside the project, written with '\/': test\\helper\.mjs/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--absent', 'C:/x'], /--absent: not a path inside the project/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--absent', '.git/HEAD'], /--absent: not a path inside the project/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--carry test/helper.mjs'], /one argument holds several options: pass each option as its own word \(a shell variable may have gone unsplit\): --carry test\/helper\.mjs/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--carry', 'test/helper.mjs --json'], /one argument holds several options: .*: test\/helper\.mjs --json/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--absent', '--json'], /--absent needs a value/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--json=yes'], /--json takes no value/],
    [['--guard', 'demo-1'], /--at is required/],
  ];
  for (const [args, message] of cases) refused(replay(args), message);
  // A binding's name in guard.yaml that is not one path component.
  withFile(GUARD_FILE, 'format: 1\nbinding: ../demo\n', () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), /guard\.yaml: '\.\.\/demo' cannot be a binding's name/);
  });
});
