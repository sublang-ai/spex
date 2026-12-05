// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTag } from "./release-version.mjs";

const ide = "sublang-ai/spex-ide";
const hosts = ["packages/core", "apps/desktop", "apps/server"];

// A full CI run's verdict already requires every matrix row. The two
// app-only jobs distinguish it from a green selected or CLI-only run.
function fullAppJobs(jobs) {
  return jobs.some(job => job.name === "checks" && job.conclusion === "success") &&
    ["journeys", "desktop-browser"].every(group =>
      jobs.some(job => job.conclusion === "success" && job.name.startsWith(group + " (")));
}

function adopted(lock, candidate) {
  return hosts.every(host => {
    for (const parent of [host, host.split("/")[0], ""]) {
      const path = [parent, "node_modules/@sublang/spex"].filter(Boolean).join("/");
      const entry = lock.packages?.[path];
      if (entry) return !entry.link && entry.version === candidate.version &&
        entry.resolved === `https://registry.npmjs.org/@sublang/spex/-/spex-${candidate.version}.tgz` &&
        /^sha(?:256|384|512)-[A-Za-z0-9+/]+={0,2}$/.test(entry.integrity ?? "");
    }
    return false;
  });
}

/** Stable major promotions use the already published beta from this
 * commit, adopted on a merged PR whose head passed full IDE validation. */
export function verifyPromotion({ release, releases, commitFor, runsSince, jobsFor, pullsFor, lockAt }) {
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
    if (run.conclusion !== "success" || run.event !== "workflow_dispatch" || run.head_repository?.full_name !== ide) continue;
    const pulls = pullsFor(run.head_branch);
    if (!pulls.some(pr => pr.merged_at && pr.base.repo.full_name === ide && pr.base.ref === "main" && pr.head.sha === run.head_sha)) continue;
    if (!fullAppJobs(jobsFor(run.id))) continue;
    const lock = lockAt(run.head_sha);
    if (beta.some(candidate => adopted(lock, candidate))) return;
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
        runsSince: since => pages(`repos/${ide}/actions/workflows/ci.yml/runs?event=workflow_dispatch&status=success&per_page=100&created=${encodeURIComponent(">=" + since)}`, "workflow_runs"),
        jobsFor: id => pages(`repos/${ide}/actions/runs/${id}/jobs?per_page=100`, "jobs"),
        pullsFor: branch => pages(`repos/${ide}/pulls?state=closed&base=main&head=${encodeURIComponent(ide.split("/")[0] + ":" + branch)}&per_page=100`),
        lockAt: sha => JSON.parse(api("-H", "Accept: application/vnd.github.raw+json", `repos/${ide}/contents/package-lock.json?ref=${sha}`)),
      });
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
