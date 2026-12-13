// A browser run of "Continue with Google" (migration 078): a person's keys
// kept in, and brought back from, their own Google account. By hand only.
//
// It drives the BUILT web app in Chromium with Google and Supabase made up
// here (Google's script, Google Drive's hidden folder, the database's
// answers), so what runs is the app's own code: WebCrypto, IndexedDB, the
// calls it makes and their order. It checks a new account, a new device,
// Home's card, another Google account, a missing or wrong Google part, and
// that Google's permission and its part of the key never reach AskLocker's
// side or the browser's storage. No real account, project or document.
//
//   EXPO_PUBLIC_SUPABASE_URL=https://tkqsfoppwlyupentuixy.supabase.co \
//   EXPO_PUBLIC_SUPABASE_ANON_KEY=test-key \
//   EXPO_PUBLIC_GOOGLE_CLIENT_ID=123-abc.apps.googleusercontent.com \
//   EXPO_PUBLIC_GOOGLE_WEB_ORIGINS=localhost:8099 npm run build
//   node qa/tools/google-key-flow.cjs dist [folder for screenshots]
//
// Uses qa's Playwright; CHROMIUM_PATH names another Chromium to run it in.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const DIST = path.resolve(process.argv[2] ?? 'dist');
const SHOTS = process.argv[3] ? path.resolve(process.argv[3]) : null;
const shot = (page, name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, name) }) : null);
const PORT = 8099;
const ORIGIN = `http://localhost:${PORT}`;
const SUPA = 'https://tkqsfoppwlyupentuixy.supabase.co';
const USER = { id: '0b7e9a3c-5d6f-4a1b-9c2d-3e4f5a6b7c8d', email: 'asha.verma@example.com' };
const AGREEMENT = '2026-10-23.2';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  let file = path.join(DIST, p);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// ── what the made-up services hold ──
const db = { identity: null, account: null, registered: 0, saved: 0 };
const drive = { email: USER.email, files: [], clock: 0 };
const toSupabase = [];   // everything the page sent to AskLocker's side
const gisCalls = [];
const authorizeCalls = [];

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const accessToken = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, role: 'authenticated', aud: 'authenticated', email: USER.email, exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`;
const user = { id: USER.id, aud: 'authenticated', role: 'authenticated', email: USER.email, email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: 'Asha Verma', primary_mode: 'family', both_modes: false },
  identities: [], created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const session = { access_token: accessToken, refresh_token: 'refresh', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user };

async function supabase(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const u = new URL(req.url());
  const body = req.postData() ?? '';
  toSupabase.push({ url: req.url(), body, headers: JSON.stringify(req.headers()) });
  const args = (() => { try { return JSON.parse(body || '{}'); } catch { return {}; } })();
  if (u.pathname.startsWith('/auth/v1/user')) return json(route, 200, user);
  if (u.pathname.startsWith('/auth/v1/token')) return json(route, 200, session);
  if (u.pathname.startsWith('/auth/v1/')) return json(route, 200, {});
  if (u.pathname.startsWith('/functions/v1/')) return json(route, 404, { message: 'not found' });
  if (u.pathname.startsWith('/storage/')) return json(route, 200, []);
  const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(u.pathname)?.[1];
  if (rpc === 'my_identity') return json(route, 200, db.identity ? [db.identity] : []);
  if (rpc === 'register_my_identity') {
    db.identity = { encrypt_public: args.p_encrypt_public, sign_public: args.p_sign_public, fingerprint: args.p_fingerprint, backup: args.p_backup ?? null,
      key_version: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    db.registered += 1;
    return json(route, 200, 1);
  }
  if (rpc === 'save_account_key_unlock') {
    if (!/^[A-Za-z0-9_-]{43}$/.test(args.p_server_part) || !/^e1\.[A-Za-z0-9_-]{297,3997}$/.test(args.p_sealed_identity)) {
      return json(route, 400, { code: 'P0001', hint: 'bad_keys', message: 'This is not in the form AskLocker expects.' });
    }
    db.account = { server_part: args.p_server_part, sealed_identity: args.p_sealed_identity, identity_version: 1 };
    db.saved += 1;
    return route.fulfill({ status: 204, headers: cors });
  }
  if (rpc === 'remove_account_key_unlock') { db.account = null; return route.fulfill({ status: 204, headers: cors }); }
  if (rpc) return json(route, 200, []);
  const table = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname)?.[1];
  if (table === 'account_key_unlocks') return json(route, 200, db.account ? [db.account] : []);
  if (table === 'e2e_config') return json(route, 200, [{ locking_allowed: true }]);
  return json(route, 200, []);
}

async function google(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const u = new URL(req.url());
  if (req.headers().authorization !== 'Bearer good-google-token') return json(route, 401, {});
  if (u.pathname === '/drive/v3/about') return json(route, 200, { user: { emailAddress: drive.email } });
  if (u.pathname === '/drive/v3/files' && req.method() === 'GET') {
    if (u.searchParams.get('spaces') !== 'appDataFolder') return json(route, 400, {});
    const name = /name = '([^']*)'/.exec(u.searchParams.get('q') ?? '')?.[1];
    return json(route, 200, { files: drive.files.filter((f) => f.name === name).sort((a, b) => a.created - b.created).map((f) => ({ id: f.id, name: f.name })) });
  }
  if (u.pathname === '/upload/drive/v3/files' && req.method() === 'POST') {
    const boundary = /boundary=(.+)$/.exec(req.headers()['content-type'] ?? '')?.[1];
    const parts = (req.postData() ?? '').split(`--${boundary}`).map((p) => p.split('\r\n\r\n')[1]?.trim()).filter(Boolean);
    const meta = JSON.parse(parts[0]);
    if (JSON.stringify(meta.parents) !== '["appDataFolder"]') return json(route, 400, {});
    const id = `file${drive.files.length + 1}`;
    drive.files.push({ id, name: meta.name, body: parts[1], created: ++drive.clock });
    return json(route, 200, { id });
  }
  const one = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
  if (one) {
    const f = drive.files.find((x) => x.id === decodeURIComponent(one[1]));
    if (!f) return json(route, 404, {});
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: f.body });
  }
  return json(route, 404, {});
}

const GIS = `window.google = { accounts: { id: { initialize() {}, renderButton() {} }, oauth2: {
  initTokenClient(cfg) { return { requestAccessToken() {
    window.__gis({ scope: cfg.scope, hint: cfg.hint, prompt: cfg.prompt, client_id: cfg.client_id, activation: navigator.userActivation ? navigator.userActivation.isActive : null });
    setTimeout(() => cfg.callback({ access_token: 'good-google-token', expires_in: 3599, scope: cfg.scope }), 20);
  } }; },
  hasGrantedAllScopes(r, s) { return String(r.scope || '').split(' ').includes(s); } } } };`;

async function device(browser, name, { signedIn = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await context.addInitScript(([ref, sess, uid, version, inside]) => {
    if (inside && !sessionStorage.getItem('test:out')) localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
    localStorage.setItem(`fv:agreement:${uid}`, JSON.stringify({ version, recorded: true, at: new Date().toISOString() }));
    localStorage.setItem('fv:agreement', JSON.stringify({ version, at: new Date().toISOString(), pending: false }));
  }, ['tkqsfoppwlyupentuixy', session, USER.id, AGREEMENT, signedIn]);
  await context.exposeFunction('__gis', (call) => gisCalls.push({ device: name, ...call }));
  await context.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: GIS }));
  await context.route('https://www.googleapis.com/**', google);
  // Google's sign-in page, for the sign-in that also sets up the key (google-return.web.ts):
  // it answers at once, as Google does once the person has said yes, after /keys's `#`.
  await context.route('https://accounts.google.com/o/oauth2/v2/auth**', (r) => {
    const q = new URL(r.request().url()).searchParams;
    authorizeCalls.push({ device: name, ...Object.fromEntries(q) });
    const idToken = `${b64({ alg: 'RS256' })}.${b64({ iss: 'https://accounts.google.com', aud: q.get('client_id'), sub: 'google-sub', email: USER.email, nonce: q.get('nonce') })}.sig`;
    const answer = new URLSearchParams({ state: q.get('state'), access_token: 'good-google-token', token_type: 'Bearer', expires_in: '3599',
      scope: `email profile openid ${q.get('scope').includes('drive.appdata') ? 'https://www.googleapis.com/auth/drive.appdata' : ''}`.trim(), id_token: idToken });
    return r.fulfill({ status: 302, headers: { location: `${q.get('redirect_uri')}#${answer}` } });
  });
  await context.route(`${SUPA}/**`, supabase);
  await context.route(/^wss?:\/\//, (r) => r.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return { context, page, errors };
}

const ok = (cond, what) => { if (!cond) throw new Error(`FAILED: ${what}`); console.log(`ok   ${what}`); };

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    // ── Device 1: a new account sets up its key ──
    const d1 = await device(browser, 'phone 1');
    await d1.page.goto(`${ORIGIN}/settings/encryption`);
    await d1.page.getByText('Set up your vault key').waitFor({ timeout: 30000 });
    ok(true, 'a new account is offered one button: Set up your vault key');
    await shot(d1.page, '1-set-up.png');
    await d1.page.getByText('Continue with Google', { exact: true }).first().click();
    await d1.page.getByText('Done. Your key is set up.').waitFor({ timeout: 30000 });
    await d1.page.getByText('Your key is kept in your Google account.', { exact: false }).waitFor({ timeout: 10000 });
    await shot(d1.page, '2-kept.png');
    ok(db.registered === 1 && db.identity.backup === null, "the account got the keys' public parts, and no backup key was asked for");
    ok(db.saved === 1 && /^[A-Za-z0-9_-]{43}$/.test(db.account.server_part), "AskLocker's part and the sealed keys were saved");
    ok(drive.files.length === 1 && drive.files[0].name === `asklocker-key-tkqsfoppwlyupentuixy-${USER.id}.json`, "one file in Drive's hidden folder holds the Google part");
    const googlePart = JSON.parse(drive.files[0].body).part;
    ok(/^[A-Za-z0-9_-]{43}$/.test(googlePart) && googlePart !== db.account.server_part, 'the two parts are different 32-byte values');
    const g1 = gisCalls.at(-1);
    ok(g1.scope === 'https://www.googleapis.com/auth/drive.appdata' && g1.hint === USER.email && g1.prompt === '', "Google was asked only for the hidden folder, for this account");
    ok(g1.activation === true, "Google's window was opened while the tap still counted (not blocked as a pop-up)");
    const keyId1 = (await d1.page.getByText(/^Key ID /).first().textContent()).trim();
    ok(/^Key ID (\S{4} ){4}\S{4}$/.test(keyId1), `this device shows its key ID (${keyId1})`);

    // ── Device 2: a new phone, same Google account ──
    const d2 = await device(browser, 'phone 2');
    await d2.page.goto(`${ORIGIN}/settings/encryption`);
    await d2.page.getByText('Open your vaults on this device').waitFor({ timeout: 30000 });
    ok(true, 'a new device is offered one button: Open your vaults on this device');
    await shot(d2.page, '3-new-device.png');
    await d2.page.getByText('Continue with Google', { exact: true }).first().click();
    await d2.page.getByText('Your key is on this device now.').waitFor({ timeout: 30000 });
    const keyId2 = (await d2.page.getByText(/^Key ID /).first().textContent()).trim();
    ok(keyId2 === keyId1, 'the new device has the same keys, with nothing typed or approved');
    ok(db.registered === 1 && drive.files.length === 1, 'no new keys and no second file were made');
    await shot(d2.page, '4-opened.png');

    // ── Nothing of Google's reached AskLocker's side ──
    const sent = toSupabase.map((r) => r.url + r.body + r.headers).join('\n');
    ok(!sent.includes('good-google-token'), "Google's permission was never sent to AskLocker's servers");
    ok(!sent.includes(googlePart), "the Google part of the key was never sent to AskLocker's servers");
    for (const d of [d1, d2]) {
      const stored = await d.page.evaluate(() => JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)));
      ok(!stored.includes('good-google-token') && !stored.includes(googlePart), "neither is kept in the browser's storage");
    }

    // ── Device 3: another Google account is chosen by mistake ──
    drive.email = 'someone.else@example.com';
    const d3 = await device(browser, 'phone 3');
    await d3.page.goto(`${ORIGIN}/settings/encryption`);
    await d3.page.getByText('Open your vaults on this device').waitFor({ timeout: 30000 });
    await d3.page.getByText('Continue with Google', { exact: true }).first().click();
    await d3.page.getByText(`Choose ${USER.email} in Google's window.`, { exact: false }).waitFor({ timeout: 30000 });
    ok(true, 'another Google account is refused, in words');
    ok(await d3.page.getByText('Your keys are on this device').count() === 0, 'and nothing was opened');
    drive.email = USER.email;

    // ── Device 3 again: the part is gone from the Google account ──
    const kept = drive.files.splice(0);
    await d3.page.getByText('Continue with Google', { exact: true }).first().click();
    await d3.page.getByText('Your key is no longer in your Google account.', { exact: false }).waitFor({ timeout: 30000 });
    await d3.page.getByText('Approve from another device').waitFor({ timeout: 10000 });
    ok(true, 'with the Google part gone, the page says so and shows the other ways');
    await shot(d3.page, '5-part-gone.png');
    drive.files.push(...kept);

    // ── A part that is not this account's does not open the keys ──
    const real = drive.files[0].body;
    drive.files[0].body = JSON.stringify({ v: 1, user: USER.id, part: Buffer.alloc(32, 7).toString('base64url') });
    await d3.page.getByText('Continue with Google', { exact: true }).first().click();
    await d3.page.getByText("doesn't open your keys any more", { exact: false }).waitFor({ timeout: 30000 });
    ok(true, 'a different Google part opens nothing');
    drive.files[0].body = real;

    // ── Device 4: Home offers the same one tap ──
    const d4 = await device(browser, 'phone 4');
    await d4.page.goto(`${ORIGIN}/home`);
    await d4.page.getByText('Open your locked vaults here').waitFor({ timeout: 30000 });
    ok(true, 'Home offers Continue with Google on a device without the keys');
    await shot(d4.page, '6-home.png');
    await d4.page.getByText('Continue with Google', { exact: true }).first().click();
    await d4.page.getByText('Open your locked vaults here').waitFor({ state: 'detached', timeout: 30000 });
    ok(gisCalls.at(-1).device === 'phone 4' && gisCalls.at(-1).activation === true, "Home's tap opened Google's window while the tap still counted");
    await d4.page.goto(`${ORIGIN}/settings/encryption`);
    const keyId4 = (await d4.page.getByText(/^Key ID /).first().textContent()).trim();
    ok(keyId4 === keyId1, 'one tap on Home brought the same keys to this device');
    d3.errors.push(...d4.errors);

    // ── Device 5: signed out; Continue with Google on the login signs in AND brings the key ──
    const d5 = await device(browser, 'laptop', { signedIn: false });
    const toSupabaseBefore = toSupabase.length;
    await d5.page.goto(`${ORIGIN}/login`);
    await d5.page.getByText('Continue with Google', { exact: true }).first().click();
    await d5.page.waitForURL(`${ORIGIN}/home`, { timeout: 30000 });
    const a5 = authorizeCalls.at(-1);
    ok(a5?.device === 'laptop' && a5.response_type === 'id_token token' && a5.redirect_uri === `${ORIGIN}/keys`,
      "the login asked Google for the sign-in and the permission in one step, back to /keys");
    ok(a5.scope.split(' ').includes('https://www.googleapis.com/auth/drive.appdata') && !/access_type|offline|prompt/.test(Object.keys(a5).join(' ')),
      'only the hidden folder besides who they are, and no lasting permission');
    const signIn = toSupabase.slice(toSupabaseBefore).find((r) => r.url.includes('/auth/v1/token') && r.url.includes('id_token'));
    ok(!!signIn, 'Supabase was given the ID token to sign in');
    const raw = JSON.parse(signIn.body).nonce;
    const { createHash } = require('crypto');
    ok(createHash('sha256').update(raw).digest('hex') === a5.nonce, "Supabase got the raw one-time value whose hash Google put in the token");
    await d5.page.goto(`${ORIGIN}/settings/encryption`);
    const keyId5 = (await d5.page.getByText(/^Key ID /).first().textContent()).trim();
    ok(keyId5 === keyId1, 'signing in on a new device brought the same keys, with no tap after Google');
    ok(db.registered === 1, 'no new keys were made');
    await shot(d5.page, '7-signed-in-with-key.png');

    // ── Security has no Encryption keys row: nothing to manage ──
    await d5.page.goto(`${ORIGIN}/settings/security`);
    await d5.page.getByText('Sign out on every device').waitFor({ timeout: 30000 });
    ok(await d5.page.getByText('Encryption keys').count() === 0, 'Security shows no Encryption keys row');

    // ── Signing out forgets keys kept in Google; signing in brings the same ones back ──
    const keysHere = (page) => page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('asklocker-keys', 1);
      req.onerror = () => resolve(-1);
      req.onsuccess = () => {
        const dbh = req.result;
        const names = [...dbh.objectStoreNames];
        if (!names.length) return resolve(0);
        const tx = dbh.transaction(names, 'readonly');
        let total = 0; let left = names.length;
        for (const n of names) tx.objectStore(n).count().onsuccess = (e) => { total += e.target.result; if (--left === 0) resolve(total); };
      };
    }));
    ok(await keysHere(d5.page) > 0, 'the keys are on this device while signed in');
    await d5.page.goto(`${ORIGIN}/settings/encryption`);
    const keyIdBefore = (await d5.page.getByText(/^Key ID /).first().textContent()).trim();
    const registeredBefore = db.registered;
    await d5.page.goto(`${ORIGIN}/settings`);
    await d5.page.getByText('Sign Out', { exact: true }).first().click();
    await d5.page.waitForURL(/\/login|\/onboarding/, { timeout: 30000 });
    ok(await keysHere(d5.page) === 0, 'signing out forgot the keys on this device, with no switch');
    await d5.page.goto(`${ORIGIN}/login`);
    await d5.page.getByText('Continue with Google', { exact: true }).first().click();
    await d5.page.waitForURL(`${ORIGIN}/home`, { timeout: 30000 });
    await d5.page.goto(`${ORIGIN}/settings/encryption`);
    const keyIdBack = (await d5.page.getByText(/^Key ID /).first().textContent()).trim();
    ok(keyIdBack === keyIdBefore && db.registered === registeredBefore, 'signing in again brought the same keys back, and none were made');
    await d5.page.getByText('They go when you sign out', { exact: false }).waitFor({ timeout: 10000 });
    ok(await d5.page.getByText('Shared computer: forget them when I sign out').count() === 0, 'no shared-computer switch for keys kept in Google');

    // ── Device 6: a brand-new account: the key is made at sign-up ──
    db.identity = null; db.account = null; drive.files.splice(0);
    const d6 = await device(browser, 'new person', { signedIn: false });
    await d6.page.goto(`${ORIGIN}/login`);
    await d6.page.getByText('Continue with Google', { exact: true }).first().click();
    await d6.page.waitForURL(`${ORIGIN}/home`, { timeout: 30000 });
    ok(db.registered === 2 && db.saved >= 2 && drive.files.length === 1, 'at sign-up the keys were made, and kept in the Google account and with AskLocker');
    await d6.page.goto(`${ORIGIN}/settings/encryption`);
    await d6.page.getByText('Your keys are on this device').waitFor({ timeout: 30000 });
    ok(true, 'Encryption keys shows them ready, with nothing tapped there');

    // ── /keys keeps nothing of Google's, and the address never shows it ──
    for (const d of [d5, d6]) {
      const left = await d.page.evaluate(() => location.href + JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)));
      ok(!left.includes('good-google-token') && !left.includes('id_token'), "Google's tokens are not in the address or the browser's storage");
    }
    const sentAll = toSupabase.map((r) => r.url + r.body + r.headers).join('\n');
    ok(!sentAll.includes('good-google-token'), "the Drive permission still never reached AskLocker's side");

    // ── A /keys address nobody started is refused ──
    const d7 = await device(browser, 'stranger link', { signedIn: false });
    await d7.page.goto(`${ORIGIN}/keys#state=forged&id_token=x.y.z&access_token=good-google-token&scope=openid`);
    await d7.page.waitForURL(`${ORIGIN}/login`, { timeout: 30000 });
    ok(!toSupabase.slice(-5).some((r) => r.body.includes('x.y.z')), "a /keys link not started in this tab signs nobody in");

    const errs = [...d1.errors, ...d2.errors, ...d3.errors, ...d5.errors, ...d6.errors, ...d7.errors];
    ok(errs.length === 0, `no page errors${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`);
    console.log('\nAll flows passed.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
