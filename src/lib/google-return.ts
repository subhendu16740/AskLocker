// The phone app's stand-in: signing in and setting up the vault key in one
// step is the web app's (google-return.web.ts), like every part of locked
// vaults for now.

export const RETURN_PATH = '/keys';

export interface GoogleReturn {
  idToken: string | null;
  accessToken: string | null;
  expiresIn: number;
  scope: string;
  state: string | null;
  error: string | null;
}

export function keysAtSignInAvailable(): boolean {
  return false;
}

export async function startGoogleSignInWithKeys(): Promise<void> {}

export function captureGoogleReturn(): void {}

export function takeGoogleReturn(): { answer: GoogleReturn; nonce: string } | null {
  return null;
}

export function driveGranted(_answer: GoogleReturn): boolean {
  return false;
}
