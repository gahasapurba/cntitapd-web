#!/usr/bin/env node
/**
 * Rekonsiliasi storage ↔ database (bucket cnt-media): jumlah berkas harus selalu sesuai rujukan di DB.
 *   - yatim  : berkas di bucket yang tidak dirujuk baris mana pun (mis. unggahan yang dibatalkan);
 *              thumbnail galeri (gallery/thumbs/…) dianggap dirujuk bila foto __t induknya dirujuk;
 *   - hilang : baris yang menunjuk berkas yang tidak ada di bucket.
 *
 *   node scripts/reconcile-storage.cjs            # laporan saja (dipakai job backup harian)
 *   node scripts/reconcile-storage.cjs --apply    # lokal: hapus berkas yatim > 24 jam lewat login admin
 *
 * Butuh SUPABASE_MGMT_TOKEN (baca). --apply juga butuh E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD di .env.
 * Pengaman --apply: berhenti tanpa menghapus bila yatim lebih dari separuh isi bucket atau lebih dari 25 berkas.
 * Nilai rahasia tidak pernah dicetak.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const env = {};
try {
  for (const l of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
} catch (e) { /* CI: dari environment */ }
const get = (k) => process.env[k] || env[k];
const TOKEN = get('SUPABASE_MGMT_TOKEN');
const PROJECT = get('SUPABASE_PROJECT_ID') || 'xarcxbfgeoetyhpqsick';
const BUCKET = 'cnt-media';
const GRACE_MS = 24 * 3600 * 1000;
const MAX_DELETE = 25;
const APPLY = process.argv.includes('--apply');


async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query })
  });
  const body = await res.json();
  if (!Array.isArray(body)) throw new Error(`SQL gagal: ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}

/** Path di bucket dari setiap URL publik / storage-proxy di teks baris (sudah di-decode). */
function referencedPaths(texts) {
  const out = new Set();
  const re = new RegExp(`object/public/${BUCKET}/([^"\\\\?#\\s]+)`, 'g');
  for (const t of texts) {
    for (const m of t.matchAll(re)) {
      let p = m[1];
      try { p = decodeURIComponent(p); } catch (e) { /* keep raw */ }
      out.add(p);
      // Gallery photos marked __t have a thumbnail whose path is derived, not stored (src/utils/galleryThumb.ts)
      if (/^gallery\/[^/]+__t\.jpg$/.test(p)) out.add(p.replace(/^gallery\//, 'gallery/thumbs/'));
    }
  }
  return out;
}

function reconcile(objects, refs, now = Date.now()) {
  const names = new Set(objects.map((o) => o.name));
  const orphans = objects.filter((o) => !refs.has(o.name));
  return {
    orphans,
    deletable: orphans.filter((o) => now - new Date(o.created_at).getTime() > GRACE_MS),
    missing: [...refs].filter((p) => !names.has(p))
  };
}

async function main() {
  if (!TOKEN) throw new Error('SUPABASE_MGMT_TOKEN tidak ada');
  const objects = await sql(`SELECT name, created_at FROM storage.objects WHERE bucket_id = '${BUCKET}' AND name NOT LIKE '%.emptyFolderPlaceholder'`);
  // Semua tabel public (bukan daftar tetap), jadi tabel baru yang menyimpan URL media ikut terhitung
  const tables = (await sql(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`)).map((r) => r.t);
  if (!tables.length) throw new Error('daftar tabel kosong');
  const rows = await sql(tables.map((t) => `SELECT row_to_json(x)::text AS j FROM public."${t.replace(/"/g, '""')}" x`).join(' UNION ALL '));
  const refs = referencedPaths(rows.map((r) => r.j));
  const { orphans, deletable, missing } = reconcile(objects, refs);

  const line = `Rekonsiliasi storage: ${objects.length} berkas · ${refs.size} dirujuk DB · yatim ${orphans.length} (${deletable.length} > 24 jam) · rujukan tanpa berkas ${missing.length}`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Storage ↔ database\n${line}\n`);
  if (process.env.GITHUB_ACTIONS) {
    if (deletable.length) console.log(`::warning::${deletable.length} berkas yatim > 24 jam di storage; jalankan lokal: node scripts/reconcile-storage.cjs --apply`);
    if (missing.length) console.log(`::warning::${missing.length} baris menunjuk berkas yang tidak ada di storage`);
  } else {
    for (const o of orphans) console.log(`  yatim: ${o.name}`);
    for (const p of missing) console.log(`  hilang: ${p}`);
  }

  if (!APPLY || !deletable.length) return;
  if (deletable.length > MAX_DELETE || deletable.length * 2 > objects.length) {
    throw new Error(`pengaman: ${deletable.length} berkas yatim dari ${objects.length}; terlalu banyak, tidak ada yang dihapus. Periksa dulu.`);
  }
  const { createClient } = require('@supabase/supabase-js');
  const sb = createClient(get('VITE_SUPABASE_URL'), get('VITE_SUPABASE_ANON_KEY'), { auth: { persistSession: false } });
  const { error } = await sb.auth.signInWithPassword({ email: get('E2E_ADMIN_EMAIL'), password: get('E2E_ADMIN_PASSWORD') });
  if (error) throw new Error(`login admin gagal: ${error.message}`);
  const { data, error: re } = await sb.storage.from(BUCKET).remove(deletable.map((o) => o.name));
  await sb.auth.signOut();
  if (re) throw new Error(re.message);
  console.log(`Dihapus ${data.length} berkas yatim.`);
}

if (require.main === module) {
  main().catch((e) => { console.error(`[ERROR] ${e.message}`); process.exit(1); });
}
module.exports = { referencedPaths, reconcile };
