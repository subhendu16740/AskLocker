#!/usr/bin/env bash
# Everyday moments (src/everyday.js): the questions a family or a business
# asks in an ordinary week. For each, a 9:16 short with and without music and
# its two posters (1:1 and 16:9). Mixed at -13 LUFS, peaks under -1 dBFS.
# usage: tools/everyday.sh [train school ids ... quote gstin ...]
#        (all of them when none is named), then tools/publish.sh everyday, which puts
#        each in marketing/<family|business>/everyday/<key>/
# Today's claims only: never with LAUNCH=1.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${LAUNCH:-}" = 1 ]; then echo "The everyday shorts say today's claims: run them without LAUNCH=1" >&2; exit 1; fi
ALL=$(node -e "import('./src/everyday.js').then((m) => console.log(Object.keys(m.EVERYDAY).join(' ')))")
if [ $# -gt 0 ]; then KEYS=("$@"); else read -r -a KEYS <<< "$ALL"; fi
for k in "${KEYS[@]}"; do
  node tools/render.mjs --film features --feature "everyday-$k" --portrait --workers "${WORKERS:-4}"
  TARGET_LUFS=-13.0 tools/mux.sh "feature-everyday-$k-9x16"
done
node tools/posters.mjs --features "$(printf 'everyday-%s,' "${KEYS[@]}" | sed 's/,$//')"
