#!/usr/bin/env node
// Turns e2e/results/latest.json into the "Hasil Uji" table (one row per checklist line, one status column
// per matrix + notes) and writes it as JSON rows (e2e/results/hasil-uji.json) for the Google Sheet.
//   node e2e/report.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { CHECKLIST } from './checklist.mjs';
import { MATRICES } from './lib/matrix.mjs';
import { REPO } from './lib/env.mjs';

const latest = JSON.parse(readFileSync(`${REPO}/e2e/results/latest.json`, 'utf8'));
const header = ['No', 'Fase', 'Kategori', 'Skenario', ...MATRICES.map((m) => m.label), 'Catatan', 'Mode admin', 'Run terakhir'];
const rows = CHECKLIST.map((c) => {
  const res = MATRICES.map((m) => latest.results[`${c.no}|${m.id}`]);
  const statuses = res.map((r) => r?.status || 'Pending');
  // Notes: the first matrix's note, plus any different failure notes per matrix
  const notes = [];
  for (const [i, r] of res.entries()) {
    if (!r?.note) continue;
    const text = r.note.replace(/^\[admin (fake|real)\]\s*/, '');
    // Notes that differ only in generated codes, times, file stamps or counts of test rows are the same note
    const norm = (x) => x.replace(/UJ[A-Z]?\d+|\d{2}:\d{2}:\d{2}|\d{10,}|\d+(\.\d+)? ?KB|web-light|web-dark|mobile-light|mobile-dark/g, '#');
    if (!notes.some((n) => norm(n.text) === norm(text))) notes.push({ m: MATRICES[i].id, text });
  }
  const note = notes.length === 1 ? notes[0].text : notes.map((n) => `${n.m}: ${n.text}`).join(' | ');
  const mode = res.map((r) => (r?.note.match(/^\[admin (fake|real)\]/) || [])[1]).find(Boolean) || '';
  const run = res.map((r) => r?.run).filter(Boolean).sort().pop() || '';
  return [c.no, c.phase, c.category, c.scenario, ...statuses, note.slice(0, 1500), mode === 'fake' ? 'admin palsu, tanpa tulis ke DB' : mode === 'real' ? 'admin nyata, baris UJI OTOMATIS' : '', run];
});
writeFileSync(`${REPO}/e2e/results/hasil-uji.json`, JSON.stringify({ header, rows }, null, 1));
const tally = {};
for (const r of rows) for (const s of r.slice(4, 8)) tally[s] = (tally[s] || 0) + 1;
console.log(`${rows.length} baris × ${MATRICES.length} matriks: ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ')} → e2e/results/hasil-uji.json`);
