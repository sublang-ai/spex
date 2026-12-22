// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-104), DR-270: `spex guard read` prints, for the
 * current folder, the entries `readGuards` returns (guards-73), as
 * JSON. It is the library's reader reached from the command line, so
 * an agent and a host read a guard alike: it reads files alone, starts
 * no process and writes nothing. It judges no guard, so it exits 0
 * whatever the entries hold.
 */

import { misuse } from "../commands/run.js";
import { readGuards } from "../lib/guards.js";
import { resolveBase } from "../resolve-base.js";

const COMMAND = "guard read";

function refuse(cause: string): number {
  process.stderr.write(`spex ${COMMAND}: ${cause}\n`);
  return 1;
}

export async function read(words: string[]): Promise<number> {
  const word = words[0];
  if (word !== undefined) {
    const cause = word.startsWith("-") && word !== "-" ? `unknown option ${word}` : `unexpected argument ${word}`;
    return refuse(misuse(COMMAND, cause).message);
  }
  let entries: string;
  try {
    entries = JSON.stringify(readGuards(resolveBase(undefined)), null, 2);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }
  process.stdout.write(`${entries}\n`);
  return 0;
}
