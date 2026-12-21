// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { join } from "node:path";
import { environmentRegistry } from "../lib/environment/requests.js";
import type { HomeFile, HomeInstance } from "../lib/home-file.js";
import type { AuthScope } from "../lib/git-host.js";
import { canonicalOrigin, OriginRefused } from "../lib/instance.js";
import { nearestRequestsFolder, registrySettings } from "./environment.js";
import { addressRefusal, defaultInstance, namedInstance } from "./home.js";
import { Refusal } from "./run.js";

/** The auth default is registry purpose, including for a legacy source.
 * Merely signing in never migrates that source or upgrades a Space slot. */
export function authTarget(home: HomeFile | null, values: { space?: string; registry?: string }): { target: HomeInstance; scope: AuthScope } {
  if (values.space !== undefined && values.registry !== undefined) throw new Refusal("--registry and --space together — give one");
  if (values.space !== undefined) return { target: namedInstance(home, values.space), scope: "space" };
  let origin = values.registry;
  if (origin === undefined) {
    const folder = nearestRequestsFolder();
    const settings = folder === null ? null : registrySettings(join(folder, "spex.yaml"));
    origin = environmentRegistry(settings, { origin: defaultInstance(home).origin, instances: home?.instances ?? [] }).origin;
  }
  return { target: { origin: registryOption(origin), clientId: "spex" }, scope: "registry" };
}

export function registryOption(origin: string): string {
  try { return canonicalOrigin(origin); }
  catch (error) {
    if (error instanceof OriginRefused) throw addressRefusal("--registry", origin, error);
    throw error;
  }
}
