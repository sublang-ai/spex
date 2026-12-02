#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# The TLA+ proof system for this repository's guards (DR-252): the
# rolling 1.6.0-pre build of tlaplus/tlapm for this host, taken by name
# and not pinned, as the TLA+ community's own checks take it. The file
# is kept in the folder given and fetched again only where the release
# holds a newer one. Prints the path of its tlapm.
#
# Several working folders share one folder here, and their checks may
# run at once (release-35). So a run downloads and unpacks in folders of
# its own, a build is named in `current` only once it is whole, runs
# name their builds one at a time, and no build is removed until a day
# after a newer one replaced it: a run that is proving keeps its proof
# system.
#
#   <folder>/builds/build.*    one build each: `tlapm/` unpacked, and the
#                              file it came from, kept to compare with
#                              the release
#   <folder>/current           the name of the build to use
#   <folder>/fetch.*           one run's download, gone when it ends
#   <folder>/naming            the turn of the run that is naming its
#                              build, gone when it has
#
# A `tlapm/` and a file that an earlier form of this script left in the
# folder are not touched: a working folder still on that form may be
# using them.
set -euo pipefail
dest="${1:?usage: proof-system.sh <folder>}"
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) asset=tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz ;;
  Darwin-arm64) asset=tlapm-1.6.0-pre-arm64-darwin.tar.gz ;;
  *)
    echo "proof-system: the rolling build has no file for $(uname -s) $(uname -m)" >&2
    exit 1
    ;;
esac
url="https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/$asset"
mkdir -p "$dest/builds"

# Remove folders of this script's own, read-only files in them too.
drop() {
  chmod -R u+w "$@" 2>/dev/null || true
  rm -rf "$@" 2>/dev/null || true
}

# This run's own download, and the build it is unpacking, if any: both
# go when the run ends before the build is named. So does its turn to
# name a build, where the run ends while it holds that.
work="$(mktemp -d "$dest/fetch.XXXXXX")"
unpacking=""
turn="$dest/naming"
held=""
leave() {
  drop "$work" ${unpacking:+"$unpacking"}
  if [ -n "$held" ]; then rmdir "$turn" 2>/dev/null || true; fi
}
trap leave EXIT

# The build `current` names now, or nothing where it names none.
named() {
  local name=""
  if [ -f "$dest/current" ]; then
    name="$(head -n 1 "$dest/current" 2>/dev/null || true)"
  fi
  case "$name" in
    build.*/*) ;;
    build.*) printf '%s' "$name" ;;
  esac
}

# The build to use, where `current` names one that is whole.
current="$(named)"
if [ -n "$current" ] && [ ! -x "$dest/builds/$current/tlapm/bin/tlapm" ]; then
  current=""
fi

# The file is fetched where the release holds a newer one than the file
# the named build came from, or where no build is named. curl reads no
# file of the user's, so only the path below reaches standard output.
tar="$dest/builds/$current/$asset"
if [ -n "$current" ] && [ -f "$tar" ]; then
  curl -q -fsSL --retry 3 -R -z "$tar" -o "$work/$asset" "$url"
else
  curl -q -fsSL --retry 3 -R -o "$work/$asset" "$url"
fi

if [ -s "$work/$asset" ]; then
  unpacking="$(mktemp -d "$dest/builds/build.XXXXXX")"
  tar -xzf "$work/$asset" -C "$unpacking"
  if [ ! -x "$unpacking/tlapm/bin/tlapm" ]; then
    echo "proof-system: $asset holds no tlapm/bin/tlapm" >&2
    exit 1
  fi
  # The file stays with the build it gave, so the one rename below
  # names both, and a later run compares the release with this file.
  mv -f "$work/$asset" "$unpacking/$asset"
  # A build's own time is when it was unpacked, whatever the file says.
  touch "$unpacking"
  # Runs name their builds one at a time. Reading `current`, giving the
  # build it names its day and naming a new one are three steps: a run
  # that read while another was between them would give the day to a
  # build already replaced, and none to the one it replaces. The turn
  # is a folder, which mkdir makes for one run alone, held for those
  # three steps. A run killed in them, which cleans nothing up, leaves
  # it standing, so a turn that has stood a minute is no run's and is
  # taken down: the steps take no time. Two runs that take one down at
  # the same instant may both go on, as may a run whose turn was taken
  # down while it was held up: they then name as runs did before there
  # were turns. A run that has no turn after three minutes ends.
  build="$unpacking"
  tries=0
  until mkdir "$turn" 2>/dev/null; do
    tries=$((tries + 1))
    if [ "$tries" -gt 180 ]; then
      echo "proof-system: $turn stands in the way of naming a build: remove it where no run is fetching" >&2
      exit 1
    fi
    if [ -n "$(find "$turn" -maxdepth 0 -type d -mmin +1 2>/dev/null)" ] && rmdir "$turn" 2>/dev/null; then continue; fi
    sleep 1
  done
  held=1
  # The build this one replaces is replaced as of now: its day starts
  # here, before the new one is named, so it is never both replaced
  # and old. It is the build `current` names at this moment, which
  # another fetch may have named since this run began: the one this
  # run started from was then given its day by that fetch. A build
  # replaced earlier keeps the day it was given then, so that each
  # goes in its turn however often a newer one is fetched.
  replaced="$(named)"
  if [ -n "$replaced" ] && [ -d "$dest/builds/$replaced" ]; then touch "$dest/builds/$replaced" 2>/dev/null || true; fi
  # The build is named by one rename, so `current` is never half
  # written. From the line before it the build stands: a run stopped
  # there leaves a whole build that no run uses, which goes in a day.
  current="$(basename "$build")"
  printf '%s\n' "$current" > "$work/current"
  unpacking=""
  mv -f "$work/current" "$dest/current"
  held=""
  rmdir "$turn" 2>/dev/null || true
elif [ -z "$current" ]; then
  echo "proof-system: the release gave no file for $asset" >&2
  exit 1
fi

# Remove what no run can still be using: a build replaced more than a
# day ago, and what a run that was stopped left of its download. The
# day is counted in minutes, which GNU and BSD find count alike.
{
  find "$dest/builds" -mindepth 1 -maxdepth 1 -type d -name 'build.*' ! -name "$current" -mmin +1440 -print0
  find "$dest" -mindepth 1 -maxdepth 1 -type d -name 'fetch.*' -mmin +1440 -print0
} 2>/dev/null | while IFS= read -r -d '' old; do drop "$old"; done || true

printf '%s\n' "$dest/builds/$current/tlapm/bin/tlapm"
