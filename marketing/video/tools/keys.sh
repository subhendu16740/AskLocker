#!/usr/bin/env bash
# The key explainer (src/keys.js): who can open a locked vault, and how your
# own key is kept since 078, in plain words, in both shapes, with sound
# (-14.5 LUFS, as the other films), and each one's cover. It says what is
# true once end-to-end encryption ships (src/claims.js), so nothing it makes
# is posted before the owner confirms the launch and the outside review.
#   out/asklocker-keys-<16x9|9x16>-launch.mp4                 the film
#   out/posters/asklocker-keys-<16x9|9x16>-cover-launch.png    its cover
# usage: tools/keys.sh [16x9 9x16], then tools/publish.sh keys
set -euo pipefail
cd "$(dirname "$0")/.."
if [ $# -gt 0 ]; then SHAPES=("$@"); else SHAPES=(16x9 9x16); fi
mkdir -p out/posters
for shape in "${SHAPES[@]}"; do
  args=(--film keys --launch)
  [ "$shape" = 9x16 ] && args+=(--portrait)
  node tools/render.mjs "${args[@]}" --workers "${WORKERS:-4}"
  TARGET_LUFS=-14.5 tools/mux.sh "keys-$shape-launch"
  still=$(node tools/render.mjs "${args[@]}" --stills hero | tail -1)
  cp "$still" "out/posters/asklocker-keys-$shape-cover-launch.png"
done
