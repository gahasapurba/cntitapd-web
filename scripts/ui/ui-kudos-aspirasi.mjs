// Kudos and Aspirasi page checks (read-only: likes are never clicked, confirm dialogs are never
// accepted, and any write request fails the run).
//   node scripts/ui/ui-kudos-aspirasi.mjs [screenshot-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readdirSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const out = process.argv[2];
const PORT = 5185;
const BASE = `http://localhost:${PORT}`;

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const isWrite = (req) => {
  const u = req.url();
  if (u.includes('/storage/v1/object') && req.method() !== 'GET') return true;
  if (u.includes('/rest/v1/rpc/')) return /submit_|like_|pray_/.test(u);
  return u.includes('/rest/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method());
};

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs
const downloads = mkdtempSync(join(tmpdir(), 'cnt-kudos-'));

async function open(path, width) {
  const page = await browser.newPage();
  const blocked = []; const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (req) => { if (isWrite(req)) { blocked.push(req.url()); return req.abort(); } req.continue(); });
  await page.setViewport({ width, height: 900 });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('h1', { timeout: 20000 });
  return { page, blocked, errors };
}
const setValue = (page, sel, value) => page.evaluate((s, v) => {
  const el = document.querySelector(s);
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, sel, value);
const clickText = (page, text) => page.evaluate((t) => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === t); b?.click(); return Boolean(b); }, text);

try {
  // ---------- Kudos ----------
  const k = await open('/#kudos', 1440);
  const nav = await k.page.evaluate(() => [...document.querySelectorAll('header nav button, header nav a')].map(e => e.textContent.trim()));
  check('header lists Kudos and Aspirasi as separate pages', nav.includes('Kudos') && nav.includes('Aspirasi'), JSON.stringify(nav));
  check('kudos page title', (await k.page.$eval('h1', e => e.textContent)) === 'Kudos untuk rekan kerja');

  await k.page.evaluate(() => [...document.querySelectorAll('input[name="kudos-value"]')].find(i => i.value === 'Kompak')?.click());
  await sleep(150);
  check('value picker selects Kompak and shows its meaning', await k.page.evaluate(() =>
    document.querySelector('input[name="kudos-value"][value="Kompak"]').checked && document.body.innerText.includes('Solid bergerak bersama dan saling melengkapi menuju satu tujuan')));

  await k.page.click('form button[type=submit]');
  await sleep(300);
  const invalid = await k.page.evaluate(() => [...document.querySelectorAll('form [aria-invalid="true"]')].map(e => e.id));
  check('empty kudos marks sender, recipient and message invalid', invalid.length === 3, JSON.stringify(invalid));
  check('no confirm dialog for an invalid kudos', await k.page.evaluate(() => !document.querySelector('[role=dialog]')));

  await setValue(k.page, '#kudos-sender', 'UJI OTOMATIS pengirim');
  await setValue(k.page, '#kudos-recipient', 'UJI OTOMATIS penerima');
  await setValue(k.page, '#kudos-message', 'UJI OTOMATIS pesan apresiasi');
  await k.page.click('form button[type=submit]');
  await k.page.waitForSelector('[role=dialog]', { timeout: 5000 }).catch(() => {});
  const dlg = await k.page.evaluate(() => document.querySelector('[role=dialog]')?.innerText || '');
  check('valid kudos opens the confirm dialog with the answers', /Kirim kudos ini\?/.test(dlg) && dlg.includes('UJI OTOMATIS penerima') && dlg.includes('Kompak'));
  if (out) await k.page.screenshot({ path: `${out}/kudos-confirm.png` });
  await k.page.keyboard.press('Escape');
  await sleep(300);
  check('Escape closes the kudos dialog without sending', await k.page.evaluate(() => !document.querySelector('[role=dialog]')));

  // Distribution bar as filter
  const total = await k.page.evaluate(() => document.querySelectorAll('#kudos-wall article').length);
  if (total > 0) {
    const used = await k.page.evaluate(() => document.querySelector('#kudos-wall article [class*="rounded-full"]')?.textContent?.trim());
    await k.page.evaluate((v) => [...document.querySelectorAll('section[aria-labelledby="kudos-values"] button')].find(b => b.textContent.startsWith(v))?.click(), used);
    await sleep(250);
    const filtered = await k.page.evaluate(() => ({ title: document.querySelector('#kudos-wall-title')?.textContent, select: document.querySelector('#kudos-filter').value }));
    check('clicking a value bar filters the wall', filtered.select === used, JSON.stringify({ used, ...filtered }));
    await k.page.evaluate((v) => [...document.querySelectorAll('section[aria-labelledby="kudos-values"] button')].find(b => b.textContent.startsWith(v))?.click(), used);
    await sleep(250);
    check('clicking it again clears the filter', await k.page.evaluate(() => document.querySelector('#kudos-filter').value === 'all'));

    // Card download (desktop path = direct PNG download)
    const cdp = await k.page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
    await k.page.evaluate(() => [...document.querySelectorAll('#kudos-wall button')].find(b => b.textContent.includes('Kartu'))?.click());
    let png = null;
    for (let i = 0; i < 30 && !png; i++) {
      await sleep(400);
      const f = readdirSync(downloads).find(n => n.endsWith('.png'));
      if (f) png = { name: f, kb: Math.round(statSync(join(downloads, f)).size / 1024) };
    }
    check('kudos card downloads as a PNG', Boolean(png && png.kb > 20), JSON.stringify(png));
    const like = await k.page.evaluate(() => [...document.querySelectorAll('#kudos-wall button[aria-pressed]')].map(b => b.textContent.trim())[0]);
    check('like button exposes state and count (not clicked: it writes)', /^Apresiasi: \d+$/.test(like || ''), `(${like})`);
  }
  // Fase 4B: monthly Kudos Champion (WIB month)
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const wib = new Date(Date.now() + 7 * 3600 * 1000);
  const monthText = `${MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
  const monthly = await k.page.evaluate(() => {
    const sec = document.querySelector('section[aria-labelledby="kudos-monthly"]');
    return sec ? { title: document.getElementById('kudos-monthly')?.textContent, text: sec.innerText, history: [...sec.querySelectorAll('ul button')].map(b => b.textContent) } : null;
  });
  check('monthly Kudos Champion names the current WIB month', Boolean(monthly) && monthly.title === `Kudos Champion ${monthText}`, JSON.stringify(monthly?.title));
  if (monthly && /Belum ada kudos bulan ini/.test(monthly.text)) {
    await k.page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="kudos-monthly"] button')].find(b => b.textContent.includes('Kirim kudos'))?.click());
    await sleep(900);
    check('empty month: "Kirim kudos" moves focus to the kudos form', await k.page.evaluate(() => document.activeElement?.id === 'kudos-sender'));
  }
  if (monthly?.history.length) {
    const name = await k.page.evaluate(() => document.querySelector('section[aria-labelledby="kudos-monthly"] ul button strong')?.textContent);
    await k.page.evaluate(() => document.querySelector('section[aria-labelledby="kudos-monthly"] ul button')?.click());
    await sleep(500);
    check('previous champion button filters the wall by that name', await k.page.evaluate((n) => [...document.querySelectorAll('main input[type=search], main input')].some(i => i.value === n), name), JSON.stringify(name));
  }
  const unlabeled = await k.page.evaluate(() => [...document.querySelectorAll('main input:not([type=radio]), main select, main textarea')].filter(el => !document.querySelector(`label[for="${el.id}"]`)).length);
  check('kudos inputs have labels', unlabeled === 0);
  check('no write request on kudos', k.blocked.length === 0, JSON.stringify(k.blocked));
  check('no page errors on kudos', k.errors.length === 0, JSON.stringify(k.errors));
  await k.page.close();

  // ---------- Aspirasi ----------
  const a = await open('/#aspirasi', 1440);
  check('aspirasi page title', (await a.page.$eval('h1', e => e.textContent)) === 'Aspirasi & ide budaya');
  const tile = await a.page.evaluate(() => {
    const b = document.querySelector('[role=group][aria-label="Saring menurut status"] button');
    const label = b?.querySelector('span span:last-child')?.textContent;
    b?.click();
    return label;
  });
  await sleep(250);
  const afterTile = await a.page.evaluate(() => ({
    pressed: document.querySelector('[role=group][aria-label="Saring menurut status"] button')?.getAttribute('aria-pressed'),
    segmented: [...document.querySelectorAll('[role=group][aria-label="Status usulan"] button')].find(b => b.getAttribute('aria-pressed') === 'true')?.textContent
  }));
  check('status tile filters the board', afterTile.pressed === 'true' && afterTile.segmented === tile, JSON.stringify({ tile, ...afterTile }));
  await a.page.click('form button[type=submit]');
  await sleep(300);
  const aInvalid = await a.page.evaluate(() => [...document.querySelectorAll('form [aria-invalid="true"]')].map(e => e.id));
  check('empty usulan marks title and description invalid', aInvalid.length === 2, JSON.stringify(aInvalid));
  await setValue(a.page, '#idea-title', 'UJI OTOMATIS judul');
  await setValue(a.page, '#idea-desc', 'UJI OTOMATIS deskripsi usulan yang cukup panjang');
  await a.page.click('form button[type=submit]');
  await a.page.waitForSelector('[role=dialog]', { timeout: 5000 }).catch(() => {});
  const aDlg = await a.page.evaluate(() => document.querySelector('[role=dialog]')?.innerText || '');
  check('valid usulan opens the confirm dialog (sender shown as Anonim)', /Kirim usulan ini\?/.test(aDlg) && aDlg.includes('Anonim') && aDlg.includes('UJI OTOMATIS judul'));
  await a.page.keyboard.press('Escape');
  await sleep(300);
  check('Escape closes the usulan dialog without sending', await a.page.evaluate(() => !document.querySelector('[role=dialog]')));
  check('no write request on aspirasi', a.blocked.length === 0, JSON.stringify(a.blocked));
  check('no page errors on aspirasi', a.errors.length === 0, JSON.stringify(a.errors));
  await a.page.close();

  // ---------- Home → Aspirasi, phones ----------
  const h = await open('/#home', 1440);
  const went = await clickText(h.page, 'Sampaikan ide →');
  await sleep(600);
  check('home "Sampaikan ide" opens the Aspirasi page', went && (await h.page.evaluate(() => location.hash)) === '#aspirasi');
  await h.page.close();
  for (const path of ['/#kudos', '/#aspirasi']) {
    const m = await open(path, 440);
    const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`phone ${path}: no horizontal scroll`, overflow <= 0, `(${overflow}px)`);
    await m.page.close();
  }
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
  rmSync(downloads, { recursive: true, force: true });
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
