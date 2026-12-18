// E-certificate signature choice per event: "Pakai tanda tangan" (uploaded image, or a blank line to sign
// by hand) and "Tanpa tanda tangan". Covers the edit form, what is saved, the drawn certificate, and that
// the certificate looks the same in the light and dark theme.
// The same file lives in cnt-it-apd-web (scripts/ui/) and bapekkris-web (e2e/): both sites must behave the same.
// Every Supabase request is answered here with synthetic data, nothing reaches the database.
//   npm i --no-save playwright-core@1.65.2 axe-core
//   BROWSER=chrome|webkit|android node <this file> [output-folder]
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
const BUCKET = /MEDIA_BUCKET = '([^']+)'/.exec(readFileSync(`${REPO}/src/lib/supabase.ts`, 'utf8'))?.[1] || 'cnt-media';
const BROWSER = (process.env.BROWSER || 'chrome').toLowerCase();
const out = process.argv[2];
const PORT = Number(process.env.PORT) || 5188 + ['chrome', 'webkit', 'android'].indexOf(BROWSER); // browsers may run at the same time
const BASE = `http://localhost:${PORT}`;
const UA = {
  webkit: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'
};
const MATRICES = [['web-light', 1366], ['web-dark', 1366], ['mobile-light', 390], ['mobile-dark', 390]].filter(([k]) => !process.env.MATRIX || k.startsWith(process.env.MATRIX)); // MATRIX=web|mobile runs half

const drawn = {}; // variant -> pixel hash of the first theme
const results = [];
let tag = '';
const check = (name, ok, info = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${name}${ok ? '' : ` ${info}`}`); };

const now = Date.now();
const wibDay = (d) => new Date(now + 7 * 3600_000 + d * 86400_000).toISOString().slice(0, 10);
const USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };
const EVENT = { id: 'evt-uji', title: 'Acara Uji', start_date: `${wibDay(0)}T09:00`, end_date: `${wibDay(0)}T17:00`, date: wibDay(0), location: 'Auditorium Uji', status: 'Upcoming', category: 'Acara', description: 'Acara uji', total_rab: 0, division_id: 'div-uji', tenure_id: 'ten-uji', form_id: 'form-uji', is_public: true, attendance_target: 150, peserta: 'Pegawai uji', sort_order: 0 };
const FORM = { id: 'form-uji', title: 'Formulir Uji', description: '', category: 'Kegiatan', tenure_id: 'ten-uji', deadline: `${wibDay(20)}T23:59:00`, event_id: 'evt-uji', is_event_connected: true, auto_check_in: false, auto_check_in_anytime: false, requires_tracking: true, is_open: true, is_active: true, is_lucky_draw: true, sort_order: 0,
  fields: [{ id: 'nama', label: 'Nama Lengkap', type: 'text', required: true }, { id: 'nip', label: 'NIP', type: 'text', required: true }] };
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
    if (url.pathname.startsWith('/storage/')) {
      if (req.method() === 'POST') { state.calls.push({ upload: url.pathname }); return json({ Key: 'ok', Id: 'ok' }); }
      if (req.method() === 'DELETE') { state.calls.push({ removed: req.postDataJSON() }); return json([]); }
      return state.signature ? route.fulfill({ status: 200, contentType: 'image/png', headers, body: state.signature }) : route.fulfill({ status: 404, headers, body: '' });
    }
    const table = url.pathname.split('/rest/v1/')[1];
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      state.calls.push({ write: table, method: req.method(), search: decodeURIComponent(url.search), body: req.postDataJSON() });
      return json([].concat(req.postDataJSON() || []));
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

    // ---------------------------------------------------------------- the certificate
    const OLD = `https://${REF}.supabase.co/storage/v1/object/public/${BUCKET}/assets/ttd-lama.png`;
    let cert = {};
    const pub = { calls: [], tables: {}, signature: null, rpc: { get_certificate: () => ({ data: [{ status: 'issued', registration_id: 'sub-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', participant_name: 'Peserta Uji', event_id: 'evt-uji', event_title: 'Acara Uji', event_start: '2026-12-18T09:00', event_end: '2026-12-18T17:00', event_location: 'Auditorium Uji', checked_in_at: '2026-12-18T02:00:00Z', signer_name: 'Nama Penanda Tangan', signer_title: 'Jabatan Uji', ...cert }] }) } };
    const [ctx, page] = await open(false, pub);
    // A made-up scribble on a white background, like a scan
    pub.signature = Buffer.from(await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 360; const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 900, 360); x.strokeStyle = '#1b2a6b'; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(60, 250);
      x.bezierCurveTo(180, -60, 220, 420, 330, 160); x.bezierCurveTo(390, 20, 420, 330, 520, 190); x.bezierCurveTo(620, 60, 640, 300, 840, 120); x.stroke();
      return c.toDataURL('image/png').split(',')[1];
    }), 'base64');
    const signature = pub.signature;
    const show = async (extra) => {
      cert = extra;
      await page.goto('about:blank'); await page.goto(`${BASE}/?sertifikat=sub-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d#sertifikat`);
      await page.locator('main img[src^="data:image/png"], main [role=alert]').first().waitFor().catch(() => {});
      // Ink in the area above the line, on the line, and a hash of the whole picture
      return page.evaluate(async () => {
        const img = document.querySelector('main img[src^="data:image/png"]');
        if (!img) return { alert: document.querySelector('main [role=alert]')?.textContent || '' };
        await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const ink = (l, t, w, h) => { const d = x.getImageData(l, t, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++; return n; };
        // Horizontal extent of everything in the signature / QR row
        const row = x.getImageData(140, 1250, 2200, 330).data; let min = 2200, max = 0; for (let i = 0; i < row.length; i += 4) if (row[i] + row[i + 1] + row[i + 2] < 600) { const px = (i / 4) % 2200; if (px < min) min = px; if (px > max) max = px; }
        const d = x.getImageData(0, 0, c.width, c.height).data; let hash = 0; for (let i = 0; i < d.length; i += 4) hash = (hash * 31 + d[i] * 65536 + d[i + 1] * 256 + d[i + 2]) | 0;
        return { w: c.width, h: c.height, off: Math.round((min + max) / 2 + 140 - 1240), above: ink(500, 1246, 620, 165), line: ink(440, 1423, 700, 2), edge: ink(2345, 130, 18, 1490), hash };
      });
    };
    const variants = {
      'tanda-tangan-gambar': [{ with_signature: true, signature_url: OLD }, (r) => r.above > 2000 && r.line > 900],
      'tanda-tangan-manual': [{ with_signature: true, signature_url: '' }, (r) => r.above === 0 && r.line > 900],
      'tanpa-tanda-tangan': [{ with_signature: false, signature_url: '' }, (r) => r.line < 400 && Math.abs(r.off) < 160],
      'sebelum-migrasi': [{}, (r) => r.above === 0 && r.line > 900]
    };
    for (const [name, [extra, ok]] of Object.entries(variants)) {
      const r = await show(extra);
      check(`${name}: drawn as chosen`, r.w === 2480 && r.h === 1754 && r.edge === 0 && (extra.with_signature === false || Math.abs(r.off) <= 12) && ok(r), JSON.stringify(r));
      const id = `${mobile ? 'mobile' : 'web'}-${name}`;
      if (drawn[id] === undefined) drawn[id] = r.hash;
      else check(`${name}: same picture in light and dark theme`, drawn[id] === r.hash, `${drawn[id]} ${r.hash}`);
      const [png] = await Promise.all([page.waitForEvent('download').catch(() => null), page.getByRole('button', { name: 'Unduh PNG' }).click()]);
      const [pdf] = await Promise.all([page.waitForEvent('download').catch(() => null), page.getByRole('button', { name: 'Unduh PDF' }).click()]);
      check(`${name}: PNG and PDF download`, /\.png$/.test(png?.suggestedFilename() || '') && /\.pdf$/.test(pdf?.suggestedFilename() || ''));
      if (out && png) await png.saveAs(`${out}/${BROWSER}-${key}-${name}.png`);
      if (out && pdf) await pdf.saveAs(`${out}/${BROWSER}-${key}-${name}.pdf`);
    }
    await quality(page, 'halaman-sertifikat');
    pub.signature = null;
    const broken = await show({ with_signature: true, signature_url: OLD.replace('lama', 'hilang') });
    check('a signature that cannot be loaded is reported, not left out silently', /Gambar tanda tangan belum bisa dimuat/.test(broken.alert || ''), JSON.stringify(broken));

    // Forms without status tracking: the success screen is the only place that hands out the certificate link
    pub.rpc.submit_form = () => ({ data: 'sub-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' });
    for (const [name, tracking, enabled, want] of [['tracking off, certificate on', false, true, true], ['tracking off, certificate off', false, false, false], ['tracking on', true, true, false]]) {
      pub.tables = { events: [{ ...EVENT, certificate_enabled: enabled }], forms: [{ ...FORM, requires_tracking: tracking }] };
      await page.goto('about:blank'); await page.goto(`${BASE}/?form=form-uji#form`);
      await page.getByRole('textbox', { name: /Nama Lengkap/ }).fill('Peserta Uji');
      await page.getByRole('textbox', { name: /^NIP/ }).fill('UJI01000');
      if (await page.locator('#form-privacy-consent').count()) await page.locator('#form-privacy-consent').check();
      await page.locator('main button[type=submit]').first().click();
      const confirm = page.getByRole('dialog').getByRole('button', { name: /kirim/i }).last(); // not every site asks again
      await confirm.or(page.getByRole('button', { name: 'Kirim formulir lainnya' })).first().waitFor();
      if (await confirm.isVisible()) await confirm.click();
      await page.getByRole('button', { name: 'Kirim formulir lainnya' }).waitFor();
      const link = page.getByRole('link', { name: 'Buka e-sertifikat' });
      check(`${name}: ${want ? 'the success screen gives the certificate link' : 'no extra certificate card'}`, (await link.count()) === (want ? 1 : 0) && (!want || /sertifikat=sub-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d/.test(await link.getAttribute('href'))));
      if (want) await quality(page, 'sukses-tanpa-pelacakan');
    }
    check('certificate page: no script errors', page.errors.length === 0, page.errors.join(' | '));
    await ctx.close();

    // ---------------------------------------------------------------- edit event (the menu differs on phones)
    const adm = { calls: [], signature, rpc: {}, tables: {
      events: [{ ...EVENT, certificate_enabled: true, certificate_signer_name: '', certificate_signer_title: '', certificate_with_signature: true, certificate_signature_url: OLD }],
      forms: [FORM], submissions: [], event_rsvps: [], lucky_draws: [],
      tenures: [{ id: 'ten-uji', code: '2026', title: 'Periode Uji', is_active: true, sort_order: 0 }], divisions: [{ id: 'div-uji', tenure_id: 'ten-uji', name: 'Divisi Uji', sort_order: 0 }],
      admin_profiles: [{ user_id: USER.id, email: USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, is_owner: true, created_at: new Date(now).toISOString() }]
    } };
    const [actx, a] = await open(true, adm);
    const dialog = a.getByRole('dialog');
    const openEdit = async () => {
      await a.goto('about:blank'); await a.goto(`${BASE}/admin`);
      if (mobile) await a.locator('[data-admin-menu-toggle]').or(a.getByRole('button', { name: 'Ganti menu' })).first().click();
      await a.locator('[data-admin-tab="events"]:visible, nav[aria-label="Menu admin"] button:visible:has-text("Acara"), [role=dialog] button:visible:has-text("Acara")').first().click();
      const list = a.getByRole('tab', { name: /^(Daftar|Tabel)/ }).or(a.getByRole('button', { name: /^(Daftar|Tabel)$/ })).first();
      if (await list.isVisible().catch(() => false)) await list.click();
      await a.getByRole('button', { name: /^Edit.*Acara Uji/ }).first().click();
      await dialog.locator('#edit-ev-title').waitFor();
    };
    const save = async () => {
      const n = adm.calls.length;
      await dialog.getByRole('button', { name: /^Simpan/ }).click();
      for (let i = 0; i < 50 && !adm.calls.slice(n).some((c) => c.write === 'events'); i++) await a.waitForTimeout(100);
      await a.waitForTimeout(400);
      const c = adm.calls.slice(n);
      return { row: [].concat(c.find((x) => x.write === 'events')?.body || [])[0] || {}, upload: c.find((x) => x.upload)?.upload, removed: JSON.stringify(c.filter((x) => x.removed)) };
    };
    const file = { name: 'ttd baru.png', mimeType: 'image/png', buffer: signature };
    const mode = dialog.getByLabel('Tanda tangan di sertifikat');
    const picker = dialog.locator('input[type=file]');

    await openEdit();
    check('form shows the stored choice and image', (await mode.inputValue()) === 'with' && (await dialog.getByAltText('Pratinjau tanda tangan').getAttribute('src')) === OLD);
    await picker.setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
    check('a file that is not an image is refused', /harus PNG, JPG, atau WebP/.test(await dialog.innerText()));
    await picker.setInputFiles({ ...file, buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
    check('an image above 2 MB is refused', /maksimal 2 MB/.test(await dialog.innerText()));
    await picker.setInputFiles(file);
    check('the new image is previewed before saving', /^blob:/.test(await dialog.getByAltText('Pratinjau tanda tangan').getAttribute('src')) && !adm.calls.some((c) => c.upload));
    await dialog.getByAltText('Pratinjau tanda tangan').scrollIntoViewIfNeeded();
    if (out) await a.screenshot({ path: `${out}/${BROWSER}-${key}-edit-tanda-tangan.png` });
    await dialog.evaluate((d) => d.setAttribute('data-audit', ''));
    await a.evaluate(AXE);
    const v = await a.evaluate(async () => (await window.axe.run('[data-audit] fieldset', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target).join(' | ')}`));
    check('edit form: axe WCAG 2.1 AA', v.length === 0, v.join('; '));
    let r = await save();
    check('saving uploads the image and stores its address', /\/assets\//.test(r.upload || '') && /\/assets\/.*ttd_baru\.png$/.test(r.row.certificate_signature_url || '') && r.row.certificate_with_signature === true, JSON.stringify(r));
    check('the replaced image is removed from storage', /ttd-lama\.png/.test(r.removed), r.removed);

    await openEdit();
    await mode.selectOption('without');
    check('"without": no upload field', (await picker.count()) === 0);
    if (out) await a.screenshot({ path: `${out}/${BROWSER}-${key}-edit-tanpa.png` });
    r = await save();
    check('"without" is saved; the image is kept for later', r.row.certificate_with_signature === false && r.row.certificate_signature_url === OLD && r.removed === '[]', JSON.stringify(r));

    await openEdit();
    await dialog.getByRole('button', { name: 'Hapus gambar' }).click();
    check('tracking on: no warning about the form', !/Pelacakan status formulir dimatikan/.test(await dialog.innerText()));
    r = await save();
    check('removing the image keeps the blank line', r.row.certificate_with_signature === true && r.row.certificate_signature_url === '' && /ttd-lama/.test(r.removed), JSON.stringify(r));
    adm.tables.forms = [{ ...FORM, requires_tracking: false }];
    await openEdit();
    check('tracking off: the committee is warned', /Pelacakan status formulir dimatikan/.test(await dialog.innerText()));
    check('admin: no script errors', a.errors.length === 0, a.errors.join(' | '));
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
