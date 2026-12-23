// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `npm run verify:affected` (release-65, DR-265): `spex verify` on the
// guards whose own files or scope of code differ between the working
// folder and the merge base with origin/main. The built CLI's own reader
// says which binding, probes and code a guard has. They are compared with
// the merge base's and not with the check record's, which the author of a
// change commits with it.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { listGuards, loadGuardFiles } from "../dist/guards/files.js";
import { codeDigest, mapDigest } from "../dist/guards/record.js";

// The digest of each file in a guard's folder, by its path in it, but for
// what macOS leaves in a folder it has shown, which is no file of a guard.
function folderFiles(folder) {
  const files = new Map();
  for (const path of readdirSync(folder, { recursive: true })) {
    const at = join(folder, path);
    if (basename(path) !== ".DS_Store" && statSync(at).isFile()) files.set(path, createHash("sha256").update(readFileSync(at)).digest("hex"));
  }
  return files;
}

// What a guard is made of, as digests of its folder, its binding's folder
// and probes, and the code its rule depends on, or null where one of them
// cannot be read.
function inputs(root, guard) {
  try {
    const { folder, binding } = loadGuardFiles(root, guard);
    const code = codeDigest(root, binding);
    if (code === null) return null;
    return [folderFiles(join(root, folder)), new Map(Object.entries(binding.loaded))].map(mapDigest).concat(code).join(" ");
  } catch {
    return null;
  }
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const base = git("merge-base", "origin/main", "HEAD");
const temp = mkdtempSync(join(tmpdir(), "spex-affected-guards-"));
let affected;
let removed;
try {
  const before = join(temp, "base");
  mkdirSync(before);
  git("archive", "--format=tar", `--output=${join(temp, "base.tar")}`, base);
  execFileSync("tar", ["-xf", "../base.tar"], { cwd: before });
  const guards = listGuards(".");
  // Removing a guard takes a person's approval (DR-258), which nothing here
  // can see: each is named for the reviewer.
  removed = listGuards(before).filter(guard => !guards.includes(guard));
  affected = guards.filter(guard => {
    const now = inputs(".", guard);
    return now === null || now !== inputs(before, guard);
  });
} finally {
  rmSync(temp, { recursive: true, force: true });
}

for (const guard of removed) console.log(`::warning::guards/${guard}: this change removes the guard, which takes a person's approval`);
if (affected.length === 0) console.log(`No guard's files or code differ from ${base}: none to verify.`);
else {
  console.log(`Guards whose files or code differ from ${base}: ${affected.join(", ")}`);
  const { error, status } = spawnSync(process.execPath, ["dist/cli.js", "verify", ...affected], { stdio: "inherit" });
  if (error) throw error;
  process.exitCode = status ?? 1;
}
