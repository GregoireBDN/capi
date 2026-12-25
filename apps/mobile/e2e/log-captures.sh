#!/usr/bin/env bash
# Writes the screenshots of `$1`, made lighter, in the log of the run: a cloud
# session reads a log but not an artifact, kept on another host.
# `read-captures.mjs` turns them back into pictures.
set -euo pipefail
light=$(mktemp -d)
cd "$1"
echo "::group::Screenshots, for read-captures.mjs"
find light dark -name '*.png' 2>/dev/null | sort | while read -r shot; do
  sips -Z 1200 -s format jpeg -s formatOptions 55 "$shot" --out "$light/shot.jpg" >/dev/null
  base64 -i "$light/shot.jpg" | tr -d '\n' | fold -w 4000 | while read -r part || [ -n "$part" ]; do
    echo "CAPTURE ${shot%.png} $part"
  done
done
echo "::endgroup::"
