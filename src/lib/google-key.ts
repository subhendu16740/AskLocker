// The phone app's stand-in: keeping a person's key in their Google account
// is the web app's for now (google-key.web.ts), like every part of locked
// vaults (docs/end-to-end-encryption.md).

import { GoogleKeyError } from './google-key-drive';

export function googleKeyAvailable(): boolean {
  return false;
}

export function warmGoogleKey(): void {}

export function holdGoogleKeyToken(_email: string, _token: string, _expiresIn: number): void {}

export function forgetGoogleKeyToken(): void {}

export async function googleKeyToken(_email: string): Promise<string> {
  throw new GoogleKeyError('not_set_up', 'Use the web app for this for now.');
}
