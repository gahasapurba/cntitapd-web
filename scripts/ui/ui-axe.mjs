// Accessibility audit with axe-core (WCAG 2.2 A/AA rules) on every public page, the Admin portal
// tabs and dialogs, and the event statistics page, in light and dark themes.
//   node scripts/ui/ui-axe.mjs [--only public|admin] [--verbose]
// Public pages read live public data; admin pages use the fake session from adminSession.mjs
// (private tables are synthetic and every write is blocked).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PORT = 5193;
const BASE = `http://localhost:${PORT}`;
const FORM = 'form-1794929428146';
const EVENT = 'evt-1794928132198';
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const verbose = args.includes('--verbose');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

async function audit(page, label) {
  // Let entrance animations finish so colour contrast is measured on final colours.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    window.scrollTo(0, 0);
  });
  await sleep(700);
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(AXE);
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations']
    });
    return r.violations.map(v => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.map(n => ({ target: n.target.join(' '), html: n.html.slice(0, 140), why: (n.failureSummary || '').split('\n').slice(1, 3).join(' ').slice(0, 220) }))
    }));
  });
  const count = res.reduce((a, v) => a + v.nodes.length, 0);
  const detail = res.map(v => `${v.id}×${v.nodes.length}`).join(', ');
  check(`axe ${label}`, res.length === 0, res.length ? `(${count} node: ${detail})` : '');
  if (res.length && verbose) {
    for (const v of res) {
      console.log(`      ${v.impact} ${v.id}: ${v.help}`);
      for (const n of v.nodes.slice(0, 4)) console.log(`        - ${n.target}\n          ${n.html}\n          ${n.why}`);
    }
  }
  return res;
}

async function newPage(theme, width, session) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  let blocked = [];
  if (session) ({ blocked } = await useAdminSession(page, await buildFixtures({ formId: FORM, eventId: EVENT }), {
    // Lucky draw on, so the doorprize view (with the participant table) can be audited too.
    overrideRow: (table, row) => (table === 'forms' && row.id === FORM ? { ...row, is_lucky_draw: true } : table === 'events' && row.id === EVENT ? { ...row, certificate_enabled: true } : row),
    // Issued certificate for the certificate page (read RPC answered locally)
    fakeRpc: { get_certificate: ({ p_registration_id }) => ({ data: [{ status: 'issued', registration_id: p_registration_id, participant_name: 'Peserta Uji 03', event_id: EVENT, event_title: 'Townhall IT APD', event_start: '2026-11-17T09:00', event_end: '2026-11-17T11:00', event_location: 'Auditorium Uji', checked_in_at: new Date().toISOString(), signer_name: 'Ketua Uji', signer_title: 'Culture Network Team' }] }) }
  }));
  return { page, errors, blocked };
}

const PUBLIC = [
  ['beranda', '/#home'], ['organisasi', '/#organisasi'], ['acara', '/#event'], ['detail acara', `/?event=${EVENT}#event`],
  ['galeri', '/#galeri'], ['kudos', '/#kudos'], ['aspirasi', '/#aspirasi'], ['faq', '/#faq'], ['privasi', '/#privasi'], ['aset', '/#assets'],
  ['formulir', '/#form'], ['isi formulir', `/?form=${FORM}#form`], ['login admin', '/admin']
];

try {
  if (only !== 'admin') {
    for (const [theme, width] of [['light', 1440], ['dark', 1440], ['light', 440], ['dark', 440]]) {
      const { page, errors } = await newPage(theme, width, false);
      for (const [name, path] of PUBLIC) {
        await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 45000 });
        await sleep(1200);
        await audit(page, `${name} (${theme} ${width})`);
      }
      check(`no page errors on public pages (${theme} ${width})`, errors.length === 0, JSON.stringify(errors));
      await page.close();
    }
  }

  if (only !== 'public') {
    for (const theme of ['light', 'dark']) {
      const { page, errors, blocked } = await newPage(theme, 1440, true);
      await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
      await page.waitForSelector('[data-admin-tab]', { timeout: 20000 }).catch(() => {});
      const tabs = await page.evaluate(() => [...document.querySelectorAll('aside [data-admin-tab]')].map(b => b.getAttribute('data-admin-tab')));
      for (const t of tabs) {
        await page.click(`aside [data-admin-tab="${t}"]`);
        await sleep(t === 'admins' ? 900 : 500);
        await audit(page, `admin tab ${t} (${theme})`);
      }
      const rowBtn = (text) => page.evaluate((x) => {
        const b = [...document.querySelectorAll('.admin-portal-wrapper section li button')].find(e => e.textContent.trim() === x && !e.disabled);
        b?.click(); return Boolean(b);
      }, text);
      for (const t of ['members', 'events', 'gallery', 'forms', 'divisions', 'assets']) {
        await page.click(`aside [data-admin-tab="${t}"]`);
        await sleep(400);
        await rowBtn('Edit');
        await page.waitForSelector('[role=dialog]', { timeout: 4000 }).catch(() => {});
        await sleep(300);
        await audit(page, `admin edit dialog ${t} (${theme})`);
        await page.keyboard.press('Escape');
        await sleep(300);
      }
      await page.click('aside [data-admin-tab="members"]');
      await sleep(400);
      await rowBtn('Hapus');
      await page.waitForSelector('[role=alertdialog]', { timeout: 4000 }).catch(() => {});
      await audit(page, `admin delete dialog (${theme})`);
      await page.keyboard.press('Escape');
      await sleep(300);
      await page.evaluate(() => [...document.querySelectorAll('main header button')].find(b => /LPJ/.test(b.textContent))?.click());
      await page.waitForSelector('.executive-report-modal', { timeout: 4000 }).catch(() => {});
      await audit(page, `admin LPJ report (${theme})`);
      await page.keyboard.press('Escape');
      await sleep(300);
      await page.goto(`${BASE}/?stats=${EVENT}`, { waitUntil: 'networkidle2', timeout: 45000 });
      await page.waitForSelector('#stats-title', { timeout: 20000 }).catch(() => {});
      await audit(page, `event statistics (${theme})`);
      await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Undian'))?.click());
      await page.waitForSelector('#draw-people-title', { timeout: 5000 }).catch(() => {});
      await audit(page, `event lucky draw + participants (${theme})`);
      await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Check-in'))?.click());
      await page.waitForSelector('#checkin-title', { timeout: 5000 }).catch(() => {});
      await audit(page, `event check-in (${theme})`);
      await page.goto(`${BASE}/?sertifikat=sub-uji-03#sertifikat`, { waitUntil: 'networkidle2', timeout: 45000 });
      await page.waitForSelector('#cert-verified', { timeout: 15000 }).catch(() => {});
      await sleep(800);
      await audit(page, `e-certificate (${theme})`);
      await page.goto(`${BASE}/#aspirasi`, { waitUntil: 'networkidle2', timeout: 45000 });
      await page.waitForSelector('#pulse-title', { timeout: 15000 }).catch(() => {});
      await audit(page, `aspirasi with open pulse survey (${theme})`);
      check(`no writes attempted (${theme})`, blocked.length === 0, JSON.stringify(blocked));
      check(`no page errors on admin pages (${theme})`, errors.length === 0, JSON.stringify(errors));
      await page.close();
    }
    for (const theme of ['light', 'dark']) {
      const { page, errors } = await newPage(theme, 440, true);
      await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
      await page.waitForSelector('[data-admin-menu-toggle]', { timeout: 20000 }).catch(() => {});
      await audit(page, `admin phone landing (${theme})`);
      await page.click('[data-admin-menu-toggle]');
      await page.waitForSelector('[role=dialog] [data-admin-tab]', { timeout: 5000 }).catch(() => {});
      await audit(page, `admin phone menu (${theme})`);
      check(`no page errors on admin phone (${theme})`, errors.length === 0, JSON.stringify(errors));
      await page.close();
    }
  }
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
