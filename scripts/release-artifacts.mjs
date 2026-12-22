// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTag } from "./release-version.mjs";

export function verifyNpm(root, release, packed) {
  assert.equal(release.channel, "cli");
  assert.equal(packed.length, 1, "expected exactly one npm tarball");
  const entry = packed[0];
  assert.equal(entry.filename, `sublang-spex-${release.version}.tgz`);
  const file = join(root, entry.filename);
  const names = execFileSync("tar", ["-tzf", file], { encoding: "utf8" }).split("\n");
  assert(!names.some(name => /\.test\.(js|d\.ts)$/.test(name)), "tarball contains tests");
  // What the `files` field of package.json is to let through, folders aside (release-12).
  const runtime = /^package\/(package\.json|README\.md|LICENSE|scripts\/test-exit-guard\.mjs|scaffold\/.+|dist\/.+\.(js|d\.ts))$/;
  const extra = names.filter(name => name && !name.endsWith("/") && !runtime.test(name));
  assert.equal(extra.length, 0, `tarball contains files not needed at runtime: ${extra.join(", ")}`);
  const manifest = JSON.parse(execFileSync("tar", ["-xOf", file, "package/package.json"], { encoding: "utf8" }));
  assert.equal(manifest.name, "@sublang/spex");
  assert.equal(manifest.version, release.version, "packed version differs from tag");
  assert.equal(manifest.bin.spex, "dist/cli.js");
  assert(names.includes("package/dist/cli.js"));
  return entry.filename;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [command, ...args] = process.argv.slice(2);
    const options = Object.fromEntries(args.map(arg => { const match = /^--([a-z]+)=(.*)$/.exec(arg); if (!match) throw new Error(`Unknown argument: ${arg}`); return [match[1], match[2]]; }));
    const root = resolve(options.root ?? ".");
    const release = parseTag(options.tag ?? process.env.RELEASE_TAG ?? process.env.GITHUB_REF_NAME ?? "");
    if (command === "npm") {
      const tarball = verifyNpm(root, release, JSON.parse(readFileSync(options.pack, "utf8")));
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `tarball=${tarball}\n`);
      console.log(tarball);
    } else throw new Error("Use npm");
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
