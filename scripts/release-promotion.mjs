// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTag } from "./release-version.mjs";

/** A stable major promotion names the commit of an already published
 * beta of the same version. It consults no consuming repository: each
 * consumer adopts the new major on its own schedule. */
export function verifyPromotion({ release, releases, commitFor }) {
  if (release.channel !== "cli" || release.beta) return;
  const published = releases.filter(item => !item.draft && item.published_at && /^cli-v/.test(item.tag_name))
    .map(item => parseTag(item.tag_name));
  const major = release.base.split(".")[0];
  // SemVer major increments mark breaks. Patches/minors on an already
  // released major (including maintenance branches) need no beta.
  if (!published.some(item => !item.beta) || published.some(item => !item.beta && item.base.split(".")[0] === major)) return;
  const stableCommit = commitFor(release.tag);
  if (!published.some(item => item.beta && item.base === release.base && commitFor(item.tag) === stableCommit))
    throw new Error(`${release.tag} needs a published ${release.base}-beta.N on the same commit`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const release = parseTag(process.env.RELEASE_TAG ?? "");
    if (release.channel === "cli" && !release.beta) {
      const api = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
      verifyPromotion({
        release,
        releases: JSON.parse(api(`repos/${process.env.GITHUB_REPOSITORY}/releases?per_page=100`, "--paginate", "--slurp")).flat(),
        commitFor: tag => execFileSync("git", ["rev-parse", "--verify", `refs/tags/${tag}^{commit}`], { encoding: "utf8" }).trim(),
      });
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
