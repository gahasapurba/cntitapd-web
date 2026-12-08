// Visual audit of the 8 Des Bapekkris-parity screens in the 4 matrices (web/ponsel × terang/gelap) on the
// production build (`vite preview`, real CSP). Per screen: no horizontal scroll, no CSP/page errors,
// axe (WCAG 2.2 AA) 0 violations; screenshots go to SHOT_DIR for a look by eye.
//   admin (fake super-admin): Log aktivitas with a rincian opened, FAQ (urutan), Pengurus (Ekspor CSV), Statistik pengunjung,
//   Social Wellbeing Generator
//   public: beranda (logo WebP + font lokal), detail acara (kalender), FAQ, privasi, pemberitahuan offline
// Nothing is written to Supabase (harness blocks writes; stats RPC answered locally).
//   SHOT_DIR=/tmp/x node scripts/ui/look-parity.mjs [--no-build]
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PORT = 5199;
const BASE = `http://localhost:${PORT}`;
const SHOT_DIR = process.env.SHOT_DIR || '';
if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });
const EVENT = 'evt-1794928132198';

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => preview.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const RECORD = () => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.effectiveDirective} ← ${e.blockedURI || 'inline'}`));
};
const wibDay = (offset) => new Date(Date.now() + 7 * 3600_000 - offset * 86400_000).toISOString().slice(0, 10);
const VISITS = [{ day: wibDay(0), page: 'home', views: 12 }, { day: wibDay(1), page: 'event', views: 5 }, { day: wibDay(3), page: 'kudos', views: 7 }];

async function axe(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    window.scrollTo(0, 0);
  });
  await sleep(600);
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(AXE);
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
    return r.violations.map(v => `${v.id}×${v.nodes.length} ${v.nodes[0]?.target.join(' ')}`);
  });
}

async function inspect(page, label, errors) {
  const hs = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const csp = await page.evaluate(() => window.__csp || []);
  const v = await axe(page);
  if (SHOT_DIR) await page.screenshot({ path: join(SHOT_DIR, `${label.replace(/[^a-z0-9-]+/gi, '_')}.png`), fullPage: true });
  check(`${label}: no h-scroll, no CSP/page errors, axe 0`, hs && csp.length === 0 && errors.length === 0 && v.length === 0,
    JSON.stringify({ hs, csp, errors, v }).slice(0, 300));
}

const MATRIX = [['web-terang', 1440, 'light'], ['web-gelap', 1440, 'dark'], ['ponsel-terang', 390, 'light'], ['ponsel-gelap', 390, 'dark']];

try {
  for (const [m, width, theme] of MATRIX) {
    // ---------- admin ----------
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width, height: 900 });
    await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
    await page.evaluateOnNewDocument(RECORD);
    await useAdminSession(page, await buildFixtures({ formId: 'form-1794929428146', eventId: EVENT }), {
      fakeRpc: { get_page_view_stats: () => ({ data: VISITS }) }
    });
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
    await page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 20000 }).catch(() => {});
    const go = async (id) => {
      if (width < 1024) {
        await page.click('[data-admin-menu-toggle]'); await sleep(400);
        await page.click(`[role="dialog"] [data-admin-tab="${id}"]`); await sleep(900);
      } else { await page.click(`aside [data-admin-tab="${id}"]`); await sleep(600); }
    };
    await go('activity');
    const opened = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button[aria-controls^="admin-activity-detail-"]')].find((x) => /Lihat rincian/.test(x.textContent));
      b?.click(); return Boolean(b);
    });
    await page.waitForSelector('[id^="admin-activity-detail-"] table', { timeout: 6000 }).catch(() => {});
    // Wide screens: a table; phones: a stacked list (the other one is display:none)
    const shown = await page.evaluate(() => {
      const box = document.querySelector('[id^="admin-activity-detail-"]');
      const vis = (sel) => { const el = box?.querySelector(sel); return Boolean(el && el.getBoundingClientRect().height > 0); };
      return { table: vis('table'), stacked: vis('[data-activity-detail-stacked]'), text: box?.innerText || '' };
    });
    const wantTable = width >= 640;
    check(`${m} admin log: rincian shows Sebelum/Sesudah as ${wantTable ? 'a table' : 'a stacked list'}`,
      opened && shown.table === wantTable && shown.stacked === !wantTable && /Sebelum/i.test(shown.text) && /Sesudah/i.test(shown.text), JSON.stringify({ ...shown, text: undefined }));
    // No word in the rincian is split across lines (only long URLs may break)
    const split = await page.evaluate(() => {
      const box = document.querySelector('[id^="admin-activity-detail-"]');
      const bad = [];
      for (const el of box?.querySelectorAll('td, dd span, dt') || []) {
        if (el.getBoundingClientRect().height === 0) continue;
        for (const word of el.textContent.split(/\s+/).filter((w) => w && !/^https?:/.test(w))) {
          const r = document.createRange(); const i = el.textContent.indexOf(word);
          if (!el.firstChild || el.firstChild.nodeType !== 3) continue;
          r.setStart(el.firstChild, i); r.setEnd(el.firstChild, i + word.length);
          if (r.getClientRects().length > 1) bad.push(word);
        }
      }
      return bad;
    });
    check(`${m} admin log: no word in the rincian is split over two lines`, split.length === 0, JSON.stringify(split));
    await inspect(page, `${m}-admin-log-rincian`, errors);
    for (const t of ['faqs', 'members', 'visitors', 'wellbeing', 'admins']) { await go(t); await inspect(page, `${m}-admin-${t}`, errors); }
    await page.close();

    // ---------- public ----------
    const pub = await browser.newPage();
    const perr = [];
    pub.on('pageerror', e => perr.push(e.message));
    await pub.setViewport({ width, height: 900 });
    await pub.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
    await pub.evaluateOnNewDocument(RECORD);
    for (const [name, path] of [['beranda', '/#home'], ['detail-acara', `/?event=${EVENT}#event`], ['faq', '/#faq'], ['privasi', '/#privasi']]) {
      await pub.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 45000 });
      await sleep(1200);
      if (name === 'beranda') {
        const f = await pub.evaluate(async () => { await document.fonts.ready; return { font: document.fonts.check('700 16px "Plus Jakarta Sans"'), logos: [...document.querySelectorAll('header img, footer img')].filter((i) => /\.webp$/.test(i.src) && i.naturalWidth > 0).length }; });
        check(`${m} beranda: Plus Jakarta Sans lokal termuat, logo WebP tampil`, f.font && f.logos >= 2, JSON.stringify(f));
      }
      if (name === 'detail-acara') {
        const cal = await pub.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] a')].map((b) => b.textContent).join('|'));
        check(`${m} detail acara: tombol .ics & Google Calendar ada`, /\.ics/.test(cal) && /Google Calendar/.test(cal));
      }
      await inspect(pub, `${m}-publik-${name}`, perr);
    }
    // Offline notice
    await pub.goto(`${BASE}/#home`, { waitUntil: 'networkidle2', timeout: 45000 });
    await pub.setOfflineMode(true);
    await pub.evaluate(() => window.dispatchEvent(new Event('offline')));
    await sleep(600);
    const off = await pub.$('[data-offline-notice]');
    check(`${m} pemberitahuan offline muncul`, Boolean(off));
    await inspect(pub, `${m}-publik-offline`, perr);
    await pub.setOfflineMode(false);
    await pub.close();
  }
} finally {
  await browser.close();
  try { process.kill(-preview.pid); } catch { /* already gone */ }
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
