// Social Wellbeing Generator (admin tab "Social Wellbeing") with a fake super-admin session,
// served by `vite preview` so the strict production CSP applies to the fonts and template images.
// Checks: labels, validation, preview rendering, photo upload/zoom/drag (local only, nothing sent
// to Supabase except the card log: type + channel, answered locally), gender/role switches, PNG download size (1588 × 1119), phone layout, no CSP errors.
//   node scripts/ui/ui-wellbeing.mjs [--no-build]      (SHOT_DIR=/tmp/x saves screenshots for visual review)
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
const sharp = require('sharp');
const PORT = 5199;
const SHOT_DIR = process.env.SHOT_DIR || '';
const S = 1588 / 793.7007874015748;

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Synthetic test photo: green with a red square in the middle (never a real person / production file).
const work = mkdtempSync(join(tmpdir(), 'wb-ui-'));
const downloads = join(work, 'dl');
const photoPath = join(work, 'foto-uji.png');
const red = await sharp({ create: { width: 120, height: 120, channels: 3, background: '#e02020' } }).png().toBuffer();
writeFileSync(photoPath, await sharp({ create: { width: 600, height: 800, channels: 3, background: '#18a058' } }).composite([{ input: red, left: 240, top: 340 }]).png().toBuffer());

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => preview.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

const RECORD = () => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.effectiveDirective} ← ${e.blockedURI || 'inline'}`));
};

// Number of upcoming card-log requests to cancel, imitating Safari iOS dropping the request when the
// download dialog or share sheet suspends the page (seen in production logs on 9 Dec: OPTIONS only).
let abortLogs = 0;

async function openAdmin({ width = 1440, theme = 'light' } = {}) {
  const page = await browser.newPage();
  const errors = [];
  const bigPosts = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', (r) => { if (r.method() !== 'GET' && (r.postData() || '').length > 5000) bigPosts.push(`${r.method()} ${r.url().slice(0, 80)}`); });
  await page.setViewport({ width, height: 900 });
  await page.evaluateOnNewDocument((t) => localStorage.setItem('cnt_theme_choice', t), theme);
  await page.evaluateOnNewDocument(RECORD);
  // The card log RPC is answered locally (nothing written); everything else that writes is blocked
  const { blocked, faked } = await useAdminSession(page, await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' }), {
    fakeRpc: { log_wellbeing_card: () => (abortLogs > 0 ? (abortLogs--, { abort: true }) : { data: null }) }
  });
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 20000 }).catch(() => {});
  return { page, errors, blocked, faked, bigPosts };
}

const pixel = (page, x, y) => page.evaluate(([px, py]) => {
  const c = document.querySelector('[data-wellbeing-preview]');
  return c ? [...c.getContext('2d').getImageData(Math.round(px), Math.round(py), 1, 1).data].slice(0, 3) : null;
}, [x, y]);
const waitRendered = (page) => page.waitForFunction(() => document.fonts.check('20px "WB League Spartan"') && document.fonts.check('20px "WB Mali"'), { timeout: 15000 }).then(() => sleep(600));
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), png: buf.slice(1, 4).toString() === 'PNG' });
async function downloadOnce(page) {
  rmSync(downloads, { recursive: true, force: true });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
  await page.evaluate(() => [...document.querySelectorAll('#admin-wellbeing button[type=submit]')].find(b => /Unduh PNG/.test(b.textContent))?.click());
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    let files = [];
    try { files = readdirSync(downloads).filter(f => !f.endsWith('.crdownload')); } catch {}
    if (files.length) return { name: files[0], buf: readFileSync(join(downloads, files[0])) };
  }
  return null;
}
// Longest inputs the form accepts (maxLength 80): a long multi-word name and one word without spaces.
const LONG_WORDS = 'Muhammad Abdurrahman Wicaksono Putra Pratama Kusumawardhana Nugroho Setiawan Adi Uji';
const LONG_WORD = 'A'.repeat(90);
async function longInputs(page, tag) {
  const lengths = [];
  for (const [n, text] of [[0, LONG_WORDS], [1, LONG_WORD]]) {
    for (const kind of ['condolence', 'wedding', 'baby', 'birthday']) {
      await pick(page, kind);
      if (kind === 'birthday') await segment(page, 'Department Head');
      const ids = { condolence: ['wb-parentName', 'wb-employee'], wedding: ['wb-employee', 'wb-spouse'], baby: ['wb-babyName', 'wb-employee'], birthday: ['wb-leaderName'] }[kind];
      for (const id of ids) await type(page, id, text);
      if (await page.$('#wb-departmentChoice')) {
        await page.select('#wb-departmentChoice', '__other__');
        await page.waitForSelector('#wb-department', { timeout: 3000 });
        await type(page, 'wb-department', text);
      }
      await sleep(500);
      lengths.push(...await page.$$eval('#admin-wellbeing input[type=text]', (els) => els.map((e) => e.value.length)));
      if (n === 0 && SHOT_DIR) await (await page.$('[data-wellbeing-preview]')).screenshot({ path: join(SHOT_DIR, `wellbeing-long-${tag}-${kind}.png`) });
    }
  }
  check(`${tag}: long inputs are capped at 80 characters`, lengths.length > 0 && Math.max(...lengths) === 80, `(max ${Math.max(...lengths)})`);
  const blank = await page.evaluate(() => {
    const c = document.querySelector('[data-wellbeing-preview]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++;
    return lit < 100;
  });
  check(`${tag}: preview still draws with the longest inputs`, !blank);
}
const pick = (page, kind) => page.click(`[data-wellbeing-kind="${kind}"]`).then(() => sleep(500));
const segment = (page, text) => page.evaluate((t) => [...document.querySelectorAll('#admin-wellbeing [role=group] button')].find(b => b.textContent.includes(t))?.click(), text).then(() => sleep(400));
const type = async (page, id, value) => { await page.$eval(`#${id}`, (el) => { el.focus(); el.select(); }); await page.keyboard.press('Backspace'); await page.type(`#${id}`, value); };

try {
  const { page, errors, blocked, faked, bigPosts } = await openAdmin();
  const label = await page.evaluate(() => document.querySelector('aside [data-admin-tab="wellbeing"]')?.textContent || '');
  check('sidebar has the Social Wellbeing tab', /Social Wellbeing/.test(label), JSON.stringify(label));
  await page.click('aside [data-admin-tab="wellbeing"]');
  await page.waitForSelector('[data-wellbeing-preview]', { timeout: 10000 });
  await waitRendered(page);

  const kinds = await page.evaluate(() => [...document.querySelectorAll('[data-wellbeing-kind]')].map(b => `${b.dataset.wellbeingKind}:${b.getAttribute('aria-checked')}`));
  check('four greeting types, duka cita selected first', JSON.stringify(kinds) === JSON.stringify(['condolence:true', 'wedding:false', 'baby:false', 'birthday:false']), JSON.stringify(kinds));
  const unlabelled = () => page.evaluate(() => [...document.querySelectorAll('#admin-wellbeing input:not([type=hidden]), #admin-wellbeing select, #admin-wellbeing textarea')]
    .filter(el => !(el.id && document.querySelector(`label[for="${el.id}"]`)) && !el.closest('label')).map(el => el.outerHTML.slice(0, 80)));
  check('condolence: every control has a label', (await unlabelled()).length === 0, JSON.stringify(await unlabelled()));
  const bg = await pixel(page, 1500, 700);
  check('preview draws the condolence template (dark stone)', bg && bg[0] < 140 && Math.abs(bg[0] - bg[2]) < 30, JSON.stringify(bg));
  check('template fonts load under the production CSP', await page.evaluate(() => document.fonts.check('20px "WB Glacial Indifference"') && document.fonts.check('20px "WB League Spartan"')));

  await page.evaluate(() => [...document.querySelectorAll('#admin-wellbeing button[type=submit]')].find(b => /Unduh PNG/.test(b.textContent))?.click());
  await sleep(300);
  const invalid = await page.evaluate(() => [...document.querySelectorAll('#admin-wellbeing [aria-invalid="true"]')].map(e => e.id));
  check('condolence: empty form marks parent, employee and department invalid', ['wb-parentName', 'wb-employee', 'wb-departmentChoice'].every(id => invalid.includes(id)), JSON.stringify(invalid));

  await type(page, 'wb-parentName', 'Orang Tua Uji Otomatis');
  await segment(page, 'Laki-laki');
  await type(page, 'wb-employee', 'Pegawai Uji Otomatis');
  const deptOptions = await page.evaluate(() => [...document.querySelectorAll('#wb-departmentChoice option')].map(o => o.value).filter(v => v && v !== '__other__'));
  check('department dropdown lists the departments table', deptOptions.length >= 5, `(${deptOptions.length})`);
  await page.select('#wb-departmentChoice', deptOptions[0]);
  await page.select('#wb-departmentChoice', '__other__');
  check('"Lainnya" shows a free-text department field', Boolean(await page.$('#wb-department')));
  await page.select('#wb-departmentChoice', deptOptions[0]);
  const dl1 = await downloadOnce(page);
  const s1 = dl1 && pngSize(dl1.buf);
  check('condolence: downloads a 1588 × 1119 PNG', Boolean(s1?.png && s1.w === 1588 && s1.h === 1119), dl1 ? `${dl1.name} ${s1.w}×${s1.h} ${(dl1.buf.length / 1024).toFixed(0)} KB` : 'no file');
  check('condolence: file name follows the parent name', dl1?.name === 'ucapan-duka-cita-orang-tua-uji-otomatis.png', dl1?.name);

  // Wedding: photo required, local only, zoom + drag
  await pick(page, 'wedding');
  check('wedding: does not inherit the condolence employee name', await page.$eval('#wb-employee', (el) => el.value === ''));
  await type(page, 'wb-employee', 'Pengantin Uji');
  await type(page, 'wb-spouse', 'Pasangan Uji');
  await page.evaluate(() => [...document.querySelectorAll('#admin-wellbeing button[type=submit]')].find(b => /Unduh PNG/.test(b.textContent))?.click());
  await sleep(300);
  check('wedding: download without a photo asks for one', await page.evaluate(() => /Unggah foto pasangan/.test(document.querySelector('#admin-wellbeing')?.innerText || '')));
  check('wedding: zoom is disabled until a photo is chosen', await page.evaluate(() => document.querySelector('#wb-photo-zoom')?.disabled === true));
  const input = await page.$('#admin-wellbeing input[type=file]');
  await input.uploadFile(photoPath);
  await page.waitForFunction(() => document.querySelector('#wb-photo-zoom')?.disabled === false, { timeout: 5000 }).catch(() => {});
  await sleep(500);
  const cx = (66.33 + 238.59 / 2) * S, cy = (140.59 + 313.28 / 2) * S;
  const centre = await pixel(page, cx, cy);
  const side = await pixel(page, cx - 80, cy + 120);
  check('wedding: uploaded photo fills the frame (red centre, green around)', centre && centre[0] > 180 && centre[1] < 90 && side && side[1] > 120 && side[0] < 90, JSON.stringify({ centre, side }));
  check('wedding: photo controls are enabled', await page.evaluate(() => !document.querySelector('#wb-photo-zoom').disabled && !document.querySelector('#wb-photo-y').disabled));
  await page.evaluate(() => { const r = document.querySelector('#wb-photo-zoom'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(r, '2.5'); r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400);
  check('wedding: zoom slider changes the zoom', await page.evaluate(() => Number(document.querySelector('#wb-photo-zoom').value) > 2));
  const box = await (await page.$('[data-wellbeing-preview]')).boundingBox();
  const k = box.width / 1588;
  await page.mouse.move(box.x + cx * k, box.y + cy * k);
  await page.mouse.down();
  await page.mouse.move(box.x + cx * k, box.y + cy * k - 90, { steps: 6 });
  await page.mouse.up();
  await sleep(400);
  const afterDrag = await pixel(page, cx, cy);
  check('wedding: dragging the preview moves the photo', afterDrag && afterDrag[1] > 120 && afterDrag[0] < 90, JSON.stringify(afterDrag));
  if (SHOT_DIR) await (await page.$('#admin-wellbeing')).screenshot({ path: join(SHOT_DIR, 'wellbeing-web-light.png') });
  const dl2 = await downloadOnce(page);
  const s2 = dl2 && pngSize(dl2.buf);
  check('wedding: downloads a 1588 × 1119 PNG', Boolean(s2?.png && s2.w === 1588 && s2.h === 1119), dl2?.name);
  if (SHOT_DIR && dl2) writeFileSync(join(SHOT_DIR, dl2.name), dl2.buf);

  // Baby: template follows the baby's gender
  await pick(page, 'baby');
  await waitRendered(page);
  const boy = await pixel(page, 1450, 60);
  await segment(page, 'Perempuan');
  await sleep(600);
  const girl = await pixel(page, 1450, 60);
  check('baby: boy uses the blue template, girl the pink one', boy && girl && boy[2] > boy[0] && girl[0] > girl[2], JSON.stringify({ boy, girl }));

  // Birthday: DH asks for the department, GH does not
  await pick(page, 'birthday');
  check('each type keeps its own inputs and photo (birthday starts empty)', await page.evaluate(() =>
    document.querySelector('#wb-photo-zoom')?.disabled === true && document.querySelector('#wb-leaderName')?.value === ''));
  check('birthday GH: no department field', !(await page.$('#wb-departmentChoice')));
  await segment(page, 'Department Head');
  check('birthday DH: department field appears', Boolean(await page.$('#wb-departmentChoice')));
  await type(page, 'wb-leaderName', 'Kepala Departemen Uji');
  await page.select('#wb-departmentChoice', deptOptions[deptOptions.length - 1]);
  await (await page.$('#admin-wellbeing input[type=file]')).uploadFile(photoPath);
  await sleep(700);
  const bcentre = await pixel(page, 565.17 * S, 279.66 * S);
  check('birthday: photo sits in the gold frame', bcentre && bcentre[0] > 180 && bcentre[1] < 90, JSON.stringify(bcentre));
  const dl3 = await downloadOnce(page);
  const s3 = dl3 && pngSize(dl3.buf);
  check('birthday: downloads a 1588 × 1119 PNG', Boolean(s3?.png && s3.w === 1588 && s3.h === 1119), dl3?.name);
  if (SHOT_DIR && dl3) writeFileSync(join(SHOT_DIR, dl3.name), dl3.buf);
  check('the card is logged once per download (3 downloads → 3 entries)', faked.filter((f) => f.rpc === 'log_wellbeing_card').length === 3, `(${faked.filter((f) => f.rpc === 'log_wellbeing_card').length})`);

  // Safari iOS: the log request is cancelled while the download dialog is open → kept and resent later
  const before = faked.filter((f) => f.rpc === 'log_wellbeing_card').length;
  abortLogs = 1;
  const dl4 = await downloadOnce(page);
  await sleep(300);
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('cnt-wellbeing-pending-logs') || '[]'));
  check('a cancelled log request does not block the download', Boolean(dl4), dl4?.name);
  check('a cancelled log request is kept on the device (type, channel, account, card text)', queued.length === 1 && JSON.stringify(Object.keys(queued[0]).sort()) === '["at","channel","inputs","kind","uid"]' && queued[0].kind === 'birthday' && queued[0].inputs?.role === 'DH' && queued[0].inputs?.leaderName === 'Kepala Departemen Uji', JSON.stringify(queued.map((q) => ({ kind: q.kind, channel: q.channel, keys: Object.keys(q.inputs || {}) }))));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(800);
  const resent = faked.filter((f) => f.rpc === 'log_wellbeing_card').slice(before);
  check('the kept log is resent when the page is visible again', resent.length === 1 && resent[0].body.p_kind === 'birthday' && resent[0].body.p_channel === 'download' && resent[0].body.p_inputs?.leaderName === 'Kepala Departemen Uji', JSON.stringify(resent.map((r) => r.body)));
  check('the device queue is empty after the resend', await page.evaluate(() => localStorage.getItem('cnt-wellbeing-pending-logs') === null));

  const logs = faked.filter((f) => f.rpc === 'log_wellbeing_card');
  check('nothing else is sent to Supabase while generating (no writes, no uploads)', blocked.length === 0 && faked.length === logs.length && bigPosts.length === 0, JSON.stringify({ blocked, faked: faked.filter((f) => f.rpc !== 'log_wellbeing_card'), bigPosts }));
  const CARD_KEYS = { condolence: ['department', 'employee', 'parentGender', 'parentName'], wedding: ['employee', 'spouse'], baby: ['babyGender', 'babyName', 'employee'], birthday: ['department', 'leaderName', 'role'] };
  check('each download is logged with the card type, channel and card text (known keys only, never the photo)', logs.length > 0 && logs.every((l) => JSON.stringify(Object.keys(l.body || {}).sort()) === '["p_channel","p_inputs","p_kind"]' && l.body.p_channel === 'download' && CARD_KEYS[l.body.p_kind] && Object.keys(l.body.p_inputs || {}).length > 0 && Object.keys(l.body.p_inputs).every((k) => CARD_KEYS[l.body.p_kind].includes(k)) && Object.values(l.body.p_inputs).every((v) => typeof v === 'string' && v.length <= 80 && !v.startsWith('data:'))), JSON.stringify(logs.map((l) => ({ kind: l.body.p_kind, keys: Object.keys(l.body.p_inputs || {}) }))));
  check('no CSP violations', (await page.evaluate(() => window.__csp)).length === 0, JSON.stringify(await page.evaluate(() => window.__csp)));
  check('no page errors (web)', errors.length === 0, JSON.stringify(errors));

  // Dark theme and phone layouts
  for (const [width, theme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
    const m = await openAdmin({ width, theme });
    if (width < 1024) {
      await m.page.click('[data-admin-menu-toggle]');
      await m.page.waitForSelector('[role=dialog] [data-admin-tab="wellbeing"]', { timeout: 5000 });
      await m.page.click('[role=dialog] [data-admin-tab="wellbeing"]');
    } else {
      await m.page.click('aside [data-admin-tab="wellbeing"]');
    }
    await m.page.waitForSelector('[data-wellbeing-preview]', { timeout: 10000 });
    await pick(m.page, 'wedding');
    await waitRendered(m.page);
    const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const tag = `${width < 1024 ? 'ponsel' : 'web'}-${theme}`;
    check(`${tag}: no horizontal scroll`, overflow <= 0, `(${overflow}px)`);
    check(`${tag}: no page errors or CSP violations`, m.errors.length === 0 && (await m.page.evaluate(() => window.__csp)).length === 0, JSON.stringify(m.errors));
    if (SHOT_DIR) await (await m.page.$('#admin-wellbeing')).screenshot({ path: join(SHOT_DIR, `wellbeing-${tag}.png`) });
    await longInputs(m.page, tag);
    const overflowLong = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${tag}: no horizontal scroll with the longest inputs`, overflowLong <= 0, `(${overflowLong}px)`);
    check(`${tag}: no page errors with the longest inputs`, m.errors.length === 0 && (await m.page.evaluate(() => window.__csp)).length === 0, JSON.stringify(m.errors));
    await m.page.close();
  }
} finally {
  await browser.close();
  try { process.kill(-preview.pid, 'SIGTERM'); } catch { preview.kill('SIGTERM'); }
  rmSync(work, { recursive: true, force: true });
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
