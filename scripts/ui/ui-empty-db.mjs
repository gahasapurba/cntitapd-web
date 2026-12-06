// "Database kosong": every Supabase read answers as if the database had no rows at all (tables [], RPCs
// empty/null, storage untouched), in 4 matrices (web/ponsel × terang/gelap). Production is never written:
// all writes are aborted. Checks that every public page, deep links to ids that do not exist, the
// certificate & stats pages, and every admin tab (fake super-admin session) render without JS errors,
// without "undefined/NaN/null" text, with an empty-state message, and without horizontal scroll on phones.
//   node scripts/ui/ui-empty-db.mjs [folder-screenshot]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { guardStorage } from './storageGuard.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = Object.fromEntries(readFileSync(`${REPO}/.env`, 'utf8').split('\n').filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const SUPABASE_URL = env.VITE_SUPABASE_URL;
const PROJECT_REF = new URL(SUPABASE_URL).hostname.split('.')[0];
const PORT = 5181;
const BASE = `http://localhost:${PORT}`;
const out = process.argv[2];

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : fail++; if (!cond) console.log(`FAIL  ${name} ${extra}`); };

const MATRICES = [
  { id: 'web-light', viewport: { width: 1366, height: 900 }, theme: 'light' },
  { id: 'web-dark', viewport: { width: 1366, height: 900 }, theme: 'dark' },
  { id: 'mobile-light', viewport: { width: 440, height: 956, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, theme: 'light' },
  { id: 'mobile-dark', viewport: { width: 440, height: 956, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, theme: 'dark' }
];
const PUBLIC = [
  ['beranda', '/#home'], ['organisasi', '/#organisasi'], ['acara', '/#event'], ['acara tidak ada', '/?event=evt-tidak-ada#event'],
  ['galeri', '/#galeri'], ['album tidak ada', '/?gallery=gal-tidak-ada#galeri'], ['kudos', '/#kudos'], ['aspirasi', '/#aspirasi'],
  ['faq', '/#faq'], ['aset', '/#assets'], ['formulir', '/#form'], ['formulir tidak ada', '/?form=form-tidak-ada#form'],
  ['privasi', '/#privasi'], ['sertifikat tidak ada', '/?sertifikat=sub-tidak-ada#sertifikat'], ['statistik (pengunjung)', '/?stats=evt-tidak-ada#event-stats'],
  ['login admin', '/admin']
];
const ADMIN_TABS = ['members', 'roles', 'divisions', 'departments', 'tenure', 'events', 'gallery', 'forms', 'submissions', 'impact', 'kudos', 'assets', 'faqs', 'pulse', 'visibility', 'admins', 'activity'];
const FAKE_USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
const killVite = () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { try { vite.kill('SIGTERM'); } catch { /* stopped */ } } };
process.on('exit', killVite);
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite did not start')), 30000);
  vite.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); resolve(); } });
});

/** Answers every Supabase call as an empty database; `admin` adds a fake super-admin session. */
async function emptyDb(page, { admin }) {
  const writes = [];
  const session = { access_token: 'fake-admin-token', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'fake', user: FAKE_USER };
  if (admin) await page.evaluateOnNewDocument((k, v) => localStorage.setItem(k, v), `sb-${PROJECT_REF}-auth-token`, JSON.stringify(session));
  await page.setRequestInterception(true);
  const cors = (req) => ({ 'access-control-allow-origin': req.headers().origin || '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range' });
  const json = (req, body, status = 200) => req.respond({ status, contentType: 'application/json', headers: { ...cors(req), 'content-range': '*/0' }, body: JSON.stringify(body) });
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(SUPABASE_URL)) return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: { ...cors(req), 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' } });
    const path = url.slice(SUPABASE_URL.length);
    if (path.startsWith('/auth/v1/')) {
      if (!admin) return json(req, { code: 401, msg: 'no session' }, 401);
      if (path.startsWith('/auth/v1/logout')) return req.respond({ status: 204, headers: cors(req) });
      return json(req, path.startsWith('/auth/v1/user') ? FAKE_USER : session);
    }
    if (path.startsWith('/storage/')) { if (req.method() !== 'GET') { writes.push(path); return req.abort(); } return req.continue(); }
    const isRpc = path.startsWith('/rest/v1/rpc/');
    const isRead = req.method() === 'GET' || req.method() === 'HEAD';
    const rpc = isRpc ? path.split('?')[0].replace('/rest/v1/rpc/', '') : '';
    if (isRpc && /^(submit_|toggle_|check_in|undo_check|assign_|revoke_)/.test(rpc)) { writes.push(rpc); return req.abort(); }
    if (!isRead && !isRpc) { writes.push(`${req.method()} ${path.split('?')[0]}`); return req.abort(); }
    if (admin && /^\/rest\/v1\/admin_profiles/.test(path)) {
      return json(req, [{ user_id: FAKE_USER.id, email: FAKE_USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, created_at: new Date().toISOString() }]);
    }
    if (isRpc) {
      if (/^(is_admin|is_super_admin)$/.test(rpc)) return json(req, admin);
      if (rpc === 'is_submission_value_taken') return json(req, false);
      if (rpc === 'get_certificate') return json(req, []);
      return json(req, []);
    }
    // Single-row requests on an empty table behave like PostgREST (406 / PGRST116)
    if ((req.headers().accept || '').includes('vnd.pgrst.object')) return json(req, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains 0 rows', hint: null }, 406);
    return json(req, []);
  });
  return writes;
}

const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b/;
async function inspect(page, label, m) {
  const r = await page.evaluate(() => ({
    text: document.querySelector('main')?.innerText || document.body.innerText,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
  }));
  check(`${m.id} · ${label}: tidak ada teks undefined/NaN/null`, !BAD_TEXT.test(r.text), (r.text.match(BAD_TEXT) || [])[0] + ' … ' + (r.text.slice(Math.max(0, r.text.search(BAD_TEXT) - 40), r.text.search(BAD_TEXT) + 40)).replace(/\s+/g, ' '));
  check(`${m.id} · ${label}: halaman berisi (bukan layar kosong)`, r.text.trim().length > 40, `(${r.text.trim().length} karakter)`);
  if (m.viewport.width < 600) check(`${m.id} · ${label}: tanpa scroll horizontal`, r.overflow <= 1, `(${r.overflow}px)`);
  return r.text;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (const m of MATRICES) {
    // Visitor
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(m.viewport);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: m.theme }]);
    await page.evaluateOnNewDocument((t) => localStorage.setItem('theme', t), m.theme);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 140)));
    const writes = await emptyDb(page, { admin: false });
    const texts = {};
    for (const [label, path] of PUBLIC) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2' });
      await wait(900);
      texts[label] = await inspect(page, label, m);
      if (out && m.id === 'mobile-dark') await page.screenshot({ path: `${out}/kosong-${label.replace(/\W+/g, '-')}.png`, fullPage: true });
    }
    check(`${m.id} · acara: pesan kosong`, /belum ada|tidak ada/i.test(texts.acara), texts.acara.slice(0, 120));
    check(`${m.id} · galeri: pesan kosong`, /belum ada|tidak ada/i.test(texts.galeri));
    check(`${m.id} · galeri: tanpa daftar/filter album kosong yang dobel`, !/Tidak ada album yang cocok dengan filter\.|Semua album \(0\)/.test(texts.galeri));
    check(`${m.id} · kudos: pesan kosong`, /belum ada|jadilah|pertama/i.test(texts.kudos));
    check(`${m.id} · formulir: pesan kosong`, /belum ada|tidak ada|ditutup/i.test(texts.formulir));
    check(`${m.id} · organisasi: pesan kosong`, /belum ada|tidak ada/i.test(texts.organisasi));
    check(`${m.id} · sertifikat tidak ada: pesan jelas`, /tidak ditemukan|tidak tersedia|belum/i.test(texts['sertifikat tidak ada']));
    check(`${m.id} · pengunjung: tanpa error JS`, errors.length === 0, JSON.stringify(errors.slice(0, 3)));
    check(`${m.id} · pengunjung: tidak ada request tulis`, writes.length === 0, JSON.stringify(writes));
    await ctx.close();

    // Admin portal, fake super admin, every tab
    const actx = await browser.createBrowserContext();
    const ap = await actx.newPage();
    await ap.setViewport(m.viewport);
    await ap.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: m.theme }]);
    await ap.evaluateOnNewDocument((t) => localStorage.setItem('theme', t), m.theme);
    const aerrors = [];
    ap.on('pageerror', (e) => aerrors.push(String(e.message).slice(0, 140)));
    const awrites = await emptyDb(ap, { admin: true });
    await ap.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    await ap.waitForSelector('[data-admin-tab]', { timeout: 20000 }).catch(() => {});
    check(`${m.id} · portal admin terbuka dengan DB kosong`, Boolean(await ap.$('[data-admin-tab]')));
    for (const tab of ADMIN_TABS) {
      const clicked = await ap.evaluate((t) => { const b = document.querySelector(`[data-admin-tab="${t}"]`); if (b) b.click(); return Boolean(b); }, tab);
      check(`${m.id} · tab admin ${tab} ada`, clicked);
      await wait(600);
      await inspect(ap, `admin ${tab}`, m);
    }
    await ap.goto(`${BASE}/?stats=evt-tidak-ada#event-stats`, { waitUntil: 'networkidle2' });
    await wait(900);
    await inspect(ap, 'statistik acara (admin)', m);
    check(`${m.id} · admin: tanpa error JS`, aerrors.length === 0, JSON.stringify(aerrors.slice(0, 3)));
    check(`${m.id} · admin: tidak ada request tulis`, awrites.length === 0, JSON.stringify(awrites));
    await actx.close();
  }
} finally {
  await browser.close();
  killVite();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
