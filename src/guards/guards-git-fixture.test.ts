// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-103, guards-105), DR-270: what the suites of
 * `spex guard bundle` and `spex guard read` share to run a command
 * where Git tells the project's root and no tool of a run is there.
 * This file holds no test: it is named as one so that it stays out of
 * the published package.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { scratch } from "./guards-fixture.test.js";

/** A `PATH` of one folder, made for the suite `name`, that holds
 * nothing but a stand-in that hands each command to the machine's
 * Git: Git alone, with neither Java nor any other tool on it. */
export function gitAlone(name: string): string {
  const bin = join(scratch, `${name}-git-alone`);
  mkdirSync(bin, { recursive: true });
  const windows = process.platform === "win32";
  const real = (process.env.PATH ?? "")
    .split(delimiter)
    .filter((folder) => folder !== "")
    .map((folder) => join(folder, windows ? "git.exe" : "git"))
    .find((file) => existsSync(file));
  assert.ok(real, "the suite needs Git on PATH");
  if (windows) writeFileSync(join(bin, "git.cmd"), `@"${real}" %*\r\n`);
  else writeFileSync(join(bin, "git"), `#!/bin/sh\nexec "${real}" "$@"\n`, { mode: 0o755 });
  return bin;
}
