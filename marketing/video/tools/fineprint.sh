#!/usr/bin/env bash
# Fine print (src/fineprint.js): a long document explained in plain words.
# For each, a 9:16 short with and without music (-13 LUFS, peaks under
# -1 dBFS) and its two posters (1:1 and 16:9).
# usage: tools/fineprint.sh [cover notice rent ... gst contract ...]
#        (all of them when none is named), then tools/publish.sh fineprint,
#        which puts each in marketing/<family|business>/fine-print/<key>/
# Today's claims only: never with LAUNCH=1.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${LAUNCH:-}" = 1 ]; then echo "The fine-print shorts say today's claims: run them without LAUNCH=1" >&2; exit 1; fi
ALL=$(node -e "import('./src/fineprint.js').then((m) => console.log(Object.keys(m.FINEPRINT).join(' ')))")
if [ $# -gt 0 ]; then KEYS=("$@"); else read -r -a KEYS <<< "$ALL"; fi
for k in "${KEYS[@]}"; do
  node tools/render.mjs --film features --feature "fineprint-$k" --portrait --workers "${WORKERS:-4}"
  TARGET_LUFS=-13.0 tools/mux.sh "feature-fineprint-$k-9x16"
done
node tools/posters.mjs --features "$(printf 'fineprint-%s,' "${KEYS[@]}" | sed 's/,$//')"
