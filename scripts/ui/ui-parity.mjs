// Features brought over from Bapekkris (8 Des 2026), on the PRODUCTION build (`vite preview`, real CSP):
//   admin (fake super-admin session): Statistik pengunjung, log aktivitas (rentang waktu + rincian
//   sebelum/sesudah), urutan FAQ, Ekspor CSV pengurus, ringkasan terlipat di ponsel, akun Pemilik
//   di Kelola admin (lencana + tombol cabut sesuai aturan);
//   public (visitor): judul & meta per halaman, canonical, noindex admin, manifest PWA + ikon,
//   robots.txt, font dari situs sendiri (tanpa Google Fonts), pemberitahuan offline,
//   tidak ada hitungan kunjungan dari browser otomatis; 4 matriks tanpa scroll horizontal.
// Nothing is written to Supabase: FAQ order saves are answered locally (fakeWrites), the stats RPC
// is answered locally (fakeRpc), and every other write is blocked by the harness.
//   node scripts/ui/ui-parity.mjs [--no-build]      (SHOT_DIR=/tmp/x saves screenshots)
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5198;
const BASE = `http://localhost:${PORT}`;
const SHOT_DIR = process.env.SHOT_DIR || '';

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), 'parity-ui-'));

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => preview.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const RECORD = () => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.effectiveDirective} ← ${e.blockedURI || 'inline'}`));
};

// Synthetic visit counts (WIB dates relative to today), answered by fakeRpc
const wibDay = (offset) => new Date(Date.now() + 7 * 3600_000 - offset * 86400_000).toISOString().slice(0, 10);
const VISITS = [
  { day: wibDay(0), page: 'home', views: 12 }, { day: wibDay(0), page: 'event', views: 5 },
  { day: wibDay(1), page: 'home', views: 8 }, { day: wibDay(3), page: 'kudos', views: 7 }, { day: wibDay(20), page: 'faq', views: 3 }
];

async function openAdmin({ width = 1440, theme = 'light', isOwner = true } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  await page.evaluateOnNewDocument(RECORD);
  const session = await useAdminSession(page, await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' }), {
    fakeWrites: ['faqs'],
    isOwner,
    fakeRpc: { get_page_view_stats: (body) => ({ data: VISITS.filter((v) => v.day > wibDay(Number(body.p_days) || 30)) }) }
  });
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 20000 }).catch(() => {});
  return { page, errors, ...session };
}
const goTab = async (page, id) => { await page.click(`aside [data-admin-tab="${id}"]`); await sleep(500); };
const text = (page, sel) => page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  // ---------------- Admin, desktop ----------------
  {
    const { page, errors, faked, blocked } = await openAdmin();
    const tabs = await page.$$eval('aside [data-admin-tab]', (els) => els.map((e) => e.getAttribute('data-admin-tab')));
    check('admin: Statistik pengunjung tab is in the menu (19 tabs)', tabs.includes('visitors') && tabs.length === 19, `(${tabs.length})`);

    // Statistik pengunjung
    await goTab(page, 'visitors');
    await page.waitForSelector('#admin-visitors dl', { timeout: 8000 }).catch(() => {});
    const tiles = await page.$$eval('#admin-visitors dl > div', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    check('visitors: totals for 30 days (35 visits, busiest = today 17)', /35/.test(tiles[0] || '') && /17/.test(tiles[2] || ''), JSON.stringify(tiles));
    const bars = await page.$$eval('#admin-visitors [aria-label="Kunjungan per hari"] li', (els) => els.length);
    check('visitors: one bar per day of the range (30)', bars === 30, `(${bars})`);
    const firstBar = await page.$eval('#admin-visitors [aria-label="Kunjungan per hari"] li:last-child', (el) => el.getAttribute('aria-label')).catch(() => '');
    check('visitors: each bar is labelled for screen readers', /17 kunjungan/.test(firstBar), firstBar);
    const pages = await page.$$eval('#admin-visitors tbody th', (els) => els.map((e) => e.textContent.trim()));
    check('visitors: pages ranked with Indonesian names', pages[0] === 'Beranda' && pages.includes('Acara') && pages.includes('Kudos'), JSON.stringify(pages));
    await page.select('#admin-visitors-range', '7');
    await sleep(700);
    const rpcDays = faked.filter((f) => f.rpc === 'get_page_view_stats').map((f) => f.body.p_days);
    const bars7 = await page.$$eval('#admin-visitors [aria-label="Kunjungan per hari"] li', (els) => els.length);
    check('visitors: range switch asks the server for 7 days and redraws', rpcDays.includes(7) && bars7 === 7, JSON.stringify(rpcDays) + ` bars=${bars7}`);
    if (SHOT_DIR) await page.screenshot({ path: join(SHOT_DIR, 'parity-visitors.png'), fullPage: true });

    // Log aktivitas: range + rincian
    await goTab(page, 'activity');
    await page.waitForSelector('#admin-activity-range', { timeout: 8000 }).catch(() => {});
    const count30 = await page.$$eval('#admin-activity ol > li', (els) => els.length);
    await page.select('#admin-activity-range', '1');
    await sleep(800);
    const count1 = await page.$$eval('#admin-activity ol > li', (els) => els.length);
    check('activity: "24 jam terakhir" hides entries from two days ago', count30 === 6 && count1 === 3, `30d=${count30} 24h=${count1}`);
    await page.select('#admin-activity-range', '30');
    await sleep(800);
    const detailBtn = await page.$('#admin-activity ol > li button[aria-expanded]');
    await detailBtn?.click();
    await page.waitForSelector('#admin-activity-detail-5 table', { timeout: 6000 }).catch(() => {});
    const detail = await text(page, '#admin-activity-detail-5');
    check('activity: rincian shows before/after values of an update', /Sebelum/.test(detail) && /Sesudah/.test(detail) && /Upcoming/.test(detail) && /Completed/.test(detail), detail.slice(0, 160));
    const expanded = await page.$eval('#admin-activity ol > li button[aria-expanded]', (b) => b.getAttribute('aria-expanded'));
    check('activity: rincian toggle exposes aria-expanded', expanded === 'true');
    const oldBtn = await page.$('#admin-activity button[aria-controls="admin-activity-detail-1"]');
    await oldBtn?.click();
    await sleep(800);
    const oldDetail = await text(page, '#admin-activity-detail-1');
    check('activity: entries from before 8 Dec explain that values are unavailable', /Nilai tidak tersedia/.test(oldDetail), oldDetail);

    // FAQ order
    await goTab(page, 'faqs');
    await page.waitForSelector('#admin-faqs', { timeout: 8000 }).catch(() => {});
    const upBtns = await page.$$eval('#admin-faqs button[aria-label^="Naikkan urutan"]', (els) => els.map((b) => b.disabled));
    const downBtns = await page.$$eval('#admin-faqs button[aria-label^="Turunkan urutan"]', (els) => els.map((b) => b.disabled));
    check('faq: every row has up/down buttons; the first cannot move up', upBtns.length > 1 && upBtns[0] === true && upBtns[1] === false && downBtns[0] === false, `(${upBtns.length})`);
    const before = await page.$$eval('#admin-faqs h4', (els) => els.map((e) => e.textContent.trim()));
    const writesBefore = faked.filter((f) => f.table === 'faqs').length;
    await page.click('#admin-faqs button[aria-label^="Turunkan urutan"]');
    await sleep(900);
    const after = await page.$$eval('#admin-faqs h4', (els) => els.map((e) => e.textContent.trim()));
    const faqWrites = faked.filter((f) => f.table === 'faqs').slice(writesBefore);
    check('faq: moving down swaps the first two questions on screen', after[0] === before[1] && after[1] === before[0], JSON.stringify([before.slice(0, 2), after.slice(0, 2)]));
    const orders = faqWrites.flatMap((w) => (Array.isArray(w.body) ? w.body : [w.body])).map((r) => r.sort_order);
    check('faq: new order is saved as sort_order (answered locally)', faqWrites.length >= 2 && orders.every((n) => Number.isInteger(n) && n % 10 === 0), JSON.stringify(orders));

    // Members CSV
    const cdp = await page.createCDPSession();
    const downloads = join(work, 'dl');
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
    await goTab(page, 'members');
    const exportBtn = await page.$('#admin-members button ::-p-text(Ekspor CSV)');
    await exportBtn?.click();
    let csv = '';
    for (let i = 0; i < 30 && !csv; i++) {
      await sleep(200);
      const f = (() => { try { return readdirSync(downloads).find((n) => n.endsWith('.csv')); } catch { return null; } })();
      if (f) csv = readFileSync(join(downloads, f), 'utf8');
    }
    check('members: Ekspor CSV downloads the filtered list with headers', /^﻿?"Nama","Jabatan","Divisi","Periode","WhatsApp"/.test(csv) && csv.split('\n').length > 2, `(${csv.split('\n').length - 1} rows)`);

    // Summary: visible on desktop
    const desktopSummary = await page.$eval('section[aria-label^="Ringkasan periode"]', (el) => getComputedStyle(el).display !== 'none').catch(() => false);
    check('summary: tiles always visible on desktop', desktopSummary);

    const csp = await page.evaluate(() => window.__csp);
    check('admin: no CSP violations or page errors', csp.length === 0 && errors.length === 0, JSON.stringify([...csp, ...errors]).slice(0, 300));
    check('admin: nothing written to Supabase (only local fakes)', blocked.length === 0, JSON.stringify(blocked));
    await page.close();
  }

  // ---------------- Admin, 4 matrices ----------------
  for (const [label, width, theme] of [['web-light', 1440, 'light'], ['web-dark', 1440, 'dark'], ['ponsel-light', 390, 'light'], ['ponsel-dark', 390, 'dark']]) {
    const { page, errors } = await openAdmin({ width, theme });
    if (width < 1024) {
      const fold = await page.$eval('details[data-admin-summary-fold]', (d) => ({ open: d.open, visible: d.getBoundingClientRect().height > 0 })).catch(() => null);
      check(`${label}: summary folded by default on phones`, fold?.visible && fold.open === false, JSON.stringify(fold));
      await page.click('details[data-admin-summary-fold] summary');
      const opened = await page.$eval('details[data-admin-summary-fold]', (d) => d.open);
      check(`${label}: summary opens on tap`, opened === true);
      await page.click('[data-admin-menu-toggle]');
      await sleep(400);
      await page.click('[role="dialog"] [data-admin-tab="visitors"]');
      await sleep(900);
    } else {
      await goTab(page, 'visitors');
    }
    const ok = await noHScroll(page);
    if (SHOT_DIR) await page.screenshot({ path: join(SHOT_DIR, `parity-${label}.png`), fullPage: true });
    const csp = await page.evaluate(() => window.__csp);
    check(`${label}: visitor stats without horizontal scroll, no CSP/page errors`, ok && csp.length === 0 && errors.length === 0, JSON.stringify([...csp, ...errors]).slice(0, 200));
    await page.close();
  }

  // ---------------- Log aktivitas: kartu Social Wellbeing (9 Des) ----------------
  {
    const { page, errors } = await openAdmin();
    await goTab(page, 'activity');
    await page.waitForFunction(() => /Social Wellbeing/.test(document.querySelector('#admin-activity')?.innerText || ''), { timeout: 8000 }).catch(() => {});
    const card = await page.evaluate(() => {
      const li = [...document.querySelectorAll('#admin-activity li')].find((x) => /Social Wellbeing/.test(x.innerText));
      return li ? { text: li.innerText.replace(/\s+/g, ' ').trim(), detail: Boolean(li.querySelector('button[aria-controls^="admin-activity-detail-"]')) } : null;
    });
    check('activity: a Social Wellbeing card shows as "Buat kartu" with type + channel and a rincian button (card text, 9 Des)',
      Boolean(card) && /Buat kartu/.test(card.text) && /Social Wellbeing · Ucapan duka cita · diunduh/.test(card.text) && card.detail === true && errors.length === 0, JSON.stringify(card));
    const opts = await page.$$eval('#admin-activity-action option', (o) => o.map((x) => x.textContent));
    check('activity: the action filter offers "Buat kartu"', opts.includes('Buat kartu'), JSON.stringify(opts));
    await page.close();
  }

  // ---------------- Kelola admin: akun Pemilik (9 Des) ----------------
  for (const isOwner of [true, false]) {
    const { page, errors, blocked } = await openAdmin({ isOwner });
    await goTab(page, 'admins');
    await page.waitForFunction(() => /Super Lain Uji/.test(document.querySelector('#admin-accounts')?.innerText || ''), { timeout: 8000 }).catch(() => {});
    const st = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#admin-accounts li')];
      const row = (name) => rows.find((r) => r.innerText.includes(name));
      const info = (name) => { const r = row(name); return r ? { owner: /Pemilik/.test(r.innerText), revoke: Boolean(r.querySelector('button[aria-label^="Cabut akses"]')) } : null; };
      return { me: info('Admin Uji'), other: info('Super Lain Uji'), div: info('Admin Divisi Uji'), note: /hanya Pemilik yang dapat mencabut/i.test(document.querySelector('#admin-accounts')?.innerText || '') };
    });
    const label = isOwner ? 'owner' : 'super admin (not owner)';
    check(`admins as ${label}: Pemilik badge on the right account`, st.me?.owner === isOwner && st.other?.owner === !isOwner && st.div?.owner === false, JSON.stringify(st));
    check(`admins as ${label}: no revoke button on self or on the Pemilik`, st.me?.revoke === false && (isOwner || st.other?.revoke === false), JSON.stringify(st));
    check(`admins as ${label}: ${isOwner ? 'can revoke the other super admin' : 'can still revoke a division admin'}`, isOwner ? st.other?.revoke === true && st.div?.revoke === true : st.div?.revoke === true, JSON.stringify(st));
    check(`admins as ${label}: panel explains the owner rule; nothing written`, st.note && blocked.length === 0 && errors.length === 0, JSON.stringify({ blocked, errors }));
    await page.close();
  }

  // ---------------- Public site (visitor) ----------------
  {
    const page = await browser.newPage();
    const errors = [];
    const external = [];
    const tracks = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', (r) => {
      const u = r.url();
      if (/fonts\.(googleapis|gstatic)\.com/.test(u)) external.push(u);
      if (u.includes('/rpc/track_page_view')) tracks.push(u);
    });
    await page.evaluateOnNewDocument(RECORD);
    await page.setViewport({ width: 1366, height: 900 });
    await page.goto(`${BASE}/#faq`, { waitUntil: 'networkidle2', timeout: 45000 });
    await sleep(600);
    const meta = await page.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.content || '',
      canonical: document.querySelector('link[rel="canonical"]')?.href || '',
      robots: document.querySelector('meta[name="robots"]')?.content || '',
      og: document.querySelector('meta[property="og:title"]')?.content || '',
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || ''
    }));
    check('seo: FAQ page has its own title, description and Open Graph title', meta.title === 'Pertanyaan Umum (FAQ) — CNT IT APD' && /pertanyaan/i.test(meta.desc) && meta.og === meta.title, JSON.stringify(meta));
    check('seo: canonical points at the production site, page is indexable', meta.canonical === 'https://cntitapd.netlify.app/' && meta.robots === 'index, follow', `${meta.canonical} ${meta.robots}`);
    await page.goto(`${BASE}/#kudos`, { waitUntil: 'networkidle2', timeout: 45000 });
    await sleep(400);
    check('seo: title follows navigation (Kudos)', (await page.title()) === 'Kudos — CNT IT APD', await page.title());
    check('pwa: manifest is linked', /manifest\.webmanifest$/.test(meta.manifest), meta.manifest);
    const fontOk = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('700 16px "Plus Jakarta Sans"'); });
    check('font: Plus Jakarta Sans served from the site, no Google Fonts request', fontOk && external.length === 0, JSON.stringify(external.slice(0, 2)));

    await page.setOfflineMode(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await sleep(300);
    const offline = await text(page, '[data-offline-notice]');
    check('offline: notice appears when the connection drops', /offline/i.test(offline), offline.slice(0, 80));
    await page.setOfflineMode(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sleep(300);
    check('offline: notice disappears when back online', !(await page.$('[data-offline-notice]')));

    const csp = await page.evaluate(() => window.__csp);
    check('public: no CSP violations or page errors', csp.length === 0 && errors.length === 0, JSON.stringify([...csp, ...errors]).slice(0, 300));
    check('public: automated browsers are not counted as visits', tracks.length === 0, `(${tracks.length})`);
    const sw = await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.())?.length || 0);
    check('pwa: service worker not registered in automated browsers (test guards stay effective)', sw === 0, `(${sw})`);
    await page.close();
  }
  {
    const page = await browser.newPage();
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
    await sleep(500);
    const robots = await page.$eval('meta[name="robots"]', (m) => m.content).catch(() => '');
    check('seo: admin portal is noindex', robots === 'noindex, nofollow', robots);
    const res = await page.evaluate(async () => {
      const get = async (u) => { const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type') || '', body: await r.text() }; };
      const man = await get('/manifest.webmanifest');
      const icons = await Promise.all(['/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png', '/fonts/plus-jakarta-sans-latin-wght.woff2', '/assets/web/apd-logo.webp'].map(async (u) => (await fetch(u)).status));
      const robotsTxt = await get('/robots.txt');
      const swFile = await get('/sw.js');
      return { man, icons, robotsTxt, sw: swFile.status };
    });
    let manifest = {};
    try { manifest = JSON.parse(res.man.body); } catch {}
    check('pwa: manifest has name, start URL, standalone display and maskable icon', manifest.short_name === 'CNT IT APD' && manifest.display === 'standalone' && (manifest.icons || []).some((i) => i.purpose === 'maskable'), JSON.stringify({ n: manifest.short_name, d: manifest.display }));
    check('pwa: icons, font and WebP logo are served', res.icons.every((s) => s === 200), JSON.stringify(res.icons));
    check('pwa: service worker file is built', res.sw === 200, `(${res.sw})`);
    check('seo: robots.txt allows the site, blocks /admin, lists the sitemap', res.robotsTxt.status === 200 && /Disallow: \/admin/.test(res.robotsTxt.body) && /Sitemap: https:\/\/cntitapd\.netlify\.app\/sitemap\.xml/.test(res.robotsTxt.body));
    await page.close();
  }
} catch (e) {
  check('run without exceptions', false, e.stack || e.message);
} finally {
  await browser.close();
  try { process.kill(-preview.pid); } catch {}
  rmSync(work, { recursive: true, force: true });
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
