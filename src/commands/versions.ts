// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import {
  compareVersions, isPathRequest, parseRequirement, parseVersion, REQUESTS_FILE, satisfies,
  type Conflict, type ConflictRequirement, type Requests,
} from "../lib/environment/index.js";

/** Explain a bare add or a single unmet requirement from the index that
 * failed it. A pin for a dependency cannot relax its parent's requirement. */
export function versionFailure(
  name: string,
  registry: string,
  versions: NonNullable<Conflict["versions"]>,
  context?: { need: ConflictRequirement; requests: Requests; adding?: string },
): string {
  const need = context?.need;
  const parent = need && need.by !== REQUESTS_FILE ? need.by : undefined;
  const saved = context && context.adding !== name;
  const who = parent ? `${parent} requires` : saved ? "spex.yaml requests" : "you asked for";
  const subject = need ? `${who} ${name}@${need.requirement}, but ${registry}` : `${name} at ${registry}`;
  const requirement = need && parseRequirement(need.requirement);
  const matches = requirement ? versions.filter((entry) => satisfies(entry.version, requirement)) : versions;
  const visible = matches.filter((entry) => !entry.suppressed);
  const yanked = visible.length > 0 && visible.every((entry) => entry.yanked);
  const available = versions.filter((entry) => !entry.suppressed);
  const active = available.filter((entry) => !entry.yanked);
  const choices = yanked ? visible : active.length ? active : available;
  choices.sort((a, b) => compareVersions(b.version, a.version));
  const stable = choices.find((entry) => !parseVersion(entry.version).prerelease.length);
  const prereleases = !stable && active.length > 0 && requirement?.op !== "exact";

  let reason: string;
  if (yanked) reason = need ? "has only yanked matches" : "has only yanked versions";
  else if (matches.length && !visible.length) {
    reason = requirement?.op === "exact" ? "has suppressed that version" : "has suppressed all matching versions";
  } else if (prereleases) {
    reason = active.length === available.length ? "has only prereleases" : "has only prereleases left after yanks";
  } else if (!need) reason = "has no published versions";
  else reason = requirement?.op === "exact" ? "has no such version" : "has no matching version";

  const pin = stable ?? choices[0];
  const list = choices.slice(0, 3).map((entry) => entry.version).join(", ");
  const label = yanked || prereleases ? "" : pin?.yanked ? "yanked " : "found ";
  const shown = pin ? ` (${label}${list}${choices.length > 3 ? ", …" : ""})` : "";
  let action: string;
  if (parent && context) {
    const source = context.requests.packages[parent];
    const where = source && context.adding !== parent ? " in spex.yaml" : "";
    action = source && isPathRequest(source)
      ? `change the ${name} requirement in ${source.path}/meta.yaml`
      : `choose a different release of ${parent}${where} or ask its publisher to update the requirement`;
  } else if (!pin) {
    action = `ask the publisher of ${name} for an available release`;
  } else {
    const fix = saved ? `set ${name} to ${pin.version} in spex.yaml, then spex update` : `spex add ${name}@${pin.version}`;
    action = pin.yanked ? `to use a yanked version, ${saved ? "" : "run "}${fix}` : fix;
  }
  return `${subject} ${reason}${shown} — ${action}`;
}
