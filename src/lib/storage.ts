// Tiny key-value store for per-device caches (preferences, drafts).
//
// Web uses localStorage; native uses AsyncStorage, required conditionally
// for the same reason as in supabase.ts — importing it unconditionally
// breaks the web build with "window is not defined".
//
// Every call swallows errors: a private window, blocked storage or a
// missing module must never take a screen down. Callers treat a null read
// as "no cached value".

import { Platform } from 'react-native';

let nativeStorage: {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
} | undefined;

if (Platform.OS !== 'web') {
  nativeStorage = require('@react-native-async-storage/async-storage').default;
}

export async function storageGet(key: string): Promise<string | null> {
  try {
    if (nativeStorage) return await nativeStorage.getItem(key);
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage.getItem(key);
  } catch {
    // fall through
  }
  return null;
}

export async function storageSet(key: string, value: string): Promise<void> {
  try {
    if (nativeStorage) return await nativeStorage.setItem(key, value);
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

export async function storageRemove(key: string): Promise<void> {
  try {
    if (nativeStorage) return await nativeStorage.removeItem(key);
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

// What this device keeps for one account, keyed by its id so two people on
// one device never read each other's. Every per-account key is named here,
// so deleting an account (forgetAccount) removes all of them — "nothing
// kept" includes the device.
export const accountKey = {
  family: (userId: string) => `fv:family:${userId}`, // the vault last chosen
  modeVaults: (userId: string) => `fv:mode-vaults:${userId}`, // the vault last open in Family and in Business mode
  prefs: (userId: string) => `fv:prefs:${userId}`,   // voice, languages, notifications
  askIn: (userId: string) => `fv:ask-in:${userId}`,  // where Ask searches: all vaults, or one (046)
  appLock: (userId: string) => `fv:app-lock:${userId}`, // fingerprint sign-in on this device: its passkey at Supabase (app-lock.tsx)
  lockOffer: (userId: string) => `fv:lock-offer:${userId}`, // "Not now" to Home's offer of fingerprint sign-in (lock-offer.tsx)
  useFor: (userId: string) => `fv:use-for:${userId}`, // what they said they use AskLocker for, or "skipped" (051, use-for-offer.tsx)
  uses: (userId: string) => `fv:uses:${userId}`, // Family or Business first, and the other too: the account's copy, until it is saved there (family-context.tsx)
  setupLater: (userId: string) => `fv:setup-later:${userId}`, // "Later" to Home's "Set up your family/business" (use-for-offer.tsx)
  agreement: (userId: string) => `fv:agreement:${userId}`, // the version they agreed to, and whether the database has it yet (062, agreement-screen.tsx)
  keysOnSignOut: (userId: string) => `fv:keys-on-sign-out:${userId}`, // 'forget': a shared computer, the encryption keys go at sign-out (vault-keys.web.ts)
  keyTrust: (userId: string) => `fv:key-trust:${userId}`, // the key IDs this device trusts for each person in their locked vaults (vault-lock.web.ts)
  keySeen: (userId: string) => `fv:key-seen:${userId}`, // the newest vault key version and record seen here, so an older one is refused (vault-lock.web.ts)
  launchLater: (userId: string) => `fv:launch-later:${userId}`, // "Not now" to Home's launch offer (079, launch-offer-card.tsx)
  googleKeyLater: (userId: string) => `fv:google-key-later:${userId}`, // "Later" to Home's offer to keep the vault key in their Google account, and when (078, locked-vault-notices.tsx)
};

// What this device keeps for every account on it at once.
export const deviceKey = {
  // The accounts with fingerprint sign-in on this device: the login screen
  // offers "Sign in with fingerprint" while there is one (app-lock.tsx).
  passkeysHere: 'fv:passkeys-here',
  // '1' once this device has made an AskLocker documents key (a passkey that
  // unlocks encryption keys, vault-keys.web.ts): picked by mistake at
  // fingerprint sign-in it is unknown to Supabase, which must not then stop
  // the button for everyone (app-lock.tsx).
  documentsKeyHere: 'fv:documents-key-here',
  // Usage counts (analytics.ts): this device's random id, never an account's,
  // and the Settings › Privacy switch, '1' when turned off.
  analyticsId: 'fv:analytics-id',
  analyticsOff: 'fv:analytics-off',
  // The agreement (062) ticked on this device before signing in: its version,
  // when, and whether the next account to sign in still has it to record
  // (agreement-device.ts). The login screen asks for it first.
  agreement: 'fv:agreement',
};

/** The accounts with fingerprint sign-in on this device. */
export async function passkeysHere(): Promise<string[]> {
  try {
    const list = JSON.parse((await storageGet(deviceKey.passkeysHere)) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Adds or takes away one account; with none left, the key goes. */
export async function setPasskeyHere(userId: string, here: boolean): Promise<void> {
  const others = (await passkeysHere()).filter((id) => id !== userId);
  const list = here ? [...others, userId] : others;
  if (list.length) await storageSet(deviceKey.passkeysHere, JSON.stringify(list));
  else await storageRemove(deviceKey.passkeysHere);
}

export async function forgetAccount(userId: string): Promise<void> {
  await Promise.all([
    ...Object.values(accountKey).map((key) => storageRemove(key(userId))),
    setPasskeyHere(userId, false),
  ]);
}
