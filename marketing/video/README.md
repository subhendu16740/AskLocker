# AskLocker films

Three launch films, as code: two for families (one told from abroad) and one
for business, a poster and a short for each feature, and a film that says what
AskLocker does with a family's documents, with four reels cut from it (below);
three films on why AskLocker was made ([Why we built it](#why-we-built-it));
the family and business films in nine Indian languages
([In India's languages](#in-indias-languages)); and, behind a switch, the
launch set for end-to-end encryption, never posted before it ships
([The launch set](#the-launch-set)).
`src/intro.html` builds any of them as a GSAP timeline (`?film=family`,
`?film=nri`, `?film=business`, `?film=features`, `?film=privacy`, `?film=why`
or, for the launch set only, `?film=locked` and `?film=locked-business`) that
recreates the app's real screens (same layouts, copy, colours and Feather icons
as `src/app/**`, sized by `src/constants/design.ts`; a business's screens in the
app's teal, as Business mode has them). `tools/render.mjs` seeks the paused
timeline frame by frame in headless Chromium and pipes PNGs to ffmpeg, so every
frame is deterministic. `audio/score.py` synthesises the soundtrack from the cue
sheet the page emits, so sound lands on the exact frame of each tap, and mixes
in the family film's two spoken lines from `audio/voices/`.

The two films are told differently, on purpose. The family film is a story: a
night when a document can't be found, then the same night with AskLocker, and
every product scene opens with a **Why**, the problem it exists for, read first
and large, before the **How**, AskLocker's answer, while the phone does it. The
business film is a formal product film: no story, a structure an owner or their
CA can follow at a glance.

**For families** (`src/family.js`): a 2:14 AM hospital admission, a son who
can't find his father's policy, and the same night with AskLocker. The product
half follows one family through the app: documents brought in from Gmail
(★ Family Plus), a paper policy scanned and filed in the family's vault, a
question typed, the same question asked aloud in Hindi, the family tree with
the names the family uses, Papa's emergency card, a reminder arriving on the
lock screen (★ Family Plus), and who can open what. The voice scene names all
ten voice languages in their own scripts, and you hear it work: Maa asks her
question aloud in Hindi, and the app reads its answer back to her, policy
number spelled out, with English subtitles under both.

**For families abroad** (`?film=nri`): the family film's scenes, music and
Hindi voices, told by a son who lives abroad. Rohan is in Toronto and set up
his parents' policies, deposits and tax from there, so the emails come to him
and Maa and Papa don't know what is in their own name. At 2:14 AM in Lucknow it
is 3:44 PM in Toronto: Maa's message reaches him at work, the insurer's
helpline is closed till morning, and the call comes while he is in a meeting.
His Gmail import brings in Papa's papers (an LIC receipt, a fixed deposit
statement, the property tax, his PAN and passport), the paper policy is
photographed on his last trip home, and Maa asks AskLocker herself instead of
calling him. It is the same film with another story: `NRI_STORY` in
`src/family-screens.js` holds everything that differs (the times on his phone,
the messages, the scramble, the headlines, the Gmail rows, the reminders).

**For business** (`src/business.js`): a title card, then the challenge in two
statements: what a business keeps (eight kinds of papers), and the dates inside
them, Arora Electric's next 90 days on one timeline. Then the product in five
parts, and the five as numbered chapters, each a heading, three points and the
plan it needs, beside the phone doing it: **01 Capture**, a supplier's bill
photographed, filed under Purchase Bills and read (GSTIN, bill number, total,
due date); **02 Ask**, a question answered from that bill; **03 Overview**,
renewals and bills due, one marked paid, and money in and out (Plus, and Pro
for the money); **04 Reminders**, an expiry reminder and a note's reminder on
the lock screen (Plus); **05 Team**, the CA invited. In 16:9 a bar across the
top marks the chapter. Then access and control in four cards, the four plans
side by side, and a closing card. It stays in daylight throughout, in Business
mode's teal with its gold for numbers, and its music is one steady piece.

Both phones are the installed web app on Android, so the status bar takes the
app's theme colour, navy in both modes.

| Output | Length | For |
|---|---|---|
| `asklocker-family-16x9.mp4` | 2:15 | Landing page, YouTube, LinkedIn, pitches |
| `asklocker-family-9x16.mp4` | 2:15 | Full-length vertical posts |
| `asklocker-family-9x16-short.mp4` | 1:11 | Reels, Shorts, WhatsApp forwards |
| `asklocker-family-16x9-short.mp4` | 1:11 | LinkedIn and X feeds |
| `asklocker-nri-16x9.mp4` | 2:15 | The family film told from abroad: landing page, YouTube, LinkedIn |
| `asklocker-nri-9x16.mp4` | 2:15 | Full-length vertical posts |
| `asklocker-nri-9x16-short.mp4` | 1:11 | Reels, Shorts, WhatsApp forwards |
| `asklocker-nri-16x9-short.mp4` | 1:11 | LinkedIn and X feeds |
| `asklocker-business-16x9.mp4` | 1:31 | Landing page, YouTube, LinkedIn, pitches to businesses and CAs |
| `asklocker-business-9x16.mp4` | 1:31 | Full-length vertical posts |
| `asklocker-business-9x16-short.mp4` | 0:59 | Reels, Shorts, WhatsApp forwards |
| `asklocker-business-16x9-short.mp4` | 0:59 | LinkedIn and X feeds |
| `…-sfx-only.mp4` | same | Posting with a platform's own music: effects and voices, no music |
| `asklocker-family-9x16-short-ta.mp4` … | about 1:10 | The family short with its voice scene in one of the app's ten voice languages (below) |
| `asklocker-privacy-16x9.mp4` | 2:16 | What happens to your documents: the website's privacy page, YouTube, LinkedIn |
| `asklocker-privacy-9x16.mp4` | 2:16 | The same, pinned on Instagram |
| `asklocker-privacy-<ai\|who\|where\|control>-9x16.mp4` | 0:27 to 0:31 | Its four reels, one a week (with `-sfx-only` too) |

**The voice scene in every voice language.** The family film's two short
cuts also come in each of the app's ten voice languages: English (`en`),
Hindi (`hi`), Bengali (`bn`), Tamil (`ta`), Telugu (`te`), Marathi (`mr`),
Gujarati (`gu`), Kannada (`kn`), Malayalam (`ml`) and Punjabi (`pa`), named
`asklocker-family-<9x16|16x9>-short-<code>.mp4`. Only the voice scene changes:
Maa asks in that language and the app answers in it, on the screen and aloud,
with English subtitles under both (none in English, where the phone already
shows the words). Every headline stays in English. The voice screen shows the
app's own phrases (the placeholder, Listening…, Cancel, Stop) in English,
except in Hindi, because the app has them only in those two and falls back to
English. The full-length cuts keep the Hindi of the main film.

The family short keeps the story and one pass through the product: Gmail
import, Ask, and the Hindi voice answer. It drops the statistic, Scan, the
family tree, the emergency card, Reminders and Privacy, and leaves the voice
scene after the answer's first sentence, the policy number; the second sentence
carries on over the night scene, on Maa's phone. The business short keeps the
title, the challenge, the five parts, chapters 01 to 03 (Capture, Ask and
Overview), the plans and the closing card; it drops Reminders, Team, and access
and control.

**Feature posters and shorts** (`src/features.js`): one feature at a time,
nine for families with the Sharmas and eight for business with Arora Electric.
Each has a **poster**, its line on the left and the phone on the right showing
the feature, with a callout over the phone's edge (`asklocker-<feature>-1920x1080.png`
and `-1080x1080.png`, in `out/posters/`), and a **short**, 9:16 and 14 to 21
seconds: why the feature exists, how AskLocker answers it while the phone does
it, the callout, and the end card (`asklocker-feature-<feature>-9x16.mp4`). The
voice short plays Maa's Hindi question and the answer read back, with English
subtitles; the business ones wear Business mode's teal and gold. They use the
films' own screens and people, and a few screens only they need
(`src/feature-screens.js`): a document's page with what was read off it (the
policy, and the supplier's bill), its share sheet, the lock a fingerprint
opens, Upload's "Where should this go?", and a spreadsheet read and asked
about. `tools/publish.sh` copies them, with the films, into the repository's
`marketing/` folder (below).

| For families (`?feature=`) | Poster's headline | Short's how |
|---|---|---|
| `ask` | Ask your documents anything. | Just ask, the way you'd ask a person. |
| `read` | Snap a page. Know what it says. | Snap it. AskLocker reads it. |
| `voice` | Ask out loud. Hear the answer. | Ask out loud. Hear the answer. |
| `reminders` | Renew it before it runs out. | Everyone is reminded in time. |
| `tree` | It knows who "Dadi" is. | Ask by relation. It knows who you mean. |
| `emergency` | What the doctor asks, one tap away. | One emergency card for each person. |
| `share` | Send one document. Not your whole vault. | Send a link that expires. |
| `vaults` | Your papers, sent and stored encrypted. | Sent and stored encrypted. |
| `fingerprint` | Open it with a touch. | Open it with your fingerprint. |

| For business (`?feature=`) | Poster's headline | Short's how |
|---|---|---|
| `biz-capture` | Snap a bill. Know what it says. | Snap it. AskLocker files it and reads it. |
| `biz-ask` | Ask your records anything. | Ask anything. Get the answer and its source. |
| `biz-overview` | Bills due, renewals, money in and out. | One overview, read from your papers. |
| `biz-reminders` | Renew it before it lapses. | Reminded before anything lapses. |
| `biz-team` | Your team and your CA, by invitation. | Invite your team and your CA. |
| `biz-share` | Send one record. Not the whole vault. | Send a link that expires. |
| `biz-access` | Your records, sent and stored encrypted. | Sent and stored encrypted. |
| `biz-sheets` | Ask your Excel sheets in plain words. | AskLocker reads it. You just ask. |

**The privacy film** (`src/privacy.js`): what happens to a family's documents,
in plain words, the parts people would rather not hear included. Eight
questions people ask (where they go, who can open them, who can join, sending
one paper, what the AI actually sees, what happens on the phone, every other
service, taking it all back), each answered while a diagram or the phone shows
it, then the privacy policy's address. Four Instagram reels are cut from it,
one a week for a month. See [The privacy film](#the-privacy-film).

Rendered files go to `out/`, which is not committed; `tools/publish.sh` copies
the finished films, shorts and posters into `marketing/family/` and
`marketing/business/`, each profession's set into `marketing/business/sectors/`,
each everyday moment into `marketing/<family|business>/everyday/`, each
fine-print short into `marketing/<family|business>/fine-print/`, the Find it
shorts into `marketing/find-it/`,
the NRI film into `marketing/nri/`, the films in India's languages into
`marketing/languages/`, the why films into `marketing/why-asklocker/`, and the
privacy film and the launch set into `marketing/on-hold/`, which are (see
`marketing/README.md`, the map). To put one on
asklocker.com, see `site/README.md` (`node site/tools/add-video.mjs`).

## Render

Needs Node 22, Python 3 with `numpy` and `scipy`, and an ffmpeg built with
libx264. Playwright's Chromium does the drawing.

```bash
cd marketing/video
npm install
npx playwright install chromium       # skip if Chromium is already provisioned
python3 -m pip install numpy scipy

node tools/render.mjs                             # family, 16:9, full -> out/video-family-16x9.mp4
node tools/render.mjs --film nri                  # families abroad  -> out/video-nri-16x9.mp4
node tools/render.mjs --film business --portrait  # business, 9:16    -> out/video-business-9x16.mp4
node tools/render.mjs --film business --portrait --short
node tools/render.mjs --portrait --short --lang ta   # the family short, voice scene in Tamil -> family-9x16-short-ta
./tools/mux.sh family-16x9             # adds sound -> out/asklocker-family-16x9.mp4
./tools/mux.sh business-9x16-short     # tag = film, orientation, and -short for the short cut
```

`FFMPEG=/path/to/ffmpeg` and `PYTHON=/path/to/python` override the defaults.
The spoken lines are committed WAVs, so rendering needs no speech engine.
A full cut takes about eight minutes on four cores (`--workers 3` renders three
slices in parallel and joins them losslessly).

The feature posters and shorts, every film cut at once, and the copy into
`marketing/`:

```bash
./tools/features.sh                   # every short, with sound, and every poster
./tools/features.sh voice biz-share   # some of them
node tools/posters.mjs --features ask --sizes 1080x1080 --scale 2   # one poster, at 2x
node tools/render.mjs --film features --feature ask --portrait      # one short, no sound yet
./tools/mux.sh feature-ask-9x16                                     # -> out/asklocker-feature-ask-9x16.mp4
./tools/films.sh                      # all twelve film cuts, with sound (or name some: nri-9x16)
./tools/privacy.sh                    # the privacy film in both shapes, its four reels, and their covers
./tools/sectors.sh                    # each profession's short, posters and pamphlet (src/sectors.js)
./tools/everyday.sh                   # each everyday moment's short and posters (src/everyday.js)
./tools/fineprint.sh                  # each fine-print short and its posters (src/fineprint.js)
./tools/findit.sh                     # the Find it shorts and their posters (src/findit.js)
./tools/publish.sh                    # out/ -> every folder in marketing/ (the map: marketing/README.md)
```

A poster is the frame the feature names (`window.__hero`), taken as a PNG at
any size (`--sizes 1920x1080,1080x1080` by default). A short takes two to
three minutes on four cores; all seventeen, about 45 minutes; all twelve film
cuts, about three hours; the privacy film and its reels, about 50 minutes,
two `privacy.sh` runs side by side. `publish.sh` replaces the folders in
`marketing/` with what `out/` holds, so render everything first. The films go
there with music; the shorts and the privacy reels with and without. The films
in India's languages are the exception: `publish.sh` only adds to
`marketing/languages/`, so a language not in `out/` keeps its published film.

Single frames, for checking a change without a full render:

```bash
node tools/render.mjs --stills 4.6,40,62.4                 # -> out/stills/family-16x9-*.png
node tools/render.mjs --film business --portrait --stills 53
```

To watch it live, serve this folder (`npm run preview`) and open
`src/intro.html?film=business` (or `?film=family`, `?film=nri`), adding
`&orientation=portrait` or `&cut=short`; a feature is
`?film=features&feature=share&orientation=portrait` (its short) or
`&size=1080x1080` (its poster, playing); the privacy film is `?film=privacy`,
and a reel `?film=privacy&reel=ai&orientation=portrait`. Space pauses, arrow
keys scrub, number keys jump to tenths of the film.

## Change it

- **What the films share**: `src/engine.js` builds the stage and holds the
  timeline helpers (taps, typing, screen pushes, the why-then-how text, callouts,
  the drawer); `src/parts.js` holds the screen parts the films draw (top bar,
  tab bar, lock screen, call, camera, Ask's bubbles and input, the end card).
  `src/main.js` only picks the film.
- **The people, the documents, the end card**: `FAMILY_STORY` (and `NRI_STORY`,
  which overrides it for the film told from abroad) at the top of
  `src/family-screens.js` and `BIZ` at the top of `src/business-screens.js`.
  `ctaNote` is the line under the call to action (the price); set `STORY.url`
  before publishing to show an address.
- **Headlines and captions**: `textBlocks()` in each film's screens file. In
  the family film (with `subtitles()` for the Hindi lines) each feature scene is
  one `whyHow()` call: the problem, then the fix and its paragraph. In the why,
  `*stars*` mark the coral emphasis, `|` breaks the line and `~` is a space that
  never breaks. In the business film each statement is a `block()` (label,
  heading, what follows) and each chapter a `chapter()` (heading, three points,
  the plan it needs); `CHAPTERS` names the five parts and `DUE` holds the
  timeline's dates. In 9:16 a chapter's callout takes the place of its points.
- **The business film's look**: `build({ look: 'formal' })` puts `formal` on
  the stage, and the `.formal` and `.fm-*` rules at the end of `src/styles.css`
  style it, 16:9 and 9:16 apart.
- **Timing and choreography**: the numbered scenes in `src/family.js` and
  `src/business.js`. Each scene starts where the previous one ends, so
  lengthening one shifts the rest; the soundtrack follows automatically because
  it is built from the cue sheet.
- **The music**: `audio/score.py`. The family film's follows its story (night,
  day, night again). The business film's is `formal_music()`, one piece in
  D major at 100 bpm: pad and piano under the title and the challenge, a groove
  (bass, arpeggio, soft kick and shaker) from the five parts on, a rest for
  access and control, the groove again with a bell line for the plans, and a
  resolve on D for the closing card. Each part starts on a `section` cue from
  the timeline, so a downbeat lands on each change of scene.
- **The sound effects**: the `sfx_*` functions in `audio/score.py`, placed on
  the timeline's cues. They are soft on purpose. Every chime is `bell()`: the
  note and two quiet harmonics, a rounded attack, nothing above 4 kHz. They
  play on D, A and E, which belong to all three films' keys, and a phone's
  vibration is a low hum under its chime. Until 30 October 2026 a notification
  was a metallic E6 and A6 bell over a rattling square-wave buzz, louder than
  the music, and people found it unpleasant.
- **The spoken lines**: `LINES` in `tools/voices.py`, then run it (below). It
  writes `audio/voices/ask-hi.wav` and `answer-hi.wav`, and `src/voices.js`
  with how long each runs and where the policy number starts in the answer;
  the voice scene and the night scene time themselves from that file, so a
  longer line lengthens the film by itself.
- **The voice scene's languages**: `src/voice-lines.js` holds what the screen
  shows in each (the question, the answer and the app's own phrases), and
  `LINES` in `tools/voices_indic.py` what each voice says, with the numbers as
  words. Run it (below) to remake `audio/voices/lang/<code>-ask.wav`,
  `<code>-answer.wav` and `src/voices-langs.js`, their timings.
- **A feature poster or short**: its entry in `FEATURES` in `src/features.js`
  holds its words (the short's `why` and `how`, the poster's `head` and
  `line`, where `*stars*` mark the emphasis), its screens, the taps and
  timings of its `play()`, and how high its callout sits on a 16:9 poster
  (`coY`). The callouts' words are `CALLOUTS` in `src/feature-screens.js`. A
  short's why stays for its first two and a half seconds, then the how while
  the phone works, then the callout in the how's place; `play()` returns when
  each comes, the poster's moment (`hero`) and the end. Their music is
  `short_music()` in `audio/score.py` (a business feature takes the business
  film's).
- **Fonts**: `tools/fetch-fonts.sh` refreshes the local copies in `fonts/`.
- **Icons**: add a Feather name to `NEEDED` in `tools/build-icons.mjs` and rerun it.

### The voices

The language versions' lines are spoken by AI4Bharat's
[Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts) (Apache
2.0), which speaks all ten languages from text and was trained on Indian
speakers; Kokoro has no voices for the regional ones. Each language has two of
its named speakers, one for Maa and one for the app. Each sentence of the
answer is one take, so it flows; to find where the policy number starts, the
words before it are said alone too and matched against the sentence, pauses
left out (`number_onset()`). Every line is spoken in all ten languages at once,
in one batch, and a take that runs too fast or too slow for its words, or
stops too long, is drawn again. The model is gated: accept its terms on
Hugging Face and set `HF_TOKEN`, or pass `--model` a folder holding its files.

```bash
python3 -m pip install torch torchaudio parler-tts scipy
HF_TOKEN=hf_... python3 tools/voices_indic.py            # all ten, about 25 minutes on a 4-core CPU
HF_TOKEN=hf_... python3 tools/voices_indic.py --langs ta  # one
```

The lines are first drafts. Have someone who speaks each language read its
lines in `src/voice-lines.js` and listen to its voices before that version goes
out. Maa calls her husband what a mother of that language would to her
children's app (Papa, Baba, Appa, Nanna, Achan).

Listen for every word, not only how it sounds: the model samples, and a take
can drop words and still pass the pace check. A brisker Tamil take read the
policy number without "A S H"; Tamil's first sentence is the one of six new
takes that said the letters (it has the hiss of the S and H right after the
number's mark, as every language's has). Gujarati is the model's weakest
language (two speakers, 21 hours of training data, the lowest naturalness
score on its model card) and reads slowly even at a brisker pace, with long
pauses, which its lines cut to 0.3 s. Punjabi is supported unofficially. Tamil
and Gujarati ask for a brisker app voice (`pace` in `LINES`).

The main film's two Hindi lines are spoken by
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0, an open
text-to-speech model (Apache 2.0), from espeak-ng's Hindi phonemes, the way
Kokoro's own pipeline reads Hindi. Maa is the voice `hf_beta`; the app is
`hm_omega`, a different voice so that question and answer never sound like the
same person. `score.py` plays the answer through a phone-sized speaker, and at
night through the same speaker across a room, and lowers the music by 15 dB
while anyone speaks. The business film has no spoken lines.

```bash
apt install espeak-ng
python3 -m pip install numpy onnx onnxruntime phonemizer-fork
# onnx/model.onnx and voices/ from huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX
python3 tools/voices.py --model model.onnx --voices voices/
```

Word timings come from the model itself (each sound's length, read out of the
graph), not from the waveform, so the night scene starts on the number's first
letter. Kokoro's Hindi voices are its least practised, so have a Hindi speaker
listen to both lines before the film goes out. Two words are already handed to
them in other spellings (`SAY` in `tools/voices.py`), while the screen keeps the
usual ones: from हेल्थ espeak gives Hindi's long e and an aspirated t, which came
out as "hayl-t-huh", so the voice is given "health"; and it reads इंश्योरेंस's
anusvaras as nasal vowels with no n, so the voice is given इन्श्योरेन्स. The
answer says the policy is वैलिड, as people say it, not वैध, whose aspirated
ending trips the voice the same way.

## Keep it honest

The films may only claim what the app does, and the app's own rule holds for
them too: never promise more privacy than AskLocker gives (CLAUDE.md,
Conventions). So the privacy scenes say "In AskLocker, only your family can
open them" (or "your team"), never "secure", "safe" or "private and isolated",
and the line under the cards says that search sends passages to outside AI
services, which Settings › Privacy names. "Encrypted" appears only as the
agreement everyone accepts says it (`_shared/agreement.ts`): "Sent and stored
encrypted", on the privacy poster and short, never "end-to-end". Some details
were chosen deliberately:

- **★ marks what needs a plan**, as the app does: Gmail import, expiry
  reminders (048) and 30-day share links are Family Plus for a family; a
  business's Overview renewals and bills, reminders and notes' reminders need a
  paid plan (Plus and up), and money in and out needs Pro, which the business
  film's chapters say in their plan lines ("from Plus", "from Pro"). The
  Sharmas are on Family Plus and Arora Electric on Pro, so every screen shown
  is one they would see.
- **The business film's timeline holds only dates AskLocker reads.** Its
  challenge shows Arora Electric's next 90 days: two supplier bills due, an
  invoice to collect, the shop insurance and the godown lease, the same five
  that Overview lists later. It shows no GST filing dates or other deadlines
  from the tax calendar: AskLocker does not track them, and the film must not
  suggest it does.
- **The plans table is `plan_limits`** as 067 left it (`DEFAULT_PLAN_LIMITS`
  in `supabase/functions/_shared/plan-text.ts`): people 2, 5, 10 and
  50; space 100 MB a person on Free, then 20 GB, 50 GB and 200 GB; questions
  20 a person a month on Free, and a month shared by the business on a paid
  plan (1,000, 2,000 and 8,000). The prices are `BUSINESS_PRICE`, and a year
  costs about ten months; the film says nothing about GST (the owner's ask,
  18 December 2026). Paid business plans are given by hand, so
  the film says they are set up on request. The limits are rows that change
  without a release: check the table against the app before publishing.
- **Gmail import's rows are what the app would show.** Each file name, sender
  and subject was run through `classifyAttachment` in
  `supabase/functions/_shared/gmail-rules.ts`; the reasons ("file name says
  statement") and categories on screen are its answers. The senders are generic
  ("Card Statements", "Rail Bookings") so that no real bank or insurer appears.
  Gmail import is web only, and while Google's verification of the Gmail scope
  is pending only listed test users can connect: don't put the family film in
  front of the public before that is done, or cut the Gmail scene from the short.
- **A photographed page is saved as `scan_<Date.now()>.jpg`** (`upload.tsx`), so
  that is the name on the upload screen, on the answer's source chip and in
  Overview's bills.
- **The papers say what the extractor reads.** The policy's labels ("Policy
  Number", "Sum insured", "Valid till") and the bill's ("Supplier", "Bill No",
  "Bill Date", "Payment due by", "Total Amount Payable") are the ones
  `supabase/functions/_shared/metadata.ts` and `doc-category.ts` read, so the
  callouts show what the app would pull out, and the category it would suggest
  ("Supplier" files the bill under Purchase Bills, as only a photo's text,
  read on the phone, can). Every GSTIN has a valid check character, or the
  extractor would store none. The insured's name ends in "(Self)", where the
  name pattern stops: without it the pattern carried on into the next line.
- **Upload asks where the file goes.** Rohan has the personal vault every
  account gets as well as Sharma Family, so the family film picks the vault
  before "Who does this belong to?" opens (046). Kavita has one business, so
  the business film's Upload goes straight to the category.
- **Names are the family's own.** The tree, the upload chips, Papa's page and
  his emergency card show the English relation and the family's nickname
  (`Father · "Papa"`, 045), never a Hindi word made up for someone; the
  "Ask by relation" callout shows what `relativesNamedIn()` in
  `supabase/functions/_shared/kinship.ts` resolves from a question.
- **The reminders are web push**, as `public/sw.js` shows them: the title and
  body are the server's own wording (034, 035, 051), at 9:05 because reminders
  are made from 9 in the morning, India time, and pushed at five past the hour.
  The shop insurance's reminder says "expires in 30 days" because its 30-day
  stage is the one due that morning.
- **Overview's numbers are read, not checked**, and the film says so (the
  callout, and the app's own line under the cards). Marking a bill paid is only
  a marker: there is no accounting or GST filing in the app, and the film
  claims none.
- **The CA joins by invitation.** She shows as Pending approval until she
  accepts, and once in, as a viewer, she sees every record the business keeps:
  there are no per-folder permissions yet, and the film does not suggest any.
- **The NRI film keeps two clocks honestly.** Rohan's phone shows Toronto's
  time and India's stays on the big clock and Maa's phone. Toronto is UTC−5
  in November (Canada's clocks went back on 1 November 2026), 10½ hours
  behind India. Reminders are made at 9 and pushed at 9:05 India time for
  everyone (034), so his arrives at 10:35 PM on Sunday 1 November, and says
  "Today" for Dadi's birthday, which is already 2 November in India. Its Gmail
  rows were run through `classifyAttachment` like the family film's, his
  emergency-card number is in North America's 555-01xx range for fiction, and
  the plan notice says 5 GB, Family Plus's space since 067. The end card names
  the rupee price (₹99, `PLUS_PRICE`), which anyone in the family in India can
  pay: a payer abroad pays $10 only once `RAZORPAY_CURRENCIES` says `INR,USD`.
- **The voice languages** are the list in `src/lib/voice-languages.ts`:
  English (India), Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada,
  Malayalam and Punjabi. Whether a phone can speak a language depends on the
  voices it has, which the line under the cards says. The business film's
  "Ask by voice in Hindi and 9 more languages" is the same list: Ask sends the
  voice language with a spoken question, and rag-search answers in it. Typed
  questions carry no language, so the film claims it for voice only.
- **The spoken answer is what the app would say.** It is the answer on the
  screen as `toSpeech()` (`src/lib/speech-text.ts`) hands it to the phone's
  voice: the policy number spelled out, in groups of four ("A S H 2, 3 1 1 4,
  5 8 9"). The letters are written as a Hindi voice says them (ए एस एच),
  because espeak would read a lone "A" as the English article. The app reads
  with the phone's own voices, so on a real phone the voice will differ; the
  film's is a stand-in for one.
- **The family has 4 members** (Family Plus allows 4); Dadi, Neha and Aarav
  are in the tree without accounts, which the tree allows. **Arora Electric
  has 3 of Pro's 10**, and the CA's invitation holds a place until she answers.
- **The end cards' prices** are `PLUS_PRICE` (Family Plus, ₹99 a month) and
  `BUSINESS_PRICE` (from ₹499 a month; no GST is mentioned) in
  `supabase/functions/_shared/plan-text.ts`. A business plan is set up by hand
  ("Ask us"), and business vaults are a pilot for a few businesses, so check
  what the app offers before publishing either film.
- **Ask's category chips** are the vault's own kind in each film: family
  categories for the Sharmas, a business's for Arora Electric. The app lists
  the first eight categories of every kind there (`fetchCategories` does not
  filter by audience), so today a family sees Business Insurance among them and
  a business sees Birth Certificate, until that is fixed; the films show what
  it should.

The feature posters and shorts keep the same rules, and a few of their own:

- **"Extracted Data" is what the extractor reads.** The four rows on the
  policy's page (expiry date, policy number, name, amount) are what
  `extractMetadata` returns for the policy paper's text, in that order (the
  name stops at "(Self)", above).
- **The share link was made the day the policy was added**, 1 November, for
  7 days, so it works until 8 November; 30 days needs Family Plus, which the
  callout says. The link is 64 hex characters after `#`, as `/s` links are.
- **The passkey sheet is the phone's**, drawn without any company's name or
  look: the lock screen is AskLocker's own (`app-lock-screen.tsx`), and what
  asks for the finger is the device.
- **The spreadsheet is read as the app reads one**: "Read 245 rows from 3
  sheets" is Upload's own line; "Invoice No" in its first rows files it under
  Sales Invoices (`doc-category.ts`); and the answer comes from one row of its
  Summary sheet, which says the month's total, so nothing is added up by the
  model.
- **Reminders reach everyone in the family on Family Plus**, and a phone shows
  them once its owner turns notifications on there; on Free, one reminder 30
  days before, to whoever added the document (067), which the callout says.
- **The bill's page shows what the extractor reads off it**: its total, both
  GSTINs, the bill number, its date and when it is due, in the order
  `extractMetadata` returns them. A business has no family tree, so the page
  names nobody it belongs to.
- **A business's share sheet says "You or an admin can turn it off."** The
  app's sheet says "a family admin" in a business too, which is its slip: in a
  business, whoever made a link or any admin turns it off. The film shows what
  it should, as it does for Ask's categories (above).
- **My notes are each person's own** (056), which the business privacy short
  shows with the app's own line ("Nobody else in the team can open them").
  Reminders on notes, and renewal reminders, need a paid plan (★ Plus).

The Sharma family, Arogya Shield, Arora Electric, Mehta Cables, its bill and
everyone in them are fictional; the papers carry a SPECIMEN watermark, the
email addresses in the business film are at example.com, and the phone numbers
on the emergency card are the app's own placeholder pattern. The logo is the
app's icon (`public/icon-512.png`): the question lock of
`assets/expo.icon/Assets/asklocker-mark.svg` (since 4 November 2026; every
film, short, reel and poster in `marketing/` and `site/videos/` was rendered
again with it on 8 November 2026). The app was called FamilyVault
until 6 October 2026; the films say AskLocker everywhere a person sees the
name, as the app does.

## The privacy film

`?film=privacy` (`src/privacy.js`, its own pieces in `src/privacy-screens.js`
and `src/privacy.css`) says what AskLocker does with a family's documents, in
plain words, and what it doesn't. It opens at night on three papers a family
keeps (a passport, Papa's health policy, a PAN card): "Before you upload them,
know where they go." Then eight scenes. Each asks what people ask, labelled
**Question**, and answers it plainly, labelled **Answer**, while a diagram or
the phone shows it:

| | Scene (`SCENES`) | Question | What shows it |
|---|---|---|---|
| 01 | `kept` | Where do my documents actually go? | The phone, the store in Mumbai, and a lock on the way and where it's kept |
| 02 | `who` | Who can open them? | A card, row by row: your vault, a link, our servers and team, the services we use, and nobody else on AskLocker |
| 03 | `vault` | Can anyone join my vault? | Manage Family just after an invitation is sent |
| 04 | `share` | Your CA needs one paper? | A share link made on the policy's page |
| 05 | `ai` | What does the AI actually see? | The question sent; the vault, and the seven documents search takes passages from; what the AI gets, line by line; the answer |
| 06 | `device` | What happens on my phone? | A photo taken and read on the phone |
| 07 | `others` | Who else gets anything? | Every service, and what it gets |
| 08 | `control` | Can I take it all back? | Delete account, with DELETE typed |

Then "No fine print." and the policy's address, and the end card, which shows
`asklocker.com/privacy` where the other films show a price. 2:16 in 16:9 and
9:16; in 16:9 each scene's kicker is numbered.

**The reels** (`&reel=`, `REELS` in `src/privacy.js`) are cut from the same
scenes, one a week for a month: `ai` (What the AI sees, 0:31), `who` (who can
open them, and who can join: 0:30), `where` (where they go, and what happens on
the phone: 0:27) and `control` (sending one paper, and taking it all back:
0:28). A reel is daylight from its first frame, which Instagram shows before it
plays, has no numbers, ends on the same end card, and keeps everything it says
clear of the top 220 px and the bottom 350 px that Instagram draws over
(`SAFE_BOTTOM`). Each cut has a cover, the frame `COVER` names (`--stills hero`).

```bash
./tools/privacy.sh                       # the film in both shapes, the four reels, and every cover
./tools/privacy.sh ai who                # some of them: 16x9, 9x16, ai, who, where, control
node tools/render.mjs --film privacy --reel ai --portrait               # one reel, no sound yet
./tools/mux.sh privacy-ai-9x16                                           # -> out/asklocker-privacy-ai-9x16.mp4
node tools/render.mjs --film privacy --reel ai --portrait --stills hero  # its cover
```

The film's music is `privacy_music()` in `audio/score.py`: a quiet D minor pad
under the night opening, then the family film's daylight music from the title,
its percussion from the first phone scene, and the end card's resolve. The reels
take the feature shorts' music. The film borrows the family film's people and
screens (Ask, the camera and Upload), the policy's page and share sheet from
the feature shorts, and the shorts' steps (asking, taking a photo, making a
link), which are in `src/kit.js` so both run the same code.

### What it says, and where each claim comes from

Every sentence is the privacy policy (`public/privacy.html`,
asklocker.com/privacy) or what the code does, and CLAUDE.md's rule holds: never
"secure", "safe", "private and isolated", "100% private", "only you can see
it" or "nothing is kept". It says the uncomfortable parts out loud: not
end-to-end, our servers read documents, the people who run AskLocker can open
them, and outside services read parts of them.

| The film says | From |
|---|---|
| Stored in Mumbai, India; encrypted on the way and where they're kept; not end-to-end | `privacy.html`: Supabase stores them in Mumbai; "encrypted when sent and when stored, but not end-to-end" |
| People in your vault can open them; your personal vault is yours alone | `privacy.html`; personal vaults (046) |
| Anyone you send a link to: that one document, until the link ends | `privacy.html`; share links (036) |
| Our servers read them to search and answer you; the people who run AskLocker can open them | `privacy.html`, word for word in substance |
| The services we use read parts of them, or a scan, for us; each is named in the policy | `privacy.html`, Services we use: Cloudflare (parts, for search data), Anthropic and Groq (parts, to answer), OCR.space (scans) |
| Nobody else using AskLocker can open them | CLAUDE.md's approved words; RLS, and 019's storage policies |
| Only an admin can invite; nobody joins until they say yes; leaving needs nobody's permission | Membership (025, 037) in CLAUDE.md. Not "anyone can leave": a vault's last admin can't |
| Manage Family: "2 of 4 members", the notice, the tree link, the pending card | `src/app/family.tsx`: members count without invitations; after an invite, "Invitation sent to … They show as Pending approval until they accept."; an email invitation shows its address and "Invited 2 October 2026 by you" |
| A link opens without an account, lasts 1 or 7 days (30 with Family Plus), can be turned off, and shows how often it was opened | 036, 049; `share-sheet.tsx` |
| The AI gets your question, and on a follow-up your last few messages | rag-search: the chat (`MAX_HISTORY_TURNS` 6, `MAX_HISTORY_CHARS` 600) goes to the rewrite and to the answer |
| Who's who, when you name someone: "The person asking is Rohan Sharma. In this question, "Papa" means Ramesh Sharma, their father." | rag-search's `familyNote`, word for word; sent only when a question names a relative |
| `[Passage 1 \| Document: … \| Type: Health Insurance \| Marked as Ramesh Sharma's \| In: Sharma Family]` and the passage's text | rag-search's `buildContext()`; "In:" because Ask searches every vault and Rohan has a personal vault too |
| Search picks up to 15 passages that match, here from 7 documents; nothing else goes with your question | `RERANK_CANDIDATES` 15 reach the judge, which is an AI call (`rerankChunks()`, within `RERANK_LISTING_TOKENS`). The seven are an example: the insurance papers match by their words, and documents marked as Papa's join when a question names him (`ownerChunks()`) |
| The AI checks which passages answer you and writes from the best, about a page and a half; never the files, never your whole vault | `RERANK_KEEP` 5 into the answer, within `MAX_CONTEXT_CHARS` 6,000; only text is sent; `privacy.html`: "Never your whole vault" |
| Claude by Anthropic, or Groq if Claude can't answer | `_shared/ai.ts`; Claude first in CLAUDE.md |
| Photos and spreadsheets are read on the phone; a photo it can't read goes to OCR.space | `upload.tsx` reads a photo on the device and sends its text; with no text, `_shared/ingest.ts` sends the photo to OCR.space |
| Your fingerprint never leaves the phone | Fingerprint sign-in is a passkey (`app-lock.tsx`) |
| Card and UPI details go only to Razorpay | `privacy.html`; 044 |
| Every service, and what it gets | `privacy.html`, Services we use, row by row; the analytics service described, not named, as the policy does |
| We don't sell your data (the policy also says AskLocker has no ads; the films leave that out, the owner's call of 3 November 2026) | `privacy.html` |
| Delete account: the screen, and that it goes at once; copies in backups and logs expire on their own | `src/app/settings/delete-account.tsx`, its own words; `privacy.html`, How long we keep it |
| What you added to a family stays with it, so delete it first | `privacy.html`, How long we keep it |

Two of these say more than the privacy policy does today, both true of the
code: the follow-up's messages, and the photo that goes to OCR.space.
`marketing/README.md` asks for both to be added to the policy before the film
is posted, so the film never says more than the page it points to.

The first cut said three things the code does not bear out, and they were
changed before anything was published: that the other documents in the vault
are not sent (the judge sees up to 15 passages, from as many documents), that
photos are never read by an outside service (OCR.space reads one the phone
couldn't), and that "anyone can leave, any time" (a vault's last admin can't).
Check the claims again after any change to rag-search, ingest, sharing,
membership or the policy.

## The launch set

AskLocker is building end-to-end encryption (the encryption brief of 3
November 2026): documents locked on members' phones with their vault's own
key, AskLocker storing only scrambled copies, nobody at AskLocker able to
open them, and only the passages a question needs going to an AI service.
It is planned, not live, so the films say it only behind one switch:
`?claims=launch`, `render.mjs --launch`, `LAUNCH=1` for `films.sh` and
`features.sh`, `posters.mjs --launch`. Every file it makes ends `-launch`,
and `publish.sh` puts them in `marketing/on-hold/launch/`, never in today's
folders. **Nothing from it is posted before the owner confirms the
launch** (`marketing/on-hold/launch/README.md`).

`src/claims.js` holds the switch and the words every film shares (the end
line, the launch line). With it on:

- every film and short ends on "Ask your documents anything. Only your
  family can open them." ("your records", "your team" for a business);
- the family and NRI films' privacy scene, the business film's access and
  control, and the privacy and access shorts say the brief's lines;
- Gmail import is gone (off for encrypted vaults): `family.js` skips its
  scene and the next one brings the phone in;
- reminders are the app's Reminders page, worked out on the phone
  (`remindersScreen()` in `family-screens.js` and `business-screens.js`),
  never a web notification on the lock screen;
- the Ask, Share and emergency callouts say what reaches an AI service,
  what a link carries, and who can open a card.

**The launch film** (`?film=locked&claims=launch`, `src/locked.js`, its
pieces in `src/locked-screens.js` and `src/launch.css`) explains it in
eight questions, in the privacy film's way (Question, Answer, a diagram or
the phone): adding a document (read and locked on the phone, scrambled on
the way and on the server), who can open it, asking a question (the phone
searches its own copy; the server passes the parts on and keeps nothing; an
AI service writes the answer), what AskLocker can and cannot see (the
brief's table), a new phone (the Recovery Key, another phone, a recovery
contact), sending one paper, adding family, and the emergency card. 2:13 in
16:9 and 9:16; in 9:16 the wide diagrams stand up so their words stay
readable. `&reel=` cuts the brief's six video ideas (`locker`, `who`,
`asking`, `key`, `family`, `emergency`), 15 to 22 seconds each, and
`tools/locked.sh` renders the film, the reels and their covers.

**Its business version** (`?film=locked-business&claims=launch`,
`tools/locked.sh business`) is the same film for Arora Electric, the
business film's sample business, since the brief gives a business vault
the same protection: a supplier's bill instead of a passport, "Your team
holds the key", Ravi from accounts as the recovery contact, the brief's
table without the family tree and emergency cards, sending one bill to the
CA, and Pooja, the CA, accepting the business's invitation (the app's own
card for a business). No emergency card, which a business vault doesn't
have: seven questions, 2:02, and six reels (`locker`, `who`, `asking`,
`key`, `share`, `team`). It wears the business film's teal daylight and
gold (`.formal`, `.biz-look`), a night in teal, and the business film's
music (`formal_music`: calm, its groove from the first question, calm for
the close). `BUSINESS` in `src/locked-screens.js` picks every word; the
family film's frames do not change.

The Recovery Key, new-phone, Reminders and invitation screens are drawn
from the brief in the app's style, because the app does not have them yet:
check each against the app before release. The films name no AI company
("an AI service") and never say "end-to-end encrypted"; both are open
questions in the brief.

## Why we built it

Three films on why AskLocker was made, in the founder's own words (3
November 2026), for the people who should see themselves in it: young
people who look after their family's papers, the families who would need to
find them, and business owners whom everyone asks for papers. Each opens
at night, on the feeling, turns to day on AskLocker's name (the privacy
film's music, or for a business its formal piece), and shows the app doing
what the story asked for. `?film=why&reel=` picks one, `tools/why.sh` renders
all three in 16:9 and 9:16 with their covers, and `publish.sh` puts them in
`marketing/why-asklocker/` (they were 01 to 06 of the launch folder, whose
numbers still start at 07).

| `&reel=` | Says | Shows |
|---|---|---|
| `founder` | Every family has one person who handles everything; his parents always said to keep a record of everything he does online; he kept copies everywhere; if he's not there, how will they find it? | The papers falling into email, folders, chats and the cupboard; Ask finding Papa's policy number; for your family, for your business |
| `family` | If you weren't there, would your family know your insurance, investments, the nominee? ₹1.84 lakh crore lies unclaimed; his parents read Hindi and English but find writing hard | The number counted up, with where it is and the Government's own line; Maa asking in Hindi and hearing the answer, with English subtitles; "Who is the nominee?" among what else to ask |
| `business` | Every day, someone needs a paper: accounts, the CA, the godown, and the owner still looking at night; GST certificate, monthly returns, advance tax, contracts and leases, in some email or chat | The team's group chat; the team in the vault and the CA invited; anyone asking for September's GSTR-3B, and what the rest of the team asks |

They make no claim about encryption and end on today's lines, so they can
be posted now. The numbers are on screen with their sources and were
checked against them on 3 November 2026: ₹1.84 lakh crore (the Finance
Minister, 4 October 2025, via The Hindu and PTI), and the breakdown and the
quote from the Press Information Bureau's "Your Money, Your Right" release
of 26 December 2025. `src/why-screens.js` holds every word.

## For professions

Business marketing for the professions that live on paper, one set each:
lawyers, chartered accountants, clinics, real estate, insurance advisors and
transport fleets (the owner's ask, 19 November 2026). Each profession is a
business Ask short with its own question, answered from its own document,
with the source under the answer; its list beside the phone; and an end card
with its own badge and line. From the same words, two posters and a
pamphlet.

`src/sectors.js` holds every word, as plain data, so the films
(`?film=features&feature=sector-<key>`, in `src/features.js`) and the
pamphlets (`tools/pamphlets.mjs`, in Node) read the same file. The
pamphlet is an A4 page rendered from HTML: the phone is the short itself at
its moment, taken on nothing, and the QR code is made by `tools/qr.mjs`, an
encoder with no package (byte mode, error correction M), which checks itself
against the standard's own test values and reads every pamphlet's code back
(`node tools/qr.mjs --check`). It goes to the home page with
`utm_source=pamphlet` and the profession's key.

```bash
./tools/sectors.sh                    # all six: short with and without music, posters, pamphlet
./tools/sectors.sh lawyers clinics    # some of them
node tools/pamphlets.mjs --sectors lawyers   # only the pamphlet
./tools/publish.sh                    # -> marketing/business/sectors/<sector>/
```

The claims are a business vault's today, and nothing more: photos, PDFs and
Excel sheets read when added; answers from the vault's own papers with the
document they came from; the team by invitation; one document by link; a
paper's "Valid up to" date as an expiry date, with renewals and reminders on
a paid plan (★). The privacy line is the business's: "Sent and stored
encrypted. In AskLocker, only your team can open them." Every example
question is answered from one document, never a sum across the vault. A
clinic's set is about the clinic's own registrations, licences and bills,
never patients' records. The set is never rendered with `--launch`.

To add a profession, add an entry to `SECTORS` (a Feather icon from
`tools/build-icons.mjs`'s list), then `./tools/sectors.sh <key>` and
`./tools/publish.sh`.

## Everyday moments

The questions a family or a business asks in an ordinary week, beyond the
insurance policy and the supplier's bill the other shorts are built on (the
owner's ask, 5 December 2026). For a family: a train ticket's coach and
berth, a school fee, Maa's PAN, a fridge's warranty, an electricity consumer
number, Papa's blood test, a passport's expiry, home loan interest at tax
time. For Arora Electric: a supplier's quote, a customer's GSTIN, the bank
details, the shop lease, a staff member's salary, an invoice still unpaid,
the Udyam number.

Each is an Ask short (`?film=features&feature=everyday-<key>`, in
`src/features.js`): the question typed, its answer with the document it
came from, then three more questions of the same kind beside the phone, and
an end card with its own line. In the short, once the answer lands, the
phone pushes in on the question and the answer and holds there for three
seconds (`zoomOnChat()`), since the phone in a 9:16 frame is too small to
read on a phone; the posters show the whole phone. About 20 seconds each.

`src/everyday.js` holds every word. Every claim is one AskLocker makes on
Free, so there is no ★; every answer comes from one document, never a sum
across the vault; nothing is said about who can open what. Every person,
number and firm is made up, and the GSTIN carries a valid check character.
Never rendered with `--launch`.

```bash
./tools/everyday.sh                   # all fifteen: short with and without music, two posters each
./tools/everyday.sh train gstin       # some of them
./tools/publish.sh everyday           # -> marketing/<family|business>/everyday/<key>/ alone
```

`tools/publish.sh everyday` touches only the everyday folders, for a machine
whose `out/` holds nothing else (a plain `tools/publish.sh` replaces every
folder with what `out/` has). Each folder's README has the captions, when
to post and a message to send; they were written from `src/everyday.js`.

## Fine print

AskLocker explaining a long document in plain words, not only finding a
number in it (the owner's ask, 6 December 2026: it should not be shown as a
retrieval system alone). For a family: is cataract covered in a 46-page
policy, what an income tax notice wants, what leaving a rented flat early
costs, whether a home loan can be prepaid, what a cancelled flight returns,
what Papa must avoid after surgery. For Arora Electric: what a GST notice
wants, what a supply contract allows when a customer pays late, a purchase
order's penalty for late delivery, what a loan's sanction letter asks, whether
the shop can be sublet, how much notice an employee owes.

Each is an Ask short (`?film=features&feature=fineprint-<key>`, built by
`askFeature()` in `src/features.js` like the everyday ones). Before the
question, a page of the document rises over the phone and races through its
pages ("Page 46 of 46", `paperPlay()`): a picture of the reading nobody wants
to do, not a screen of the app, whose document page shows no pages. Then
the question, the answer in plain words, the push-in held four seconds,
three more questions for the same document, and the end card. About 21
seconds each. The posters show the phone and the callout, without the page.

`src/fineprint.js` holds every word, and `FINE_LINES` the clause-like lines
on the page (made up, the same for every document). Every answer reports
what the document says ("Clause 11 says…"), never advice of its own, and
comes from one document; a document's whole text is read when it is added,
and an answer is written from the passages that bear on the question, which
is what AskLocker does. Nothing needs a paid plan. Never rendered with
`--launch`.

```bash
./tools/fineprint.sh                  # all twelve: short with and without music, two posters each
./tools/fineprint.sh cover gst        # some of them
./tools/publish.sh fineprint          # -> marketing/<family|business>/fine-print/<key>/ alone
```

## Find it

The generic one (the owner's ask, 11 December 2026): the feeling of "I need
someone to find me this, from everything I have", for one person, a family
and a business.

Each short (`?film=features&feature=findit-<key>`) opens on the haystack
(`hayHtml()`, `hayPlay()`): file names as phones and downloads name them
flood in over the phone while a counter runs to the number in the why
line, then fly apart. The how says what AskLocker asks of you, "Add them
once", since it searches what you add and nothing else. Then the phone
pushes in until the screen fills the frame (`fillFrame()`), and three
questions are answered one after another, each from a different document:
each question has its own copy of Ask (`m1`, `m2`, `m3`, the family or
business Ask screen with its ids renamed), and New question (+) moves to the
next, as it clears the chat in the app. Back out for the callout (what it
takes to add them) and the end card. About 32 seconds each. The posters show
the first answer and the callout.

`src/findit.js` holds every word and every file name on the wall.

```bash
./tools/findit.sh                     # all three: short with and without music, two posters each
./tools/findit.sh family              # one of them
./tools/publish.sh findit             # -> marketing/find-it/<me|family|business>/ alone
```

## How your key works

The key explainer (the owner's ask, 13 December 2026): a film a ten-year-old
can follow, saying that nobody at AskLocker can open a locked vault, and the
logic behind a person's own key since 078, without naming any company. Launch
only, like the launch film: `?film=keys&claims=launch`, never posted before
the launch has shipped and the outside review is done.

It reuses the launch film's cold open, its locking, asking and "what we can
see" pictures (`src/locked-screens.js`), and adds its own
(`src/keys-screens.js`): who has the vault's key, the invitation, and the
board where a person's own key is kept. On that board the key box sits with
AskLocker; a key cracks into two halves, one going to "the account you sign
in with", one to AskLocker; each half alone fails at the box; then the
phone brings the box and both halves together, and the box opens there. The
same board runs across three scenes, and again for a new phone. Nine
questions, about 2:16, in both shapes.

Its six reels (`&reel=`, the owner's ask, 13 December 2026: most people
never watch the whole film) each answer one question on their own: `read`
(can AskLocker read my papers?), `key` (where my key is kept), `newphone`,
`family`, `ai` (does the AI read my documents?) and `sees`. Each is daylight
from its first frame; `read` and `ai` open on the question in people's own
words (`hook`), since their first scene asks another. 17 to 39 seconds.

```bash
./tools/keys.sh                       # the film in both shapes (-14.5 LUFS), the six reels (-13 LUFS), their covers
./tools/keys.sh key ai                # some of them
./tools/publish.sh keys               # -> marketing/on-hold/launch/52-59
```

## In India's languages

The family film and the business film, 16:9, in the app's nine Indian
languages: Hindi, Bengali, Marathi, Tamil, Telugu, Gujarati, Kannada,
Malayalam and Punjabi (`?ui=hi`, `bn`, `mr`, `ta`, `te`, `gu`, `kn`, `ml`,
`pa`). They are today's films, made on 4 November 2026 at the owner's ask (and
again on 8 November 2026, with the question-lock icon and Maa's messages in
each language), and kept in `marketing/languages/family/` and `business/` (318 MB, the owner's ask
the same day), named by
language (`asklocker-family-16x9-tamil.mp4`). All eighteen take about three
hours on four cores.

```bash
./tools/languages.sh                  # all nine, both films -> out/asklocker-<film>-16x9-in-<code>.mp4
./tools/languages.sh ta ml            # some of them
FILMS=business ./tools/languages.sh hi   # one film
./tools/publish.sh                    # -> marketing/languages/<film>/asklocker-<film>-16x9-<language>.mp4, only adding
node tools/render.mjs --film business --ui ta --strings   # every string it shows, and any Tamil lacks
node tools/i18n-check.mjs             # every table against its English
```

What changes is every word the film itself shows: headlines, lines, callouts,
cards, the plans table, subtitles and the end card. The phone keeps the app's
English, because the app is in English. Only what a person types or says into
Ask, and the answers, are in the film's language, as AskLocker answers in the
language it is asked in, and the family film's voice scene speaks it
(`src/voice-lines.js`). Maa's text messages are in the film's language too,
English in the English films (the owner's ask, 8 November 2026; Hinglish
before), with the same words as a caption under the phone, whose own type is
too small to read on a phone (`maaSays()` in `src/family-screens.js`).
AskLocker, Family Plus,
the plan names, file names, codes and Settings › Privacy stay in Latin, as the
app shows them. The "Ask by relation" examples stay as they are: they are what
the app understands as written (other languages reach it through the
question's English translation).

- **The words** are in `src/i18n/<code>.js`, keyed by the English, and
  `src/i18n.js` `t()` looks them up in the helpers that draw film text
  (`words()`, `rich()`, `brand()`, `whyHow()`, `trustBlock()`) and the few
  places that draw it directly. A string a language lacks shows in English,
  and `--strings` names it. `?ui=qq` accents every Latin letter, so anything
  left untranslated stands out. The translations are first drafts: **have
  someone who speaks each language watch its films before they go out.**
  The never-say rules hold in every language; `tools/i18n-check.mjs` checks
  markup, numbers, stray Latin and the words for "safe", "secure" and
  "confidential".
- **The type**: Anek (Ek Type) for headlines and text, a grotesque like
  Bricolage, and Noto Serif for the serif lines, upright since these scripts
  have no italics (`fonts/indic.css`, `tools/fonts_indic.py`, all OFL). Each
  follows the films' own fonts in the stacks, so Latin keeps its look.
  `src/i18n.css` takes out tracking and capitals and gives every line room;
  each word's mask is sized to its script's marks, measured on every
  translated line (Telugu's stacked conjuncts need the deepest).
- **Fit**: Tamil or Malayalam can run half as long again as the English, so
  in a translated film `fitWide()` sets any text wider than its box a step
  smaller, and the family film's privacy cards shrink until the line under
  them is in the frame (`fitAbove()`). English is laid out as before.
- **Today's claims only**: the tables hold the strings of today's films. A
  launch version (`--launch --ui`) would show the launch lines in English
  until they are added.

## With a narrator (a trial)

The full family film, 16:9, with an English narrator taking the viewer
through it (8 November 2026, at the owner's ask, to try before deciding). One
line a scene says what the scene is about, never the screen's words read out,
once its headline is up and before the next scene begins: 14 lines, 56
seconds of the film's 135. It is quiet where the film carries itself (the
cold open, "Your family won't", the call nobody answers) and wherever Maa or
the app speaks. The frames are the plain film's, so only the cue sheet and the
sound are made again:

```bash
python3 tools/narration.py --model model.onnx --voices voices/   # the lines -> audio/voices/narration/en/, src/narration.js
node tools/render.mjs --narration en --cues-only                  # -> out/cues-family-16x9-narrated.json
VIDEO=out/video-family-16x9.mp4 tools/mux.sh family-16x9-narrated # -> out/asklocker-family-16x9-narrated.mp4
```

- **The lines** are in `tools/narration.py` (`LINES`), keyed by where
  `src/family.js` places them, each from its scene's start (`window.__scenes`)
  and checked against where it must be over: a line that would run into the
  next scene, or into Maa's question, stops the render. The tool refuses any
  of the words no film may say (Keep it honest, above). Gmail import and
  reminders for the whole family are said to be Family Plus's, as their ★
  says on screen.
- **The voice** is Kokoro-82M's `af_heart` (American English, its best-rated
  voice), reading misaki's English phonemes, the way Kokoro's own pipeline
  reads English; "Ask Locker" is written as two words so both are stressed,
  and Dadi is given its sounds (/dˈɑːdiːz/). `--voice` takes another:
  `bf_emma` and `bm_george` are British, `am_michael` American, and the Hindi
  voices `hf_alpha` and `hm_psi` read English with an Indian accent. Not
  `hf_beta` or `hm_omega`, which are Maa and the app in this film. Each line
  is set to the film voices' level (−17.5 dBFS over its speech).
- **The mix**: `audio/score.py` hears the narrator close and dry, and lowers
  the music 14 dB under it (15 under Maa and the app), coming back more
  slowly, since narration runs through half the film. The narrator sits a
  median 13 dB over the music (9.6 at the logo, whose swell it rides); the
  film is −15.0 LUFS, peaks −1 dBFS. Without `?narration` nothing changes:
  the plain film's cue sheet and score are byte for byte as before.
- **Checked with a speech recogniser**: Whisper (`small.en`) wrote down
  every line, alone and in the finished mix, word for word, except "Maa" as
  "Ma" and, when not told the word, Dadi as "Dottie".
- **Not done yet**: the video is not committed until the owner decides; the
  business film, the short cuts, 9:16 and the other languages have no
  narration (the page refuses them).

## Licences

Fonts are from Google Fonts under the SIL Open Font License. Icons are Feather
(MIT). GSAP is used under its free standard licence. The soundtrack and sound
effects are generated by `audio/score.py`, so no audio licence is involved. The
voices are generated by Kokoro-82M and, for the language versions, Indic
Parler-TTS, both Apache 2.0; no recording or voice actor is involved.
