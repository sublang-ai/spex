// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex update` (cli-5, environments-5): pick again the newest versions
// `spex.yaml` allows, install and place the skills and specs, and print
// version and Git commit moves, spec status and actual skill changes.
// A `spex.lock` that does not read is written anew, and an environment
// that requests and locks no package is brought to format 2 first.

import { isPackageName } from "../lib/environment/index.js";
import { emptyReformat } from "../lib/environment/reformat.js";
import { VersionConflictError } from "../lib/files.js";
import { Environment, inputRefusal, shown } from "./environment.js";
import { changeLine, leftToAppLines, lockChanges, missingPathLines, sameVersionSpecs, settle, skillChangeLines, specLines, writeFailure } from "./settle.js";
import { misuse, parsed, Refusal, type Command } from "./run.js";
import { caretLabel, zeroMajorCaret } from "./versions.js";

/** Convert an environment that requests and locks no package before an
 * explicit update resolves it (cli-5, environments-109), and name the
 * files written. */
function reformatEmpty({ root }: Environment): string[] {
  let pending;
  try { pending = emptyReformat(root); }
  catch (error) { throw inputRefusal(error, root); }
  if (!pending) return [];
  try { pending.write(); }
  catch (error) {
    const [cause, restore] = error instanceof AggregateError ? error.errors : [error];
    const { cause: failed, action } = writeFailure(root, cause)
      ?? { cause: cause instanceof VersionConflictError ? `${shown(root, cause.file)} changed meanwhile` : cause instanceof Error ? cause.message : String(cause), action: "" };
    const issues = [failed];
    if (restore) issues.push(restore instanceof VersionConflictError ? "spex.yaml changed meanwhile" : "could not restore spex.yaml");
    const steps = [...(restore ? ["review spex.yaml and spex.lock"] : []), ...(action ? [action] : [])];
    throw new Refusal(`${issues.join(", ")} — ${steps.length ? `${steps.join(", ")}, then retry` : "retry"}`);
  }
  return pending.files;
}

export const update: Command = async (args) => {
  const { positionals: [name] } = parsed("update", args, {}, { min: 0, max: 1 });
  if (name !== undefined) {
    if (!isPackageName(name)) throw misuse("update", `unexpected argument ${name}`);
    throw misuse("update", `takes no package name — run spex update for all packages, or spex add ${name}@<version> to set a direct registry request in spex.yaml`);
  }
  const env = new Environment();
  // Said at once, since the rest of the update can still fail.
  const converted = reformatEmpty(env);
  if (converted.length) console.log(`Brought ${converted.join(" and ")} to format 2`);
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
