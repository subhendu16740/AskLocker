#!/usr/bin/env bash
# Find it (src/findit.js): the generic one, for a person, a family and a
# business. For each, a 9:16 short with and without music (-13 LUFS) and its
# two posters (1:1 and 16:9).
# usage: tools/findit.sh [me family business]
#        (all three when none is named), then tools/publish.sh findit, which
#        puts them in marketing/find-it/<key>/
# Today's claims only: never with LAUNCH=1.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${LAUNCH:-}" = 1 ]; then echo "The Find it shorts say today's claims: run them without LAUNCH=1" >&2; exit 1; fi
ALL=$(node -e "import('./src/findit.js').then((m) => console.log(Object.keys(m.FINDIT).join(' ')))")
if [ $# -gt 0 ]; then KEYS=("$@"); else read -r -a KEYS <<< "$ALL"; fi
for k in "${KEYS[@]}"; do
  node tools/render.mjs --film features --feature "findit-$k" --portrait --workers "${WORKERS:-4}"
  TARGET_LUFS=-13.0 tools/mux.sh "feature-findit-$k-9x16"
done
node tools/posters.mjs --features "$(printf 'findit-%s,' "${KEYS[@]}" | sed 's/,$//')"
