#!/usr/bin/env node
// Verifies the newest encrypted database backup end to end, without keeping any copy on disk:
//   1. downloads the latest "-database" artifact of daily-backup.yml (gh CLI) into a temp folder,
//   2. decrypts it in memory (openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 format),
//   3. restores every table into a throwaway Postgres (PGlite) built from supabase_schema.sql + migrations,
//   4. compares row counts with the backup, then deletes the temp folder.
// Needs BACKUP_PASSPHRASE in .env (never printed). Run: npm run verify:backup
import { PGlite } from '@electric-sql/pglite';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const env = Object.fromEntries(fs.readFileSync(path.join(REPO, '.env'), 'utf8').split('\n')
  .filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const passphrase = process.env.BACKUP_PASSPHRASE || env.BACKUP_PASSPHRASE;
if (!passphrase) { console.error('BACKUP_PASSPHRASE tidak ada di .env'); process.exit(1); }

const gh = (...args) => execFileSync('gh', args, { cwd: REPO, encoding: 'utf8' });

// 1. Newest successful run that uploaded a database artifact
const runs = JSON.parse(gh('run', 'list', '-w', 'daily-backup.yml', '-s', 'success', '-L', '5', '--json', 'databaseId,createdAt'));
if (!runs.length) throw new Error('belum ada backup yang sukses');
const run = runs[0];
const artifacts = JSON.parse(gh('api', `repos/{owner}/{repo}/actions/runs/${run.databaseId}/artifacts`)).artifacts;
const artifact = artifacts.find((a) => a.name.endsWith('-database'));
if (!artifact) throw new Error(`run ${run.databaseId} tidak punya artefak -database`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cnt-verify-'));
let backup;
try {
  gh('run', 'download', String(run.databaseId), '-n', artifact.name, '-D', tmp);
  const file = fs.readdirSync(tmp).find((f) => f.endsWith('.enc'));
  const enc = fs.readFileSync(path.join(tmp, file));
  // 2. "Salted__" + 8-byte salt, then AES-256-CBC with key+iv from PBKDF2-SHA256 (600k iterations)
  if (enc.subarray(0, 8).toString() !== 'Salted__') throw new Error('format berkas terenkripsi tidak dikenal');
  const salt = enc.subarray(8, 16);
  const keyIv = crypto.pbkdf2Sync(passphrase, salt, 600000, 48, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyIv.subarray(0, 32), keyIv.subarray(32));
  backup = JSON.parse(Buffer.concat([decipher.update(enc.subarray(16)), decipher.final()]).toString('utf8'));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
const tables = backup.tables || {};
console.log(`Backup ${artifact.name} (${run.createdAt}) terdekripsi: ${Object.values(tables).reduce((n, r) => n + r.length, 0)} baris di ${Object.keys(tables).length} tabel`);

// 3. Throwaway Postgres with the production schema
const db = new PGlite();
await db.exec(`
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT);
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE storage.buckets (id TEXT PRIMARY KEY, name TEXT, public BOOLEAN, file_size_limit BIGINT);
CREATE TABLE storage.objects (id SERIAL PRIMARY KEY, bucket_id TEXT, name TEXT);
CREATE FUNCTION storage.foldername(name TEXT) RETURNS TEXT[] LANGUAGE sql AS $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
CREATE FUNCTION storage.extension(name TEXT) RETURNS TEXT LANGUAGE sql AS $$ SELECT reverse(split_part(reverse(name), '.', 1)) $$;
`);
await db.exec(fs.readFileSync(path.join(REPO, 'supabase_schema.sql'), 'utf8').replace(/NOTIFY pgrst.*$/m, ''));
const migDir = path.join(REPO, 'supabase/migrations');
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith('.sql')).sort()) {
  await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
}

// Admin profiles point at auth.users, which is not in the backup: stub those ids
for (const p of tables.admin_profiles || []) {
  await db.query('INSERT INTO auth.users (id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING', [p.user_id, 'pulih@lokal']);
}
// Restore without firing triggers (activity log, updated_at) or checking FK order
await db.exec("SET session_replication_role = 'replica'");
const problems = [];
for (const [table, rows] of Object.entries(tables)) {
  if (!rows.length) continue;
  try {
    // Only the columns the backup has: columns added by a newer migration keep their DEFAULT
    const tableCols = new Set((await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table])).rows.map((r) => r.column_name));
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => tableCols.has(c)).map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
    await db.query(`INSERT INTO public.${table} (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(NULL::public.${table}, $1::jsonb)`, [JSON.stringify(rows)]);
  } catch (e) {
    problems.push(`${table}: ${e.message}`);
  }
}
await db.exec("SET session_replication_role = 'origin'");

// 4. Counts must match the backup exactly
for (const [table, rows] of Object.entries(tables)) {
  const n = Number((await db.query(`SELECT count(*) AS n FROM public.${table}`)).rows[0].n);
  if (n !== rows.length) problems.push(`${table}: backup ${rows.length}, pulih ${n}`);
}
// Columns in the backup that the current schema no longer has would be dropped silently: report them
for (const [table, rows] of Object.entries(tables)) {
  if (!rows.length) continue;
  const cols = new Set((await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table])).rows.map((r) => r.column_name));
  const extra = Object.keys(rows[0]).filter((c) => !cols.has(c));
  if (extra.length) console.log(`  catatan: ${table} punya kolom lama di backup yang tidak ada lagi di skema: ${extra.join(', ')}`);
}
await db.close();

if (problems.length) {
  console.error(`GAGAL: ${problems.length} masalah\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`OK: semua ${Object.keys(tables).length} tabel pulih dengan jumlah baris yang sama; berkas sementara sudah dihapus.`);
