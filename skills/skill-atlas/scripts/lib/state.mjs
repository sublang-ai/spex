// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Bundled files, the viewer config, and pipelines.json in the state folder.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseTranslationName, canonicalTag } from './translations.mjs';
import { warn } from './log.mjs';

// The skill folder, found from this file (scripts/lib/), never from the cwd.
export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BUNDLED = {
  rules: path.join(SKILL_DIR, 'references', 'tag-rules.json'),
  presets: path.join(SKILL_DIR, 'references', 'pipeline-presets.json'),
  view: path.join(SKILL_DIR, 'references', 'view-settings.json'),
  viewer: path.join(SKILL_DIR, 'assets', 'viewer.html'),
  locales: path.join(SKILL_DIR, 'assets', 'locales'),
};
export const PIPELINES_FILE = 'pipelines.json';
export const EMPTY_PIPELINES = Object.freeze({ version: 1, active: null, pipelines: [] });
const STATE_DIR_MODE = 0o700; // pipelines may name private skills; keep the folder to its owner

function readJson(file, what) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`cannot read ${what} ${file}: ${err.message}`);
  }
}

/**
 * The viewer config, re-read on each call so edits apply on reload: the
 * presets and view settings, the language the command names, every catalog
 * in assets/locales/, and the labels of the label files beside the presets,
 * the view settings and the tag rules (data-model.md "Languages").
 * @param {{ stateDir:string, isStatic:boolean, lang?:string|null, rulesFile?:string }} opts
 */
export function viewerConfig({ stateDir, isStatic, lang = null, rulesFile = BUNDLED.rules }) {
  const presets = readJson(BUNDLED.presets, 'pipeline presets');
  const view = readJson(BUNDLED.view, 'view settings');
  return {
    presets: Array.isArray(presets?.presets) ? presets.presets : [],
    view,
    static: isStatic,
    stateDir,
    lang: lang ?? null,
    locales: readLocales(BUNDLED.locales),
    labels: readLabels({ presets: BUNDLED.presets, view: BUNDLED.view, rules: rulesFile }),
  };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';

/** The catalogs: `{ <tag>: { name, short?, messages } }`, one per readable assets/locales/<tag>.json. */
export function readLocales(dir) {
  const out = {};
  let names;
  // In order of the tags themselves, as every choice of a tag reads them [matchingTag].
  const tagOf = (n) => n.slice(0, -'.json'.length);
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort((a, b) => (tagOf(a) < tagOf(b) ? -1 : tagOf(a) > tagOf(b) ? 1 : 0)); } catch { return out; }
  for (const n of names) {
    const file = path.join(dir, n);
    const tag = canonicalTag(tagOf(n));
    if (!tag) { warn(`catalog ${file} is not named <language tag>.json; skipped`); continue; }
    let doc;
    try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { warn(`cannot read catalog ${file} (${err.message}); skipped`); continue; }
    if (!isObj(doc) || !isObj(doc.messages)) { warn(`catalog ${file} has no "messages" map; skipped`); continue; }
    const messages = {};
    for (const [k, v] of Object.entries(doc.messages)) if (isStr(v)) messages[k] = v;
    out[tag] = { name: isStr(doc.name) && doc.name ? doc.name : tag, ...(isStr(doc.short) && doc.short ? { short: doc.short } : {}), messages };
  }
  return out;
}

/** Tags of the label files `<name>.<tag>.json` beside `file`, with their paths. */
export function labelFiles(file) {
  const dir = path.dirname(file);
  const sourceName = path.basename(file);
  let names;
  try { names = fs.readdirSync(dir).sort(); } catch { return []; }
  return names
    .map((n) => ({ n, parsed: parseTranslationName(n) }))
    .filter(({ parsed }) => parsed && parsed.ext === '.json' && parsed.sourceName === sourceName)
    .map(({ n, parsed }) => ({ tag: parsed.tag, file: path.join(dir, n) }));
}

/**
 * The labels per language, reduced to what the page reads: the title, a
 * category's label by key, a tag's label by id, and a preset's name,
 * description and phase names by id, its phases by position. A tag holds the
 * fields of the label files it has alone (`title` and `categories` from the
 * view settings', `tags` from the tag rules', `presets` from the presets'), so
 * the page chooses each file's tag on its own.
 */
export function readLabels(sources) {
  const out = {};
  const entry = (tag) => (out[tag] ??= {});
  const read = (file) => {
    try {
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (isObj(doc)) return doc;
      warn(`label file ${file} is not a JSON object; skipped`);
    } catch (err) {
      warn(`cannot read label file ${file} (${err.message}); skipped`);
    }
    return null;
  };
  for (const { tag, file } of labelFiles(sources.view)) {
    const doc = read(file);
    if (!doc) continue;
    const e = entry(tag);
    e.title ??= null;
    if (isStr(doc.title)) e.title = doc.title;
    e.categories ??= {};
    if (isObj(doc.categories)) {
      for (const [key, c] of Object.entries(doc.categories)) {
        if (isStr(c?.label)) e.categories[key] = c.label;
      }
    }
  }
  for (const { tag, file } of labelFiles(sources.rules)) {
    const doc = read(file);
    if (!doc) continue;
    const e = entry(tag);
    e.tags ??= {};
    for (const t of Array.isArray(doc.tags) ? doc.tags : []) {
      if (isStr(t?.id) && isStr(t?.label)) e.tags[t.id] = t.label;
    }
  }
  for (const { tag, file } of labelFiles(sources.presets)) {
    const doc = read(file);
    if (!doc) continue;
    const e = entry(tag);
    e.presets ??= {};
    for (const p of Array.isArray(doc.presets) ? doc.presets : []) {
      if (!isStr(p?.id)) continue;
      const preset = {};
      if (isStr(p.name)) preset.name = p.name;
      if (isStr(p.description)) preset.description = p.description;
      if (Array.isArray(p.phases)) preset.phases = p.phases.map((ph) => (isStr(ph?.name) ? ph.name : null));
      e.presets[p.id] = preset;
    }
  }
  return out;
}

/**
 * The stored pipelines.json, read for a conditional update.
 * @returns {{ file:string, exists:boolean, valid:boolean, doc:object|null, etag:string|null, version:string|null, error:string|null }}
 *   version is `"<sha256 hex of the file's bytes>"`, `"none"` when no file exists,
 *   or null when it cannot be read; etag is the version of a valid file;
 *   an invalid file has no etag and no doc.
 */
export function readPipelinesState(stateDir) {
  const file = path.join(stateDir, PIPELINES_FILE);
  let bytes;
  try {
    bytes = fs.readFileSync(file);
  } catch (err) {
    if (err.code === 'ENOENT') return { file, exists: false, valid: true, doc: readLegacyPipelines(stateDir) ?? structuredClone(EMPTY_PIPELINES), etag: NO_FILE_ETAG, version: NO_FILE_ETAG, error: null };
    return { file, exists: true, valid: false, doc: null, etag: null, version: null, error: `cannot read ${file}: ${err.message}` };
  }
  const version = etagOf(bytes);
  let doc;
  try {
    doc = JSON.parse(bytes.toString('utf8'));
  } catch (err) {
    return { file, exists: true, valid: false, doc: null, etag: null, version, error: `${file} is not valid JSON (${err.message})` };
  }
  const checked = validatePipelines(doc);
  if (!checked.ok) return { file, exists: true, valid: false, doc: null, etag: null, version, error: `${file} is not a pipelines document: ${checked.error}` };
  // One no save could write again is reported, never shown as a document the page cannot save.
  const size = pipelinesBytes(checked.doc).length;
  if (size > PIPELINES_MAX_BYTES) return { file, exists: true, valid: false, doc: null, etag: null, version, error: `${file} is ${size} bytes as a save stores it, over the ${PIPELINES_MAX_BYTES / 1024 / 1024} MiB limit a save takes` };
  return { file, exists: true, valid: true, doc, etag: version, version, error: null };
}

// The file an atlas before 2.0.0 kept its pipelines in, under their former name.
export const LEGACY_PIPELINES_FILE = 'workflows.json';

/**
 * With no pipelines.json, the pipelines a workflows.json of an earlier atlas
 * holds, as a pipelines document; the first save writes them to
 * pipelines.json, and workflows.json is never written. One that cannot be
 * read as such a document is left as it is and gives null.
 */
function readLegacyPipelines(stateDir) {
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(path.join(stateDir, LEGACY_PIPELINES_FILE), 'utf8'));
  } catch {
    return null;
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Array.isArray(doc.workflows) || 'pipelines' in doc) return null;
  const { workflows, ...rest } = doc;
  const checked = validatePipelines({ ...rest, pipelines: workflows });
  if (!checked.ok || pipelinesBytes(checked.doc).length > PIPELINES_MAX_BYTES) return null;
  return checked.doc;
}

export const NO_FILE_ETAG = '"none"';
export function etagOf(bytes) { return `"${crypto.createHash('sha256').update(bytes).digest('hex')}"`; }

/**
 * Check a pipelines document against data-model.md. Unknown extra fields are
 * kept; a missing phase `note` becomes "".
 * @returns {{ ok: true, doc: object } | { ok: false, error: string }}
 */
export function validatePipelines(doc) {
  const fail = (error) => ({ ok: false, error });
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isStr = (v) => typeof v === 'string';
  if (!isObj(doc)) return fail('the document must be a JSON object');
  if (doc.version !== 1) return fail('"version" must be 1');
  if (doc.active !== null && !isStr(doc.active)) return fail('"active" must be a pipeline id or null');
  if (!Array.isArray(doc.pipelines)) return fail('"pipelines" must be a list');
  const ids = new Set();
  const pipelines = [];
  for (const [n, w] of doc.pipelines.entries()) {
    const at = `pipelines[${n}]`;
    if (!isObj(w)) return fail(`${at} must be an object`);
    if (!isStr(w.id) || !w.id) return fail(`${at}.id must be a non-empty string`);
    if (ids.has(w.id)) return fail(`${at}.id "${w.id}" is used twice`);
    ids.add(w.id);
    if (!isStr(w.name)) return fail(`${at}.name must be a string`);
    if (!Array.isArray(w.phases)) return fail(`${at}.phases must be a list`);
    const phaseIds = new Set();
    const phases = [];
    for (const [k, p] of w.phases.entries()) {
      const pat = `${at}.phases[${k}]`;
      if (!isObj(p)) return fail(`${pat} must be an object`);
      if (!isStr(p.id) || !p.id) return fail(`${pat}.id must be a non-empty string`);
      if (phaseIds.has(p.id)) return fail(`${pat}.id "${p.id}" is used twice in pipeline "${w.id}"`);
      phaseIds.add(p.id);
      if (!isStr(p.name)) return fail(`${pat}.name must be a string`);
      if (p.note !== undefined && !isStr(p.note)) return fail(`${pat}.note must be a string`);
      if (!Array.isArray(p.skills) || !p.skills.every(isStr)) return fail(`${pat}.skills must be a list of skill names`);
      phases.push({ ...p, note: p.note ?? '', skills: [...p.skills] });
    }
    pipelines.push({ ...w, phases });
  }
  if (doc.active !== null && !ids.has(doc.active)) return fail(`"active" names "${doc.active}", which is not a pipeline id`);
  return { ok: true, doc: { ...doc, version: 1, active: doc.active, pipelines } };
}

// The stored file's version as it stands now, as readPipelinesState gives it.
function storedVersion(file) {
  try {
    return etagOf(fs.readFileSync(file));
  } catch (err) {
    return err.code === 'ENOENT' ? NO_FILE_ETAG : null;
  }
}

/**
 * Write pipelines.json atomically (temp file, then rename), `check` throwing
 * where the save may no longer replace it: called immediately before the rename.
 * @returns {{ doc: object, etag: string }}
 */
function writePipelines(stateDir, doc, check) {
  fs.mkdirSync(stateDir, { recursive: true, mode: STATE_DIR_MODE });
  const file = path.join(stateDir, PIPELINES_FILE);
  const tmp = path.join(stateDir, `.${PIPELINES_FILE}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  const bytes = pipelinesBytes(doc);
  try {
    fs.writeFileSync(tmp, bytes, { mode: 0o600 });
    check();
    fs.renameSync(tmp, file);
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* the temp file may not exist */ }
    throw err;
  }
  return { doc, etag: etagOf(bytes) };
}

// The largest pipelines document a save takes, the page's and `pipelines --put`'s alike: far above any real one.
// It bounds the body sent and the document as stored, which is never smaller than the
// compact form the server returns, so a document read can always be saved again.
export const PIPELINES_MAX_BYTES = 1024 * 1024;

/** A validated pipelines document as pipelines.json stores it. */
export function pipelinesBytes(doc) {
  return Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

export const PIPELINES_LOCK_FILE = `${PIPELINES_FILE}.lock`;
const LOCK_WAIT_MS = 1000; // a save holds the lock for milliseconds
const LOCK_RETRY_MS = 20;
const UNKNOWN_HOLDER_MS = 10 * 60_000; // how long a lock stands where this machine cannot tell whether its holder runs

/** Thrown when another process holds the pipelines lock past the wait. */
export class LockBusyError extends Error {
  constructor(file) {
    super(`another skill-atlas server sharing this state folder is saving pipelines.json (${file} is held); save again in a moment`);
    this.code = 'ELOCKBUSY';
  }
}

/**
 * Run `fn` holding pipelines.json.lock in the state folder, so that the
 * version check and the write are one step among every process sharing it.
 * Waits up to LOCK_WAIT_MS while another holds it, takes over the lock of a
 * holder that has ended, and throws LockBusyError when it cannot be taken.
 * `fn` is given a check that throws LockBusyError once the lock is lost, to
 * call immediately before each change it makes.
 */
export function withPipelinesLock(stateDir, fn) {
  fs.mkdirSync(stateDir, { recursive: true, mode: STATE_DIR_MODE });
  const file = path.join(stateDir, PIPELINES_LOCK_FILE);
  const sleeper = new Int32Array(new SharedArrayBuffer(4));
  const deadline = Date.now() + LOCK_WAIT_MS;
  let token;
  while (!(token = takeLock(file))) {
    if (breakEndedLock(file)) continue;
    if (Date.now() >= deadline) throw new LockBusyError(file);
    Atomics.wait(sleeper, 0, 0, LOCK_RETRY_MS); // sleep without spinning
  }
  try {
    return fn(() => { if (!holdsLock(file, token)) throw new LockBusyError(file); });
  } finally {
    dropLock(file, token);
  }
}

// Make a lock file recording this process; its token, or null where one stands.
function takeLock(file) {
  const token = `${process.pid}.${crypto.randomBytes(8).toString('hex')}`;
  let fd;
  try {
    fd = fs.openSync(file, 'wx', 0o600);
  } catch (err) {
    if (err.code === 'EEXIST') return null;
    throw err;
  }
  try {
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, host: os.hostname(), time: new Date().toISOString(), token }));
  } catch (err) {
    fs.rmSync(file, { force: true }); // one naming no process would stand for minutes
    throw err;
  } finally {
    fs.closeSync(fd);
  }
  return token;
}

// What a lock file records; {} where it is gone or records nothing readable.
function lockRecord(file) {
  try {
    const record = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isObj(record) ? record : {};
  } catch {
    return {};
  }
}

const holdsLock = (file, token) => lockRecord(file).token === token;

// Removed only while it is still this holder's: a lock taken over is another's.
function dropLock(file, token) {
  try { if (holdsLock(file, token)) fs.rmSync(file, { force: true }); } catch { /* gone or another's */ }
}

// Whether a lock's holder has ended: a process of this machine that no longer
// runs or that made the lock before the machine started, and any other holder
// after UNKNOWN_HOLDER_MS. A running process of this machine keeps its lock
// however long it holds it: once resumed, it goes on from what it read before.
function lockEnded(file) {
  const { pid, host, time } = lockRecord(file);
  let made = Date.parse(time);
  if (Number.isNaN(made)) {
    try { made = fs.statSync(file).mtimeMs; } catch { return false; }
  }
  if (host !== os.hostname() || !Number.isSafeInteger(pid) || pid <= 0) return Date.now() - made > UNKNOWN_HOLDER_MS;
  if (made < Date.now() - os.uptime() * 1000) return true;
  // This process's own id on a lock from before it started was an earlier process's.
  if (pid === process.pid) return made < Date.now() - process.uptime() * 1000;
  try { process.kill(pid, 0); } catch (err) { return err.code === 'ESRCH'; }
  return false;
}

// Remove a lock whose holder has ended; true where it is gone. A live lock is
// never moved or removed: breakers take turns through a second lock beside it,
// and the one whose turn it is checks the lock again and removes it only while
// its holder has ended. Only a holder removes its own lock, and only a breaker
// an ended one's, so a lock seen ended in a turn is the one removed, and a lock
// another takes after that removal is seen live by every later turn.
function breakEndedLock(file) {
  if (!lockEnded(file)) return !fs.existsSync(file);
  const breaker = `${file}.break`;
  const token = takeLock(breaker);
  if (!token) {
    // Another breaks it now, or was ended inside its turn.
    if (lockEnded(breaker)) fs.rmSync(breaker, { force: true });
    return false;
  }
  try {
    if (!lockEnded(file)) return !fs.existsSync(file);
    if (!holdsLock(breaker, token)) return false;
    fs.rmSync(file, { force: true });
    return true;
  } finally {
    dropLock(breaker, token);
  }
}

// Thrown by a save's check where the stored file is no longer the version read.
class PipelinesChangedError extends Error {}

/**
 * Save a pipelines document as the server's PUT and `atlas.mjs pipelines
 * --put` do, one step among every process sharing the state folder: under
 * pipelines.json.lock, check the stored version, then validate and write,
 * the version and the lock checked again immediately before each rename.
 * @param {string} stateDir
 * @param {string} body the document's JSON text
 * @param {{ ifMatch?:string, replaceInvalid?:boolean }} conditions
 *   ifMatch: the etag of the version last read; replaceInvalid: set an
 *   invalid stored file aside and replace it
 * @returns {{ status:number, value:object, etag?:string }} the answer: status
 *   200 with the document written, else a refusal whose `value.error` names
 *   it: too-large, invalid-pipelines, not-invalid, precondition-required,
 *   changed, invalid-body or write-failed. Only `status` tells the two apart:
 *   a document may hold a field named `error` of its own.
 * @throws {LockBusyError} when another process holds the lock past the wait, or took it from this save
 */
export function savePipelines(stateDir, body, { ifMatch, replaceInvalid = false } = {}) {
  // The body as sent, and the document as it would be stored, under the one limit.
  const tooLarge = (size, as) => ({ status: 413, value: { error: 'too-large', message: `the pipelines document is ${size} bytes${as}, over the ${PIPELINES_MAX_BYTES / 1024 / 1024} MiB limit a save takes` } });
  const size = Buffer.byteLength(body, 'utf8');
  if (size > PIPELINES_MAX_BYTES) return tooLarge(size, '');
  const changed = (etag) => ({ status: 412, value: { error: 'changed', message: 'pipelines.json changed since it was read; reload it and apply the change again' }, etag });
  return withPipelinesLock(stateDir, (assertHeld) => {
    const cur = readPipelinesState(stateDir);
    if (replaceInvalid) {
      if (cur.valid) return { status: 409, value: { error: 'not-invalid', message: 'the stored pipelines.json is valid; send If-Match with its ETag instead' }, etag: cur.etag };
    } else {
      if (!cur.valid) return { status: 409, value: { error: 'invalid-pipelines', message: `${cur.error}; send X-Skill-Atlas-Replace-Invalid: 1 to set it aside and replace it`, path: cur.file } };
      if (ifMatch === undefined) return { status: 428, value: { error: 'precondition-required', message: 'send If-Match with the ETag of GET /api/pipelines' } };
      if (ifMatch !== cur.etag) return changed(cur.etag);
    }
    let doc;
    try {
      doc = JSON.parse(body);
    } catch (err) {
      return { status: 400, value: { error: 'invalid-body', message: `the body is not valid JSON: ${err.message}` } };
    }
    const checked = validatePipelines(doc);
    if (!checked.ok) return { status: 400, value: { error: 'invalid-body', message: `invalid pipelines document: ${checked.error}` } };
    const stored = pipelinesBytes(checked.doc).length;
    if (stored > PIPELINES_MAX_BYTES) return tooLarge(stored, ' as stored');
    // A process stopped since the check above may have lost its lock, and an editor takes none.
    let version = cur.version;
    const check = () => {
      if (storedVersion(cur.file) !== version) throw new PipelinesChangedError();
      assertHeld();
    };
    try {
      if (replaceInvalid && cur.exists) {
        setAsideInvalid(stateDir, check);
        version = NO_FILE_ETAG;
      }
      const written = writePipelines(stateDir, checked.doc, check);
      return { status: 200, value: written.doc, etag: written.etag };
    } catch (err) {
      if (err instanceof LockBusyError) throw err;
      if (err instanceof PipelinesChangedError) return changed(readPipelinesState(stateDir).etag);
      return { status: 500, value: { error: 'write-failed', message: `cannot write pipelines.json in ${stateDir}: ${err.message}` } };
    }
  });
}

/** Move an invalid pipelines.json aside as pipelines.invalid-<n>.json (first free n), `check` called immediately before. */
function setAsideInvalid(stateDir, check) {
  const file = path.join(stateDir, PIPELINES_FILE);
  for (let n = 1; ; n++) {
    const aside = path.join(stateDir, `pipelines.invalid-${n}.json`);
    if (fs.existsSync(aside)) continue;
    check();
    fs.renameSync(file, aside);
    return aside;
  }
}
