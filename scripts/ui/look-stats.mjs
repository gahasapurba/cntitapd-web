// Screenshots of the admin-only event statistics page with a fake admin session and synthetic data.
//   node scripts/ui/look-stats.mjs <folder> [light|dark] [width]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const [out, theme = 'light', width = '1440'] = process.argv.slice(2);
export const STATS_EVENT = 'evt-1794928132198'; // Townhall IT APD
export const STATS_FORM = 'form-1794929428146';
const PORT = 5189;

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs
const errors = [];
try {
  const fixtures = await buildFixtures({ formId: STATS_FORM, eventId: STATS_EVENT });
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: Number(width), height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  const { blocked } = await useAdminSession(page, fixtures, {
    overrideRow: (table, row) => (table === 'forms' && row.id === STATS_FORM ? { ...row, is_lucky_draw: true } : row)
  });
  await page.goto(`http://localhost:${PORT}/?stats=${STATS_EVENT}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 2500));
  await page.screenshot({ path: `${out}/stats-${theme}-${width}.png`, fullPage: true });
  const switched = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => /undian|lucky/i.test(x.textContent || ''));
    b?.click();
    return b?.textContent?.trim() || null;
  });
  await new Promise(r => setTimeout(r, 1200));
  if (switched) await page.screenshot({ path: `${out}/draw-${theme}-${width}.png`, fullPage: true });
  console.log('lucky draw tab:', switched, '| blocked writes:', blocked.length ? blocked : 'none');
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
console.log('page errors:', errors.length ? errors : 'none');
