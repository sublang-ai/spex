// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The installed executable that the shells supply and the integration tests exercise. */
export function installedSpexBin(): string {
  const file = fileURLToPath(import.meta.resolve("@sublang/spex/package.json"));
  const manifest = JSON.parse(readFileSync(file, "utf8")) as { bin: string | { spex: string } };
  const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin.spex;
  return resolve(dirname(file), bin);
}
