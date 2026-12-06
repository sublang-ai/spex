// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { join } from "node:path";

import { SpaceGit } from "./space-git.js";
import { scratchDir } from "./testing/scratch.js";

test("a large input to a Git command that exits early returns its failure", async () => {
  const missing = join(scratchDir("space-git-epipe"), "gone");
  // Well past a pipe's buffer, so the write is still pending when Git exits.
  const input = Array.from({ length: 10_000 }, (_, i) => i.toString(16).padStart(40, "0")).join("\n") + "\n";
  const run = await new SpaceGit(missing, process.env).run(["cat-file", "--batch"], { input });
  assert.notEqual(run.code, 0);
  assert.match(run.stderr, /gone/);
});

test("space-16, space-32: Stop releases a Git helper that holds stderr after Git exits", async (t) => {
  const dir = scratchDir("space-git-helper");
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); });
  const helper = join(dir, "helper.cjs");
  writeFileSync(helper, [
    'process.on("SIGTERM", () => {});',
    `require("node:net").connect(${(server.address() as AddressInfo).port}, "127.0.0.1").resume();`,
  ].join("\n"));
  const git = new SpaceGit(dir, { ...process.env, HELPER_NODE: process.execPath, HELPER_SCRIPT: helper });
  // The foreground shell exits on TERM; its helper inherits Git's stderr
  // and holds the connection until it exits or the test releases it.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const connection = once(server, "connection", { signal: AbortSignal.timeout(10_000) });
  const run = git.run(["-c", 'alias.hold=!"$HELPER_NODE" "$HELPER_SCRIPT" >&2 & wait', "hold"], { transport: true });
  t.after(() => { git.cancel(); });
  const [socket] = await connection as [Socket];
  // Killing the helper can reset its TCP connection on Windows. Observe
  // errors before Stop and wait for close even when the peer sends a reset.
  let socketError: Error | undefined;
  socket.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "ECONNRESET") socketError = error;
  });
  const closed = new Promise<void>((resolve) => socket.once("close", () => resolve()));
  socket.resume();
  t.after(() => { socket.destroy(); });
  assert.ok(git.cancel());
  assert.equal((await run).killed, "stopped");
  if (process.platform !== "win32") assert.equal(socket.destroyed, false, "Stop returns before the helper's grace expires");
  t.mock.timers.tick(5_000);
  await Promise.race([
    closed,
    once(AbortSignal.timeout(10_000), "abort").then(() => assert.fail("the Git helper still holds its connection")),
  ]);
  if (socketError) throw socketError;
});
