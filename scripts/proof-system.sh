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
# take turns to name a build and to remove builds, and no build is
# removed until a day after a newer one replaced it: a run that is
# proving keeps its proof system.
#
#   <folder>/builds/build.*    one build each: `tlapm/` unpacked, and the
#                              file it came from, kept to compare with
#                              the release
#   <folder>/current           the name of the build to use
#   <folder>/fetch.*           one run's download, gone when it ends
#   <folder>/turn              the turn of the run that is naming its
#                              build or removing builds, gone when it
#                              has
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
# go when the run ends before the build is named. Its turn goes first,
# where it holds one: a run takes its turn down here and nowhere else,
# so that it is never taken to be down while it stands.
work="$(mktemp -d "$dest/fetch.XXXXXX")"
unpacking=""
turn="$dest/turn"
held=""
leave() {
  if [ -n "$held" ]; then
    rmdir "$turn" 2>/dev/null || true
    held=""
  fi
  drop "$work" ${unpacking:+"$unpacking"}
}
trap leave EXIT

# Put in `named` the build `current` names now, or nothing where it
# names none.
named=""
read_current() {
  local line=""
  named=""
  if [ -f "$dest/current" ]; then
    IFS= read -r line 2>/dev/null < "$dest/current" || true
  fi
  case "$line" in
    build.*/*) ;;
    build.*) named="$line" ;;
  esac
}

# The build to use, where `current` names one that is whole.
read_current
current="$named"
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
elif [ -z "$current" ]; then
  echo "proof-system: the release gave no file for $asset" >&2
  exit 1
fi

# Runs take turns from here on. Which build `current` names decides
# what a run replaces, what it may remove and what it gives, and
# another run may name a build at any moment: a run that acted on what
# it read before would give a day to a build already replaced and none
# to the one it replaces, or remove the build named meanwhile. The
# turn is a folder, which mkdir makes for one run alone. It is never
# taken from the run that made it, however long it has stood: a run
# that is held up is not a run that is gone. A run that ends takes its
# turn down with it; one killed outright leaves it standing, and a run
# that has no turn after a minute ends and names it, for a person to
# remove once the run that made it has ended. One that is suspended
# has not: it goes on with its turn when it is taken up again.
#
# From making its turn until it ends, the run ignores the signals that
# would stop it: HUP, INT, QUIT and TERM. A key pressed at the terminal
# sends its signal to every process of the run at once, and a command
# stopped as it made the turn, named the build or took the turn down
# would leave the turn standing or the build half named. A process
# starts out ignoring what the one that started it ignores, so no
# command of the turn is stopped either, at any moment of it; the run
# sets no handler for them, under which bash's own child processes are
# not safe in their first instant. The turn's work is short, and the
# run ends with it. While it waits for a turn the run is stopped as
# ever, but for the instant of each try.
tries=0
while :; do
  trap '' HUP INT QUIT TERM
  if mkdir "$turn" 2>/dev/null; then break; fi
  trap - HUP INT QUIT TERM
  tries=$((tries + 1))
  if [ "$tries" -gt 60 ]; then
    echo "proof-system: $turn is held by a run that is naming a build or removing builds: remove it only once that run has ended, for one that is suspended goes on with its turn" >&2
    exit 1
  fi
  sleep 1
done
held=1

# A build that is replaced is replaced as of now: its day starts here.
retire() {
  if [ -n "$1" ] && [ -d "$dest/builds/$1" ]; then touch "$dest/builds/$1" 2>/dev/null || true; fi
}

if [ -n "$unpacking" ]; then
  # What this run unpacked is looked at again, now that no run can
  # remove it: a run that stood for a day before its turn may have had
  # its build removed as one a stopped run left, and names none.
  if [ ! -x "$unpacking/tlapm/bin/tlapm" ] || [ ! -f "$unpacking/$asset" ]; then
    echo "proof-system: the build this run unpacked was removed while the run stood: run it again" >&2
    exit 1
  fi
  # The build this one replaces is the build `current` names at this
  # moment, which another fetch may have named since this run began:
  # the one this run started from was then given its day by that
  # fetch. Its day starts before the new build is named, so a run of
  # an earlier form of this script, which takes no turn, finds it
  # never both replaced and old; and again once the new build is
  # named, so that the day is a whole one however long this run stood
  # between the two. A build replaced earlier keeps the day it was
  # given then, so that each goes in its turn however often a newer
  # one is fetched.
  read_current
  replaced="$named"
  retire "$replaced"
  # The build is named by one rename, so `current` is never half
  # written. From the line before it the build stands: a run stopped
  # there leaves a whole build that no run uses, which goes in a day.
  printf '%s\n' "${unpacking##*/}" > "$work/current"
  unpacking=""
  mv -f "$work/current" "$dest/current"
  retire "$replaced"
fi

# The build to give is the one named now: this run's own, or the one
# another fetch named since this run found nothing newer.
read_current
if [ -n "$named" ] && [ -x "$dest/builds/$named/tlapm/bin/tlapm" ]; then
  current="$named"
fi

# Remove what no run can still be using: a build replaced more than a
# day ago, and what a run that was stopped left of its download. The
# build named now is none of them, however old. The day is counted in
# minutes, which GNU and BSD find count alike.
{
  find "$dest/builds" -mindepth 1 -maxdepth 1 -type d -name 'build.*' ! -name "$current" -mmin +1440 -print0
  find "$dest" -mindepth 1 -maxdepth 1 -type d -name 'fetch.*' -mmin +1440 -print0
} 2>/dev/null | while IFS= read -r -d '' old; do drop "$old"; done || true

printf '%s\n' "$dest/builds/$current/tlapm/bin/tlapm"
