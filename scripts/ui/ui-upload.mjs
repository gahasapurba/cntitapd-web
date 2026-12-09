// Photo upload pipeline (Fase 4): gallery photos are compressed with a thumbnail, profile photos are
// downscaled. Runs with the fake admin session; storage and table writes are answered locally
// (fakeWrites), so nothing reaches Supabase.
//   node scripts/ui/ui-upload.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildFixtures, useAdminSession } from './adminSession.mjs';
import { guardStorage } from './storageGuard.mjs';
import { launchBrowser } from './browserLaunch.mjs';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const require = createRequire(REPO + '/');
const PORT = 5195;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise(r => vite.stdout.on('data', d => { if (String(d).includes('Local')) r(); }));
const browser = await launchBrowser(REPO);
guardStorage(browser); // no production photo downloads (Supabase egress), see storageGuard.mjs

/** Puts a generated phone-sized JPEG (4032×3024) into the file input matched by `selector`; returns its size. */
const pickBigPhoto = (page, selector, name) => page.evaluate(async (sel, fileName) => {
  const c = document.createElement('canvas');
  c.width = 4032; c.height = 3024;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, '#0a3e80'); g.addColorStop(1, '#ffc83d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 60; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
  const file = new File([blob], fileName, { type: 'image/jpeg' });
  const input = document.querySelector(sel);
  const dt = new DataTransfer(); dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return file.size;
}, selector, name);

const setValue = (page, sel, value) => page.evaluate((s, v) => {
  const el = document.querySelector(s);
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}, sel, value);

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  // Measure uploaded file sizes in the page: Playwright-WebKit does not expose Blob/FormData bodies
  // to request interception (postData is empty), so the intercepted body can't be trusted there.
  await page.evaluateOnNewDocument(() => {
    window.__uploads = [];
    const orig = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : input?.url || '';
      const body = init?.body;
      if (/\/storage\/v1\/object\//.test(url) && init?.method && init.method !== 'GET' && body) {
        let file = null;
        if (body instanceof FormData) for (const v of body.values()) { if (v instanceof Blob) file = v; }
        else if (body instanceof Blob) file = body;
        if (file) window.__uploads.push({ path: new URL(url).pathname, size: file.size, type: file.type });
      }
      return orig.apply(this, arguments);
    };
  });
  const pageUploads = async () => page.evaluate(() => window.__uploads || []);
  const withPageSizes = async (list) => {
    const seen = await pageUploads();
    return list.map((f) => { const m = seen.find((u) => u.path === f.path); return m ? { ...f, bytes: m.size, partType: m.type || f.partType } : f; });
  };
  const { blocked, faked } = await useAdminSession(page, await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' }),
    { fakeWrites: ['storage', 'galleries', 'members'] });
  await page.goto(`http://localhost:${PORT}/admin`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForSelector('aside [data-admin-tab]', { timeout: 20000 });

  // Gallery: create an album with one big photo
  await page.click('aside [data-admin-tab="gallery"]');
  await sleep(500);
  await setValue(page, '#admin-gal-title', 'UJI OTOMATIS unggah foto');
  const divValue = await page.evaluate(() => [...document.querySelectorAll('#admin-gal-div option')].find(o => o.value)?.value || '');
  await setValue(page, '#admin-gal-div', divValue);
  await setValue(page, '#admin-gal-desc', 'Uji kompresi foto galeri');
  const original = await pickBigPhoto(page, 'fieldset input[type=file][accept="image/*"][multiple]', 'IMG_4032x3024.jpg');
  await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('form button[type=submit]')].find(b => /Terbitkan ke galeri/.test(b.textContent))?.click());
  for (let i = 0; i < 40 && !faked.some(f => f.table === 'galleries'); i++) await sleep(250);
  const uploads = await withPageSizes(faked.filter(f => f.bytes !== undefined));
  const [thumb, full] = uploads;
  check('gallery: thumbnail is uploaded first, then the photo, under the same __t name',
    uploads.length === 2 && /\/gallery\/thumbs\/[^/]+__t\.jpg$/.test(thumb.path) && /\/gallery\/[^/]+__t\.jpg$/.test(full.path) && thumb.path.replace('/thumbs', '') === full.path,
    JSON.stringify(uploads.map(u => u.path.split('/').slice(-3).join('/'))));
  check('gallery: both files are JPEG', uploads.every(u => u.partType === 'image/jpeg'), JSON.stringify(uploads.map(u => u.partType)));
  check('gallery: photo is much smaller than the original, thumbnail smaller still',
    full && full.bytes < original * 0.6 && thumb.bytes < full.bytes / 3, JSON.stringify({ original, full: full?.bytes, thumb: thumb?.bytes }));
  const galBody = faked.find(f => f.table === 'galleries')?.body;
  const galRow = (Array.isArray(galBody) ? galBody[0] : galBody) || {};
  check('gallery: saved album stores the photo URL (not the thumbnail)', Array.isArray(galRow.photos) && galRow.photos.length === 1 && /\/gallery\/[^/]+__t\.jpg$/.test(galRow.photos[0]) && !galRow.photos[0].includes('/thumbs/'),
    JSON.stringify(galRow.photos));
  await sleep(500);
  check('gallery: success toast', await page.evaluate(() => /berhasil ditambahkan/i.test(document.body.innerText)));

  // Member: replace a profile photo from the edit dialog
  const before = faked.length;
  await page.click('aside [data-admin-tab="members"]');
  await sleep(500);
  await page.evaluate(() => [...document.querySelectorAll('.admin-portal-wrapper button[aria-label^="Edit personel:"]')][0]?.click());
  await page.waitForSelector('[role=dialog]', { timeout: 4000 });
  const memberOriginal = await pickBigPhoto(page, '[role=dialog] input[type=file][accept="image/*"]', 'profil.jpg');
  await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find(b => /Simpan perubahan/.test(b.textContent))?.click());
  for (let i = 0; i < 40 && !faked.slice(before).some(f => f.table === 'members'); i++) await sleep(250);
  const [memUpload] = await withPageSizes(faked.slice(before).filter(f => f.bytes !== undefined));
  check('member: profile photo uploaded to members/ as a small JPEG', Boolean(memUpload) && /\/members\/[^/]+\.jpg$/.test(memUpload.path) && memUpload.bytes < memberOriginal / 8,
    JSON.stringify({ original: memberOriginal, uploaded: memUpload?.bytes, path: memUpload?.path?.split('/').slice(-2).join('/') }));

  check('no request reached the server unanswered (nothing blocked)', blocked.length === 0, JSON.stringify(blocked));
  check('no page errors', errors.length === 0, JSON.stringify(errors));
} finally {
  await browser.close();
  try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
}
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
