// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The home file changed in one step: a home made where none stands, the
// instances earlier versions listed kept through a change of another
// field, and a write refused where another writer changed the file
// meanwhile.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";

import { StorageFormatError, VersionConflictError } from "./files.js";
import { accountAt, defaultInstanceOf, homeFilePath, instanceAt, instanceByFolder, readHomeFile, updateHomeFile, type HomeInstance } from "./home-file.js";

const ada = { id: "1", login: "ada", displayName: "Ada" };
const env = { SPEX_HOST_URL: "HTTPS://Spex.Pub/" } as NodeJS.ProcessEnv;

test("home file: a home is made where none stands and keeps the origin it was created with", () => {
  const root = join(mkdtempSync(join(tmpdir(), "spex-home-file-")), "home");
  assert.equal(readHomeFile(root), null);
  const first = updateHomeFile(root, (home) => home, { env });
  assert.equal(first.origin, "https://spex.pub");
  assert.deepEqual(first.instances, []);
  assert.deepEqual(defaultInstanceOf(first), { origin: "https://spex.pub", clientId: "spex" });
  assert.deepEqual(parse(readFileSync(homeFilePath(root), "utf8")), first);
  updateHomeFile(root, (home) => ({ ...home, own: "ada" }), { env: { SPEX_HOST_URL: "https://other.example" } });
  assert.equal(readHomeFile(root)?.origin, "https://spex.pub", "[git-host-42] changing the setting preserves the home’s creation origin");
});

test("home file: the instances of either format are read and kept through a change of another field", () => {
  for (const format of [2, 3] as const) {
    const root = mkdtempSync(join(tmpdir(), "spex-home-file-"));
    const instances: HomeInstance[] = [
      { origin: "https://spex.pub", clientId: "spex", account: ada, displayName: "Spex Space", ...(format === 3 ? { gitOrigin: "https://git.example/base" } : {}) },
      { origin: "http://127.0.0.1:4100", clientId: "spex", account: { id: "2", login: "bea", displayName: null }, signedOut: true },
    ];
    const home = { format, device: "00000000-0000-4000-8000-000000000000", origin: "https://first.example", instances, own: "ada", folders: [] };
    const text = `# kept\n${JSON.stringify(home)}\n`;
    writeFileSync(homeFilePath(root), text);
    const read = readHomeFile(root)!;
    assert.deepEqual(read, home);
    assert.deepEqual(accountAt(read), ada);
    assert.equal(accountAt(read, "http://127.0.0.1:4100"), null, "a signed-out instance has no account");
    assert.deepEqual(instanceAt(read, "HTTPS://Spex.Pub/"), instances[0]);
    assert.deepEqual(instanceByFolder(read, "@127.0.0.1_4100"), instances[1]);
    updateHomeFile(root, () => null);
    assert.equal(readFileSync(homeFilePath(root), "utf8"), text, "no change writes nothing");
    updateHomeFile(root, (current) => ({ ...current, own: "work" }));
    assert.deepEqual(readHomeFile(root), { ...home, own: "work" });
  }
});

test("home file: a change overtaken by another writer is refused and leaves that writer's file", () => {
  const root = mkdtempSync(join(tmpdir(), "spex-home-file-"));
  const file = homeFilePath(root);
  updateHomeFile(root, (home) => home, { env });
  assert.throws(() => updateHomeFile(root, (home) => {
    writeFileSync(file, `${readFileSync(file, "utf8")}# another writer\n`);
    return { ...home, own: "ada" };
  }), VersionConflictError);
  assert.match(readFileSync(file, "utf8"), /# another writer/);
  assert.notEqual(readHomeFile(root)?.own, "ada");
});

test("home file: a file another format or a URL that is no origin is refused, never guessed", () => {
  const root = mkdtempSync(join(tmpdir(), "spex-home-file-"));
  writeFileSync(homeFilePath(root), "format: 1\n");
  assert.throws(() => readHomeFile(root), (error: unknown) => error instanceof StorageFormatError && /this version does not read it/.test(error.reason));
  assert.throws(() => updateHomeFile(mkdtempSync(join(tmpdir(), "spex-home-file-")), (home) => home, { env: { SPEX_HOST_URL: "ftp://spex.pub" } }),
    (error: unknown) => error instanceof StorageFormatError && error.reason === "ftp://spex.pub is not a service's address");
});
