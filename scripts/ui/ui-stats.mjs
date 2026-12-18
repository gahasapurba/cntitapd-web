// Event statistics & lucky draw checks with a fake admin session and synthetic registrants.
// The draw is really run; saving the winner (lucky_draws) is intercepted and aborted.
//   node scripts/ui/ui-stats.mjs [screenshot-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
import { launchBrowser } from './browserLaunch.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const out = process.argv[2];
const EVENT = 'evt-1794928132198';
const FORM = 'form-1794929428146';
const PORT = 5190;

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await launchBrowser(REPO);
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

async function openStats(width, fakeWrites = [], tweak = null) {
  const fixtures = await buildFixtures({ formId: FORM, eventId: EVENT });
  if (tweak) tweak(fixtures);
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  const { blocked, faked } = await useAdminSession(page, fixtures, {
    fakeWrites,
    overrideRow: (table, row) => (table === 'forms' && row.id === FORM ? { ...row, is_lucky_draw: true } : row)
  });
  await page.goto(`http://localhost:${PORT}/?stats=${EVENT}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('#stats-title', { timeout: 20000 }).catch(() => {});
  return { page, errors, blocked, faked, fixtures };
}
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="registrants-title"] tbody tr')].map(r => r.cells[1]?.textContent.trim()));

try {
  const { page, errors, blocked, fixtures } = await openStats(1440);
  check('admin-only stats page opens with the event hero', (await page.$eval('#stats-title', e => e.textContent).catch(() => '')) === 'Townhall IT APD');
  const hero = await page.evaluate(() => document.querySelector('section[aria-labelledby="stats-title"]')?.innerText || '');
  check('hero shows registered, present and target separately, quota apart', /Peserta terdaftar \(belum hadir\)\s+\d+/.test(hero) && /Peserta yang sudah hadir\s+\d+/.test(hero) && /Target peserta yang hadir/.test(hero) && hero.includes('Kuota pendaftaran 160 orang') && !hero.includes('/ 160'), JSON.stringify(hero.slice(0, 120)));

  const bars = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="dist-title"] li')].map(li => Number(li.querySelector('strong')?.textContent || 0)));
  check('distribution lists every answered option', bars.length > 1, `(${bars.length} bars)`);
  check('distribution is sorted largest first', bars.every((v, i) => i === 0 || bars[i - 1] >= v), JSON.stringify(bars));

  check('registrant table shows the first page of synthetic rows', (await rows(page)).length === 10);
  const sortBtn = 'section[aria-labelledby="registrants-title"] thead th:nth-child(2) button';
  await page.click(sortBtn);
  await sleep(200);
  const sort1 = await page.$eval('section[aria-labelledby="registrants-title"] thead th:nth-child(2)', th => th.getAttribute('aria-sort'));
  const first1 = (await rows(page))[0];
  await page.click(sortBtn);
  await sleep(200);
  const sort2 = await page.$eval('section[aria-labelledby="registrants-title"] thead th:nth-child(2)', th => th.getAttribute('aria-sort'));
  const first2 = (await rows(page))[0];
  check('column header sorts by keyboard-reachable button with aria-sort', sort1 !== 'none' && sort2 !== sort1 && first1 !== first2, JSON.stringify({ sort1, first1, sort2, first2 }));

  await page.type('#registrant-search', 'Peserta Uji 03');
  await sleep(300);
  const found = await rows(page);
  check('search narrows the table', found.length === 1 && found[0] === 'Peserta Uji 03', JSON.stringify(found));
  await page.evaluate(() => { const i = document.querySelector('#registrant-search'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  await page.evaluate(() => document.querySelector('nav[aria-label="Halaman pendaftar"] button[aria-label="Halaman berikutnya"]')?.click());
  await sleep(200);
  check('pagination moves to page 2', (await rows(page)).length === fixtures.submissions.length - 10);

  // Lucky draw
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Undian'))?.click());
  await page.waitForSelector('#draw-title', { timeout: 5000 }).catch(() => {});
  check('lucky draw view opens', Boolean(await page.$('#draw-title')));
  const labels = await page.evaluate(() => ['draw-prize', 'draw-count', 'draw-field'].every(id => document.querySelector(`label[for="${id}"]`)));
  check('draw controls have labels', labels);
  if (out) await page.screenshot({ path: `${out}/draw-before.png`, fullPage: true });
  const before = blocked.length;
  await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="draw-title"] button')].find(b => /Undi \d+ pemenang/.test(b.textContent))?.click());
  await sleep(800);
  const rolling = await page.evaluate(() => document.querySelector('section[aria-labelledby="draw-title"] [aria-live="polite"]')?.innerText || '');
  check('draw starts rolling with a countdown', /Mengacak/.test(rolling), JSON.stringify(rolling.slice(0, 60)));
  for (let i = 0; i < 30 && !(await page.$('[role=dialog], [role=alertdialog]')); i++) await sleep(500);
  await sleep(500);
  const dlg = await page.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText || '');
  check('failed save: winner dialog warns instead of congratulating', /belum tersimpan/i.test(dlg) && !/Selamat kepada pemenang/i.test(dlg) && /Peserta Uji \d\d/.test(dlg), JSON.stringify(dlg.slice(0, 160)));
  if (out) await page.screenshot({ path: `${out}/draw-failed.png` });
  const attempted = blocked.slice(before);
  check('saving the winner was attempted only on lucky_draws, and aborted', attempted.length > 0 && attempted.every(b => /lucky_draws/.test(b)), JSON.stringify(attempted));
  const n1 = blocked.length;
  await page.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].find(b => b.textContent.includes('Coba simpan lagi'))?.click());
  await sleep(1500);
  check('failed save: "Coba simpan lagi" retries the save', blocked.length > n1 && blocked.slice(n1).every(b => /lucky_draws/.test(b)), JSON.stringify(blocked.slice(n1)));
  await page.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].find(b => b.textContent.includes('Tutup tanpa menyimpan'))?.click());
  await sleep(300);
  check('failed save: "Tutup tanpa menyimpan" closes the dialog', !(await page.$('[role=dialog], [role=alertdialog]')));
  check('no other write request was attempted', blocked.slice(0, before).length === 0, JSON.stringify(blocked.slice(0, before)));
  check('no page errors (desktop)', errors.length === 0, JSON.stringify(errors));
  await page.close();

  const ok = await openStats(1440, ['lucky_draws']);
  await ok.page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Undian'))?.click());
  await ok.page.waitForSelector('#draw-title', { timeout: 5000 }).catch(() => {});
  await ok.page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="draw-title"] button')].find(b => /Undi \d+ pemenang/.test(b.textContent))?.click());
  for (let i = 0; i < 30 && !(await ok.page.$('[role=dialog]')); i++) await sleep(500);
  await sleep(800);
  const okDlg = await ok.page.evaluate(() => ({ text: document.querySelector('[role=dialog]')?.innerText || '', buttons: [...document.querySelectorAll('[role=dialog] button')].map(b => b.textContent.trim()) }));
  check('saved: dialog congratulates and offers Tutup', /Selamat kepada pemenang/i.test(okDlg.text) && okDlg.buttons.includes('Tutup') && !/belum tersimpan/i.test(okDlg.text), JSON.stringify(okDlg.buttons));
  check('saved: the write was answered locally (nothing reached the server)', ok.faked.length > 0 && ok.faked.every(f => f.table === 'lucky_draws') && ok.blocked.length === 0, JSON.stringify({ faked: ok.faked, blocked: ok.blocked }));
  if (out) await ok.page.screenshot({ path: `${out}/draw-saved.png` });
  await ok.page.keyboard.press('Escape');
  await sleep(300);
  check('saved: Escape closes the winner dialog', !(await ok.page.$('[role=dialog]')));
  check('no page errors (saved path)', ok.errors.length === 0, JSON.stringify(ok.errors));
  await ok.page.close();

  // Fase 4C-1: exclude registrants from the draw (sub-uji-02 starts excluded, as stored in the database)
  const ex = await openStats(1440, ['submissions'], (f) => { f.submissions[1].draw_excluded = true; f.submissions[1].draw_excluded_at = new Date().toISOString(); });
  await ex.page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => b.textContent.includes('Undian'))?.click());
  await ex.page.waitForSelector('#draw-people-title', { timeout: 5000 }).catch(() => {});
  const tiles = () => ex.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('section[aria-labelledby="draw-title"] .grid > div')].map(d => [d.children[0]?.textContent, Number(d.children[1]?.textContent)])));
  const t0 = await tiles();
  check('exclusion: stored exclusion is read (14 registrants, 1 excluded, 13 ready)', t0.Pendaftar === 14 && t0.Dikecualikan === 1 && t0['Siap diundi'] === 13, JSON.stringify(t0));
  const people = () => ex.page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="draw-people-title"] tbody tr')].map(r => ({ name: r.cells[1]?.querySelector('span')?.textContent, status: r.cells[3]?.firstElementChild?.textContent, since: r.cells[3]?.querySelector('span.block')?.textContent || '' })));
  const p0 = await people();
  check('exclusion: participant table lists 10 per page with status chips', p0.length === 10 && p0.find(p => p.name === 'Peserta Uji 02')?.status === 'Dikecualikan', JSON.stringify(p0.slice(0, 3)));
  check('exclusion: every checkbox and action button has an accessible name', await ex.page.evaluate(() =>
    [...document.querySelectorAll('section[aria-labelledby="draw-people-title"] input[type=checkbox], section[aria-labelledby="draw-people-title"] tbody button')].every(e => (e.getAttribute('aria-label') || '').length > 5)));
  // select two people, exclude them in one go
  for (const n of ['Peserta Uji 03', 'Peserta Uji 04']) await ex.page.click(`section[aria-labelledby="draw-people-title"] input[aria-label="Pilih ${n}"]`);
  await ex.page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Aksi untuk peserta terpilih"] button')].find(b => /Kecualikan dari undian/.test(b.textContent))?.click());
  for (let i = 0; i < 20 && !ex.faked.some(f => f.table === 'submissions'); i++) await sleep(250);
  await sleep(400);
  const w1 = ex.faked.filter(f => f.table === 'submissions');
  const rowsSent = w1.flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('exclusion: bulk exclude saves exactly the two picked registrations with draw_excluded=true and a timestamp',
    rowsSent.length === 2 && rowsSent.every(r => r.draw_excluded === true && r.draw_excluded_at) && rowsSent.map(r => r.id).sort().join() === 'sub-uji-03,sub-uji-04', JSON.stringify(rowsSent.map(r => [r.id, r.draw_excluded])));
  const t1 = await tiles();
  check('exclusion: ready-to-draw count drops to 11 and the max winners follows', t1.Dikecualikan === 3 && t1['Siap diundi'] === 11 &&
    (await ex.page.$eval('#draw-count', e => e.max)) === '11', JSON.stringify(t1));
  check('exclusion: confirmation is announced', /2 peserta dikecualikan/.test(await ex.page.$eval('section[aria-labelledby="draw-people-title"] [role=status]', e => e.textContent)));
  // filter "Dikecualikan", then return one person with the row button
  await ex.page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring status peserta"] button')].find(b => /^Dikecualikan/.test(b.textContent))?.click());
  await sleep(300);
  const onlyEx = await people();
  check('exclusion: filter shows only the excluded', onlyEx.length === 3 && onlyEx.every(p => p.status === 'Dikecualikan' && p.since.startsWith('sejak ')), JSON.stringify(onlyEx));
  const nFaked = ex.faked.length;
  await ex.page.click('section[aria-labelledby="draw-people-title"] button[aria-label="Ikutkan lagi Peserta Uji 02 dalam undian"]');
  for (let i = 0; i < 20 && ex.faked.length === nFaked; i++) await sleep(250);
  await sleep(300);
  const back = ex.faked.slice(nFaked).flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('exclusion: "Ikutkan lagi" saves draw_excluded=false and clears the timestamp', back.length === 1 && back[0].id === 'sub-uji-02' && back[0].draw_excluded === false && back[0].draw_excluded_at === null, JSON.stringify(back));
  check('exclusion: ready count back to 12', (await tiles())['Siap diundi'] === 12);
  // search
  await ex.page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring status peserta"] button')].find(b => /^Semua/.test(b.textContent))?.click());
  await ex.page.type('#draw-people-search', 'Uji 07');
  await sleep(300);
  const found7 = await people();
  check('exclusion: search narrows the participant table', found7.length === 1 && found7[0].name === 'Peserta Uji 07', JSON.stringify(found7));
  if (out) await ex.page.screenshot({ path: `${out}/draw-exclusion.png`, fullPage: true });
  check('exclusion: only submissions were written, nothing reached the server', ex.faked.every(f => f.table === 'submissions') && ex.blocked.length === 0, JSON.stringify(ex.blocked));
  check('no page errors (exclusion)', ex.errors.length === 0, JSON.stringify(ex.errors));
  await ex.page.close();

  const m = await openStats(440);
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('phone: no page-level horizontal scroll (the table scrolls inside its card)', overflow <= 0, `(${overflow}px)`);
  const barWidth = await m.page.evaluate(() => document.querySelector('section[aria-labelledby="dist-title"] li span[aria-hidden="true"]')?.getBoundingClientRect().width || 0);
  check('phone: distribution bars use the full card width', barWidth > 250, `(${Math.round(barWidth)}px)`);
  check('no page errors (phone)', m.errors.length === 0, JSON.stringify(m.errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
