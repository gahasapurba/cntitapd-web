// Admin > Sertifikat: committee certificates (filled from the member list) and free-text ones. Covers the form,
// what is stored, the printed certificate at the shortest and longest text, the public page, revoking and deleting.
// The same file lives in cnt-it-apd-web (scripts/ui/) and bapekkris-web (e2e/): both sites must behave the same.
// Every Supabase request is answered here with synthetic data, nothing reaches the database.
//   npm i --no-save playwright-core@1.65.2 axe-core
//   BROWSER=chrome|webkit|android [MATRIX=web|mobile] node <this file> [output-folder]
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
const PORT = Number(process.env.PORT) || 5208 + ['chrome', 'webkit', 'android'].indexOf(BROWSER); // browsers may run at the same time
const BASE = `http://localhost:${PORT}`;
const UA = {
  webkit: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'
};
const MATRICES = [['web-light', 1366], ['web-dark', 1366], ['mobile-light', 390], ['mobile-dark', 390]].filter(([k]) => !process.env.MATRIX || k.startsWith(process.env.MATRIX)); // MATRIX=web|mobile runs half

const results = [];
let tag = '';
const check = (name, ok, info = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${name}${ok ? '' : ` ${info}`}`); };

const now = Date.now();
const wibDay = (d) => new Date(now + 7 * 3600_000 + d * 86400_000).toISOString().slice(0, 10);
const USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };
const TENURES = [{ id: 'ten-uji', code: '2026', title: 'Kepengurusan Uji 2026', is_active: true, sort_order: 0 }, { id: 'ten-lama', code: '2025', title: 'Kepengurusan Uji 2025', is_active: false, sort_order: 1 }];
const ROLES = [{ id: 'r-ketua', tenure_id: 'ten-uji', name: 'Ketua', level: '1', sort_order: 0 }, { id: 'r-anggota', tenure_id: 'ten-uji', name: 'Anggota Bidang', level: '5', sort_order: 1 }];
const DIVISIONS = [{ id: 'div-uji', tenure_id: 'ten-uji', name: 'Dokumentasi, Digitalisasi & Publikasi', sort_order: 0 }, { id: 'div-dua', tenure_id: 'ten-uji', name: 'Sosial', sort_order: 1 }];
const member = (id, name, role_id, division_id, tenure_id = 'ten-uji') => ({ id, name, role_id, division_id, tenure_id, whatsapp: id === 'm-1' ? '081200000000' : '', image: '', motto: '', responsibilities: [], sort_order: 0 });
const MEMBERS = [member('m-1', 'Anggota Uji Satu', 'r-anggota', 'div-uji'), member('m-2', 'Ketua Uji', 'r-ketua', null), member('m-3', 'anggota  uji satu', 'r-anggota', 'div-dua'), member('m-4', 'Anggota Uji Dua', 'r-anggota', 'div-dua'), member('m-5', 'Pengurus Lama Uji', 'r-ketua', null, 'ten-lama')];
const ROW = { id: '', batch_id: 'batch-lama-uji', kind: 'custom', tenure_id: null, title: 'Kelompok Lama', heading: 'Sertifikat Uji', intro: 'Diberikan dengan hormat kepada', recipient_name: 'Penerima Uji', opening: 'atas prestasinya sebagai', highlight: 'Juara 1', closing: '', date_line: '18 Desember 2026', with_signature: true, signers: [{ name: 'Penanda Uji', title: 'Jabatan Uji', signatureUrl: '' }], sort_order: 0, created_at: '2026-01-01T02:00:00Z', revoked_at: null };
const wa = (href) => decodeURIComponent(href || '');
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
    if (table === 'certificates' && req.method() !== 'GET') {
      const target = (url.searchParams.get('id') || '').replace('eq.', '');
      state.calls.push({ write: table, method: req.method(), id: target, body: req.postDataJSON() });
      if (state.failIssue) return json({ message: 'uji gagal' }, 500);
      if (req.method() === 'POST') state.tables.certificates.push(...req.postDataJSON().map((c) => ({ ...c, created_at: new Date().toISOString(), revoked_at: null })));
      if (req.method() === 'PATCH') state.tables.certificates.forEach((c) => { if (c.id === target) Object.assign(c, req.postDataJSON()); });
      if (req.method() === 'DELETE') state.tables.certificates = state.tables.certificates.filter((c) => !(c.id === target && c.revoked_at));
      return json([]);
    }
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


    const state = { calls: [], signature: null, failIssue: false, tables: {
      events: [], forms: [], submissions: [], event_rsvps: [], lucky_draws: [], tenures: TENURES, tenure_roles: ROLES, divisions: DIVISIONS, members: MEMBERS, certificates: [],
      admin_profiles: [{ user_id: USER.id, email: USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, is_owner: true, created_at: new Date(now).toISOString() }]
    }, rpc: { get_issued_certificate: ({ p_id }) => {
      const c = state.tables.certificates.find((x) => x.id === p_id);
      return { data: !c ? [] : c.revoked_at ? [{ status: 'revoked', id: c.id, title: '', heading: '', intro: '', recipient_name: '', opening: '', highlight: '', closing: '', date_line: '', with_signature: false, signers: [], created_at: null }] : [{ status: 'issued', ...c }] };
    } } };
    const [actx, a] = await open(true, state);
    await actx.addInitScript(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copied.push(t); } } }); });
    state.signature = Buffer.from(await a.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 360; const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 900, 360); x.strokeStyle = '#1b2a6b'; x.lineWidth = 12; x.beginPath(); x.moveTo(60, 250);
      x.bezierCurveTo(180, -60, 220, 420, 330, 160); x.bezierCurveTo(390, 20, 420, 330, 520, 190); x.bezierCurveTo(620, 60, 640, 300, 840, 120); x.stroke();
      return c.toDataURL('image/png').split(',')[1];
    }), 'base64');
    const panel = a.locator('#admin-certificates');
    const dialog = a.getByRole('dialog').or(a.getByRole('alertdialog'));
    const openTab = async () => {
      await a.goto('about:blank'); await a.goto(`${BASE}/admin`);
      if (mobile) await a.locator('[data-admin-menu-toggle]').or(a.getByRole('button', { name: 'Ganti menu' })).first().click();
      await a.locator('[data-admin-tab="certificates"]:visible').first().click();
      await panel.getByRole('button', { name: /^Sertifikat kepengurusan/ }).waitFor();
    };
    const previewed = async (name) => { await panel.getByAltText(`Pratinjau sertifikat ${name}`).waitFor(); await a.waitForTimeout(900); };
    const posts = () => state.calls.filter((c) => c.write === 'certificates' && c.method === 'POST');

    // ---------------------------------------------------------------- committee certificates
    await openTab();
    await quality(a, 'kosong');
    await panel.getByRole('button', { name: /^Sertifikat kepengurusan/ }).click();
    const names = async () => panel.getByRole('textbox', { name: /^Nama penerima/ }).evaluateAll((l) => l.map((x) => x.value));
    const jobs = async () => panel.getByRole('textbox', { name: /^Jabatan penerima/ }).evaluateAll((l) => l.map((x) => x.value));
    check('only this period, highest position first, one entry per person', JSON.stringify((await names()).map((n) => n.toLowerCase())) === JSON.stringify(['ketua uji', 'anggota uji satu', 'anggota uji dua']) || JSON.stringify((await names()).map((n) => n.toLowerCase())) === JSON.stringify(['ketua uji', 'anggota uji dua', 'anggota uji satu']), JSON.stringify(await names()));
    check('someone with two positions gets both on one certificate', (await jobs()).includes('Anggota Bidang Dokumentasi, Digitalisasi & Publikasi dan Anggota Bidang Sosial'), JSON.stringify(await jobs()));
    await previewed('Ketua Uji');
    await panel.getByRole('button', { name: /^Terbitkan 3 sertifikat/ }).click();
    check('a signer without a name is refused', /Isi nama setiap penanda tangan/.test(await panel.innerText()) && posts().length === 0);
    await panel.getByLabel(/^Nama penanda tangan/).fill('Penanda Pertama');
    await panel.getByLabel(/^Jabatan(?! penerima)/).first().fill('Ketua Uji');
    const pick = panel.locator('input[type=file]');
    await pick.first().setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
    check('a signature that is not an image is refused', /harus PNG, JPG, atau WebP/.test(await panel.innerText()));
    await pick.first().setInputFiles({ name: 'ttd.png', mimeType: 'image/png', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
    check('a signature above 2 MB is refused', /maksimal 2 MB/.test(await panel.innerText()));
    await pick.first().setInputFiles({ name: 'ttd satu.png', mimeType: 'image/png', buffer: state.signature });
    await panel.getByRole('button', { name: 'Tambah penanda tangan kedua' }).click();
    await panel.getByLabel(/^Nama penanda tangan 2/).fill('Penanda Kedua');
    await panel.getByRole('checkbox', { name: /Anggota Uji Dua/ }).uncheck();
    const row = panel.getByRole('textbox', { name: /^Nama penerima/ }).nth((await names()).findIndex((n) => /satu/i.test(n)));
    await row.fill('Anggota Uji Satu, S.Kom.');
    await panel.getByRole('button', { name: 'Penerima berikutnya' }).click();
    await previewed('Anggota Uji Satu, S.Kom.');
    await quality(a, 'form-kepengurusan');
    check('nothing is uploaded or stored before issuing', !state.calls.some((c) => c.upload) && posts().length === 0);

    state.failIssue = true;
    const submit = async (n) => { await panel.getByRole('button', { name: new RegExp(`^Terbitkan ${n} sertifikat`) }).click(); await dialog.getByRole('button', { name: 'Terbitkan' }).click(); };
    await submit(2);
    await panel.getByText(/Gagal menerbitkan sertifikat/).waitFor();
    await a.waitForTimeout(300);
    check('a failed issue keeps the form and removes the uploaded image', (await names()).length === 3 && state.calls.filter((c) => c.upload).length === 1 && JSON.stringify(state.calls.filter((c) => c.removed)).includes('ttd_satu'));
    state.failIssue = false;
    await submit(2);
    await panel.getByRole('list', { name: /^Penerima Kepengurusan Uji 2026/ }).waitFor();
    const stored = state.tables.certificates.slice();
    const s0 = stored[0] || {};
    check('two certificates stored in one request', stored.length === 2 && new Set(stored.map((c) => c.batch_id)).size === 1 && stored.every((c) => /^crt-[0-9a-f-]{36}$/.test(c.id) && c.kind === 'tenure' && c.tenure_id === 'ten-uji'), JSON.stringify(stored));
    check('stored text: position, period, both signers, corrected name', s0.recipient_name === 'Ketua Uji' && s0.highlight === 'Ketua' && /2026/.test(s0.closing) && s0.signers.length === 2 && /ttd_satu/.test(s0.signers[0].signatureUrl) && s0.signers[1].signatureUrl === '' && stored[1].recipient_name === 'Anggota Uji Satu, S.Kom.', JSON.stringify(s0));
    const list = panel.getByRole('list', { name: /^Penerima Kepengurusan Uji 2026/ });
    await quality(a, 'daftar-terbit');
    check('WhatsApp text carries the name and the link', wa(await list.getByRole('link', { name: /WhatsApp ke Ketua Uji/ }).getAttribute('href')).includes(`sertifikat=${s0.id}`) && /Halo Ketua Uji/.test(wa(await list.getByRole('link', { name: /WhatsApp ke Ketua Uji/ }).getAttribute('href'))));
    await panel.getByRole('button', { name: 'Salin semua tautan' }).click();
    const copied = await a.evaluate(() => window.copied.at(-1));
    check('all links copied as name and link per line', copied?.split('\n').length === 2 && copied.split('\n').every((l) => /^[^\t]+\thttps?:.*sertifikat=crt-/.test(l)), copied);
    const [pdf] = await Promise.all([a.waitForEvent('download', { timeout: 60000 }).catch(() => null), panel.getByRole('button', { name: 'PDF semua' }).click()]);
    const pdfText = pdf ? readFileSync(await pdf.path()).toString('latin1') : '';
    check('one PDF with a page per certificate', /\.pdf$/.test(pdf?.suggestedFilename() || '') && (pdfText.match(/\/Type \/Page\b(?!s)/g) || []).length === 2, pdf?.suggestedFilename());
    if (out && pdf) await pdf.saveAs(`${out}/${BROWSER}-${key}-semua.pdf`);

    await panel.getByRole('button', { name: /^Sertifikat kepengurusan/ }).click();
    const ticks = await panel.getByRole('checkbox').evaluateAll((l) => l.map((x) => `${x.getAttribute('aria-label').split(': ')[1]}:${x.checked}`));
    check('people who already hold one are not ticked again', ticks.includes('Ketua Uji:false') && ticks.includes('Anggota Uji Dua:true'), ticks.join());
    check('the last signers are filled in again', (await panel.getByLabel(/^Nama penanda tangan 2/).inputValue()) === 'Penanda Kedua');
    await panel.getByRole('button', { name: 'Batal' }).click();
    await dialog.getByRole('button', { name: 'Ya, tutup' }).click();

    // ---------------------------------------------------------------- the public page
    const [pctx, p] = await open(false, state);
    const view = async (id) => {
      await p.goto('about:blank'); await p.goto(`${BASE}/?sertifikat=${id}#sertifikat`);
      await p.locator('main img[src^="data:image/png"], main [role=alert]').or(p.getByText(/^Sertifikat (sudah dicabut|tidak ditemukan)$/)).first().waitFor().catch(() => {});
      return p.evaluate(async () => {
        const text = document.querySelector('main')?.innerText || '';
        const img = document.querySelector('main img[src^="data:image/png"]');
        if (!img) return { text };
        await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const ink = (l, t, w, h) => { const d = x.getImageData(l, t, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++; return n; };
        // under the gold rule, and between the text and the signatures, must be empty; so must the strips inside the frame
        return { text, w: c.width, above: ink(200, 752, 2080, 14), gap: ink(200, 1232, 2080, 12), body: ink(200, 790, 2080, 440), left: ink(118, 130, 22, 1490), right: ink(2340, 130, 22, 1490), sign: ink(150, 1246, 1200, 165) };
      });
    };
    const clean = (r) => r.w === 2480 && r.above === 0 && r.gap === 0 && r.left === 0 && r.right === 0 && r.body > 3000;
    let r = await view(s0.id);
    check('the recipient opens the certificate without signing in', clean(r) && r.sign > 2000 && /Sertifikat sah/.test(r.text) && /Ketua Uji/.test(r.text), JSON.stringify(r));
    await quality(p, 'halaman-penerima');
    const [png] = await Promise.all([p.waitForEvent('download').catch(() => null), p.getByRole('button', { name: 'Unduh PNG' }).click()]);
    check('the recipient downloads PNG and PDF', /ketua-uji\.png$/.test(png?.suggestedFilename() || '') && /\.pdf$/.test((await Promise.all([p.waitForEvent('download').catch(() => null), p.getByRole('button', { name: 'Unduh PDF' }).click()]))[0]?.suggestedFilename() || ''));
    if (out && png) await png.saveAs(`${out}/${BROWSER}-${key}-sertifikat-kepengurusan.png`);
    // Every field at its limit, the widest case
    const words = (n) => 'Penyelenggaraan Kegiatan Wawasan Bersama '.repeat(9).slice(0, n).trim();
    const full = { ...ROW, id: 'crt-11111111-1111-4111-8111-111111111111', heading: words(60), intro: words(80), recipient_name: words(80), opening: words(120), highlight: words(140), closing: words(180), date_line: words(80), signers: [{ name: words(40), title: words(60), signatureUrl: s0.signers[0].signatureUrl }, { name: words(40), title: words(60), signatureUrl: s0.signers[0].signatureUrl }] };
    const tiny = { ...ROW, id: 'crt-22222222-2222-4222-8222-222222222222', intro: '', opening: 'Terima kasih', highlight: '', date_line: '', with_signature: false, signers: [{ name: '', title: '', signatureUrl: '' }] };
    state.tables.certificates.push(full, tiny);
    for (const [n, c] of [['teks-terpanjang', full], ['teks-terpendek', tiny]]) {
      r = await view(c.id);
      check(`${n}: nothing overlaps or leaves the frame`, n === 'teks-terpendek' ? r.w === 2480 && r.gap === 0 && r.body > 1000 : clean(r), JSON.stringify({ ...r, text: '' }));
      const [f] = await Promise.all([p.waitForEvent('download').catch(() => null), p.getByRole('button', { name: 'Unduh PNG' }).click()]);
      if (out && f) await f.saveAs(`${out}/${BROWSER}-${key}-${n}.png`);
    }
    await quality(p, 'halaman-teks-terpanjang');
    state.tables.certificates = stored.slice();
    check('an unknown id is refused', /Sertifikat tidak ditemukan/.test((await view('crt-99999999-9999-4999-8999-999999999999')).text));

    // ---------------------------------------------------------------- free text
    await panel.getByRole('button', { name: /^Sertifikat custom/ }).click();
    await panel.getByRole('button', { name: /^Terbitkan/ }).click();
    check('an empty form names what is missing', /Isi nama kelompok sertifikat/.test(await panel.innerText()));
    await panel.getByLabel(/^Nama kelompok/).fill('Pemenang Lomba Uji');
    await panel.getByLabel(/^Judul sertifikat/).fill('Piagam Penghargaan');
    await panel.getByLabel(/^Kalimat pembuka/).fill('atas prestasinya sebagai');
    await panel.getByLabel(/^Teks besar/).fill('Peserta Terbaik');
    await panel.getByLabel('Tanda tangan di sertifikat').selectOption('without');
    await panel.getByLabel(/^Daftar penerima/).fill('Pemenang Satu | Juara 1\nPemenang Dua\tJuara 2\nPemenang Tiga\npemenang tiga');
    check('repeated lines are skipped and counted', /1 baris ganda dilewati/.test(await panel.innerText()));
    await previewed('Pemenang Satu');
    await quality(a, 'form-custom');
    await submit(3);
    await panel.getByRole('list', { name: 'Penerima Pemenang Lomba Uji' }).waitFor();
    const custom = state.tables.certificates.filter((c) => c.kind === 'custom');
    check('custom: own text per person, common text otherwise, no signature image', JSON.stringify(custom.map((c) => c.highlight)) === '["Juara 1","Juara 2","Peserta Terbaik"]' && custom.every((c) => !c.with_signature && c.tenure_id === null && c.signers.every((s) => !s.signatureUrl)), JSON.stringify(custom.map((c) => [c.highlight, c.signers])));
    r = await view(custom[0].id);
    check('custom certificate opens', clean(r) && /Piagam Penghargaan/.test(r.text) && /Juara 1/.test(r.text), JSON.stringify(r));
    const [cpng] = await Promise.all([p.waitForEvent('download').catch(() => null), p.getByRole('button', { name: 'Unduh PNG' }).click()]);
    if (out && cpng) await cpng.saveAs(`${out}/${BROWSER}-${key}-sertifikat-custom.png`);

    // ---------------------------------------------------------------- revoke, undo, delete
    const winners = panel.getByRole('list', { name: 'Penerima Pemenang Lomba Uji' });
    await winners.getByRole('button', { name: 'Cabut sertifikat Pemenang Satu' }).click();
    await dialog.getByRole('button', { name: 'Ya, cabut' }).click();
    await winners.getByText('Dicabut', { exact: true }).waitFor();
    r = await view(custom[0].id);
    check('a revoked certificate says so, without name or picture', /Sertifikat sudah dicabut/.test(r.text) && !/Pemenang Satu/.test(r.text) && !r.w, r.text);
    await quality(p, 'halaman-dicabut');
    await quality(a, 'daftar-dicabut');
    await winners.getByRole('button', { name: 'Batalkan pencabutan Pemenang Satu' }).click();
    await winners.getByRole('button', { name: 'Cabut sertifikat Pemenang Satu' }).waitFor();
    check('undoing the revocation makes it valid again', /Sertifikat sah/.test((await view(custom[0].id)).text));
    await winners.getByRole('button', { name: 'Cabut sertifikat Pemenang Satu' }).click();
    await dialog.getByRole('button', { name: 'Ya, cabut' }).click();
    await winners.getByRole('button', { name: 'Hapus sertifikat Pemenang Satu' }).click();
    const n = state.calls.length;
    await dialog.getByRole('button', { name: 'Ya, hapus' }).click();
    await winners.getByText('Pemenang Satu').waitFor({ state: 'detached' });
    const after = state.calls.slice(n);
    check('deleting removes only that one', after.filter((c) => c.method === 'DELETE').length === 1 && state.tables.certificates.length === 4 && !after.some((c) => c.removed), JSON.stringify(after));
    check('public page: no script errors', p.errors.length === 0, p.errors.join(' | '));
    check('admin: no script errors', a.errors.length === 0, a.errors.join(' | '));
    await pctx.close(); await actx.close();

    // ---------------------------------------------------------------- division admins
    const [dctx, d] = await open(true, { ...state, calls: [], tables: { ...state.tables, admin_profiles: [{ ...state.tables.admin_profiles[0], role: 'division_admin', division_id: 'div-uji', is_owner: false }] } });
    await d.goto(`${BASE}/admin`);
    if (mobile) await d.locator('[data-admin-menu-toggle]').or(d.getByRole('button', { name: 'Ganti menu' })).first().click();
    await d.locator('[data-admin-tab="members"]:visible').first().waitFor();
    check('division admins do not get the menu', (await d.locator('[data-admin-tab="certificates"]').count()) === 0);
    await dctx.close();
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
