#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# Merge a pull request the moment its head's checks are green (release-29,
# DR-145): the way to merge where the repository cannot hold branch
# protection — a private repository on GitHub's free plan — and a
# stand-in for `gh pr merge --auto` elsewhere.
# GitHub's rollup keeps the checks of every run on the head, so only each
# workflow's newest run is judged; a status context has no run, stays,
# and is judged by its state. Maintenance PR policy contexts do not
# govern the default branch. The latest `checks` and `artifact-policy`
# results must both succeed. The merge names the head checked, so a
# push between the read and the merge is refused, not merged.
# (A close and reopen adds a run; a re-run replaces its own run's checks.)
# Start it once the head's newest run exists: a run that has not yet
# created its jobs leaves the earlier run's checks looking current.
#   npm run merge-on-green -- <number>
set -euo pipefail
number="${1:?pull request number}"
newest='.statusCheckRollup | map(select((.context // "") | startswith("artifact-policy/pr-") | not)) | map(. + {run: (((.detailsUrl // "") | capture("/runs/(?<r>[0-9]+)")? | .r | tonumber) // 0), name: (.name // .context), status: (.status // (if .state == "PENDING" or .state == "EXPECTED" then "PENDING" else "COMPLETED" end)), conclusion: (.conclusion // .state)}) | group_by(.workflowName) | map((map(.run) | max) as $m | map(select(.run == $m))) | add // []'
policy="$(dirname "$0")/artifact-policy.mjs"
head="$(gh pr view "$number" --json headRefOid --jq .headRefOid)"
echo "Waiting for the checks of #$number at ${head:0:8}"
missing_policy_polls=0
while true; do
  state="$(gh pr view "$number" --json headRefOid,mergeable,statusCheckRollup --jq "($newest)"' as $checks
    | ($checks | length > 0 and all(.[]; .status == "COMPLETED")) as $complete
    | any($checks[]; .context == "artifact-policy") as $hasPolicy
    | any($checks[]; .context == "artifact-policy" and .status == "COMPLETED" and .conclusion != "SUCCESS") as $policyFailed
    | (any($checks[]; .workflowName == "CI" and .name == "checks" and .status == "COMPLETED" and .conclusion == "SUCCESS")
       and all($checks[]; .conclusion == "SUCCESS" or .conclusion == "SKIPPED" or .conclusion == "NEUTRAL")) as $checksGreen
    | {head: .headRefOid, mergeable,
       done: ($policyFailed or ($complete and ($hasPolicy or ($checksGreen | not)))),
       green: ($complete and $checksGreen and $hasPolicy and ($policyFailed | not)),
       waitingPolicy: ($complete and $checksGreen and ($hasPolicy | not))}' 2>/dev/null || echo '{}')"
  # A failed or empty read is polled again; only another head is a move.
  now="$(printf '%s' "$state" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).head || ""' 2>/dev/null || true)"
  if [ -n "$now" ] && [ "$now" != "$head" ]; then
    echo "The head moved; run again for the new head." >&2; exit 2
  fi
  outcome="$(printf '%s' "$state" | node -pe '
    const s = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    s.done ? (s.green ? "green" : "red") : s.waitingPolicy ? "waiting-policy" : "pending"
  ' 2>/dev/null || echo pending)"
  if [ "$outcome" = green ]; then
    gh pr view "$number" --json headRefOid,title,body | node "$policy" pr-text "$head"
    gh pr merge "$number" --merge --match-head-commit "$head" || { echo "GitHub refused the merge; if the head moved, run again for the new head." >&2; exit 2; }
    echo "Merged #$number"; exit 0
  elif [ "$outcome" = red ]; then
    echo "The checks finished without successful CI and artifact-policy gates or with another failure:" >&2
    gh pr view "$number" --json statusCheckRollup --jq "($newest)"' | .[] | select((.conclusion != "SUCCESS" and .conclusion != "SKIPPED" and .conclusion != "NEUTRAL") or (((.workflowName == "CI" and .name == "checks") or .context == "artifact-policy") and .conclusion != "SUCCESS")) | [.name, .conclusion] | join(" ")' >&2
    exit 1
  elif [ "$outcome" = waiting-policy ]; then
    if [ "$missing_policy_polls" -ge 10 ]; then
      echo "No artifact-policy status was reported for the head after 10 retries." >&2
      exit 1
    fi
    missing_policy_polls=$((missing_policy_polls + 1))
  fi
  sleep 60
done
