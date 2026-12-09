// A tab left open across a deploy (src/lib/staleChunk.ts). Simulates a real deploy on the production build:
// the first page load gets "old" HTML whose entry bundle asks for an AdminPortal chunk that no longer exists;
// it is answered like Netlify does (index.html, text/html, 200). The page must reload itself once, get the
// new HTML and show the admin login instead of "Terjadi Kendala Memuat Halaman".
// Runs in every browser (BROWSER=chrome|webkit|android, see browserLaunch.mjs); desktop and phone.
// The first WebKit run (9 Des) found Safari's own message ("'text/html' is not a valid JavaScript MIME type").
//   node scripts/ui/ui-stale-chunk.mjs [--no-build]
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { guardStorage } from './storageGuard.mjs';
import { launchBrowser } from './browserLaunch.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const PORT = 5201;
const BASE = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((r) => preview.stdout.on('data', (d) => { if (String(d).includes('Local')) r(); }));
const browser = await launchBrowser(REPO);
guardStorage(browser);

async function run(width, label) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  let docs = 0;
  let stale = 0;
  page.on('request', async (req) => {
    const url = req.url();
    if (!url.startsWith(BASE)) return req.continue();
    try {
      if (req.resourceType() === 'document' && ++docs === 1) {
        const res = await fetch(url);
        const html = (await res.text()).replace(/(\/assets\/index-[\w-]+\.js)/, '$1?old=1');
        return req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      }
      if (url.includes('?old=1')) {
        const res = await fetch(url.replace('?old=1', ''));
        const js = (await res.text()).replace(/AdminPortal-[\w-]+\.js/g, 'AdminPortal-OLDDEPLOY.js');
        return req.respond({ status: 200, contentType: 'text/javascript', body: js });
      }
      if (url.includes('AdminPortal-OLDDEPLOY.js')) {
        stale++;
        return req.respond({ status: 200, contentType: 'text/html; charset=UTF-8', headers: { 'cache-control': 'public,max-age=0,must-revalidate' }, body: '<!doctype html><html></html>' });
      }
    } catch { /* fall through */ }
    return req.continue();
  });
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('input[type="email"]', { timeout: 20000 }).catch(() => {});
  await sleep(500);
  const text = await page.evaluate(() => document.body.innerText);
  check(`${label}: the stale chunk makes the page reload once to the new version`, stale === 1 && docs === 2, `(stale ${stale}, page loads ${docs})`);
  check(`${label}: after the reload the admin login shows, not the error screen`, /Email Admin/.test(text) && !/Kendala Memuat/.test(text));
  await page.close();
}

try {
  await run(1366, 'web');
  await run(390, 'phone');
} finally {
  await browser.close();
  try { process.kill(-preview.pid); } catch { /* gone */ }
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
