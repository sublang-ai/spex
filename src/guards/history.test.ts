// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-258: an item's earlier wording found in the Git
 * history by the digest the last approval record holds (guards-86).
 * Each repository here is built from Git's objects alone, links among
 * them, so that no file system need make a link.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileItems } from "../lint.js";
import { digest } from "./approval.js";
import { earlierTexts } from "./history.js";
import { itemText } from "./items.js";

const scratch = mkdtempSync(join(tmpdir(), "spex-history-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const config = join(scratch, "gitconfig");
writeFileSync(config, "");
let made = 0;

function git(dir: string, args: string[], input?: string): string {
  return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "maintenance.auto=false", ...args], {
    cwd: dir,
    encoding: "utf8",
    input,
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: config,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "Spex Suite",
      GIT_AUTHOR_EMAIL: "suite@example.invalid",
      GIT_COMMITTER_NAME: "Spex Suite",
      GIT_COMMITTER_EMAIL: "suite@example.invalid",
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
}

/** A repository of its own, with no commit. */
function repository(): string {
  made += 1;
  const dir = join(scratch, `repo-${made}`);
  git(scratch, ["init", "-q", dir]);
  return dir;
}

/** Commit the index with each path set: a text for a file, `{ link }`
 * for a link to that target, null to take the path out. */
function commit(dir: string, paths: Record<string, string | { link: string } | null>): void {
  for (const [path, content] of Object.entries(paths)) {
    if (content === null) {
      git(dir, ["update-index", "--force-remove", path]);
      continue;
    }
    const text = typeof content === "string" ? content : content.link;
    const oid = git(dir, ["hash-object", "-w", "--stdin"], text).trim();
    git(dir, ["update-index", "--add", "--cacheinfo", `${typeof content === "string" ? "100644" : "120000"},${oid},${path}`]);
  }
  git(dir, ["commit", "-q", "--allow-empty", "-m", "a change"]);
}

/** The text of the item `id` that the linter's parser reads in `text`. */
function textOf(path: string, text: string, id: string): string {
  const items = readFileItems(path, text).filter((item) => item.id === id);
  assert.equal(items.length, 1);
  return itemText(items[0].lines);
}

const PACKAGE = (body: string): string => `# lock\n\n## Intent\n\nA lock.\n\n## External Behavior\n\n${body}\n\n## Verification\n\nNone.\n`;

describe("the earlier wording of an item in the Git history", () => {
  it("finds the text the parser reads where a heading inside an HTML comment and an underlined heading follow the item", () => {
    const dir = repository();
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.\n\n<!--\n### aside\n-->\n\nMore of the rule.\n\nAfter\n-----\n\nOther words.");
    commit(dir, { "specs/packages/lock.md": file });
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    assert.ok(text.includes("More of the rule."), text);
    commit(dir, { "specs/packages/lock.md": PACKAGE("### lock-3\n\nThe lock shall decline the taker.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("passes over a commit whose specs hold the ID twice, once spelled with a character reference", () => {
    const dir = repository();
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "specs/packages/lock.md": file, "specs/packages/other.md": PACKAGE("### lock&#45;3\n\nAnother rule.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map());
    // The commit before, holding it once, is found.
    const again = repository();
    commit(again, { "specs/packages/lock.md": file });
    commit(again, { "specs/packages/other.md": PACKAGE("### lock&#45;3\n\nAnother rule.") });
    assert.deepEqual(earlierTexts(again, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("finds an item spelled with markup and character references in its heading", () => {
    const dir = repository();
    const file = PACKAGE("### *lock*&#x2D;3\n\nThe lock shall refuse the taker.");
    commit(dir, { "specs/packages/lock.md": file });
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "specs/packages/lock.md": PACKAGE("### lock-3\n\nNo more.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("follows a link to a file and to a folder within the repository, as the linter does", () => {
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    const toFile = repository();
    commit(toFile, { "kept/lock.md": file, "specs/packages/lock.md": { link: "../../kept/lock.md" } });
    commit(toFile, { "kept/lock.md": PACKAGE("### lock-3\n\nNo more.") });
    assert.deepEqual(earlierTexts(toFile, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
    const toFolder = repository();
    commit(toFolder, { "kept/lock.md": file, "specs/packages/held": { link: "../../kept" } });
    commit(toFolder, { "kept/lock.md": PACKAGE("### lock-3\n\nNo more.") });
    assert.deepEqual(earlierTexts(toFolder, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("finds a text a link led to in a commit that did not touch the specs", () => {
    const dir = repository();
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "kept/lock.md": PACKAGE("### lock-3\n\nFirst."), "specs/packages/lock.md": { link: "../../kept/lock.md" } });
    commit(dir, { "kept/lock.md": file });
    commit(dir, { "kept/lock.md": PACKAGE("### lock-3\n\nLast.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("walks every commit where the specs folder is itself a link, a change behind it touching only its target", () => {
    const dir = repository();
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "kept/packages/lock.md": PACKAGE("### lock-3\n\nFirst."), specs: { link: "kept" } });
    commit(dir, { "kept/packages/lock.md": file });
    commit(dir, { "kept/packages/lock.md": PACKAGE("### lock-3\n\nLast.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("walks every commit where the specs folder is a link to a folder empty in the first commit walked", () => {
    const dir = repository();
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "README.md": "A project.\n", specs: { link: "kept" } });
    commit(dir, { "kept/packages/lock.md": file });
    commit(dir, { "kept/packages/lock.md": PACKAGE("### lock-3\n\nLast.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("reads an underlined heading whose words end in a line of no-break space alone", () => {
    const dir = repository();
    const file = PACKAGE("lock-3\n\u00a0\n---\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    commit(dir, { "specs/packages/lock.md": file });
    commit(dir, { "specs/packages/lock.md": PACKAGE("### lock-3\n\nNo more.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map([["lock-3", text]]));
  });

  it("passes over a commit whose specs hold a link that leads nowhere or out of the repository", () => {
    const file = PACKAGE("### lock-3\n\nThe lock shall refuse the taker.");
    const text = textOf("specs/packages/lock.md", file, "lock-3");
    for (const target of ["missing.md", "../../../outside.md", "/etc/hosts"]) {
      const dir = repository();
      commit(dir, { "specs/packages/lock.md": file, "specs/packages/other.md": { link: target } });
      assert.deepEqual(earlierTexts(dir, new Map([["lock-3", digest(text)]])), new Map(), target);
    }
  });

  it("finds nothing outside a Git repository and where no commit holds the digest", () => {
    const dir = repository();
    commit(dir, { "specs/packages/lock.md": PACKAGE("### lock-3\n\nThe lock shall refuse the taker.") });
    assert.deepEqual(earlierTexts(dir, new Map([["lock-3", "0".repeat(64)]])), new Map());
    assert.deepEqual(earlierTexts(join(scratch, "nowhere"), new Map([["lock-3", "0".repeat(64)]])), new Map());
  });
});
