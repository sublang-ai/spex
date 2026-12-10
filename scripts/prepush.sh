#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# The pre-push check (release-35, DR-145, DR-252): no conflict marker in
# the tree, then build, lint the specs, verify the guards since the merge
# base with origin/main and type-check the browser suite.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
pattern='^(<<<<<<< |=======$|>>>>>>> )'
if git grep -nE "$pattern" -- ':!scripts/prepush.sh' > /dev/null 2>&1; then
  echo "prepush: conflict markers left in the tree:" >&2
  git grep -nE "$pattern" -- ':!scripts/prepush.sh' >&2
  exit 1
fi
npm run -s build
node dist/cli.js lint
# The guards run on the CLI just built, as CI runs them, with the proof
# system SPEX_TLAPM names or else its rolling build, kept in the user's
# cache folder and fetched again only once the release holds a newer one.
if [ -z "${SPEX_TLAPM:-}" ]; then
  SPEX_TLAPM="$(bash scripts/proof-system.sh "${XDG_CACHE_HOME:-$HOME/.cache}/spex/tlapm")"
  export SPEX_TLAPM
fi
# Only what the change since the merge base calls for runs. No agent is
# named: a guard that needs bringing in step is brought in step before
# the push, and this check commits nothing.
if ! base="$(git merge-base HEAD origin/main)"; then
  echo "prepush: HEAD has no merge base with origin/main; run git fetch origin" >&2
  exit 1
fi
env -u SPEX_AGENT node dist/cli.js verify --since "$base"
npx --no-install tsc --project browser
echo "prepush: clean"
