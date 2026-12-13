// Asking Google, in the browser, for the part of a person's key kept in
// their own Google account (078; google-key-drive.ts says what it is).
//
// Google Identity Services' token client gives this page a permission for an
// hour, for Drive's hidden app folder and nothing else (drive.appdata, one
// of Google's non-sensitive scopes). It opens Google's own small window, so
// it must be started by a tap: browsers block a window nobody asked for. The
// first time, Google asks the person to allow it; after that the window
// closes by itself. The permission stays in this page's memory and is never
// stored or sent to AskLocker's servers.
//
// It uses the sign-in client (EXPO_PUBLIC_GOOGLE_CLIENT_ID), on the addresses
// Google was told (EXPO_PUBLIC_GOOGLE_WEB_ORIGINS), as Google's own sign-in
// button does. That client's Google Cloud project needs the Google Drive API
// enabled, and drive.appdata among the scopes on its consent screen.

import { googleButtonAvailable, googleClientId } from './google-button';
import { DRIVE_APPDATA_SCOPE, GoogleKeyError } from './google-key-drive';

const SCRIPT = 'https://accounts.google.com/gsi/client';

/** Whether this page can keep a person's key in their Google account. */
export function googleKeyAvailable(): boolean {
  return googleButtonAvailable();
}

let gis: Promise<any> | null = null;
function loadGis(): Promise<any> {
  if (!gis) {
    gis = new Promise((resolve, reject) => {
      const g = (window as any).google;
      if (g?.accounts?.oauth2) return resolve(g);
      const s = document.createElement('script');
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => ((window as any).google?.accounts?.oauth2 ? resolve((window as any).google) : reject(new Error('no oauth2')));
      s.onerror = () => reject(new Error('unreachable'));
      document.head.appendChild(s);
    });
    gis.catch(() => { gis = null; });
  }
  return gis;
}

/**
 * Loads Google's script ahead of the tap, so the tap itself can open
 * Google's window at once (a window opened late is blocked).
 */
export function warmGoogleKey(): void {
  if (googleKeyAvailable()) loadGis().catch(() => undefined);
}

let held: { email: string; token: string; until: number } | null = null;

/**
 * The permission Google gave along with the sign-in (google-return.web.ts),
 * so setting up or bringing back the key needs no window of its own.
 */
export function holdGoogleKeyToken(email: string, token: string, expiresIn: number): void {
  held = { email: email.trim().toLowerCase(), token, until: Date.now() + (Number(expiresIn) || 3000) * 1000 };
}

/** Forgets the permission this page holds (sign-out). */
export function forgetGoogleKeyToken(): void {
  held = null;
}

/**
 * Google's permission for this page to read and write its own hidden folder
 * in the person's Drive, for an hour. Call it first thing in a tap's handler.
 */
export async function googleKeyToken(email: string): Promise<string> {
  if (!googleKeyAvailable()) throw new GoogleKeyError('not_set_up', "Keeping your key in your Google account isn't set up for this address.");
  const who = email.trim().toLowerCase();
  if (held && held.email === who && held.until > Date.now() + 60_000) return held.token;
  let google: any;
  try {
    google = await loadGis();
  } catch {
    throw new GoogleKeyError('unreachable', "Couldn't reach Google. Check your connection and try again.");
  }
  return new Promise<string>((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: googleClientId(),
      scope: DRIVE_APPDATA_SCOPE,
      hint: email,
      prompt: '',
      callback: (r: { access_token?: string; expires_in?: number | string; error?: string }) => {
        if (!r?.access_token || !google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_APPDATA_SCOPE)) {
          reject(new GoogleKeyError('cancelled', "Google didn't give AskLocker that permission. Tap Continue and allow it."));
          return;
        }
        held = { email: who, token: r.access_token, until: Date.now() + (Number(r.expires_in) || 3000) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e: { type?: string }) => {
        reject(e?.type === 'popup_failed_to_open'
          ? new GoogleKeyError('popup_blocked', "Your browser stopped Google's window. Allow pop-ups for AskLocker, then tap Continue again.")
          : new GoogleKeyError('cancelled', "Google's window was closed. Tap Continue to try again."));
      },
    });
    client.requestAccessToken();
  });
}
