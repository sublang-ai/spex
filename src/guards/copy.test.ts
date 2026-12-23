// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-12, guards-28), DR-252: the copy a run
 * checks, made outside the project and removed without touching it.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { KEPT_FILE, KEPT_MARK } from "./checks.js";
import { inside, makeCopy, makeHome, relativeToCopy, removeCopies, removeFolder, removeCopy } from "./copy.js";

const made: string[] = [];

/** A project folder holding `files`. */
function projectOf(files: Record<string, string>): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "spex-copy-test-")));
  made.push(root);
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, ...path.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return root;
}

const FILES = {
  "pkg/src/a.mjs": "export const a = 1;\n",
  "pkg/src/deep/b.mjs": "export const b = 2;\n",
  "pkg/src/node_modules/inner/index.js": "inner\n",
  "pkg/src/.git/config": "git\n",
  "pkg/package.json": "{}\n",
  "pkg/node_modules/near/index.js": "near\n",
  "node_modules/dep/index.js": "dep\n",
  "guards/bindings/x/binding.mjs": "export {};\n",
  "other/skipped.txt": "not copied\n",
};

after(() => {
  removeCopies();
  for (const root of made) rmSync(root, { recursive: true, force: true });
});

describe("guards-12: copy: the files a run copies", () => {
  it("copies each path to the place it has in the project, under the OS temp folder", () => {
    const root = projectOf(FILES);
    const copy = makeCopy(root, ["pkg/src", "pkg/package.json", "guards/bindings/x"]);
    assert.ok(copy.folder.startsWith(realpathSync.native(tmpdir())), "[guards-12] the copy is under the OS temp folder");
    assert.ok(!copy.folder.startsWith(root), "[guards-12] and outside the project");
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "a.mjs"), "utf8"), FILES["pkg/src/a.mjs"]);
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "deep", "b.mjs"), "utf8"), FILES["pkg/src/deep/b.mjs"]);
    assert.equal(readFileSync(join(copy.folder, "pkg", "package.json"), "utf8"), "{}\n");
    assert.ok(existsSync(join(copy.folder, "guards", "bindings", "x", "binding.mjs")), "[guards-12] the binding's folder is copied");
    assert.equal(existsSync(join(copy.folder, "other")), false, "[guards-12] nothing else is");
    assert.deepEqual(readdirSync(copy.scratch), [], "the copy's own temp folder starts empty");
    assert.deepEqual(readdirSync(copy.records), [], "[guards-12] the folder of records starts empty");
    assert.equal(join(copy.records, ".."), copy.home, "[guards-12] it stands beside the copy, outside it");
    const home = copy.home;
    removeCopy(copy);
    assert.equal(existsSync(home), false, "[guards-12] and goes with it");
  });

  it("leaves out every node_modules and .git folder, and links the project's node_modules instead", () => {
    const root = projectOf(FILES);
    const copy = makeCopy(root, ["pkg/src"]);
    assert.equal(existsSync(join(copy.folder, "pkg", "src", ".git")), false, "[guards-12] no .git folder is copied");
    for (const [folder, name] of [["", "dep"], ["pkg", "near"], ["pkg/src", "inner"]]) {
      const linked = join(copy.folder, ...folder.split("/").filter((part) => part !== ""), "node_modules");
      assert.ok(lstatSync(linked).isSymbolicLink(), `[guards-12] ${folder || "the root"}'s node_modules is a link`);
      assert.equal(realpathSync(linked), join(root, ...folder.split("/").filter((part) => part !== ""), "node_modules"), "[guards-12] to the project's own");
      assert.ok(existsSync(join(linked, name, "index.js")), "[guards-12] so the copy uses the installed dependencies");
    }
    removeCopy(copy);
  });

  it("follows a link to a file and to a folder", { skip: process.platform === "win32" }, () => {
    const root = projectOf(FILES);
    symlinkSync(join(root, "other", "skipped.txt"), join(root, "pkg", "src", "linked.txt"));
    symlinkSync(join(root, "other"), join(root, "pkg", "src", "linked"));
    const copy = makeCopy(root, ["pkg/src"]);
    assert.ok(lstatSync(join(copy.folder, "pkg", "src", "linked.txt")).isFile(), "[guards-12] a linked file is copied as a file");
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "linked", "skipped.txt"), "utf8"), "not copied\n", "[guards-12] a linked folder is copied whole");
    removeCopy(copy);
  });

  it("refuses a link back to a folder that holds it, leaving no folder behind", { skip: process.platform === "win32" }, () => {
    const root = projectOf(FILES);
    symlinkSync(join(root, "pkg"), join(root, "pkg", "src", "loop"));
    const before = readdirSync(tmpdir()).filter((name) => name.startsWith("spex-guard-"));
    assert.throws(() => makeCopy(root, ["pkg/src"]), /pkg\/src\/loop\/src links back to a folder that holds it/);
    assert.deepEqual(readdirSync(tmpdir()).filter((name) => name.startsWith("spex-guard-")), before, "[guards-28] a copy that fails is removed");
  });

  /** The `spex-guard-` folders under the OS temp folder. */
  const guardFolders = (): string[] => readdirSync(tmpdir()).filter((name) => name.startsWith("spex-guard-"));

  for (const [kind, target, linkPath, paths] of [
    ["a file", "outside.txt", "pkg/src/ext.txt", ["pkg/src"]],
    ["a folder", "", "pkg/src/ext", ["pkg/src"]],
    ["a file, named as a copied path itself,", "outside.txt", "pkg/ext.txt", ["pkg/src", "pkg/ext.txt"]],
    ["a folder, named as a copied path itself,", "", "ext", ["ext"]],
  ] as const) {
    it(`refuses a link to ${kind} outside the project, leaving no folder behind`, { skip: process.platform === "win32" }, () => {
      const root = projectOf(FILES);
      const outside = projectOf({ "outside.txt": "secret\n" });
      symlinkSync(target === "" ? outside : join(outside, target), join(root, ...linkPath.split("/")));
      const before = guardFolders();
      assert.throws(
        () => makeCopy(root, paths),
        (error: unknown) => error instanceof Error && error.message === `${linkPath} leads out of the project`,
        `[guards-12] ${linkPath} is refused, by its path from the root`,
      );
      assert.deepEqual(guardFolders(), before, "[guards-28] a copy that fails is removed");
    });
  }

  it("copies a project reached through a link to its folder", { skip: process.platform === "win32" }, () => {
    const real = projectOf(FILES);
    const holder = projectOf({});
    const root = join(holder, "linked-project");
    symlinkSync(real, root, "dir");
    const copy = makeCopy(root, ["pkg/src", "pkg/package.json"]);
    assert.deepEqual(copy.files, ["pkg/package.json", "pkg/src/a.mjs", "pkg/src/deep/b.mjs"], "[guards-12] nothing in the project is refused");
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "a.mjs"), "utf8"), FILES["pkg/src/a.mjs"]);
    removeCopy(copy);
  });

  it("leaves every .DS_Store out of the copy and its files", () => {
    const root = projectOf({ ...FILES, "pkg/src/.DS_Store": "mac\n", "pkg/src/deep/.DS_Store": "mac\n" });
    const copy = makeCopy(root, ["pkg/src"]);
    assert.equal(existsSync(join(copy.folder, "pkg", "src", ".DS_Store")), false, "[guards-12] not at the top of a copied folder");
    assert.equal(existsSync(join(copy.folder, "pkg", "src", "deep", ".DS_Store")), false, "[guards-12] nor nested");
    assert.ok(!copy.files.some((path) => path.endsWith(".DS_Store")), "[guards-12] nor among the copied files");
    removeCopy(copy);
  });

  it("lists every file copied, by its path from the root with /, in order", () => {
    const root = projectOf({ ...FILES, "pkg/src/Z.mjs": "z\n", "pkg/src/deep/a b.mjs": "ab\n" });
    const copy = makeCopy(root, ["pkg/src", "pkg/package.json", "guards/bindings/x"]);
    assert.deepEqual(copy.files, [
      "guards/bindings/x/binding.mjs",
      "pkg/package.json",
      "pkg/src/Z.mjs",
      "pkg/src/a.mjs",
      "pkg/src/deep/a b.mjs",
      "pkg/src/deep/b.mjs",
    ]);
    removeCopy(copy);
  });

  it("keeps each copied file's mode, a read-only file read-only", { skip: process.platform === "win32" }, () => {
    const root = projectOf(FILES);
    chmodSync(join(root, "pkg", "src", "a.mjs"), 0o444);
    chmodSync(join(root, "pkg", "src", "deep", "b.mjs"), 0o755);
    const copy = makeCopy(root, ["pkg/src"]);
    assert.equal(statSync(join(copy.folder, "pkg", "src", "a.mjs")).mode & 0o777, 0o444, "[guards-12] a read-only file stays read-only");
    assert.equal(statSync(join(copy.folder, "pkg", "src", "deep", "b.mjs")).mode & 0o777, 0o755, "[guards-12] an executable file stays executable");
    removeCopy(copy);
  });

  it("takes one digest over the sorted paths and the bytes of everything copied", () => {
    const first = makeCopy(projectOf(FILES), ["pkg/src", "pkg/package.json"]);
    const again = makeCopy(projectOf(FILES), ["pkg/package.json", "pkg/src"]);
    assert.match(first.digest, /^[0-9a-f]{64}$/);
    assert.equal(again.digest, first.digest, "[guards-12] the same files give the same digest, whatever the order they are named in");
    const edited = makeCopy(projectOf({ ...FILES, "pkg/src/a.mjs": "export const a = 2;\n" }), ["pkg/src", "pkg/package.json"]);
    assert.notEqual(edited.digest, first.digest, "[guards-12] a changed byte changes it");
    const { "pkg/src/a.mjs": moved, ...rest } = FILES;
    const renamed = makeCopy(projectOf({ ...rest, "pkg/src/c.mjs": moved }), ["pkg/src", "pkg/package.json"]);
    assert.notEqual(renamed.digest, first.digest, "[guards-12] a changed path changes it");
    const dependency = makeCopy(projectOf({ ...FILES, "node_modules/dep/index.js": "other\n" }), ["pkg/src", "pkg/package.json"]);
    assert.equal(dependency.digest, first.digest, "[guards-12] what is linked, not copied, is no part of it");
    for (const copy of [first, again, edited, renamed, dependency]) removeCopy(copy);
  });

  it("marks in the digest each file its owner may execute", { skip: process.platform === "win32" }, () => {
    const paths = ["pkg/src", "pkg/package.json"];
    const plain = makeCopy(projectOf(FILES), paths);
    const executable = projectOf(FILES);
    chmodSync(join(executable, "pkg", "src", "a.mjs"), 0o755);
    const marked = makeCopy(executable, paths);
    assert.notEqual(marked.digest, plain.digest, "[guards-12] the same bytes with one file executable give another digest");
    const again = projectOf(FILES);
    chmodSync(join(again, "pkg", "src", "a.mjs"), 0o755);
    const same = makeCopy(again, paths);
    assert.equal(same.digest, marked.digest, "[guards-12] the same bytes and modes give the same digest");
    for (const copy of [plain, marked, same]) removeCopy(copy);
  });

  it("lists where a link led and the link, by their paths from the root, and nothing where no link is met", { skip: process.platform === "win32" }, () => {
    const none = makeCopy(projectOf(FILES), ["pkg/src", "pkg/package.json"]);
    assert.deepEqual(none.linked, [], "[guards-26] a copy with no link lists none");
    removeCopy(none);
    const root = projectOf(FILES);
    symlinkSync(join(root, "other", "skipped.txt"), join(root, "pkg", "src", "linked.txt"));
    const file = makeCopy(root, ["pkg/src"]);
    assert.deepEqual(file.linked, ["other/skipped.txt", "pkg/src/linked.txt"], "[guards-26] a link to a file lists that file, and the link");
    removeCopy(file);
    const folderRoot = projectOf({ ...FILES, "other/deep/more.txt": "more\n" });
    symlinkSync(join(folderRoot, "other"), join(folderRoot, "pkg", "src", "linked"));
    const folder = makeCopy(folderRoot, ["pkg/src"]);
    assert.deepEqual(folder.linked, ["other", "pkg/src/linked"], "[guards-26] a link to a folder lists that folder and the link, not each file under it");
    removeCopy(folder);
  });

  it("lists a link that stands above a declared path, and where it led", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ "real/src/a.mjs": "export const a = 1;\n" });
    symlinkSync(join(root, "real"), join(root, "alias"));
    const copy = makeCopy(root, ["alias/src"]);
    assert.deepEqual(copy.files, ["alias/src/a.mjs"], "[guards-12] the file is copied at the declared path");
    assert.deepEqual(copy.linked, ["alias", "real/src"], "[guards-26] the link above the declared path is listed, as is where it led");
    removeCopy(copy);
  });

  it("copies a folder `--output` wrote like any other folder: the mark leaves nothing out", () => {
    const root = projectOf({
      ...FILES,
      [`pkg/src/out/g/${KEPT_FILE}`]: `${KEPT_MARK}\nguard g\n`,
      "pkg/src/out/g/sequences.tla": "kept\n",
      "pkg/src/out/notes.txt": "the project's own\n",
      [`kept/g/${KEPT_FILE}`]: `${KEPT_MARK}\n`,
      "kept/g/x.txt": "x\n",
      [`kept/g/in/${KEPT_FILE}`]: `${KEPT_MARK}\n`,
    });
    const copy = makeCopy(root, ["pkg/src", "kept/g"]);
    assert.deepEqual(
      copy.files,
      [
        `kept/g/in/${KEPT_FILE}`,
        `kept/g/${KEPT_FILE}`,
        "kept/g/x.txt",
        "pkg/src/a.mjs",
        "pkg/src/deep/b.mjs",
        "pkg/src/out/g/sequences.tla",
        `pkg/src/out/g/${KEPT_FILE}`,
        "pkg/src/out/notes.txt",
      ],
      "[guards-12] every file of a marked folder is copied and listed, in a copied folder or declared itself",
    );
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "out", "g", KEPT_FILE), "utf8"), `${KEPT_MARK}\nguard g\n`, "[guards-12] the mark is copied as any file");
    assert.equal(readFileSync(join(copy.folder, "pkg", "src", "out", "g", "sequences.tla"), "utf8"), "kept\n");
    removeCopy(copy);
  });

  it("lists each link met on the way to where a link led: one its target passes through, and a link to a link", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ "c/file.mjs": "export const c = 1;\n", "src/own.mjs": "export {};\n", "a/keep.txt": "", "x/keep.txt": "" });
    symlinkSync(join("..", "c"), join(root, "a", "b"));
    symlinkSync(join("..", "a", "b", "file.mjs"), join(root, "src", "through.mjs"));
    symlinkSync(join("..", "c", "file.mjs"), join(root, "x", "second"));
    symlinkSync(join("..", "x", "second"), join(root, "src", "chained.mjs"));
    const copy = makeCopy(root, ["src"]);
    assert.deepEqual(copy.files, ["src/chained.mjs", "src/own.mjs", "src/through.mjs"]);
    // Pointing `a/b` or `x/second` elsewhere changes what is copied, and neither is under `src`.
    assert.deepEqual(copy.linked, ["a/b", "c/file.mjs", "src/chained.mjs", "src/through.mjs", "x/second"], "[guards-26] every link met and the place they led to");
    removeCopy(copy);
  });

  for (const [order, paths] of [
    ["the folder first", ["pkg/src", "pkg/src/a.mjs"]],
    ["the file first", ["pkg/src/a.mjs", "pkg/src"]],
  ] as const) {
    it(`copies once a read-only file two declared paths reach, ${order}`, { skip: process.platform === "win32" }, () => {
      const root = projectOf(FILES);
      chmodSync(join(root, "pkg", "src", "a.mjs"), 0o444);
      const copy = makeCopy(root, paths);
      assert.deepEqual(copy.files, ["pkg/src/a.mjs", "pkg/src/deep/b.mjs"], "[guards-12] the file is listed once");
      assert.equal(statSync(join(copy.folder, "pkg", "src", "a.mjs")).mode & 0o777, 0o444, "[guards-12] and stays read-only");
      assert.equal(readFileSync(join(copy.folder, "pkg", "src", "a.mjs"), "utf8"), FILES["pkg/src/a.mjs"]);
      removeCopy(copy);
    });
  }

  it("copies the file a link leads to once with the folder that holds it, read-only", { skip: process.platform === "win32" }, () => {
    const root = projectOf(FILES);
    chmodSync(join(root, "pkg", "src", "a.mjs"), 0o444);
    // The link leads to a file of a declared folder, from a declared folder of its own.
    symlinkSync(join(root, "pkg", "src", "a.mjs"), join(root, "pkg", "src", "deep", "a-link.mjs"));
    const copy = makeCopy(root, ["pkg/src", "pkg/src/deep"]);
    assert.deepEqual(copy.files, ["pkg/src/a.mjs", "pkg/src/deep/a-link.mjs", "pkg/src/deep/b.mjs"], "[guards-12] each file is listed once");
    for (const path of ["a.mjs", "deep/a-link.mjs"]) {
      assert.equal(statSync(join(copy.folder, "pkg", "src", ...path.split("/"))).mode & 0o777, 0o444, `[guards-12] ${path} stays read-only`);
    }
    removeCopy(copy);
  });

  it("keeps a copied file's mode exactly, whatever the mask of the process", { skip: process.platform === "win32" }, () => {
    const root = projectOf(FILES);
    chmodSync(join(root, "pkg", "src", "a.mjs"), 0o664);
    const mask = process.umask(0o077);
    try {
      const copy = makeCopy(root, ["pkg/src"]);
      assert.equal(statSync(join(copy.folder, "pkg", "src", "a.mjs")).mode & 0o777, 0o664, "[guards-12] the mask takes nothing from the mode");
      removeCopy(copy);
    } finally {
      process.umask(mask);
    }
  });

  it("keeps each copied folder's mode, a read-only folder read-only and holding its files, and removes the copy whole", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ ...FILES, "pkg/src/locked/c.mjs": "export const c = 3;\n" });
    chmodSync(join(root, "pkg", "src", "locked"), 0o555);
    chmodSync(join(root, "pkg", "src"), 0o750);
    try {
      const copy = makeCopy(root, ["pkg/src"]);
      assert.equal(statSync(join(copy.folder, "pkg", "src", "locked")).mode & 0o777, 0o555, "[guards-12] a read-only folder stays read-only");
      assert.equal(readFileSync(join(copy.folder, "pkg", "src", "locked", "c.mjs"), "utf8"), "export const c = 3;\n", "[guards-12] and holds its file");
      assert.equal(statSync(join(copy.folder, "pkg", "src")).mode & 0o777, 0o750, "[guards-12] the declared folder keeps its own mode");
      assert.ok(copy.files.includes("pkg/src/locked/c.mjs"), "[guards-12] the file is among those copied");
      const home = copy.home;
      removeCopy(copy);
      assert.equal(existsSync(home), false, "[guards-28] a copy holding a read-only folder is removed whole");
    } finally {
      // The suite removes the project with rmSync, which a read-only folder stops for any user but root.
      chmodSync(join(root, "pkg", "src"), 0o755);
      chmodSync(join(root, "pkg", "src", "locked"), 0o755);
    }
  });

  it("gives each folder above a declared path and the copy's root the mode of the project's folder", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ "lib/b.mjs": "export const b = 2;\n", "lib/other.mjs": "not copied\n" });
    chmodSync(join(root, "lib"), 0o555);
    chmodSync(root, 0o750);
    try {
      const copy = makeCopy(root, ["lib/b.mjs"]);
      assert.equal(statSync(join(copy.folder, "lib")).mode & 0o777, 0o555, "[guards-12] the folder above a declared file takes the project's mode");
      assert.equal(readFileSync(join(copy.folder, "lib", "b.mjs"), "utf8"), "export const b = 2;\n", "[guards-12] and holds the declared file");
      assert.deepEqual(readdirSync(join(copy.folder, "lib")).filter((name) => name !== "node_modules"), ["b.mjs"], "[guards-12] and nothing else of the project's");
      assert.equal(statSync(copy.folder).mode & 0o777, 0o750, "[guards-12] the copy's root takes the project root's mode");
      const home = copy.home;
      removeCopy(copy);
      assert.equal(existsSync(home), false, "[guards-28] a copy whose folders are read-only is removed whole");
    } finally {
      // The suite removes the project with rmSync, which a read-only folder stops for any user but root.
      chmodSync(root, 0o755);
      chmodSync(join(root, "lib"), 0o755);
    }
  });

  it("changes the state, not the digest, where only a folder above a declared path changes its mode", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ "lib/b.mjs": "export const b = 2;\n" });
    chmodSync(join(root, "lib"), 0o755);
    const open = makeCopy(root, ["lib/b.mjs"]);
    chmodSync(join(root, "lib"), 0o555);
    try {
      const locked = makeCopy(root, ["lib/b.mjs"]);
      assert.equal(locked.digest, open.digest, "[guards-12] a folder's mode is no part of the digest");
      assert.notEqual(locked.state, open.state, "[guards-12] but the changed mode of a folder above a declared path changes the state");
      const home = locked.home;
      removeCopy(locked);
      assert.equal(existsSync(home), false, "[guards-28] and the copy is removed whole");
    } finally {
      chmodSync(join(root, "lib"), 0o755);
    }
    removeCopy(open);
  });

  it("takes one state over the digest and the mode of every file and folder copied", { skip: process.platform === "win32" }, () => {
    const paths = ["pkg/src", "pkg/package.json"];
    const first = makeCopy(projectOf(FILES), paths);
    const again = makeCopy(projectOf(FILES), paths);
    assert.match(first.state, /^[0-9a-f]{64}$/);
    assert.equal(again.state, first.state, "[guards-12] the same files and modes give the same state");
    const fileRoot = projectOf(FILES);
    chmodSync(join(fileRoot, "pkg", "src", "a.mjs"), 0o444);
    const readOnly = makeCopy(fileRoot, paths);
    chmodSync(join(fileRoot, "pkg", "src", "a.mjs"), 0o644);
    const writable = makeCopy(fileRoot, paths);
    assert.equal(writable.digest, readOnly.digest, "[guards-12] a file's mode, its owner's execute bit aside, is no part of the digest");
    assert.notEqual(writable.state, readOnly.state, "[guards-12] but a file's changed mode changes the state");
    const folderRoot = projectOf(FILES);
    chmodSync(join(folderRoot, "pkg", "src", "deep"), 0o755);
    const open = makeCopy(folderRoot, paths);
    chmodSync(join(folderRoot, "pkg", "src", "deep"), 0o555);
    try {
      const locked = makeCopy(folderRoot, paths);
      assert.equal(locked.digest, open.digest, "[guards-12] a folder's mode is no part of the digest");
      assert.notEqual(locked.state, open.state, "[guards-12] but a copied folder's changed mode changes the state");
      removeCopy(locked);
    } finally {
      chmodSync(join(folderRoot, "pkg", "src", "deep"), 0o755);
    }
    for (const copy of [first, again, readOnly, writable, open]) removeCopy(copy);
  });

  it("tells whether a real path is a folder or under it", () => {
    // Paths with the host's separator: on POSIX "/a/b", "/a/b/c" and "/a/bc".
    const ab = `${sep}a${sep}b`;
    assert.equal(inside(ab, ab), true, "the folder itself");
    assert.equal(inside(ab, `${ab}${sep}c`), true, "a path under it");
    assert.equal(inside(ab, `${ab}c`), false, "a name that only starts the same");
    assert.equal(inside(sep, `${sep}x`), true, "under a root that ends in the separator");
    assert.equal(inside(sep, sep), true, "the root itself");
  });

  it("leaves out a declared entry that is neither a file nor a folder, the folders above it standing", { skip: process.platform === "win32" }, () => {
    const root = projectOf({ "run/deep/keep.txt": "" });
    execFileSync("mkfifo", [join(root, "run", "deep", "pipe")]);
    const copy = makeCopy(root, ["run/deep/pipe"]);
    assert.deepEqual(copy.files, [], "[guards-12] the entry is no file to copy");
    assert.deepEqual(readdirSync(join(copy.folder, "run", "deep")), [], "[guards-12] and the folders above it are made all the same");
    removeCopy(copy);
  });

  it("tells a path into a copy relative to the copy, as a path and as a file URL", () => {
    const copy = makeCopy(projectOf(FILES), ["pkg/src"]);
    const file = join(copy.folder, "pkg", "src", "a.mjs");
    const left = join(copy.scratch, "left.txt");
    assert.equal(
      relativeToCopy(`Cannot find module '${file}' imported from ${pathToFileURL(join(copy.folder, "binding.mjs")).href}`, copy.home),
      `Cannot find module '${join("pkg", "src", "a.mjs")}' imported from binding.mjs`,
      "[guards-36] a copied file is named by the path it has in the project",
    );
    assert.equal(relativeToCopy(`no such folder ${copy.folder}`, copy.home), "no such folder .", "[guards-36] the copy's folder itself is .");
    assert.equal(relativeToCopy(`cannot open ${left}`, copy.home), `cannot open ${join("..", "tmp", "left.txt")}`, "[guards-36] what lies in the copy's temp folder is beside it");
    assert.equal(relativeToCopy("the queue is full", copy.home), "the queue is full", "a cause that names no path stays as it is");
    removeCopy(copy);
  });
});

describe("guards-28: copy: removing a copy", () => {
  it("removes the copy and leaves the project, its node_modules included, as it was", () => {
    const root = projectOf(FILES);
    const copy = makeCopy(root, ["pkg/src"]);
    writeFileSync(join(copy.scratch, "left-behind.txt"), "x");
    writeFileSync(join(copy.folder, "pkg", "src", "a.mjs"), "changed in the copy\n");
    removeCopy(copy);
    assert.equal(existsSync(copy.home), false, "[guards-12] the folder is removed");
    for (const [path, text] of Object.entries(FILES)) {
      assert.equal(readFileSync(join(root, ...path.split("/")), "utf8"), text, `[guards-28] ${path} is as it was`);
    }
  });

  it("removes every copy still standing at once", () => {
    const root = projectOf(FILES);
    const copies = [makeCopy(root, ["pkg/src"]), makeCopy(root, ["pkg/package.json"])];
    removeCopies();
    for (const copy of copies) assert.equal(existsSync(copy.home), false, "[guards-28] no copy outlives its run");
    assert.ok(existsSync(join(root, "node_modules", "dep", "index.js")), "[guards-28] the project's dependencies stay");
  });
  it("makes a folder for what a run writes beside its copies, removed alone or with them", () => {
    const [one, two] = [makeHome(), makeHome()];
    assert.ok(existsSync(one) && existsSync(two) && one !== two);
    assert.ok(one.startsWith(realpathSync.native(tmpdir())), "under the OS temp folder");
    writeFileSync(join(one, "SpexModel.tla"), "x");
    removeFolder(one);
    assert.equal(existsSync(one), false);
    removeCopies();
    assert.equal(existsSync(two), false, "[guards-28] no folder outlives its run");
  });
});
