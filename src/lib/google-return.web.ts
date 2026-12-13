// Signing in with Google and setting up the vault key in the same step (078;
// docs/end-to-end-encryption.md, "A person's keys"). Test builds only.
//
// The login's Google button sends the whole page to Google, asking for two
// things at once: who the person is (an ID token, as Google's own button
// gives) and leave for this page to keep one small file in the hidden app
// folder of their Google Drive (an access token for drive.appdata). Google
// asks the person once, at sign-up; after that it answers straight away, so
// a new device comes back signed in with its key, with nothing to tap.
//
// Both tokens come back after the `#` of /keys, which a browser never sends
// to any server: not to Cloudflare, not to Supabase. The ID token goes to
// Supabase to sign in (signInWithIdToken, as Google's own button does); the
// access token stays in this page's memory (google-key.web.ts) and is never
// stored or sent to AskLocker. No lasting permission is asked for: an hour,
// in the page, and gone.
//
// Not the redirect sign-in through Supabase with an extra scope: Supabase's
// server would then hold the Drive permission, and with it both parts of the
// key. So this page talks to Google itself.

import { googleButtonAvailable, googleClientId } from './google-button';
import { DRIVE_APPDATA_SCOPE } from './google-key-drive';
import { isProduction } from './environment';
import { noteSignInStarted } from './app-lock-device';

/** Where Google sends the page back. Each site's address must be in the client's Authorized redirect URIs. */
export const RETURN_PATH = '/keys';
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const STARTED = 'fv:googleReturn';
/** A return later than this is not this tab's sign-in. */
const FRESH_MS = 15 * 60_000;

export interface GoogleReturn {
  idToken: string | null;
  accessToken: string | null;
  expiresIn: number;
  /** The scopes Google gave, as it lists them. */
  scope: string;
  state: string | null;
  error: string | null;
}

/** Whether the login's Google button signs in and sets up the key in one step here. */
export function keysAtSignInAvailable(): boolean {
  return !isProduction && googleButtonAvailable() && typeof window !== 'undefined' && !!window.crypto?.subtle;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sends the page to Google. Google puts the SHA-256 of a fresh one-time
 * value into the ID token, and Supabase checks it against the raw value kept
 * in this tab, so a token cannot be replayed; `state` ties the return to
 * this tab's own start.
 */
export async function startGoogleSignInWithKeys(): Promise<void> {
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashed = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))));
  const state = hex(crypto.getRandomValues(new Uint8Array(16)));
  window.sessionStorage.setItem(STARTED, JSON.stringify({ state, nonce: raw, at: Date.now() }));
  // The page that comes back signed in has just signed in: the lock (app-lock.tsx) leaves it open.
  noteSignInStarted();
  const params = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: `${window.location.origin}${RETURN_PATH}`,
    response_type: 'id_token token',
    scope: `openid email profile ${DRIVE_APPDATA_SCOPE}`,
    include_granted_scopes: 'true',
    nonce: hashed,
    state,
  });
  window.location.assign(`${AUTHORIZE}?${params}`);
}

let captured: GoogleReturn | null = null;

/**
 * Takes Google's answer out of the address before anything else reads it.
 * Called once, as the Supabase client is made (supabase.ts), so supabase-js
 * never mistakes Google's tokens for its own, and the address bar, history
 * and anything that reports the page's address never hold them.
 */
export function captureGoogleReturn(): void {
  if (typeof window === 'undefined' || window.location.pathname !== RETURN_PATH) return;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return;
  const p = new URLSearchParams(hash);
  if (!p.has('id_token') && !p.has('access_token') && !p.has('error')) return;
  captured = {
    idToken: p.get('id_token'),
    accessToken: p.get('access_token'),
    expiresIn: Number(p.get('expires_in')) || 3600,
    scope: p.get('scope') ?? '',
    state: p.get('state'),
    error: p.get('error'),
  };
  window.history.replaceState(window.history.state, '', RETURN_PATH);
}

/**
 * Google's answer, once, with the one-time value this tab started with —
 * or null when there is none, or it is not this tab's (a different state,
 * or too old). Asking forgets both.
 */
export function takeGoogleReturn(): { answer: GoogleReturn; nonce: string } | null {
  const answer = captured;
  captured = null;
  let started: { state?: string; nonce?: string; at?: number } | null = null;
  try {
    started = JSON.parse(window.sessionStorage.getItem(STARTED) ?? 'null');
    window.sessionStorage.removeItem(STARTED);
  } catch {
    started = null;
  }
  if (!answer || !started?.state || !started.nonce) return null;
  if (answer.state !== started.state || Date.now() - Number(started.at) > FRESH_MS) return null;
  return { answer, nonce: started.nonce };
}

/** Whether Google gave the Drive permission along with the sign-in. */
export function driveGranted(answer: GoogleReturn): boolean {
  return !!answer.accessToken && answer.scope.split(/\s+/).includes(DRIVE_APPDATA_SCOPE);
}
