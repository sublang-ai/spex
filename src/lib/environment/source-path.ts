// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { spexDir } from "./layout.js";

/** Where a path is on disk, spelled as the file system spells it: its
 * nearest standing ancestor with every link resolved and every short
 * name made long, and the rest as written. */
export function actualPath(path: string): string {
  const rest: string[] = [];
  for (let current = resolve(path); ; current = dirname(current)) {
    try {
      return join(realpathSync.native(current), ...rest.reverse());
    } catch {
      if (dirname(current) === current) return resolve(path);
      rest.push(basename(current));
    }
  }
}

/** Whether `inner` is `outer` or lies below it. */
export function within(outer: string, inner: string): boolean {
  const path = relative(outer, inner);
  return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

/** An install may replace everything under .spex/. Check both the
 * path as saved and the targets of links on either side (environments-2). */
export function managedSource(root: string, path: string): boolean {
  const managed = spexDir(root);
  const folder = resolve(root, path);
  return within(managed, folder) || within(actualPath(managed), actualPath(folder));
}
