// Admin Portal shell checks with a fake super-admin session (read-only: writes are aborted).
// Grows with each redesign stage of the admin tabs.
//   node scripts/ui/ui-admin.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const PORT = 5192;

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

async function openAdmin(width) {
  const fixtures = await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  const { blocked } = await useAdminSession(page, fixtures);
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 20000 }).catch(() => {});
  return { page, errors, blocked };
}

try {
  const { page, errors, blocked } = await openAdmin(1440);
  const header = await page.evaluate(() => document.querySelector('main header')?.innerText || '');
  check('header shows the portal title and the signed-in account', /Admin portal/.test(header) && /Admin Uji/.test(header) && /Super admin/.test(header), JSON.stringify(header.slice(0, 120)));
  const groups = await page.evaluate(() => [...document.querySelectorAll('aside nav[aria-label="Menu admin"] > div > p')].map(p => p.textContent));
  check('sidebar groups the tabs', JSON.stringify(groups) === JSON.stringify(['Organisasi', 'Acara & formulir', 'Konten', 'Sistem']), JSON.stringify(groups));
  const tabCount = await page.evaluate(() => document.querySelectorAll('aside [data-admin-tab]').length);
  check('super admin sees all 19 tabs', tabCount === 19, `(${tabCount})`);
  const summary = await page.evaluate(() => document.querySelectorAll('section[aria-label^="Ringkasan"] > div').length);
  check('summary shows 5 tiles', summary === 5, `(${summary})`);

  await page.click('aside [data-admin-tab="faqs"]');
  await sleep(500);
  const afterSwitch = await page.evaluate(() => ({
    current: document.querySelector('aside [aria-current="page"]')?.getAttribute('data-admin-tab'),
    text: document.querySelector('.admin-portal-wrapper')?.innerText || ''
  }));
  check('choosing a tab marks it current and shows its content', afterSwitch.current === 'faqs' && /FAQ|Tanya Jawab/i.test(afterSwitch.text), afterSwitch.current);
  // Stage B: content tabs
  const labelled = async () => page.evaluate(() => [...document.querySelectorAll('.admin-portal-wrapper section input:not([type=file]):not([type=hidden]), .admin-portal-wrapper section select, .admin-portal-wrapper section textarea')]
    .filter(el => !document.querySelector(`label[for="${el.id}"]`) && !el.closest('label')).map(el => el.outerHTML.slice(0, 80)));
  await page.evaluate(() => [...document.querySelectorAll('form button[type=submit]')].find(b => /Tambah pertanyaan/.test(b.textContent))?.click());
  await sleep(300);
  const faqInvalid = await page.evaluate(() => [...document.querySelectorAll('[aria-invalid="true"]')].map(e => e.id));
  check('FAQ: empty form marks category, question and answer invalid', ['admin-faq-category', 'admin-faq-question', 'admin-faq-answer'].every(id => faqInvalid.includes(id)), JSON.stringify(faqInvalid));
  check('FAQ: every control has a label', (await labelled()).length === 0, JSON.stringify(await labelled()));
  check('FAQ: rows offer show/hide, edit and delete', await page.evaluate(() => {
    const row = document.querySelector('ul[aria-label="Daftar FAQ"] li');
    return Boolean(row) && ['Sembunyikan', 'Edit', 'Hapus'].every(t => [...row.querySelectorAll('button')].some(b => b.textContent.includes(t)) || [...row.querySelectorAll('button')].some(b => b.textContent.includes('Tampilkan')));
  }));
  for (const tab of ['assets', 'kudos']) {
    await page.click(`aside [data-admin-tab="${tab}"]`);
    await sleep(400);
    const missing = await labelled();
    check(`${tab}: every control has a label`, missing.length === 0, JSON.stringify(missing));
  }
  await page.click('aside [data-admin-tab="visibility"]');
  await sleep(400);
  const switches = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map(s => s.getAttribute('aria-checked')));
  check('visibility: pages, menu and announcement are switches with aria-checked', switches.length >= 11 && switches.every(v => v === 'true' || v === 'false'), `(${switches.length})`);
  const beforeToggle = blocked.length;
  await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].find(s => s.textContent.includes('Galeri'))?.click());
  await sleep(600);
  const toggleWrites = blocked.slice(beforeToggle);
  check('visibility: a switch saves page_settings only (aborted in the test)', toggleWrites.length > 0 && toggleWrites.every(b => /page_settings/.test(b)), JSON.stringify(toggleWrites));
  blocked.splice(beforeToggle);
  // Stage C: organisation tabs
  const ORG = [
    { tab: 'departments', submit: 'Tambah departemen', invalid: ['admin-dept-name'], list: 'Daftar departemen' },
    { tab: 'tenure', submit: 'Tambah periode', invalid: ['admin-tenure-code', 'admin-tenure-title'], list: 'Daftar periode' },
    { tab: 'divisions', submit: 'Tambah divisi', invalid: ['admin-div-name'], list: 'Daftar divisi' },
    { tab: 'roles', submit: 'Tambah jabatan', invalid: ['admin-role-name'], list: 'Daftar jabatan' },
    { tab: 'members', submit: 'Simpan pengurus', invalid: ['admin-mem-name'], list: 'Daftar personel' }
  ];
  for (const o of ORG) {
    await page.click(`aside [data-admin-tab="${o.tab}"]`);
    await sleep(400);
    const missing = await labelled();
    check(`${o.tab}: every control has a label`, missing.length === 0, JSON.stringify(missing));
    const rows = await page.evaluate((l) => document.querySelectorAll(`ul[aria-label="${l}"] > li`).length, o.list);
    check(`${o.tab}: list renders rows with edit/delete`, rows > 0 && await page.evaluate((l) => {
      const li = document.querySelector(`ul[aria-label="${l}"] > li`);
      const t = [...li.querySelectorAll('button')].map(b => b.textContent);
      return t.some(x => x.includes('Edit')) && t.some(x => x.includes('Hapus'));
    }, o.list), `(${rows})`);
    const before = blocked.length;
    await page.evaluate((s) => [...document.querySelectorAll('form button[type=submit]')].find(b => b.textContent.includes(s))?.click(), o.submit);
    await sleep(400);
    const inv = await page.evaluate(() => [...document.querySelectorAll('[aria-invalid="true"]')].map(e => e.id));
    check(`${o.tab}: empty form marks required fields invalid without writing`, o.invalid.every(id => inv.includes(id)) && blocked.length === before, JSON.stringify(inv));
  }
  await page.click('aside [data-admin-tab="members"]');
  await sleep(300);
  const quota = await page.evaluate(() => document.querySelectorAll('ul[aria-label="Kuota per jabatan"] > li').length);
  check('members: form shows the role quota of the chosen tenure', quota > 0, `(${quota})`);
  const divField = async () => page.evaluate(() => Boolean(document.getElementById('admin-mem-division')));
  const noDivBefore = !(await divField());
  await page.evaluate(() => {
    const sel = document.getElementById('admin-mem-role');
    const opt = [...sel.options].find(o => /per divisi/.test(o.textContent));
    if (!opt) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(sel, opt.value);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(300);
  check('members: division field appears only for a per-division role', noDivBefore && await divField());
  // Stage D: events & gallery
  const submitEmpty = async (label) => {
    const before = blocked.length;
    await page.evaluate((s) => [...document.querySelectorAll('form button[type=submit]')].find(b => b.textContent.includes(s))?.click(), label);
    await sleep(400);
    return { inv: await page.evaluate(() => [...document.querySelectorAll('[aria-invalid="true"]')].map(e => e.id)), wrote: blocked.length !== before };
  };
  await page.click('aside [data-admin-tab="events"]');
  await sleep(500);
  check('events: every control has a label', (await labelled()).length === 0, JSON.stringify(await labelled()));
  const ev = await submitEmpty('Simpan acara');
  check('events: empty form marks title, division, category, RAB and description invalid without writing',
    ['admin-evt-title', 'admin-evt-div', 'admin-evt-category', 'admin-evt-rab', 'admin-evt-desc'].every(id => ev.inv.includes(id)) && !ev.wrote, JSON.stringify(ev.inv));
  check('events: list rows and the RSVP panel render', await page.evaluate(() =>
    document.querySelectorAll('ul[aria-label="Daftar acara"] > li').length > 0 && Boolean(document.getElementById('admin-rsvps'))));
  const quotaShown = async () => page.evaluate(() => Boolean(document.getElementById('admin-evt-quota')));
  const q0 = await quotaShown();
  await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].find(s => s.textContent.includes('Batasi kuota'))?.click());
  await sleep(200);
  check('events: quota field appears only when the quota switch is on', !q0 && await quotaShown());
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan daftar acara"] button')].find(b => b.textContent.includes('Kalender'))?.click());
  await sleep(500);
  check('events: calendar view replaces the list', await page.evaluate(() => !document.querySelector('ul[aria-label="Daftar acara"]') &&
    document.querySelector('[role=group][aria-label="Tampilan daftar acara"] [aria-pressed="true"]')?.textContent.includes('Kalender')));
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Tampilan daftar acara"] button')].find(b => b.textContent.includes('Daftar'))?.click());
  await sleep(300);

  await page.click('aside [data-admin-tab="gallery"]');
  await sleep(500);
  check('gallery: every control has a label', (await labelled()).length === 0, JSON.stringify(await labelled()));
  const gal = await submitEmpty('Terbitkan ke galeri');
  check('gallery: empty form marks title, description and photos invalid without writing',
    ['admin-gal-title', 'admin-gal-desc', 'admin-gal-photos'].every(id => gal.inv.includes(id)) && !gal.wrote, JSON.stringify(gal.inv));
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Format waktu"] button')].find(b => b.textContent.includes('Rentang'))?.click());
  await sleep(200);
  check('gallery: date format switch shows the matching fields', await page.evaluate(() =>
    Boolean(document.getElementById('admin-gal-start') && document.getElementById('admin-gal-end')) && !document.getElementById('admin-gal-date')));
  check('gallery: album rows render with edit/delete', await page.evaluate(() => {
    const li = document.querySelector('ul[aria-label="Daftar album"] > li');
    return Boolean(li) && ['Edit', 'Hapus'].every(t => [...li.querySelectorAll('button')].some(b => b.textContent.includes(t)));
  }));
  // Stage E: forms & submissions
  await page.click('aside [data-admin-tab="forms"]');
  await sleep(500);
  check('forms: every control has a label', (await labelled()).length === 0, JSON.stringify(await labelled()));
  const fm = await submitEmpty('Terbitkan formulir');
  check('forms: empty form marks title, category and deadline invalid without writing',
    ['admin-form-title', 'admin-form-category', 'admin-form-deadline'].every(id => fm.inv.includes(id)) && !fm.wrote, JSON.stringify(fm.inv));
  const evSel = async () => page.evaluate(() => Boolean(document.getElementById('admin-form-event')));
  const e0 = await evSel();
  await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].find(s => s.textContent.includes('Hubungkan ke acara'))?.click());
  await sleep(200);
  check('forms: event picker and lucky-draw switch appear only when connected to an event', !e0 && await evSel() &&
    await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].some(s => s.textContent.includes('Undian doorprize'))));
  check('forms: rows offer copy link, open/close, edit and delete', await page.evaluate(() => {
    const li = document.querySelector('ul[aria-label="Daftar formulir"] > li');
    const t = li ? [...li.querySelectorAll('button')].map(b => b.textContent) : [];
    return ['Salin tautan', 'Edit', 'Hapus'].every(x => t.some(y => y.includes(x))) && t.some(y => /^(Tutup|Buka)$/.test(y.trim()));
  }));

  await page.click('aside [data-admin-tab="submissions"]');
  await sleep(500);
  check('submissions: every control has a label', (await labelled()).length === 0, JSON.stringify(await labelled()));
  const subRows = await page.evaluate(() => document.querySelectorAll('ul[aria-label="Daftar data pendaftaran"] > li').length);
  check('submissions: rows render with status select and fields', subRows > 0 && await page.evaluate(() => {
    const li = document.querySelector('ul[aria-label="Daftar data pendaftaran"] > li');
    return Boolean(li.querySelector('select[id^="admin-sub-status-"]')) && li.querySelectorAll('dl > div').length > 0;
  }), `(${subRows})`);
  await page.evaluate(() => [...document.querySelectorAll('[role=group][aria-label="Saring status seleksi"] button')].find(b => b.textContent.startsWith('Diterima'))?.click());
  await sleep(300);
  check('submissions: status filter keeps only matching rows', await page.evaluate(() => {
    const sel = [...document.querySelectorAll('select[id^="admin-sub-status-"]')];
    const empty = document.querySelector('ul[aria-label="Daftar data pendaftaran"]') === null;
    return empty || sel.every(s => s.value === 'Accepted');
  }));
  // Stage F: dialogs
  const rowButton = (text) => page.evaluate((t) => {
    const b = [...document.querySelectorAll('.admin-portal-wrapper section li button')].find(x => x.textContent.trim() === t && !x.disabled);
    if (!b) return false; b.click(); return true;
  }, text);
  const dialogState = (role) => page.evaluate((r) => {
    const d = document.querySelector(`[role=${r}]`);
    if (!d) return null;
    const title = document.getElementById(d.getAttribute('aria-labelledby') || '')?.textContent || '';
    const controls = [...d.querySelectorAll('input:not([type=file]):not([type=hidden]):not([hidden]), select, textarea')];
    const unlabelled = controls.filter(el => !(el.id && document.querySelector(`label[for="${el.id}"]`)) && !el.closest("label") && !el.getAttribute("aria-label")).map(el => el.outerHTML.slice(0, 80));
    return { title, controls: controls.length, unlabelled, focusInside: d.contains(document.activeElement), modal: d.getAttribute('aria-modal') === 'true' };
  }, role);
  const clickInDialog = (role, text) => page.evaluate((r, t) => {
    const b = [...document.querySelectorAll(`[role=${r}] button`)].find(x => x.textContent.trim() === t); b?.click(); return Boolean(b);
  }, role, text);
  const editCases = [['faqs', 'FAQ'], ['members', 'pengurus'], ['roles', 'jabatan'], ['divisions', 'divisi'], ['departments', 'departemen'], ['tenure', 'periode'],
    ['events', 'acara'], ['gallery', 'galeri'], ['forms', 'formulir'], ['kudos', 'kudos'], ['assets', 'aset']];
  for (const [tab] of editCases) {
    await page.click(`aside [data-admin-tab="${tab}"]`);
    await sleep(400);
    const opened = await rowButton('Edit');
    await page.waitForSelector('[role=dialog]', { timeout: 4000 }).catch(() => {});
    const st = await dialogState('dialog');
    check(`edit dialog (${tab}): opens titled, modal, focus inside, every field labelled`,
      opened && st && /^Edit/.test(st.title) && st.modal && st.focusInside && st.controls > 0 && st.unlabelled.length === 0,
      JSON.stringify(st && { title: st.title, controls: st.controls, unlabelled: st.unlabelled, focus: st.focusInside }));
    if (tab === 'forms' || tab === 'events') {
      await page.keyboard.press('Escape');
    } else {
      await clickInDialog('dialog', 'Batal');
    }
    await sleep(300);
    check(`edit dialog (${tab}): ${tab === 'forms' || tab === 'events' ? 'Escape' : 'Batal'} closes it`, await page.evaluate(() => !document.querySelector('[role=dialog]')));
  }
  for (const tab of ['faqs', 'members', 'events', 'gallery', 'forms', 'divisions']) {
    await page.click(`aside [data-admin-tab="${tab}"]`);
    await sleep(400);
    const name = await page.evaluate(() => document.querySelector('.admin-portal-wrapper section li h4')?.textContent?.trim() || '');
    await rowButton('Hapus');
    await page.waitForSelector('[role=alertdialog]', { timeout: 4000 }).catch(() => {});
    const info = await page.evaluate(() => {
      const d = document.querySelector('[role=alertdialog]');
      return d ? { text: d.innerText, cancelFocused: document.activeElement?.textContent?.trim() } : null;
    });
    const short = name.slice(0, 18);
    check(`delete dialog (${tab}): alertdialog names the item`, Boolean(info) && (!short || info.text.includes(short)), JSON.stringify({ name: short, has: Boolean(info), focus: info?.cancelFocused }));
    await clickInDialog('alertdialog', (await page.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].some(b => b.textContent.trim() === 'Batal'))) ? 'Batal' : 'Mengerti');
    await sleep(300);
    check(`delete dialog (${tab}): cancelling closes it`, await page.evaluate(() => !document.querySelector('[role=alertdialog]')));
  }
  await page.click('aside [data-admin-tab="forms"]');
  await sleep(400);
  await rowButton('Edit');
  await page.waitForSelector('[role=dialog]', { timeout: 4000 }).catch(() => {});
  const qBefore = await page.evaluate(() => document.querySelectorAll('[role=dialog] ol > li').length);
  await clickInDialog('dialog', 'Tambah pertanyaan');
  await sleep(200);
  const qAfter = await page.evaluate(() => ({ n: document.querySelectorAll('[role=dialog] ol > li').length, last: [...document.querySelectorAll('[role=dialog] ol > li input[id$="-label"]')].pop()?.value }));
  check('form builder: adding a question appends a labelled row', qAfter.n === qBefore + 1 && qAfter.last === 'Pertanyaan Baru', JSON.stringify({ qBefore, ...qAfter }));
  await page.evaluate(() => document.querySelector(`[role=dialog] button[aria-label="Naikkan pertanyaan ${document.querySelectorAll('[role=dialog] ol > li').length}"]`)?.click());
  await sleep(200);
  const moved = await page.evaluate(() => { const ins = [...document.querySelectorAll('[role=dialog] ol > li input[id$="-label"]')]; return ins[ins.length - 2]?.value; });
  check('form builder: move-up button reorders questions', moved === 'Pertanyaan Baru', JSON.stringify(moved));
  await clickInDialog('dialog', 'Batal');
  await sleep(300);

  await page.evaluate(() => [...document.querySelectorAll('main header button')].find(b => /LPJ|Laporan/i.test(b.textContent))?.click());
  await page.waitForSelector('.executive-report-modal [role=dialog]', { timeout: 4000 }).catch(() => {});
  const report = await page.evaluate(() => {
    const d = document.querySelector('.executive-report-modal [role=dialog]');
    return d ? { tiles: d.querySelectorAll('.executive-report-container > .grid > div').length, table: Boolean(d.querySelector('table caption')), tenure: Boolean(document.querySelector('label[for="report-tenure"]')) } : null;
  });
  check('LPJ report: dialog shows 4 tiles, a captioned table and a labelled period picker', Boolean(report) && report.tiles === 4 && report.table && report.tenure, JSON.stringify(report));
  await page.emulateMediaType('print');
  const printOnly = await page.evaluate(() => ({
    root: getComputedStyle(document.getElementById('root')).display,
    picker: getComputedStyle(document.querySelector('.executive-report-modal .no-print')).display,
    overlay: getComputedStyle(document.querySelector('.executive-report-modal')).position
  }));
  check('LPJ report: print hides the app and the controls, report flows statically', printOnly.root === 'none' && printOnly.picker === 'none' && printOnly.overlay === 'static', JSON.stringify(printOnly));
  await page.emulateMediaType('screen');
  await page.keyboard.press('Escape');
  await sleep(300);
  check('LPJ report: Escape closes it', await page.evaluate(() => !document.querySelector('.executive-report-modal')));

  await page.click('aside [data-admin-tab="admins"]');
  await sleep(800);
  check('admins: form fields are labelled and the list renders', (await labelled()).length === 0 && await page.evaluate(() => Boolean(document.querySelector('#admin-acc-email')) && /Daftar admin/.test(document.querySelector('.admin-portal-wrapper')?.innerText || '')),
    JSON.stringify(await labelled()));
  await page.evaluate(() => [...document.querySelectorAll('form button[type=submit]')].find(b => /Simpan akses/.test(b.textContent))?.click());
  await sleep(300);
  check('admins: empty submit marks email invalid without writing', await page.evaluate(() => document.getElementById('admin-acc-email')?.getAttribute('aria-invalid') === 'true'));

  // Fase 4B: own password
  const authCalls = [];
  page.on('request', (r) => { if (r.url().includes('/auth/v1/token') || (r.url().includes('/auth/v1/user') && r.method() === 'PUT')) authCalls.push(r.method() + ' ' + r.url().split('/auth/v1/')[1].split('?')[0]); });
  await page.evaluate(() => [...document.querySelectorAll('main header button')].find(b => b.textContent.trim() === 'Ganti password')?.click());
  await page.waitForSelector('[role=dialog] #pw-current', { timeout: 4000 }).catch(() => {});
  const pw = await dialogState('dialog');
  check('password: dialog opens with labelled fields and focus inside', Boolean(pw) && pw.title === 'Ganti password' && pw.unlabelled.length === 0 && pw.focusInside, JSON.stringify(pw && { t: pw.title, u: pw.unlabelled }));
  const typeIn = async (sel, v) => { await page.focus(sel); await page.$eval(sel, el => el.select()); await page.keyboard.press('Backspace'); if (v) await page.type(sel, v); };
  await clickInDialog('dialog', 'Simpan password');
  await sleep(300);
  const emptyInv = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] [aria-invalid="true"]')].map(e => e.id));
  check('password: empty submit marks current and new password invalid', emptyInv.includes('pw-current') && emptyInv.includes('pw-new'), JSON.stringify(emptyInv));
  await typeIn('#pw-current', 'PasswordLama2026');
  await typeIn('#pw-new', 'PasswordBaru2026');
  await typeIn('#pw-confirm', 'PasswordLain2026');
  await clickInDialog('dialog', 'Simpan password');
  await sleep(300);
  check('password: mismatched confirmation is reported, nothing sent', await page.evaluate(() => document.getElementById('pw-confirm')?.getAttribute('aria-invalid') === 'true') && authCalls.length === 0, JSON.stringify(authCalls));
  await typeIn('#pw-confirm', 'PasswordBaru2026');
  await clickInDialog('dialog', 'Simpan password');
  for (let i = 0; i < 20 && await page.$('[role=dialog] #pw-current'); i++) await sleep(200);
  const pwLeft = await page.evaluate(() => document.querySelector('[role=dialog]')?.innerText || '');
  if (pwLeft) console.log('      dialog still open:', JSON.stringify(pwLeft.slice(0, 300)));
  check('password: valid change re-checks the current password, updates, closes with a toast (auth answered by the harness)',
    !(await page.$('[role=dialog]')) && authCalls.some(c => c.startsWith('POST token')) && authCalls.some(c => c.startsWith('PUT user')) && await page.evaluate(() => /Password berhasil diganti/.test(document.body.innerText)),
    JSON.stringify(authCalls));

  check('no duplicate element ids on the admin tabs visited last', await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size;
  }));
  // Fase 4C-3: activity log
  await page.click('aside [data-admin-tab="activity"]');
  await page.waitForSelector('#admin-activity li', { timeout: 6000 }).catch(() => {});
  const act = await page.evaluate(() => ({
    days: [...document.querySelectorAll('#admin-activity section[aria-label] h3')].map(h => h.textContent),
    rows: [...document.querySelectorAll('#admin-activity li')].map(li => li.innerText.replace(/\s+/g, ' ')),
    count: document.querySelector('#admin-activity-list')?.textContent || ''
  }));
  check('activity: entries are grouped by WIB day, newest first', (act.days.length === 2 || act.days.length === 3) && act.rows.length === 6, JSON.stringify(act.days));
  check('activity: a row shows time, action, section, data, admin and changed fields in Indonesian',
    /^\d\d:\d\d Ubah Acara · Townhall IT APD oleh admin\.uji@example\.invalid · mengubah status, judul, foto( Lihat rincian)?$/.test(act.rows[0] || ''), JSON.stringify(act.rows[0]));
  check('activity: field names are translated (draw exclusion)', act.rows.some(r => /mengubah pengecualian undian/.test(r)));
  await page.evaluate(() => [...document.querySelectorAll('#admin-activity li')].at(-1)?.querySelector('button')?.click());
  await sleep(300);
  const card = await page.evaluate(() => ([...document.querySelectorAll('#admin-activity li')].at(-1)?.innerText || '').replace(/\s+/g, ' '));
  check('activity: a Social Wellbeing entry shows the card text in order (Isian kartu)',
    /Isian kartu/i.test(card) && /nama orang tua Orang Tua Uji.*orang tua Ibunda \(perempuan\).*nama pegawai Pegawai Uji.*departemen Departemen Uji/i.test(card) && !/Sebelum/i.test(card), card);
  await page.select('#admin-activity-action', 'delete');
  await sleep(200);
  const onlyDel = await page.evaluate(() => [...document.querySelectorAll('#admin-activity li')].map(li => li.innerText));
  check('activity: action filter keeps only deletions', onlyDel.length === 1 && /Hapus/.test(onlyDel[0]), JSON.stringify(onlyDel.length));
  await page.select('#admin-activity-action', 'all');
  await page.select('#admin-activity-actor', 'divisi.uji@example.invalid');
  await sleep(200);
  check('activity: admin filter lists every admin seen and filters by it', (await page.evaluate(() => document.querySelectorAll('#admin-activity li').length)) === 2);
  await page.select('#admin-activity-actor', 'all');
  await page.type('#admin-activity-search', 'pengurus');
  await sleep(200);
  check('activity: search matches the Indonesian section name', (await page.evaluate(() => [...document.querySelectorAll('#admin-activity li')].map(li => li.innerText))).every(t => /Pengurus/.test(t)) &&
    (await page.evaluate(() => document.querySelectorAll('#admin-activity li').length)) === 1);
  check('activity: every filter control has a label', await page.evaluate(() => ['admin-activity-search', 'admin-activity-table', 'admin-activity-action', 'admin-activity-actor'].every(id => document.querySelector(`label[for="${id}"]`))));

  // Fase 4B: impact dashboard
  await page.click('aside [data-admin-tab="impact"]');
  await sleep(500);
  const impact = await page.evaluate(() => {
    const num = (t) => Number(String(t || '').replace(/[^0-9]/g, '')) || 0;
    const kpis = [...document.querySelectorAll('#impact dl > div')].map(d => ({ label: d.querySelector('dt')?.textContent, value: d.querySelector('dd')?.textContent }));
    const bars = [...document.querySelectorAll('#impact-dept li')].map(li => num(li.querySelector('strong')?.textContent));
    const rows = [...document.querySelectorAll('#impact-events tbody tr')].map(tr => num(tr.children[3]?.textContent));
    return { kpis, bars, rows, total: num(kpis[1]?.value), reach: kpis[2]?.value || '', caption: Boolean(document.querySelector('#impact-events caption')) };
  });
  check('impact: four KPI tiles (events, participants, departments reached, RAB per participant)', impact.kpis.length === 4 && /Acara selesai/.test(impact.kpis[0].label) && /RAB per peserta/.test(impact.kpis[3].label), JSON.stringify(impact.kpis));
  check('impact: every department is listed and bars add up to the participant total', impact.bars.length >= 13 && impact.total > 0 && impact.bars.reduce((a, b) => a + b, 0) === impact.total, JSON.stringify({ bars: impact.bars, total: impact.total }));
  check('impact: departments reached reads n / 13 with n > 0', /^([1-9]\d*) \/ 13$/.test(impact.reach), impact.reach);
  check('impact: per-event table has a caption and its participants add up to the total', impact.caption && impact.rows.length > 0 && impact.rows.reduce((a, b) => a + b, 0) === impact.total, JSON.stringify(impact.rows));
  const csv = await page.evaluate(async () => {
    let blob = null;
    const orig = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return 'blob:uji'; };
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__csvName = this.download; };
    [...document.querySelectorAll('#impact button')].find(b => /Unduh CSV/.test(b.textContent))?.click();
    URL.createObjectURL = orig; HTMLAnchorElement.prototype.click = origClick;
    return { name: window.__csvName, text: blob ? await blob.text() : '' };
  });
  check('impact: CSV export has the event table and the department table', /^dampak-periode-(?!ini).+\.csv$/.test(csv.name || '') && /"Acara","Tanggal"/.test(csv.text) && /"Departemen","Peserta"/.test(csv.text), csv.name);

  check('no write request was attempted', blocked.length === 0, JSON.stringify(blocked));
  check('no page errors (desktop)', errors.length === 0, JSON.stringify(errors));
  await page.close();

  const m = await openAdmin(440);
  check('phone: sidebar is replaced by a menu button', await m.page.evaluate(() => {
    const aside = document.querySelector('aside');
    return Boolean(document.querySelector('[data-admin-menu-toggle]')) && (!aside || getComputedStyle(aside).display === 'none');
  }));
  await m.page.click('[data-admin-menu-toggle]');
  await m.page.waitForSelector('[role=dialog] [data-admin-tab]', { timeout: 5000 }).catch(() => {});
  const inMenu = await m.page.evaluate(() => document.querySelectorAll('[role=dialog] [data-admin-tab]').length);
  check('phone: menu opens with every tab', inMenu === 19, `(${inMenu})`);
  await m.page.click('[role=dialog] [data-admin-tab="gallery"]');
  await sleep(500);
  const picked = await m.page.evaluate(() => ({ open: Boolean(document.querySelector('[role=dialog]')), label: document.querySelector('[data-admin-menu-toggle]')?.innerText }));
  check('phone: picking a tab closes the menu and updates the button', !picked.open && /Galeri/.test(picked.label || ''), JSON.stringify(picked));
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('phone: no horizontal scroll', overflow <= 0, `(${overflow}px)`);
  check('no page errors (phone)', m.errors.length === 0, JSON.stringify(m.errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
