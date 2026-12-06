// Content-Security-Policy check on the PRODUCTION build with the real netlify.toml headers
// (vite build + vite preview, which serves the same headers; see vite.config.js).
// Visits every public page, the admin portal (fake session from adminSession.mjs, writes blocked),
// statistics, check-in and certificate pages, and runs the features most likely to clash with a strict CSP:
// org chart PDF, kudos card PNG, form QR poster, gallery lightbox + share, .ics download, certificate PDF,
// admin LPJ report and CSV export. Any `securitypolicyviolation` fails the run.
//   node scripts/ui/ui-csp.mjs [--no-build]
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5194;
const BASE = `http://localhost:${PORT}`;
const FORM = 'form-1794929428146';
const EVENT = 'evt-1794928132198';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const isWrite = (req) => {
  const u = req.url();
  if (u.includes('/storage/v1/object') && req.method() !== 'GET') return true;
  if (u.includes('/rest/v1/rpc/')) return /submit_|like_|pray_|check_in/.test(u);
  return u.includes('/rest/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method());
};

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => preview.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const RECORD = () => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__csp.push(`${e.effectiveDirective} ← ${e.blockedURI || 'inline'}${e.sourceFile ? ` @ ${e.sourceFile.split('/').pop()}:${e.lineNumber}` : ''}`);
  });
  window.open = () => null; // WhatsApp / external links stay in the test tab
};

async function newPage({ width = 1440, theme = 'light', session = false } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  await page.evaluateOnNewDocument(RECORD);
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  let blocked = [];
  if (session) {
    ({ blocked } = await useAdminSession(page, await buildFixtures({ formId: FORM, eventId: EVENT }), {
      overrideRow: (table, row) => (table === 'events' && row.id === EVENT ? { ...row, certificate_enabled: true } : row),
      fakeRpc: { get_certificate: ({ p_registration_id }) => ({ data: [{ status: 'issued', registration_id: p_registration_id, participant_name: 'Peserta Uji 03', event_id: EVENT, event_title: 'Townhall IT APD', event_start: '2026-11-17T09:00', event_end: '2026-11-17T11:00', event_location: 'Auditorium Uji', checked_in_at: new Date().toISOString(), signer_name: 'Ketua Uji', signer_title: 'Culture Network Team' }] }) }
    }));
  } else {
    await page.setRequestInterception(true);
    page.on('request', (req) => { if (isWrite(req)) { blocked.push(req.url()); return req.abort(); } req.continue(); });
  }
  return { page, errors, blocked };
}
const violations = (page) => page.evaluate(() => window.__csp.splice(0));
const click = (page, pred) => page.evaluate((src) => {
  const b = [...document.querySelectorAll('button, a')].find((x) => x.offsetParent && new Function('x', `return ${src}`)(x));
  b?.click(); return Boolean(b);
}, pred);
async function step(page, label, action) {
  let did = true;
  if (action) { did = await action(); await sleep(2500); }
  const v = await violations(page);
  check(`CSP ${label}`, did && v.length === 0, did ? (v.length ? JSON.stringify([...new Set(v)].slice(0, 5)) : '') : '(action not found)');
}
const go = (page, path) => page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 45000 });

try {
  // Headers really applied
  const res = await fetch(`${BASE}/`);
  const csp = res.headers.get('content-security-policy') || '';
  check('preview serves the strict CSP from netlify.toml', /script-src 'self'(;|$)/.test(csp) && !/script-src[^;]*unsafe/.test(csp), csp.slice(0, 80));

  for (const [theme, width] of [['light', 1440], ['dark', 440]]) {
    const { page, errors, blocked } = await newPage({ theme, width });
    const tag = `${theme} ${width}`;
    for (const [name, path] of [['beranda', '/#home'], ['acara', '/#event'], ['aspirasi', '/#aspirasi'], ['faq', '/#faq'], ['privasi', '/#privasi'], ['aset', '/#assets'], ['login admin', '/admin']]) {
      await go(page, path); await sleep(800);
      await step(page, `${name} (${tag})`);
    }
    await go(page, '/#organisasi'); await sleep(800);
    await step(page, `organisasi (${tag})`);
    if (width > 600) await step(page, `org chart PDF export (${tag})`, () => click(page, "/Unduh bagan/.test(x.textContent)"));
    await go(page, '/#kudos'); await sleep(800);
    await step(page, `kudos card PNG (${tag})`, () => click(page, "x.textContent.trim() === 'Kartu'"));
    await go(page, `/?form=${FORM}#form`); await sleep(800);
    await step(page, `form QR poster (${tag})`, () => click(page, "/Poster QR/.test(x.textContent)"));
    await go(page, `/?event=${EVENT}#event`); await sleep(800);
    await step(page, `event .ics download (${tag})`, () => click(page, "/Simpan ke Outlook/.test(x.textContent)"));
    await step(page, `event WhatsApp share (${tag})`, () => click(page, "/Bagikan ke WhatsApp/.test(x.textContent)"));
    await go(page, '/#galeri'); await sleep(800);
    await step(page, `gallery lightbox (${tag})`, () => click(page, "x.getAttribute('aria-label') === 'Perbesar foto ke layar penuh'"));
    await page.keyboard.press('Escape');
    check(`no writes, no page errors (${tag})`, blocked.length === 0 && errors.length === 0, JSON.stringify({ blocked: blocked.length, errors }));
    await page.close();
  }

  // Admin (fake session)
  const { page, errors, blocked } = await newPage({ session: true });
  await go(page, '/admin');
  await page.waitForSelector('[data-admin-tab]', { timeout: 20000 }).catch(() => {});
  const tabs = await page.evaluate(() => [...document.querySelectorAll('aside [data-admin-tab]')].map(b => b.getAttribute('data-admin-tab')));
  for (const t of tabs) { await page.click(`aside [data-admin-tab="${t}"]`); await sleep(400); }
  await step(page, `admin: all ${tabs.length} tabs`);
  await page.click('aside [data-admin-tab="submissions"]').catch(() => {});
  await sleep(500);
  await step(page, 'admin: CSV export', () => click(page, "/Ekspor CSV|Unduh CSV/.test(x.textContent)"));
  await page.evaluate(() => [...document.querySelectorAll('main header button')].find(b => /LPJ/.test(b.textContent))?.click());
  await page.waitForSelector('.executive-report-modal', { timeout: 4000 }).catch(() => {});
  await step(page, 'admin: LPJ report PDF', () => click(page, "/Unduh PDF|Cetak \\/ simpan PDF/.test(x.textContent)"));
  await page.keyboard.press('Escape');
  await go(page, `/?stats=${EVENT}`);
  await page.waitForSelector('#stats-title', { timeout: 20000 }).catch(() => {});
  await step(page, 'statistics page');
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Check-in'))?.click());
  await sleep(800);
  await step(page, 'check-in view');
  await go(page, '/?sertifikat=sub-uji-03#sertifikat');
  await page.waitForSelector('#cert-verified', { timeout: 15000 }).catch(() => {});
  await step(page, 'e-certificate PDF', () => click(page, "/Unduh PDF/.test(x.textContent)"));
  check('admin: no writes, no page errors', blocked.length === 0 && errors.length === 0, JSON.stringify({ blocked, errors }));
  await page.close();
} finally {
  await browser.close();
  try { process.kill(-preview.pid, 'SIGTERM'); } catch { preview.kill('SIGTERM'); }
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
