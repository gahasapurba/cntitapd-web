// Screenshots of the Admin Portal with a fake super-admin session and synthetic private data.
//   node scripts/ui/look-admin.mjs <folder> <light|dark> <width> [tab label prefix ...]
// Without tab labels only the landing view is captured; "all" captures every tab in the sidebar.
// "dialogs" captures the edit dialog of the first row on each tab with one, a delete dialog and the LPJ report
// (top and scrolled-to-bottom views).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const [out, theme = 'light', width = '1440', ...tabs] = process.argv.slice(2);
const PORT = 5191;

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs
const errors = [];
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
try {
  const fixtures = await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' });
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: Number(width), height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  const { blocked } = await useAdminSession(page, fixtures);
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 2500));
  await page.screenshot({ path: `${out}/admin-${theme}-${width}.png`, fullPage: true });
  // Tab buttons: new sidebar (data-admin-tab) or the old horizontal strip
  if (tabs[0] === 'dialogs') {
    const shot = async (name) => {
      await page.screenshot({ path: `${out}/dlg-${name}-${theme}-${width}-top.png` });
      const scrolled = await page.evaluate(() => { const b = document.querySelector('[role=dialog] > div.overflow-y-auto, [role=alertdialog] > div.overflow-y-auto'); if (!b || b.scrollHeight <= b.clientHeight) return false; b.scrollTop = b.scrollHeight; return true; });
      if (scrolled) { await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: `${out}/dlg-${name}-${theme}-${width}-end.png` }); }
    };
    const goTab = (id) => page.evaluate((t) => {
      const btn = document.querySelector(`aside [data-admin-tab="${t}"]`);
      if (btn) return btn.click();
      document.querySelector('[data-admin-menu-toggle]')?.click();
      setTimeout(() => document.querySelector(`[role=dialog] [data-admin-tab="${t}"]`)?.click(), 300);
    }, id);
    const rowBtn = (t) => page.evaluate((x) => [...document.querySelectorAll('.admin-portal-wrapper section li button')].find(b => b.textContent.trim() === x)?.click(), t);
    for (const t of ['members', 'roles', 'divisions', 'tenure', 'events', 'gallery', 'forms', 'kudos', 'assets', 'faqs', 'departments']) {
      await goTab(t); await new Promise(r => setTimeout(r, 900));
      await rowBtn('Edit'); await new Promise(r => setTimeout(r, 700));
      await shot(`edit-${t}`);
      await page.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 300));
    }
    await goTab('members'); await new Promise(r => setTimeout(r, 900));
    await rowBtn('Hapus'); await new Promise(r => setTimeout(r, 600));
    await shot('delete-members');
    await page.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 300));
    await page.evaluate(() => [...document.querySelectorAll('main header button')].find(b => /LPJ|Laporan/i.test(b.textContent))?.click());
    await new Promise(r => setTimeout(r, 700));
    await shot('lpj');
    await page.keyboard.press('Escape');
    tabs.length = 0;
  }
  const labels = await page.evaluate(() => [...document.querySelectorAll('[data-admin-tab], .admin-portal-wrapper .glass-panel button')].map(b => b.textContent.trim()).filter(Boolean));
  const wanted = tabs[0] === 'all' ? labels : labels.filter(l => tabs.some(t => l.toLowerCase().startsWith(t.toLowerCase())));
  for (const label of wanted) {
    await page.evaluate((l) => {
      const open = document.querySelector('[data-admin-menu-toggle]');
      const btn = [...document.querySelectorAll('[data-admin-tab], .admin-portal-wrapper .glass-panel button')].find(b => b.textContent.trim() === l);
      if (!btn && open) open.click();
      (btn || [...document.querySelectorAll('[data-admin-tab]')].find(b => b.textContent.trim() === l))?.click();
    }, label);
    await new Promise(r => setTimeout(r, 900));
    await page.screenshot({ path: `${out}/tab-${slug(label)}-${theme}-${width}.png`, fullPage: true });
  }
  console.log('tabs:', labels.length, '| captured:', wanted.length, '| blocked writes:', blocked.length ? blocked : 'none');
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
console.log('page errors:', errors.length ? errors : 'none');
