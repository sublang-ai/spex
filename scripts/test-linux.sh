#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# Run the CLI in the same Linux runtime as CI, optionally matching test files
# with a regular expression, for example `npm run test:linux -- integration`.
# The working tree is copied into the container (node_modules, dist and
# .git excluded) and installed there, so the host's install stays as it is.
# The CLI's guard tests run TLC: the pinned jar they download is kept in
# a volume, as npm's cache is, so only the first run fetches it (DR-252).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
image="spex-ci-parity"
docker build -q -t "$image" "$root/scripts/linux-ci" > /dev/null
echo "Running CLI tests on Node 22 and Git 2.55 (Ubuntu 24.04)"
docker run --rm -t \
  -v "$root:/src:ro" \
  -v spex-ci-parity-npm:/root/.npm \
  -v spex-ci-parity-tlc:/root/.spex/tools \
  "$image" bash -lc '
    set -euo pipefail
    rsync -a --exclude node_modules --exclude dist --exclude .git /src/ /work/
    cd /work && git init -q . && git add -A > /dev/null && git -c user.name=ci -c user.email=ci@example.invalid commit -qm parity
    npm ci --no-audit --no-fund > /dev/null
    npm run build > /dev/null
    if [ "$#" -gt 0 ]; then node scripts/run-tests.cjs "$@"; else npm test; fi
  ' bash "$@"
