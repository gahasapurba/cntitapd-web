// Kudos moderation (Fase 4C-2): admin approves / hides kudos and switches review-before-publish on;
// visitors then see the "waiting for review" message, and server errors (rate limit) are explained.
// Fake admin session: the kudos row from the public table is shown as "pending"; writes to kudos and
// page_settings and the submit_kudos RPC are answered locally, so nothing reaches Supabase.
//   node scripts/ui/ui-moderation.mjs [screenshot-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5196;
const out = process.argv[2];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const setValue = (page, sel, value) => page.evaluate((s, v) => {
  const el = document.querySelector(s);
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, sel, value);
const kudosRows = (page) => page.evaluate(() => [...document.querySelectorAll('#admin-kudos section[aria-labelledby="admin-kudos-list"] li')]
  .map(li => ({ text: li.innerText, buttons: [...li.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent.trim()) })));
const clickRowAction = (page, prefix) => page.evaluate((p) => {
  const b = [...document.querySelectorAll('#admin-kudos li button')].find(x => (x.getAttribute('aria-label') || '').startsWith(p));
  b?.click(); return Boolean(b);
}, prefix);

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  let rpcMode = 'ok';
  const { blocked, faked } = await useAdminSession(page, await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' }), {
    overrideRow: (table, row) => (table === 'kudos' ? { ...row, status: 'pending' } : row),
    fakeWrites: ['kudos', 'page_settings'],
    fakeRpc: { submit_kudos: () => (rpcMode === 'ok' ? { data: 'kd-uji-otomatis-1' } : { error: 'RATE_LIMITED' }) }
  });
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('aside [data-admin-tab]', { timeout: 20000 });
  check('summary tile mentions the kudos waiting for review', /1 menunggu tinjauan/.test(await page.evaluate(() => document.querySelector('section[aria-label^="Ringkasan"]')?.innerText || '')));
  await page.click('aside [data-admin-tab="kudos"]');
  await sleep(500);

  const sw = await page.evaluate(() => { const b = [...document.querySelectorAll('#admin-kudos [role=switch]')].find(x => /Tinjau kudos sebelum tayang/.test(x.textContent)); return b ? b.getAttribute('aria-checked') : null; });
  check('moderation switch is present and off by default (no setting stored)', sw === 'false', String(sw));
  const segs = await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring status kudos"] button')].map(b => b.textContent.trim()));
  check('status filter shows counts per status', JSON.stringify(segs) === JSON.stringify(['Semua (1)', 'Menunggu tinjauan (1)', 'Tayang (0)', 'Disembunyikan (0)']), JSON.stringify(segs));
  const [row0] = await kudosRows(page);
  check('pending kudos shows a status chip and Approve / Hide actions with full names', Boolean(row0) && /Menunggu tinjauan/.test(row0.text) &&
    row0.buttons.some(b => /^Setujui kudos dari .+ untuk .+/.test(b)) && row0.buttons.some(b => /^Sembunyikan kudos dari/.test(b)), JSON.stringify(row0?.buttons));
  if (out) await page.screenshot({ path: `${out}/moderation-pending.png`, fullPage: true });

  await clickRowAction(page, 'Setujui kudos');
  for (let i = 0; i < 20 && !faked.some(f => f.table === 'kudos'); i++) await sleep(200);
  await sleep(300);
  const approve = faked.filter(f => f.table === 'kudos').flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('approve saves status=published with a moderation time', approve.length === 1 && approve[0].status === 'published' && Boolean(approve[0].moderated_at), JSON.stringify(approve.map(r => [r.id, r.status])));
  const [row1] = await kudosRows(page);
  check('approved kudos loses the chip and offers only Hide', !/Menunggu tinjauan/.test(row1.text) && !row1.buttons.some(b => /^Setujui/.test(b)) && row1.buttons.some(b => /^Sembunyikan/.test(b)));

  const n1 = faked.length;
  await clickRowAction(page, 'Sembunyikan kudos');
  for (let i = 0; i < 20 && faked.length === n1; i++) await sleep(200);
  await sleep(300);
  const hide = faked.slice(n1).flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('hide saves status=hidden', hide.length === 1 && hide[0].status === 'hidden', JSON.stringify(hide.map(r => r.status)));
  const [row2] = await kudosRows(page);
  check('hidden kudos offers "Tayangkan lagi"', /Disembunyikan/.test(row2.text) && row2.buttons.some(b => /^Tayangkan lagi kudos/.test(b)));

  const n2 = faked.length;
  await page.evaluate(() => [...document.querySelectorAll('#admin-kudos [role=switch]')].find(x => /Tinjau kudos sebelum tayang/.test(x.textContent))?.click());
  for (let i = 0; i < 20 && faked.length === n2; i++) await sleep(200);
  await sleep(300);
  const setting = faked.slice(n2).find(f => f.table === 'page_settings');
  const settingRow = Array.isArray(setting?.body) ? setting.body[0] : setting?.body;
  check('switching review on stores page_settings kudos_moderation = {mode:"pre"}', settingRow?.key === 'kudos_moderation' && settingRow?.value?.mode === 'pre', JSON.stringify(settingRow));
  check('switch now reads on', await page.evaluate(() => [...document.querySelectorAll('#admin-kudos [role=switch]')].find(x => /Tinjau kudos sebelum tayang/.test(x.textContent))?.getAttribute('aria-checked')) === 'true');

  // Public Kudos page (in-app navigation keeps the admin's state)
  await page.evaluate(() => [...document.querySelectorAll('header a, header button')].find(a => a.textContent.trim() === 'Kudos')?.click());
  await page.waitForSelector('#kudos-sender', { timeout: 8000 }).catch(() => {});
  await sleep(600);
  const wall = await page.evaluate(() => document.body.innerText);
  const hiddenMsg = (row0.text.match(/"([^"]{12,})"/) || [])[1] || '';
  check('public page does not show the hidden kudos, even to a signed-in admin', hiddenMsg.length > 12 && !wall.includes(hiddenMsg) && /Kudos|apresiasi/i.test(wall), JSON.stringify(hiddenMsg.slice(0, 40)));
  await setValue(page, '#kudos-sender', 'UJI OTOMATIS pengirim');
  await setValue(page, '#kudos-recipient', 'UJI OTOMATIS penerima');
  await setValue(page, '#kudos-message', 'UJI OTOMATIS pesan moderasi');
  await page.click('form button[type=submit]');
  await page.waitForSelector('[role=dialog]', { timeout: 5000 }).catch(() => {});
  check('confirm dialog says the kudos appears after review', /setelah ditinjau pengurus/.test(await page.evaluate(() => document.querySelector('[role=dialog]')?.innerText || '')));
  await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find(b => /Ya, kirim/.test(b.textContent))?.click());
  for (let i = 0; i < 20 && !faked.some(f => f.rpc === 'submit_kudos'); i++) await sleep(200);
  await sleep(600);
  const sent = faked.find(f => f.rpc === 'submit_kudos');
  check('kudos goes through submit_kudos with the form values', sent?.body?.p_recipient === 'UJI OTOMATIS penerima' && sent?.body?.p_category, JSON.stringify(sent?.body));
  const after = await page.evaluate(() => document.body.innerText);
  check('success message says it waits for review', /akan tampil di dinding apresiasi setelah ditinjau pengurus/.test(after));
  check('the pending kudos is not added to the public wall', !/UJI OTOMATIS pesan moderasi/.test(after) && !/UJI OTOMATIS penerima/.test(after));
  if (out) await page.screenshot({ path: `${out}/moderation-sent.png` });

  rpcMode = 'limited';
  await sleep(4200); // let the success notice clear
  await setValue(page, '#kudos-sender', 'UJI OTOMATIS pengirim');
  await setValue(page, '#kudos-recipient', 'UJI OTOMATIS penerima 2');
  await setValue(page, '#kudos-message', 'UJI OTOMATIS pesan kedua');
  await page.click('form button[type=submit]');
  await page.waitForSelector('[role=dialog]', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find(b => /Ya, kirim/.test(b.textContent))?.click());
  await sleep(1200);
  const limited = await page.evaluate(() => ({ text: document.body.innerText, dialog: Boolean(document.querySelector('[role=dialog]')) }));
  check('rate limit from the server is explained in Indonesian and the dialog closes', /Batas kiriman dari jaringan ini sudah tercapai/.test(limited.text) && !limited.dialog);
  check('form keeps the typed values after a rejected send', (await page.$eval('#kudos-message', e => e.value)) === 'UJI OTOMATIS pesan kedua');

  check('nothing reached the server (all writes faked or none)', blocked.length === 0, JSON.stringify(blocked));
  check('no page errors', errors.length === 0, JSON.stringify(errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
