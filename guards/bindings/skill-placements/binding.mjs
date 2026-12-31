// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `skill-placements` (DR-252): installs through the
// library's exportEnvironment, as built in the copy, into a scratch
// project that is also the scratch user's home, from the project's
// environment or from the global one, each with a lock providing skills
// of one package, acme/kit, and the removal of the project's placed
// skills through removeExports, while the reader puts, changes and
// removes skill folders in the agent folders .claude/skills/ and
// .agents/skills/, between them and while an install is placing a skill
// (environments-8, environments-76). It reports what stands there
// afterwards and holds no expected outcome.

import { createHash } from 'node:crypto';
import fs, { appendFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

import { exportEnvironment, removeExports } from '../../../dist/lib/environment/exports.js';
import { installRecord, INSTALL_RECORD } from '../../../dist/lib/environment/install-record.js';
import { requestsDigest } from '../../../dist/lib/environment/requests.js';

const SKILLS = ['kit', 'tool'];

// The SKILL.md of a skill as the release of acme/kit holds it.
const released = (id) => `---\nname: ${id}\ndescription: The ${id} skill of acme/kit\n---\n\nPlaced from the package.\n`;

// The files the reader puts in a folder of their own: path to bytes.
const own = (id) => ({
  'SKILL.md': `---\nname: ${id}\ndescription: The reader's own ${id}\n---\n\nThe reader's own skill.\n`,
  'notes/more.md': `More of the reader's ${id}.\n`,
});

// Fresh folders for one sequence, under the OS temp folder: the project,
// which is its environment's root and working folder and the user's
// home, holding an empty .git folder so an install writes the exclude
// file of no repository above it; and the global environment's root,
// whose installs write the home's user-level agent folders, which are
// the project's own. `own` holds, for each folder the reader put and has
// not removed, by its place, the files the reader last wrote in it.
export function start() {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'spex-guard-skill-placements-')));
  const project = join(base, 'project');
  const global = join(base, 'global');
  mkdirSync(join(project, '.git'), { recursive: true });
  mkdirSync(global);
  return { base, project, global, own: {}, edits: 0 };
}

const agentFolder = (state, agents) => join(state.project, agents ? '.agents' : '.claude', 'skills');
const folder = (state, { skill, agents }) => join(agentFolder(state, agents), skill);
const place = ({ skill, agents }) => `${agents ? 'agents' : 'claude'} ${skill}`;

// A whole release of acme/kit, with both native skills and an applet.
// `selected` names the skills its main provides at this install; where
// empty, it provides the applet alone. Private entries remain installed.
// Return the format 2 lock entry for this complete installed inventory.
function release(root, selected) {
  const dir = join(root, '.spex', 'packages', 'acme', 'kit');
  rmSync(dir, { recursive: true, force: true });
  // Changing the public entries takes a different release, even with
  // exactly the same supporting files.
  const ids = SKILLS.filter((id) => selected.includes(id));
  const main = ids.length ? ids.map((id) => `skills/${id}`) : ['applets/page'];
  const version = `1.0.0-${ids.join('.') || 'page'}`;
  const files = {
    'meta.yaml': [
      'format: 3', 'org: acme', 'name: kit', `version: ${version}`,
      'description: The acme/kit package', 'license: Apache-2.0',
      `main: [${main.join(', ')}]`,
      '',
    ].join('\n'),
    'applets/page/index.html': '<!doctype html><title>Package page</title>\n',
  };
  for (const id of SKILLS) files[`skills/${id}/SKILL.md`] = released(id);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return {
    source: { registry: 'https://spex.sublang.ai', version, checksum: '0'.repeat(64) },
    requiredBy: [],
    main,
    files: Object.keys(files).sort().map((path) => ({
      path,
      sha256: createHash('sha256').update(files[path]).digest('hex'),
      executable: false,
    })),
  };
}

// Every entry under a folder, by its path from the folder: a file with
// its bytes and whether it is executable, a folder, or anything else by
// its kind alone. Null where no real folder stands at the path.
function entries(dir) {
  let stat;
  try {
    stat = lstatSync(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isDirectory()) return null;
  const out = {};
  const walk = (at, prefix) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name);
      const key = prefix === '' ? name : `${prefix}/${name}`;
      const entry = lstatSync(path);
      if (entry.isDirectory()) {
        out[key] = 'folder';
        walk(path, key);
      } else if (entry.isFile()) {
        out[key] = `file ${entry.mode & 0o111 ? 'executable' : 'plain'} ${readFileSync(path).toString('base64')}`;
      } else {
        out[key] = 'other';
      }
    }
  };
  walk(dir, '');
  return out;
}

// The entries a folder holding exactly `files` has, folders included.
function expected(files) {
  const out = {};
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split('/');
    for (let at = 1; at < parts.length; at += 1) out[parts.slice(0, at).join('/')] = 'folder';
    out[path] = `file plain ${Buffer.from(text).toString('base64')}`;
  }
  return out;
}

const same = (a, b) => {
  const keys = Object.keys(a).sort();
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

// What stands in one agent folder under each skill's name: a folder the
// reader put holding exactly what they last wrote in it, and a folder
// whose SKILL.md is the release's.
function observeFolder(state, agents) {
  const reader = [];
  const placed = [];
  for (const skill of SKILLS) {
    const at = { skill, agents };
    const found = entries(folder(state, at));
    if (found === null) continue;
    const mine = state.own[place(at)];
    if (mine !== undefined && same(found, expected(mine))) reader.push(skill);
    if (found['SKILL.md'] === `file plain ${Buffer.from(released(skill)).toString('base64')}`) placed.push(skill);
  }
  return { reader, placed };
}

// The two agent folders, read on the disk.
function observe(state) {
  const claude = observeFolder(state, false);
  const agents = observeFolder(state, true);
  return { reader: claude.reader, placed: claude.placed, agentsReader: agents.reader, agentsPlaced: agents.placed };
}

// The reader puts a folder of their own at the place, where the model
// has nothing standing; anything a broken placement left there goes
// first, so the folder holds exactly what the reader wrote.
function put(state, at) {
  const dir = folder(state, at);
  rmSync(dir, { recursive: true, force: true });
  const files = own(at.skill);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  state.own[place(at)] = files;
}

// Call `work` with the reader putting a folder of their own at `at` as
// soon as the code first copies a file into its staging copy of that
// skill for that agent folder, `.spex-staging-*/new/<skill>/` beside it,
// and so while the install is placing the skill there; or, where the
// code copies nothing there, once `work` has returned. The file
// system's copyFileSync is wrapped for the call alone, the module's
// named import of it included.
async function arriving(state, at, work) {
  if (at === null) return work();
  const staging = join(dirname(agentFolder(state, false)), '.spex-staging-');
  const inside = `${sep}new${sep}${at.skill}${sep}`;
  const original = fs.copyFileSync;
  let arrived = false;
  fs.copyFileSync = function copyFileSync(...args) {
    const result = original.apply(this, args);
    const to = String(args[1]);
    if (!arrived && to.startsWith(staging) && to.includes(inside)) {
      arrived = true;
      put(state, at);
    }
    return result;
  };
  syncBuiltinESMExports();
  try {
    return await work();
  } finally {
    fs.copyFileSync = original;
    syncBuiltinESMExports();
    if (!arrived) put(state, at);
  }
}

export const events = {
  async legacy(_, { skill, removal }) {
    const state = start();
    try {
      put(state, { skill, agents: false });
      writeFileSync(join(agentFolder(state, false), '.spex-exports.json'),
        JSON.stringify({ format: 1, skills: [skill] }));
      if (removal) removeExports(state.project);
      else await events.install(state, { selected: [skill], global: false, arriving: null });
      return { preserved: observe(state).reader.includes(skill) };
    } finally {
      stop(state);
    }
  },
  async takeBack(_, { skill }) {
    const state = start();
    try {
      const at = { skill, agents: false };
      const install = { selected: [skill], global: false, arriving: null };
      await events.install(state, install);
      events.edit(state, at);
      let arrived = false;
      await events.install(state, install, (from, to) => {
        if (from === folder(state, at)) {
          put(state, at);
          arrived = true;
        }
        fs.renameSync(from, to);
      });
      if (!arrived) throw new Error('The replacement never reached the move of the old folder');
      return { preserved: observe(state).reader.includes(skill) };
    } finally {
      stop(state);
    }
  },
  // One install of a release providing `selected` skills of acme/kit,
  // or only its applet where empty: of the global environment into
  // the user's home, as a host installs that environment, where `global`,
  // else of the project's environment into the project as its working
  // folder; the reader putting a folder of their own under `arriving` in
  // .claude/skills/ while it runs.
  async install(state, { selected, global, arriving: skill }, rename) {
    const root = global ? state.global : state.project;
    const entry = release(root, selected);
    const requestsText = `format: 2\npackages:\n  acme/kit: {version: ${entry.source.version}}\n`;
    writeFileSync(join(root, 'spex.yaml'), requestsText);
    const lock = { format: 2, requests: requestsDigest(requestsText), packages: { 'acme/kit': entry } };
    writeFileSync(join(root, '.spex', 'packages', INSTALL_RECORD), JSON.stringify(installRecord(lock)));
    const options = global
      ? { root, lock, workingFolder: null, userHome: state.project, agents: ['claude', 'codex'] }
      : { root, lock, workingFolder: root, userHome: null, agents: [] };
    const at = skill === null ? null : { skill, agents: false };
    // This disposable project is read back immediately and never
    // restarted. Check each descriptor without waiting for the manifest
    // and Git exclusions to reach durable storage on every replay.
    const sync = fs.fsyncSync;
    fs.fsyncSync = (fd) => { fs.fstatSync(fd); };
    syncBuiltinESMExports();
    try {
      await arriving(state, at, () => exportEnvironment({ ...options, rename }));
    } finally {
      fs.fsyncSync = sync;
      syncBuiltinESMExports();
    }
    return observe(state);
  },
  // The removal of the project's placed skills, as a host calls it when
  // it stops pairing the project.
  unpair(state) {
    removeExports(state.project);
    return observe(state);
  },
  put(state, at) {
    put(state, at);
  },
  // The reader adds a line to the SKILL.md of the folder at the place,
  // whoever put it there, where that file stands. Where the folder is the
  // reader's, what they wrote grows by that line, from their own record,
  // not from the disk.
  edit(state, at) {
    state.edits += 1;
    const line = `Edit number ${state.edits} by the reader.\n`;
    const file = join(folder(state, at), 'SKILL.md');
    let stands = false;
    try {
      stands = lstatSync(file).isFile();
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
    if (stands) appendFileSync(file, line);
    const mine = state.own[place(at)];
    if (mine !== undefined) state.own[place(at)] = { ...mine, 'SKILL.md': `${mine['SKILL.md']}${line}` };
  },
  // The reader removes the folder at the place, whoever put it there.
  remove(state, at) {
    rmSync(folder(state, at), { recursive: true, force: true });
    delete state.own[place(at)];
  },
};

export function stop(state) {
  if (state) rmSync(state.base, { recursive: true, force: true });
}
