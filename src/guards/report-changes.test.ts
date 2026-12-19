// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-258: the review of what changed since the last
 * approval (guards-86) as `sayChanges` prints it, for shapes the fixture
 * project does not take: a path wider than a line and an item of very
 * many lines.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Guard } from "./files.js";
import type { Item } from "./items.js";
import { sayChanges } from "./report.js";

function item(id: string, file: string, text: string): Item {
  return { id, file, line: 1, section: "External Behavior", text, statement: "", cites: [] };
}

/** A guard of the three items, as far as the review reads it. */
function guardOf(rule: Item, cited: Item): Guard {
  const guard = item("lock-9", "specs/packages/lock.md", "### lock-9\n\nThe guard.");
  return {
    name: "lock-9",
    folder: "guards/lock-9",
    items: { guard, behavior: rule, cited: [cited] },
    cases: [],
    inputs: { "item lock-3": "a", "item lock-4": "b", "item lock-9": "c" },
  } as unknown as Guard;
}

/** What `sayChanges` writes to standard output. */
async function printed(say: () => Promise<void>): Promise<string> {
  const write = process.stdout.write.bind(process.stdout);
  let said = "";
  process.stdout.write = ((chunk: string, callback?: (error?: Error | null) => void): boolean => {
    said += chunk;
    callback?.();
    return true;
  }) as typeof process.stdout.write;
  try {
    await say();
  } finally {
    process.stdout.write = write;
  }
  return said;
}

describe("the review of what changed since the last approval", () => {
  it("wraps an unchanged item's label and path at 100 columns", async () => {
    const deep = `specs/packages/${"nested-folder/".repeat(5)}lock.md`;
    const rule = item("lock-3", "specs/packages/lock.md", "### lock-3\n\nThe rule.");
    const said = await printed(() =>
      sayChanges(guardOf(rule, item("lock-4", deep, "### lock-4\n\nCited.")), { approved: false, recorded: true, changed: ["item lock-3"], added: [], gone: [] }, new Map(), "", true),
    );
    const lines = said.split("\n");
    const at = lines.indexOf("Unchanged, not printed here:");
    assert.deepEqual(lines.slice(at, at + 4), ["Unchanged, not printed here:", "  item lock-4 \u2014", `  ${deep}`, "  item lock-9 \u2014 specs/packages/lock.md"]);
    assert.ok(lines.every((line) => line.length <= 100), said);
  });

  it("prints an item of very many lines, its earlier wording unavailable", async () => {
    const text = `### lock-3\n\nThe rule.${"\n".repeat(160_000)}End.`;
    const rule = item("lock-3", "specs/packages/lock.md", text);
    const said = await printed(() =>
      sayChanges(guardOf(rule, item("lock-4", "specs/packages/lock.md", "### lock-4\n\nCited.")), { approved: false, recorded: true, changed: ["item lock-3"], added: [], gone: [] }, new Map(), "", true),
    );
    assert.ok(said.includes(`\n  earlier wording unavailable; as it stands:\n  ### lock-3\n\n  The rule.${"\n".repeat(160_000)}  End.\n`), "the whole text");
  });
});
