// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lockedAppCli } from "./dependency-closure.mjs";

export async function checkSpecReferences(root, readSource = async (tag, path) => {
  const url = `https://raw.githubusercontent.com/sublang-ai/spex/refs/tags/${tag}/${path}`;
  const reply = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!reply.ok) throw new Error(`${url}: HTTP ${reply.status}`);
  return reply.text();
}) {
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const { entry } = lockedAppCli(lock, "packages/core");
  const tag = `cli-v${entry.version}`;
  const specs = join(root, "specs");
  const targets = new Map();
  const errors = [];
  for (const file of readdirSync(specs, { recursive: true }).filter(name => name.endsWith(".md"))) {
    const source = readFileSync(join(specs, file), "utf8");
    for (const match of source.matchAll(/https:\/\/github\.com\/sublang-ai\/spex\/blob\/([^\s)>"']+)/g)) {
      const pathStart = match[1].indexOf("/specs/");
      if (pathStart < 0) continue;
      const revision = match[1].slice(0, pathStart);
      const [path, item] = match[1].slice(pathStart + 1).split("#");
      if (!/^specs\/(?:[\w-]+\/)*[\w-]+\.md$/.test(path) || (item && !/^[\w-]+$/.test(item))) {
        errors.push(`${file}: invalid CLI spec target ${match[0]}`);
        continue;
      }
      if (revision !== tag) {
        errors.push(`${file}: ${path} must name the adopted tag ${tag}, found ${revision}`);
        continue;
      }
      if (!targets.has(path)) targets.set(path, new Map());
      if (item) targets.get(path).set(item, file);
    }
  }
  await Promise.all([...targets].map(async ([path, items]) => {
    const source = await readSource(tag, path);
    const headings = new Set([...source.matchAll(/^#{1,6}\s+([a-z][\w-]*-\d+)[ \t]*\r?$/gm)].map(match => match[1]));
    for (const [item, file] of items) {
      if (!headings.has(item)) errors.push(`${file}: ${tag}/${path} contains no item ${item}`);
    }
  }));
  if (errors.length) throw new Error(errors.sort().join("\n"));
  return tag;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const tag = await checkSpecReferences(process.cwd());
    console.log(`Verified CLI spec references at ${tag}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
