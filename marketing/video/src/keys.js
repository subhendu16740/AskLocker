// How your key works: the key explainer, for anyone, a ten-year-old
// included. What a locked vault means once end-to-end encryption ships
// (docs/end-to-end-encryption.md), and since 078 how a person's own key is
// kept: in a box AskLocker keeps, locked with a key in two halves, one in a
// private corner of the account the person signs in with and one kept by
// AskLocker. Neither half opens anything alone; only the person's phone
// brings them together. It names no company: "the account you sign in with",
// "the AI that writes the answer".
//
// Launch only (?claims=launch, src/claims.js): nothing of it is posted
// before the owner confirms the launch has shipped and the outside review is
// done (CLAUDE.md, Locked vaults).
//
//   ?film=keys&claims=launch                        16:9
//   ?film=keys&claims=launch&orientation=portrait   9:16
//   ?film=keys&claims=launch&reel=key&orientation=portrait   one reel, the
//       question people ask most, answered on its own: read (can AskLocker
//       read my papers?), key (where my key is kept), newphone, family, ai
//       (does the AI read my documents?), sees (what AskLocker can see)
//
// Every scene asks what a person would ask (Question) and answers it in one
// short line (Answer) and a sentence under it, while a picture shows it. The
// cold open, the first, the asking and the "what we can see" pictures are
// the launch film's (src/locked-screens.js).
import {
  gsap, PORTRAIT, W, $, $$, build, place, initialState, setLayout, tl, cue, IR, showWhy, showHow, hide, fadeIn, bubblePop, finish,
} from './engine.js';
import { phoneShell, brand, words } from './parts.js';
import { qa } from './privacy-screens.js';
import * as LK from './locked-screens.js';
import { makeDiagram, halvesDiagram, inviteDiagram, SPOTS } from './keys-screens.js';
import { LAUNCH } from './claims.js';

if (!LAUNCH) throw new Error('The key explainer is only rendered with ?claims=launch (render.mjs --launch): it says what is true once end-to-end encryption ships');

// ─── The scenes: words, and what shows them ──────────────────────────────
// Plain words, short sentences. Never "secure" or "safe"; never a company's
// name. Each claim is the encryption plan's own (docs/end-to-end-encryption.md).
const SCENES = {
  locker: {
    kicker: 'Adding a paper', icon: 'lock', visual: '#dg-lock',
    q: 'What happens when I *add a paper?*', a: 'Your phone locks it before it leaves.',
    sub: 'We only ever get a scrambled copy.',
  },
  make: {
    kicker: 'The key', icon: 'key', visual: '#dg-make',
    q: 'Who has the *key?*', a: 'Only your family, on their own phones.',
    sub: 'The key is made on your phone. AskLocker never gets a copy.',
  },
  halves: {
    kicker: 'Your own key', icon: 'key', visual: '#dg-halves',
    q: 'Where is *my own key* kept?', a: 'In a locked box that needs two halves of a key.',
    sub: 'One half waits in a private corner of the account you sign in with. AskLocker keeps the other.',
  },
  alone: {
    kicker: 'One half', icon: 'x-circle', visual: '#dg-halves',
    q: 'Can AskLocker *use its half?*', a: 'No. One half alone opens nothing.',
    sub: 'Not for us, and not for the place that keeps your half.',
  },
  meet: {
    kicker: 'Your phone', icon: 'smartphone', visual: '#dg-halves',
    q: 'So who *opens the box?*', a: 'Only your phone, when you sign in.',
    sub: 'Your half comes straight to your phone, never through us. The halves meet there, and nowhere else.',
  },
  newphone: {
    kicker: 'A new phone', icon: 'rotate-ccw', visual: '#dg-new',
    q: 'What if I *lose my phone?*', a: 'Sign in on a new one. Your key comes back.',
    sub: 'Nothing to remember. Nothing to write down.',
  },
  family: {
    kicker: 'Adding family', icon: 'user-plus', visual: '#dg-invite',
    q: 'How does *Maa get the key?*', a: 'Your phone sends her a copy only her phone can open.',
    sub: "She taps Accept, and she's in.",
  },
  asking: {
    kicker: 'Asking a question', icon: 'message-circle', visual: '#dg-flow',
    q: 'Can it still *answer my questions?*', a: 'Yes. Your phone finds the few lines that answer you.',
    sub: 'Only your question and those lines go to the AI that writes the answer. We pass them on and keep nothing.',
  },
  sees: {
    kicker: 'What we can see', icon: 'eye', visual: '#dg-sees',
    q: 'So what *can AskLocker see?*', a: 'Only what it needs to run.',
    sub: 'Here is the whole list.',
  },
};
const FILM_ORDER = ['locker', 'make', 'halves', 'alone', 'meet', 'newphone', 'family', 'asking', 'sees'];
// The reels: each the question people ask most, with the scenes that answer
// it. Two open on the question in their own words, since their first
// scene's question is not the one people ask.
const REELS = {
  read: { scenes: ['locker', 'make'], hook: ['Can AskLocker', 'read my papers?'], cover: ['locker', 9.0] },
  key: { scenes: ['halves', 'alone', 'meet'], cover: ['halves', 10.5] },
  newphone: { scenes: ['newphone'], cover: ['newphone', 9.5] },
  family: { scenes: ['family'], cover: ['family', 7.5] },
  ai: { scenes: ['asking'], hook: ['Does the AI', 'read my documents?'], cover: ['asking', 7.5] },
  sees: { scenes: ['sees'], cover: ['sees', 8.0] },
};
const REEL = new URLSearchParams(location.search).get('reel') || '';
if (REEL && !REELS[REEL]) throw new Error(`No reel "${REEL}": one of ${Object.keys(REELS).join(', ')}`);
const FULL = !REEL;
const ORDER = FULL ? FILM_ORDER : REELS[REEL].scenes;
const HOOK = FULL ? null : REELS[REEL].hook;
const kicker = (k) => (FULL ? `${String(ORDER.indexOf(k) + 1).padStart(2, '0')} · ${SCENES[k].kicker}` : SCENES[k].kicker);

// ─── The stage ───────────────────────────────────────────────────────────
const title = brand('lk-title', 'How your key works, in plain words.');
const close = `<div class="center-block lk-close" id="t-close">
    <div class="big">${words('Your papers. Your key.')}</div>
    <div class="big-em">${words('Opened only by your family.')}</div>
    <div class="pv-close-sub" id="lk-close-sub">Your key is in two halves, joined only on your phone. AskLocker can't open your vault.</div>
  </div>`;
const hook = HOOK ? `<div class="center-block lk-close" id="t-hook"><div class="big">${words(HOOK[0])}</div><div class="big-em">${words(HOOK[1])}</div></div>` : '';
const texts = (FULL ? LK.openLines() + title : hook) + ORDER.map((k) => qa(`t-${k}`, kicker(k), SCENES[k].icon, SCENES[k].q, SCENES[k].a, SCENES[k].sub)).join('')
  + (FULL ? close : '') + LK.endCard();
// Only the pictures the cut shows.
const uses = (v) => ORDER.some((k) => SCENES[k].visual === v);
const PICTURES = {
  '#dg-lock': LK.lockDiagram, '#dg-make': makeDiagram, '#dg-halves': () => halvesDiagram('dg-halves'),
  '#dg-new': () => halvesDiagram('dg-new', { phone: 'Your new phone', lost: true }), '#dg-invite': inviteDiagram,
  '#dg-flow': LK.askFlow, '#dg-sees': LK.seesTable,
};
const cards = (FULL ? LK.openCards() : '') + Object.entries(PICTURES).filter(([v]) => uses(v)).map(([, make]) => make()).join('');

await build({ cards, texts, phone: phoneShell('', '9:41'), callouts: '', subs: '', look: 'privacy' });

// ─── Initial state ───────────────────────────────────────────────────────
initialState();
gsap.set($$('.pv-dg, .pv-doc, #t-open, #t-before, #t-close, #t-hook, #lk-title, #lk-close-sub, #lk-padlock, #lk-packet'), { autoAlpha: 0 });
gsap.set('#phone', { autoAlpha: 0 });
// The box and the halves start where the film first shows them; what comes later starts hidden.
for (const id of ['dg-halves', 'dg-new'].filter((d) => $(`#${d}`))) {
  gsap.set([`#${id}-open`, `#${id}-x`, `#${id}-ok`, `#${id}-ph`], { autoAlpha: 0 });
}
if ($('#dg-halves')) gsap.set(['#dg-halves-box', '#dg-halves-h1', '#dg-halves-h2', '#dg-halves-a', '#dg-halves-b'], { autoAlpha: 0 });
if ($('#dg-new')) gsap.set('#dg-new-vaults span', { autoAlpha: 0 });
if (!FULL) {
  // A reel is daylight from its first frame, which Instagram shows before it plays.
  gsap.set('#bg-day', { autoAlpha: 1, clipPath: 'none' });
  gsap.set(['#vignette', '#fade'], { autoAlpha: 0 });
}

function stageTop(el) {
  let y = 0;
  for (let n = el; n && n.id !== 'stage'; n = n.offsetParent) y += n.offsetTop;
  return y;
}
// In 9:16 everything stays above the platforms' captions (Reels draws over the bottom 350 px).
const SAFE_BOTTOM = 1570;
setLayout({ dayPhone: [540, 1150, 0.98] }, {});

/** A picture: the right half in 16:9; in 9:16 under the answer of every scene that shows it, as large as the room allows. */
function placeVisual(sel) {
  const el = $(sel);
  const keys = ORDER.filter((k) => SCENES[k].visual === sel);
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (PORTRAIT) {
    const top = Math.max(...keys.map((k) => stageTop($(`#t-${k} .wh-how`)) + $(`#t-${k} .wh-how`).offsetHeight)) + 40;
    const s = Math.min(1.5, (SAFE_BOTTOM - top) / h, 1000 / w);
    place(el, [W / 2, (top + SAFE_BOTTOM) / 2, s]);
  } else {
    const s = Math.min(1, 900 / h, 880 / w);
    place(el, [1420, 540, s]);
  }
}
for (const sel of new Set(ORDER.map((k) => SCENES[k].visual))) placeVisual(sel);

// ─── Helpers ─────────────────────────────────────────────────────────────
const SHOWN = { immediateRender: true };
const GROW = PORTRAIT ? 'scaleY' : 'scaleX';
const ALONG = PORTRAIT ? 'top' : 'left';
const pop = (sel, t, from = 0.86) => tl.fromTo(sel, { autoAlpha: 0, scale: from }, { autoAlpha: 1, scale: 1, duration: 0.55, ease: 'back.out(1.6)', ...SHOWN }, t);
const light = (sel, t) => tl.fromTo(sel, { opacity: 0.16 }, { opacity: 1, duration: 0.5, ease: 'power1.out', ...SHOWN }, t);
const fade = (sel, t) => tl.fromTo(sel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ...SHOWN }, t);

// The box and the halves move between SPOTS, as offsets from where they sit.
const off = (home, spot) => ({ x: spot[0] - home[0], y: spot[1] - home[1] });
const half = (id, n, spot, t, dur = 0.9, extra = {}) => tl.to(`#${id}-h${n}`, { ...off(SPOTS.key, spot), duration: dur, ease: 'power3.inOut', ...extra }, t);
const box = (id, spot, t, dur = 0.9, extra = {}) => tl.to(`#${id}-box`, { ...off(SPOTS.box, spot), duration: dur, ease: 'power3.inOut', ...extra }, t);
/** A half tries the box on its own: in, the box shakes, a red ✕, and back. */
function tryAlone(id, n, from, t) {
  const side = n === 1 ? -70 : 70;
  half(id, n, [SPOTS.box[0] + side, SPOTS.box[1] + 10], t, 0.8);
  tl.to(`#${id}-box`, { x: 8, duration: 0.05, yoyo: true, repeat: 7, ease: 'sine.inOut' }, t + 0.85);
  tl.set(`#${id}-box`, { x: 0 }, t + 1.3);
  cue(t + 0.85, 'error');
  tl.fromTo(`#${id}-x`, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'back.out(2)', ...SHOWN }, t + 0.9);
  tl.to(`#${id}-x`, { autoAlpha: 0, duration: 0.3 }, t + 2.2);
  half(id, n, from, t + 2.1, 0.8);
}
/** The box and both halves come to the phone; the halves become one key, it goes in, and the box opens. */
function meetOnPhone(id, t) {
  pop(`#${id}-ph`, t, 0.92);
  cue(t, 'whoosh-soft');
  half(id, 1, SPOTS.phoneKey, t + 0.7, 1.0);
  half(id, 2, SPOTS.phoneKey, t + 0.95, 1.0);
  tl.to(`#${id} .ky-half-t`, { autoAlpha: 0, duration: 0.3 }, t + 0.7);
  box(id, SPOTS.phoneBox, t + 0.8, 1.0, { scale: 0.6 });
  cue(t + 1.9, 'pop');
  tl.fromTo([`#${id}-h1 svg`, `#${id}-h2 svg`], { scale: 1 }, { scale: 1.12, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut', ...SHOWN }, t + 1.95);
  // In it goes, and the box opens.
  const k = t + 2.7;
  half(id, 1, [SPOTS.phoneBox[0] - 20, SPOTS.phoneBox[1]], k, 0.6, { scale: 0.45, autoAlpha: 0 });
  half(id, 2, [SPOTS.phoneBox[0] - 20, SPOTS.phoneBox[1]], k, 0.6, { scale: 0.45, autoAlpha: 0 });
  tl.to(`#${id}-lock`, { autoAlpha: 0, duration: 0.2 }, k + 0.6);
  tl.to(`#${id}-open`, { autoAlpha: 1, duration: 0.2 }, k + 0.6);
  tl.to(`#${id}-box`, { backgroundColor: '#15803D', duration: 0.4 }, k + 0.6);
  cue(k + 0.65, 'success');
  fadeIn(`#${id}-ok`, k + 1.0, { from: 8 });
  return k + 1.0;
}

// ─── What each picture does ──────────────────────────────────────────────
// Each starts at t, when the question comes in, and returns when the answer
// comes in (how) and when it is done (end).
const PLAY = {
  locker(t) {
    const how = t + 2.6;
    fade('#dg-lock', t + 0.5);
    tl.fromTo('#lk-line', { [GROW]: 0 }, { [GROW]: 1, duration: 0.9, ease: 'power2.inOut', ...SHOWN }, t + 0.9);
    light('#lk-s1', how + 0.3);
    tl.fromTo('#lk-doc', { borderColor: '#E8ECF4' }, { borderColor: '#D4807B', duration: 0.4, ...IR }, how + 0.3);
    cue(how + 0.35, 'pop-soft');
    light('#lk-s2', how + 1.5);
    pop('#lk-padlock', how + 1.8, 0.4);
    cue(how + 1.85, 'ding');
    const go = how + 2.8;
    tl.fromTo('#lk-packet', { [ALONG]: '0%', autoAlpha: 0 }, { [ALONG]: '0%', autoAlpha: 1, duration: 0.3, ...SHOWN }, go);
    tl.to('#lk-packet', { [ALONG]: '100%', duration: 1.8, ease: 'power1.inOut' }, go + 0.3);
    tl.to('#lk-packet', { autoAlpha: 0, duration: 0.3 }, go + 2.1);
    cue(go + 0.3, 'send');
    light('#lk-server', go + 2.0);
    tl.fromTo('#lk-bytes code', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, stagger: 0.08, ...SHOWN }, go + 2.1);
    cue(go + 2.2, 'process', { dur: 0.6 });
    return { how, end: go + 6.4 };
  },
  make(t) {
    const how = t + 2.6;
    fade('#dg-make', t + 0.5);
    const rows = [['#km-you', t + 0.9], ['#km-maa', how + 0.8], ['#km-papa', how + 1.6], ['#km-us', how + 3.0]];
    for (const [sel, at] of rows) { light(sel, at); cue(at, 'pop-soft'); }
    light('#km-foot', how + 4.6);
    return { how, end: how + 8.2 };
  },
  halves(t) {
    const how = t + 2.6;
    // The box, AskLocker's; then the key, which cracks in two.
    fade('#dg-halves', t + 0.3);
    pop('#dg-halves-box', t + 0.6, 0.8);
    cue(t + 0.65, 'pop-soft');
    pop(['#dg-halves-h1', '#dg-halves-h2'], how + 0.2, 0.7);
    cue(how + 0.25, 'pop');
    tl.to('#dg-halves-h1', { x: -26, rotation: -6, duration: 0.3, ease: 'power2.out' }, how + 1.1);
    tl.to('#dg-halves-h2', { x: 26, rotation: 6, duration: 0.3, ease: 'power2.out' }, how + 1.1);
    cue(how + 1.1, 'tick');
    // One half to the account you sign in with, the other to AskLocker.
    fade(['#dg-halves-a', '#dg-halves-b'], how + 1.6);
    half('dg-halves', 1, SPOTS.a, how + 2.2, 1.0, { rotation: 0 });
    half('dg-halves', 2, SPOTS.b, how + 2.5, 1.0, { rotation: 0 });
    cue(how + 2.3, 'whoosh-soft');
    return { how, end: how + 8.4 };
  },
  alone(t) {
    const how = t + 2.6;
    tryAlone('dg-halves', 2, SPOTS.b, how + 0.4);
    tryAlone('dg-halves', 1, SPOTS.a, how + 3.6);
    return { how, end: how + 7.6 };
  },
  meet(t) {
    const how = t + 2.6;
    const ok = meetOnPhone('dg-halves', how + 0.3);
    return { how, end: ok + 4.6 };
  },
  newphone(t) {
    const how = t + 2.6;
    // Everything as it was left: the box with AskLocker, each half in its place; the old phone, gone.
    tl.set('#dg-new-h1', off(SPOTS.key, SPOTS.a), t);
    tl.set('#dg-new-h2', off(SPOTS.key, SPOTS.b), t);
    fade('#dg-new', t + 0.4);
    tl.fromTo('#dg-new-old i', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'back.out(2)', ...SHOWN }, t + 1.4);
    cue(t + 1.45, 'error');
    tl.to('#dg-new-old', { autoAlpha: 0, x: -220, duration: 0.6, ease: 'power2.in' }, how + 0.2);
    const ok = meetOnPhone('dg-new', how + 0.9);
    // What it opens: every vault, back.
    tl.to(['#dg-new-box', '#dg-new-ok'], { autoAlpha: 0, duration: 0.35 }, ok + 1.4);
    tl.fromTo('#dg-new-vaults span', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.25, ...SHOWN }, ok + 1.7);
    cue(ok + 1.75, 'ding');
    return { how, end: ok + 5.2 };
  },
  family(t) {
    const how = t + 2.6;
    fade('#dg-invite', t + 0.5);
    light('#ki-you', how + 0.3);
    cue(how + 0.35, 'pop-soft');
    tl.fromTo('#ki-a1 i', { [GROW]: 0 }, { [GROW]: 1, duration: 0.6, ease: 'power2.inOut', ...SHOWN }, how + 1.2);
    tl.fromTo('#ki-a1 span', { opacity: 0 }, { opacity: 1, duration: 0.4, ...SHOWN }, how + 1.4);
    light('#ki-us', how + 1.9);
    cue(how + 1.95, 'pop-soft');
    tl.fromTo('#ki-a2 i', { [GROW]: 0 }, { [GROW]: 1, duration: 0.6, ease: 'power2.inOut', ...SHOWN }, how + 2.9);
    tl.fromTo('#ki-a2 span', { opacity: 0 }, { opacity: 1, duration: 0.4, ...SHOWN }, how + 3.1);
    light('#ki-maa', how + 3.6);
    cue(how + 3.65, 'success');
    light('#ki-foot', how + 4.8);
    return { how, end: how + 9.0 };
  },
  asking(t) {
    const how = t + 2.6;
    fade('#dg-flow', t + 0.5);
    light('#lf-phone', how + 0.3);
    cue(how + 0.35, 'pop-soft');
    tl.fromTo('#lf-a1 i', { [GROW]: 0 }, { [GROW]: 1, duration: 0.6, ease: 'power2.inOut', ...SHOWN }, how + 1.2);
    tl.fromTo('#lf-a1 span', { opacity: 0 }, { opacity: 1, duration: 0.4, ...SHOWN }, how + 1.4);
    light('#lf-server', how + 1.9);
    cue(how + 1.95, 'pop-soft');
    tl.fromTo('#lf-a2 i', { [GROW]: 0 }, { [GROW]: 1, duration: 0.6, ease: 'power2.inOut', ...SHOWN }, how + 2.8);
    tl.fromTo('#lf-a2 span', { opacity: 0 }, { opacity: 1, duration: 0.4, ...SHOWN }, how + 3.0);
    light('#lf-ai', how + 3.5);
    cue(how + 3.55, 'pop');
    light('#lf-foot', how + 4.6);
    return { how, end: how + 9.6 };
  },
  sees(t) {
    const how = t + 2.6;
    fade('#dg-sees', t + 0.5);
    const rows = $$('#dg-sees .lk-sees-row');
    rows.forEach((row, i) => { light(row, how + 0.3 + i * 0.7); cue(how + 0.3 + i * 0.7, 'pop-soft'); });
    const f = how + 0.3 + rows.length * 0.7 + 0.3;
    light('#ls-foot', f);
    return { how, end: f + 4.8 };
  },
};

// ─── The film ────────────────────────────────────────────────────────────
const S = {};
// The score (audio/score.py): the privacy film's music for the film; a reel
// scores as a feature short.
cue(0, 'section', FULL ? { name: 'privacy' } : { name: 'feature', look: 'family' });
let t = 0.15;
if (FULL) t = coldOpen();
else if (HOOK) {
  // The question as people ask it, then the answer.
  tl.set('#t-hook', { autoAlpha: 1 }, 0.2);
  tl.fromTo('#t-hook .big .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.8, ease: 'power4.out', stagger: 0.05, ...IR }, 0.25);
  tl.fromTo('#t-hook .big-em .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.8, ease: 'power4.out', stagger: 0.06, ...IR }, 0.85);
  cue(0.9, 'pop-soft');
  hide('#t-hook', 2.9);
  t = 3.4;
}

/** The cold open (three papers, at night, and what happens before they leave the phone), the title and the daylight: returns when the first question comes in. */
function coldOpen() {
tl.to('#fade', { autoAlpha: 0, duration: 1.0, ease: 'power1.inOut' }, 0);
tl.set('#t-open', { autoAlpha: 1 }, 0.3);
for (const [line, doc, a] of [['#pv-l1', '#pv-d1', 0.5], ['#pv-l2', '#pv-d2', 1.9], ['#pv-l3', '#pv-d3', 3.3]]) {
  tl.fromTo(`${line} .wi`, { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power4.out', stagger: 0.05, ...IR }, a);
  tl.fromTo(doc, { autoAlpha: 0, y: 80 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', ...IR }, a + 0.1);
  cue(a + 0.1, 'whoosh-soft');
}
tl.to('#pv-docs .pv-doc', { y: -12, duration: 3, ease: 'sine.inOut', stagger: 0.3 }, 4.2);
hide('#t-open', 5.6);
tl.to('#pv-docs .pv-doc', { autoAlpha: 0, y: -60, duration: 0.6, stagger: 0.08, ease: 'power2.in' }, 5.6);
tl.set('#t-before', { autoAlpha: 1 }, 6.2);
tl.fromTo('#t-before .big .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power4.out', stagger: 0.05, ...IR }, 6.3);
tl.fromTo('#t-before .big-em .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power4.out', stagger: 0.06, ...IR }, 7.1);
cue(7.2, 'pop-soft');
hide('#t-before', 9.6);

// Daylight, and the title.
const r = 10.1;
cue(r, 'section', { name: 'title' });
tl.to('#bg-day', { autoAlpha: 1, duration: 0.01 }, r);
tl.fromTo('#bg-day', { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)', duration: 1.3, ease: 'power3.inOut', ...IR }, r);
tl.to('#vignette', { autoAlpha: 0, duration: 1.0 }, r + 0.3);
cue(r, 'whoosh');
tl.set('#lk-title', { autoAlpha: 1 }, r + 0.5);
tl.fromTo('#logo', { scale: 0.4, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 1.0, ease: 'back.out(1.7)', ...IR }, r + 0.6);
cue(r + 0.7, 'pop');
bubblePop('#logo', r + 1.2);
tl.fromTo('#wordmark', { clipPath: 'inset(0% 100% 0% 0%)', y: 12 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 0.8, ...IR }, r + 1.1);
fadeIn('#tagline', r + 1.8, { from: 16, duration: 0.7 });
hide('#lk-title', r + 4.8);
S.title = r;
cue(r + 5.3, 'section', { name: 'day' });
return r + 5.3;
}

for (const k of ORDER) {
  const sc = SCENES[k];
  S[k] = t;
  cue(t, 'section', { name: k });
  // The music lifts when the phone is lost and found.
  if (k === 'newphone') cue(t, 'section', { name: 'vault' });
  showWhy(`t-${k}`, t);
  const p = PLAY[k](t);
  showHow(`t-${k}`, p.how);
  if (!FULL && k === ORDER[0]) cue(p.how, 'section', { name: 'how' });
  const e = p.end;
  hide(`#t-${k}`, e - 0.5);
  // A picture shared by the next scene stays.
  const next = ORDER[ORDER.indexOf(k) + 1];
  if (!(next && SCENES[next].visual === sc.visual)) tl.to(sc.visual, { autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, e - 0.5);
  t = e + 0.4;
}

// Your papers. Your key.
if (FULL) {
  const c = t;
  S.close = c;
  cue(c, 'section', { name: 'close' });
  tl.set('#t-close', { autoAlpha: 1 }, c);
  tl.fromTo('#t-close .big .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power4.out', stagger: 0.06, ...IR }, c + 0.1);
  tl.fromTo('#t-close .big-em .wi', { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power4.out', stagger: 0.06, ...IR }, c + 0.9);
  cue(c + 1.0, 'pop-soft');
  fadeIn('#lk-close-sub', c + 1.9, { from: 14, duration: 0.6 });
  hide('#t-close', c + 7.0);
  t = c + 7.5;
}

// The end card.
const t0 = t;
cue(t0, 'section', { name: 'end' });
cue(t0, 'whoosh');
tl.set('#endcard', { autoAlpha: 1 }, t0);
tl.fromTo('#end-logo', { scale: 0.4, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 1.0, ease: 'back.out(1.7)', ...IR }, t0 + 0.05);
cue(t0 + 0.1, 'pop');
bubblePop('#end-logo', t0 + 0.6);
tl.fromTo('#end-word', { clipPath: 'inset(0% 100% 0% 0%)', y: 12 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 0.8, ...IR }, t0 + 0.55);
fadeIn('#end-tag', t0 + 1.15, { from: 16, duration: 0.7 });
tl.fromTo('#end-cta', { autoAlpha: 0, scale: 0.9, y: 16 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.7, ease: 'back.out(1.6)', ...IR }, t0 + 1.75);
cue(t0 + 1.8, 'pop-soft');
fadeIn('#end-note', t0 + 2.15, { from: 10, duration: 0.6 });
fadeIn('#end-url', t0 + 2.35, { from: 8 });
S.end = t0;
// The cover: the film's, the box and the two halves, each in its place; a
// reel's, its answer with its picture.
const [coverScene, coverAt] = FULL ? ['halves', 10.5] : REELS[REEL].cover;
S.hero = S[coverScene] + coverAt;
S.total = t0 + 5.0;

finish(S);
