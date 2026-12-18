// Venue check-in + e-certificate (Fase 4C-4) with a fake admin session and synthetic registrants.
// check_in_registration / undo_check_in / get_certificate are answered locally (fakeRpc), so nothing
// reaches Supabase.
//   node scripts/ui/ui-checkin.mjs [screenshot-folder]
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
const PORT = Number(process.env.PORT) || 5197;

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await launchBrowser(REPO);
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const setValue = (page, sel, value) => page.evaluate((s, v) => {
  const el = document.querySelector(s);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, sel, value);
const progress = (page) => page.evaluate(() => { const n = (k) => Number(document.querySelector(`section[aria-labelledby="checkin-title"] [data-count="${k}"]`)?.textContent); return `${n('present')} / ${n('present') + n('waiting')}`; });
const resultText = (page) => page.evaluate(() => document.querySelector('#checkin-result')?.innerText || '');
const listRows = (page) => page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="checkin-list-title"] tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
const until = async (cond, n = 25) => { for (let i = 0; i < n && !(await cond()); i++) await sleep(200); };

// Fake server: knows the synthetic registrations, remembers check-ins
const checked = { 'sub-uji-02': new Date(Date.now() - 900_000).toISOString() };
let rpcError = '';
const fakeRpc = {
  check_in_registration: ({ p_code }) => {
    if (rpcError) return { error: rpcError };
    const code = String(p_code || '').trim().toLowerCase();
    const m = code.match(/^sub-uji-(\d\d)$/) || code.match(/^uji(\d\d)000$/);
    if (!m) return { data: [{ status: 'not_found', kind: null, registration_id: null, checked_in_at: null }] };
    const id = `sub-uji-${m[1]}`;
    if (checked[id]) return { data: [{ status: 'already', kind: 'submission', registration_id: id, checked_in_at: checked[id] }] };
    checked[id] = new Date().toISOString();
    return { data: [{ status: 'checked_in', kind: 'submission', registration_id: id, checked_in_at: checked[id] }] };
  },
  undo_check_in: ({ p_registration_id }) => { delete checked[p_registration_id]; return { data: null }; },
  get_certificate: ({ p_registration_id }) => {
    const base = { registration_id: p_registration_id, event_id: EVENT, event_title: 'Townhall IT APD' };
    if (p_registration_id === 'sub-uji-03') {
      return { data: [{ ...base, status: 'issued', participant_name: 'Peserta Uji 03', event_start: '2026-11-17T09:00', event_end: '2026-11-17T11:00', event_location: 'Auditorium Uji', checked_in_at: new Date().toISOString(), signer_name: 'Ketua Uji', signer_title: 'Culture Network Team' }] };
    }
    if (p_registration_id === 'sub-uji-04') return { data: [{ ...base, status: 'not_checked_in' }] };
    if (p_registration_id === 'sub-uji-05') return { data: [{ ...base, status: 'not_enabled' }] };
    return { data: [] };
  }
};

try {
  const fixtures = await buildFixtures({ formId: FORM, eventId: EVENT });
  fixtures.submissions[1].checked_in_at = checked['sub-uji-02'];
  fixtures.submissions[6].status = 'Ditolak';
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  const { blocked, faked } = await useAdminSession(page, fixtures, {
    fakeRpc,
    overrideRow: (table, row) => (table === 'forms' && row.id === FORM ? { ...row, is_lucky_draw: true } : table === 'events' && row.id === EVENT ? { ...row, certificate_enabled: true } : row)
  });
  await page.goto(`http://localhost:${PORT}/?stats=${EVENT}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('#stats-title', { timeout: 20000 }).catch(() => {});
  const views = await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].map(b => b.textContent.trim()));
  check('view switcher offers statistics, check-in and lucky draw', views.length === 3 && /Check-in/.test(views[1]) && /Undian/.test(views[2]), JSON.stringify(views));
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan"] button')].find(b => /Check-in/.test(b.textContent))?.click());
  await page.waitForSelector('#checkin-title', { timeout: 5000 }).catch(() => {});
  check('check-in view replaces the statistics', Boolean(await page.$('#checkin-title')) && !(await page.$('section[aria-labelledby="registrants-title"]')));
  const total = fixtures.submissions.length - 1;
  check('progress counts registrations without the rejected one (1 already present)', (await progress(page)) === `1 / ${total}`, await progress(page));
  check('three separate numbers, no "x / y"', (await page.$$eval('section[aria-labelledby="checkin-title"] [data-count]', els => els.map(e => e.dataset.count).join())) === 'waiting,present,target');
  check('list shows the present participant first with the time', /^Peserta Uji 02 .*Hadir · \d\d:\d\d WIB/.test((await listRows(page))[0] || ''), (await listRows(page))[0]);
  check('certificate notice is shown when the event issues certificates', /E-sertifikat aktif/.test(await page.evaluate(() => document.body.innerText)));
  if (out) await page.screenshot({ path: `${out}/checkin-desktop.png`, fullPage: true });

  // Manual input by NIP
  await setValue(page, '#checkin-code', 'UJI03000');
  await page.click('form button[type=submit]');
  await until(async () => /Check-in berhasil/.test(await resultText(page)));
  const call = faked.find(f => f.rpc === 'check_in_registration');
  check('manual code goes to check_in_registration with the event id', call?.body?.p_event_id === EVENT && call?.body?.p_code === 'UJI03000', JSON.stringify(call?.body));
  check('success card names the participant', /Check-in berhasil[\s\S]*Peserta Uji 03/.test(await resultText(page)), JSON.stringify(await resultText(page)));
  check('progress goes up immediately', (await progress(page)) === `2 / ${total}`);
  check('input is cleared for the next scan', (await page.$eval('#checkin-code', e => e.value)) === '');

  await setValue(page, '#checkin-code', 'sub-uji-03');
  await page.click('form button[type=submit]');
  await until(async () => /Sudah check-in sebelumnya/.test(await resultText(page)));
  check('second scan of the same person says "already checked in"', /Sudah check-in sebelumnya/.test(await resultText(page)));
  check('progress does not double count', (await progress(page)) === `2 / ${total}`);

  await setValue(page, '#checkin-code', 'KODE-SALAH-99');
  await page.click('form button[type=submit]');
  await until(async () => /tidak ditemukan/.test(await resultText(page)));
  check('unknown code explains what to check', /Pendaftaran tidak ditemukan[\s\S]*KODE-SALAH-99/.test(await resultText(page)));

  // Filter + search
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring kehadiran"] button')].find(b => /^Hadir/.test(b.textContent))?.click());
  await sleep(200);
  const present = await listRows(page);
  check('"Hadir" filter lists the two present participants', present.length === 2 && present.every(r => /Hadir ·/.test(r)), JSON.stringify(present.map(r => r.slice(0, 20))));
  const segs = await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring kehadiran"] button')].map(b => b.textContent.trim()));
  check('filter shows counts', JSON.stringify(segs) === JSON.stringify([`Semua (${total})`, 'Hadir (2)', `Belum hadir (${total - 2})`]), JSON.stringify(segs));
  check('present rows link to the certificate (new tab, accessible name)', await page.evaluate(() => {
    const a = document.querySelector('section[aria-labelledby="checkin-list-title"] tbody a[href*="sertifikat="]');
    return Boolean(a) && a.target === '_blank' && /^Sertifikat .+ \(tab baru\)$/.test(a.getAttribute('aria-label') || '');
  }));

  // Undo
  await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby="checkin-list-title"] button')].find(b => b.getAttribute('aria-label') === 'Batal check-in: Peserta Uji 03')?.click());
  await until(async () => (await progress(page)) === `1 / ${total}`);
  const undo = faked.find(f => f.rpc === 'undo_check_in');
  check('undo calls undo_check_in for that registration', undo?.body?.p_event_id === EVENT && undo?.body?.p_registration_id === 'sub-uji-03', JSON.stringify(undo?.body));
  check('undo updates progress and confirms', (await progress(page)) === `1 / ${total}` && /dibatalkan/.test(await page.$eval('#checkin-message', e => e.textContent)));
  check('an unrelated last result (the unknown code) stays on screen', /tidak ditemukan/.test(await resultText(page)) && !/Peserta Uji 03/.test(await resultText(page)));

  // Mark present from the list
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring kehadiran"] button')].find(b => /^Belum hadir/.test(b.textContent))?.click());
  await setValue(page, '#checkin-search', 'Peserta Uji 05');
  await sleep(300);
  await page.evaluate(() => document.querySelector('section[aria-labelledby="checkin-list-title"] button[aria-label="Tandai hadir: Peserta Uji 05"]')?.click());
  await until(async () => (await progress(page)) === `2 / ${total}`);
  const mark = faked.filter(f => f.rpc === 'check_in_registration').at(-1);
  check('"Tandai hadir" checks in by registration id', mark?.body?.p_code === 'sub-uji-05' && (await progress(page)) === `2 / ${total}`, JSON.stringify(mark?.body));

  rpcError = 'NOT_AUTHORIZED';
  await setValue(page, '#checkin-code', 'UJI08000');
  await page.click('form button[type=submit]');
  await until(async () => /izin/.test(await page.$eval('#checkin-message', e => e.textContent)));
  check('server refusal is explained in Indonesian', /Anda tidak memiliki izin/.test(await page.$eval('#checkin-message', e => e.textContent)));
  rpcError = '';

  // Camera: headless Chrome has no camera, so the scanner must explain and offer the manual input
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /Buka kamera pemindai/.test(b.textContent))?.click());
  await sleep(1500);
  const cam = await page.evaluate(() => ({ video: Boolean(document.querySelector('video[aria-label="Pratinjau kamera pemindai QR"]')), text: document.body.innerText }));
  check('camera opens a preview or explains why it cannot', cam.video || /Kamera tidak dapat dibuka|Izin kamera ditolak|tidak mendukung akses kamera/.test(cam.text));
  check('toggle turns into "Tutup kamera"', /Tutup kamera/.test(cam.text));

  await page.setViewport({ width: 390, height: 844 });
  await sleep(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('no horizontal overflow on a phone', overflow <= 0, `(${overflow}px)`);
  if (out) await page.screenshot({ path: `${out}/checkin-mobile.png`, fullPage: true });

  // Certificate page states
  await page.setViewport({ width: 1440, height: 900 });
  const openCert = async (id) => {
    await page.goto(`http://localhost:${PORT}/?sertifikat=${id}#sertifikat`, { waitUntil: 'networkidle2', timeout: 45000 });
    await page.waitForSelector('#cert-title', { timeout: 15000 }).catch(() => {});
    await sleep(800);
    return page.evaluate(() => document.body.innerText);
  };
  let text = await openCert('sub-uji-03');
  await page.waitForSelector('img[alt^="Pratinjau sertifikat"], main img[src^="data:image/png"], main img[src^="blob:"]', { timeout: 10000 }).catch(() => {});
  check('issued certificate shows the verified notice, name and event', /Sertifikat sah/.test(text) && /Peserta Uji 03/.test(text) && /Townhall IT APD/.test(text), JSON.stringify(text.slice(0, 160)));
  const preview = await page.evaluate(() => { const img = [...document.querySelectorAll('main img')].find(i => /^(data:image|blob:)/.test(i.src)); return img ? { w: img.naturalWidth, h: img.naturalHeight } : null; });
  check('certificate preview is rendered at A4 landscape ratio', Boolean(preview) && Math.abs(preview.w / preview.h - 2480 / 1754) < 0.01, JSON.stringify(preview));
  const buttons = await page.evaluate(() => [...document.querySelectorAll('main button')].map(b => ({ t: b.textContent.trim(), d: b.disabled })));
  check('download PDF / PNG and copy-link buttons are ready', ['Unduh PDF', 'Unduh PNG', 'Salin tautan verifikasi'].every(t => buttons.some(b => b.t === t && !b.d)), JSON.stringify(buttons));
  check('get_certificate was asked for this id', faked.some(f => f.rpc === 'get_certificate' && f.body?.p_registration_id === 'sub-uji-03'));
  if (out) await page.screenshot({ path: `${out}/certificate-issued.png`, fullPage: true });
  text = await openCert('sub-uji-04');
  check('not checked in: explains the certificate needs check-in, no name shown', /Kehadiran belum tercatat/.test(text) && !/Peserta Uji 04/.test(text));
  text = await openCert('sub-uji-05');
  check('certificates switched off: says not yet issued', /E-sertifikat belum dibuka/.test(text));
  text = await openCert('sub-tidak-dikenal-123');
  check('unknown id: not found with the id echoed', /Sertifikat tidak ditemukan/.test(text) && /sub-tidak-dikenal-123/.test(text));

  // RSVP success shows the registration QR (a finished event is moved to the future in memory)
  const RSVP_EVENT = 'evt-1796060289584';
  const p2 = await browser.newPage();
  p2.on('pageerror', e => errors.push(e.message));
  await p2.setViewport({ width: 1280, height: 900 });
  const s2 = await useAdminSession(p2, fixtures, {
    fakeRpc: { submit_rsvp: () => ({ data: 'rsvp-uji-otomatis-1' }) },
    overrideRow: (table, row) => (table === 'events' && row.id === RSVP_EVENT
      ? { ...row, start_date: '2027-01-20T09:00', end_date: '2027-01-20T11:00', status: 'Upcoming', is_limited: false, certificate_enabled: true, is_public: true } : row)
  });
  await p2.goto(`http://localhost:${PORT}/?event=${RSVP_EVENT}#event`, { waitUntil: 'networkidle2', timeout: 45000 });
  await p2.waitForSelector('section[aria-label="Konfirmasi kehadiran"] form', { timeout: 25000 }).catch(() => {});
  const rsvpForm = await p2.$('section[aria-label="Konfirmasi kehadiran"] form');
  check('RSVP form is available for the (future) event', Boolean(rsvpForm), rsvpForm ? '' : JSON.stringify(await p2.evaluate(() => ({ url: location.href, d: document.querySelector('[role=dialog]')?.innerText.slice(-300) || document.body.innerText.slice(0, 300) }))));
  if (rsvpForm) {
    await p2.type('section[aria-label="Konfirmasi kehadiran"] form input[type=text]', 'UJI OTOMATIS Tamu');
    await p2.evaluate(() => { const sel = document.querySelector('section[aria-label="Konfirmasi kehadiran"] form select'); const opt = [...sel.options].find(o => o.value); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, opt.value); sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await p2.evaluate(() => document.querySelector('section[aria-label="Konfirmasi kehadiran"] form button[type=submit]')?.click());
    await until(async () => Boolean(await p2.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].some(b => /Ya, kirim/.test(b.textContent)))));
    await p2.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].find(b => /Ya, kirim/.test(b.textContent))?.click());
    await until(async () => Boolean(await p2.$('img[alt="QR berisi ID pendaftaran rsvp-uji-otomatis-1"]')));
    check('submit_rsvp was called with the typed name', s2.faked.some(f => f.rpc === 'submit_rsvp' && f.body?.p_attendee_name === 'UJI OTOMATIS Tamu'));
    check('RSVP success shows the check-in QR with the returned id', Boolean(await p2.$('img[alt="QR berisi ID pendaftaran rsvp-uji-otomatis-1"]')));
    check('RSVP success links to the certificate when the event issues one', Boolean(await p2.$('section[aria-label="Konfirmasi kehadiran"] a[href*="sertifikat=rsvp-uji-otomatis-1"]')));
    if (out) await p2.screenshot({ path: `${out}/rsvp-qr.png` });
  }
  check('RSVP page sent nothing to the server', s2.blocked.length === 0, JSON.stringify(s2.blocked));

  check('nothing reached the server (all writes faked or none)', blocked.length === 0, JSON.stringify(blocked));
  check('no page errors', errors.length === 0, JSON.stringify(errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
