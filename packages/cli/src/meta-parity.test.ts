// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function extractMetaItems(text: string): Map<string, string> {
  const items = new Map<string, string>();
  let id: string | undefined;
  let lines: string[] = [];

  function flush(): void {
    if (id !== undefined) {
      items.set(id, lines.join("\n").trimEnd());
    }
  }

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const heading = line.match(/^### (meta-\d+)$/);
    if (heading !== null) {
      flush();
      id = heading[1];
      lines = [line];
      continue;
    }
    if (id !== undefined && line.startsWith("## ")) {
      flush();
      id = undefined;
      lines = [];
      continue;
    }
    if (id !== undefined && !line.startsWith("<!-- spex-i18n-source:")) {
      lines.push(line);
    }
  }
  flush();
  return items;
}

// Intent and reference numbering can differ between trees. The spec items
// themselves are shared verbatim.
describe("English meta item parity", () => {
  it("keeps the repository's meta items identical to the shipped scaffold", () => {
    const root = existsSync(join(REPO_ROOT, "specs")) ? REPO_ROOT : resolve(REPO_ROOT, "../..");
    const law = extractMetaItems(readFileSync(join(REPO_ROOT, "scaffold", "specs", "meta.md"), "utf8"));
    const items = extractMetaItems(readFileSync(join(root, "specs", "meta.md"), "utf8"));

    assert.deepEqual([...items.keys()].sort(), [...law.keys()].sort(), "specs/meta.md item set differs");
    for (const [id, body] of law) {
      assert.equal(items.get(id), body, `specs/meta.md ${id} differs from the scaffold`);
    }
  });
});
