// QR posters (registration and attendance): the QR must be readable and correct for short and very long
// texts, nothing may touch the frame, and the picture must be the same in the light and dark theme.
// The same file lives in cnt-it-apd-web (scripts/ui/) and bapekkris-web (e2e/). No database access.
//   npm i --no-save playwright-core@1.65.2
//   BROWSER=chrome|webkit|android node <this file> [output-folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';

let REPO = dirname(fileURLToPath(import.meta.url));
while (!existsSync(resolve(REPO, 'package.json'))) REPO = dirname(REPO);
const mod = createRequire(REPO + '/')('jsqr');
const jsQR = mod.default || mod;
const THEME_KEY = /CHOICE_KEY = '([^']+)'/.exec(readFileSync(`${REPO}/src/lib/theme.ts`, 'utf8'))[1];
const BROWSER = (process.env.BROWSER || 'chrome').toLowerCase();
const PORT = Number(process.env.PORT) || 5178 + ['chrome', 'webkit', 'android'].indexOf(BROWSER);
const out = process.argv[2];
const results = [];
const check = (name, ok, info = '') => { results.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` ${info}`}`); };

const SITE = 'https://contoh.example';
const long = 'Pelatihan Kepemimpinan dan Kolaborasi Lintas Departemen Bersama Seluruh Tim Pengembang Aplikasi Tahun Dua Ribu Dua Puluh Tujuh';
const event = { title: 'Contoh Acara' };
const CASES = {
  pendaftaran: { title: 'Pendaftaran Contoh Acara', description: 'Contoh formulir pendaftaran acara', category: 'Kegiatan', deadline: '2026-12-27T23:59:00', event, formUrl: `${SITE}/?form=form-contoh#form` },
  'absen-mandiri': { kind: 'attendance', title: 'Contoh Acara', category: 'Absen peserta terdaftar', subtitle: 'Sudah mendaftar? Pindai QR ini, lalu isi NIP atau ID pendaftaran.', instruction: 'Untuk mencatat kehadiran Anda pada hari acara', filePrefix: 'poster-absen', formUrl: `${SITE}/?absen=${'0123456789abcdef'.repeat(2)}#absen` },
  'teks-panjang': { title: long, description: `${long}. ${long}.`, category: 'Pelatihan dan pengembangan kompetensi pegawai', deadline: '2026-12-27T23:59:00', event: { title: long }, formUrl: `${SITE}/?form=${'formulir-panjang-'.repeat(6)}#form` },
  'kata-panjang': { title: 'A'.repeat(90), formUrl: `${SITE}/?form=x#form` },
  minimal: { title: 'Survei', formUrl: `${SITE}/?form=s#form` }
};

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((r, j) => { vite.stdout.on('data', (d) => { if (String(d).includes('Local')) r(); }); setTimeout(() => j(new Error('vite did not start')), 30000); });
const browser = BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const hashes = {};
try {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: BROWSER === 'android' ? { width: 390, height: 844 } : { width: 1366, height: 900 }, colorScheme: theme, serviceWorkers: 'block', timezoneId: 'Asia/Jakarta', ...(BROWSER === 'android' ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript(([k, t]) => { try { localStorage.setItem(k, t); } catch { /* */ } }, [THEME_KEY, theme]);
    await ctx.route(/supabase\.co\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForTimeout(1500);
    for (const [name, opts] of Object.entries(CASES)) {
      const r = await page.evaluate(async (o) => {
        const { generateFormQrPoster } = await import('/src/utils/qrPosterGenerator.ts');
        const p = await generateFormQrPoster(o);
        const img = new Image(); img.src = p.dataUrl; await img.decode();
        const c = document.createElement('canvas'); c.width = 1200; c.height = 1700;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 1200, 1700);
        const px = x.getImageData(0, 0, 1200, 1700).data;
        // Nothing may be drawn in the 20 px strip just inside the gold line
        let spill = 0;
        for (let yy = 80; yy < 1620; yy++) for (const xs of [80, 1100]) for (let xx = xs; xx < xs + 20; xx++) { const i = (yy * 1200 + xx) * 4; if (px[i] + px[i + 1] + px[i + 2] < 700) spill++; }
        let s = ''; for (let i = 0; i < px.length; i += 32768) s += String.fromCharCode(...px.subarray(i, i + 32768));
        return { w: img.naturalWidth, h: img.naturalHeight, spill, file: p.fileName, bytes: p.blob.size, url: p.dataUrl, px: btoa(s) };
      }, opts);
      const px = Buffer.from(r.px, 'base64');
      const qr = jsQR(new Uint8ClampedArray(px), 1200, 1700)?.data;
      check(`[${theme}] ${name}: QR opens the right address`, qr === opts.formUrl, qr);
      check(`[${theme}] ${name}: print size, nothing on the frame`, r.w === 2400 && r.h === 3400 && r.spill === 0, JSON.stringify({ w: r.w, h: r.h, spill: r.spill }));
      check(`[${theme}] ${name}: file is a PNG below 2 MB`, /\.png$/.test(r.file) && r.bytes < 2_000_000, `${r.file} ${r.bytes}`);
      if (theme === 'light') hashes[name] = px; else check(`${name}: same poster in light and dark theme`, px.equals(hashes[name]));
      if (out && theme === 'light') writeFileSync(`${out}/${BROWSER}-${name}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
    }
    await ctx.close();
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
