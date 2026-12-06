// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTag } from "./release-version.mjs";

const ide = "sublang-ai/spex-ide";
// Only the full-validation verdict of the consuming repository can stamp
// a release as adopted. Its stamp names the version verified by that run.
function validatedBeta(jobs, candidates) {
  const verdict = jobs.find(job => job.name === "checks" && job.conclusion === "success");
  return candidates.some(({ tag }) => verdict?.steps?.some(step =>
    step.name === `Validated CLI ${tag}` && step.conclusion === "success"));
}

/** Stable major promotions use the already published beta from this
 * commit, adopted on a merged PR whose head passed full IDE validation. */
export function verifyPromotion({ release, releases, commitFor, runsSince, jobsFor, pullsFor }) {
  if (release.channel !== "cli" || release.beta) return;
  const published = releases.filter(item => !item.draft && item.published_at && /^cli-v/.test(item.tag_name))
    .map(item => ({ ...parseTag(item.tag_name), publishedAt: item.published_at }));
  const major = release.base.split(".")[0];
  // SemVer major increments mark breaks. Patches/minors on an already
  // released major (including maintenance branches) need no adoption.
  if (!published.some(item => !item.beta) || published.some(item => !item.beta && item.base.split(".")[0] === major)) return;
  const stableCommit = commitFor(release.tag);
  const beta = published.filter(item => item.beta && item.base === release.base && commitFor(item.tag) === stableCommit)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (!beta.length) throw new Error(`${release.tag} needs a published ${release.base}-beta.N on the same commit`);
  const since = beta.map(item => item.publishedAt).sort()[0];
  for (const run of runsSince(since)) {
    if (run.name !== "CI" || run.conclusion !== "success" || run.event !== "workflow_dispatch" || run.head_repository?.full_name !== ide) continue;
    const pulls = pullsFor(run.head_branch);
    if (!pulls.some(pr => pr.merged_at && pr.base.repo.full_name === ide && pr.base.ref === "main" && pr.head.sha === run.head_sha)) continue;
    if (validatedBeta(jobsFor(run.id), beta)) return;
  }
  throw new Error(`${release.tag} needs a merged adoption PR in ${ide} whose head passed full app CI with a published beta from this commit`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const release = parseTag(process.env.RELEASE_TAG ?? "");
    if (release.channel === "cli" && !release.beta) {
      const api = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
      const pages = (path, key) => JSON.parse(api(path, "--paginate", "--slurp")).flatMap(page => key ? page[key] : page);
      const repo = process.env.GITHUB_REPOSITORY;
      verifyPromotion({
        release, releases: pages(`repos/${repo}/releases?per_page=100`),
        commitFor: tag => execFileSync("git", ["rev-parse", "--verify", `refs/tags/${tag}^{commit}`], { encoding: "utf8" }).trim(),
        runsSince: since => pages(`repos/${ide}/actions/runs?event=workflow_dispatch&status=success&per_page=100&created=${encodeURIComponent(">=" + since)}`, "workflow_runs"),
        jobsFor: id => pages(`repos/${ide}/actions/runs/${id}/jobs?per_page=100`, "jobs"),
        pullsFor: branch => pages(`repos/${ide}/pulls?state=closed&base=main&head=${encodeURIComponent(ide.split("/")[0] + ":" + branch)}&per_page=100`),
      });
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
