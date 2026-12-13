// The key explainer's pictures (src/keys.js): who has a vault's key, and how
// a person's own key is kept since 078 (docs/end-to-end-encryption.md, "A
// person's keys"): sealed in a box AskLocker keeps, with a key in two halves,
// one in a private corner of the account the person signs in with, the other
// kept by AskLocker. Neither half opens anything alone; the person's phone
// brings the box and both halves together, and opens it there. The pictures
// name no company: "the account you sign in with".
import { icon } from './parts.js';
import { STORY } from './family-screens.js';

const NAVY = '#2A3D66';
const CORAL = '#D4807B';
const GREEN = '#16A34A';
const RED = '#DC2626';

// ─── 02 Who has the key ──────────────────────────────────────────────────

/** Your phone makes the vault's key; each person in the vault gets a copy only their phone opens; AskLocker gets none. */
export function makeDiagram() {
  const row = (id, kind, ic, title, line) => `<div class="pv-who ${kind}" id="${id}">
      <span class="pv-who-ic">${icon(ic, 26, kind === 'no' ? RED : NAVY, 2.2)}</span>
      <div class="pv-who-t"><b>${title}</b><span>${line}</span></div>
      <span class="pv-who-mark">${icon(kind === 'no' ? 'x' : 'key', 22, kind === 'no' ? RED : GREEN, 2.6)}</span>
    </div>`;
  return `<div class="pv-dg pv-card" id="dg-make">
      <div class="pv-card-h">${icon('key', 20, CORAL, 2.4)}<span>Who has your vault's key</span></div>
      ${row('km-you', 'yes', 'smartphone', 'Your phone', 'Makes the key')}
      ${row('km-maa', 'yes', 'smartphone', "Maa's phone", 'Her own copy, that only her phone opens')}
      ${row('km-papa', 'yes', 'smartphone', "Papa's phone", 'His own copy, that only his phone opens')}
      ${row('km-us', 'no', 'server', 'AskLocker', 'Never gets a copy')}
      <div class="pv-card-foot" id="km-foot">${icon('lock', 18, NAVY, 2.4)}<span>Your papers open with this key. <b>We don't have it.</b></span></div>
    </div>`;
}

// ─── 03-06 Your own key: a box, and a key in two halves ─────────────────

/** A key drawn in one piece and cut down the middle: each half is the whole
 * drawing, clipped, so two halves in the same place make one key. */
function half(id, which, color) {
  const clip = which === 1 ? 'M0 0 H100 L92 20 L104 40 L92 60 L100 80 H0 Z' : 'M100 0 H200 V80 H100 L92 60 L104 40 L92 20 Z';
  return `<div class="ky-half ky-h${which}" id="${id}">
      <svg viewBox="0 0 200 80" width="240" height="96"><defs><clipPath id="${id}-c"><path d="${clip}"/></clipPath></defs>
        <g clip-path="url(#${id}-c)" fill="${color}">
          <path d="M40 8a32 32 0 1 0 0.01 0Z M40 24a16 16 0 1 1 -0.01 0Z" fill-rule="evenodd"/>
          <rect x="68" y="33" width="124" height="14" rx="4"/><rect x="150" y="44" width="12" height="22" rx="3"/><rect x="174" y="44" width="14" height="30" rx="3"/>
        </g></svg>
      <span class="ky-half-t">Half ${which}</span></div>`;
}

/** The box, the two places that keep a half, and a phone; for a new phone, the old one too. */
export function halvesDiagram(id, { phone = 'Your phone', lost = false } = {}) {
  const card = (k, ic, title, line, badge = '') => `<div class="ky-card ky-${k}" id="${id}-${k}">
      <span class="ky-card-ic">${icon(ic, 30, NAVY, 2.2)}${badge}</span><div><b>${title}</b><span>${line}</span></div></div>`;
  const lockBadge = `<span class="ky-badge">${icon('lock', 14, '#fff', 3)}</span>`;
  return `<div class="pv-dg ky-halves" id="${id}">
      ${card('a', 'user', 'The account you sign in with', 'A private corner only you can reach', lockBadge)}
      ${card('b', 'server', 'AskLocker', 'Keeps the box, and the other half')}
      <div class="ky-box" id="${id}-box">
        <span class="ky-box-lock" id="${id}-lock">${icon('lock', 54, '#fff', 2.4)}</span>
        <span class="ky-box-lock open" id="${id}-open">${icon('unlock', 54, '#fff', 2.4)}</span>
        <b>Your key box</b><span>Your own key, locked inside</span>
        <i class="ky-no" id="${id}-x">${icon('x', 30, '#fff', 3.4)}</i>
      </div>
      <div class="ky-phone" id="${id}-ph">
        <div class="ky-phone-h">${icon('smartphone', 22, CORAL, 2.4)}<span>${phone}</span></div>
        <div class="ky-phone-ok" id="${id}-ok">${icon('check-circle', 26, GREEN, 2.6)}<span>Opened here, and nowhere else</span></div>
        ${lost ? `<div class="ky-vaults" id="${id}-vaults"><span>${icon('check', 18, GREEN, 3)}${STORY.familyName}</span><span>${icon('check', 18, GREEN, 3)}Personal vault</span></div>` : ''}
      </div>
      ${lost ? `<div class="ky-old" id="${id}-old">${icon('smartphone', 40, '#9CA3AF', 2)}<b>Your old phone</b><span>Lost</span><i>${icon('x', 22, '#fff', 3.4)}</i></div>` : ''}
      ${half(`${id}-h1`, 1, NAVY)}${half(`${id}-h2`, 2, CORAL)}
    </div>`;
}

/** Where each part sits, in the diagram's own pixels (900 by 900): the
 * centres the film moves the box and the halves between. */
export const SPOTS = {
  key: [450, 590], a: [200, 206], b: [700, 206], box: [450, 410],
  phoneKey: [300, 800], phoneBox: [610, 790],
};

// ─── 07 Adding family ────────────────────────────────────────────────────

/** Your phone locks a copy of the vault's key for Maa; it waits; she says yes, and it opens on her phone. */
export function inviteDiagram() {
  const node = (id, ic, t, s, cls = '') => `<div class="lk-node ${cls}" id="${id}"><span class="lk-node-ic">${icon(ic, 26, NAVY, 2.2)}</span><b>${t}</b><span>${s}</span></div>`;
  const arrow = (id, t) => `<div class="lk-arrow" id="${id}"><i></i><span>${t}</span></div>`;
  return `<div class="pv-dg lk-flow ky-invite" id="dg-invite">
      <div class="lk-flow-h">${icon('user-plus', 18, CORAL, 2.6)}<span>You invite Maa to ${STORY.familyName}</span></div>
      <div class="lk-flow-row">
        ${node('ki-you', 'smartphone', 'Your phone', "Makes Maa a copy of the vault's key, locked for her phone")}
        ${arrow('ki-a1', 'With the invitation')}
        ${node('ki-us', 'server', 'AskLocker', 'Holds the locked copy. Cannot open it.')}
        ${arrow('ki-a2', 'When she taps Accept')}
        ${node('ki-maa', 'smartphone', "Maa's phone", "Opens it. She's in.", 'yes')}
      </div>
      <div class="lk-flow-foot" id="ki-foot">${icon('key', 18, NAVY, 2.4)}<span>Each copy opens only on its own phone. <b>AskLocker can't open any of them.</b></span></div>
    </div>`;
}
