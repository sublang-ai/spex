// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex update` (cli-5, environments-5): pick again the newest versions
// `spex.yaml` allows, install and place the skills and specs, and print
// version and Git commit moves, spec status and actual skill changes.
// A `spex.lock` that does not read is written anew.

import { isPackageName } from "../lib/environment/index.js";
import { Environment } from "./environment.js";
import { changeLine, leftToAppLines, lockChanges, missingPathLines, sameVersionSpecs, settle, skillChangeLines, specLines } from "./settle.js";
import { misuse, parsed, Refusal, type Command } from "./run.js";
import { caretLabel, zeroMajorCaret } from "./versions.js";

export const update: Command = async (args) => {
  const { positionals: [name] } = parsed("update", args, {}, { min: 0, max: 1 });
  if (name !== undefined) {
    if (!isPackageName(name)) throw misuse("update", `unexpected argument ${name}`);
    throw misuse("update", `takes no package name — run spex update for all packages, or spex add ${name}@<version> to set a direct registry request in spex.yaml`);
  }
  const env = new Environment();
  const settled = await settle(env, "resolve");
  if (!settled?.requests) throw new Refusal(`no spex.yaml in ${env.root} — spex add <org>/<pkg>`);
  const added = new Set(Object.keys(settled.requests.packages));
  const changes = lockChanges(env.root, settled).filter((change) => change.from !== change.to || change.commits);
  const lines: string[] = [];
  for (const { name, from, to, commits } of changes) {
    const line = changeLine(env.root, settled, { name, from, to });
    lines.push(commits ? `${line} (Git ${commits})` : line);
    if (from !== to) lines.push(...specLines(settled.exported.specs, settled.lock, name));
  }
  const skills = skillChangeLines(settled.exported);
  if (settled.before === null && settled.lockWritten) lines.unshift("Wrote spex.lock");
  else if (!changes.length) {
    if (!skills.length) lines.push("Up to date");
    if (settled.lockWritten) lines.push("Updated spex.lock");
  }
  lines.push(...sameVersionSpecs(settled, changes.filter((change) => change.from !== change.to)), ...skills);
  for (const name of [...added].sort()) {
    const request = settled.requests.packages[name];
    if (zeroMajorCaret(request)) lines.push(`${name} ${caretLabel(name, request, settled.indexes.get(name))}`);
  }
  lines.push(...missingPathLines(settled), ...leftToAppLines(env.root, settled), ...settled.warnings);
  console.log(lines.join("\n"));
};
