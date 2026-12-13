#!/usr/bin/env bash
# The key explainer (src/keys.js): who can open a locked vault, and how your
# own key is kept since 078, in plain words: the film in both shapes (-14.5
# LUFS, as the other films) and its six reels, each the question people ask
# most (-13 LUFS, as the shorts, with and without music), and each one's
# cover. It says what is true once end-to-end encryption ships
# (src/claims.js), so nothing it makes is posted before the owner confirms
# the launch and the outside review.
#   out/asklocker-keys-<16x9|9x16>-launch.mp4                 the film
#   out/asklocker-keys-<reel>-9x16-launch[-sfx-only].mp4      a reel: read, key,
#       newphone, family, ai, sees
#   out/posters/asklocker-keys-<cut>-cover-launch.png          each one's cover
# usage: tools/keys.sh [16x9 9x16 <reel> ...]   (every cut when none is named),
#        then tools/publish.sh keys
set -euo pipefail
cd "$(dirname "$0")/.."
ALL=(16x9 9x16 read key newphone family ai sees)
if [ $# -gt 0 ]; then CUTS=("$@"); else CUTS=("${ALL[@]}"); fi
mkdir -p out/posters
for cut in "${CUTS[@]}"; do
  case $cut in
    16x9) args=(--film keys --launch); tag=keys-16x9-launch; lufs=-14.5 ;;
    9x16) args=(--film keys --launch --portrait); tag=keys-9x16-launch; lufs=-14.5 ;;
    *) args=(--film keys --launch --reel "$cut" --portrait); tag="keys-$cut-9x16-launch"; lufs=-13.0 ;;
  esac
  node tools/render.mjs "${args[@]}" --workers "${WORKERS:-4}"
  TARGET_LUFS=$lufs tools/mux.sh "$tag"
  still=$(node tools/render.mjs "${args[@]}" --stills hero | tail -1)
  cp "$still" "out/posters/asklocker-keys-$cut-cover-launch.png"
done
