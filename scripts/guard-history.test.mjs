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
import { fileURLToPath, pathToFileURL } from 'node:url';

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
import os from 'node:os';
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
// What a run writes in its temp folder, to show where that folder is.
fs.writeFileSync(path.join(os.tmpdir(), 'standin-was-here'), 'x');
const tools = process.env.SPEX_HOME && path.join(process.env.SPEX_HOME, 'tools');
const toolsSeen = tools && has(tools)
  ? { link: fs.lstatSync(tools).isSymbolicLink(), files: Object.fromEntries(fs.readdirSync(tools).sort().map((f) => [f, fs.readFileSync(path.join(tools, f), 'utf8')])) }
  : null;
// A build that writes into node_modules, as a cache does.
if (process.env.STANDIN_WRITE_MODULES && has('node_modules')) {
  fs.mkdirSync('node_modules/.cache', { recursive: true });
  fs.writeFileSync('node_modules/.cache/built', 'x');
}
fs.mkdirSync(keep, { recursive: true });
fs.writeFileSync(path.join(keep, 'seen.json'), JSON.stringify({
  cwd: process.cwd(), args, faults, record, files: files('.').filter((f) => !f.startsWith('node_modules/')).sort(),
  modules: has('node_modules') ? fs.realpathSync('node_modules') : null,
  modulesLinked: has('node_modules') ? fs.lstatSync('node_modules').isSymbolicLink() : null,
  env: { git: Object.fromEntries(Object.entries(process.env).filter(([n]) => n.startsWith('GIT_'))), agent: 'SPEX_AGENT' in process.env, report: 'SPEX_REPORT' in process.env,
    TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP, SPEX_HOME: process.env.SPEX_HOME,
    tools: toolsSeen, npmCache: process.env.npm_config_cache ?? null, npmLogs: process.env.npm_config_logs_dir ?? null,
    npmUpper: process.env.NPM_CONFIG_CACHE ?? null, nodePath: process.env.NODE_PATH ?? null, nodeOptions: process.env.NODE_OPTIONS ?? null,
    compileCache: process.env.NODE_COMPILE_CACHE ?? null, initCwd: process.env.INIT_CWD ?? null, PATH: process.env.PATH,
    npm: Object.keys(process.env).filter((n) => /^npm_/i.test(n)).sort(), npmUserconfig: process.env.npm_config_userconfig ?? null,
    named: Object.fromEntries(['PWD', 'OLDPWD', 'STANDIN_DIR', 'STANDIN_LIST', 'STANDIN_URL', 'STANDIN_ELSEWHERE', 'STANDIN_SPACED_DIR', 'STANDIN_SPACED_LIST',
      'STANDIN_SPACED_URL', 'STANDIN_LOCALHOST_URL', 'STANDIN_HOST_URL', 'STANDIN_SPACED_ELSEWHERE'].map((n) => [n, process.env[n] ?? null])) },
  repository: repository.status === 0 ? repository.stdout.trim() : null,
  kinds: Object.fromEntries(['bin/run.sh', 'link.txt', 'vendor/sub', 'test/apart.test.mjs', 'src', 'guards/demo-1/checked.json'].map((f) => [f, kind(f)])),
  read: Object.fromEntries(['src/store.js', 'specs/packages/demo.md', 'guards/demo-1/checked.json', 'test/probe.mjs',
    'test/helper.mjs', 'test/adapter.mjs', 'test/apart.test.mjs', 'test/missing.mjs', 'notes/absent.txt', 'src/parts/new.js',
    'ignored.txt', 'subst.txt', 'src/parts/probe.mjs', 'specs/linked.md', 'filtered.txt', 'specs/policy.md', 'config/policy.json',
    'config/shared/policy', 'specs/shared/policy', 'data/policy', 'src/parts/schemas/default.json', 'specs/schemas/default.json',
    'src/parts/schemas/legacy.json', 'src/parts/schemas/extra.json', 'src/parts/schemas/new.json', 'shared/v2/probe.mjs'].map((f) => [f, read(f)])),
}, null, 2));
const out = ['Protect critical behavior on every change', ''];
const code = read('src/store.js');
const mode = process.env.STANDIN_MODE;
const records = process.env.STANDIN_RECORDS;
const mixed = records === 'mixed';
const opening = [\`\${guard} — checks the rule demo-1:\`, '  The store shall keep every value it is given.', '  Approval: approved'];
const cases = '  Cases, without the code: each of 2 translations allows the 1 permitted case and forbids the 1 forbidden case';
const agree = '  Translations against each other: 2 translations, in agreement at every step TLC reached';
const assumes = '    assumes: the translations say what the rule\\'s item says and what the code does: checked by the cases';
if (code === null) {
  out.push(guard, "  Cannot be checked — guards/bindings/demo/binding.yaml: code: 'src/store.js' is not in the project");
} else if (mode === 'broken') {
  out.push(...opening, cases, agree,
    '  On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a',
    '    1. put value=a -> kept={a}', '    2. put value=b', '       the model gives kept={b}', '       forbidden by the rule',
    '  Proofs: not checked — the rule is broken on the model',
    '  On the code: not validated — the rule is broken on the model',
    '  Result: Rule broken on the model', assumes,
    '  Does not pass — the result is Rule broken on the model; no kept fault');
} else if (mode === 'failing' || mode === 'tests-failing') {
  // A command of the binding failed, or the tests did: Spex keeps only
  // the status.
  const cause = process.env.STANDIN_FAILED ??
    (mode === 'failing' ? 'a failing binding: command 1 (node test/build.mjs) ended with status 2: boom' : 'the tests ended with status 1');
  out.push(...opening, '  Not run again: the model check and the proofs, as the check record holds them.',
    \`  On the code: not validated — \${cause}\`, '  Result: Inconclusive', \`    \${cause}\`, assumes,
    '  Does not pass — the result is Inconclusive; no kept fault');
} else if (mode === 'stopped' || mode === 'cases-stopped') {
  // The model's check stopped: TLC past its time limit, or the cases.
  out.push(...opening);
  if (mode === 'stopped') {
    out.push(cases, agree, '  On the model: not checked — TLC was stopped after 30 seconds', '  Proofs: not checked — the model was not checked');
  } else out.push('  Cases, without the code: not checked — TLC was stopped after 30 seconds on the cases');
  out.push('  On the code: not validated — the model was not checked', '  Result: Inconclusive', '    TLC was stopped after 30 seconds', assumes,
    '  Does not pass — the result is Inconclusive; no kept fault');
} else if (process.env.STANDIN_CASES === 'two') {
  // Two forbidden cases, each caused by its own sequence: a value lost
  // (LOSES in the code) and a value doubled (DOUBLES); NODOUBLE leaves
  // the doubled case's sequence out, as a module without its event.
  // SWAPS gives the doubled case's sequence another effect the rule
  // forbids, which the report counts for no case. STANDIN_STEPS=<n> adds
  // n steps of the model, each a new forbidden effect after a value put,
  // but the first, which repeats the doubled case's sequence, and one
  // step more that gives the model's effect. STANDIN_PARTED has the
  // report say that another translation judged a sequence otherwise.
  const lost = code.includes('LOSES');
  const doubled = code.includes('DOUBLES');
  const noDouble = code.includes('NODOUBLE');
  const swaps = code.includes('SWAPS');
  const steps = Array.from({ length: Number(process.env.STANDIN_STEPS ?? 0) }, (_, at) => at + 1);
  const wrong = lost || doubled || swaps;
  const as = process.env.STANDIN_PARTED ? ', as translation a judges them' : '';
  out.push(...opening, '  Not run again: the model check and the proofs, as the check record holds them.',
    \`  On the code: 6 steps tested, each after a shortest sequence from a fresh start\${as}: \${wrong ? 'some gave an effect the rule forbids' : 'each gave the model\\'s effect'}\`,
    \`  Result: \${wrong ? 'Violated on the code' : 'Rule proved, code validated'}\`, assumes,
    \`    Spex 0.0.0-standin, Node 22, TLC 2.19 (the pinned copy), no proof system, Java 21\`);
  for (const [label, done] of [['a value is lost', lost], ['a value is doubled', doubled]]) {
    out.push(done ? \`  Forbidden case "\${label}": the code as it stands does this\` : \`  Forbidden case "\${label}": reproduced by no kept fault\`);
    if (done) out.push(\`    the module, the forbidden case "\${label}"\`);
  }
  out.push('  Does not pass — no kept fault');
  const at = path.join(keep, guard);
  fs.mkdirSync(path.join(at, 'records'), { recursive: true });
  fs.writeFileSync(path.join(at, 'sequences.txt'), [
    'records 1: the module, the permitted case "a value is kept": whole; 2 records, 2 handed to TLC',
    'records 2: the module, the forbidden case "a value is lost": whole; 2 records, 2 handed to TLC',
    ...(noDouble ? [] : ['records 3: the module, the forbidden case "a value is doubled": whole; 2 records, 2 handed to TLC']),
    ...steps.map((step) => \`records \${step + 3}: the module, step \${step} of the model: whole; 2 records, 2 handed to TLC\`),
    ...(steps.length > 0 ? [\`records \${steps.length + 4}: the module, step \${steps.length + 1} of the model: whole; 1 record, 1 handed to TLC\`] : []),
    ''].join('\\n'));
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.tla'), [
    '---- MODULE SpexRecords ----',
    '\\\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.',
    'SpexRecord == <<',
    '  <<[event |-> "put", value |-> "a"], [kept |-> {"a"}]>>,',
    \`  <<[event |-> "put", value |-> "b"], [kept |-> \${lost ? '{"b"}' : '{"a", "b"}'}]>>,\`,
    \`  <<[event |-> "put", value |-> "a"], [kept |-> \${doubled ? '{"a", "a"}' : swaps ? '{"b"}' : '{"a"}'}]>>\${steps.length > 1 ? ',' : ''}\`,
    ...steps.slice(1).map((step) => \`  <<[event |-> "put", value |-> "v\${step}"], [kept |-> {}]>>\${step === steps.length ? '' : ','}\`),
    '>>', '', 'SpexSequence == <<',
    '  \\\\* 1: the module, the permitted case "a value is kept"', '  <<1, 2>>,',
    '  \\\\* 2: the module, the forbidden case "a value is lost"', noDouble ? '  <<1, 2>>' : '  <<1, 2>>,',
    ...(noDouble ? [] : ['  \\\\* 3: the module, the forbidden case "a value is doubled"', \`  <<1, 3>>\${steps.length > 0 ? ',' : ''}\`]),
    ...steps.flatMap((step) => [\`  \\\\* \${step + 3}: the module, step \${step} of the model\`, \`  <<1, \${step + 2}>>,\`]),
    ...(steps.length > 0 ? [\`  \\\\* \${steps.length + 4}: the module, step \${steps.length + 1} of the model\`, '  <<1>>'] : []),
    '>>', '====', ''].join('\\n'));
  const one = (k, bad, model) => \`<<"sequence", \${k}, \${bad ? \`<<1, 1, "forbidden", [kept |-> \${model}]>>\` : '<<2, 1, "matched", Missing>>'}>>\`;
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.user'),
    [one(1, lost, '{"a", "b"}'), one(2, lost, '{"a", "b"}'), ...(noDouble ? [] : [one(3, doubled || swaps, '{"a"}')]),
      ...steps.map((step) => one(step + 3, true, '{"a"}')),
      ...(steps.length > 0 ? [\`<<"sequence", \${steps.length + 4}, <<1, 1, "matched", Missing>>>>\`] : [])].join('\\n') + '\\n');
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.out'), '@!@!@STARTMSG 2193:0 @!@!@\\nModel checking completed. No error has been found.\\n@!@!@ENDMSG 2193 @!@!@\\n');
} else {
  out.push(...opening);
  if (record?.model && !args.includes('--full')) out.push('  Not run again: the model check and the proofs, as the check record holds them.');
  else out.push(cases, agree,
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
  if (records === 'timeout' || records === 'late') {
    out.push('  Result: Inconclusive', '    a timeout: TLC was stopped after 30 seconds while it judged the records');
  } else if (records === 'other') {
    out.push('  Result: Inconclusive', '    a timeout: TLC was stopped after 30 seconds while it judged the records under translation b');
  } else out.push(\`  Result: \${bad ? 'Violated on the code' : 'Rule proved, code validated'}\`);
  out.push(assumes,
    '             the check record is true of this model: not checked',
    \`    Spex \${process.env.STANDIN_REPORTED ?? '0.0.0-standin'}, Node 22, TLC 2.19 (the pinned copy), no proof system, Java 21\`);
  // What --keep leaves of the code's sequences: the list, the records
  // TLC judged, what it printed of each and its own output, as Spex
  // writes them. STANDIN_RECORDS=mixed adds a probe's sequence, named
  // after its test, one of its 3 records not handed to TLC, which the
  // report names for the forbidden case; =timeout leaves a run TLC was
  // stopped in, one line of it printed, which Spex discards.
  // =late, =other and =unmade list a second run, records~2: =late
  // leaves it unmade, the first run printing every line and its
  // completion before TLC was stopped; =other makes both, the halt being
  // another translation's; =unmade leaves it unmade with no halt said.
  const probe = '"TestLose" (4711.jsonl, seq "3")';
  const twoRuns = ['late', 'other', 'unmade'].includes(records);
  if (records === 'other') {
    const second = path.join(keep, guard, 'records~2');
    fs.mkdirSync(second, { recursive: true });
    fs.writeFileSync(path.join(second, 'SpexRecords.tla'), [
      '---- MODULE SpexRecords ----',
      '\\\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.',
      'SpexRecord == <<', '  <<[event |-> "put", value |-> "a"], [kept |-> {"a"}]>>,', '  <<[event |-> "put", value |-> "b"], [kept |-> {"a", "b"}]>>',
      '>>', '', 'SpexSequence == <<', '  \\\\* 1: "TestMore" (1.jsonl, seq "1")', '  <<1, 2>>', '>>', '====', ''].join('\\n'));
    fs.writeFileSync(path.join(second, 'SpexRecords.user'), '<<"sequence", 1, <<2, 1, "matched", Missing>>>>\\n');
    fs.writeFileSync(path.join(second, 'SpexRecords.out'), '@!@!@STARTMSG 2193:0 @!@!@\\nModel checking completed.\\n@!@!@ENDMSG 2193 @!@!@\\n');
  }
  const at = path.join(keep, guard);
  fs.mkdirSync(path.join(at, 'records'), { recursive: true });
  fs.writeFileSync(path.join(at, 'sequences.txt'), [
    'records 1: the module, the permitted case "a value is kept": whole; 2 records, 2 handed to TLC',
    'records 2: the module, the forbidden case "a value is lost": whole; 2 records, 2 handed to TLC',
    ...(mixed ? [\`records 3: \${probe}: not whole: place 3 is missing; 3 records, 2 handed to TLC\`] : []),
    ...(twoRuns ? ['records~2 1: "TestMore" (1.jsonl, seq "1"): whole; 2 records, 2 handed to TLC'] : []),
    'test command: node --test: status 0, 0.1 seconds', ''].join('\\n'));
  const second = bad ? '{"b"}' : '{"a", "b"}';
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.tla'), [
    '---- MODULE SpexRecords ----',
    '\\\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.',
    'SpexRecord == <<',
    '  <<[event |-> "put", value |-> "a"], [kept |-> {"a"}]>>,',
    \`  <<[event |-> "put", value |-> "b"], [kept |-> \${second}]>>\`,
    '>>', '', 'SpexSequence == <<',
    '  \\\\* 1: the module, the permitted case "a value is kept"', '  <<1, 2>>,',
    '  \\\\* 2: the module, the forbidden case "a value is lost"', mixed ? '  <<1, 2>>,' : '  <<1, 2>>',
    ...(mixed ? [\`  \\\\* 3: \${probe}\`, '  <<1, 2>>'] : []),
    '>>', '====', ''].join('\\n'));
  const judged = bad ? '<<1, 1, "forbidden", [kept |-> {"a", "b"}]>>' : '<<2, 1, "matched", Missing>>';
  const userLines = (mixed ? [1, 2, 3] : [1, 2]).map((k) => \`<<"sequence", \${k}, \${judged}>>\`);
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.user'), \`\${(records === 'timeout' ? userLines.slice(1) : userLines).join('\\n')}\\n\`);
  fs.writeFileSync(path.join(at, 'records', 'SpexRecords.out'), records === 'timeout'
    ? '@!@!@STARTMSG 2185:0 @!@!@\\nStarting...\\n@!@!@ENDMSG 2185 @!@!@\\n'
    : '@!@!@STARTMSG 2193:0 @!@!@\\nModel checking completed. No error has been found.\\n@!@!@ENDMSG 2193 @!@!@\\n');
  // Each kept fault caught, reproducing the forbidden case, as Spex
  // prints it; the reasons it does not pass in Spex's order.
  const names = (faults ?? []).map((patch) => patch.replace(/\\.patch$/, ''));
  // STANDIN_FAULT_RECORDS keeps each kept fault's copy's one run as Spex
  // does, complete by its files: TLC's completion and every answer. Its
  // one sequence is judged forbidden, or, with =differs or =illegal, two
  // more follow whose second records are not the model's, or not legal.
  // STANDIN_FAULT_SAYS gives the outcome Spex prints in place of a catch.
  const says = process.env.STANDIN_FAULT_SAYS;
  if (process.env.STANDIN_FAULT_RECORDS) {
    for (const name of names) {
      const run = path.join(at, \`records-\${name}\`);
      const other = { differs: '"differs", [kept |-> {"a", "b"}]', illegal: '"not legal", Missing' }[process.env.STANDIN_FAULT_RECORDS];
      const steps = other ? [1, 2] : [];
      fs.mkdirSync(run, { recursive: true });
      fs.writeFileSync(path.join(at, \`sequences-\${name}.txt\`),
        [\`records-\${name} 1: the module, the forbidden case "a value is lost": whole; 2 records, 2 handed to TLC\\n\`,
          ...steps.map((step) => \`records-\${name} \${step + 1}: the module, step \${step} of the model: whole; 2 records, 2 handed to TLC\\n\`)].join(''));
      fs.writeFileSync(path.join(run, 'SpexRecords.tla'), [
        '---- MODULE SpexRecords ----',
        '\\\\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.',
        'SpexRecord == <<', '  <<[event |-> "put", value |-> "a"], [kept |-> {"a"}]>>,', '  <<[event |-> "put", value |-> "b"], [kept |-> {"b"}]>>',
        '>>', '', 'SpexSequence == <<', '  \\\\* 1: the module, the forbidden case "a value is lost"', other ? '  <<1, 2>>,' : '  <<1, 2>>',
        ...steps.flatMap((step) => [\`  \\\\* \${step + 1}: the module, step \${step} of the model\`, step === 1 ? '  <<1, 2>>,' : '  <<1, 2>>']),
        '>>', '====', ''].join('\\n'));
      fs.writeFileSync(path.join(run, 'SpexRecords.user'), [
        other ? '<<"sequence", 1, <<2, 1, "matched", Missing>>>>\\n' : '<<"sequence", 1, <<1, 1, "forbidden", [kept |-> {"a", "b"}]>>>>\\n',
        ...steps.map((step) => \`<<"sequence", \${step + 1}, <<1, 1, \${other}>>>>\\n\`)].join(''));
      fs.writeFileSync(path.join(run, 'SpexRecords.out'), '@!@!@STARTMSG 2193:0 @!@!@\\nModel checking completed.\\n@!@!@ENDMSG 2193 @!@!@\\n');
    }
  }
  for (const name of names) {
    if (says) out.push(\`  Kept fault \${name}: \${says}\`);
    else out.push(\`  Kept fault \${name}: caught at step 2 of the permitted case "a value is kept"\`,
      '    1. put value=a -> kept={a}', '    2. put value=b', '       the model gives kept={a, b}', '       the code gave   kept={b}', '       forbidden by the rule');
  }
  const reasons = [];
  if (bad) reasons.push('the result is Violated on the code');
  if (names.length === 0) reasons.push('no kept fault');
  if (bad) out.push('  Forbidden case "a value is lost": the code as it stands does this', mixed ? \`    \${probe}\` : '    the module, the forbidden case "a value is lost"');
  else if (names.length === 0 || says) {
    out.push('  Forbidden case "a value is lost": reproduced by no kept fault');
    reasons.push('forbidden case "a value is lost" reproduced by no kept fault');
  } else {
    out.push(\`  Forbidden case "a value is lost": reproduced by kept \${names.length === 1 ? 'fault' : 'faults'} \${names.join(', ')}\`,
      ...names.map((name) => \`    \${name}: the module, the forbidden case "a value is lost"\`));
  }
  out.push(reasons.length === 0 ? '  Passes' : \`  Does not pass — \${reasons.join('; ')}\`);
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
write(project, '.gitattributes', 'ignored.txt export-ignore\nsubst.txt export-subst\nfiltered.txt filter=fx\n');
write(project, 'filtered.txt', 'as the repository holds it\n');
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
// The code kept in lib, src a link to it.
write(project, 'lib/store.js', 'export const put = (kept, v) => [...kept, v]; // in lib\n');
fs.rmSync(path.join(project, 'src'), { recursive: true });
fs.symlinkSync('lib', path.join(project, 'src'));
const LINKED_SRC = commit('refactor: Keep the store in lib');
fs.rmSync(path.join(project, 'src'));
fs.rmSync(path.join(project, 'lib'), { recursive: true });
// Files of the code that are links to files outside its folders: one to
// a config file, one into specs/.
write(project, 'src/store.js', 'export const put = (kept, v) => [...kept, v]; // policy\n');
write(project, 'config/policy.json', '{"then": true}\n');
write(project, 'specs/policy.md', 'then policy\n');
fs.mkdirSync(path.join(project, 'src', 'parts'));
fs.symlinkSync('../../config/policy.json', path.join(project, 'src', 'parts', 'policy.json'));
fs.symlinkSync('../../specs/policy.md', path.join(project, 'src', 'parts', 'spec.md'));
const POLICY = commit('feat: Read the policy');
fs.rmSync(path.join(project, 'src'), { recursive: true });
fs.rmSync(path.join(project, 'config'), { recursive: true });
fs.rmSync(path.join(project, 'specs', 'policy.md'));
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

/** A commit no branch holds, of these files alone: each a text, or
 * `{ link }` for a link to that target. Written with an index of its own,
 * so the working folder, the index and every branch stay as they are. */
function sideCommit(files, message) {
  const env = { ...process.env, GIT_INDEX_FILE: path.join(outside, `side-index-${hex(message).slice(0, 8)}`) };
  const run = (args, input) => {
    const r = spawnSync('git', args, { cwd: project, env, input, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  for (const [file, body] of Object.entries(files)) {
    const blob = run(['hash-object', '-w', '--stdin'], typeof body === 'string' ? body : body.link);
    run(['update-index', '--add', '--cacheinfo', `${typeof body === 'string' ? '100644' : '120000'},${blob},${file}`]);
  }
  const made = run(['commit-tree', run(['write-tree']), '-m', message]);
  fs.rmSync(env.GIT_INDEX_FILE);
  return made;
}
const STORE = (mark) => `export const put = (kept, v) => [...kept, v]; // ${mark}\n`;

// The code's file src/parts/policy reaches data/policy through a chain of
// links: src/parts/policy -> config/shared/policy, the folder link
// config/shared -> defaults, then defaults/policy -> data/policy; and
// src/parts/spec reaches it through the folder link specs/shared.
const CHAIN = sideCommit({
  'src/store.js': STORE('chain'),
  'src/parts/policy': { link: '../../config/shared/policy' },
  'config/shared': { link: '../defaults' },
  'defaults/policy': { link: '../data/policy' },
  'data/policy': 'then\n',
  'src/parts/spec': { link: '../../specs/shared/policy' },
  'specs/shared': { link: '../defaults' },
}, 'feat: Read the policy through a chain of links');
// The service kept in its package, its schemas reached through a link to
// a folder beside its code: moved by --map pkg/src=src, the link leads to
// specs/schemas, a folder the tree lacks.
const MAPPED = sideCommit({
  'pkg/src/store.js': STORE('mapped'),
  'pkg/src/parts/schemas': { link: '../../specs/schemas' },
  'pkg/specs/schemas/default.json': 'then\n',
  'specs/packages/demo.md': 'then\n',
}, 'refactor: Keep the service in its package');
// The code's folder src/parts/schemas is a link to a folder the tree
// holds, specs/schemas, with a schema of that day in it.
const LINKED_FOLDER = sideCommit({
  'src/store.js': STORE('linked folder'),
  'src/parts/schemas': { link: '../../specs/schemas' },
  'specs/schemas/legacy.json': 'then\n',
  'specs/packages/demo.md': 'then\n',
}, 'feat: Read the schemas through a folder link');
// A tracked folder link out of the tree, as a build would write through.
const OUTLINK = sideCommit({ 'src/store.js': STORE('outlink'), 'src/node_modules': { link: LINK_TARGET } }, 'build: Link the modules out');
// Two defects, each causing its own forbidden case, and a commit whose
// module lacks the sequence of the second.
const TWO_LOSES = sideCommit({ 'src/store.js': STORE('LOSES') }, 'fix: Lose a value');
const TWO_DOUBLES = sideCommit({ 'src/store.js': STORE('DOUBLES') }, 'fix: Double a value');
const TWO_SWAPS = sideCommit({ 'src/store.js': STORE('SWAPS') }, 'fix: Swap a value');
const TWO_NOEVENT = sideCommit({ 'src/store.js': STORE('LOSES NODOUBLE') }, 'fix: Lose a value without the doubling event');

// A filter driver and hooks of the project's Git that a replay must not
// run: each leaves a mark outside the project where it runs.
const MARKS = path.join(outside, 'marks');
fs.mkdirSync(MARKS);
git('config', 'filter.fx.smudge', `sh -c 'touch "${MARKS}/smudge"; cat'`);
for (const hook of ['post-index-change', 'post-checkout', 'reference-transaction']) {
  write(project, `.git/hooks/${hook}`, `#!/bin/sh\ntouch "${MARKS}/${hook}"\n`);
  fs.chmodSync(path.join(project, '.git', 'hooks', hook), 0o755);
}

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
    status: git('--no-optional-locks', 'status', '--porcelain', '--untracked-files=all', '--ignored'),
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
  assert.match(r.stdout, /^Verifier: spex 0\.0\.0-standin \(the run reports Spex 0\.0\.0-standin\)$/m);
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

  // Each forbidden case, as the report tells it and as the kept records
  // judge the sequence that causes it.
  assert.match(r.stdout, /^Each forbidden case on this code:\n  "a value is lost": carried out, the report says: the code as it stands does this\n    kept sequence 2, the module, the forbidden case "a value is lost": forbidden at record 2 of 2$/m);
  assert.deepEqual(summary.forbiddenCases.map(({ label, carriedOut, sequences }) => [label, carriedOut, sequences.map(({ verdict }) => verdict)]),
    [['a value is lost', true, ['forbidden at record 2 of 2']]]);
});

test('--sequence prints a kept sequence, by its case or its number, each record with its params, the code\'s effect and how it was judged', () => {
  const r = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', 'a value is lost', '--sequence', '1', '--sequence', 'no such case']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Sequence 2 of the code: the module, the forbidden case "a value is lost" \(whole; 2 recorded, 2 handed to TLC; records 2, judged by translation a\)\n  1\. put value=a -> kept=\{a\}\n     matched\n  2\. put value=b -> kept=\{b\}\n     forbidden; the model gives kept=\{a, b\}\n  forbidden at record 2 of 2$/m);
  assert.match(r.stdout, /^Sequence 1 of the code: the module, the permitted case "a value is kept" /m);
  assert.match(r.stdout, /^Sequence "no such case": no kept sequence has this number or name, and the report names none for a case of this label$/m);
  const [lost] = r.summary.sequences;
  assert.deepEqual(lost.found[0].records, [
    { call: 'put value=a', effect: 'kept={a}', judged: 'matched', model: null },
    { call: 'put value=b', effect: 'kept={b}', judged: 'forbidden', model: 'kept={a, b}' },
  ]);

  // On the code without the defect, the same sequence gives the model's
  // effect, and the forbidden case is not carried out.
  const clean = replay(['--guard', 'demo-1', '--at', MOVED, '--sequence', 'the module, the forbidden case "a value is lost"']);
  assert.match(clean.stdout, /^Each forbidden case on this code:\n  Not carried out, the report says: reproduced by no kept fault; the model's effect at every record:\n    "a value is lost": kept sequence 2\nSequence 2 /m);
  assert.deepEqual(clean.summary.otherForbidden, []);
  assert.match(clean.stdout, /^  2\. put value=b -> kept=\{a, b\}\n     matched\n  the model's effect at each of its 2 records$/m);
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

test('the tree is the commit\'s, blob by blob: attributes of an archive ignored, modes and links kept, no filter or hook run, a submodule left out and reported', () => {
  const r = replay(['--guard', 'demo-1', '--at', EXPORTED]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.seen.read['ignored.txt'], 'kept by a checkout\n', 'export-ignore does not apply');
  assert.equal(r.seen.read['subst.txt'], '$Format:%H$\n', 'export-subst does not apply');
  assert.equal(r.seen.read['filtered.txt'], 'as the repository holds it\n', 'no smudge filter applies');
  assert.deepEqual(fs.readdirSync(MARKS), [], 'no filter driver and no hook of the project ran');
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
    env: { GIT_SPEX_REPLAY_TEST: 'leaks', SPEX_AGENT: 'an-agent --flag', SPEX_REPORT: 'short' },
  });
  assert.equal(r.status, 0, r.stderr);
  const ceiling = r.seen.env.git.GIT_CEILING_DIRECTORIES.split(path.delimiter);
  assert.deepEqual(Object.keys(r.seen.env.git), ['GIT_CEILING_DIRECTORIES']);
  assert.ok(ceiling.includes(keep) && ceiling.includes(fs.realpathSync(keep)), ceiling.join(' '));
  assert.equal(r.seen.repository, null, 'no repository is found from the tree');
  assert.equal(r.seen.env.agent, false, 'SPEX_AGENT is taken away');
  assert.equal(r.seen.env.report, false, 'and SPEX_REPORT, so the whole report is read');
  assert.equal(r.summary.verifier, 'spex 0.0.0-standin');
  assert.equal(r.summary.verifierReported, '0.0.0-standin');
  assert.equal(r.summary.verifierDiffers, false);

  // The version the run reports is the one that checked: a difference
  // from --version's is flagged.
  const other = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_REPORTED: '9.9.9' } });
  assert.equal(other.status, 0, other.stderr);
  assert.match(other.stdout, /^Verifier: spex 0\.0\.0-standin, but the run reports Spex 9\.9\.9: they differ, and the run's is the one that checked$/m);
  assert.equal(other.summary.verifierDiffers, true);
  assert.equal(other.summary.verifierReported, '9.9.9');

  // A verifier that cannot say its version is not run: a comparison
  // needs an identified one.
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_NO_VERSION: '1' } }),
    /--version said no version: a replay needs an identified verifier/);
});

test('the verifier\'s temp folder, Spex home and npm cache are the replay\'s own, whatever --keep and the temp folder are; the user\'s TLC is copied, never linked', () => {
  // The temp folder inside the project, with an explicit --keep outside.
  const inside = path.join(project, 'tmp-inside');
  const home = path.join(outside, 'user-home');
  write(home, 'tools/tla2tools-1.7.4.jar', 'jar\n');
  write(home, 'tools/other.txt', 'not copied\n');
  const npmOutside = path.join(outside, 'npm-outside');
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], {
    env: { TMPDIR: inside, TMP: inside, TEMP: inside, SPEX_HOME: home, NPM_CONFIG_CACHE: npmOutside, npm_config_cache: npmOutside },
  });
  assert.equal(r.status, 0, r.stderr);
  const temp = path.join(r.keep, 'temp');
  for (const name of ['TMPDIR', 'TMP', 'TEMP']) assert.equal(r.seen.env[name], temp);
  assert.deepEqual(fs.readdirSync(temp), ['standin-was-here'], 'what the run writes in its temp folder lands there');
  assert.ok(!fs.existsSync(inside), 'and not in the project');
  assert.equal(r.seen.env.SPEX_HOME, path.join(r.keep, 'home'));
  // The pinned jar alone, copied: a stale one is then downloaded into
  // the replay's home, and nothing is written in the user's.
  assert.deepEqual(r.seen.env.tools, { link: false, files: { 'tla2tools-1.7.4.jar': 'jar\n' } });
  assert.deepEqual(r.summary.tlcJar, { from: fs.realpathSync(path.join(home, 'tools', 'tla2tools-1.7.4.jar')), pinned: false });
  assert.match(r.stdout, /^TLC: copied from .*tla2tools-1\.7\.4\.jar, not the pinned bytes, so spex verify downloads TLC into the replay's home$/m);
  assert.deepEqual(fs.readdirSync(path.join(home, 'tools')).sort(), ['other.txt', 'tla2tools-1.7.4.jar']);
  // npm's cache and logs under the kept folder, whatever the user's.
  assert.equal(r.seen.env.npmCache, path.join(r.keep, 'npm', 'cache'));
  assert.equal(r.seen.env.npmLogs, path.join(r.keep, 'npm', 'logs'));
  assert.equal(r.seen.env.npmUpper, null);
  assert.match(r.stdout, new RegExp(`^npm cache: ${path.join(r.keep, 'npm', 'cache').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.ok(!fs.existsSync(npmOutside));

  // A Spex home inside the project is not copied from, and one without
  // the jar gives nothing to copy.
  const projectHome = path.join(project, 'home-inside');
  write(projectHome, 'tools/tla2tools-1.7.4.jar', 'jar\n');
  try {
    const own = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { SPEX_HOME: projectHome } });
    assert.equal(own.status, 0, own.stderr);
    assert.equal(own.seen.env.tools, null);
    assert.equal(own.summary.tlcJar, null);
    assert.match(own.stdout, /^TLC: none in the user's Spex home to copy/m);
  } finally {
    fs.rmSync(projectHome, { recursive: true });
  }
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

test('--fault is kept as the only kept fault, after --with, under a name no check record was taken of, and the record is carried unchanged', () => {
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_FAULTS, '--fault', FAULT]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.seen.faults.length, 1, 'the --with patch does not stay beside it');
  assert.match(r.seen.faults[0], /^y-replayed-[0-9a-f]{8}\.patch$/);
  assert.equal(r.summary.faultFile, `guards/demo-1/faults/${r.seen.faults[0]}`);
  assert.match(r.stdout, /^Kept fault y: caught at step 2 of the permitted case "a value is kept"\n  1\. put value=a -> kept=\{a\}/m);
  assert.deepEqual(r.summary.faults.map(({ name, keptAs }) => [name, keptAs]), [['y', r.seen.faults[0].replace(/\.patch$/, '')]]);
  assert.doesNotMatch(r.stdout, /kept faults were left behind/);
  assert.deepEqual(r.seen.record, RECORD, 'the record is not changed');
  assert.match(r.stdout, /^Check record: carried$/m);
  assert.match(r.stdout, /^Model check and proofs: taken from the check record$/m);
  assert.equal(r.summary.options.fault, FAULT);
  // Two replays give the patch two names.
  const again = replay(['--guard', 'demo-1', '--at', 'HEAD', '--fault', FAULT]);
  assert.notDeepEqual(again.seen.faults, r.seen.faults);

  const without = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', OVER_FAULTS]);
  assert.equal(without.status, 0, without.stderr);
  assert.equal(without.seen.faults, null, 'no kept fault without --fault');
  assert.deepEqual(without.seen.record, RECORD);
  assert.match(fs.readFileSync(without.summary.report, 'utf8'), /^  Does not pass — no kept fault; forbidden case "a value is lost" reproduced by no kept fault$/m,
    'the stand-in never passes a guard whose forbidden case no kept fault reproduced');
});

test('a check record is judged as the tree holds it after every overlay: one that is a link or no file is not carried', () => {
  // Today's record a link: not read, even through --carry guards.
  const linked = path.join(outside, 'linked-record.json');
  fs.writeFileSync(linked, RECORD_TEXT);
  withFile(RECORD_FILE, null, () => {
    for (const args of [[], ['--carry', 'guards'], ['--carry', RECORD_FILE]]) {
      const r = replay(['--guard', 'demo-1', '--at', 'HEAD', ...args]);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^Check record: linked, not carried$/m);
      assert.equal(r.seen.kinds[RECORD_FILE], null);
      assert.equal(r.summary.checkRecord, 'linked, not carried');
      assert.match(r.stdout, /^Model check and proofs: checked here; Proofs: accepted — the proof system 1\.6 proved/m);
    }
  }, linked);

  // A --with that gives the record as a link, inside it: not read, and
  // today's record does not stand in its place.
  const linkedWith = path.join(outside, 'record-linked-with');
  write(linkedWith, 'record.json', RECORD_TEXT);
  fs.mkdirSync(path.join(linkedWith, 'guards', 'demo-1'), { recursive: true });
  fs.symlinkSync(path.join(linkedWith, 'record.json'), path.join(linkedWith, ...RECORD_FILE.split('/')));
  const viaWith = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', linkedWith]);
  assert.equal(viaWith.status, 0, viaWith.stderr);
  assert.match(viaWith.stdout, /^Check record: linked, not carried$/m);
  assert.equal(viaWith.seen.kinds[RECORD_FILE], null);

  // A --with whose guard folder is a link to a folder of it: the record
  // through it is not laid, though it is a file there.
  const throughLink = path.join(outside, 'record-through-link');
  write(throughLink, 'elsewhere/checked.json', RECORD_TEXT);
  write(throughLink, 'elsewhere/guard.yaml', 'format: 1\nbinding: demo\n');
  fs.mkdirSync(path.join(throughLink, 'guards'));
  fs.symlinkSync(path.join(throughLink, 'elsewhere'), path.join(throughLink, 'guards', 'demo-1'));
  const via = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', throughLink, '--redeclare']);
  assert.equal(via.status, 0, via.stderr);
  assert.match(via.stdout, /^Check record: linked, not carried$/m);
  assert.equal(via.seen.kinds[RECORD_FILE], null);

  // A --with that puts a folder where the record stands.
  const folder = path.join(outside, 'record-folder');
  write(folder, `${RECORD_FILE}/inner.json`, '{}\n');
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', folder]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Check record: not a file, not carried$/m);
  assert.equal(r.seen.kinds[RECORD_FILE], null);
});

test('the model is told as the report gives it: checked here with the proofs\' own line, broken, not checked with its cause, taken from the record', () => {
  const full = replay(['--guard', 'demo-1', '--at', 'HEAD', '--full', '--json']);
  assert.equal(full.status, 0, full.stderr);
  assert.ok(full.seen.args.includes('--full'));
  assert.equal(full.summary.model, 'checked here');
  assert.equal(full.summary.proofs, 'accepted — the proof system 1.6 proved, for any values, that each model keeps the rule and b agrees with a');
  assert.equal(full.summary.withoutCode.translations, '2 translations, in agreement at every step TLC reached');
  assert.equal(full.summary.options.full, true);

  const broken = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_MODE: 'broken' } });
  assert.equal(broken.status, 0, broken.stderr);
  assert.match(broken.stdout, /^Result: Rule broken on the model$/m);
  assert.match(broken.stdout, /^Model check and proofs: rule broken on the model; Proofs: not checked — the rule is broken on the model$/m);
  assert.equal(broken.summary.proofs, 'not checked — the rule is broken on the model');
  assert.deepEqual(broken.summary.findings, [
    'On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a\n1. put value=a -> kept={a}\n2. put value=b\n   the model gives kept={b}\n   forbidden by the rule',
  ]);
  assert.match(broken.stdout, /^On the model: Rule broken on the model — .*\n  1\. put value=a -> kept=\{a\}\n  2\. put value=b\n     the model gives kept=\{b\}$/m);

  // TLC stopped: the model was not checked, whatever else ran.
  const stopped = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_MODE: 'stopped' } });
  assert.equal(stopped.summary.model, 'not checked');
  assert.equal(stopped.summary.modelCause, 'TLC was stopped after 30 seconds');
  assert.match(stopped.stdout, /^Model check and proofs: not checked — TLC was stopped after 30 seconds; Proofs: not checked — the model was not checked$/m);
  const cases = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { STANDIN_MODE: 'cases-stopped' } });
  assert.equal(cases.summary.model, 'not checked');
  assert.equal(cases.summary.modelCause, 'TLC was stopped after 30 seconds on the cases');
  assert.match(cases.stdout, /^Model check and proofs: not checked — TLC was stopped after 30 seconds on the cases; Proofs: no line$/m);
});

test('--modules is cloned into the tree where the file system can clone it, so a build writing into it changes only the clone, else linked with a warning; one that links back into the project is refused', () => {
  const modules = path.join(outside, 'modules');
  write(modules, 'pkg/index.js', 'export {};\n');
  fs.mkdirSync(path.join(modules, '.bin'));
  fs.symlinkSync('../pkg/index.js', path.join(modules, '.bin', 'pkg'));
  const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', modules], { env: { STANDIN_WRITE_MODULES: '1' } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.summary.modules, fs.realpathSync(modules));
  const cloned = r.summary.modulesHow.how === 'cloned';
  if (['darwin', 'linux'].includes(process.platform) && !cloned) {
    // Only a file system that cannot clone, as some Linux ones, falls back.
    assert.match(r.summary.modulesHow.cause, /^cp .* failed: /);
  }
  if (cloned) {
    assert.equal(r.seen.modulesLinked, false, 'the tree has a node_modules of its own');
    assert.equal(r.seen.modules, fs.realpathSync(path.join(r.keep, 'tree', 'node_modules')));
    assert.equal(fs.readlinkSync(path.join(r.keep, 'tree', 'node_modules', '.bin', 'pkg')), '../pkg/index.js', 'a link stays a link');
    assert.equal(typeof r.summary.modulesHow.seconds, 'number');
    assert.match(r.stdout, new RegExp(`^Modules: ${esc(fs.realpathSync(modules))}, cloned into the tree in \\d+(\\.\\d)? s; a build writing into node_modules changes only the clone$`, 'm'));
    assert.ok(!fs.existsSync(path.join(modules, '.cache')), 'the build\'s write did not reach the folder named');
    assert.ok(fs.existsSync(path.join(r.keep, 'tree', 'node_modules', '.cache', 'built')));
  }

  // Where cloning fails, the folder is linked and the summary says plainly
  // that a build writing into it changes it.
  const bin = path.join(outside, 'failing-cp');
  write(bin, 'cp', '#!/bin/sh\necho "cp: clonefile failed: Operation not supported" >&2\nexit 1\n');
  fs.chmodSync(path.join(bin, 'cp'), 0o755);
  if (process.platform !== 'win32') {
    const linked = replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', modules], { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
    assert.equal(linked.status, 0, linked.stderr);
    assert.equal(linked.seen.modulesLinked, true);
    assert.equal(linked.seen.modules, fs.realpathSync(modules));
    assert.equal(linked.summary.modulesHow.how, 'linked');
    assert.match(linked.stdout, new RegExp(`^Modules: ${esc(fs.realpathSync(modules))}, linked, not copied\\n  A build that writes into node_modules, such as node_modules/\\.cache, writes into that folder and changes it$`, 'm'));
    assert.doesNotMatch(linked.stdout + linked.stderr, /clonefile failed/, 'the attempt is silent');
    assert.match(linked.summary.modulesHow.cause, /^cp .* failed: cp: clonefile failed: Operation not supported$/);
  }
  const none = replay(['--guard', 'demo-1', '--at', 'HEAD']);
  assert.match(none.stdout, /^Modules: none$/m);
  assert.equal(none.summary.modulesHow, null);

  // A link to the project's own files deep inside a package: refused,
  // wherever it stands.
  const nested = path.join(outside, 'nested-modules');
  fs.mkdirSync(path.join(nested, 'pkg', 'node_modules', '@scope'), { recursive: true });
  fs.symlinkSync(path.join(project, 'src'), path.join(nested, 'pkg', 'node_modules', '@scope', 'store'));
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', nested]), /holds pkg\/node_modules\/@scope\/store, which leads back into the project/);
  // One into another node_modules of the project is an installed package.
  const installed = path.join(outside, 'installed-modules');
  fs.mkdirSync(path.join(project, 'node_modules', 'dep'), { recursive: true });
  fs.mkdirSync(path.join(installed, 'pkg', 'node_modules'), { recursive: true });
  fs.symlinkSync(path.join(project, 'node_modules', 'dep'), path.join(installed, 'pkg', 'node_modules', 'dep'));
  try {
    // Cloned, its link into another folder would lead out of the tree, so
    // a build could write through it: refused, naming it. Linked, it is
    // the warned fallback's one link out.
    const other = replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', installed]);
    if (['darwin', 'linux'].includes(process.platform) && other.status !== 0) {
      refused(other, /the tree holds a link that leads out of it: node_modules\/pkg\/node_modules\/dep -> .*project\/node_modules\/dep; a build could write through it/);
    } else assert.equal(other.summary.modulesHow.how, 'linked', other.stderr);
  } finally {
    fs.rmSync(path.join(project, 'node_modules'), { recursive: true });
  }

  // A link of the clone into the folder it was cloned from is pointed at
  // its counterpart in the clone, so a write through it stays there.
  const aliased = path.join(outside, 'aliased-modules');
  write(aliased, 'pkg/index.js', 'export {};\n');
  fs.symlinkSync(path.join(aliased, 'pkg'), path.join(aliased, 'alias'));
  const pointed = replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', aliased]);
  assert.equal(pointed.status, 0, pointed.stderr);
  if (pointed.summary.modulesHow.how === 'cloned') {
    const alias = path.join(pointed.keep, 'tree', 'node_modules', 'alias');
    assert.equal(fs.readlinkSync(alias), 'pkg');
    assert.equal(fs.realpathSync(alias), fs.realpathSync(path.join(pointed.keep, 'tree', 'node_modules', 'pkg')));
    assert.equal(pointed.summary.modulesHow.repointed, 1);
    assert.match(pointed.stdout, /, cloned into the tree in \d+(\.\d)? s; 1 link into it pointed at the clone; a build writing into node_modules changes only the clone$/m);
    assert.equal(fs.readlinkSync(path.join(aliased, 'alias')), path.join(aliased, 'pkg'), 'the folder named is not changed');
  }

  // A workspace's link to the project itself.
  const selfLinked = path.join(outside, 'self-linked');
  fs.mkdirSync(path.join(selfLinked, '@demo'), { recursive: true });
  fs.symlinkSync(project, path.join(selfLinked, '@demo', 'store'));
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--modules', selfLinked]),
    /holds @demo\/store, which leads back into the project: the past code would load today's; name a node_modules folder without it with --modules/);
});

test('what is laid from the working folder and differs from HEAD is reported as modified, untracked or ignored', () => {
  const draft = path.join(project, 'specs', 'draft.md');
  const ignored = path.join(project, 'specs', 'ignored.md');
  const exclude = path.join(project, '.git', 'info', 'exclude');
  const excluded = fs.existsSync(exclude) ? fs.readFileSync(exclude) : null;
  fs.writeFileSync(draft, 'draft\n');
  fs.writeFileSync(ignored, 'ignored\n');
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, 'specs/ignored.md\n');
  try {
    withFile('specs/packages/demo.md', 'today, edited\n', () => {
      const r = replay(['--guard', 'demo-1', '--at', 'HEAD']);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^Uncommitted in the working folder:\n  specs\/draft\.md \(untracked\)\n  specs\/ignored\.md \(ignored\)\n  specs\/packages\/demo\.md \(modified\)$/m);
      assert.deepEqual(r.summary.uncommitted, [
        { path: 'specs/draft.md', state: 'untracked' },
        { path: 'specs/ignored.md', state: 'ignored' },
        { path: 'specs/packages/demo.md', state: 'modified' },
      ]);
      assert.equal(r.seen.read['specs/packages/demo.md'], 'today, edited\n');
    });
  } finally {
    fs.rmSync(draft);
    fs.rmSync(ignored);
    if (excluded === null) fs.rmSync(exclude);
    else fs.writeFileSync(exclude, excluded);
  }
});

test('a Git that cannot tell what is ignored is told as unknown, not as nothing uncommitted', { skip: process.platform === 'win32' && 'a shell stand-in for git' }, () => {
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const bin = path.join(outside, 'failing-check');
  // The stand-in reads all the input the caller pipes to it before it fails, as a Git that refuses would; exiting unread makes the caller's write fail with EPIPE.
  write(bin, 'git', `#!/bin/sh\nfor a in "$@"; do [ "$a" = check-ignore ] && { cat >/dev/null; echo "fatal: check-ignore refused" >&2; exit 128; }; done\nexec "${real}" "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  const draft = path.join(project, 'specs', 'draft.md');
  fs.writeFileSync(draft, 'draft\n');
  try {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Uncommitted in the working folder: unknown — git check-ignore failed: fatal: check-ignore refused$/m);
    assert.equal(r.summary.uncommitted, 'unknown');
  } finally {
    fs.rmSync(draft);
  }
});

/** A stand-in for Git first on `PATH`, which hands each command to the
 * real one and lists it in `log`: an `old` one, as Git before 2.45, knows
 * neither `--no-lazy-fetch` nor the variable that says the same, and any
 * other knows the option, whatever the real Git. */
function standInGit(old) {
  const bin = fs.mkdtempSync(path.join(outside, 'git-'));
  const log = path.join(bin, 'log');
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const refuses = 'unset GIT_NO_LAZY_FETCH\n[ "$1" = --no-lazy-fetch ] && { echo "unknown option: --no-lazy-fetch" >&2; exit 129; }';
  write(bin, 'git', `#!/bin/sh\necho "$*" >> "${log}"\n${old ? refuses : '[ "$1" = --no-lazy-fetch ] && shift'}\nexec "${real}" "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  return { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` }, log };
}

test('a Git that knows --no-lazy-fetch is given it with every command, and one that does not replays an ordinary repository without it', { skip: process.platform === 'win32' && 'a shell stand-in for git' }, () => {
  for (const old of [false, true]) {
    const { env, log } = standInGit(old);
    const r = replay(['--guard', 'demo-1', '--at', DEFECT], { env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.summary.result, 'Violated on the code');
    // The stand-in for spex asks Git for the tree's repository itself.
    const commands = fs.readFileSync(log, 'utf8').trimEnd().split('\n').filter((command) => command !== 'rev-parse --show-toplevel');
    assert.equal(commands.filter((command) => command.startsWith('--no-lazy-fetch ')).length, old ? 1 : commands.length, commands.join('\n'));
  }
});

test('a partial clone is refused with a Git that does not know --no-lazy-fetch, naming the version needed and fetching nothing', { skip: process.platform === 'win32' && 'a shell stand-in for git' }, () => {
  const TOO_OLD = /^replay: this Git is too old for a partial clone, .*: use Git 2\.45 or later$/m;
  const origin = path.join(outside, 'origin.git');
  const clone = path.join(outside, 'partial-clone');
  gitIn(outside, 'clone', '-q', '--bare', project, origin);
  gitIn(origin, 'config', 'uploadpack.allowFilter', 'true');
  gitIn(outside, 'clone', '-q', '--filter=blob:none', pathToFileURL(origin).href, clone);
  const missing = () => gitIn(clone, 'rev-list', '--objects', '--missing=print', 'HEAD').split('\n').filter((line) => line.startsWith('?'));
  const before = missing();
  assert.ok(before.includes(`?${git('rev-parse', `${DEFECT}:src/store.js`)}`), before.join('\n'));
  const { env } = standInGit(true);
  refused(replay(['--guard', 'demo-1', '--at', DEFECT], { cwd: clone, env }), TOO_OLD);
  assert.deepEqual(missing(), before);

  // Each setting by which Git may fetch, on a repository that lacks nothing.
  const whole = path.join(outside, 'whole-clone');
  gitIn(outside, 'clone', '-q', pathToFileURL(origin).href, whole);
  const included = path.join(outside, 'partial.gitconfig');
  fs.writeFileSync(included, '[remote "up"]\n\tpromisor = true\n');
  const empty = path.join(outside, 'empty.gitconfig');
  fs.writeFileSync(empty, '');
  const run = (more) => replay(['--guard', 'demo-1', '--at', DEFECT], { cwd: whole, env: { ...env, ...more } });
  assert.equal(run({}).status, 0);
  for (const [name, value] of [
    ['extensions.partialClone', 'origin'],
    ['remote.origin.promisor', 'true'],
    ['remote.origin.partialCloneFilter', 'blob:none'],
    ['include.path', included],
  ]) {
    gitIn(whole, 'config', name, value);
    // GIT_CONFIG names a file `git config` alone would read in place of Git's own.
    refused(run({ GIT_CONFIG: empty }), TOO_OLD);
    gitIn(whole, 'config', '--unset', name);
  }
  assert.equal(run({}).status, 0);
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
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--absent', 'src/store.js']), /src\/store\.js: is code the rule depends on/);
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

test('a path is code by where it leads in the tree: a file laid through a link to the code is refused', () => {
  // In this commit src is a link to lib: lib/store.js is the code.
  const viaLib = path.join(outside, 'via-lib');
  write(viaLib, 'lib/store.js', 'export const put = () => [];\n');
  refused(replay(['--guard', 'demo-1', '--at', LINKED_SRC, '--with', viaLib]), /lib\/store\.js: is code the rule depends on/);
  // A link that leads to the code is not removed by a --carry or a
  // --with laid over it, before anything is laid.
  const carried = replay(['--guard', 'demo-1', '--at', LINKED_SRC, '--carry', 'src']);
  refused(carried, /src: is a link on the way from src\/store\.js to the code it leads to, lib\/store\.js/);
  assert.deepEqual(fs.readlinkSync(path.join(carried.keep, 'tree', 'src')), 'lib', 'nothing was removed');
  const overSrc = path.join(outside, 'over-src');
  write(overSrc, 'src/other.js', 'export {};\n');
  refused(replay(['--guard', 'demo-1', '--at', LINKED_SRC, '--with', overSrc]), /src: is a link on the way from src\/store\.js to the code it leads to, lib\/store\.js/);
  const r = replay(['--guard', 'demo-1', '--at', LINKED_SRC]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.seen.kinds.src, { link: 'lib' });
});

test('--with may replace guard.yaml or binding.yaml only with --redeclare, and the lists are then read from the replacing file', () => {
  const redeclared = path.join(outside, 'redeclared');
  write(redeclared, BINDING_FILE, BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src/parts]\n'));
  write(redeclared, 'src/store.js', 'export const put = (kept, v) => [...kept, v]; // adapted\n');
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', redeclared]),
    /--with: replaces guards\/bindings\/demo\/binding\.yaml, which makes the model check and the proofs run again: give --redeclare/);
  // A replacing declaration that narrows the code does not free the
  // code of today's: src/store.js stays protected.
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', redeclared, '--redeclare']), /src\/store\.js: is code the rule depends on/);
  const narrowed = path.join(outside, 'redeclared-narrowed');
  write(narrowed, BINDING_FILE, BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src/parts]\n'));
  const r = replay(['--guard', 'demo-1', '--at', DEFECT, '--with', narrowed, '--redeclare']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.seen.read['src/store.js'], /DEFECT/, 'the defective code stays');
  assert.equal(r.summary.redeclared, true);
  assert.match(r.stdout, /^Declaration: replaced by --with, so the model check and the proofs run again$/m);

  // By the replacing declaration too.
  const strict = path.join(outside, 'redeclared-strict');
  write(strict, BINDING_FILE, BINDING_YAML.replace('probes:', 'probes:\n  - test/other.mjs'));
  write(strict, 'test/other.mjs', 'export const other = 1;\n');
  write(strict, 'src/store.js', 'export const put = () => [];\n');
  refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', strict, '--redeclare']), /src\/store\.js: is code the rule depends on/);

  const other = path.join(outside, 'other-guard');
  write(other, GUARD_FILE, 'format: 1\nbinding: elsewhere\n');
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', other]), /--with: replaces guards\/demo-1\/guard\.yaml/);
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', other, '--redeclare']), /guard\.yaml names another binding than today's demo/);
});

test('a link among what is laid is laid as what it leads to and reported where that is inside the folder it is taken from, and refused where it leads outside or nowhere', () => {
  // A spec that is a link to another spec of the project.
  const linkedSpec = path.join(project, 'specs', 'linked.md');
  fs.symlinkSync(path.join('packages', 'demo.md'), linkedSpec);
  try {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['specs/linked.md'], 'today\n');
    assert.deepEqual(r.summary.linksFollowed, ['specs/linked.md']);
    assert.match(r.stdout, /^Links laid as what they lead to:\n  specs\/linked\.md$/m);
  } finally {
    fs.rmSync(linkedSpec);
  }
  // A probe that leads out of the project, as Spex refuses it.
  const outsideProbe = path.join(outside, 'outside-probe.mjs');
  fs.writeFileSync(outsideProbe, 'export const probe = 9;\n');
  withFile('test/probe.mjs', null, () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), /the working folder: test\/probe\.mjs leads out of the working folder through a link; it is not followed/);
  }, outsideProbe);
  withFile('test/probe.mjs', null, () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), /the working folder: test\/probe\.mjs is a link that leads nowhere/);
  }, path.join(outside, 'no-such-probe.mjs'));
  // A file of --with that leads out of --with.
  const leaking = path.join(outside, 'leaking');
  fs.mkdirSync(path.join(leaking, 'test'), { recursive: true });
  fs.symlinkSync(outsideProbe, path.join(leaking, 'test', 'adapter.mjs'));
  refused(replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', leaking]), /--with: test\/adapter\.mjs leads out of --with through a link/);
});

test('binding.yaml\'s lists are read in the forms the script knows, and any other form of them is refused naming the key', () => {
  // A one-line list between brackets, quoted entries among them.
  const flow = BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: ["src/store.js", \'src/parts\'] # the store\n');
  withFile(BINDING_FILE, flow, () => {
    refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', OVER_CODE]), /src\/store\.js: is code the rule depends on/);
  });
  const forms = [
    [BINDING_YAML.replace(/^code:/m, '"code":'), /binding\.yaml: '"code":' is not a top-level key this script can read/],
    [BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src/store.js,\n  src/parts]\n'), /binding\.yaml: code: a list or mapping between brackets over several lines/],
    [BINDING_YAML.replace(/^code:\n/m, 'code: &code\n'), /binding\.yaml: code: '&code' is not a list/],
    [BINDING_YAML.replace(/^apart: .*$/m, 'apart: [*tests]'), /binding\.yaml: apart: '\*tests' is not a path/],
    [BINDING_YAML.replace(/^ {2}- test\/probe\.mjs$/m, '  - test/\n    probe.mjs'), /binding\.yaml: probes: 'probe\.mjs' is not an entry/],
    [BINDING_YAML.replace(/^files:/m, "'files':"), /binding\.yaml: ''files':' is not a top-level key this script can read/],
    [BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code: [src\\store.js]\n'), /binding\.yaml: code: not a path inside the project, written with '\/': src\\store\.js/],
    [BINDING_YAML.replace(/^/gm, '  '), /binding\.yaml: the top-level keys are indented/],
    ['--- {format: 1, events: {put: {}}, files: [src]}\n', /binding\.yaml: the document is written in a form this script cannot read/],
    [`${BINDING_YAML}---\nfiles: [src]\n`, /binding\.yaml: the document is written in a form this script cannot read/],
    [BINDING_YAML.replace(/^sinks: .*$/m, 'sinks: "put(\n  files: [x]"'), /binding\.yaml: sinks: a quoted value over several lines/],
    [BINDING_YAML.replace(/^events:/m, '? events'), /binding\.yaml: '\? events' is not a top-level key/],
  ];
  for (const [text, message] of forms) {
    withFile(BINDING_FILE, text, () => refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), message));
  }
  // A byte order mark and a document start are read.
  withFile(BINDING_FILE, `\uFEFF---\n${BINDING_YAML}`, () => {
    refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--with', OVER_CODE]), /src\/store\.js: is code the rule depends on/);
  });
});

test('a write is never made through a link that leads out of the tree, and the finished tree holds no link out of it, to something or to nothing', () => {
  // The past tree's test folder is a link out of it: the probe laid there
  // would land outside.
  const linked = replay(['--guard', 'demo-1', '--at', LINKED]);
  refused(linked, /test\/probe\.mjs: a folder of it in the tree leads out of the tree through a link; nothing is written there/);
  assert.deepEqual(fs.readdirSync(LINK_TARGET), [], 'nothing is written where the link leads');

  // The past tree's apart test is a link to nothing outside the tree: no
  // placeholder is written through it, and a write through it would make
  // a file outside, so the finished tree is refused, naming it.
  const dangling = replay(['--guard', 'demo-1', '--at', DANGLING]);
  refused(dangling, /the tree holds a link that leads out of it: test\/apart\.test\.mjs -> .*nowhere\/apart\.mjs; a build could write through it/);
  assert.ok(!fs.existsSync(path.join(outside, 'nowhere')), 'nothing is made where the link leads');

  // A folder link the commit tracks, as src/node_modules leading out.
  const out = replay(['--guard', 'demo-1', '--at', OUTLINK]);
  refused(out, /the tree holds a link that leads out of it: src\/node_modules -> .*link-target; a build could write through it/);
  assert.deepEqual(fs.readdirSync(LINK_TARGET), []);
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

  // Named in other letter case, where the file system ignores it: the
  // same folder by the file system's identity.
  const shouted = path.join(tmp, 'PROJECT');
  if (fs.existsSync(shouted)) {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD'], { keep: path.join(shouted, 'new', 'keep') }), /--keep: name a folder outside the project/);
    assert.ok(!fs.existsSync(path.join(project, 'new')));
  }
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
    [['--guard', 'demo-1', '--at', 'HEAD', '--absent=--json'], /--absent needs a value/],
    [['--guard', 'demo-1', '--at=-HEAD'], /--at needs a value/],
    [['--guard', 'demo-1', '--at', 'HEAD', '--json=yes'], /--json takes no value/],
    [['--guard', 'demo-1'], /--at is required/],
  ];
  for (const [args, message] of cases) refused(replay(args), message);
  // A binding's name in guard.yaml that is not one path component.
  withFile(GUARD_FILE, 'format: 1\nbinding: ../demo\n', () => {
    refused(replay(['--guard', 'demo-1', '--at', 'HEAD']), /guard\.yaml: '\.\.\/demo' cannot be a binding's name/);
  });
});

test('the specs, guard, binding and probes laid by themselves leave a file of the code as the commit had it, and report it', () => {
  // The binding's code reads a spec.
  const reading = BINDING_YAML.replace(/^files:\n/m, 'files:\n  - specs/packages/demo.md\n').replace(/^code:\n/m, 'code:\n  - specs/packages/demo.md\n');
  withFile(BINDING_FILE, reading, () => {
    const r = replay(['--guard', 'demo-1', '--at', DEFECT]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['specs/packages/demo.md'], 'then\n', 'the commit\'s spec, which its code reads');
    assert.ok(!r.seen.files.includes('specs/old.md'), 'the rest of the commit\'s specs is replaced');
    assert.match(r.stdout, /^Kept as the commit had it, the code the specs, guard, binding or probes laid over:\n  specs\/packages\/demo\.md$/m);
    assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/packages/demo.md']);
    // A --carry of it is refused all the same.
    refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--carry', 'specs/packages/demo.md']), /specs\/packages\/demo\.md: is code the rule depends on/);
  });
});

test('a --fault patch taken from the working folder is reported as it stands against HEAD', () => {
  const patch = path.join(project, 'notes', 'z.patch');
  write(project, 'notes/z.patch', '--- a/src/store.js\n+++ b/src/store.js\n');
  try {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--fault', patch]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Uncommitted in the working folder:\n  notes\/z\.patch \(untracked\)$/m);
  } finally {
    fs.rmSync(path.join(project, 'notes'), { recursive: true });
  }
});

test('where a command of the binding or the tests failed, they are rerun for their output, kept under rerun/ and told in the summary', () => {
  const failing = path.join(outside, 'failing');
  write(failing, 'test/build.mjs', 'for (let i = 1; i <= 30; i += 1) console.log(`line ${i}`);\nconsole.error("src/x.ts(1,8): error TS2307: Cannot find module \'./gone.js\'");\nprocess.exit(2);\n');
  write(failing, 'test/bad.test.mjs', "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fine', () => {});\ntest('keeps every value', () => { assert.equal(1, 2, 'the store lost a value'); });\n");
  write(failing, 'test/ok.mjs', 'process.exit(0);\n');
  const commands = BINDING_YAML.replace(/^tests: .*$/m, 'commands:\n  # the build\n  - [node, test/build.mjs]\ntests: [node, --test, test/bad.test.mjs]');
  withFile(BINDING_FILE, commands, () => {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], { env: { STANDIN_MODE: 'failing' } });
    assert.equal(r.status, 0, r.stderr);
    const output = path.join(r.keep, 'rerun', 'command-1.txt');
    assert.match(fs.readFileSync(output, 'utf8'), /^line 1\n[\s\S]*error TS2307/);
    assert.match(r.stdout, /^Failed: command 1 \(node test\/build\.mjs\) ended with status 2: boom\n  Rerun of the failing stage for its output, no part of the result, in .*rerun:\n  command 1 \(node test\/build\.mjs\): status 2; output in .*command-1\.txt\n(    .*\n){19}    src\/x\.ts\(1,8\): error TS2307: Cannot find module '\.\/gone\.js'$/m);
    assert.ok(!fs.existsSync(path.join(r.keep, 'rerun', 'tests.txt')), 'the tests are not run after a failing command');
  });
  const tests = BINDING_YAML.replace(/^tests: .*$/m, 'commands:\n  - [node, test/ok.mjs]\ntests: [node, --test, --test-reporter=tap, test/bad.test.mjs]');
  withFile(BINDING_FILE, tests, () => {
    // The test runner's own mark is left out, so the rerun's node --test
    // runs as a user's would.
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], { env: { STANDIN_MODE: 'tests-failing', NODE_TEST_CONTEXT: null } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Failed: the tests ended with status 1$/m);
    assert.match(r.stdout, /^  command 1 \(node test\/ok\.mjs\): status 0; output in /m);
    assert.match(r.stdout, /^  tests \(node --test --test-reporter=tap test\/bad\.test\.mjs\): status 1; output in .*tests\.txt\n    not ok 2 - keeps every value\n[\s\S]*the store lost a value/m);
    assert.deepEqual(r.summary.rerun.steps.map(({ what, ended }) => [what, ended]), [['command 1', 'status 0'], ['tests', 'status 1']]);
  });
  // Nothing is rerun where nothing failed.
  const fine = replay(['--guard', 'demo-1', '--at', 'HEAD']);
  assert.equal(fine.summary.rerun, null);
  assert.ok(!fs.existsSync(path.join(fine.keep, 'rerun')));
});

test('nothing laid replaces or removes a file a path of the code leads to, at any depth: --carry and --with are refused, the specs overlay keeps it', () => {
  // In this commit src/parts/policy.json leads to config/policy.json and
  // src/parts/spec.md into specs/: both targets are the code's files.
  write(project, 'config/policy.json', '{"today": true}\n');
  write(project, 'specs/policy.md', 'today policy\n');
  try {
    const carried = replay(['--guard', 'demo-1', '--at', POLICY, '--carry', 'config']);
    refused(carried, /config\/policy\.json: is code the rule depends on, the file src\/parts\/policy\.json leads to; a replay checks the past code as it was/);
    assert.equal(fs.readFileSync(path.join(carried.keep, 'tree', 'config', 'policy.json'), 'utf8'), '{"then": true}\n', 'nothing was replaced');
    const over = path.join(outside, 'over-policy');
    write(over, 'config/policy.json', '{"over": true}\n');
    refused(replay(['--guard', 'demo-1', '--at', POLICY, '--with', over]), /config\/policy\.json: is code the rule depends on, the file src\/parts\/policy\.json leads to/);
    const overSpec = path.join(outside, 'over-spec');
    write(overSpec, 'specs/policy.md', 'over\n');
    refused(replay(['--guard', 'demo-1', '--at', POLICY, '--with', overSpec]), /specs\/policy\.md: is code the rule depends on, the file src\/parts\/spec\.md leads to/);

    // Today's specs, laid by themselves, keep the spec the code reads as
    // the commit had it, and report it.
    const r = replay(['--guard', 'demo-1', '--at', POLICY]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['specs/policy.md'], 'then policy\n');
    assert.equal(r.seen.read['specs/packages/demo.md'], 'today\n', 'the rest of today\'s specs is laid');
    assert.equal(r.seen.read['config/policy.json'], '{"then": true}\n');
    assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/policy.md']);
  } finally {
    fs.rmSync(path.join(project, 'config'), { recursive: true });
    fs.rmSync(path.join(project, 'specs', 'policy.md'));
  }
});

test('the check record is told by the identity of its place, not by how a path names it: a linked record named in other letter case is not carried', () => {
  const target = path.join(project, 'notes', 'record.json');
  write(project, 'notes/record.json', RECORD_TEXT);
  const shouted = 'guards/demo-1/CHECKED.json';
  try {
    withFile(RECORD_FILE, null, () => {
      const spelled = replay(['--guard', 'demo-1', '--at', 'HEAD', '--carry', RECORD_FILE]);
      assert.equal(spelled.status, 0, spelled.stderr);
      assert.match(spelled.stdout, /^Check record: linked, not carried$/m);
      if (!fs.existsSync(path.join(project, ...shouted.split('/')))) return; // a file system that keeps letter case apart
      const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--carry', shouted]);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^Check record: linked, not carried$/m);
      assert.equal(r.seen.kinds[RECORD_FILE], null);
      assert.equal(r.seen.record, null);
      assert.match(r.stdout, /^Model check and proofs: checked here/m);
    }, path.relative(path.join(project, 'guards', 'demo-1'), target));
  } finally {
    fs.rmSync(path.join(project, 'notes'), { recursive: true });
  }
});

test('a forbidden case and --sequence find the sequence the report names for the case, a probe\'s named after its test, beside the module\'s, with its records recorded and handed told apart', () => {
  const r = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', 'a value is lost'], { env: { STANDIN_RECORDS: 'mixed' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^  "a value is lost": carried out, the report says: the code as it stands does this\n    kept sequence 3, "TestLose" \(4711\.jsonl, seq "3"\): forbidden at record 2 of 2; 1 of its 3 records not handed to TLC, not judged\n    kept sequence 2, the module, the forbidden case "a value is lost": forbidden at record 2 of 2$/m);
  const [lost] = r.summary.forbiddenCases;
  assert.deepEqual(lost.sequences.map(({ number, namedByReport }) => [number, namedByReport]), [[3, true], [2, false]]);
  assert.match(r.stdout, /^Sequence 3 of the code: "TestLose" \(4711\.jsonl, seq "3"\) \(not whole: place 3 is missing; 3 recorded, 2 handed to TLC; records 3, judged by translation a\)\n  1\. put value=a -> kept=\{a\}\n     matched\n  2\. put value=b -> kept=\{b\}\n     forbidden; the model gives kept=\{a, b\}\n  1 more record, not handed to TLC: not judged\n  forbidden at record 2 of 2; 1 of its 3 records not handed to TLC, not judged$/m);
  assert.match(r.stdout, /^Sequence 2 of the code: the module, the forbidden case "a value is lost" /m);
  const found = r.summary.sequences[0].found;
  assert.deepEqual(found.map(({ number, recorded, handed }) => [number, recorded, handed]), [[3, 3, 2], [2, 2, 2]]);
});

test('a verdict comes only from a run Spex took, by what the report says of the judging: the last run made where it halted, none where a listed run is missing, each completed run where another translation halted', () => {
  // One run, stopped at the time limit after printing a line.
  const r = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', '2'], { env: { STANDIN_RECORDS: 'timeout' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(r.keep, 'verify', 'demo-1', 'records', 'SpexRecords.user'), 'utf8'), /"forbidden"/, 'the partial run printed a forbidden line');
  const stopped = (folder) => `no verdict: the report says TLC was stopped or ran out of memory while it judged these records, and ${folder} is the last run Spex made, so the one stopped, which Spex discards whole`;
  assert.match(r.stdout, new RegExp(`^    kept sequence 2, the module, the forbidden case "a value is lost": ${stopped('records')}$`, 'm'));
  assert.match(r.stdout, new RegExp(`^  2\\. put value=b -> kept=\\{b\\}\\n     not judged\\n  ${stopped('records')}$`, 'm'));
  assert.doesNotMatch(r.stdout, /forbidden at record/);
  assert.equal(r.summary.sequences[0].found[0].completed, false);

  // The first run printed every answer and TLC's completion, then was
  // stopped, the second listed never made: the first is the one stopped,
  // whatever its files say.
  const late = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', '2', '--sequence', '3'], { env: { STANDIN_RECORDS: 'late' } });
  assert.equal(late.status, 0, late.stderr);
  const kept = path.join(late.keep, 'verify', 'demo-1');
  assert.match(fs.readFileSync(path.join(kept, 'records', 'SpexRecords.out'), 'utf8'), /STARTMSG 2193:/);
  assert.ok(!fs.existsSync(path.join(kept, 'records~2')));
  assert.match(late.stdout, new RegExp(`^    kept sequence 2, the module, the forbidden case "a value is lost": ${stopped('records')}$`, 'm'));
  assert.match(late.stdout, /^  no verdict: Spex made no run in records~2: its judging of these records ended before it$/m);
  assert.doesNotMatch(late.stdout, /forbidden at record/);

  // No halt said, yet a listed run is missing: Spex ended its judging
  // early and took no run.
  const unmade = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', '2'], { env: { STANDIN_RECORDS: 'unmade' } });
  assert.equal(unmade.status, 0, unmade.stderr);
  assert.match(unmade.stdout, /^    kept sequence 2, the module, the forbidden case "a value is lost": no verdict: Spex made no run in records~2, which it listed, though the report says no run was stopped: its judging of these records ended early, and it took no run's lines$/m);

  // The halt was another translation's: both runs of the first completed
  // and were taken.
  const other = replay(['--guard', 'demo-1', '--at', DEFECT, '--sequence', '2', '--sequence', '3'], { env: { STANDIN_RECORDS: 'other' } });
  assert.equal(other.status, 0, other.stderr);
  assert.match(other.stdout, /^    kept sequence 2, the module, the forbidden case "a value is lost": forbidden at record 2 of 2$/m);
  assert.match(other.stdout, /^Sequence 3 of the code: "TestMore" \(1\.jsonl, seq "1"\) \(whole; 2 recorded, 2 handed to TLC; records~2 1, judged by translation a\)\n(.*\n){4}  the model's effect at each of its 2 records$/m);
});

test('two defects in different sequences are told apart, by the summary and by --sequence, and a commit without a case\'s sequence says so', () => {
  const env = { STANDIN_CASES: 'two' };
  const verdicts = (r) => Object.fromEntries(r.summary.forbiddenCases.map(({ label, carriedOut, sequences }) => [label, [carriedOut, sequences.map(({ number, verdict }) => `${number}: ${verdict}`)]]));
  const loses = replay(['--guard', 'demo-1', '--at', TWO_LOSES, '--sequence', 'a value is lost', '--sequence', 'a value is doubled'], { env });
  assert.equal(loses.status, 0, loses.stderr);
  assert.deepEqual(verdicts(loses), {
    'a value is lost': [true, ['2: forbidden at record 2 of 2']],
    'a value is doubled': [false, ["3: the model's effect at each of its 2 records"]],
  });
  assert.match(loses.stdout, /^Sequence 2 of the code: the module, the forbidden case "a value is lost" .*\n(.*\n){3}     forbidden; the model gives kept=\{a, b\}\n  forbidden at record 2 of 2$/m);
  assert.match(loses.stdout, /^Sequence 3 of the code: the module, the forbidden case "a value is doubled" .*\n  1\. put value=a -> kept=\{a\}\n     matched\n  2\. put value=a -> kept=\{a\}\n     matched\n  the model's effect at each of its 2 records$/m);

  const doubles = replay(['--guard', 'demo-1', '--at', TWO_DOUBLES, '--sequence', 'a value is doubled'], { env });
  assert.equal(doubles.status, 0, doubles.stderr);
  assert.deepEqual(verdicts(doubles), {
    'a value is lost': [false, ["2: the model's effect at each of its 2 records"]],
    'a value is doubled': [true, ['3: forbidden at record 2 of 2']],
  });
  assert.match(doubles.stdout, /^  2\. put value=a -> kept=\{a, a\}\n     forbidden; the model gives kept=\{a\}\n  forbidden at record 2 of 2$/m);

  // The commit's module lacks the doubling sequence: the case has none,
  // and --sequence finds none.
  const none = replay(['--guard', 'demo-1', '--at', TWO_NOEVENT, '--sequence', 'a value is doubled'], { env });
  assert.equal(none.status, 0, none.stderr);
  assert.deepEqual(verdicts(none), { 'a value is lost': [true, ['2: forbidden at record 2 of 2']], 'a value is doubled': [false, []] });
  assert.match(none.stdout, /^  Not carried out, the report says: reproduced by no kept fault; the report names no kept sequence for it, and no sequence of a module is named after it:\n    "a value is doubled"$/m);
  assert.match(none.stdout, /^Sequence "a value is doubled": no kept sequence has this number or name, and the report names none for a case of this label$/m);
});

test('the forbidden cases not carried out of which nothing else is to be said stand in one list, after the others', () => {
  const env = { STANDIN_CASES: 'two' };
  const cases = (r) => r.stdout.slice(r.stdout.indexOf('Each forbidden case on this code:'), r.stdout.indexOf('\nModel check and proofs:')).split('\n');
  const clean = replay(['--guard', 'demo-1', '--at', MOVED], { env });
  assert.equal(clean.status, 0, clean.stderr);
  const heading = '  Not carried out, the report says: reproduced by no kept fault; the model\'s effect at every record:';
  assert.deepEqual(cases(clean), ['Each forbidden case on this code:', heading,
    '    "a value is lost": kept sequence 2', '    "a value is doubled": kept sequence 3']);
  const doubles = replay(['--guard', 'demo-1', '--at', TWO_DOUBLES], { env });
  assert.deepEqual(cases(doubles), ['Each forbidden case on this code:',
    '  "a value is doubled": carried out, the report says: the code as it stands does this',
    '    kept sequence 3, the module, the forbidden case "a value is doubled": forbidden at record 2 of 2',
    heading, '    "a value is lost": kept sequence 2'], 'the case that comes first in the guard is listed last');

  // A sequence with no verdict is no such case.
  const stopped = replay(['--guard', 'demo-1', '--at', MOVED], { env: { STANDIN_RECORDS: 'timeout' } });
  assert.match(stopped.stdout, /^  "a value is lost": not carried out, the report says: reproduced by no kept fault\n    kept sequence 2, .*: no verdict: /m);
});

test('a case not carried out whose sequence gave another effect the rule forbids is told so, with the record and that effect', () => {
  const env = { STANDIN_CASES: 'two' };
  const r = replay(['--guard', 'demo-1', '--at', TWO_SWAPS], { env });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^  "a value is doubled": not carried out, the report says: reproduced by no kept fault\n    kept sequence 3, the module, the forbidden case "a value is doubled": forbidden at record 2 of 2 for another effect, not this case's: put value=a -> kept=\{b\}$/m);
  const [lost, doubled] = r.summary.forbiddenCases;
  assert.equal(doubled.carriedOut, false);
  assert.deepEqual(doubled.sequences.map(({ verdict, anotherEffect }) => [verdict, anotherEffect]),
    [['forbidden at record 2 of 2', { record: 2, of: 2, call: 'put value=a', effect: 'kept={b}', model: 'kept={a}' }]]);
  assert.deepEqual(lost.sequences.map(({ anotherEffect }) => anotherEffect), [null]);

  // Where the case is carried out, its sequence gave the case's effect.
  const doubles = replay(['--guard', 'demo-1', '--at', TWO_DOUBLES], { env });
  assert.deepEqual(doubles.summary.forbiddenCases.map(({ sequences }) => sequences.map(({ anotherEffect }) => anotherEffect)), [[null], [null]]);

  // Where another translation judged a sequence otherwise, that may be why
  // the report does not count the case: no other effect is claimed.
  const parted = replay(['--guard', 'demo-1', '--at', TWO_SWAPS], { env: { ...env, STANDIN_PARTED: '1' } });
  assert.equal(parted.summary.forbiddenCases[1].sequences[0].anotherEffect, null);
  assert.match(parted.stdout, /^    kept sequence 3, the module, the forbidden case "a value is doubled": forbidden at record 2 of 2$/m);
});

test('the other forbidden sequences of the code follow the cases, ten at most as text and all in JSON, none that repeats a case\'s', () => {
  const heading = 'Other forbidden sequences of this code, none repeating a forbidden case\'s \\(judged by translation a\\):';
  const line = (step) => `  kept sequence ${step + 3}, the module, step ${step} of the model: forbidden at record 2 of 2: put value=v${step} -> kept=\\{\\}`;
  const lines = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => line(from + at)).join('\n');
  // Step 1 repeats the doubled case's sequence, and the last step gives
  // the model's effect: neither is among them.
  const few = replay(['--guard', 'demo-1', '--at', TWO_SWAPS], { env: { STANDIN_CASES: 'two', STANDIN_STEPS: '11' } });
  assert.equal(few.status, 0, few.stderr);
  assert.match(few.stdout, new RegExp(`\n    "a value is lost": kept sequence 2\n${heading}\n${lines(2, 11)}\nModel check`));
  assert.equal(few.summary.otherForbidden.length, 10);
  assert.deepEqual(few.summary.otherForbidden[0], {
    number: 5, name: 'the module, step 2 of the model', translation: 'a', record: 2, of: 2, call: 'put value=v2', effect: 'kept={}', model: 'kept={a}',
  });

  const many = replay(['--guard', 'demo-1', '--at', TWO_SWAPS], { env: { STANDIN_CASES: 'two', STANDIN_STEPS: '13' } });
  assert.match(many.stdout, new RegExp(`\n${heading}\n${lines(2, 11)}\n  and 2 more, which --json gives\nModel check`));
  assert.deepEqual(many.summary.otherForbidden.map(({ number }) => number), Array.from({ length: 12 }, (_, at) => at + 5));
  const again = readAgain(many.keep, ['--json']);
  assert.deepEqual(JSON.parse(again.stdout), many.summary);
  assert.equal(readAgain(many.keep).stdout, many.stdout);

  // A permitted case's sequence that repeats a forbidden case's is not
  // told twice, and a run Spex did not take tells of none.
  const defect = replay(['--guard', 'demo-1', '--at', DEFECT]);
  assert.deepEqual(defect.summary.otherForbidden, []);
  assert.doesNotMatch(defect.stdout, /^Other forbidden sequences/m);
  const late = replay(['--guard', 'demo-1', '--at', DEFECT], { env: { STANDIN_RECORDS: 'late' } });
  assert.deepEqual(late.summary.otherForbidden, []);
});

test('no overlay replaces a place on the chain a path of the code resolves through: each link and the file it reaches; options are refused before anything is laid, the automatic overlays keep it', () => {
  // Today's working folder holds each of those paths as plain files.
  for (const [file, text] of [['config/shared/policy', 'today\n'], ['defaults/policy', 'today\n'], ['data/policy', 'today\n'], ['specs/shared/policy', 'today spec\n']]) write(project, file, text);
  try {
    const chain = (r) => {
      const tree = path.join(r.keep, 'tree');
      return ['src/parts/policy', 'config/shared', 'defaults/policy', 'specs/shared'].map((link) => fs.readlinkSync(path.join(tree, link)))
        .concat(fs.readFileSync(path.join(tree, 'data', 'policy'), 'utf8'));
    };
    const asCommitted = ['../../config/shared/policy', '../defaults', '../data/policy', '../defaults', 'then\n'];
    for (const [args, message] of [
      [['--carry', 'config'], /config\/shared: is a link on the way from src\/parts\/policy to the code it leads to, data\/policy; a replay checks the past code as it was/],
      [['--carry', 'config/shared'], /config\/shared: is a link on the way from src\/parts\/policy/],
      [['--carry', 'defaults'], /defaults\/policy: is a link on the way from src\/parts\/policy to the code it leads to, data\/policy/],
      [['--carry', 'data/policy'], /data\/policy: is code the rule depends on, the file src\/parts\/policy leads to/],
      [['--absent', 'config/shared'], /config\/shared: is a link on the way from src\/parts\/policy/],
    ]) {
      const r = replay(['--guard', 'demo-1', '--at', CHAIN, ...args]);
      refused(r, message);
      assert.deepEqual(chain(r), asCommitted, `${args.join(' ')}: nothing on the chain was touched`);
      assert.ok(!fs.existsSync(path.join(r.keep, 'tree', 'specs', 'packages', 'demo.md')), 'nothing was laid before the refusal, today\'s specs among it');
    }
    // --with, through the folder link or at the file it reaches.
    for (const [file, message] of [['config/shared/policy', /config\/shared: is a link on the way/], ['data/policy', /data\/policy: is code the rule depends on/]]) {
      const over = path.join(outside, `over-chain-${hex(file).slice(0, 6)}`);
      write(over, file, 'over\n');
      refused(replay(['--guard', 'demo-1', '--at', CHAIN, '--with', over]), message);
    }
    // A chain a --map breaks is protected where it is broken: nothing laid
    // may mend it with today's file.
    refused(replay(['--guard', 'demo-1', '--at', CHAIN, '--map', 'data/policy=data/moved', '--carry', 'data/policy']),
      /data\/policy: is code the rule depends on, the file src\/parts\/policy leads to/);

    // Today's specs, laid by themselves, keep the folder link on the code's
    // chain as the commit had it, and report it; the rest is today's.
    const r = replay(['--guard', 'demo-1', '--at', CHAIN]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(chain(r), asCommitted);
    assert.equal(r.seen.read['specs/shared/policy'], 'then\n');
    assert.equal(r.seen.read['config/shared/policy'], 'then\n');
    assert.equal(r.seen.read['specs/packages/demo.md'], 'today\n');
    assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/shared']);
    assert.match(r.stdout, /^Kept as the commit had it, the code the specs, guard, binding or probes laid over:\n  specs\/shared$/m);
  } finally {
    for (const folder of ['config', 'defaults', 'data', 'specs/shared']) fs.rmSync(path.join(project, ...folder.split('/')), { recursive: true });
  }
});

test('the past code loads only from its tree: Node\'s module path, options and compile cache, npm\'s variables and user config, INIT_CWD and PATH entries inside the project are left out of the verifier\'s and the rerun\'s environment', () => {
  const inPath = path.join(project, 'node_modules', '.bin');
  const env = {
    NODE_PATH: path.join(project, 'src'), NODE_OPTIONS: '--no-warnings', NODE_COMPILE_CACHE: path.join(outside, 'compile-cache'),
    npm_config_node_options: '--require ./x.js', npm_package_name: 'demo', INIT_CWD: project,
    PATH: `${inPath}${path.delimiter}${process.env.PATH}`,
  };
  const left = ['INIT_CWD', 'NODE_COMPILE_CACHE', 'NODE_OPTIONS', 'NODE_PATH', 'npm_config_node_options', 'npm_package_name'];
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env });
  assert.equal(r.status, 0, r.stderr);
  const seen = r.seen.env;
  assert.deepEqual([seen.nodePath, seen.nodeOptions, seen.compileCache, seen.initCwd], [null, null, null, null]);
  assert.deepEqual(seen.npm, ['npm_config_cache', 'npm_config_logs_dir', 'npm_config_update_notifier', 'npm_config_userconfig']);
  assert.equal(seen.npmUserconfig, path.join(r.keep, 'npm', 'npmrc'));
  assert.equal(fs.readFileSync(seen.npmUserconfig, 'utf8'), '');
  assert.ok(!seen.PATH.split(path.delimiter).includes(inPath));
  assert.ok(seen.PATH.split(path.delimiter).length > 0);
  for (const name of left) assert.ok(r.summary.environmentLeftOut.includes(name), name);
  assert.deepEqual(r.summary.pathLeftOut, [inPath]);
  assert.match(r.stdout, /^Left out of the environment: .*NODE_OPTIONS, NODE_PATH/m);
  assert.match(r.stdout, /^Left out of PATH, inside the project:\n  .*node_modules\/\.bin$/m);

  // The rerun runs in the same environment.
  const failing = path.join(outside, 'env-rerun');
  write(failing, 'test/env.mjs', "import fs from 'node:fs';\nfs.writeFileSync('env.json', JSON.stringify({ path: process.env.NODE_PATH ?? null, options: process.env.NODE_OPTIONS ?? null, init: process.env.INIT_CWD ?? null }));\nprocess.exit(1);\n");
  withFile(BINDING_FILE, BINDING_YAML.replace(/^tests: .*$/m, 'commands:\n  - [node, test/env.mjs]\ntests: [node, --test]'), () => {
    const rerun = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], {
      env: { ...env, STANDIN_MODE: 'failing', STANDIN_FAILED: 'a failing binding: command 1 (node test/env.mjs) ended with status 1' },
    });
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(rerun.keep, 'rerun', 'copy', 'env.json'), 'utf8')), { path: null, options: null, init: null });
  });
});

test('the rerun runs only the failing stage, the commands without SPEX_RECORDS and the tests with the rerun\'s own, and says where it does not reproduce the failure or does not apply', () => {
  const failing = path.join(outside, 'stages');
  write(failing, 'test/ok.mjs', "import fs from 'node:fs';\nfs.writeFileSync('ok-ran.txt', String(process.env.SPEX_RECORDS ?? 'none'));\n");
  write(failing, 'test/build.mjs', "import fs from 'node:fs';\nfs.writeFileSync('build-ran.txt', String(process.env.SPEX_RECORDS ?? 'none'));\nconsole.error('boom');\nprocess.exit(2);\n");
  write(failing, 'test/after.mjs', "import fs from 'node:fs';\nfs.writeFileSync('after-ran.txt', 'x');\n");
  write(failing, 'test/env.test.mjs', "import fs from 'node:fs';\nimport { test } from 'node:test';\ntest('records', () => { fs.writeFileSync('tests-ran.txt', String(process.env.SPEX_RECORDS)); throw new Error('lost'); });\n");
  const outer = path.join(outside, 'outer-records');
  const binding = BINDING_YAML.replace(/^tests: .*$/m, 'commands:\n  - [node, test/ok.mjs]\n  - [node, test/build.mjs]\n  - [node, test/after.mjs]\ntests: [node, --test, test/env.test.mjs]');
  withFile(BINDING_FILE, binding, () => {
    // Command 2 failed: commands 1 and 2 rerun, command 3 and the tests not.
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], {
      env: { STANDIN_MODE: 'failing', STANDIN_FAILED: 'a failing binding: command 2 (node test/build.mjs) ended with status 2: boom', SPEX_RECORDS: outer },
    });
    assert.equal(r.status, 0, r.stderr);
    const copy = path.join(r.keep, 'rerun', 'copy');
    assert.deepEqual(r.summary.rerun.steps.map(({ what, ended }) => [what, ended]), [['command 1', 'status 0'], ['command 2', 'status 2']]);
    assert.equal(fs.readFileSync(path.join(copy, 'ok-ran.txt'), 'utf8'), 'none', 'a command runs without SPEX_RECORDS');
    assert.equal(fs.readFileSync(path.join(copy, 'build-ran.txt'), 'utf8'), 'none');
    assert.ok(!fs.existsSync(path.join(copy, 'after-ran.txt')), 'no command after the failing one');
    assert.ok(!fs.existsSync(path.join(copy, 'tests-ran.txt')), 'no tests after a failing command');
    assert.ok(!fs.existsSync(outer), 'nothing written where the outer SPEX_RECORDS names');
    assert.equal(r.summary.rerun.reproduced, true);
    assert.equal(r.summary.rerun.note, null);

    // The tests failed: every command, then the tests, with a records
    // folder of the rerun's own.
    const tests = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], {
      env: { STANDIN_MODE: 'failing', STANDIN_FAILED: 'the tests ended with status 1', SPEX_RECORDS: outer, NODE_TEST_CONTEXT: null },
    });
    assert.deepEqual(tests.summary.rerun.steps.map(({ what }) => what), ['command 1', 'command 2']);
    assert.match(tests.stdout, /^  The rerun failed elsewhere than the run did: at command 2, not tests, so its output is not the failing run's$/m);

    // Command 1 failed in the run, but not in the rerun.
    const unreproduced = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], {
      env: { STANDIN_MODE: 'failing', STANDIN_FAILED: 'a failing binding: command 1 (node test/ok.mjs) ended with status 1' },
    });
    assert.deepEqual(unreproduced.summary.rerun.steps.map(({ what, ended }) => [what, ended]), [['command 1', 'status 0']]);
    assert.equal(unreproduced.summary.rerun.reproduced, false);
    assert.match(unreproduced.stdout, /^  The rerun does not reproduce the failure: command 1 passed this time, so the output above is not the failing run's$/m);

    // Failures a rerun cannot show: nothing is rerun, and the summary
    // says why.
    for (const [failed, why] of [
      ['the test command (node --test test/env.test.mjs) could not start: spawn ENOENT', /the rerun does not apply: the test command could not start/],
      ['the tests were ended before they finished: killed', /the rerun does not apply: the tests were ended by a signal/],
      ['a timeout: the tests were not done after 300 seconds', /the rerun does not apply: the tests were stopped at the time limit/],
      ['a timeout: not done after 300 seconds', /the rerun does not apply: a command, the module or the tests were stopped at the time limit/],
      ['a failing binding: command 2 (node test/build.mjs) could not start: spawn ENOENT', /the rerun does not apply: the command could not start/],
      ['a failing binding: command 2 (node test/build.mjs) ended early', /the rerun does not apply: the command ended early, by a signal, which a rerun would not repeat/],
    ]) {
      const none = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], { env: { STANDIN_MODE: 'failing', STANDIN_FAILED: failed } });
      assert.equal(none.status, 0, none.stderr);
      assert.match(none.stdout, new RegExp(`^Failed: ${failed.replace(/^a failing binding: /, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n  ${why.source}`, 'm'));
      assert.ok(!fs.existsSync(path.join(none.keep, 'rerun')), failed);
    }
  });
});

test('nothing is laid at or under a place the code\'s chain lacks, a folder as well as a file: the automatic overlays skip it and report it, options are refused before anything is laid', () => {
  // Today's working folder holds the folder the moved link leads to.
  write(project, 'specs/schemas/default.json', 'today\n');
  const map = ['--map', 'pkg/src=src'];
  const lacking = /specs\/schemas: is code the rule depends on, the file src\/parts\/schemas leads to; a replay checks the past code as it was/;
  try {
    const r = replay(['--guard', 'demo-1', '--at', MAPPED, ...map]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['src/parts/schemas/default.json'], null, 'the code reads no schema of today');
    assert.equal(r.seen.read['specs/schemas/default.json'], null);
    assert.ok(!fs.existsSync(path.join(r.keep, 'tree', 'specs', 'schemas')), 'the folder the tree lacks is not made, even empty');
    assert.equal(r.seen.read['specs/packages/demo.md'], 'today\n', 'the rest of today\'s specs is laid');
    assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/schemas']);
    assert.deepEqual(r.summary.addedUnderCode, []);

    // Options: a file under it, an empty folder at it, a deeper folder,
    // --carry and --absent, each refused before anything is laid.
    const overs = [['file', 'specs/schemas/default.json'], ['deep', 'specs/schemas/deep/default.json']].map(([name, file]) => {
      const over = path.join(outside, `over-lacking-${name}`);
      write(over, file, 'over\n');
      return over;
    });
    const empty = path.join(outside, 'over-lacking-empty');
    fs.mkdirSync(path.join(empty, 'specs', 'schemas'), { recursive: true });
    for (const args of [...[...overs, empty].map((over) => ['--with', over]), ['--carry', 'specs/schemas'], ['--carry', 'specs/schemas/default.json'], ['--absent', 'specs/schemas/x.json']]) {
      const refusedRun = replay(['--guard', 'demo-1', '--at', MAPPED, ...map, ...args]);
      refused(refusedRun, lacking);
      const tree = path.join(refusedRun.keep, 'tree');
      assert.ok(!fs.existsSync(path.join(tree, 'specs', 'schemas')), `${args.join(' ')}: nothing made there`);
      assert.equal(fs.readFileSync(path.join(tree, 'specs', 'packages', 'demo.md'), 'utf8'), 'then\n', `${args.join(' ')}: nothing laid before the refusal`);
    }
  } finally {
    fs.rmSync(path.join(project, 'specs', 'schemas'), { recursive: true });
  }
});

test('no variable that is or lists a path inside the project reaches the verifier or the rerun: PWD names each child\'s own working folder, OLDPWD is left out, and each is reported', () => {
  const env = {
    PWD: project, OLDPWD: path.join(project, 'src'),
    STANDIN_DIR: path.join(project, 'src'),
    STANDIN_LIST: `${path.join(outside, 'nowhere')}${path.delimiter}${path.join(project, 'lib')}`,
    STANDIN_URL: `file://${path.join(project, 'src')}`,
    STANDIN_ELSEWHERE: outside,
  };
  const r = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.seen.env.named, {
    PWD: path.join(r.keep, 'tree'), OLDPWD: null, STANDIN_DIR: null, STANDIN_LIST: null, STANDIN_URL: null, STANDIN_ELSEWHERE: outside,
    STANDIN_SPACED_DIR: null, STANDIN_SPACED_LIST: null, STANDIN_SPACED_URL: null, STANDIN_LOCALHOST_URL: null, STANDIN_HOST_URL: null, STANDIN_SPACED_ELSEWHERE: null,
  });
  for (const name of ['OLDPWD', 'PWD', 'STANDIN_DIR', 'STANDIN_LIST', 'STANDIN_URL']) assert.ok(r.summary.environmentLeftOut.includes(name), name);
  assert.ok(!r.summary.environmentLeftOut.includes('STANDIN_ELSEWHERE'));
  assert.match(r.stdout, /^Left out of the environment: .*OLDPWD, PWD, STANDIN_DIR, STANDIN_LIST, STANDIN_URL/m);

  // A path spelled with a space and a letter outside ASCII, through a
  // link into the project, as a path, in a list and as a file URL with
  // its escapes, with localhost or another word as its host.
  const spaced = path.join(outside, 'My Dir é');
  fs.symlinkSync(project, spaced);
  try {
    const inProject = path.join(spaced, 'dev db.sqlite');
    const url = pathToFileURL(inProject).href;
    assert.match(url, /My%20Dir%20%C3%A9/);
    const elsewhere = path.join(outside, 'Elsewhere é');
    const spacedEnv = {
      STANDIN_SPACED_DIR: inProject,
      STANDIN_SPACED_LIST: `${path.join(outside, 'nowhere')}${path.delimiter}${path.join(spaced, 'src')}`,
      STANDIN_SPACED_URL: url,
      STANDIN_LOCALHOST_URL: url.replace('file://', 'file://localhost'),
      STANDIN_HOST_URL: url.replace('file:///', 'file://'),
      STANDIN_SPACED_ELSEWHERE: pathToFileURL(elsewhere).href,
    };
    const escaped = replay(['--guard', 'demo-1', '--at', 'HEAD'], { env: spacedEnv });
    assert.equal(escaped.status, 0, escaped.stderr);
    for (const name of Object.keys(spacedEnv).filter((one) => one !== 'STANDIN_SPACED_ELSEWHERE')) {
      assert.equal(escaped.seen.env.named[name], null, name);
      assert.ok(escaped.summary.environmentLeftOut.includes(name), name);
    }
    assert.equal(escaped.seen.env.named.STANDIN_SPACED_ELSEWHERE, spacedEnv.STANDIN_SPACED_ELSEWHERE);
  } finally {
    fs.rmSync(spaced);
  }

  // The rerun's PWD is its copy.
  const failing = path.join(outside, 'pwd-rerun');
  write(failing, 'test/env.mjs', "import fs from 'node:fs';\nfs.writeFileSync('env.json', JSON.stringify(Object.fromEntries(['PWD', 'OLDPWD', 'STANDIN_DIR'].map((n) => [n, process.env[n] ?? null]))));\nprocess.exit(1);\n");
  withFile(BINDING_FILE, BINDING_YAML.replace(/^tests: .*$/m, 'commands:\n  - [node, test/env.mjs]\ntests: [node, --test]'), () => {
    const rerun = replay(['--guard', 'demo-1', '--at', 'HEAD', '--with', failing], {
      env: { ...env, STANDIN_MODE: 'failing', STANDIN_FAILED: 'a failing binding: command 1 (node test/env.mjs) ended with status 1' },
    });
    assert.equal(rerun.status, 0, rerun.stderr);
    const copy = path.join(rerun.keep, 'rerun', 'copy');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(copy, 'env.json'), 'utf8')), { PWD: copy, OLDPWD: null, STANDIN_DIR: null });
  });
});

test('everything read from the working folder and every place a link from it leads, hop by hop, is told against HEAD, a deleted file among them, and the places outside the roots are listed', () => {
  // A probe redirected by a link to another committed file: a type change,
  // the file it leads to read through it.
  withFile('test/probe.mjs', null, () => {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['test/probe.mjs'], 'export const helper = 1;\n', 'the redirected probe was laid');
    assert.deepEqual(r.summary.uncommitted, [{ path: 'test/probe.mjs', state: 'type changed' }]);
    assert.deepEqual(r.summary.alsoReadThroughLinks, ['test/helper.mjs']);
    assert.match(r.stdout, /^Uncommitted in the working folder:\n  test\/probe\.mjs \(type changed\)$/m);
    assert.match(r.stdout, /^Also read through links, outside the specs, the guard's and the binding's folders, the probes and what was carried:\n  test\/helper\.mjs$/m);
  }, 'helper.mjs');

  // A --carry through an uncommitted folder link.
  const alias = path.join(project, 'alias');
  fs.symlinkSync('test', alias);
  try {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--carry', 'alias/helper.mjs']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.summary.uncommitted, [{ path: 'alias', state: 'untracked' }]);
    assert.deepEqual(r.summary.alsoReadThroughLinks, ['alias', 'test/helper.mjs']);
  } finally {
    fs.rmSync(alias);
  }

  // Committed: a probe that is a link through the folder link
  // shared/current, the binding's module, a spec, and a spec folder link
  // to docs/. Then, uncommitted: shared/current redirected to another
  // committed folder, the module and the spec deleted, a file added under
  // docs/, a guard file changed into a link.
  const base = git('rev-parse', 'HEAD');
  const probe = path.join(project, 'test', 'probe.mjs');
  const probeText = fs.readFileSync(probe);
  write(project, 'shared/v1/probe.mjs', 'export const probe = "v1";\n');
  write(project, 'shared/v2/probe.mjs', 'export const probe = "v2";\n');
  fs.symlinkSync('v1', path.join(project, 'shared', 'current'));
  fs.rmSync(probe);
  fs.symlinkSync('../shared/current/probe.mjs', probe);
  write(project, 'guards/bindings/demo/binding.mjs', 'export default {};\n');
  write(project, 'specs/extra.md', 'extra\n');
  write(project, 'docs/a.md', 'a\n');
  fs.symlinkSync('../docs', path.join(project, 'specs', 'linked'));
  write(project, 'guards/demo-1/notes.md', 'notes\n');
  commit('test: Reach the probe through a folder link');
  try {
    fs.rmSync(path.join(project, 'shared', 'current'));
    fs.symlinkSync('v2', path.join(project, 'shared', 'current'));
    fs.rmSync(path.join(project, 'guards', 'bindings', 'demo', 'binding.mjs'));
    fs.rmSync(path.join(project, 'specs', 'extra.md'));
    write(project, 'docs/new.md', 'new\n');
    fs.rmSync(path.join(project, 'guards', 'demo-1', 'notes.md'));
    fs.symlinkSync('guard.yaml', path.join(project, 'guards', 'demo-1', 'notes.md'));
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['test/probe.mjs'], 'export const probe = "v2";\n', 'the redirected probe was laid');
    assert.deepEqual(r.summary.uncommitted, [
      { path: 'docs/new.md', state: 'untracked' },
      { path: 'guards/bindings/demo/binding.mjs', state: 'deleted' },
      { path: 'guards/demo-1/notes.md', state: 'type changed' },
      { path: 'shared/current', state: 'modified' },
      { path: 'specs/extra.md', state: 'deleted' },
    ]);
    assert.deepEqual(r.summary.alsoReadThroughLinks, ['docs', 'shared/current', 'shared/v2/probe.mjs']);

    // As committed, nothing is uncommitted, and the places links lead
    // are still listed for the ledger.
    fs.rmSync(path.join(project, 'shared', 'current'));
    fs.symlinkSync('v1', path.join(project, 'shared', 'current'));
    write(project, 'guards/bindings/demo/binding.mjs', 'export default {};\n');
    write(project, 'specs/extra.md', 'extra\n');
    fs.rmSync(path.join(project, 'docs', 'new.md'));
    fs.rmSync(path.join(project, 'guards', 'demo-1', 'notes.md'));
    write(project, 'guards/demo-1/notes.md', 'notes\n');
    const clean = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(clean.status, 0, clean.stderr);
    assert.deepEqual(clean.summary.uncommitted, []);
    assert.deepEqual(clean.summary.alsoReadThroughLinks, ['docs', 'shared/current', 'shared/v1/probe.mjs']);
    assert.doesNotMatch(clean.stdout, /^Uncommitted in the working folder/m);
  } finally {
    git('reset', '-q', '--mixed', base);
    for (const one of ['shared', 'docs', 'guards/bindings/demo/binding.mjs', 'specs/extra.md', 'specs/linked', 'guards/demo-1/notes.md']) {
      fs.rmSync(path.join(project, ...one.split('/')), { recursive: true, force: true });
    }
    fs.rmSync(probe, { force: true });
    fs.writeFileSync(probe, probeText);
  }
  assert.equal(git('status', '--porcelain'), '', 'the fixture is as it was');
});

test('a folder of the code, reached through a link, is the code\'s: today\'s specs add nothing there and it is reported; a --carry or --with may add there and is reported as added under code', () => {
  write(project, 'specs/schemas/legacy.json', 'today legacy\n');
  write(project, 'specs/schemas/default.json', 'today\n');
  write(project, 'specs/schemas/extra.json', 'extra\n');
  try {
    const r = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.seen.read['src/parts/schemas/default.json'], null, 'the code reads no schema of today');
    assert.equal(r.seen.read['src/parts/schemas/legacy.json'], 'then\n');
    assert.equal(r.seen.read['specs/packages/demo.md'], 'today\n', 'the rest of today\'s specs is laid');
    assert.deepEqual(fs.readdirSync(path.join(r.keep, 'tree', 'specs', 'schemas')), ['legacy.json']);
    assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/schemas', 'specs/schemas/legacy.json']);
    assert.deepEqual(r.summary.addedUnderCode, []);

    // A --carry and a --with that add there are let in and reported.
    const over = path.join(outside, 'over-linked-folder');
    write(over, 'specs/schemas/new.json', 'over\n');
    const added = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--carry', 'specs/schemas/extra.json', '--with', over]);
    assert.equal(added.status, 0, added.stderr);
    assert.equal(added.seen.read['src/parts/schemas/extra.json'], 'extra\n');
    assert.equal(added.seen.read['src/parts/schemas/new.json'], 'over\n');
    assert.deepEqual(added.summary.addedUnderCode, ['specs/schemas/extra.json', 'specs/schemas/new.json']);
    assert.match(added.stdout, /^Added under code:\n  specs\/schemas\/extra\.json\n  specs\/schemas\/new\.json$/m);

    // One that would replace the folder or a file of it is refused.
    refused(replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--carry', 'specs/schemas/legacy.json']),
      /specs\/schemas\/legacy\.json: is code the rule depends on, the file src\/parts\/schemas\/legacy\.json leads to/);
    refused(replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--carry', 'specs/schemas']), /specs\/schemas: is a folder of the code, which src\/parts\/schemas leads to|specs\/schemas\/legacy\.json: is code/);
  } finally {
    fs.rmSync(path.join(project, 'specs', 'schemas'), { recursive: true });
  }
});

test('a file a --carry or --with lays under a declared folder of the code the tree lacks, reached through a link, is reported as added under code once laid; the carried paths are named', () => {
  // Code names a folder the commit lacks, src/parts/schemas/missing, which
  // resolves through the link src/parts/schemas to specs/schemas/missing.
  const declared = BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m, 'code:\n  - src/store.js\n  - src/parts/schemas/missing\n');
  write(project, 'specs/schemas/missing/driver.mjs', 'export const driver = 1;\n');
  const over = path.join(outside, 'over-missing-folder');
  write(over, 'specs/schemas/missing/other.json', 'over\n');
  try {
    withFile(BINDING_FILE, declared, () => {
      const carried = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--carry', 'specs/schemas/missing/driver.mjs']);
      assert.equal(carried.status, 0, carried.stderr);
      assert.equal(fs.readFileSync(path.join(carried.keep, 'tree', 'src', 'parts', 'schemas', 'missing', 'driver.mjs'), 'utf8'), 'export const driver = 1;\n');
      assert.deepEqual(carried.summary.addedUnderCode, ['specs/schemas/missing/driver.mjs']);
      assert.match(carried.stdout, /^Added under code:\n {2}specs\/schemas\/missing\/driver\.mjs$/m);
      assert.match(carried.stdout, /^Carried from the working folder: specs\/schemas\/missing\/driver\.mjs$/m);

      const laid = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--with', over]);
      assert.equal(laid.status, 0, laid.stderr);
      assert.deepEqual(laid.summary.addedUnderCode, ['specs/schemas/missing/other.json']);
      assert.doesNotMatch(laid.stdout, /^Carried from the working folder/m);
    });
  } finally {
    fs.rmSync(path.join(project, 'specs', 'schemas'), { recursive: true });
  }
  assert.equal(git('status', '--porcelain'), '', 'the fixture is as it was');
});

test('a kept fault\'s verdict from the last run Spex made of its copy says that the kept files cannot tell whether Spex stopped that run, only where the report gives no verdict on the fault', () => {
  const run = (says, records = '1') => {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--fault', FAULT, '--sequence', 'a value is lost'],
      { env: { STANDIN_FAULT_RECORDS: records, STANDIN_FAULT_SAYS: says } });
    assert.equal(r.status, 0, r.stderr);
    const found = r.summary.sequences[0].found;
    // The code's own run is told by the report, without the note.
    const onCode = found.filter(({ copy }) => copy === 'the code');
    assert.ok(onCode.length > 0);
    for (const one of onCode) assert.doesNotMatch(one.verdict, /as the kept files show/);
    const onFault = found.filter(({ copy }) => copy !== 'the code');
    assert.equal(onFault.length, 1, JSON.stringify(found));
    return { r, sequence: onFault[0] };
  };
  for (const says of ['not caught — a timeout: the tests were not done after 30 seconds', 'not caught — the tests wrote no whole sequence']) {
    const { sequence } = run(says);
    assert.equal(sequence.mayBeStopped, true);
    assert.match(sequence.verdict, /^forbidden at record 2 of 2; as the kept files show: records-\S+ is the last run Spex made of this kept fault's copy, and Spex keeps nothing that tells whether it stopped that run at the time limit, which would make this no verdict$/);
  }

  // The report says what came of the fault, which it does not where Spex
  // stopped a run it needed: caught, or judged to the end and not caught.
  const caught = run(null);
  assert.match(caught.r.stdout, /^    kept sequence 1 of kept fault y-replayed-\S+, the module, the forbidden case "a value is lost": forbidden at record 2 of 2$/m);
  const judged = run('not caught — the code gave no effect the rule forbids in 2 steps tested; 2 did not give the model\'s effect', 'differs');
  const also = run('not caught — every violation on this copy was also found on the code as it stands');
  for (const { r, sequence } of [caught, judged, also]) {
    assert.equal(sequence.mayBeStopped, undefined);
    assert.doesNotMatch(r.stdout, /would make this no verdict/);
  }
});

test('a kept fault not caught whose steps or records did not all give the model\'s effect is printed with the first such sequence, its records, both effects and that the rule does not forbid it', () => {
  const run = (says, records) => {
    const r = replay(['--guard', 'demo-1', '--at', 'HEAD', '--fault', FAULT], { env: { STANDIN_FAULT_RECORDS: records, STANDIN_FAULT_SAYS: says } });
    assert.equal(r.status, 0, r.stderr);
    return r;
  };
  // A module's count of steps, and the probes' count of records.
  for (const says of [
    'not caught — the code gave no effect the rule forbids in 2 steps tested; 2 did not give the model\'s effect',
    'not caught — the code gave no effect the rule forbids in 4 records judged; 2 not matched; the tests ended with status 1',
  ]) {
    const r = run(says, 'differs');
    const [fault] = r.summary.faults;
    const text = `Kept fault y: ${says}\n  the first, kept sequence 2 of kept fault ${fault.keptAs}, judged by translation a, the module, step 1 of the model:\n  1. put value=a -> kept={a}\n  2. put value=b\n     the model gives kept={a, b}\n     the code gave   kept={b}\n     not forbidden by the rule\nEach forbidden case`;
    assert.ok(r.stdout.includes(text), r.stdout);
    assert.equal(fault.differing.number, 2);
    assert.deepEqual(fault.differing.records.map(({ judged, model }) => [judged, model]), [['matched', null], ['differs', 'kept={a, b}']]);
  }
  const illegal = run('not caught — the code gave no effect the rule forbids in 2 steps tested; 2 did not give the model\'s effect', 'illegal');
  assert.match(illegal.stdout, /^  2\. put value=b\n     the model does not find the event legal here\n     the code gave   kept=\{b\}\nEach forbidden case/m);

  // The count without a kept sequence for it, and no count at all.
  const unkept = run('not caught — the code gave no effect the rule forbids in 2 steps tested; 2 did not give the model\'s effect', null);
  assert.equal(unkept.summary.faults[0].differing, null);
  assert.match(unkept.stdout, /^Kept fault y: not caught — .*\n  the kept records hold no such sequence$/m);
  const none = run('not caught — the code gave no effect the rule forbids in 2 steps tested', 'differs');
  assert.ok(!('differing' in none.summary.faults[0]));
  assert.match(none.stdout, /^Kept fault y: not caught — .*tested\nEach forbidden case/m);
});

/** Read a kept folder with --read from a folder in no repository, with
 * no `git` or `spex` to be found, and see that it writes nothing. */
function readAgain(folder, args = []) {
  const files = () => Object.fromEntries(fs.readdirSync(outside, { recursive: true }).map((f) => [f, fs.lstatSync(path.join(outside, f))])
    .map(([f, stat]) => [f, `${stat.mtimeMs} ${stat.size} ${stat.mode}`]));
  const before = files();
  const r = spawnSync(process.execPath, [SCRIPT, '--read', folder, ...args], { cwd: outside, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { PATH: '' } });
  assert.deepEqual(files(), before, '--read writes nothing');
  return r;
}

test('--read prints from a finished replay\'s folder what the run printed, and any other sequence, running and writing nothing', () => {
  const wanted = ['--sequence', 'a value is lost', '--sequence', '1'];
  const runs = [
    [['--at', DEFECT], {}],
    [['--at', DEFECT], { STANDIN_RECORDS: 'mixed' }],
    [['--at', DEFECT], { STANDIN_RECORDS: 'late' }],
    [['--at', 'HEAD', '--fault', FAULT], { STANDIN_FAULT_RECORDS: '1' }],
    [['--at', 'HEAD', '--fault', FAULT], { STANDIN_FAULT_RECORDS: 'differs', STANDIN_FAULT_SAYS: 'not caught — the code gave no effect the rule forbids in 2 steps tested; 2 did not give the model\'s effect' }],
    [['--at', 'HEAD'], { STANDIN_MODE: 'failing' }],
  ];
  for (const [args, env] of runs) {
    const run = replay(['--guard', 'demo-1', ...args, ...wanted], { env });
    assert.equal(run.status, 0, run.stderr);
    const same = readAgain(run.keep);
    assert.deepEqual([same.status, same.stdout, same.stderr], [0, run.stdout, ''], 'as the run printed it, the sequences it was asked for among it');
    const json = readAgain(run.keep, ['--json', ...wanted]);
    assert.deepEqual(JSON.parse(json.stdout), run.summary);
  }

  // Another sequence than the run was asked for, as a run asked for it
  // prints it; the folder may be named relative to the working folder,
  // which a process may see spelled another way, as where macOS links /var.
  const cwd = spawnSync(process.execPath, ['-p', 'process.cwd()'], { cwd: outside, encoding: 'utf8' }).stdout.trim();
  const first = replay(['--guard', 'demo-1', '--at', DEFECT], { keep: path.join(cwd, `keep-${(keeps += 1)}`) });
  const asked = readAgain(path.relative(cwd, first.keep), ['--sequence', '2', '--sequence=no such case']);
  assert.equal(asked.status, 0, asked.stderr);
  assert.ok(asked.stdout.startsWith(first.stdout.slice(0, first.stdout.indexOf('\nModel check and proofs'))));
  assert.match(asked.stdout, /^Sequence 2 of the code: the module, the forbidden case "a value is lost" \(whole; 2 recorded, 2 handed to TLC; records 2, judged by translation a\)\n  1\. put value=a -> kept=\{a\}\n     matched\n  2\. put value=b -> kept=\{b\}\n     forbidden; the model gives kept=\{a, b\}\n  forbidden at record 2 of 2$/m);
  assert.match(asked.stdout, /^Sequence "no such case": no kept sequence has this number or name/m);

  // A folder moved since names its files where they are now.
  const moved = `${first.keep}-moved`;
  fs.renameSync(first.keep, moved);
  const there = readAgain(moved);
  assert.equal(there.stdout, first.stdout.replaceAll(first.keep, moved));

  // A guard that could not be checked: exit 1, as the run.
  const without = replay(['--guard', 'demo-1', '--at', EARLIER]);
  assert.equal(without.status, 1, without.stderr);
  const cannot = readAgain(without.keep);
  assert.deepEqual([cannot.status, cannot.stdout], [1, without.stdout]);
});

test('--read refuses a folder that is no finished replay, and an option only a run takes, naming why', () => {
  const run = replay(['--guard', 'demo-1', '--at', DEFECT]);
  const copy = (name, change) => {
    const to = path.join(outside, `read-${name}`);
    fs.cpSync(run.keep, to, { recursive: true, verbatimSymlinks: true });
    change(to);
    return to;
  };
  const no = (folder, message, args = []) => {
    const r = readAgain(folder, args);
    refused({ ...r, seen: null }, message);
    assert.equal(r.stdout, '');
  };
  no(path.join(outside, 'no-such-folder'), /^replay: --read: no folder: .*no-such-folder$/m);
  no(path.join(run.keep, 'report.txt'), /^replay: --read: no folder: /m);
  no(copy('unfinished', (to) => fs.rmSync(path.join(to, 'replay.json'))), /read-unfinished is no finished replay: it holds no replay\.json, which a replay writes last$/m);
  no(copy('unreported', (to) => fs.rmSync(path.join(to, 'report.txt'))), /read-unreported is no finished replay: it holds no report\.txt$/m);
  no(copy('unverified', (to) => fs.rmSync(path.join(to, 'verify'), { recursive: true })), /read-unverified is no finished replay: it no longer holds verify\/demo-1, whose sequences its replay\.json tells$/m);
  no(copy('garbled', (to) => fs.writeFileSync(path.join(to, 'replay.json'), '{"guard": ')), /read-garbled is no finished replay: its replay\.json is not JSON$/m);
  for (const [name, text] of [['other', '{"name": "x"}'], ['list', '[]'], ['nothing', 'null'], ['leaving', '{"guard": "../x"}']]) {
    no(copy(name, (to) => fs.writeFileSync(path.join(to, 'replay.json'), text)), /is no finished replay: its replay\.json is not the summary a replay writes: it has no guard's name$/m);
  }
  no(copy('older', (to) => {
    const { modulesHow, ...rest } = JSON.parse(fs.readFileSync(path.join(to, 'replay.json'), 'utf8'));
    fs.writeFileSync(path.join(to, 'replay.json'), JSON.stringify(rest));
  }), /read-older is no finished replay: its replay\.json is not the summary a replay writes: it has no modulesHow$/m);
  const only = (names) => new RegExp(`^replay: --read reads a finished replay, with --sequence and --json alone: not ${names}$`, 'm');
  no(run.keep, only('--guard, --at'), ['--guard', 'demo-1', '--at', 'HEAD']);
  for (const [name, ...value] of [['--keep', 'x'], ['--spex', 'spex'], ['--full'], ['--redeclare'], ['--map', 'a=b'], ['--carry', 'a'], ['--with', 'a'], ['--absent', 'a'], ['--fault', 'a.patch'], ['--modules', 'a']]) {
    no(run.keep, only(name), [name, ...value]);
  }
  no(run.keep, /--read is given twice/, ['--read', run.keep]);
  no('--json', /--read needs a value/);
});

test('each path a declaration names as code is the code\'s whether or not the tree holds it: where the tree lacks it, the place it would resolve to through the tree\'s links is not made by an overlay, an option making it is refused, and --absent alone may stand there', () => {
  // The reviewer's case: code names two schemas reached through the link
  // src/parts/schemas -> specs/schemas; the commit holds only legacy.json,
  // today's specs hold default.json too.
  const declared = BINDING_YAML.replace(/^code:\n(?: {2}- .*\n)+/m,
    'code:\n  - src/store.js\n  - src/parts/schemas/legacy.json\n  - src/parts/schemas/default.json\n');
  const said = /specs\/schemas\/default\.json: is code the rule depends on, the file src\/parts\/schemas\/default\.json leads to; a replay checks the past code as it was/;
  write(project, 'specs/schemas/legacy.json', 'today legacy\n');
  write(project, 'specs/schemas/default.json', 'today\n');
  try {
    withFile(BINDING_FILE, declared, () => {
      const r = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER]);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.seen.read['src/parts/schemas/default.json'], null, 'the code reads no schema of today');
      assert.equal(r.seen.read['src/parts/schemas/legacy.json'], 'then\n');
      assert.equal(r.seen.read['specs/packages/demo.md'], 'today\n', 'the rest of today\'s specs is laid');
      assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/schemas/default.json', 'specs/schemas/legacy.json']);
      assert.deepEqual(r.summary.addedUnderCode, []);
      assert.match(r.stdout, /^Kept as the commit had it, the code the specs, guard, binding or probes laid over:\n {2}specs\/schemas\/default\.json\n {2}specs\/schemas\/legacy\.json$/m);

      // An option that would make it is refused, by either spelling,
      // before anything is laid.
      const overs = ['specs/schemas/default.json', 'src/parts/schemas/default.json'].map((file, k) => {
        const over = path.join(outside, `over-declared-${k}`);
        write(over, file, 'over\n');
        return over;
      });
      // (A folder laid at src/parts/schemas would first replace the link.)
      const replacing = /src\/parts\/schemas: is a link on the way from src\/parts\/schemas\/default\.json|src\/parts\/schemas: is a link on the way/;
      for (const [args, why] of [[['--with', overs[0]], said], [['--with', overs[1]], replacing], [['--carry', 'specs/schemas/default.json'], said]]) {
        const run = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, ...args]);
        refused(run, why);
        assert.equal(fs.readFileSync(path.join(run.keep, 'tree', 'specs', 'packages', 'demo.md'), 'utf8'), 'then\n', `${args.join(' ')}: nothing laid before the refusal`);
      }

      // --absent, the fitting for a file of the code that did not exist
      // yet, writes the empty placeholder there, by either spelling.
      for (const spelled of ['src/parts/schemas/default.json', 'specs/schemas/default.json']) {
        const placed = replay(['--guard', 'demo-1', '--at', LINKED_FOLDER, '--absent', spelled]);
        assert.equal(placed.status, 0, placed.stderr);
        assert.equal(placed.seen.read['src/parts/schemas/default.json'], '');
        assert.deepEqual(placed.summary.keptAsTheCommitHadIt, ['specs/schemas/default.json', 'specs/schemas/legacy.json'], 'today\'s file was still not laid');
      }
    });
  } finally {
    fs.rmSync(path.join(project, 'specs', 'schemas'), { recursive: true });
  }

  // The sibling without a link: a declared file of the code the commit
  // lacks, which today's specs would lay directly.
  const direct = BINDING_YAML.replace(/^files:\n/m, 'files:\n  - specs/policy.json\n').replace(/^code:\n/m, 'code:\n  - specs/policy.json\n');
  write(project, 'specs/policy.json', '{"today": true}\n');
  try {
    withFile(BINDING_FILE, direct, () => {
      const r = replay(['--guard', 'demo-1', '--at', DEFECT]);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.seen.read['config/policy.json'], null);
      assert.ok(!r.seen.files.includes('specs/policy.json'), 'today\'s file is not laid as the code');
      assert.deepEqual(r.summary.keptAsTheCommitHadIt, ['specs/policy.json']);
      assert.deepEqual(r.summary.addedUnderCode, []);
      refused(replay(['--guard', 'demo-1', '--at', DEFECT, '--carry', 'specs/policy.json']), /specs\/policy\.json: is code the rule depends on; a replay checks the past code as it was/);
      const placed = replay(['--guard', 'demo-1', '--at', DEFECT, '--absent', 'specs/policy.json']);
      assert.equal(placed.status, 0, placed.stderr);
      assert.ok(placed.seen.files.includes('specs/policy.json'));
      assert.match(placed.stdout, /^Placeholders written:\n {2}specs\/policy\.json$/m);
    });
  } finally {
    fs.rmSync(path.join(project, 'specs', 'policy.json'));
  }
  assert.equal(git('status', '--porcelain'), '', 'the fixture is as it was');
});

test('link targets are read as the file system reads them: a trailing separator, and an absolute target hop by hop, each link it passes met; and every file the copy read is compared with HEAD by where it resolved', () => {
  const base = git('rev-parse', 'HEAD');
  // Committed: a binding link to a shared folder spelled with a trailing
  // slash, and a link hop -> shared at the root.
  write(project, 'shared/driver.mjs', 'export const driver = 1;\n');
  fs.symlinkSync('../../../shared/', path.join(project, 'guards', 'bindings', 'demo', 'lib'));
  fs.symlinkSync('shared', path.join(project, 'hop'));
  commit('test: Share the binding\'s driver');
  // An absolute target, spelled through a link outside the project.
  const alias = path.join(outside, 'project-alias');
  fs.symlinkSync(project, alias);
  const absolute = path.join(project, 'guards', 'bindings', 'demo', 'abs');
  try {
    const clean = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(clean.status, 0, clean.stderr);
    assert.deepEqual(clean.summary.uncommitted, []);
    assert.deepEqual(clean.summary.alsoReadThroughLinks, ['shared']);

    write(project, 'shared/driver.mjs', 'export const driver = 2;\n');
    const edited = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(edited.status, 0, edited.stderr);
    assert.deepEqual(edited.summary.uncommitted, [{ path: 'shared/driver.mjs', state: 'modified' }]);
    assert.deepEqual(edited.summary.alsoReadThroughLinks, ['shared']);
    assert.match(edited.stdout, /^Uncommitted in the working folder:\n {2}shared\/driver\.mjs \(modified\)$/m);

    // An absolute link through the outside alias and the committed link
    // hop: hop is met as an entry of its own, not jumped over.
    fs.symlinkSync(path.join(alias, 'hop'), absolute);
    const chained = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(chained.status, 0, chained.stderr);
    assert.deepEqual(chained.summary.uncommitted, [
      { path: 'guards/bindings/demo/abs', state: 'untracked' },
      { path: 'shared/driver.mjs', state: 'modified' },
    ]);
    assert.deepEqual(chained.summary.alsoReadThroughLinks, ['hop', 'shared']);
    // A changed hop is told.
    fs.rmSync(path.join(project, 'hop'));
    fs.symlinkSync('./shared/', path.join(project, 'hop'));
    const moved = replay(['--guard', 'demo-1', '--at', 'HEAD']);
    assert.equal(moved.status, 0, moved.stderr);
    assert.ok(moved.summary.uncommitted.some(({ path: one, state }) => one === 'hop' && state === 'modified'), JSON.stringify(moved.summary.uncommitted));
  } finally {
    fs.rmSync(absolute, { force: true });
    fs.rmSync(alias, { force: true });
    git('reset', '-q', '--hard', base);
  }
  assert.equal(git('status', '--porcelain'), '', 'the fixture is as it was');
});
