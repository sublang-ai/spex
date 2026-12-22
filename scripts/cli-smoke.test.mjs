// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** A package whose `spex` prints a usage naming it and knows no `verify` flag. */
function packageAt(root, name) {
  write(join(root, "package.json"), JSON.stringify({ name: "@sublang/spex", version: "1.0.0", bin: { spex: "dist/cli.js" }, files: ["dist"] }));
  write(join(root, "dist", "cli.js"), `#!/usr/bin/env node\nconsole.log("Usage: spex from ${name}");\n`);
}

/** The smoke in a small checkout, where it fails at the first journey and so keeps what it installed. */
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), "spex-smoke-test-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const checkout = join(base, "checkout");
  packageAt(checkout, "checkout");
  write(join(checkout, "scaffold", "specs", "meta.md"), "");
  write(join(checkout, "scaffold", "spec-migration-prompt.md"), "");
  mkdirSync(join(checkout, "scripts"));
  copyFileSync(join(import.meta.dirname, "cli-smoke.mjs"), join(checkout, "scripts", "cli-smoke.mjs"));
  const temp = join(base, "tmp");
  mkdirSync(temp);
  const run = archive => {
    const env = { ...process.env, TMPDIR: temp, npm_config_cache: join(base, "cache"), SPEX_TEST_ARCHIVE: archive };
    if (archive === undefined) delete env.SPEX_TEST_ARCHIVE;
    const result = spawnSync(process.execPath, [join(checkout, "scripts", "cli-smoke.mjs")], { cwd: base, env, encoding: "utf8" });
    const scratch = readdirSync(temp).find(name => name.startsWith("spex-cli-smoke-"));
    return { ...result, scratch: join(temp, scratch) };
  };
  return { base, run };
}

const installed = scratch => readFileSync(join(scratch, "prefix", "lib", "node_modules", "@sublang", "spex", "dist", "cli.js"), "utf8");
const archives = scratch => readdirSync(scratch).filter(name => name.endsWith(".tgz"));

test("release-62: the smoke installs the archive it is given and packs none", t => {
  const { base, run } = fixture(t);
  packageAt(join(base, "given"), "given");
  const packed = spawnSync("npm", ["pack", "--json", "--pack-destination", base], { cwd: join(base, "given"), encoding: "utf8" });
  assert.equal(packed.status, 0, packed.stderr);
  const result = run(JSON.parse(packed.stdout)[0].filename);
  assert.match(installed(result.scratch), /from given/);
  assert.deepEqual(archives(result.scratch), []);
  assert.doesNotMatch(result.stdout, /=== cli-smoke: pack ===/);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /FAILED at guard-compatibility/);
  assert.ok(result.stderr.includes("scratch kept for debugging: "));
});

test("release-20: without an archive the smoke installs the one it packs", t => {
  const { run } = fixture(t);
  const result = run();
  assert.match(installed(result.scratch), /from checkout/);
  assert.deepEqual(archives(result.scratch), ["sublang-spex-1.0.0.tgz"]);
});

test("release-20: an archive that does not exist fails the smoke instead of packing", t => {
  const { run } = fixture(t);
  const result = run("missing.tgz");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /SPEX_TEST_ARCHIVE names no file: .*missing\.tgz/);
  assert.deepEqual(archives(result.scratch), []);
  assert.equal(existsSync(join(result.scratch, "prefix")), false);
});
