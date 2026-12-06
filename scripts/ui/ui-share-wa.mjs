// WhatsApp share checks (read-only: a write request fails the run).
//   node scripts/ui/ui-share-wa.mjs
// Phone (touch, iPhone UA): the share sheet gets one image file + a caption with the link and no description.
// Desktop: wa.me opens with the caption and no image is built.
// navigator.share / canShare / window.open are stubbed, so nothing is actually sent.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5186;
const BASE = `http://localhost:${PORT}`;
const env = Object.fromEntries(fs.readFileSync(`${REPO}/.env`, 'utf8').split('\n')
  .filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const isWrite = (req) => {
  const u = req.url();
  if (u.includes('/storage/v1/object') && req.method() !== 'GET') return true;
  if (u.includes('/rest/v1/rpc/')) return /submit_|like_|pray_/.test(u);
  return u.includes('/rest/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method());
};
const rest = async (q) => (await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${q}`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` } })).json();

const STUB = () => {
  window.__shares = []; window.__opens = [];
  const fake = {
    canShare: (d) => Boolean(d && d.files && d.files.length),
    share: async (d) => { window.__shares.push({ text: d.text, files: (d.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })) }); }
  };
  Object.defineProperty(navigator, 'canShare', { value: fake.canShare, configurable: true });
  Object.defineProperty(navigator, 'share', { value: fake.share, configurable: true });
  window.open = (url) => { window.__opens.push(String(url)); return null; };
};

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

async function open(path, phone) {
  const page = await browser.newPage();
  const blocked = []; const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (req) => { if (isWrite(req)) { blocked.push(req.url()); return req.abort(); } req.continue(); });
  if (phone) {
    await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  } else {
    await page.setViewport({ width: 1440, height: 900 });
  }
  await page.evaluateOnNewDocument(STUB);
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 45000 });
  return { page, blocked, errors };
}
const clickButton = (page, text) => page.evaluate((t) => {
  const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && (x.innerText.trim() === t || x.getAttribute('aria-label')?.startsWith(t)));
  if (b) b.click();
  return Boolean(b);
}, text);
const waitShare = (page) => page.waitForFunction(() => window.__shares.length + window.__opens.length > 0, { timeout: 15000 }).catch(() => {});
const result = (page) => page.evaluate(() => ({ shares: window.__shares, opens: window.__opens }));

const [gal] = await rest('galleries?select=id,title,description,photos&order=date.desc&limit=1');
const [evt] = await rest('events?select=id,title,description&is_public=eq.true&limit=1');
const [form] = await rest('forms?select=id,title,description:subtitle&is_open=eq.true&limit=1');

const cases = [
  { name: 'galeri', path: `/?gallery=${gal?.id}#galeri`, button: 'WhatsApp', item: gal, image: 'image/' },
  { name: 'acara', path: `/?event=${evt?.id}#event`, button: 'Bagikan ke WhatsApp', item: evt, image: 'image/png' },
  { name: 'formulir', path: `/?form=${form?.id}#form`, button: 'Bagikan ke WhatsApp', item: form, image: 'image/png' }
];

try {
  for (const c of cases) {
    if (!c.item) { check(`${c.name}: data available`, false); continue; }
    const desc = String(c.item.description || '').trim().slice(0, 40);
    for (const phone of [true, false]) {
      const label = `${c.name} ${phone ? 'ponsel' : 'web'}`;
      const { page, blocked, errors } = await open(c.path, phone);
      await page.waitForFunction((t) => [...document.querySelectorAll('button')].some((x) => x.offsetParent && (x.innerText.trim() === t || x.getAttribute('aria-label')?.startsWith(t))), { timeout: 20000 }, c.button).catch(() => {});
      check(`${label}: share button visible`, await clickButton(page, c.button));
      await waitShare(page);
      const r = await result(page);
      if (phone) {
        const s = r.shares[0];
        check(`${label}: share sheet used (no wa.me)`, r.shares.length === 1 && r.opens.length === 0, JSON.stringify({ shares: r.shares.length, opens: r.opens.length }));
        check(`${label}: exactly one image attached`, s?.files?.length === 1 && s.files[0].type.startsWith(c.image) && s.files[0].size > 5000, JSON.stringify(s?.files));
        check(`${label}: caption has title + link`, Boolean(s?.text?.includes(c.item.title) && /https:\/\/cntitapd\.netlify\.app\/\?/.test(s.text)));
        check(`${label}: caption has no description`, !desc || !s?.text?.includes(desc));
      } else {
        const u = r.opens[0] || '';
        const text = decodeURIComponent(u.split('text=')[1] || '');
        check(`${label}: wa.me opened, no share sheet`, r.opens.length === 1 && u.startsWith('https://wa.me/?text=') && r.shares.length === 0);
        check(`${label}: text has title + link, no description`, text.includes(c.item.title) && text.includes('https://cntitapd.netlify.app/?') && (!desc || !text.includes(desc)));
      }
      check(`${label}: no JS errors, no writes`, errors.length === 0 && blocked.length === 0, JSON.stringify({ errors, blocked: blocked.length }));
      await page.close();
    }
  }
} finally {
  await browser.close();
  try { process.kill(-vite.pid); } catch { /* already gone */ }
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
