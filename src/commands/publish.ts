// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex publish [<org>/<pkg>] [--registry <url>] [--dry-run]` (cli-9):
// publish a package's folder — the folder `spex.yaml` adds that name
// from, else `spex-packages/<org>/<pkg>/` under the root, and with no
// name the one package under `spex-packages/` — to the registry selected
// for this command as the account signed in there for publishing. It says what
// it publishes to which registry, by the registry's name (cli-22); a dry
// run lists the declared files and publishes nothing; a publish prints
// the package's page at the registry. Every refusal comes before
// anything is sent.

import { readdirSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import {
  FormatError,
  isPackageName,
  isPathRequest,
  packageNameRefusal,
  preparePublication,
  publicationIssues,
  readReleaseFolder,
  type ReleaseManifest,
} from "../lib/environment/index.js";
import { registryOption } from "./auth-target.js";
import { Environment, isDirectory, legacyFolder, refuseInvalidManifestYaml } from "./environment.js";
import { parsed, Refusal, type Command } from "./run.js";

/** Every package folder under `spex-packages/`: `<org>/<pkg>` names of
 * the folders two levels down holding `meta.yaml`. */
function developed(root: string): string[] {
  const out: string[] = [];
  const base = join(root, "spex-packages");
  const entries = (dir: string): string[] => {
    try { return readdirSync(dir).filter((entry) => !entry.startsWith(".") && isDirectory(join(dir, entry))).sort(); } catch { return []; }
  };
  for (const org of entries(base)) {
    for (const pkg of entries(join(base, org))) {
      if (isPackageName(`${org}/${pkg}`)) out.push(`${org}/${pkg}`);
    }
  }
  return out;
}

const issuesText = (issues: readonly { path?: string; message: string }[]): string =>
  issues.map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message)).join("; ");

export const publish: Command = async (args) => {
  const { values, positionals } = parsed("publish", args, {
    registry: { type: "string" },
    "dry-run": { type: "boolean" },
  }, { min: 0, max: 1 });
  const dryRun = values["dry-run"] === true;
  const override = values.registry === undefined ? undefined : registryOption(values.registry);
  const env = new Environment();
  const read = env.readRequests();
  const instance = override ?? env.registryOf(read?.requests ?? null).origin;
  const login = `spex login --registry ${instance}`;
  let name = positionals[0];
  if (name === undefined) {
    const found = developed(env.root);
    if (found.length === 0) throw new Refusal("no package in spex-packages/ here — spex export <org>/<pkg> --spec <file> | --skill <folder> builds one");
    if (found.length > 1) throw new Refusal(`spex-packages/ holds ${found.length} packages: ${found.join(", ")} — name one: spex publish <org>/<pkg>`);
    name = found[0]!;
  }
  if (!isPackageName(name)) throw new Refusal(packageNameRefusal(name));

  // The folder: the one spex.yaml adds that name from, else
  // spex-packages/<org>/<pkg>/ under the root (environments-59).
  const request = read?.requests.packages[name];
  const path = request !== undefined && isPathRequest(request) ? request.path : `spex-packages/${name}`;
  const folder = resolve(env.root, path);
  const inside = relative(env.root, folder);
  if (inside === "" || isAbsolute(inside) || inside.split(sep).includes("..")) throw new Refusal(`${path} lies outside this project folder, ${env.root} — keep the package inside it`);
  if (!isDirectory(folder)) throw new Refusal(`no folder for ${name} at ${path} — spex export ${name} --spec <file> | --skill <folder> builds one`);

  let manifest: ReleaseManifest;
  let files: string[];
  try {
    const release = await readReleaseFolder(folder);
    manifest = release.manifest;
    files = release.files.map((file) => file.path).sort();
  } catch (error) {
    if (error instanceof FormatError) {
      refuseInvalidManifestYaml(path, error.issues);
      if (error.legacyRelease) throw legacyFolder(path);
      throw new Refusal(`${path} is not a package: ${issuesText(error.issues)} — fix it, then retry`);
    }
    throw new Refusal(error instanceof Error ? error.message : String(error));
  }
  // A folder whose meta.yaml names another package uploads nothing
  // (environments-74).
  const another = (held: string): Refusal => new Refusal(`${path} holds ${held}, not ${name} — fix the name in its meta.yaml, or publish ${held}`);
  const held = `${manifest.org}/${manifest.name}`;
  if (held !== name) throw another(held);
  const missing = publicationIssues(manifest);
  if (missing.length > 0) throw new Refusal(`${path} cannot be published: ${issuesText(missing)} — add it to its meta.yaml`);

  const registryName = await env.registryName(instance);
  const signedIn = (await env.tokenAt(instance).catch(() => "")) !== null;
  if (!dryRun && !signedIn) {
    throw new Refusal(`not signed in at ${registryName} to publish — ${login}, then retry`);
  }
  if (signedIn) {
    try {
      await env.registryClientAt(instance).checkPublishOrg(held);
    } catch (error) {
      throw await env.registryRefusal(error, { origin: instance, scope: "registry", operation: "publish", version: manifest.version });
    }
  }

  console.log(`Publishing ${held}@${manifest.version} to ${registryName}`);
  if (dryRun) {
    if (!signedIn) console.log(`Org not checked — sign in to ${registryName} with ${login} to check publishing rights`);
    console.log(["Files (dry run, nothing published):", ...files.map((file) => `  ${file}`)].join("\n"));
    return;
  }
  const registry = env.registryAt(instance);
  let version = manifest.version;
  try {
    // The release uploaded is the one captured here, its name checked
    // again, so a meta.yaml rewritten since it was read sends nothing
    // naming another package (environments-59, environments-74).
    const captured = await preparePublication(folder);
    const uploading = `${captured.manifest.org}/${captured.manifest.name}`;
    if (uploading !== name) throw another(uploading);
    version = captured.manifest.version;
    await registry.publish(name, version, captured.archive);
  } catch (error) {
    if (error instanceof FormatError) {
      refuseInvalidManifestYaml(path, error.issues);
      if (error.legacyRelease) throw legacyFolder(path);
    }
    throw await env.registryRefusal(error, { origin: instance, scope: "registry", operation: "publish", version });
  }
  // The package's page at the registry.
  console.log(`Published: ${registry.url}/${held}`);
};

