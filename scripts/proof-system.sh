#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
# The TLA+ proof system for this repository's guards (DR-252): the
# rolling 1.6.0-pre build of tlaplus/tlapm for this host, taken by name
# and not pinned, as the TLA+ community's own checks take it. The file
# is kept in the folder given and fetched again only where the release
# holds a newer one. Prints the path of its tlapm.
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
mkdir -p "$dest"
tar="$dest/$asset"
rm -f "$tar.part"
if [ -f "$tar" ]; then
  curl -fsSL --retry 3 -R -z "$tar" -o "$tar.part" "$url"
else
  curl -fsSL --retry 3 -R -o "$tar.part" "$url"
fi
if [ -f "$tar.part" ] || [ ! -x "$dest/tlapm/bin/tlapm" ]; then
  [ -f "$tar.part" ] && mv "$tar.part" "$tar"
  rm -rf "$dest/tlapm"
  tar -xzf "$tar" -C "$dest"
fi
printf '%s\n' "$dest/tlapm/bin/tlapm"
