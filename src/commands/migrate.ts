// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Folder conversion has no environment, home or registry (cli-24).
import { resolve } from "node:path";
import { stringify } from "yaml";
import { FormatError, migrateRelease } from "../lib/environment/index.js";
import { refuseInvalidManifestYaml } from "./environment.js";
import { parsed, Refusal, type Command } from "./run.js";

export const migrate: Command = async (args) => {
  const { positionals } = parsed("migrate", args, {}, { min: 2, max: 2 });
  const [source, destination] = positionals;
  const report = await migrateRelease(source!, destination!).catch((error) => {
    if (error.code === "EEXIST") throw new Refusal(`${destination} already exists — choose a new destination`);
    if (error instanceof FormatError) {
      refuseInvalidManifestYaml(source!, error.issues);
      const [issue] = error.issues;
      if (issue?.rule === "format" && issue.format === 3) throw new Refusal(`${source} is already format 3 — nothing to migrate`);
      if (issue?.rule === "format" && issue.format === 1) throw new Refusal(`${source} uses format 1 — pass a format 2 release folder`);
      if (issue?.rule === "folder" && issue.path === resolve(source!)) throw new Refusal(`${source} is not a folder — pass a format 2 release folder`);
      const issues = error.issues.map(({ path, message }) => `${path ?? source}: ${message}`);
      throw new Refusal(`${issues.join("\n")} — fix the source, then retry`);
    }
    if (error.code === "ENOENT") throw new Refusal(`${source} has no format 2 release — check the source folder`);
    if (error.code === "EINVAL") throw new Refusal(`${destination} must be outside the source folder`);
    throw new Refusal(`cannot copy ${source} to ${destination} — check the folders and permissions`);
  });
  console.log([
    `Migrated ${report.name} to ${report.destination}`,
    `main: ${report.main.join(", ")}`,
    ...report.paths.map(({ from, to }) => `${from} -> ${to}`),
    "Removed metadata:",
    stringify(report.removed),
  ].join("\n"));
  for (const warning of report.warnings) console.error(`Warning: ${warning}`);
  console.log(`Review ${destination}, then replace ${source} with the copy or update the path for ${report.name} in spex.yaml.`);
};
