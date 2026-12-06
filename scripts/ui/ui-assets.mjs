// Assets page checks (read-only: a write request fails the run).
//   node scripts/ui/ui-assets.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5188;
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

try {
  const page = await browser.newPage();
  const blocked = []; const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (req) => { if (isWrite(req)) { blocked.push(req.url()); return req.abort(); } req.continue(); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/#assets`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('h1');

  check('page title', (await page.$eval('h1', e => e.textContent)) === 'Aset Culture Network Team');
  check('logo evolution shows both logos side by side', await page.evaluate(() =>
    document.querySelectorAll('section[aria-labelledby="logo-evolution"] figure img').length === 2));
  const links = await page.evaluate(() => [...document.querySelectorAll('main article a[download]')].map(a => ({ href: a.getAttribute('href'), name: a.getAttribute('download') })));
  check('every catalog card has a download link with a file name', links.length > 0 && links.every(l => l.href && l.name), JSON.stringify(links));
  const proxied = links.filter(l => l.href.startsWith('/storage-proxy/'));
  if (proxied.length) {
    const res = await page.evaluate(async (href) => { const r = await fetch(href, { method: 'GET' }); return { status: r.status, type: r.headers.get('content-type'), size: (await r.blob()).size }; }, proxied[0].href);
    check('storage-proxy download actually returns the file', res.status === 200 && res.size > 1000, JSON.stringify(res));
  }

  await page.type('#asset-search', 'zzzz-tidak-ada');
  await sleep(250);
  check('no-match search shows the empty state', await page.evaluate(() => document.body.innerText.includes('Tidak ada yang cocok')));
  await page.evaluate(() => [...document.querySelectorAll('main button')].find(b => b.textContent.trim() === 'Hapus filter')?.click());
  await sleep(250);
  check('clearing the filter brings the catalog back', await page.evaluate(() => document.querySelectorAll('main article').length > 0));
  check('search has a label', await page.evaluate(() => Boolean(document.querySelector('label[for="asset-search"]'))));
  check('no write request was attempted', blocked.length === 0, JSON.stringify(blocked));
  check('no page errors', errors.length === 0, JSON.stringify(errors));
  await page.close();

  const m = await browser.newPage();
  await m.setViewport({ width: 440, height: 900 });
  await m.goto(`${BASE}/#assets`, { waitUntil: 'networkidle2', timeout: 45000 });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('phone: no horizontal scroll', overflow <= 0, `(${overflow}px)`);
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
