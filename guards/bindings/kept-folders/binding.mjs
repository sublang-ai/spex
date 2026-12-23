// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The module of the binding kept-folders: the person's things put at
// <folder>/<guard>, and runs of the built CLI's `spex verify --output
// <folder> <guard>` in a project of its own outside <folder>.

import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The CLI as the binding's command built it in the copy.
const CLI = fileURLToPath(new URL("../../../dist/cli.js", import.meta.url));

// The guard of the project the runs check. It has no translation yet,
// so a run prepares <folder>/<guard>, leaves the report file there and
// stops, with no Java.
const GUARD = "x-2";
const MARK = "Kept by spex verify.";
// The first line `text` names; 0 is no file at all.
const FIRST = [null, "The person's notes on this guard.", `${MARK} And the person's notes.`, MARK];

const SPEC = `# x

## Intent

A project whose one guard has no translation yet.

## External Behavior

#### x-1

When a run starts, the system shall keep its folder.

## Verification

#### x-2

When \`spex verify\` checks runs, it shall find that the code keeps its folder [[x-1](#x-1)], reading the rule by these cases:

- permitted — kept: a run keeps it;
- forbidden — lost: a run loses it.
`;

const GUARD_FILE = `format: 1
binding: b
limits: { seconds: 60 }
cases:
  - case: kept
    steps:
      - event: run
        effect: { lost: false }
  - case: lost
    steps:
      - event: run
        effect: { lost: true }
`;

const BINDING = `format: 1
events:
  run:
    effect: { lost: bool }
files:
  - specs
`;

function put(path, text) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

// A fresh state for one sequence: a project with the one guard, the
// folder named after --output, empty, and nothing at <folder>/<guard>.
export function start() {
  const root = mkdtempSync(join(tmpdir(), "spex-guard-kept-"));
  const project = join(root, "project");
  put(join(project, "specs", "packages", "x.md"), SPEC);
  put(join(project, "guards", GUARD, "guard.yaml"), GUARD_FILE);
  put(join(project, "guards", "bindings", "b", "binding.yaml"), BINDING);
  const keep = join(root, "keep");
  mkdirSync(keep);
  return { root, project, keep, entry: join(keep, GUARD), elsewhere: join(root, "elsewhere") };
}

// What stands at `path`, links not followed, each entry of a folder in
// name order: null where nothing stands there. Each entry is told by
// its number on the file system and the time it was made or last
// changed too, so that an entry removed and made again with the same
// bytes is told apart from the one that stood; reading changes none.
function describe(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false, bigint: true });
  if (stat === undefined) return null;
  const id = `${stat.ino}:${stat.birthtimeNs}:${stat.ctimeNs}`;
  if (stat.isSymbolicLink()) return { id, link: readlinkSync(path) };
  if (stat.isDirectory()) {
    const entries = {};
    for (const name of readdirSync(path).sort()) entries[name] = describe(join(path, name));
    return { id, folder: entries };
  }
  if (stat.isFile()) return { id, file: readFileSync(path).toString("base64") };
  return { id, other: String(stat.mode) };
}

export const events = {
  // The person removes what stands at <folder>/<guard> and puts a
  // folder of theirs there, or a link to one elsewhere.
  stand(state, { folderlink, marklink, text }) {
    rmSync(state.entry, { recursive: true, force: true });
    rmSync(state.elsewhere, { recursive: true, force: true });
    mkdirSync(state.elsewhere);
    const folder = folderlink ? join(state.elsewhere, "folder") : state.entry;
    mkdirSync(folder);
    writeFileSync(join(folder, "mine.txt"), "A file of the person's.\n");
    const body = FIRST[text] === null ? null : `${FIRST[text]}\nA second line.\n`;
    if (marklink) {
      const target = join(state.elsewhere, "mark.txt");
      if (body !== null) writeFileSync(target, body);
      symlinkSync(target, join(folder, "spex-verify.txt"), "file");
    } else if (body !== null) {
      writeFileSync(join(folder, "spex-verify.txt"), body);
    }
    if (folderlink) symlinkSync(folder, state.entry, "dir");
  },

  // One run of the built CLI. What stood at <folder>/<guard>, and what
  // the person keeps elsewhere for a link there to lead to, is read
  // before and after it.
  run(state) {
    const stood = describe(state.entry);
    const before = JSON.stringify({ stood, elsewhere: describe(state.elsewhere) });
    const ran = spawnSync(process.execPath, [CLI, "verify", "--output", state.keep, GUARD], {
      cwd: state.project,
      // Git finds no repository above the project: the project is the
      // folder the run is started in.
      env: { ...process.env, GIT_CEILING_DIRECTORIES: state.root },
      encoding: "utf8",
    });
    if (ran.error) throw ran.error;
    // A CLI from before the option's name was --output refuses every run
    // and touches nothing: that says nothing of the rule.
    if (ran.stderr.includes("unknown option")) throw new Error(ran.stderr);
    // The guard has no translation, or --output is refused: either way
    // the run ends with status 1 (review.md).
    if (ran.status !== 1) {
      throw new Error(`spex verify ended with ${ran.status ?? ran.signal}: ${ran.stderr}`);
    }
    const after = JSON.stringify({ stood: describe(state.entry), elsewhere: describe(state.elsewhere) });
    return { gone: stood !== null && before !== after };
  },
};

export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
