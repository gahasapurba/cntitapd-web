// Real Safari (not only the WebKit engine) through safaridriver / WebDriver, on the production build served by
// `vite preview` (strict production CSP). Needs a one-time `sudo safaridriver --enable` by the owner.
// Real Safari cannot intercept requests, so the admin portal with a fake session is covered by the WebKit runs
// (BROWSER=webkit); here: every public page + the admin login, web and phone-width window, light and dark.
// Checks per page: renders without the error screen, no JS errors or CSP violations after start-up, no
// horizontal overflow; plus the motto band (3 colours), the home motto section and the kudos value picker.
// Gallery is skipped to save Supabase egress (real Safari has no storage guard); one session = HTTP cache shared.
//   node scripts/ui/ui-safari.mjs [--no-build] [SHOT_DIR=/path]
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const PORT = 5202;
const DRIVER_PORT = 4456;
const BASE = `http://localhost:${PORT}`;
const SHOT_DIR = process.env.SHOT_DIR || '';
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
console.log('browser: Safari (real, safaridriver)');

if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: REPO, stdio: 'ignore' });
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((r) => preview.stdout.on('data', (d) => { if (String(d).includes('Local')) r(); }));
const driver = spawn('safaridriver', ['--port', String(DRIVER_PORT)], { stdio: 'ignore' });
await sleep(1500);

const W = `http://localhost:${DRIVER_PORT}`;
async function wd(method, path, body) {
  const res = await fetch(W + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (json.value && json.value.error) throw new Error(`${json.value.error}: ${json.value.message}`);
  return json.value;
}
let sid = null;
const S = (p) => `/session/${sid}${p}`;
const exec = (fn, ...args) => wd('POST', S('/execute/sync'), { script: `return (${fn.toString()}).apply(null, arguments)`, args });
const execAsync = (fn, ...args) => wd('POST', S('/execute/async'), { script: `const done = arguments[arguments.length - 1]; Promise.resolve((${fn.toString()}).apply(null, Array.from(arguments).slice(0, -1))).then(done, (e) => done({ __error: String(e) }))`, args });
const go = (url) => wd('POST', S('/url'), { url });
async function waitFor(fn, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await exec(fn).catch(() => false)) return true; await sleep(250); } return false; }

const HOOK = () => {
  if (window.__qa) return;
  window.__qa = { errors: [], csp: [] };
  window.addEventListener('error', (e) => window.__qa.errors.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => window.__qa.errors.push('rejection: ' + String(e.reason && (e.reason.message || e.reason))));
  document.addEventListener('securitypolicyviolation', (e) => window.__qa.csp.push(`${e.effectiveDirective} ← ${e.blockedURI || 'inline'}`));
};
const PAGES = ['home', 'organisasi', 'event', 'kudos', 'aspirasi', 'faq', 'assets', 'form', 'privasi'];
const BAND = ['rgb(47, 111, 214)', 'rgb(20, 163, 139)', 'rgb(244, 180, 0)'];

try {
  const session = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
  sid = session.sessionId;
  const version = session.capabilities?.browserVersion;
  for (const [label, width] of [['web', 1440], ['phone', 390]]) {
    await wd('POST', S('/window/rect'), { width, height: 900, x: 0, y: 0 });
    const inner = await exec(() => window.innerWidth).catch(() => 0);
    for (const theme of ['light', 'dark']) {
      const tag = `${label}-${theme}`;
      await go(`${BASE}/`);
      await exec((t) => { localStorage.setItem('cnt_theme_choice', t); }, theme);
      await go(`${BASE}/`);
      await waitFor(() => Boolean(document.querySelector('header')) && document.body.innerText.length > 200);
      await exec(HOOK);
      const vw = await exec(() => window.innerWidth);
      if (theme === 'light') check(`${label}: window width`, label === 'web' ? vw >= 1200 : vw <= 520, `(innerWidth ${vw}${label === 'phone' ? ', narrowest Safari window' : ''})`);
      const bg = await exec(() => getComputedStyle(document.body).backgroundColor);
      const lum = ((m) => (m ? (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 : -1))((bg.match(/\d+/g) || []).map(Number));
      check(`${tag}: ${theme} theme is applied`, theme === 'dark' ? lum < 0.3 : lum > 0.7, `(${bg})`);
      await waitFor(() => Boolean(document.querySelector('header [aria-hidden="true"].grid')), 8000);
      const band = await exec(() => [...(document.querySelector('header [aria-hidden="true"].grid') || { children: [] }).children].map((s) => getComputedStyle(s).backgroundColor));
      check(`${tag}: header band = 3 motto colours (Akrab, Kompak, Melesat)`, JSON.stringify(band) === JSON.stringify(BAND), JSON.stringify(band));
      const motto = await exec(() => document.querySelector('section[aria-labelledby="home-values"]')?.innerText.replace(/\s+/g, ' ') || '');
      check(`${tag}: home motto section lists the 3 values with their meaning`, /Akrab, Kompak, Melesat dalam setiap kudos/.test(motto) && /Saling mengenal/.test(motto) && /Solid bergerak bersama/.test(motto) && /Terus berinovasi/.test(motto) && !/AKHLAK/i.test(motto));
      if (SHOT_DIR) {
        await exec(() => document.querySelector('section[aria-labelledby="home-values"]')?.scrollIntoView({ block: 'center' }));
        await sleep(300);
        writeFileSync(join(SHOT_DIR, `safari-home-${tag}.png`), Buffer.from(await wd('GET', S('/screenshot')), 'base64'));
      }
      for (const p of PAGES) {
        await exec((id) => { location.hash = id === 'home' ? '' : id; window.scrollTo(0, 0); }, p);
        await sleep(1200);
        const st = await exec(() => ({
          error: /Terjadi Kendala Memuat Halaman/.test(document.body.innerText),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          textLen: (document.querySelector('main') || document.body).innerText.length,
          akhlak: /AKHLAK/i.test(document.body.innerText)
        }));
        check(`${tag} #${p}: renders without the error screen or horizontal overflow`, !st.error && st.overflow <= 1 && st.textLen > 80 && !st.akhlak, JSON.stringify(st));
      }
      // Kudos value picker
      await exec(() => { location.hash = 'kudos'; });
      await waitFor(() => document.querySelectorAll('input[name="kudos-value"]').length > 0);
      const pick = await exec(() => {
        const radios = [...document.querySelectorAll('input[name="kudos-value"]')].map((r) => r.value);
        document.querySelector('input[name="kudos-value"][value="Kompak"]')?.closest('label')?.click();
        return radios;
      });
      await sleep(300);
      const picked = await exec(() => ({ checked: document.querySelector('input[name="kudos-value"]:checked')?.value, text: document.body.innerText.includes('Solid bergerak bersama dan saling melengkapi menuju satu tujuan') }));
      check(`${tag}: kudos offers exactly Akrab, Kompak, Melesat and picking Kompak shows its meaning`, JSON.stringify(pick) === '["Akrab","Kompak","Melesat"]' && picked.checked === 'Kompak' && picked.text, JSON.stringify({ pick, picked }));
      if (SHOT_DIR) writeFileSync(join(SHOT_DIR, `safari-kudos-${tag}.png`), Buffer.from(await wd('GET', S('/screenshot')), 'base64'));
      // Admin login
      await go(`${BASE}/admin`);
      const login = await waitFor(() => Boolean(document.querySelector('input[type="email"]')) && !/Terjadi Kendala/.test(document.body.innerText));
      check(`${tag}: /admin shows the admin login`, login);
      await exec(HOOK);
      const qa = await exec(() => window.__qa);
      check(`${tag}: no JS errors or CSP violations`, qa.errors.length === 0 && qa.csp.length === 0, JSON.stringify(qa));
    }
    void inner;
  }
  console.log(`Safari ${version}`);
} finally {
  if (sid) await wd('DELETE', `/session/${sid}`).catch(() => {});
  driver.kill();
  try { process.kill(-preview.pid); } catch { /* gone */ }
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
