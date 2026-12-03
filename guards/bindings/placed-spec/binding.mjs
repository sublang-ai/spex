// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `placed-spec` (DR-252): installs into a scratch project
// through the library's exportEnvironment, as built in the copy, whose
// one package `acme/kit` provides a spec `kit` placed at
// specs/packages/kit.md (environments-41), with the reader writing that
// file and the placement record going between installs. It reports what
// stands at the path after an install, read from the bytes there, and
// holds no expected outcome.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { exportEnvironment } from '../../../packages/cli/dist/lib/environment/exports.js';

const NAME = 'acme/kit';
const [ORG, PKG] = NAME.split('/');
const VERSIONS = ['1.0.0', '2.0.0'];
const PATH = ['specs', 'packages', 'kit.md'];
// The reader's own texts, each different and none a release's spec.
const TEXTS = {
  'note-a': 'My own notes, the first.\n\nThey are mine.\n',
  'note-b': 'My own notes, the second.\n\nThey are mine too.\n',
};

// A fresh project: a root holding specs/, under the OS temp folder. The
// empty .git folder keeps an install from writing the exclude file of a
// repository above the temp folder.
function project(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  mkdirSync(join(root, 'specs', 'packages'), { recursive: true });
  mkdirSync(join(root, '.git'));
  return root;
}

// Write `acme/kit`'s release at `version` as installed under
// .spex/packages/, and return its entry in the lock. Where `providing`
// the release provides its `kit` spec; otherwise it keeps the spec file
// and provides only a skill. Each version's spec text differs.
function release(root, version, providing) {
  const skill = `${ORG}-notes`;
  const ids = providing ? [PKG] : [PKG, skill];
  const files = {
    'meta.yaml': [
      'format: 2', `org: ${ORG}`, `name: ${PKG}`, `version: ${version}`,
      `description: The ${NAME} package`, 'license: Apache-2.0',
      ...(providing ? [] : ['provides: [skill]']),
      'artifacts:',
      ...ids.flatMap((id) => [`  ${id}:`, `    kind: ${id === PKG ? 'spec' : 'skill'}`, '    language: en']),
      '',
    ].join('\n'),
    [`specs/en/${PKG}.md`]: `# ${PKG}: ${PKG}\n\n## Intent\n\nThe ${PKG} of ${NAME} ${version}.\n\n## External Behavior\n\n### ${PKG}-1\n\nIt shall stand at release ${version}.\n`,
  };
  if (!providing) files[`skills/en/${skill}/SKILL.md`] = `---\nname: ${skill}\ndescription: Notes from ${NAME}\n---\n\nNotes.\n`;
  const dir = join(root, '.spex', 'packages', ORG, PKG);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return {
    source: { registry: 'https://spex.sublang.ai', version, checksum: '0'.repeat(64) },
    requiredBy: [],
    artifacts: Object.fromEntries(ids.map((id) => [id, { language: 'en', fallback: false }])),
    files: [],
    exports: Object.fromEntries(ids.map((id) => [id === PKG ? `${ORG}-${PKG}` : id, id])),
  };
}

// Run the real install with the lock holding `acme/kit` at `holds`, or
// holding no package where `holds` is null.
async function install(root, holds, providing) {
  rmSync(join(root, '.spex', 'packages', ORG, PKG), { recursive: true, force: true });
  const packages = holds === null ? {} : { [NAME]: release(root, holds, providing) };
  await exportEnvironment({
    root,
    lock: { format: 1, requests: '0'.repeat(64), packages },
    workingFolder: root,
    userHome: null,
    agents: [],
  });
}

// The bytes at specs/packages/kit.md, or null where no file stands.
function read(root) {
  try {
    return readFileSync(join(root, ...PATH));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// A fresh project for one sequence, and each version's derivation: the
// bytes the real install places at the path from that version's release,
// learned from an install into a scratch project of its own.
export async function start() {
  const derivations = {};
  for (const version of VERSIONS) {
    const scratch = project('spex-guard-placed-spec-derive-');
    try {
      await install(scratch, version, true);
      const bytes = read(scratch);
      if (bytes === null) throw new Error(`an install of ${NAME} ${version} into an empty specs/ placed no file at specs/packages/kit.md`);
      derivations[version] = bytes;
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  if (derivations['1.0.0'].equals(derivations['2.0.0'])) throw new Error('the derivations of 1.0.0 and 2.0.0 are the same bytes');
  // `written`: the exact bytes each of the reader's writes left, by text.
  return { root: project('spex-guard-placed-spec-'), derivations, written: [] };
}

// What stands at the path, from its bytes: the version whose derivation
// they are, or the reader's text whose write left them. Bytes that are
// neither are an error and never a reported effect.
function observe({ root, derivations, written }) {
  const bytes = read(root);
  if (bytes === null) return { derived: null, kept: null };
  const derived = VERSIONS.filter((version) => derivations[version].equals(bytes));
  const kept = [...new Set(written.filter((entry) => entry.bytes.equals(bytes)).map((entry) => entry.text))];
  if (derived.length + kept.length > 1) throw new Error('specs/packages/kit.md holds bytes that match more than one known content');
  if (derived.length === 1) return { derived: derived[0], kept: null };
  if (kept.length === 1) return { derived: null, kept: kept[0] };
  throw new Error('specs/packages/kit.md holds bytes that are neither a derivation of acme/kit nor a text the reader wrote');
}

export const events = {
  // One install, the lock holding `acme/kit` at `holds` or not at all.
  async install(state, { holds, providing }) {
    await install(state.root, holds, providing);
    return observe(state);
  },
  // The reader writes `to` into the file in place of what it held below
  // its first line, or as a new file where none stands.
  write(state, { to }) {
    const file = join(state.root, ...PATH);
    const before = read(state.root);
    let text = TEXTS[to];
    if (before !== null) {
      const held = before.toString('utf8');
      const end = held.indexOf('\n');
      text = `${end === -1 ? held : held.slice(0, end)}\n${text}`;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    state.written.push({ text: to, bytes: readFileSync(file) });
  },
  // The placement record goes; nothing else changes.
  forget(state) {
    rmSync(join(state.root, '.spex', 'placed.json'), { force: true });
  },
};

export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
