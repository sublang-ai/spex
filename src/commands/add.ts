// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex add <org>/<pkg>[@<version>]` and `spex add <org>/<pkg> --path
// <folder>` (cli-2, environments-65): resolve the proposed request
// before saving it, install the packages, then report what changed.

import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import {
  compareVersions,
  FormatError,
  isPackageName,
  isVersion,
  matchingVersions,
  parseRequirement,
  packageNameRefusal,
  readReleaseFolder,
  parseVersion,
  requestIssues,
  type Request,
} from "../lib/environment/index.js";
import { actualPath, Environment, incompatibleReleases, legacyFolder } from "./environment.js";
import { editLines, leftToAppLines, missingPathLines, settle, type RequestEdit } from "./settle.js";
import { parsed, Refusal, type Command } from "./run.js";
import { versionFailure } from "./versions.js";

/** Resolve, install and export, then say what was added, updated or
 * removed, with where each package's skills went. */
export async function settleAndTell(env: Environment, edit: RequestEdit): Promise<void> {
  const settled = await settle(env, "resolve", edit);
  if (settled === null) return;
  const lines = editLines(env.root, settled, edit);
  if (lines.length === 0) {
    if (settled.lockWritten) lines.push("Updated spex.lock");
    if (!settled.install.unchanged) lines.push("Reinstalled packages");
    if (settled.exported.changed) lines.push("Updated package placements");
  }
  lines.push(...missingPathLines(settled), ...leftToAppLines(env.root, settled));
  if (lines.length === 0) lines.push("Nothing changed.");
  console.log([...lines, ...settled.warnings].join("\n"));
}

/** Why a folder given by `--path` holds no package of `name`, or
 * nothing: no folder there, no `meta.yaml`, one that cannot be read, or
 * another package's (cli-2). */
async function folderRefusal(root: string, path: string, given: string, name: string): Promise<void> {
  const dir = join(root, ...path.split("/"));
  if (!existsSync(dir)) throw new Refusal(`--path ${given}: no folder there — give the folder holding the package's meta.yaml`);
  const file = join(dir, "meta.yaml");
  if (!existsSync(file)) throw new Refusal(`--path ${given} has no meta.yaml, so it is no package — spex export ${name} --spec <file> | --skill <folder> builds one`);
  const { manifest } = await readReleaseFolder(dir).catch((error: Error) => {
    if (error instanceof FormatError && error.legacyRelease) throw legacyFolder(given);
    const cause = error instanceof FormatError
      ? error.issues.map(({ path, message }) => path ? `${path}: ${message}` : message).join("; ")
      : "cannot read the folder";
    throw new Refusal(`--path ${given}: ${cause} — fix the package, then retry`);
  });
  const found = `${manifest.org}/${manifest.name}`;
  if (found !== name) throw new Refusal(`--path ${given} holds ${found}, not ${name} — spex add ${found} --path ${given}`);
}

/** The newest listed version that is no prerelease and is neither yanked
 * nor suppressed. */
function newestRelease(versions: { version: string; format: number; yanked: boolean; suppressed: boolean }[]): string | undefined {
  return versions
    .filter((entry) => isVersion(entry.version) && !entry.yanked && !entry.suppressed && parseVersion(entry.version).prerelease.length === 0)
    .map((entry) => entry.version)
    .sort((a, b) => compareVersions(b, a))[0];
}

export const add: Command = async (args) => {
  const { values, positionals } = parsed("add", args, { path: { type: "string" } }, { min: 1, max: 1 });
  const spec = positionals[0]!;
  const at = spec.indexOf("@");
  const name = at < 0 ? spec : spec.slice(0, at);
  const version = at < 0 ? undefined : spec.slice(at + 1);
  if (!isPackageName(name)) throw new Refusal(packageNameRefusal(name));
  if (version !== undefined && values.path !== undefined) throw new Refusal("a version and --path together — give one");

  const env = new Environment();
  const read = env.readRequests();
  env.readLock();
  let request: Request;
  if (values.path !== undefined) {
    // The folder as given from here, recorded relative to the root.
    // The two compare as text where spelled alike, else as the file
    // system spells them, so a short name and its long one are one.
    const out = (path: string): boolean => path === "" || isAbsolute(path) || path === ".." || path.startsWith(`..${sep}`);
    let inside = relative(env.root, resolve(values.path));
    const real = relative(actualPath(env.root), actualPath(resolve(values.path)));
    if (out(inside) || out(real)) inside = real;
    if (out(inside)) throw new Refusal(`--path ${values.path} leads out of this project folder, ${env.root} — use a folder inside it`);
    request = { path: inside.split(sep).join("/") };
    await folderRefusal(env.root, request.path, values.path, name);
  } else {
    if (version !== undefined) {
      const malformed = requestIssues(name, { version });
      if (malformed.length > 0) throw new Refusal(malformed.map((issue) => issue.message).join("; "));
    }
    const target = env.registryOf(read?.requests ?? null);
    let versions;
    try {
      versions = (await env.registryAt(target.origin).index(name)).versions;
    } catch (error) {
      throw await env.registryRefusal(error, { origin: target.origin, scope: target.scope });
    }
    const { compatible, incompatible } = matchingVersions(versions, version ? [parseRequirement(version)] : []);
    if (version !== undefined) {
      if (!compatible.length && incompatible.length) throw incompatibleReleases(name, incompatible);
      request = { version };
    } else {
      const newest = newestRelease(compatible);
      if (!newest && incompatible.length) throw incompatibleReleases(name, incompatible);
      if (newest === undefined) throw new Refusal(await versionFailure(env, target.origin, name, compatible));
      request = { version: `^${newest}` };
    }
  }
  const issues = requestIssues(name, request);
  if (issues.length > 0) throw new Refusal(issues.map((issue) => issue.message).join("; "));
  await settleAndTell(env, { prior: read, name, request, bare: version === undefined && values.path === undefined });
};
