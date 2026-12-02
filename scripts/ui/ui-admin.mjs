// Admin Portal shell checks with a fake super-admin session (read-only: writes are aborted).
// Grows with each redesign stage of the admin tabs.
//   node scripts/ui/ui-admin.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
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
  check('super admin sees all 14 tabs', tabCount === 14, `(${tabCount})`);
  const summary = await page.evaluate(() => document.querySelectorAll('section[aria-label="Ringkasan"] > div').length);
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
  check('no duplicate element ids on the admin tabs visited last', await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size;
  }));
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
  check('phone: menu opens with every tab', inMenu === 14, `(${inMenu})`);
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
