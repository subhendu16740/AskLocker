// node tools/profile-photo.mjs [--preview]  -> marketing/brand/asklocker-profile-photo-1080.png and .svg
// (CHROMIUM=/path/to/chrome uses that browser; --preview also writes out/profile-photo-preview.png)
// The Instagram profile photo: the question lock, white on AskLocker's navy, 1080 square, sized for the circle Instagram crops it to.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');
const mark = await readFile(new URL('../../../assets/expo.icon/Assets/asklocker-mark.svg', import.meta.url), 'utf8');
const inner = mark.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const NAVY = '#2A3D66';
const S = 1080;
const k = 0.88 * (S / 1024);
const photo = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <rect width="${S}" height="${S}" fill="${NAVY}"/>
  <g transform="translate(${S / 2} ${S / 2}) scale(${k}) translate(-512 -512)">${inner}</g></svg>`;
await writeFile(new URL('../../brand/asklocker-profile-photo.svg', import.meta.url), photo);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: S, height: S } });
await page.setContent(`<!doctype html><html><head><style>html,body{margin:0}svg{display:block}</style></head><body>${photo}</body></html>`);
await page.screenshot({ path: new URL('../../brand/asklocker-profile-photo-1080.png', import.meta.url).pathname });
if (!process.argv.includes('--preview')) { await browser.close(); process.exit(0); }
// How Instagram shows it: a circle, at profile size and at feed size, on light and dark.
const data = (await readFile(new URL('../../brand/asklocker-profile-photo-1080.png', import.meta.url))).toString('base64');
const c = (px) => `<img src="data:image/png;base64,${data}" style="width:${px}px;height:${px}px;border-radius:50%;display:block">`;
const row = (bg, fg) => `<div style="display:flex;align-items:center;gap:28px;padding:28px 36px;background:${bg};color:${fg};font:600 22px system-ui">${c(150)}<div><div>asklocker</div><div style="font-weight:400;font-size:17px;opacity:.7">AskLocker · Every document, one question away</div></div><div style="margin-left:auto;display:flex;align-items:center;gap:10px">${c(32)}<span style="font-size:15px">asklocker</span></div></div>`;
const pv = await browser.newPage({ viewport: { width: 760, height: 412 } });
await pv.setContent(`<!doctype html><html><body style="margin:0">${row('#FFFFFF', '#111')}${row('#000000', '#F5F5F5')}</body></html>`);
await pv.screenshot({ path: new URL('../out/profile-photo-preview.png', import.meta.url).pathname });
await browser.close();
console.log('ok');
