#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
set -eu
here=$(cd "$(dirname "$0")" && pwd -P)
export DIST="${SPEX_DIST:-$(cd "$here/../../.." && pwd -P)/dist}"
script=history.mjs
case "$1/$2" in
  environments-56/alias|environments-58/hard|environments-77/generated|environments-77/late|environments-77/prune|environments-77/unpair) ;;
  environments-73/removal) script=probe.mjs ;;
  storage-67/foreign) script=experiment.mjs ;;
  guards-89/h1|guards-89/h2|guards-89/h3-lines|guards-89/h3-proofs|guards-89/h3-declaration|guards-89/c3|guards-92/timeout) ;;
  *) exit 2 ;;
esac
dir=$here/$1
shift
W=$(mktemp -d "${TMPDIR:-/tmp}/spex.XXXXXXXX")
trap 'rm -rf "$W"' EXIT
export W HOME="$W/home" SPEX_HOME="$W/spex" TMPDIR="$W/tmp" TMP="$W/tmp" TEMP="$W/tmp"
export XDG_CONFIG_HOME="$W/config" XDG_CACHE_HOME="$W/cache" XDG_STATE_HOME="$W/state" XDG_DATA_HOME="$W/data"
export GIT_CONFIG_NOSYSTEM=1 GIT_CEILING_DIRECTORIES="$W"
cd "$W"
mkdir home spex tmp config cache state data runs bin
case "$1" in
  alias) mkdir project && cd project && git init -q ;;
  h3-declaration) cc -O2 -o bin/racer "$dir/racer.c" ;;
esac
node "$dir/$script" "$@"
