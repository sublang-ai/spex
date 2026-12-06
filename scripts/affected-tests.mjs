#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The suites a change reaches (release-34, release-43, DR-199): changed
// workspaces, known root tools, skill folders and guards/ select their owners
// and transitive dependents. Unknown root paths reach everything; documentation --
// docs/, specs/ and Markdown outside workspaces, skills/ and guards/ -- reaches nothing.
//
//   node scripts/affected-tests.mjs [--base <ref>] [--paths <file>] [--root <dir>]
//       prints {"docsOnly":bool,"all":bool,"workspaces":[...]}
//   ... --github-output
//       prints docs-only=true|false and affected=all|<folders>
//   ... --run [all|"<folders>"] [--part all|rest|"core <i>/<n>"]
//       runs the script tests, then the tests of everything or of each folder
//       with no explicit selection, documentation alone runs CLI tests, lint
//       and `spex verify` (DR-252);
//       a part runs a share of that on a runner of its own (DR-229)

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, resolve } from "node:path";

const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
// Exact ownership, never a blanket exemption for scripts/ or .github/.
// Unlisted tooling, including dependency and localization configuration,
// keeps the conservative fallback to every workspace (release-34).
const ROOT_OWNERS = new Map([
  ...[
    ".github/workflows/ci.yml",
    ".github/workflows/app-release.yml",
    ".github/workflows/release.yml",
    ".github/workflows/caches.yml",
    ".github/actions/download-caches/action.yml",
    "scripts/affected-tests.mjs",
    "scripts/affected-tests.test.mjs",
    "scripts/ci-verdict.mjs",
    "scripts/ci-workflow.test.mjs",
    "scripts/app-release-workflow.test.mjs",
    "scripts/prepush.sh",
    "scripts/merge-on-green.sh",
    "scripts/test-linux.sh",
    "scripts/linux-ci/Dockerfile",
    "scripts/release-notes.mjs",
    "scripts/release-notes.test.mjs",
    "scripts/smoke.mjs",
    "scripts/smoke.test.mjs",
    "scripts/install-smoke.mjs",
    "scripts/cli-smoke.mjs",
    "scripts/desktop-smoke.mjs",
    "scripts/migration-smoke.mjs",
    "scripts/desktop-runner.test.mjs",
    "scripts/source-launch.integration.test.mjs",
    "scripts/live-output.test.mjs",
    "scripts/inspection-browser-cache.test.mjs",
    "scripts/inspection-evidence.test.mjs",
    "scripts/skill-atlas.test.mjs",
  ].map((path) => [path, []]),
  ["scripts/start-desktop.mjs", ["apps/desktop"]],
  ["scripts/desktop-runner.mjs", ["apps/desktop"]],
  ["scripts/start-server.mjs", ["apps/server"]],
  ["scripts/storage-git.mjs", ["packages/core"]],
  ["scripts/native-approval-stage.mjs", ["packages/core"]],
  ["scripts/browser-preparation.ts", ["apps/desktop", "e2e"]],
]);
// Folders of the agent skills shipped from the repository, owned whole: the
// script tests check every skill, and the CLI owns the atlas's browser tests.
// A guard's files (DR-252) are owned whole too: the Guards step of CI and
// the documentation-alone run check them with `spex verify`, so they select
// no workspace.
// The longest listed folder holding a path owns it.
const ROOT_FOLDER_OWNERS = new Map([
  ["skills/skill-atlas/", ["packages/cli"]],
  ["skills/", []],
  ["guards/", []],
]);

/** The owners of a root path: its exact entry, else its longest listed folder's, else undefined. */
function rootOwners(path) {
  if (ROOT_OWNERS.has(path)) return ROOT_OWNERS.get(path);
  let best;
  for (const folder of ROOT_FOLDER_OWNERS.keys()) {
    if (path.startsWith(folder) && (best === undefined || folder.length > best.length)) best = folder;
  }
  return best === undefined ? undefined : ROOT_FOLDER_OWNERS.get(best);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Expands one workspace glob, `*` matching within a path segment, to the folders it names. */
function expand(root, pattern) {
  let folders = [""];
  for (const segment of pattern.replace(/\/+$/, "").split("/").filter(Boolean)) {
    const next = [];
    for (const folder of folders) {
      if (!segment.includes("*")) {
        next.push(posix.join(folder, segment));
        continue;
      }
      const matcher = new RegExp(`^${segment.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")}$`);
      const parent = join(root, folder);
      if (!isDirectory(parent)) continue;
      for (const entry of readdirSync(parent).sort()) {
        if (!entry.startsWith(".") && matcher.test(entry)) next.push(posix.join(folder, entry));
      }
    }
    folders = next;
  }
  return folders;
}

/** The root's workspaces: each existing folder holding a package.json, with its name and the workspaces it depends on. */
export function readWorkspaces(root) {
  const manifest = readJson(join(root, "package.json"));
  const globs = Array.isArray(manifest.workspaces) ? manifest.workspaces : manifest.workspaces?.packages ?? [];
  const found = new Map();
  for (const glob of globs) {
    for (const folder of expand(root, glob)) {
      const file = join(root, folder, "package.json");
      if (found.has(folder) || !existsSync(file)) continue;
      const pkg = readJson(file);
      found.set(folder, { folder, name: pkg.name, pkg });
    }
  }
  const byName = new Map([...found.values()].map((workspace) => [workspace.name, workspace.folder]));
  return [...found.values()].map(({ folder, name, pkg }) => {
    const dependsOn = new Set();
    for (const field of DEPENDENCY_FIELDS) {
      for (const dependency of Object.keys(pkg[field] ?? {})) {
        const target = byName.get(dependency);
        if (target && target !== folder) dependsOn.add(target);
      }
    }
    return { folder, name, dependsOn: [...dependsOn].sort() };
  });
}

/** Documentation: under docs/ or specs/, or a Markdown file outside every workspace, skills/ and guards/ -- a workspace's own Markdown is a fixture or a package readme and reaches the workspace. */
export function isDocumentation(path, workspaces = []) {
  if (path.startsWith("docs/") || path.startsWith("specs/")) return true;
  // A shipped skill's Markdown is the skill itself, checked by the script tests;
  // a guard's is one of its files, checked by `spex verify`.
  if (path.startsWith("skills/") || path.startsWith("guards/")) return false;
  return path.endsWith(".md") && !workspaces.some((workspace) => path.startsWith(`${workspace.folder}/`));
}

/** The reach of a list of changed paths over the root's workspaces. */
export function classify(root, paths) {
  const workspaces = readWorkspaces(root);
  const changed = new Set();
  let all = false;
  let docsOnly = paths.length > 0;
  for (const path of paths) {
    if (isDocumentation(path, workspaces)) continue;
    docsOnly = false;
    const owner = workspaces.find((workspace) => path.startsWith(`${workspace.folder}/`));
    if (owner) changed.add(owner.folder);
    else {
      const owners = rootOwners(path);
      if (owners === undefined || owners.some((folder) => !workspaces.some((workspace) => workspace.folder === folder))) all = true;
      else for (const folder of owners) changed.add(folder);
    }
  }
  // Every transitive dependent of a changed workspace is reached too.
  const dependents = new Map(workspaces.map((workspace) => [workspace.folder, []]));
  for (const workspace of workspaces) {
    for (const dependency of workspace.dependsOn) dependents.get(dependency).push(workspace.folder);
  }
  const reached = new Set(changed);
  const queue = [...changed];
  while (queue.length > 0) {
    for (const dependent of dependents.get(queue.shift())) {
      if (reached.has(dependent)) continue;
      reached.add(dependent);
      queue.push(dependent);
    }
  }
  return { docsOnly, all, workspaces: [...reached].sort() };
}

/** Tracked changes against the merge base, both sides of a rename, and untracked files outside Git's ignores. */
export function changedPaths(root, base) {
  const output = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", "--merge-base", base], { cwd: root, encoding: "utf8" });
  const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" });
  return [...new Set(`${output}${untracked}`.split("\0").filter(Boolean))].sort();
}

function readPathsFile(file) {
  return readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** The value `--github-output` writes for `affected`. */
export function affectedValue(result) {
  return result.all ? "all" : result.workspaces.join(" ");
}

/** The workspace whose suite runs in parts on runners of their own (release-34, DR-229). */
export const CORE = "packages/core";

/**
 * The commands `--run` runs for an `affected` value -- `all`, or space-separated
 * folders, empty for none -- and a part of that work:
 * - `all`, the default: the script tests, then every selected suite;
 * - `rest`: the script tests, then every selected suite but the core's;
 * - `core <i>/<n>`: the core's suite alone, where selected, its runner taking
 *   the i-th of n parts of its files (SPEX_TEST_SHARD).
 * `folders` names every workspace, in order, for `all` with the `rest` part.
 */
export function commandsFor(affected, part = "all", folders = []) {
  const everything = affected.trim() === "all";
  const selected = everything ? folders : affected.split(/\s+/).filter(Boolean);
  if (part === "all") {
    const commands = [["run", "test:scripts"]];
    if (everything) commands.push(["test", "--workspaces", "--if-present"]);
    else for (const folder of selected) commands.push(["test", "-w", folder, "--if-present"]);
    return commands;
  }
  if (part === "rest") {
    return [["run", "test:scripts"], ...selected.filter((folder) => folder !== CORE).map((folder) => ["test", "-w", folder, "--if-present"])];
  }
  if (corePart(part) !== undefined) return everything || selected.includes(CORE) ? [["test", "-w", CORE, "--if-present"]] : [];
  throw new Error(`unknown part: ${part}`);
}

/** The `<i>/<n>` of a `core <i>/<n>` part, undefined for any other. */
function corePart(part) {
  const match = /^core ([1-9]\d*)\/([1-9]\d*)$/.exec(part);
  return match && Number(match[1]) <= Number(match[2]) ? `${match[1]}/${match[2]}` : undefined;
}

function runCommand(root, executable, args, env = {}) {
  const label = executable === process.execPath ? "node" : executable;
  console.log(`affected-tests: ${label} ${args.join(" ")}`);
  const result = spawnSync(executable, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env }, shell: executable === "npm" && process.platform === "win32" });
  if (result.error) {
    console.error(`affected-tests: ${label} could not start: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function run(root, commands, env = {}) {
  for (const args of commands) {
    const status = runCommand(root, "npm", args, env);
    if (status !== 0) return status;
  }
  return 0;
}

function parseArgs(argv) {
  const options = { base: "origin/main", paths: undefined, root: resolve(import.meta.dirname, ".."), githubOutput: false, run: false, runValue: undefined, part: "all" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      i += 1;
      return argv[i];
    };
    if (arg === "--base") options.base = value();
    else if (arg === "--paths") options.paths = value();
    else if (arg === "--root") options.root = resolve(value());
    else if (arg === "--github-output") options.githubOutput = true;
    else if (arg === "--part") options.part = value();
    else if (arg === "--run") {
      options.run = true;
      // An argument that is an empty string means none; no argument means compute it.
      if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        i += 1;
        options.runValue = argv[i];
      }
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function main(argv) {
  const options = parseArgs(argv);
  const compute = () => classify(options.root, options.paths === undefined ? changedPaths(options.root, options.base) : readPathsFile(options.paths));
  if (options.run) {
    let affected = options.runValue;
    if (affected === undefined) {
      const result = compute();
      if (result.docsOnly) {
        console.log("affected-tests: documentation alone runs the CLI tests, spec lint and guards");
        // A guard reads its items from specs/, so a change there runs the guards too (DR-252).
        return run(options.root, [["test", "-w", "packages/cli"]])
          || runCommand(options.root, process.execPath, ["packages/cli/dist/cli.js", "lint"])
          || runCommand(options.root, process.execPath, ["packages/cli/dist/cli.js", "verify"]);
      }
      affected = affectedValue(result);
      console.log(`affected-tests: the change reaches ${affected === "" ? "no workspace" : affected}`);
    }
    const commands = commandsFor(affected, options.part, readWorkspaces(options.root).map((workspace) => workspace.folder));
    const shard = corePart(options.part);
    return run(options.root, commands, shard === undefined ? {} : { SPEX_TEST_SHARD: shard });
  }
  const result = compute();
  if (options.githubOutput) {
    console.log(`docs-only=${result.docsOnly}`);
    console.log(`affected=${affectedValue(result)}`);
  } else {
    console.log(JSON.stringify(result));
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`affected-tests: ${error.message}`);
    process.exitCode = 2;
  }
}
