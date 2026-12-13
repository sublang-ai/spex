<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Sync the artifact policy

Set `policy_source` to a Spex checkout, `policy_revision` to the reviewed Spex commit SHA, and `recipient` to the repository receiving the policy.

```sh
git -C "$policy_source" archive "$policy_revision" \
  scripts/artifact-policy.mjs .github/workflows/artifact-policy.yml |
  tar -xf - -C "$recipient"

for policy_file in scripts/artifact-policy.mjs .github/workflows/artifact-policy.yml; do
  git -C "$policy_source" show "$policy_revision:$policy_file" | cmp - "$recipient/$policy_file" || exit 1
done
```

The workflow validates current PR and release metadata with the checked-in copy from the default branch.
For repositories with branch protection, require `artifact-policy` after a pilot run succeeds.
Call `node scripts/artifact-policy.mjs commit-range <base> <head>` from a local pre-push check to validate stored messages.
Use `release-file <source SHA> <notes file>` before publishing prepared notes, or `commit <source SHA>` to check the exact GitHub source by itself.
GitHub commands use authenticated `gh` and `GITHUB_REPOSITORY`.
Local commands need Node and Git.
`commit-message <file>` checks the supplied message as-is.
Pass `--strip-comments` only when the commit will use Git's comment-stripping cleanup mode.
