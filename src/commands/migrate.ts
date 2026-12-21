// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Folder conversion has no environment, home or registry (cli-24).
import { resolve } from "node:path";
import { stringify } from "yaml";
import { FormatError, migrateRelease } from "../lib/environment/index.js";
import { within } from "../lib/environment/source-path.js";
import { releaseRefusal, shown } from "./environment.js";
import { misuse, parsed, Refusal, type Command } from "./run.js";

export const migrate: Command = async (args) => {
  const { positionals } = parsed("migrate", args, {}, { min: 2, max: 2 });
  const [source, destination] = positionals;
  if (source === "") throw misuse("migrate", "<source> is empty");
  if (destination === "") throw misuse("migrate", "<destination> is empty");
  const root = resolve(source!);
  const report = await migrateRelease(source!, destination!).catch((error) => {
    if (error.code === "EEXIST") throw new Refusal(`${destination} already exists — choose a new destination`);
    if (error instanceof FormatError) {
      const [issue] = error.issues;
      if (issue?.rule === "format" && issue.format === 3) throw new Refusal(`${source} is already format 3 — nothing to migrate`);
      if (issue?.rule === "format" && issue.format === 1) throw new Refusal(`${source} uses format 1 — pass a format 2 release folder`);
      if (issue?.rule === "folder" && issue.path === root) throw new Refusal(`${source} is not a folder — pass a format 2 release folder`);
      if (issue?.rule === "link" && issue.path === root) throw new Refusal(`${source} ${issue.message}`);
      throw releaseRefusal(source!, error.issues);
    }
    if ((error.code === "EACCES" || error.code === "EPERM") && typeof error.path === "string" && within(root, error.path)) {
      const path = shown(root, error.path);
      const file = path === "." ? source : `${path} in ${source}`;
      throw new Refusal(`cannot read ${file} — check read permissions, then retry`);
    }
    if (error.code === "ENOENT" && error.path === root) throw new Refusal(`${source} does not exist — check the source path`);
    if (error.code === "EINVAL") throw new Refusal(`${destination} must be outside the source folder`);
    throw new Refusal(`cannot copy ${source} to ${destination} — check the folders and permissions`);
  });
  console.log([
    `Migrated ${report.name} to ${destination}`,
    `main: ${report.main.join(", ")}`,
    ...report.paths.map(({ from, to }) => `${from} -> ${to}`),
    "Removed metadata:",
    stringify(report.removed),
  ].join("\n"));
  for (const warning of report.warnings) console.error(`Warning: ${warning}`);
  console.log(`Review ${destination}, then replace ${source} with the copy or update the path for ${report.name} in spex.yaml.`);
};
