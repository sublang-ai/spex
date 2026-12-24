// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// The conversion of an environment that requests and locks no package
// (environments-109, DR-266). Every other earlier input waits for its
// review, and nothing converts as a side effect of a read.
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { isMap, isScalar } from "yaml";

import { fileVersion, isObject, readVersioned, sha256, VersionConflictError, writeVersionedBytes, type FileVersion } from "../files.js";
import { serializeLock } from "./lock.js";
import { parseRequests, requestsDigest } from "./requests.js";
import { readPackageYaml } from "./yaml.js";

interface EmptyInput { bytes: Buffer; version: FileVersion; text: string; format: 1 | 2; doc: ReturnType<typeof readPackageYaml>["doc"] }

/** A file holding no package in a format this Spex can convert, else
 * null. `ignoreBOM` keeps the mark in the text, so offsets stay true. */
function emptyInput({ bytes, version }: ReturnType<typeof readVersioned>): EmptyInput | null {
  if (bytes === null) return null;
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return null; }
  const { doc, value } = readPackageYaml(text);
  if (!isObject(value) || !isObject(value.packages) || Object.keys(value.packages).length > 0) return null;
  const { format } = value;
  return format === 1 || format === 2 ? { bytes, version, text, format, doc } : null;
}

/** The conversion an environment is ready for, or null where it is
 * already in format 2 or has to stay as written. */
export function emptyReformat(root: string): { files: string[]; write(): void } | null {
  const requestsFile = join(root, "spex.yaml");
  const lockFile = join(root, "spex.lock");
  if ([requestsFile, lockFile].some((file) => lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink())) return null;
  const requests = emptyInput(readVersioned(requestsFile));
  if (requests === null) return null;
  const read = readVersioned(lockFile);
  const lock = emptyInput(read);
  if (read.bytes !== null && lock === null) return null;
  if (requests.format === 2 && lock?.format !== 1) return null;

  let next = requests.text;
  if (requests.format === 1) {
    const format = isMap(requests.doc?.contents) ? requests.doc.contents.get("format", true) : undefined;
    if (!isScalar(format) || !format.range) return null;
    next = `${next.slice(0, format.range[0])}2${next.slice(format.range[1])}`;
  }
  try { parseRequests(next); } catch { return null; }
  const nextLock = serializeLock({ format: 2, requests: requestsDigest(next), packages: {} });
  const written = sha256(next);
  return {
    files: [...(next !== requests.text ? ["spex.yaml"] : []), ...(nextLock !== lock?.text ? ["spex.lock"] : [])],
    write() {
      if (fileVersion(lockFile) !== read.version) throw new VersionConflictError(lockFile);
      if (next !== requests.text) writeVersionedBytes(requestsFile, next, requests.version);
      if (nextLock === lock?.text) return;
      if (fileVersion(requestsFile) !== written) throw new VersionConflictError(requestsFile);
      try { writeVersionedBytes(lockFile, nextLock, read.version); }
      catch (error) {
        if (next !== requests.text) {
          try { writeVersionedBytes(requestsFile, requests.bytes, written); }
          catch (restore) {
            const causes = [error, restore].map((cause) => cause instanceof Error ? cause.message : String(cause));
            throw new AggregateError([error, restore], causes.join("; "));
          }
        }
        throw error;
      }
    },
  };
}

/**
 * Bring an environment that requests and locks no package to format 2
 * where `spex.yaml` or `spex.lock` is in format 1, and return the names
 * of the files written. Only the format's value changes in `spex.yaml`.
 * Any other environment stays as written and returns an empty list. A
 * file changed meanwhile is refused as a conflict (DR-111), and a failed
 * second write restores the first. An `AggregateError` holds the failed
 * write and the failed restore, in that order.
 */
export function reformatEmptyEnvironment(root: string): string[] {
  const pending = emptyReformat(root);
  pending?.write();
  return pending?.files ?? [];
}
