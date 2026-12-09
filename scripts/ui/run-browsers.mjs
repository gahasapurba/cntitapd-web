// Runs UI test scripts in every browser and prints one summary table.
//   node scripts/ui/run-browsers.mjs ui-smoke ui-admin ...        (default: the core suites)
//   BROWSERS=chrome,webkit node scripts/ui/run-browsers.mjs ...    (default: chrome,webkit,android)
// Each script runs as its own process with BROWSER=<name> (see browserLaunch.mjs).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const HERE = fileURLToPath(new URL('.', import.meta.url));
const scripts = process.argv.slice(2).length ? process.argv.slice(2) : ['ui-smoke', 'ui-router', 'ui-axe', 'ui-admin', 'ui-wellbeing', 'ui-kudos-aspirasi', 'ui-parity'];
const browsers = (process.env.BROWSERS || 'chrome,webkit,android').split(',');
const rows = [];
for (const s of scripts) {
  for (const b of browsers) {
    const t = Date.now();
    const r = spawnSync('node', [`${HERE}${s.replace(/\.mjs$/, '')}.mjs`], { env: { ...process.env, BROWSER: b }, encoding: 'utf8', timeout: 15 * 60_000, maxBuffer: 64 << 20 });
    const out = (r.stdout || '') + (r.stderr || '');
    const m = out.match(/(\d+) passed, (\d+) failed/);
    const fails = out.split('\n').filter((l) => /^FAIL/.test(l)).map((l) => l.slice(0, 300));
    const row = { script: s, browser: b, passed: m ? +m[1] : 0, failed: m ? +m[2] : (r.status === 0 ? 0 : 1), secs: Math.round((Date.now() - t) / 1000), crashed: !m };
    rows.push(row);
    console.log(`${row.crashed ? 'CRASH' : row.failed ? 'FAIL ' : 'OK   '} ${s} [${b}] ${row.passed} passed, ${row.failed} failed (${row.secs}s)`);
    for (const f of fails) console.log('    ' + f);
    if (!m) console.log('    ' + out.split('\n').filter(Boolean).slice(-6).join('\n    '));
  }
}
const bad = rows.filter((r) => r.failed || r.crashed);
console.log(`\nTOTAL ${rows.reduce((a, r) => a + r.passed, 0)} passed, ${rows.reduce((a, r) => a + r.failed, 0)} failed, ${bad.length} runs not clean of ${rows.length}`);
process.exit(bad.length ? 1 : 0);
