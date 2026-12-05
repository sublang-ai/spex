// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { academyCorpusDir } from "./forge.js";
import { parseSpecFileText } from "./specs.js";

const core = fileURLToPath(new URL("../", import.meta.url));

// Inspect the shipped JavaScript behind the public subpaths. Following the
// modules' own imports and re-exports also works for a standalone npm install.
function libraryDeclarations(): Map<string, Set<string>> {
  const api = ["environment", "files", "git-host", "home-file", "instance", "words", "testing"];
  const modules = new Set(api.map((name) => import.meta.resolve(`@sublang/spex/${name}`)));
  const declarations = new Map<string, Set<string>>();
  for (const url of modules) {
    const text = readFileSync(new URL(url), "utf8");
    for (const [, path] of text.matchAll(/\bfrom\s+["'](\.{1,2}\/[^"']+\.js)["']/g)) {
      modules.add(new URL(path, url).href);
    }
    const names = new Set([...text.matchAll(/^export (?:async )?(?:function|class) (\w+)/gm)].map((match) => match[1]));
    if (names.size >= 2) declarations.set(fileURLToPath(url), names);
  }
  return declarations;
}

test("core-service-163: the core imports the installed package-manager library and holds no copy of its modules", () => {
  const manifest = JSON.parse(readFileSync(join(core, "package.json"), "utf8"));
  assert.ok(manifest.dependencies["@sublang/spex"], "the core declares its CLI library dependency");
  const library = libraryDeclarations();
  assert.ok(library.size, "the installed library exposes function and class declarations");
  const src = join(core, "src");
  const sources = readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && !/\.(?:test|d)\.ts$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
  let importsEnvironment = false;
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    if (text.includes('from "@sublang/spex/environment"')) importsEnvironment = true;
    assert.doesNotMatch(text, /from ["'](?:\.\.\/)+(?:cli|packages\/cli)\/|from ["'][^"']*\/cli\/(?:src|dist)\//, file);
    const declared = new Set([...text.matchAll(/^(?:export )?(?:async )?(?:function|class) (\w+)/gm)].map((match) => match[1]));
    for (const [module, names] of library) {
      const shared = [...declared].filter((name) => names.has(name));
      assert.ok(shared.length < Math.max(2, Math.ceil(names.size / 2)),
        `${relative(src, file)} declares ${shared.join(", ")} of ${module}`);
    }
  }
  assert.ok(importsEnvironment, "the core imports @sublang/spex/environment");
});

function metaItems(file: string): Map<string, string> {
  const text = readFileSync(file, "utf8").replace(/^<!-- spex-i18n-source:.*-->\r?\n/gm, "");
  return new Map(parseSpecFileText(text, "meta").items.map((item) => [item.id, item.text]));
}

test("projects-49: the repository and the Academy example keep the installed scaffold's meta items", () => {
  const law = metaItems(fileURLToPath(import.meta.resolve("@sublang/spex/scaffold/specs/meta.md")));
  assert.ok(law.has("meta-1"), "the installed scaffold defines the meta items");
  for (const folder of [join(core, "..", ".."), academyCorpusDir()]) {
    const file = join(folder, "specs", "meta.md");
    assert.deepEqual(metaItems(file), law, file);
  }
});
