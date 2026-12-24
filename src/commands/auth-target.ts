// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { join } from "node:path";
import { environmentRegistry } from "../lib/environment/requests.js";
import { canonicalOrigin, OriginRefused } from "../lib/instance.js";
import { nearestRequestsFolder, registrySettings } from "./environment.js";
import { addressRefusal } from "./home.js";

/** The registry an account command acts on (cli-10, cli-11, cli-12): the
 * one `--registry` names, else this folder's, else the default. */
export function authTarget(registry: string | undefined): string {
  if (registry !== undefined) return registryOption(registry);
  const folder = nearestRequestsFolder();
  const settings = folder === null ? null : registrySettings(join(folder, "spex.yaml"));
  return registryOption(environmentRegistry(settings).origin);
}

export function registryOption(origin: string): string {
  try { return canonicalOrigin(origin); }
  catch (error) {
    if (error instanceof OriginRefused) throw addressRefusal("--registry", origin, error);
    throw error;
  }
}
