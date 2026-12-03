#!/usr/bin/env node
// Master-checklist runner (Fase 5). Runs the checklist scenarios on the four matrices against the live
// site (default) or a local build, and writes e2e/results/latest.json (merged with earlier runs, so a
// subset can be re-run). See e2e/README.md.
//
//   node e2e/run.mjs [--matrix all|web-light,web-dark,mobile-light,mobile-dark] [--cases 37-80,85]
//                    [--base https://cntitapd.netlify.app] [--headed] [--writes]
//
// Without --writes every write to Supabase is blocked; scenarios that need to write report "Pending".
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKLIST } from './checklist.mjs';
import { pickMatrices } from './lib/matrix.mjs';
import { launch, openPage, sleep } from './lib/browser.mjs';
import { visualAudit } from './lib/visual.mjs';
import { REPO } from './lib/env.mjs';
import publicCases from './cases/public.mjs';
import adminCases from './cases/admin.mjs';
import adminCases2 from './cases/admin2.mjs';
import closingCases from './cases/closing.mjs';
import fase4Cases from './cases/fase4.mjs';
import { adminMode, openAdminPage, closeAdminSessions } from './lib/admin.mjs';

const args = process.argv.slice(2);
const arg = (name, def = null) => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def; };
let BASE = String(arg('base', 'https://cntitapd.netlify.app')).replace(/\/$/, '');
// --base local: start Vite on this checkout (port 5200) and stop it at the end
let vite = null;
if (BASE === 'local') {
  const { spawn } = await import('node:child_process');
  vite = spawn('npx', ['vite', '--port', '5200', '--strictPort'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Vite did not start in 60 s')), 60000);
    vite.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); resolve(); } });
  });
  BASE = 'http://localhost:5200';
}
const matrices = pickMatrices(arg('matrix', 'all'));
const headed = Boolean(arg('headed'));
const allowWrites = Boolean(arg('writes'));
const CASE_TIMEOUT = 150_000;

function parseCases(spec) {
  if (!spec || spec === true) return null;
  const set = new Set();
  for (const part of String(spec).split(',')) {
    const [a, b] = part.split('-').map(Number);
    for (let n = a; n <= (b || a); n++) set.add(n);
  }
  return set;
}
const only = parseCases(arg('cases'));

const CASES = [...adminCases, ...adminCases2, ...publicCases, ...closingCases, ...fase4Cases];
// Run order follows data dependencies (a public write needs the admin row it targets; the portal then checks
// what the visitor sent; #86 tears the test tenure down last). Results are still reported per checklist row.
const RUN_ORDER = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
  18, 57, 81, 82, 19, 20, 21,
  22, 23, 24, 79, 83, 27, 80, 25, 26,
  28, 44, 29, 70, 71, 84, 30, 31, 32, 33, 34, 35, 36,
  ...Array.from({ length: 44 }, (_, i) => 37 + i).filter((n) => ![44, 57, 70, 71, 79, 80].includes(n)),
  85, 86, 87,
  88, 89, 90, 91, 92, 93, 94
];
const ORDERED = RUN_ORDER.map((n) => CHECKLIST.find((c) => c.no === n)).filter(Boolean);
if (ORDERED.length !== CHECKLIST.length) throw new Error(`RUN_ORDER covers ${ORDERED.length}/${CHECKLIST.length} rows`);
const ADMIN_MODE = adminMode(allowWrites);
const byNo = new Map(CASES.map((c) => [c.no, c]));

const RESULTS_DIR = join(REPO, 'e2e/results');
const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const runDir = join(RESULTS_DIR, runId);
mkdirSync(runDir, { recursive: true });
const latestPath = join(RESULTS_DIR, 'latest.json');
const latest = existsSync(latestPath) ? JSON.parse(readFileSync(latestPath, 'utf8')) : { results: {} };

const browser = await launch({ headed });
const shared = {}; // state shared between scenarios of one matrix (e.g. ids of rows created)
let pass = 0, fail = 0, other = 0;

try {
  for (const matrix of matrices) {
    console.log(`\n=== ${matrix.label} (${matrix.id}) → ${BASE} · admin: ${ADMIN_MODE}`);
    shared[matrix.id] = {};
    for (const item of ORDERED) {
      if (only && !only.has(item.no)) continue;
      const def = byNo.get(item.no);
      let status, note;
      const shots = [];
      if (!def) { status = 'Pending'; note = 'Belum diotomasi di runner.'; }
      else if (def.admin && def.realOnly && ADMIN_MODE !== 'real') { status = 'Pending'; note = 'Butuh login admin nyata (E2E_ADMIN_* di .env) + --writes.'; }
      else if (!def.admin && def.needsWrites && !allowWrites) { status = 'Pending'; note = 'Butuh --writes (menulis baris UJI OTOMATIS ke produksi).'; }
      else {
        const problems = [];
        const notes = [];
        const pages = [];
        const t = {
          base: BASE, matrix, browser, shared: shared[matrix.id], allowWrites, mode: ADMIN_MODE,
          downloadDir: join(runDir, 'downloads', matrix.id, String(item.no)),
          /** Opens a page for this matrix; closed automatically after the scenario. */
          open: async (opts = {}) => { const ctx = await openPage(browser, matrix, opts); pages.push(ctx); return ctx; },
          /** Signed-in admin page (real or fake mode, see lib/admin.mjs); { signedIn: false } for the login page. */
          openAdmin: async (opts = {}) => {
            // Fake pages of one matrix share their in-memory writes (like the real database would); a fake page
            // opened during a real run (risky actions) starts from a clean overlay.
            const overlay = (opts.mode || ADMIN_MODE) === 'fake' && ADMIN_MODE === 'fake' ? (shared[matrix.id].__overlay ||= {}) : {};
            const ctx = await openAdminPage(browser, matrix, { mode: ADMIN_MODE, overlay, downloadDir: join(runDir, 'downloads', matrix.id, String(item.no)), ...opts });
            pages.push(ctx); return ctx;
          },
          check: (ok, msg) => { if (!ok) problems.push(msg); return Boolean(ok); },
          note: (msg) => notes.push(msg),
          visual: async (page, where) => { for (const f of await visualAudit(page)) problems.push(`[visual ${where}] ${f}`); },
          shot: async (page, name) => { const p = join(runDir, 'shots', matrix.id, `${item.no}-${name}.png`); mkdirSync(join(runDir, 'shots', matrix.id), { recursive: true }); await page.screenshot({ path: p, fullPage: true }).catch(() => {}); shots.push(p); }
        };
        try {
          const ret = await Promise.race([def.run(t), sleep(CASE_TIMEOUT).then(() => { throw new Error(`timeout ${CASE_TIMEOUT / 1000}s`); })]);
          for (const ctx of pages) {
            if (ctx.errors.length) problems.push(`error JS: ${ctx.errors.slice(0, 2).join(' | ').slice(0, 200)}`);
            if (!allowWrites && ctx.blocked?.length && !def.expectBlockedWrites) problems.push(`penulisan diblokir: ${[...new Set(ctx.blocked)].join(', ')}`);
          }
          if (ret?.status && ret.status !== 'Pass') { status = ret.status; note = [ret.note, ...notes].filter(Boolean).join(' '); }
          else if (problems.length) { status = 'Fail'; note = problems.join(' · '); }
          else { status = 'Pass'; note = [ret?.note, ...notes].filter(Boolean).join(' '); }
          if (def.admin && status !== 'Pending') note = `[admin ${ADMIN_MODE}] ${note}`;
        } catch (err) {
          status = 'Fail';
          note = [...problems, `galat: ${String(err?.message || err).split('\n')[0].slice(0, 220)}`].join(' · ');
        }
        if (status === 'Fail') for (const ctx of pages) await t.shot(ctx.page, 'gagal');
        for (const ctx of pages) await ctx.page.close().catch(() => {});
      }
      if (status === 'Pass') pass++; else if (status === 'Fail') fail++; else other++;
      latest.results[`${item.no}|${matrix.id}`] = { no: item.no, matrix: matrix.id, status, note: note || '', run: runId, base: BASE };
      console.log(`${status.padEnd(7)} #${String(item.no).padStart(2)} ${item.category} ${note ? '— ' + note.slice(0, 300) : ''}`);
      writeFileSync(latestPath, JSON.stringify(latest, null, 1));
    }
  }
} finally {
  await closeAdminSessions();
  await browser.close();
  if (vite) { try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); } }
  // Downloads are only needed during the run (sizes/names are checked live)
  rmSync(join(runDir, 'downloads'), { recursive: true, force: true });
}
console.log(`\n${pass} Pass, ${fail} Fail, ${other} lainnya (N/A, Manual, Pending) — hasil: e2e/results/latest.json, bukti: e2e/results/${runId}/`);
process.exit(fail ? 1 : 0);
