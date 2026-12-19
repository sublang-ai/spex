#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# The pre-push check (release-35, DR-145, DR-252, DR-260): no conflict
# marker in the tree, then build, lint the specs, run the selected checks
# and type-check the browser suite (DR-264).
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
scope=$(node scripts/ci-scope.mjs local)
if [[ "$scope" == docs ]]; then
  npm run test:scripts
else
  # The guards run on the CLI just built, as CI runs them, with the proof
  # system SPEX_TLAPM names or else its rolling build, kept in the user's
  # cache folder and fetched again only once the release holds a newer one.
  if [ -z "${SPEX_TLAPM:-}" ]; then
    SPEX_TLAPM="$(bash scripts/proof-system.sh "${XDG_CACHE_HOME:-$HOME/.cache}/spex/tlapm")"
    export SPEX_TLAPM
  fi
  # Each guard's check record says what runs: the model check, the proofs
  # and the kept faults are taken from a record that holds them. Without
  # --revise no agent is called: a guard that needs bringing in step is
  # brought in step before the push, and this check commits nothing.
  node dist/cli.js verify
fi
npx --no-install tsc --project browser
echo "prepush: clean"
