// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { LockBusyError, readPipelinesState, savePipelines } from '../../../skills/skill-atlas/scripts/lib/state.mjs';

// Distinct equal-length edits. Compare every byte independently of the
// version the save reports and the page's view of what it tried to save.
const documents = ['base', 'page', 'tool', 'edit'].map(name =>
  JSON.stringify({ version: 1, active: 'p', pipelines: [{ id: 'p', name, phases: [] }] }, null, 2) + '\n');

export function start() {
  const dir = fs.mkdtempSync(join(tmpdir(), 'atlas-saves-'));
  const file = join(dir, 'pipelines.json');
  fs.writeFileSync(file, documents[0]);
  const tags = [readPipelinesState(dir).etag, readPipelinesState(dir).etag];
  return { dir, file, lock: file + '.lock', tags };
}

export const events = {
  save({ dir, file, lock, tags }, { command, interruption }) {
    const { writeFileSync, renameSync } = fs;
    let staged = false;
    let published = false;
    try {
      // The real write has completed. The synchronous save now has
      // its pending bytes but has yet to do the final comparison.
      fs.writeFileSync = (path, ...args) => {
        const result = writeFileSync(path, ...args);
        if (path === file) published = true;
        if (typeof path === 'string' && basename(path).startsWith('.pipelines.json.') && path.endsWith('.tmp')) {
          staged = true;
          if (interruption === 1) writeFileSync(file, documents[3]);
          if (interruption === 2) {
            const owner = JSON.parse(fs.readFileSync(lock, 'utf8'));
            writeFileSync(lock, JSON.stringify({ ...owner, token: 'new-owner' }));
          }
        }
        return result;
      };
      fs.renameSync = (from, to) => {
        const result = renameSync(from, to);
        if (to === file) published = true;
        return result;
      };
      const response = savePipelines(dir, documents[command ? 2 : 1], { ifMatch: tags[Number(command)] });
      if (![200, 412].includes(response.status)) throw new Error('Unexpected save status ' + response.status);
    } catch (error) {
      if (!(error instanceof LockBusyError) || !staged || interruption !== 2) throw error;
    } finally {
      fs.writeFileSync = writeFileSync;
      fs.renameSync = renameSync;
      if (staged && interruption === 2) fs.rmSync(lock, { force: true });
    }
    const content = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    const index = documents.indexOf(content);
    return { published, standing: index < 0 ? 4 : index };
  },
};

export function stop(state) {
  if (state) fs.rmSync(state.dir, { recursive: true, force: true });
}
