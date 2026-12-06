// Pulse survey / eNPS (Fase 4C-5): admin dashboard + survey management, and the public anonymous form.
// Fake admin session with synthetic surveys and answers (adminSession fixtures); writes to pulse_surveys
// and the submit_pulse RPC are answered locally, so nothing reaches Supabase.
//   node scripts/ui/ui-pulse.mjs [screenshot-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const out = process.argv[2];
const PORT = 5198;
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (cond, n = 25) => { for (let i = 0; i < n && !(await cond()); i++) await sleep(200); };

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const setValue = (page, sel, value) => page.evaluate((s, v) => {
  const el = document.querySelector(s);
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}, sel, value);
const text = (page, sel) => page.$eval(sel, e => e.innerText).catch(() => '');
const clickButton = (page, scope, re) => page.evaluate((s, src) => {
  const b = [...document.querySelectorAll(`${s} button`)].find(x => new RegExp(src).test(x.getAttribute('aria-label') || x.textContent.trim()));
  b?.click(); return Boolean(b);
}, scope, re.source);

try {
  const fixtures = await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  let rpc = 'ok';
  const { blocked, faked } = await useAdminSession(page, fixtures, {
    fakeWrites: ['pulse_surveys'],
    fakeRpc: { submit_pulse: () => (rpc === 'ok' ? { data: 'ok' } : { error: rpc }) }
  });
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('aside [data-admin-tab]', { timeout: 20000 });
  check('pulse tab is in the Konten group', await page.evaluate(() => Boolean(document.querySelector('aside [data-admin-tab="pulse"]'))));
  await page.click('aside [data-admin-tab="pulse"]');
  await page.waitForSelector('#admin-pulse-enps', { timeout: 10000 }).catch(() => {});

  const list = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-surveys"] li')].map(li => li.innerText.replace(/\s+/g, ' ')));
  check('both surveys listed newest first with status and answer count', list.length === 2 && /Pulse Uji Desember Dibuka.*12 jawaban/.test(list[0]) && /Pulse Uji November Ditutup.*3 jawaban/.test(list[1]), JSON.stringify(list));
  const enps = await text(page, '#admin-pulse-enps');
  check('eNPS tile = %promoters - %detractors (6 / 3 / 3 of 12 → +25, "Baik", avg 7,6)', /\+25/.test(enps) && /Baik/.test(enps) && /7,6/.test(enps), JSON.stringify(enps));
  const tiles = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-result"] .grid > div.rounded-2xl')].map(d => d.innerText.replace(/\s+/g, ' ')));
  check('group tiles show labels, percentages and counts', tiles.some(t => /Promotor 50% 6 dari 12/i.test(t)) && tiles.some(t => /Pasif 25% 3 dari 12/i.test(t)) && tiles.some(t => /Detraktor 25% 3 dari 12/i.test(t)), JSON.stringify(tiles));
  const dist = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-result"] table.sr-only tbody tr')].map(r => Number(r.cells[1].textContent)));
  check('score distribution has 11 buckets with the right counts (screen-reader table)', JSON.stringify(dist) === JSON.stringify([0, 0, 1, 1, 0, 0, 1, 1, 2, 3, 3]), JSON.stringify(dist));
  const legend = await text(page, 'section[aria-labelledby="admin-pulse-result"] figcaption');
  check('chart legend names every group with its score range', /Detraktor \(0–6\)/.test(legend) && /Pasif \(7–8\)/.test(legend) && /Promotor \(9–10\)/.test(legend));
  const dept = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-dept"] tbody tr')].map(r => [...r.cells].map(c => c.textContent.trim())));
  check('department table: 6 answers shown (+50), smaller groups masked', dept.length === 3 && dept[0][1] === '6' && dept[0][2] === '+50' && dept.slice(1).every(r => r[2] === 'disamarkan') && dept.some(r => r[0] === 'Tidak disebutkan'), JSON.stringify(dept));
  const trend = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-trend"] li')].map(li => li.innerText.replace(/\s+/g, ' ')));
  check('trend lists surveys oldest first (November −33, Desember +25)', trend.length === 2 && /November -33/.test(trend[0]) && /Desember \+25/.test(trend[1]), JSON.stringify(trend));
  const comments = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-comments"] li')].map(li => li.innerText.replace(/\s+/g, ' ')));
  check('comments newest first, each with its score badge', comments.length === 4 && /^10 Komentar uji 10/.test(comments[0]) && /^10 Komentar uji 1 /.test(comments[3]), JSON.stringify(comments));
  check('score badges have accessible names', await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-comments"] li [aria-label^="Skor "]')].length === 4));
  check('delete is offered only for surveys without answers', !(await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-surveys"] button')].some(b => /^Hapus survei/.test(b.getAttribute('aria-label') || '')))));
  if (out) await page.screenshot({ path: `${out}/pulse-admin.png`, fullPage: true });

  const nT = faked.length;
  await clickButton(page, 'section[aria-labelledby="admin-pulse-surveys"]', /^Tutup survei Pulse Uji Desember/);
  await until(async () => faked.length > nT);
  await sleep(300);
  const closeW = faked.slice(nT).flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('"Tutup" closes the open survey', closeW.length === 1 && closeW[0].id === 'pls-uji-buka' && closeW[0].is_open === false, JSON.stringify(closeW.map(w => [w.id, w.is_open])));
  await clickButton(page, 'section[aria-labelledby="admin-pulse-surveys"]', /^Buka survei Pulse Uji Desember/);
  await until(async () => faked.length > nT + 1);
  await sleep(300);
  const reopened = await text(page, 'section[aria-labelledby="admin-pulse-surveys"] li');
  check('"Buka" reopens it (list chip back to Dibuka)', /Pulse Uji Desember\s+Dibuka/.test(reopened), JSON.stringify(reopened.slice(0, 80)));
  await clickButton(page, 'section[aria-labelledby="admin-pulse-surveys"]', /^Lihat hasil Pulse Uji November/);
  await sleep(300);
  check('switching survey recomputes the dashboard', /-33/.test(await text(page, '#admin-pulse-enps')) && /Perlu perhatian/.test(await text(page, '#admin-pulse-enps')));

  // New survey: validation, then save as open (closes the currently open one)
  await clickButton(page, '#admin-pulse', /^Survei baru$/);
  await page.waitForSelector('#admin-pulse-name', { timeout: 5000 });
  check('new survey form is prefilled with the standard eNPS question', /merekomendasikan/.test(await page.$eval('#admin-pulse-question', e => e.value)));
  await clickButton(page, '#admin-pulse form', /^Simpan survei$/);
  await sleep(300);
  check('empty title is refused with a linked error', /minimal 3 karakter/.test(await text(page, '#admin-pulse-name-error')) && (await page.$eval('#admin-pulse-name', e => e.getAttribute('aria-invalid'))) === 'true');
  await setValue(page, '#admin-pulse-name', 'UJI OTOMATIS pulse baru');
  await page.evaluate(() => [...document.querySelectorAll('#admin-pulse form [role=switch]')].find(x => /Buka survei untuk pengunjung/.test(x.textContent))?.click());
  const n0 = faked.length;
  await clickButton(page, '#admin-pulse form', /^Simpan survei$/);
  await until(async () => faked.length >= n0 + 2);
  await sleep(400);
  const writes = faked.slice(n0).filter(f => f.table === 'pulse_surveys').flatMap(f => Array.isArray(f.body) ? f.body : [f.body]);
  check('saving writes the new open survey and closes the other open one', writes.length === 2 && writes[0].title === 'UJI OTOMATIS pulse baru' && writes[0].is_open === true && writes[1].id === 'pls-uji-buka' && writes[1].is_open === false, JSON.stringify(writes.map(w => [w.id, w.is_open])));
  const list2 = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="admin-pulse-surveys"] li')].map(li => li.innerText.replace(/\s+/g, ' ')));
  check('list shows the new survey open and the previous one closed', list2.length === 3 && /UJI OTOMATIS pulse baru Dibuka/.test(list2[0]) && /Pulse Uji Desember Ditutup/.test(list2.join('|')), JSON.stringify(list2));
  check('new survey is selected and shows the empty state', /Belum ada jawaban untuk survei ini/.test(await text(page, 'section[aria-labelledby="admin-pulse-result"]')));

  await clickButton(page, 'section[aria-labelledby="admin-pulse-surveys"]', /^Hapus survei UJI OTOMATIS pulse baru/);
  await page.waitForSelector('[role=alertdialog]', { timeout: 5000 }).catch(() => {});
  const n1 = faked.length;
  await clickButton(page, '[role=alertdialog]', /^Ya, hapus$/);
  await until(async () => faked.length > n1);
  await sleep(300);
  const del = faked.slice(n1).find(f => f.table === 'pulse_surveys');
  check('deleting an unanswered survey sends a DELETE to pulse_surveys', del?.method === 'DELETE' && del?.path === '/rest/v1/pulse_surveys', JSON.stringify(del && { m: del.method, p: del.path }));
  check('deleted survey leaves the list', (await page.evaluate(() => document.querySelectorAll('section[aria-labelledby="admin-pulse-surveys"] li').length)) === 2);

  // Public form on the Aspirasi page (fresh page = the open survey from the fixtures)
  const pub = await browser.newPage();
  pub.on('pageerror', e => errors.push(e.message));
  await pub.setViewport({ width: 1280, height: 900 });
  const s2 = await useAdminSession(pub, fixtures, { fakeRpc: { submit_pulse: (b) => (rpc === 'ok' ? { data: 'ok' } : { error: rpc }) } });
  await pub.goto(`http://localhost:${PORT}/#aspirasi`, { waitUntil: 'networkidle2', timeout: 45000 });
  await pub.waitForSelector('#pulse-title', { timeout: 15000 }).catch(() => {});
  check('open survey card appears on the Aspirasi page', (await text(pub, '#pulse-title')) === 'Pulse Uji Desember');
  check('11 score options in a labelled group, plus the anonymity note', await pub.evaluate(() => document.querySelectorAll('[role=radiogroup][aria-label="Skor 0 sampai 10"] input[type=radio]').length === 11) && /Tanpa nama, email, atau alamat IP/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')));
  await clickButton(pub, 'section[aria-labelledby="pulse-title"]', /^Kirim jawaban$/);
  await sleep(300);
  check('sending without a score asks for one', /Pilih skor 0–10/.test(await text(pub, '#pulse-error')) && !s2.faked.some(f => f.rpc === 'submit_pulse'));
  await pub.focus('input[name="pulse-score"][value="7"]');
  await pub.keyboard.press('Space');
  await pub.keyboard.press('ArrowRight');
  await sleep(200);
  check('scores are keyboard operable (Space, then arrow keys move the choice)', (await pub.evaluate(() => document.querySelector('input[name="pulse-score"]:checked')?.value)) === '8');
  await pub.evaluate(() => document.querySelector('input[name="pulse-score"][value="9"]').closest('label').click());
  await setValue(pub, '#pulse-comment', 'UJI OTOMATIS komentar pulse');
  const deptId = await pub.evaluate(() => document.querySelector('#pulse-department option:nth-child(2)')?.value || '');
  await setValue(pub, '#pulse-department', deptId);
  if (out) await pub.screenshot({ path: `${out}/pulse-public-form.png`, fullPage: true });
  await clickButton(pub, 'section[aria-labelledby="pulse-title"]', /^Kirim jawaban$/);
  await until(async () => /Terima kasih/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')));
  const sent = s2.faked.find(f => f.rpc === 'submit_pulse');
  check('answer goes through submit_pulse with score, comment, department and a device id', sent?.body?.p_survey_id === 'pls-uji-buka' && sent.body.p_score === 9 && sent.body.p_comment === 'UJI OTOMATIS komentar pulse' && sent.body.p_department_id === deptId && String(sent.body.p_device_id || '').length >= 8, JSON.stringify({ ...sent?.body, p_device_id: sent?.body?.p_device_id ? '(set)' : null }));
  check('thank-you message replaces the form', /Terima kasih, jawaban Anda sudah tercatat/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')) && !(await pub.$('#pulse-comment')));
  await pub.reload({ waitUntil: 'networkidle2' });
  await pub.waitForSelector('#pulse-title', { timeout: 15000 }).catch(() => {});
  check('after reload this device still sees the thank-you (no second form)', /Terima kasih/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')) && !(await pub.$('#pulse-comment')));

  // Server answers: already responded (another browser on the same device) and closed survey
  await pub.evaluate(() => localStorage.removeItem('cnt_pulse_answered'));
  await pub.reload({ waitUntil: 'networkidle2' });
  await pub.waitForSelector('input[name="pulse-score"]', { timeout: 15000 }).catch(() => {});
  rpc = 'SURVEY_CLOSED';
  await pub.evaluate(() => document.querySelector('input[name="pulse-score"][value="5"]').closest('label').click());
  await clickButton(pub, 'section[aria-labelledby="pulse-title"]', /^Kirim jawaban$/);
  await until(async () => /ditutup/.test(await text(pub, '#pulse-error')));
  check('closed survey is explained and the form stays', /Survei ini sudah ditutup/.test(await text(pub, '#pulse-error')) && Boolean(await pub.$('#pulse-comment')));
  rpc = 'ALREADY_RESPONDED';
  await clickButton(pub, 'section[aria-labelledby="pulse-title"]', /^Kirim jawaban$/);
  await until(async () => /Terima kasih/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')));
  check('"already responded" from the server is treated as done (thank-you)', /Terima kasih/.test(await text(pub, 'section[aria-labelledby="pulse-title"]')));
  rpc = 'ok';

  await pub.evaluate(() => localStorage.removeItem('cnt_pulse_answered'));
  await pub.setViewport({ width: 390, height: 844 });
  await pub.reload({ waitUntil: 'networkidle2' });
  await pub.waitForSelector('#pulse-title', { timeout: 15000 }).catch(() => {});
  await sleep(500);
  const overflow = await pub.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('no horizontal overflow on a phone', overflow <= 0, `(${overflow}px)`);
  const tap = await pub.evaluate(() => { const r = document.querySelector('input[name="pulse-score"][value="0"]').closest('label').getBoundingClientRect(); return Math.min(r.width, r.height); });
  check('score targets are at least 44px on a phone', tap >= 44, `(${Math.round(tap)}px)`);
  if (out) await pub.screenshot({ path: `${out}/pulse-public-mobile.png`, fullPage: true });

  check('nothing reached the server (all writes faked or none)', blocked.length === 0 && s2.blocked.length === 0, JSON.stringify([...blocked, ...s2.blocked]));
  check('no page errors', errors.length === 0, JSON.stringify(errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
