// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The binding `placed-spec` (DR-252): installs into a scratch project
// through the library's exportEnvironment, as built in the copy, whose
// one package `acme/kit`, a path source in the project's folder
// kits/kit, provides a spec `kit` placed at specs/packages/kit.md
// (environments-41), with the reader writing that file and the
// placement record going between installs. It reports what
// stands at the path after an install, read from the bytes there, and
// holds no expected outcome.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { exportEnvironment } from '../../../dist/lib/environment/exports.js';
import { RegistryClient } from '../../../dist/lib/environment/registry.js';
import { parseRequests } from '../../../dist/lib/environment/requests.js';
import { resolve } from '../../../dist/lib/environment/resolve.js';

const NAME = 'acme/kit';
const [ORG, PKG] = NAME.split('/');
const VERSIONS = ['1.0.0', '2.0.0'];
const PATH = ['specs', 'packages', 'kit.md'];
// The folder of `acme/kit`, relative to the project: the path its
// request names and its lock entry keeps.
const FOLDER = 'kits/kit';
// The fixtures request only a local folder or no packages at all.
function rejectRemote() {
  throw new Error('the placed-spec fixture tried to resolve a remote package');
}
const registry = new RegistryClient({ url: 'https://registry.invalid', fetch: rejectRemote });
// The reader's texts, each the whole file's bytes wherever it is written,
// so the events caused decide the bytes that stand. `edited-copy` opens
// with the line an install wrote from `acme/kit` 1.0.0, as a placed copy
// the reader edited does; `own-file` has no such line, and CRLF line
// ends and no last newline, which no install writes.
const TEXTS = {
  'edited-copy': Buffer.from(`<!-- Placed by Spex from ${NAME} 1.0.0; an edit makes this file yours. -->\n\n# ${PKG}\n\nThe reader's own words in place of the spec's.\n`),
  'own-file': Buffer.from(`# ${PKG}\r\n\r\nA file wholly the reader's own.`),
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

// Each version has its own spec text. A release that only provides a
// skill still contains the spec, so the resolver must read its manifest
// to decide what to export.
function release(root, version, providing) {
  const skill = `${ORG}-notes`;
  const files = {
    'meta.yaml': [
      'format: 3', `org: ${ORG}`, `name: ${PKG}`, `version: ${version}`,
      `description: The ${NAME} package`, 'license: Apache-2.0',
      'language: en',
      `main: [${providing ? 'spec' : `skills/${skill}`}]`,
      '',
    ].join('\n'),
    [`spec/${PKG}.md`]: `# ${PKG}: ${PKG}\n\n## Intent\n\nThe ${PKG} of ${NAME} ${version}.\n\n## External Behavior\n\n### ${PKG}-1\n\nIt shall stand at release ${version}.\n\n## Verification\n\n### ${PKG}-2\n\nAn install shall verify the release stands [[${PKG}-1](#${PKG}-1)].\n`,
  };
  if (!providing) files[`skills/${skill}/SKILL.md`] = `---\nname: ${skill}\ndescription: Notes from ${NAME}\n---\n\nNotes.\n`;
  const dir = join(root, ...FOLDER.split('/'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

// Run the real install with the lock holding `acme/kit` at `holds`, or
// holding no package where `holds` is null, its folder then gone too.
async function install(root, holds, providing) {
  rmSync(join(root, ...FOLDER.split('/')), { recursive: true, force: true });
  if (holds !== null) release(root, holds, providing);
  const requestsText = holds === null
    ? 'format: 2\npackages: {}\n'
    : `format: 2\npackages:\n  ${NAME}: {path: ${FOLDER}}\n`;
  writeFileSync(join(root, 'spex.yaml'), requestsText);
  const result = await resolve({
    requests: parseRequests(requestsText),
    requestsText,
    pathRoot: root,
    registry,
    git: { fetch: rejectRemote },
  });
  if (!result.ok) throw new Error(`cannot resolve the placed-spec fixture: ${JSON.stringify(result.conflicts)}`);
  await exportEnvironment({
    root,
    lock: result.lock,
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
  const known = [...Object.values(derivations), ...Object.values(TEXTS)];
  if (known.some((bytes, at) => known.findIndex((other) => other.equals(bytes)) !== at)) {
    throw new Error('two of the derivations and the reader\'s texts are the same bytes');
  }
  return { root: project('spex-guard-placed-spec-'), derivations };
}

// What stands at the path, from its bytes: the version whose derivation
// they are, the reader's text they are, or a file that is neither.
function observe({ root, derivations }) {
  const bytes = read(root);
  const derived = bytes === null ? null : VERSIONS.find((version) => derivations[version].equals(bytes)) ?? null;
  const kept = bytes === null ? null : Object.keys(TEXTS).find((text) => TEXTS[text].equals(bytes)) ?? null;
  return { derived, kept, other: bytes !== null && derived === null && kept === null };
}

export const events = {
  // One install, the lock holding `acme/kit` at `holds` or not at all.
  async install(state, { holds, providing }) {
    await install(state.root, holds, providing);
    return observe(state);
  },
  // The reader writes `to` as the whole file, over what stands there.
  write(state, { to }) {
    const file = join(state.root, ...PATH);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, TEXTS[to]);
  },
  // The placement record goes; nothing else changes.
  forget(state) {
    rmSync(join(state.root, '.spex', 'placed.json'), { force: true });
  },
};

export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
