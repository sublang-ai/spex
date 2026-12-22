// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `npm run verify:affected` (release-65, DR-265): `spex verify` on the
// guards whose scope of code differs between the working folder and the
// merge base with origin/main. The built CLI's own reader says which code
// a guard's rule depends on and takes its digest. The digest is compared
// with the merge base's and not with the check record's, which the author
// of a change commits with it.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listGuards, loadGuardFiles } from "../dist/guards/files.js";
import { codeDigest } from "../dist/guards/record.js";

// The digest of the code a guard's rule depends on, or null where the
// guard or its code cannot be read.
function scope(root, guard) {
  try {
    return codeDigest(root, loadGuardFiles(root, guard).binding);
  } catch {
    return null;
  }
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const base = git("merge-base", "origin/main", "HEAD");
const temp = mkdtempSync(join(tmpdir(), "spex-affected-guards-"));
let affected;
try {
  const before = join(temp, "base");
  mkdirSync(before);
  git("archive", "--format=tar", `--output=${join(temp, "base.tar")}`, base);
  execFileSync("tar", ["-xf", "../base.tar"], { cwd: before });
  affected = listGuards(".").filter(guard => {
    const now = scope(".", guard);
    return now === null || now !== scope(before, guard);
  });
} finally {
  rmSync(temp, { recursive: true, force: true });
}

if (affected.length === 0) console.log(`No guard's code differs from ${base}: none to verify.`);
else {
  console.log(`Guards whose code differs from ${base}: ${affected.join(", ")}`);
  const { error, status } = spawnSync(process.execPath, ["dist/cli.js", "verify", ...affected], { stdio: "inherit" });
  if (error) throw error;
  process.exitCode = status ?? 1;
}
