// Self check-in (/?absen=<code>), its committee panel, and the draw options ("Hanya undi yang sudah
// hadir", rejected registrants, excluding people). The same file lives in cnt-it-apd-web
// (scripts/ui/) and bapekkris-web (e2e/): both sites must behave the same.
// Every Supabase request is answered here with synthetic data, nothing reaches the database.
//   npm i --no-save playwright-core@1.65.2 axe-core
//   BROWSER=chrome|webkit|android node <this file> [screenshot-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';

let REPO = dirname(fileURLToPath(import.meta.url));
while (!existsSync(resolve(REPO, 'package.json'))) REPO = dirname(REPO);
const THEME_KEY = /CHOICE_KEY = '([^']+)'/.exec(readFileSync(`${REPO}/src/lib/theme.ts`, 'utf8'))[1];
const AXE = readFileSync(createRequire(REPO + '/').resolve('axe-core/axe.min.js'), 'utf8');
const REF = new URL(/^VITE_SUPABASE_URL=(.+)$/m.exec(readFileSync(`${REPO}/.env`, 'utf8'))[1].trim().replace(/["']/g, '')).hostname.split('.')[0];
const BROWSER = (process.env.BROWSER || 'chrome').toLowerCase();
const out = process.argv[2];
const PORT = Number(process.env.PORT) || 5198 + ['chrome', 'webkit', 'android'].indexOf(BROWSER); // browsers may run at the same time
const BASE = `http://localhost:${PORT}`;
const UA = {
  webkit: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'
};
const MATRICES = [['web-light', 1366], ['web-dark', 1366], ['mobile-light', 390], ['mobile-dark', 390]].filter(([k]) => !process.env.MATRIX || k.startsWith(process.env.MATRIX)); // MATRIX=web|mobile runs half

const results = [];
let tag = '';
const check = (name, ok, info = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${name}${ok ? '' : ` ${info}`}`); };

const TOKEN = 'a'.repeat(32);
const now = Date.now();
const wibDay = (d) => new Date(now + 7 * 3600_000 + d * 86400_000).toISOString().slice(0, 10);
const USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };
const EVENT = { id: 'evt-uji', title: 'Acara Uji', start_date: `${wibDay(0)}T09:00`, end_date: `${wibDay(0)}T17:00`, date: wibDay(0), location: 'Auditorium Uji', status: 'Upcoming', category: 'Acara', description: 'Acara uji', total_rab: 0, division_id: 'div-uji', tenure_id: 'ten-uji', form_id: 'form-uji', is_public: true, attendance_target: 150, peserta: 'Pegawai uji', sort_order: 0 };
const FORM = { id: 'form-uji', title: 'Formulir Uji', description: '', category: 'Kegiatan', tenure_id: 'ten-uji', deadline: `${wibDay(20)}T23:59:00`, event_id: 'evt-uji', is_event_connected: true, auto_check_in: false, auto_check_in_anytime: false, requires_tracking: true, is_open: true, is_active: true, is_lucky_draw: true, sort_order: 0,
  fields: [{ id: 'nama', label: 'Nama Lengkap', type: 'text', required: true }, { id: 'nip', label: 'NIP', type: 'text', required: true }] };
const newSubs = () => Array.from({ length: 14 }, (_, i) => ({
  id: `sub-uji-${i + 1}`, form_id: 'form-uji', data: { nama: `Peserta Uji ${String(i + 1).padStart(2, '0')}`, nip: `UJI${String(i + 1).padStart(2, '0')}000` }, files: {},
  status: i === 13 ? 'Ditolak' : 'Submitted', admin_notes: '', sort_order: i, created_at: new Date(now - (i + 1) * 3600_000).toISOString(), updated_at: null,
  checked_in_at: i < 3 ? new Date(now - 600_000).toISOString() : null, draw_excluded: false, draw_excluded_at: null
}));

async function mockSupabase(ctx, state) {
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { ...headers, 'content-range': Array.isArray(body) ? `0-${Math.max(0, body.length - 1)}/${body.length}` : '*/*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith('/auth/')) return json(url.pathname.endsWith('/user') ? USER : {});
    const rpc = url.pathname.split('/rpc/')[1];
    if (rpc) {
      const body = req.postDataJSON() || {};
      state.calls.push({ rpc, body });
      const r = state.rpc[rpc]?.(body);
      if (r?.abort) return route.abort('failed');
      if (r?.error) return json({ code: 'P0001', message: r.error, details: null, hint: null }, 400);
      return json(r?.data ?? null);
    }
    const table = url.pathname.split('/rest/v1/')[1];
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      state.calls.push({ write: table, method: req.method(), search: decodeURIComponent(url.search), body: req.postDataJSON() });
      return json(table === 'submissions' ? state.tables.submissions : []);
    }
    let rows = state.tables[table] || [];
    const id = (url.searchParams.get('id') || '').match(/^eq\.(.+)/)?.[1];
    if (id) rows = rows.filter((x) => x.id === id);
    if ((req.headers().accept || '').includes('vnd.pgrst.object')) return json(rows[0] || null);
    return json(rows);
  });
}

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((r, j) => { vite.stdout.on('data', (d) => { if (String(d).includes('Local')) r(); }); setTimeout(() => j(new Error('vite did not start')), 30000); });
const browser = BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
console.log(`browser: ${BROWSER}`);

try {
  for (const [key, width] of MATRICES) {
    tag = key;
    const mobile = width < 768;
    const theme = key.endsWith('dark') ? 'dark' : 'light';
    const open = async (admin, state) => {
      const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta', colorScheme: theme, serviceWorkers: 'block',
        ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA[BROWSER] || UA.android } : {}) });
      await ctx.addInitScript(([k, t, ref, session]) => {
        try { localStorage.setItem(k, t); if (session) localStorage.setItem(`sb-${ref}-auth-token`, session); } catch { /* */ }
      }, [THEME_KEY, theme, REF, admin ? JSON.stringify({ access_token: 'fake', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(now / 1000) + 86400, refresh_token: 'fake', user: USER }) : '']);
      await mockSupabase(ctx, state);
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      page.errors = [];
      page.on('pageerror', (e) => page.errors.push(e.message));
      return [ctx, page];
    };
    const quality = async (page, name) => {
      await page.waitForTimeout(400);
      const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${name}: no horizontal scroll`, o <= 1, `${o}px`);
      await page.evaluate(AXE);
      const v = await page.evaluate(async () => (await window.axe.run(document.querySelector('main') || document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target).join(' | ')}`));
      check(`${name}: axe WCAG 2.1 AA`, v.length === 0, v.join('; '));
      if (out) await page.screenshot({ path: `${out}/${BROWSER}-${key}-${name}.png`, fullPage: true });
    };

    // ---------------------------------------------------------------- participant page
    const info = { event_title: 'Acara Uji', event_start: EVENT.start_date, event_end: EVENT.end_date, event_location: 'Auditorium Uji', state: 'open', mode: 'form', key_labels: ['NIP'] };
    let current = info;
    let infoFails = false;
    let answer = () => ({ data: [{ status: 'not_found', checked_in_at: null }] });
    const pub = { calls: [], tables: { events: [EVENT], forms: [FORM] }, rpc: {
      self_check_in_info: () => (infoFails ? { abort: true } : current ? { data: [current] } : { data: [] }),
      self_check_in: (b) => answer(b)
    } };
    const [ctx, page] = await open(false, pub);
    const main = page.locator('main, #root').first();
    const visit = async (wait) => { await page.goto('about:blank'); await page.goto(`${BASE}/?absen=${TOKEN}#absen`); await main.getByText(wait).first().waitFor().catch(() => {}); };
    const has = async (re) => re.test(await main.innerText());
    const submit = main.getByRole('button', { name: 'Catat kehadiran saya' });

    await visit('Catat kehadiran saya');
    check('page asks for NIP or registration ID', await main.getByLabel('NIP atau ID pendaftaran').isVisible().catch(() => false));
    check('page names the event and place', await has(/Acara Uji/) && await has(/Auditorium Uji/));
    check('page is not indexed', /noindex/.test(await page.evaluate(() => document.querySelector('meta[name=robots]')?.content || '')));
    await quality(page, 'absen');
    await submit.click();
    check('empty input is refused without a request', await has(/Isi NIP atau ID pendaftaran/) && !pub.calls.some((c) => c.rpc === 'self_check_in'));
    const input = page.locator('#absen-code').or(main.getByLabel('NIP atau ID pendaftaran')).first();
    await input.fill('SALAH99');
    await submit.click();
    await main.getByText('Pendaftaran tidak ditemukan').waitFor().catch(() => {});
    check('unknown code is explained', await has(/Pendaftaran tidak ditemukan/));
    await quality(page, 'absen-tidak-ditemukan');
    answer = () => ({ abort: true });
    await submit.click();
    await main.getByText('Absen belum terkirim').waitFor().catch(() => {});
    check('lost connection says it was not sent and keeps the input', await has(/Absen belum terkirim/) && (await input.inputValue()) === 'SALAH99');
    answer = () => ({ data: [{ status: 'checked_in', checked_in_at: new Date().toISOString() }] });
    await input.fill('UJI05000');
    await input.press('Enter');
    await main.getByText('Anda tercatat hadir').waitFor().catch(() => {});
    const sent = pub.calls.filter((c) => c.rpc === 'self_check_in').pop();
    check('correct code records attendance', await has(/Anda tercatat hadir/) && sent?.body.p_token === TOKEN && sent?.body.p_code === 'UJI05000', JSON.stringify(sent));
    await quality(page, 'absen-berhasil');
    await main.getByRole('button', { name: 'Absen peserta lain' }).click();
    check('next participant gets an empty form', (await input.inputValue()) === '');
    answer = () => ({ data: [{ status: 'already', checked_in_at: new Date().toISOString() }] });
    await input.fill('UJI05000');
    await submit.click();
    await main.getByText('Anda sudah tercatat hadir').waitFor().catch(() => {});
    check('second check-in says already present', await has(/Anda sudah tercatat hadir/));

    current = { ...info, mode: 'rsvp', key_labels: [] };
    await visit('Catat kehadiran saya');
    check('event without a form asks for the RSVP name', await main.getByLabel('Nama lengkap saat RSVP atau ID pendaftaran').isVisible().catch(() => false));
    answer = () => ({ data: [{ status: 'ambiguous', checked_in_at: null }] });
    await main.getByLabel('Nama lengkap saat RSVP atau ID pendaftaran').fill('Budi Uji');
    await submit.click();
    await main.getByText('Ada beberapa peserta').waitFor().catch(() => {});
    check('duplicate names ask for the ID', await has(/Ada beberapa peserta dengan nama itu/));
    for (const [state, title] of [['upcoming', 'Absen belum dibuka'], ['ended', 'Acara sudah selesai'], ['closed', 'Absen mandiri ditutup']]) {
      current = { ...info, state };
      await visit(title);
      check(`${state}: explains why, without the form`, await has(new RegExp(title)) && !(await submit.isVisible()));
    }
    current = null;
    await visit('QR absen tidak berlaku');
    check('replaced or wrong QR is explained', await has(/QR absen tidak berlaku/));
    infoFails = true;
    await visit('Halaman absen belum bisa dimuat');
    check('offline shows a retry', await has(/Halaman absen belum bisa dimuat/));
    infoFails = false; current = info;
    await main.getByRole('button', { name: 'Coba lagi' }).click().catch(() => {});
    await submit.waitFor().catch(() => {});
    check('retry loads the form', await submit.isVisible());
    // Public form: "anytime" announces that registering counts as attendance, even before the event day
    const later = { ...EVENT, start_date: `${wibDay(9)}T09:00`, end_date: `${wibDay(9)}T17:00`, date: wibDay(9) };
    const absenNote = /sekaligus absen kehadiran/;
    for (const [mode, on, any, want] of [['off', false, false, false], ['event day', true, false, false], ['anytime', true, true, true]]) {
      pub.tables = { events: [later], forms: [{ ...FORM, auto_check_in: on, auto_check_in_anytime: any }] };
      await page.goto('about:blank'); await page.goto(`${BASE}/?form=form-uji#form`);
      await main.getByText('Nama Lengkap').first().waitFor().catch(() => {});
      await page.waitForTimeout(200);
      check(`form 9 days before the event, ${mode}: ${want ? 'says' : 'does not say'} registering is attendance`, (await has(/Nama Lengkap/)) && (await has(absenNote)) === want);
    }
    check('participant page: no script errors', page.errors.length === 0, page.errors.join(' | '));
    await ctx.close();

    // ---------------------------------------------------------------- committee
    let config = { token: TOKEN, is_active: false };
    const adm = { calls: [], tables: {
      events: [EVENT], forms: [FORM], submissions: newSubs(), event_rsvps: [], lucky_draws: [],
      tenures: [{ id: 'ten-uji', code: '2026', title: 'Periode Uji', is_active: true, sort_order: 0 }], divisions: [{ id: 'div-uji', tenure_id: 'ten-uji', name: 'Divisi Uji', sort_order: 0 }],
      admin_profiles: [{ user_id: USER.id, email: USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, is_owner: true, created_at: new Date(now).toISOString() }]
    }, rpc: {
      manage_self_check_in: ({ p_action }) => {
        if (p_action === 'get') return { data: config.ready ? [config] : [] };
        config = { ready: true, token: p_action === 'rotate' ? 'b'.repeat(32) : config.token, is_active: p_action === 'off' ? false : true };
        return { data: [config] };
      }
    } };
    const [actx, a] = await open(true, adm);
    await a.goto(`${BASE}/?stats=evt-uji#event-stats`);
    const tab = (re) => a.getByRole('tab', { name: re }).or(a.getByRole('button', { name: re })).first();
    await tab(/^Check-in/).waitFor().catch(() => {});
    await tab(/^Check-in/).click();
    const panel = a.locator('#self-checkin');
    const sw = panel.getByRole('switch');
    await sw.waitFor();
    check('self check-in starts off, no QR', (await sw.getAttribute('aria-checked')) === 'false' && !(await panel.locator('#self-checkin-qr').count()));
    await sw.click();
    await panel.locator('#self-checkin-qr').waitFor().catch(() => {});
    check('switching on shows the QR', await panel.locator('#self-checkin-qr').isVisible() && adm.calls.some((c) => c.body?.p_action === 'on' && c.body.p_event_id === 'evt-uji'));
    // Three separate numbers, the same in the page header and the check-in card
    const counts = () => a.evaluate(() => [...document.querySelectorAll('[data-attendance]')].map((d) => [...d.querySelectorAll('[data-count]')].map((e) => `${e.dataset.count}=${e.textContent}`).join(' ')));
    const bothAre = async (want) => { for (let i = 0; i < 30; i++) { const c = await counts(); if (c.length === 2 && c.every((x) => x === want)) return true; await a.waitForTimeout(100); } return false; };
    check('registered (not present), present and target are separate numbers', await bothAre('waiting=10 present=3 target=150'), JSON.stringify(await counts()));
    check('no "x / y" attendance left', !/\b3\s*\/\s*1[34]\b/.test(await a.locator('main, #root').first().innerText()));
    adm.rpc.check_in_registration = () => ({ data: [{ status: 'checked_in', kind: 'submission', registration_id: 'sub-uji-5', checked_in_at: new Date().toISOString() }] });
    adm.rpc.undo_check_in = () => ({ data: null });
    await a.getByRole('button', { name: /Tandai hadir/ }).nth(1).click();
    check('a check-in moves one person from waiting to present, everywhere', await bothAre('waiting=9 present=4 target=150'), JSON.stringify(await counts()));
    await a.getByRole('button', { name: 'Batal check-in: Peserta Uji 05' }).click();
    check('undo moves them back', await bothAre('waiting=10 present=3 target=150'), JSON.stringify(await counts()));
    const firstQr = await panel.locator('#self-checkin-qr').getAttribute('src');
    await quality(a, 'panel-absen');
    const [dl] = await Promise.all([a.waitForEvent('download').catch(() => null), panel.getByRole('button', { name: 'Unduh poster' }).click()]);
    check('poster downloads as an image', /^poster-absen.*\.(png|jpe?g)$/.test(dl?.suggestedFilename() || ''), dl?.suggestedFilename());
    if (dl && out) await dl.saveAs(`${out}/${BROWSER}-${key}-poster.png`);
    await panel.getByRole('button', { name: 'Ganti QR' }).click();
    check('replacing the QR asks first', !adm.calls.some((c) => c.body?.p_action === 'rotate'));
    await panel.getByRole('button', { name: 'Ya, ganti' }).click();
    await a.waitForFunction((old) => { const i = document.querySelector('#self-checkin-qr'); return i && i.src !== old; }, firstQr).catch(() => {});
    check('the QR changes', (await panel.locator('#self-checkin-qr').getAttribute('src')) !== firstQr);
    await sw.click();
    await panel.locator('#self-checkin-qr').waitFor({ state: 'detached' }).catch(() => {});
    check('switching off hides the QR', !(await panel.locator('#self-checkin-qr').count()));

    await tab(/^Undian/).click();
    const people = a.locator('section[aria-labelledby="draw-people-title"]');
    await people.waitFor();
    const ready = async () => Number(/(\d+) kandidat siap diundi/.exec(await a.locator('main, #root').first().innerText())?.[1]);
    const settle = async (n) => { for (let i = 0; i < 40 && (await ready()) !== n; i++) await a.waitForTimeout(100); return (await ready()) === n; };
    check('rejected registrant is not a candidate (13 of 14)', await settle(13) && !(await people.innerText()).includes('Peserta Uji 14'), String(await ready()));
    const only = a.getByRole('switch', { name: /Hanya undi yang sudah hadir/ });
    check('"present only" is off by default', (await only.getAttribute('aria-checked')) === 'false');
    await only.click();
    check('present only: the 3 checked-in people remain', await settle(3), String(await ready()));
    check('the others are labelled "Belum hadir"', /Belum hadir/.test(await people.innerText()));
    await quality(a, 'undian-hadir');
    await a.reload();
    await tab(/^Undian/).waitFor(); await tab(/^Undian/).click();
    check('the choice is remembered after a reload', await settle(3), String(await ready()));
    await only.click();
    check('switching it off brings everyone back', await settle(13), String(await ready()));
    adm.tables.submissions = adm.tables.submissions.map((s) => (s.id === 'sub-uji-2' ? { ...s, draw_excluded: true, draw_excluded_at: new Date().toISOString() } : s));
    await people.getByRole('button', { name: 'Kecualikan Peserta Uji 02 dari undian' }).click();
    check('excluding one person lowers the pool', await settle(12), String(await ready()));
    const w = adm.calls.filter((c) => c.write === 'submissions');
    check('only that registration is written', w.length >= 1 && w.every((c) => /sub-uji-2\b/.test(c.search + JSON.stringify(c.body)) && !/sub-uji-(1|3|4)\b/.test(c.search + JSON.stringify(c.body))), JSON.stringify(w));
    await quality(a, 'undian-kecuali');
    adm.tables.submissions = adm.tables.submissions.map((s) => ({ ...s, draw_excluded: false, draw_excluded_at: null }));
    await people.getByRole('button', { name: 'Ikutkan lagi Peserta Uji 02 dalam undian' }).click();
    check('the person can be included again', await settle(13), String(await ready()));
    await people.getByRole('searchbox').fill('Uji 11');
    await a.waitForTimeout(300);
    check('search finds one participant', (await people.locator('tbody tr').count()) === 1);
    // Auto check-in "Kapan pun mendaftar": nobody is waiting, so that row disappears
    const saved = adm.tables;
    adm.tables = { ...saved, events: [{ ...EVENT, attendance_target: null }], forms: [{ ...FORM, auto_check_in: true, auto_check_in_anytime: true }], submissions: newSubs().map((s) => ({ ...s, checked_in_at: new Date(now).toISOString() })) };
    await a.reload();
    await tab(/^Check-in/).waitFor(); await tab(/^Check-in/).click();
    check('anytime: only present and target are shown; empty target says so', await bothAre('present=13 target=Belum diisi'), JSON.stringify(await counts()));
    check('anytime: the check-in page explains it', /setiap pendaftar baru langsung tercatat hadir/.test(await a.locator('main, #root').first().innerText()));
    await quality(a, 'kapan-pun');
    adm.tables = { ...adm.tables, submissions: newSubs() };
    await a.reload();
    await tab(/^Check-in/).waitFor(); await tab(/^Check-in/).click();
    check('anytime: earlier registrants who are not present stay visible', await bothAre('waiting=10 present=3 target=Belum diisi'), JSON.stringify(await counts()));
    adm.tables = saved;
    // Admin portal: the settings are saved to the right columns (desktop only, the menu differs on phones)
    if (!mobile) {
      const dialog = a.getByRole('dialog');
      const openEdit = async (tabId, tabName, title) => {
        await a.goto('about:blank'); await a.goto(`${BASE}/admin`);
        await a.locator(`aside [data-admin-tab="${tabId}"], nav[aria-label="Menu admin"] button:has-text("${tabName}")`).first().click();
        const list = a.getByRole('tab', { name: /^(Daftar|Tabel)/ }).or(a.getByRole('button', { name: /^(Daftar|Tabel)$/ })).first();
        if (await list.isVisible().catch(() => false)) await list.click();
        await a.getByRole('button', { name: new RegExp(`^Edit.*${title}`) }).first().click();
        await dialog.waitFor();
      };
      const saveAndGet = async (table) => {
        const n = adm.calls.length;
        await dialog.getByRole('button', { name: /^Simpan/ }).click();
        for (let i = 0; i < 50; i++) { const c = adm.calls.slice(n).find((x) => x.write === table); if (c) return [].concat(c.body)[0]; await a.waitForTimeout(100); }
        return null;
      };
      for (const [mode, on, any] of [['anytime', true, true], ['event_day', true, false], ['off', false, false]]) {
        await openEdit('forms', 'Formulir', 'Formulir Uji');
        await dialog.getByLabel('Absen otomatis').selectOption(mode === 'off' ? 'anytime' : 'off');
        await dialog.getByLabel('Absen otomatis').selectOption(mode);
        if (mode === 'anytime') await quality(a, 'edit-formulir');
        const row = await saveAndGet('forms');
        check(`form saved as ${mode}`, row?.auto_check_in === on && row?.auto_check_in_anytime === any, JSON.stringify(row && { on: row.auto_check_in, any: row.auto_check_in_anytime }));
      }
      await openEdit('events', 'acara', 'Acara Uji');
      check('event shows its saved target', (await dialog.getByLabel('Target jumlah hadir (orang)').inputValue()) === '150');
      await dialog.getByLabel('Target jumlah hadir (orang)').fill('200');
      await dialog.getByLabel('Deskripsi').fill('Acara uji');
      const ev = await saveAndGet('events');
      check('event target saved as a number, audience text kept', ev?.attendance_target === 200 && ev?.peserta === 'Pegawai uji', JSON.stringify(ev && { t: ev.attendance_target, p: ev.peserta }));
    }
    check('committee screens: no script errors', a.errors.length === 0, a.errors.join(' | '));
    await actx.close();
  }
} catch (err) {
  check('test ran to the end', false, err.stack?.slice(0, 900));
} finally {
  await browser.close().catch(() => {});
  try { process.kill(-vite.pid); } catch { /* already stopped */ }
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
