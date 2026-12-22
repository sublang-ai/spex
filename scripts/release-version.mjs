// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Release metadata only: no dependency resolution, lifecycle scripts or Git writes.
// The version is the one a release was started for, and nothing else says it.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const NUMBER = "(?:0|[1-9][0-9]*)";
const FORM = new RegExp(`^${NUMBER}\\.${NUMBER}\\.${NUMBER}(-beta\\.[1-9][0-9]*)?$`);
export function parseVersion(version) {
  const match = FORM.exec(version);
  if (!match) throw new Error(`Invalid release version: ${version}; use X.Y.Z[-beta.N]`);
  const beta = match[1] !== undefined;
  return { version, beta, tag: `cli-v${version}`, title: `Spex CLI v${version}`, distTag: beta ? "next" : "latest" };
}
/** The release a published `cli-v` tag names. */
export function parseTag(tag) {
  if (!tag.startsWith("cli-v")) throw new Error(`Not a CLI release tag: ${tag}`);
  return parseVersion(tag.slice("cli-v".length));
}
export function prepareVersion(root, release) {
  const manifestPath = join(root, "package.json");
  const lockPath = join(root, "package-lock.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  if (![2, 3].includes(lock.lockfileVersion)) throw new Error("Unsupported package-lock.json version");
  const lockedPackage = lock.packages?.[""];
  if (manifest.name !== "@sublang/spex" || lock.name !== manifest.name || lockedPackage?.name !== manifest.name) {
    throw new Error("Expected @sublang/spex and its locked root package");
  }
  if ([manifest.version, lock.version, lockedPackage.version].some(value => typeof value !== "string" || !value.trim())) {
    throw new Error("Missing package or lockfile version");
  }
  manifest.version = release.version;
  lock.version = release.version;
  lockedPackage.version = release.version;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
  verifyVersion(root, release);
}
export function verifyVersion(root, release) {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  if ([manifest.version, lock.version, lock.packages?.[""]?.version].some(version => version !== release.version)) {
    throw new Error(`Package and lock versions must be ${release.version}`);
  }
}
/** Refuse a version that already has a tag among `tags`, a GitHub release,
 * a draft included, among `releases`, or an npm version. */
export async function requireUnpublished(release, { tags, releases, registry = "https://registry.npmjs.org", request = fetch }) {
  if (tags.includes(release.tag)) throw new Error(`Tag already exists: ${release.tag}`);
  if (releases.some(item => item.tag_name === release.tag)) throw new Error(`Release already exists: ${release.tag}`);
  const response = await request(`${registry}/@sublang%2fspex/${release.version}`, { signal: AbortSignal.timeout(30_000) });
  if (response.status === 200) throw new Error(`npm version already exists: ${release.version}`);
  if (response.status !== 404) throw new Error(`npm registry check failed: HTTP ${response.status}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [command, ...args] = process.argv.slice(2);
    const options = Object.fromEntries(args.map(arg => {
      const match = /^--([a-z-]+)=(.*)$/.exec(arg);
      if (!match) throw new Error(`Unknown argument: ${arg}`);
      return [match[1], match[2]];
    }));
    const release = parseVersion(options.version ?? "");
    if (command === "prepare") prepareVersion(resolve(options.root ?? "."), release);
    else if (command === "verify") verifyVersion(resolve(options.root ?? "."), release);
    else if (command !== "check") throw new Error("Use check, prepare or verify");
    const output = Object.entries(release).map(([name, value]) => `${name}=${value}`).join("\n") + "\n";
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
    process.stdout.write(output);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
