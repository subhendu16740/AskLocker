#!/usr/bin/env bash
# Copies what tools/films.sh, tools/features.sh, tools/sectors.sh,
# tools/languages.sh, tools/why.sh, tools/privacy.sh and tools/locked.sh made
# in out/ into the repository's marketing folder, one folder for each use
# (marketing/README.md is the map):
#   marketing/<family|business>/films/    asklocker-<film>-<16x9|9x16>[-short].mp4
#   marketing/<family|business>/shorts/   asklocker-<family|business>-<feature>-9x16[-sfx-only].mp4
#   marketing/<family|business>/posters/  asklocker-<family|business>-<feature>-<size>.png
#   marketing/business/sectors/<sector>/  one profession's short, posters and pamphlet
#                                         (tools/sectors.sh)
#   marketing/<family|business>/everyday/<key>/  one everyday moment's short and posters
#                                         (tools/everyday.sh)
#   marketing/<family|business>/fine-print/<key>/  one long document explained, its
#                                         short and posters (tools/fineprint.sh)
#   marketing/find-it/<me|family|business>/  the generic one, its short and posters
#                                         (tools/findit.sh)
#   marketing/nri/films/                  asklocker-nri-<16x9|9x16>[-short].mp4 (the family film told from abroad)
#   marketing/languages/<family|business>/  asklocker-<film>-16x9-<language>.mp4
#                                         (tools/languages.sh; only added to, never emptied,
#                                         since they are made a few languages at a time)
#   marketing/why-asklocker/              the three why films, both shapes, and covers/
#                                         (tools/why.sh; no claim about encryption, so
#                                         they can be posted today)
# and, kept apart because nothing in it is posted yet:
#   marketing/on-hold/privacy/<films|reels|covers>/  the privacy film (tools/privacy.sh),
#                                         held back by the encryption brief
#   marketing/on-hold/launch/             the launch set, everything rendered with
#                                         --launch (src/claims.js), never posted before
#                                         end-to-end encryption ships, numbered in the
#                                         order to watch it (07-22 the long films, 23-39
#                                         the feature shorts, 40-51 the launch film's
#                                         reels; 01-06 were the why films, now in
#                                         why-asklocker/), with no-music/, covers/ and
#                                         posters/ (the launch's where its words change
#                                         at launch, else today's)
# A business feature's key starts biz- in src/features.js; its files drop it.
# A sector's starts sector-; its files go to business/sectors/ under its name.
# An everyday moment's starts everyday-; its files go to <family|business>/
# everyday/ under its name, by its theme in src/everyday.js. A fine-print
# short's starts fineprint-, and goes to <family|business>/fine-print/. A
# Find it short's starts findit-, and goes to find-it/, all three together.
# The films go with music only (tools/mux.sh also writes -sfx-only ones);
# the shorts and reels go both ways, for posting with a platform's own music.
# Each folder is replaced whole, so it holds exactly what out/ has now
# (languages/ only added to, and each folder's README kept).
# usage: tools/publish.sh             everything
#        tools/publish.sh everyday    the everyday moments alone, and
#        tools/publish.sh fineprint   the fine-print shorts alone, and
#        tools/publish.sh findit      the Find it shorts alone, and
#        tools/publish.sh keys        the key explainer alone, as 52 to 59 of
#                                     the launch set (on a machine whose out/
#                                     holds only those)
set -euo pipefail
cd "$(dirname "$0")/.."
DEST=..

# One folder per everyday moment (tools/everyday.sh) or fine-print short
# (tools/fineprint.sh): its short both ways and its posters, under family/ or
# business/ by its theme. The folders are replaced whole, each set's README kept.
# askset <set> <its export in src/<set>.js> <folder> [one folder for every theme]
askset() {
  local set=$1 name=$2 dir=$3 flat=${4:-} themes
  themes=$(node -e "import('./src/$set.js').then((m) => { for (const [k, e] of Object.entries(m.$name)) console.log(k, e.theme); })")
  local roots=(family business)
  [ -n "$flat" ] && roots=(.)
  for a in "${roots[@]}"; do
    mkdir -p "$DEST/$a/$dir"
    find "$DEST/$a/$dir" -mindepth 1 -maxdepth 1 -type d -exec rm -rf {} +
  done
  local key theme d f p size
  while read -r key theme; do
    f="out/asklocker-feature-$set-$key-9x16.mp4"
    [ -e "$f" ] || continue
    [ -n "$flat" ] && theme=.
    d="$DEST/$theme/$dir/$key"
    mkdir -p "$d"
    cp "$f" "$d/asklocker-$key-9x16.mp4"
    [ -e "${f%.mp4}-sfx-only.mp4" ] && cp "${f%.mp4}-sfx-only.mp4" "$d/asklocker-$key-9x16-sfx-only.mp4"
    for size in 1080x1080 1920x1080; do
      p="out/posters/asklocker-$set-$key-$size.png"
      [ -e "$p" ] && cp "$p" "$d/asklocker-$key-$size.png"
    done
  done <<< "$themes"
  for a in "${roots[@]}"; do
    echo "${a#./}/$dir: $(find "$DEST/$a/$dir" -type f ! -name README.md | wc -l) files, $(du -sh "$DEST/$a/$dir" | cut -f1)"
  done
}
everyday() { askset everyday EVERYDAY everyday; }
fineprint() { askset fineprint FINEPRINT fine-print; }
findit() { askset findit FINDIT find-it flat; }
# The key explainer (tools/keys.sh): the film, 52 and 53 of the launch set,
# and its reels, 54 to 59, with and without music.
KEY_REELS=(read:can-asklocker-read-my-papers key:where-my-key-is-kept newphone:a-new-phone-nothing-to-remember
  family:giving-maa-the-key ai:does-the-ai-read-my-documents sees:what-asklocker-can-see)
keys() {
  local n=52 shape r key name L=$DEST/on-hold/launch
  mkdir -p "$L/covers" "$L/no-music"
  for shape in 16x9 9x16; do
    [ -e "out/asklocker-keys-$shape-launch.mp4" ] && cp "out/asklocker-keys-$shape-launch.mp4" "$L/$n-film-how-your-key-works-$shape-launch.mp4"
    [ -e "out/posters/asklocker-keys-$shape-cover-launch.png" ] && cp "out/posters/asklocker-keys-$shape-cover-launch.png" "$L/covers/$n-film-how-your-key-works-$shape-launch.png"
    n=$((n + 1))
  done
  for r in "${KEY_REELS[@]}"; do
    key=${r%%:*}
    name=${r#*:}
    [ -e "out/asklocker-keys-$key-9x16-launch.mp4" ] && cp "out/asklocker-keys-$key-9x16-launch.mp4" "$L/$n-reel-$name-launch.mp4"
    [ -e "out/asklocker-keys-$key-9x16-launch-sfx-only.mp4" ] && cp "out/asklocker-keys-$key-9x16-launch-sfx-only.mp4" "$L/no-music/$n-reel-$name-launch.mp4"
    [ -e "out/posters/asklocker-keys-$key-cover-launch.png" ] && cp "out/posters/asklocker-keys-$key-cover-launch.png" "$L/covers/$n-reel-$name-launch.png"
    n=$((n + 1))
  done
  find "$L" -name '5[2-9]-*' | sort
}
case "${1:-}" in
  keys) keys; exit 0 ;;
  everyday) everyday; exit 0 ;;
  fineprint) fineprint; exit 0 ;;
  findit) findit; exit 0 ;;
esac
HOLD=$DEST/on-hold
L=$HOLD/launch
PV=$HOLD/privacy
WHY=$DEST/why-asklocker
SECT=$DEST/business/sectors

for a in family business; do
  rm -rf "$DEST/$a/films" "$DEST/$a/shorts" "$DEST/$a/posters"
  mkdir -p "$DEST/$a/films" "$DEST/$a/shorts" "$DEST/$a/posters"
done
rm -rf "$DEST/nri/films" "$PV/films" "$PV/reels" "$PV/covers" "$WHY/covers"
mkdir -p "$DEST/nri/films" "$PV/films" "$PV/reels" "$PV/covers" "$WHY/covers"
find "$WHY" -maxdepth 1 -name '*.mp4' -delete
# The launch folder, and each sector's, all but their READMEs.
mkdir -p "$L" "$SECT"
find "$L" -mindepth 1 ! -name README.md -delete
find "$SECT" -mindepth 1 -maxdepth 1 -type d -exec rm -rf {} +

audience() { # a file's name, from asklocker-feature- or asklocker- on -> "<audience> <name>"
  if [[ $1 == biz-* ]]; then echo "business ${1#biz-}"; else echo "family $1"; fi
}
launched() { [[ $1 == *-launch.* || $1 == *-launch-sfx-only.* ]]; }

# ─── Today's set ─────────────────────────────────────────────────────────
for f in out/asklocker-family-*.mp4 out/asklocker-nri-*.mp4 out/asklocker-business-*.mp4; do
  [ -e "$f" ] || continue
  [[ $f == *-sfx-only.mp4 ]] && continue
  [[ $f == *-16x9-in-* ]] && continue # a film in another language: languages/ below
  [[ $f == *-16x9-en.mp4 || $f == *-narrated.mp4 ]] && continue # the site's English cut, and the narrator trial
  launched "$f" && continue
  name=$(basename "$f")
  a=${name#asklocker-}
  cp "$f" "$DEST/${a%%-*}/films/$name"
done
for f in out/asklocker-feature-*-9x16*.mp4; do
  [ -e "$f" ] || continue
  launched "$f" && continue
  [[ $f == *-feature-sector-* || $f == *-feature-everyday-* || $f == *-feature-fineprint-* || $f == *-feature-findit-* ]] && continue # a profession's, an everyday moment's or a fine-print short: below
  read -r a name <<< "$(audience "${f#out/asklocker-feature-}")"
  cp "$f" "$DEST/$a/shorts/asklocker-$a-$name"
done
for f in out/posters/asklocker-*.png; do
  [ -e "$f" ] || continue
  [[ $f == */asklocker-privacy-* || $f == */asklocker-locked-* || $f == */asklocker-why-* || $f == */asklocker-sector-* || $f == */asklocker-everyday-* || $f == */asklocker-fineprint-* || $f == */asklocker-findit-* ]] && continue
  launched "$f" && continue
  read -r a name <<< "$(audience "${f#out/posters/asklocker-}")"
  cp "$f" "$DEST/$a/posters/asklocker-$a-$name"
done
# The privacy film (tools/privacy.sh): the film with music, the reels both
# ways, and every cover.
for f in out/asklocker-privacy-16x9.mp4 out/asklocker-privacy-9x16.mp4; do
  [ -e "$f" ] && cp "$f" "$PV/films/"
done
for f in out/asklocker-privacy-*-9x16.mp4 out/asklocker-privacy-*-9x16-sfx-only.mp4; do
  [ -e "$f" ] && cp "$f" "$PV/reels/"
done
for f in out/posters/asklocker-privacy-*-cover.png; do
  [ -e "$f" ] && cp "$f" "$PV/covers/"
done
# The family and business films in India's languages (tools/languages.sh),
# with music, named by language. Only added to: a language not in out/ keeps
# the film already published.
language() { # a code from src/i18n.js -> its name; nothing for qq, the pseudo-language for checking fit
  case $1 in
    hi) echo hindi ;; bn) echo bengali ;; mr) echo marathi ;; ta) echo tamil ;; te) echo telugu ;;
    gu) echo gujarati ;; kn) echo kannada ;; ml) echo malayalam ;; pa) echo punjabi ;;
  esac
}
for f in out/asklocker-family-16x9-in-*.mp4 out/asklocker-business-16x9-in-*.mp4; do
  [ -e "$f" ] || continue
  [[ $f == *-sfx-only.mp4 ]] && continue
  name=$(basename "$f" .mp4)
  lang=$(language "${name##*-in-}")
  [ -n "$lang" ] || continue
  film=${name#asklocker-}
  film=${film%%-*}
  mkdir -p "$DEST/languages/$film"
  cp "$f" "$DEST/languages/$film/${name%-in-*}-$lang.mp4"
done

# One folder per profession (tools/sectors.sh): its short both ways, its
# posters and its pamphlet, for print and for sending.
for f in out/asklocker-feature-sector-*-9x16.mp4; do
  [ -e "$f" ] || continue
  key=${f#out/asklocker-feature-sector-}
  key=${key%-9x16.mp4}
  d="$SECT/$key"
  mkdir -p "$d"
  cp "$f" "$d/asklocker-$key-9x16.mp4"
  [ -e "${f%.mp4}-sfx-only.mp4" ] && cp "${f%.mp4}-sfx-only.mp4" "$d/asklocker-$key-9x16-sfx-only.mp4"
  for size in 1080x1080 1920x1080; do
    p="out/posters/asklocker-sector-$key-$size.png"
    [ -e "$p" ] && cp "$p" "$d/asklocker-$key-$size.png"
  done
  for p in out/pamphlets/asklocker-$key-pamphlet*; do
    [ -e "$p" ] && cp "$p" "$d/"
  done
done

everyday
fineprint
findit

# The why films (tools/why.sh), by name: they can be posted today.
for story in founder:we-built-asklocker family:a-family-vault business:a-business-vault; do
  key=${story%%:*}
  name=${story#*:}
  for shape in 16x9 9x16; do
    f="out/asklocker-why-$key-$shape.mp4"
    [ -e "$f" ] && cp "$f" "$WHY/why-$name-$shape.mp4"
    c="out/posters/asklocker-why-$key-$shape-cover.png"
    [ -e "$c" ] && cp "$c" "$WHY/covers/why-$name-$shape.png"
  done
done

# ─── The launch set, in the order to watch it ───────────────────────────
n=0
N=00
missing=0
step() { n=$((n + 1)); N=$(printf '%02d' "$n"); }
put() { # <file in out/> <path under launch/>
  if [ -e "$1" ]; then
    mkdir -p "$(dirname "$L/$2")"
    cp "$1" "$L/$2"
  else
    echo "missing: $1" >&2
    missing=$((missing + 1))
  fi
}
# 01-06 were the why films, now in why-asklocker/ (above): the launch
# set keeps its numbers.
n=6
# 07-18: the family, NRI and business films, in full and short, 16:9 and 9:16.
for film in family nri business; do
  for cut in 16x9 9x16 16x9-short 9x16-short; do
    shape=${cut%-short}
    short=${cut#"$shape"}
    step
    put "out/asklocker-$film-$cut-launch.mp4" "$N-film-$film$short-$shape-launch.mp4"
  done
done
# 19-22: the launch film "Locked on your phone", a family's and a business's.
for b in '' -business; do
  for shape in 16x9 9x16; do
    step
    put "out/asklocker-locked$b-$shape-launch.mp4" "$N-film-locked-on-your-phone$b-$shape-launch.mp4"
    put "out/posters/asklocker-locked$b-$shape-cover-launch.png" "covers/$N-film-locked-on-your-phone$b-$shape-launch.png"
  done
done
# 23-39: the feature shorts, with and without music, and their posters
# (features.sh's order; a business feature's key starts biz-).
for f in ask:ask read:instant-insights voice:voice reminders:reminders tree:family-tree \
  emergency:emergency-card share:share-by-link vaults:privacy fingerprint:fingerprint-sign-in \
  biz-capture:business-capture biz-ask:business-ask biz-overview:business-overview \
  biz-reminders:business-reminders biz-team:business-team biz-share:business-share-by-link \
  biz-access:business-access-and-control biz-sheets:business-spreadsheets; do
  key=${f%%:*}
  name=${f#*:}
  step
  put "out/asklocker-feature-$key-9x16-launch.mp4" "$N-feature-$name-launch.mp4"
  put "out/asklocker-feature-$key-9x16-launch-sfx-only.mp4" "no-music/$N-feature-$name-launch.mp4"
  for size in 1080x1080 1920x1080; do
    # A poster has no end card, so it changes at launch only where its words
    # do (features.sh); the others are today's.
    p="out/posters/asklocker-$key-$size-launch.png"
    [ -e "$p" ] || p="out/posters/asklocker-$key-$size.png"
    put "$p" "posters/$N-feature-$name-$size-launch.png"
  done
done
# 40-51: the launch film's reels, a family's and a business's, both ways.
for r in locker:the-locker-on-your-phone who:who-can-open-it asking:asking-without-handing-it-over \
  key:your-key-your-way-back family:adding-family emergency:the-emergency-card \
  business-locker:business-the-locker-on-your-phone business-who:business-who-can-open-it \
  business-asking:business-asking-without-handing-it-over business-key:business-your-key-your-way-back \
  business-share:business-sending-one-record business-team:business-adding-your-team; do
  key=${r%%:*}
  name=${r#*:}
  step
  put "out/asklocker-locked-$key-9x16-launch.mp4" "$N-reel-$name-launch.mp4"
  put "out/asklocker-locked-$key-9x16-launch-sfx-only.mp4" "no-music/$N-reel-$name-launch.mp4"
  put "out/posters/asklocker-locked-$key-cover-launch.png" "covers/$N-reel-$name-launch.png"
done

# 52-59: the key explainer (tools/keys.sh): how your own key is kept, since
# 078, and its reels.
for shape in 16x9 9x16; do
  step
  put "out/asklocker-keys-$shape-launch.mp4" "$N-film-how-your-key-works-$shape-launch.mp4"
  put "out/posters/asklocker-keys-$shape-cover-launch.png" "covers/$N-film-how-your-key-works-$shape-launch.png"
done
for r in "${KEY_REELS[@]}"; do
  key=${r%%:*}
  name=${r#*:}
  step
  put "out/asklocker-keys-$key-9x16-launch.mp4" "$N-reel-$name-launch.mp4"
  put "out/asklocker-keys-$key-9x16-launch-sfx-only.mp4" "no-music/$N-reel-$name-launch.mp4"
  put "out/posters/asklocker-keys-$key-cover-launch.png" "covers/$N-reel-$name-launch.png"
done

for d in family/films family/shorts family/posters nri/films business/films business/shorts business/posters \
  business/sectors languages/family languages/business why-asklocker on-hold/privacy; do
  [ -d "$DEST/$d" ] && echo "$d: $(find "$DEST/$d" -type f | wc -l) files, $(du -sh "$DEST/$d" | cut -f1)"
done
echo "on-hold/launch: $(find "$L" -maxdepth 1 -name '*.mp4' | wc -l) videos, $(du -sh --exclude=no-music --exclude=covers --exclude=posters "$L" | cut -f1)"
for d in no-music covers posters; do
  echo "on-hold/launch/$d: $(find "$L/$d" -type f | wc -l) files, $(du -sh "$L/$d" | cut -f1)"
done
if [ "$missing" -gt 0 ]; then
  echo "$missing launch file(s) missing from out/: render them, then publish again" >&2
  exit 1
fi
