// The part of a person's key that is kept in their own Google account (078;
// docs/end-to-end-encryption.md, "A person's keys").
//
// Google Drive gives every app a hidden folder in each person's account
// (the "application data folder", scope drive.appdata: this app's own files
// there and nothing else of their Drive). One small file in it holds 32
// random bytes. With AskLocker's own 32 (account_key_unlocks.server_part)
// they make the key that opens the person's keys on any device they sign in
// to with Google. The browser fetches the file straight from Google with a
// permission Google gives the page for an hour: AskLocker's servers never
// see the file or the permission, so nobody at AskLocker can open the keys,
// and Google, holding only its part, cannot either.
//
// Pure: every call takes the permission and a fetch, so the QA self-test runs
// it against a made-up Drive. The browser's side is google-key.web.ts.

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const PART_FORM = /^[A-Za-z0-9_-]{43}$/;

export type GoogleKeyProblem =
  /** Google's window was closed, or the permission was not given. */
  | 'cancelled'
  /** The browser stopped Google's window from opening. */
  | 'popup_blocked'
  /** Another Google account than the one AskLocker is signed in with. */
  | 'wrong_account'
  /** The hour is up: ask Google again. */
  | 'expired'
  /** Google Drive said no: switched off for this account, or full. */
  | 'drive_refused'
  /** Google could not be reached. */
  | 'unreachable'
  /** This build or address is not set up for it. */
  | 'not_set_up';

export class GoogleKeyError extends Error {
  code: GoogleKeyProblem;
  constructor(code: GoogleKeyProblem, message: string) {
    super(message);
    this.name = 'GoogleKeyError';
    this.code = code;
  }
}

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{
  ok: boolean; status: number; json: () => Promise<any>; text: () => Promise<string>;
}>;

/** One file a project and a person: DEV and PROD may share a Google client, and so a folder. */
export function accountPartFileName(projectRef: string, userId: string): string {
  return `asklocker-key-${projectRef || 'local'}-${userId}.json`;
}

async function call(f: Fetch, token: string, url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  let res: Awaited<ReturnType<Fetch>>;
  try {
    res = await f(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  } catch {
    throw new GoogleKeyError('unreachable', "Couldn't reach Google. Check your connection and try again.");
  }
  if (res.status === 401) throw new GoogleKeyError('expired', 'Google needs you to continue again.');
  if (res.status === 403) {
    let body: unknown = null;
    try {
      body = JSON.parse(await res.text());
    } catch {
      // Google's reason is a nicety: without it, the general words.
    }
    throw new GoogleKeyError('drive_refused', driveRefusalText(body));
  }
  if (!res.ok && res.status !== 404) throw new GoogleKeyError('unreachable', `Google said no (${res.status}). Try again.`);
  return res;
}

/**
 * What a 403 from Drive means, from Google's own reason. Drive answers 403
 * when the Drive API is off in the Google Cloud project that owns the
 * sign-in client (the usual set-up slip: turned on in another project), when
 * the person's storage is full, when the permission lacks the scope, and when
 * an organisation's admin has turned Drive off for its accounts.
 */
export function driveRefusalText(body: unknown): string {
  const error = (body as any)?.error ?? {};
  const reasons = new Set<string>();
  for (const e of Array.isArray(error.errors) ? error.errors : []) if (e?.reason) reasons.add(String(e.reason));
  for (const d of Array.isArray(error.details) ? error.details : []) if (d?.reason) reasons.add(String(d.reason));
  if (error.status) reasons.add(String(error.status));
  const has = (...names: string[]) => names.some((n) => reasons.has(n));
  if (has('accessNotConfigured', 'SERVICE_DISABLED')) {
    const project = /projects?[\/ ](\d+)/.exec(JSON.stringify(error))?.[1];
    return `The Google Drive API isn't turned on for AskLocker's Google project${project ? ` (${project})` : ''}. If you just turned it on, wait a few minutes and try again.`;
  }
  if (has('storageQuotaExceeded', 'quotaExceeded')) {
    return 'Your Google storage is full. Make a little room in Google Drive, then try again.';
  }
  if (has('insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT')) {
    return "Google didn't give AskLocker that permission. Tap Continue and allow it.";
  }
  if (has('domainPolicy', 'appNotAuthorizedToFile')) {
    return 'Your organisation has turned off Google Drive for this app. Ask its admin, or use Other ways.';
  }
  const why = [...reasons].filter((r) => /^[A-Za-z_]{3,40}$/.test(r)).slice(0, 2).join(', ');
  return `Google Drive said no${why ? ` (${why})` : ''}. It may be switched off for this account, or full.`;
}

/** The Google account this permission is for. */
export async function googleAccountEmail(token: string, f: Fetch = fetch as unknown as Fetch): Promise<string> {
  const res = await call(f, token, `${DRIVE}/about?fields=${encodeURIComponent('user(emailAddress)')}`);
  const data = res.ok ? await res.json() : null;
  return String(data?.user?.emailAddress ?? '').trim().toLowerCase();
}

/** Throws unless the permission is for the account AskLocker is signed in with. */
export async function checkGoogleAccount(token: string, email: string, f: Fetch = fetch as unknown as Fetch): Promise<void> {
  const theirs = await googleAccountEmail(token, f);
  if (!theirs || theirs !== email.trim().toLowerCase()) {
    throw new GoogleKeyError('wrong_account', `Choose ${email} in Google's window. That's the account you sign in to AskLocker with.`);
  }
}

export interface AccountPart {
  fileId: string;
  /** 32 random bytes, base64url. */
  part: string;
}

/**
 * This person's parts in their Google account, oldest first. Usually one.
 * Two devices setting up at the same moment can leave two: every device
 * takes the oldest, and opening tries each.
 */
export async function readAccountParts(token: string, name: string, userId: string, f: Fetch = fetch as unknown as Fetch): Promise<AccountPart[]> {
  const query = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${name.replace(/['\\]/g, '')}' and trashed = false`,
    orderBy: 'createdTime',
    fields: 'files(id,name,createdTime)',
    pageSize: '20',
  });
  const list = await call(f, token, `${DRIVE}/files?${query}`);
  const files: { id: string }[] = list.ok ? ((await list.json())?.files ?? []) : [];
  const parts: AccountPart[] = [];
  for (const file of files) {
    const res = await call(f, token, `${DRIVE}/files/${encodeURIComponent(file.id)}?alt=media`);
    if (!res.ok) continue;
    let data: any = null;
    try {
      data = JSON.parse(await res.text());
    } catch {
      continue;
    }
    if (data?.v === 1 && data.user === userId && typeof data.part === 'string' && PART_FORM.test(data.part)) {
      parts.push({ fileId: file.id, part: data.part });
    }
  }
  return parts;
}

/** Saves a new part to the person's Google account. */
export async function createAccountPart(
  token: string, name: string, userId: string, part: string, f: Fetch = fetch as unknown as Fetch,
): Promise<void> {
  if (!PART_FORM.test(part)) throw new Error('A part of the key is 32 bytes.');
  const boundary = `asklocker${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' }),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    JSON.stringify({ v: 1, user: userId, part, createdAt: new Date().toISOString() }),
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const res = await call(f, token, `${UPLOAD}?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
  if (!res.ok) throw new GoogleKeyError('unreachable', "Couldn't save to your Google account. Try again.");
}

/**
 * The part every device of this person uses: the oldest in their Google
 * account, made now from `fresh` when there is none.
 */
export async function ensureAccountPart(
  token: string, name: string, userId: string, fresh: string, f: Fetch = fetch as unknown as Fetch,
): Promise<string> {
  const there = await readAccountParts(token, name, userId, f);
  if (there.length) return there[0].part;
  await createAccountPart(token, name, userId, fresh, f);
  // Read back: another device may have made one a moment earlier.
  const now = await readAccountParts(token, name, userId, f);
  return now[0]?.part ?? fresh;
}

/** Takes this person's parts out of their Google account (new keys, or "stop keeping it there"). */
export async function removeAccountParts(token: string, name: string, userId: string, f: Fetch = fetch as unknown as Fetch): Promise<void> {
  for (const p of await readAccountParts(token, name, userId, f)) {
    await call(f, token, `${DRIVE}/files/${encodeURIComponent(p.fileId)}`, { method: 'DELETE' });
  }
}

/** Every failure said in words. */
export function googleKeyErrorText(err: unknown): string | null {
  return err instanceof GoogleKeyError ? err.message : null;
}
