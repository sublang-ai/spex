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

import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import {
  compareVersions,
  FormatError,
  isPackageName,
  matchingVersions,
  packageNameRefusal,
  parseManifestText,
  parseRequirement,
  publicationIssues,
  RegistryError,
  type RegistryClient,
  type ReleaseManifest,
  type Requests,
} from "../lib/environment/index.js";
import { capturePublication } from "../lib/environment/archive.js";
import { manifestMapping, readReleaseFolderData, ReleaseLayoutError } from "../lib/environment/release.js";
import { registryOption } from "./auth-target.js";
import { actualPath, managedSource, within } from "../lib/environment/source-path.js";
import { Environment, isDirectory, missingRequestedFolder, releaseRefusal, requestedPath, shown, skillDescriptionWarnings } from "./environment.js";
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
      const name = `${org}/${pkg}`;
      if (!isPackageName(name)) continue;
      if (lstatSync(join(base, org, pkg, "meta.yaml"), { throwIfNoEntry: false })?.isFile()) out.push(name);
    }
  }
  return out;
}

/** Read only an authored project manifest for an argument hint. Never
 * turn a mistaken argument into permission to publish that folder. */
function localManifest(root: string, folder: string): ReleaseManifest | null {
  if (folder === root || !within(root, folder) || !within(actualPath(root), actualPath(folder)) || managedSource(root, folder)) return null;
  const file = join(folder, "meta.yaml");
  try {
    if (!lstatSync(file).isFile()) return null;
    return parseManifestText(readFileSync(file, "utf8")).manifest;
  } catch { return null; }
}

function publicationName(root: string, requests: Requests | null, argument: string | undefined, override?: string): string {
  const preview = (pkg: string) => `spex publish ${pkg}${override ? ` --registry ${override}` : ""} --dry-run`;
  if (argument === undefined) {
    const found = developed(root);
    if (found.length === 1) return found[0]!;
    if (found.length > 1) throw new Refusal(`spex-packages/ holds ${found.length} packages: ${found.join(", ")} — name one: spex publish <org>/<pkg>`);
    const paths = Object.keys(requests?.packages ?? {}).filter((pkg) => requestedPath(requests, pkg) !== undefined).sort();
    if (paths.length) throw new Refusal(`no package in spex-packages/ here — name a path request from spex.yaml: ${paths.map(preview).join(" or ")}`);
    throw new Refusal("no package in spex-packages/ here — spex export <org>/<pkg> --spec <file> | --skill <folder> builds one");
  }
  if (isPackageName(argument)) return argument;
  const prefix = /^([^@]+)@[^/]*$/.exec(argument)?.[1];
  const versioned = isPackageName(prefix) ? prefix : undefined;
  const selected = (name: string) => resolve(root, requestedPath(requests, name) ?? `spex-packages/${name}`);
  const folder = versioned ? selected(versioned) : resolve(argument);
  const manifest = localManifest(root, folder);
  const name = versioned ?? (manifest && `${manifest.org}/${manifest.name}`);
  if (!name) throw new Refusal(packageNameRefusal(argument));
  const path = shown(root, folder);
  const version = manifest ? ` (${manifest.version})` : "";
  const cause = versioned ? "publish takes no version argument" : "publish takes a package name";
  const fix = actualPath(selected(name)) === actualPath(folder) ? "" : `set the path for ${name} in spex.yaml to ${path}, then `;
  throw new Refusal(`${cause}. The version comes from ${path}/meta.yaml${version} — ${fix}${preview(name)}`);
}

const issuesText = (issues: readonly { path?: string; message: string }[]): string =>
  issues.map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message)).join("; ");

/** A migrated copy keeps the original's identity. Check only the sibling
 * manifest before suggesting replacement, regardless of the copy's name. */
function legacySibling(folder: string, original: string, held: string): boolean {
  if (folder === original || dirname(folder) !== dirname(original)) return false;
  const meta = join(original, "meta.yaml");
  try {
    if (!lstatSync(original).isDirectory() || !lstatSync(meta).isFile()) return false;
    const raw = manifestMapping(readFileSync(meta), []);
    const [org, name] = held.split("/");
    return raw?.format === 2 && raw.org === org && raw.name === name;
  } catch { return false; }
}

/** Read indexes only after the rights check. These hints share one
 * time budget and never decide whether the registry accepts the upload. */
async function publicationAdvice(client: RegistryClient, registry: string, manifest: ReleaseManifest): Promise<void> {
  const pkg = `${manifest.org}/${manifest.name}`;
  const { version, dependencies } = manifest;
  const names = Object.keys(dependencies);
  if (version.includes("+")) names.unshift(pkg);
  if (!names.length) return;
  const signal = AbortSignal.timeout(3000);
  for (const name of names) {
    let versions;
    try {
      signal.throwIfAborted();
      versions = (await client.index(name, signal)).versions;
    } catch (error) {
      if (error instanceof RegistryError && error.status === 404 && error.code === "not_found") {
        if (name !== pkg) console.error(`Warning: dependency ${name}@${dependencies[name]} may be missing or private at ${registry}. Check the name and access before consumers install it.`);
      } else {
        console.error(`Warning: could not check ${name} at ${registry}. Retry the dry run to check the listed versions.`);
      }
      continue;
    }
    if (name === pkg) {
      const tie = versions.find((entry) => entry.version !== version && compareVersions(entry.version, version) === 0);
      if (tie) console.error(`Warning: ${pkg} ${version} has the same precedence as ${tie.version}. Matching ignores build metadata, even for exact requests. Raise the patch version to distinguish the releases.`);
      continue;
    }
    const requirement = parseRequirement(dependencies[name]!);
    const { compatible } = matchingVersions(versions, [requirement]);
    if (!compatible.some((entry) => !entry.suppressed && (!entry.yanked || requirement.op === "exact"))) {
      console.error(`Warning: dependency ${name}@${requirement.raw} has no matching active format 3 release at ${registry}. Check dependencies in meta.yaml or publish a compatible version.`);
    }
  }
}

export const publish: Command = async (args) => {
  const { values, positionals } = parsed("publish", args, {
    registry: { type: "string" },
    "dry-run": { type: "boolean" },
  }, { min: 0, max: 1 });
  const dryRun = values["dry-run"] === true;
  const override = values.registry === undefined ? undefined : registryOption(values.registry);
  const env = new Environment();
  const requests = env.readRequests()?.requests ?? null;
  const instance = override ?? env.registryOf(requests).origin;
  const login = `spex login --registry ${instance}`;
  const name = publicationName(env.root, requests, positionals[0], override);

  // The folder: the one spex.yaml adds that name from, else
  // spex-packages/<org>/<pkg>/ under the root (environments-59).
  const requested = requestedPath(requests, name);
  const path = requested ?? `spex-packages/${name}`;
  const folder = resolve(env.root, path);
  const inside = relative(env.root, folder);
  if (inside === "" || isAbsolute(inside) || inside.split(sep).includes("..")) throw new Refusal(`${path} lies outside this project folder, ${env.root} — keep the package inside it`);
  if (managedSource(env.root, path)) throw new Refusal(`${name}: ${path} is in .spex/, managed by Spex — use a project folder outside .spex/`);
  if (!isDirectory(folder)) {
    if (requested !== undefined) throw new Refusal(missingRequestedFolder(name, path));
    throw new Refusal(`no folder for ${name} at ${path} — spex export ${name} --spec <file> | --skill <folder> builds one`);
  }

  // A folder whose meta.yaml names another package uploads nothing
  // (environments-74).
  const another = (held: string): Refusal => {
    const original = requestedPath(requests, held) ?? `spex-packages/${held}`;
    if (legacySibling(folder, resolve(env.root, original), held)) {
      return new Refusal(`${name} selects ${path}, which holds ${held} in format 3 — review this copy, then replace ${original} with it. Republish at a new version.`);
    }
    return env.releaseNameRefusal("publish", requests, name, held, override);
  };
  const invalidRelease = (error: FormatError): Refusal =>
    error instanceof ReleaseLayoutError && error.packageName !== name
      ? another(error.packageName) : releaseRefusal(path, error.issues);

  const { manifest, files, data } = await readReleaseFolderData(folder, { publication: true }).catch((error: unknown) => {
    if (error instanceof FormatError) throw invalidRelease(error);
    throw new Refusal(error instanceof Error ? error.message : String(error));
  });
  const held = `${manifest.org}/${manifest.name}`;
  if (held !== name) throw another(held);
  const missing = publicationIssues(manifest);
  if (missing.length > 0) throw new Refusal(`${path} cannot be published: ${issuesText(missing)} — add it to its meta.yaml`);

  const registryName = await env.registryName(instance);
  const publication = { origin: instance, scope: "registry", operation: "publish", path: shown(env.root, folder) } as const;
  const signedIn = (await env.tokenAt(instance).catch(() => "")) !== null;
  if (!dryRun && !signedIn) {
    throw new Refusal(`not signed in at ${registryName} to publish — ${login}, then retry`);
  }
  if (signedIn) {
    try {
      await env.registryClientAt(instance).checkPublishOrg(held);
    } catch (error) {
      throw await env.registryRefusal(error, { ...publication, version: manifest.version });
    }
  }

  const announce = (version: string): void => console.log(`Publishing ${held}@${version} to ${registryName}`);
  if (dryRun) {
    announce(manifest.version);
    for (const warning of skillDescriptionWarnings(path, data)) console.error(warning);
    if (signedIn) await publicationAdvice(env.registryClientAt(instance), registryName, manifest);
    if (!signedIn) console.log(`Org not checked — sign in to ${registryName} with ${login} to check publishing rights`);
    const total = files.reduce((sum, file) => sum + file.size, 0);
    console.log([
      "Files (dry run, nothing published):",
      ...files.map(({ path, size }) => `  ${path}  ${size} ${size === 1 ? "byte" : "bytes"}`),
      `Total: ${files.length} files, ${total} bytes before packaging`,
      signedIn ? "Local files validated and publishing rights checked." : "Local files validated.",
      "On upload, the registry checks size limits, the file count and whether this version already exists.",
    ].join("\n"));
    return;
  }
  const registry = env.registryAt(instance);
  let version = manifest.version;
  try {
    // The release uploaded is the one captured here, its name checked
    // again, so a meta.yaml rewritten since it was read sends nothing
    // naming another package (environments-59, environments-74).
    const { prepared: captured, data: uploadingFiles } = await capturePublication(folder);
    const uploading = `${captured.manifest.org}/${captured.manifest.name}`;
    if (uploading !== name) throw another(uploading);
    // The version named is the one uploaded, whatever the first reading
    // held (cli-9).
    announce(captured.manifest.version);
    for (const warning of skillDescriptionWarnings(path, uploadingFiles)) console.error(warning);
    await publicationAdvice(env.registryClientAt(instance), registryName, captured.manifest);
    version = captured.manifest.version;
    await registry.publish(name, version, captured.archive);
  } catch (error) {
    if (error instanceof FormatError) throw invalidRelease(error);
    throw await env.registryRefusal(error, { ...publication, version });
  }
  // The package's page at the registry.
  console.log(`Published: ${registry.url}/${held}`);
};

