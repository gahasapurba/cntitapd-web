// Uji RLS & RPC semua migration di Postgres WASM (PGlite), tanpa menyentuh produksi.
// Menjalankan supabase_schema.sql + policy terbuka lama + setiap migration (berurutan) dua kali, lalu menguji akses
// sebagai anon, user biasa, admin divisi, dan super admin. Jalankan: npm run test:rls
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const [schemaPath, ...migrationPaths] = process.argv.slice(2);
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

async function expectErr(name, sql, pattern) {
  try { await db.exec(sql); ok(name, false, '(no error)'); }
  catch (e) { ok(name, pattern.test(e.message), `-> ${e.message}`); }
}
async function asRole(role, sub, fn) {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '${sub || ''}', false); SET ROLE ${role};`);
  try { return await fn(); } finally { await db.exec('RESET ROLE;'); }
}

// --- Supabase stubs ---
await db.exec(`
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT);
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE storage.buckets (id TEXT PRIMARY KEY, name TEXT, public BOOLEAN, file_size_limit BIGINT);
CREATE TABLE storage.objects (id SERIAL PRIMARY KEY, bucket_id TEXT, name TEXT);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(name TEXT) RETURNS TEXT[] LANGUAGE sql AS $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
CREATE FUNCTION storage.extension(name TEXT) RETURNS TEXT LANGUAGE sql AS $$ SELECT reverse(split_part(reverse(name), '.', 1)) $$;
GRANT USAGE ON SCHEMA storage, auth TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
GRANT USAGE ON SEQUENCE storage.objects_id_seq TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
`);

// Schema file, then the pre-Fase 1 open policies, then the migration (twice)
await db.exec(fs.readFileSync(schemaPath, 'utf8').replace(/NOTIFY pgrst.*$/m, ''));
await db.exec(`
-- Kondisi produksi sebelum Fase 1: hak akses & policy terbuka untuk semua orang
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
CREATE POLICY "Public full access submissions" ON public.submissions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Access cnt-media" ON storage.objects FOR ALL TO anon, authenticated USING (bucket_id = 'cnt-media') WITH CHECK (bucket_id = 'cnt-media');
CREATE POLICY "Allow public all access on departments" ON public.departments FOR ALL USING (true);
CREATE POLICY "Allow public select lucky_draws" ON public.lucky_draws FOR SELECT USING (true);
INSERT INTO public.tenures (id, code, title) VALUES ('tenure-2026','2026','2026'), ('tenure-2027','2027','2027');
INSERT INTO public.divisions (id, name) VALUES ('div-exp','Experience'), ('div-cm','Creative Media');
INSERT INTO public.departments (id, name) VALUES ('dept-1','Dept 1');
INSERT INTO public.events (id, title, division_id, is_public, is_limited, max_quota) VALUES
  ('evt-pub','Townhall','div-exp',true,true,1), ('evt-draft','Draft','div-cm',false,false,0);
INSERT INTO public.forms (id, title, deadline, fields, event_id, is_limited, max_quota) VALUES
  ('form-open','Open', (to_char(now() AT TIME ZONE 'Asia/Jakarta' + interval '1 hour','YYYY-MM-DD HH24:MI:SS') || '+00')::timestamptz,
   '[{"id":"f-nip","label":"NIP","isUnique":true},{"id":"f-name","label":"Nama"}]', 'evt-pub', true, 3),
  ('form-late','Late', (to_char(now() AT TIME ZONE 'Asia/Jakarta' - interval '1 hour','YYYY-MM-DD HH24:MI:SS') || '+00')::timestamptz, '[]', NULL, false, 0);
INSERT INTO public.submissions (id, form_id, data, status) VALUES ('sub-old','form-open','{"f-nip":"123","f-name":"Ana"}','Accepted');
INSERT INTO public.kudos (id, sender, recipient, category, message) VALUES ('kd-1','A','B','Harmonis','Terima kasih');
INSERT INTO public.aspirasi (id, description, is_public) VALUES ('asp-pub','publik', true), ('asp-priv','rahasia', false);
INSERT INTO public.faqs (id, question, answer, is_published) VALUES ('faq-1','Q1 publik?','A',true), ('faq-2','Q2 draft?','A',false);
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-00000000000a','super@x.id'), ('00000000-0000-0000-0000-00000000000b','div@x.id'), ('00000000-0000-0000-0000-00000000000c','nobody@x.id');
`);
const before = (await db.query(`SELECT (SELECT count(*) FROM submissions)+(SELECT count(*) FROM kudos)+(SELECT count(*) FROM aspirasi)+(SELECT count(*) FROM faqs)+(SELECT count(*) FROM events) AS n`)).rows[0].n;

for (const migrationPath of migrationPaths) {
  const migration = fs.readFileSync(migrationPath, 'utf8').replace(/NOTIFY pgrst.*$/gm, '');
  await db.exec(migration);
  await db.exec(migration);
  ok(`migration runs twice (idempotent): ${migrationPath.split('/').pop()}`, true);
}
const after = (await db.query(`SELECT (SELECT count(*) FROM submissions)+(SELECT count(*) FROM kudos)+(SELECT count(*) FROM aspirasi)+(SELECT count(*) FROM faqs)+(SELECT count(*) FROM events) AS n`)).rows[0].n;
ok('row counts unchanged', String(before) === String(after), `${before} -> ${after}`);
const pol = (await db.query(`SELECT count(*) n FROM pg_policies WHERE policyname ILIKE '%full access%' OR policyname ILIKE 'Allow public%' OR policyname = 'Public Access cnt-media'`)).rows[0].n;
ok('legacy open policies removed', Number(pol) === 0, `left=${pol}`);

await db.exec(`INSERT INTO public.admin_profiles (user_id, email, role) VALUES ('00000000-0000-0000-0000-00000000000a','super@x.id','super_admin');
               INSERT INTO public.admin_profiles (user_id, email, role, division_id) VALUES ('00000000-0000-0000-0000-00000000000b','div@x.id','division_admin','div-cm');`);
const SUPER = '00000000-0000-0000-0000-00000000000a', DIV = '00000000-0000-0000-0000-00000000000b', NOBODY = '00000000-0000-0000-0000-00000000000c';

// --- anon ---
await asRole('anon', '', async () => {
  await expectErr('anon cannot read submissions', 'SELECT * FROM submissions', /permission denied/);
  await expectErr('anon cannot read event_rsvps', 'SELECT * FROM event_rsvps', /permission denied/);
  await expectErr('anon cannot read lucky_draws', 'SELECT * FROM lucky_draws', /permission denied/);
  await expectErr('anon cannot read aspirasi table', 'SELECT * FROM aspirasi', /permission denied/);
  await expectErr('anon cannot update events', "UPDATE events SET title='x'", /permission denied/);
  await expectErr('anon cannot delete members', 'DELETE FROM members', /permission denied/);
  await expectErr('anon cannot insert kudos directly', "INSERT INTO kudos (id,sender,recipient,message) VALUES ('k','a','b','c')", /permission denied/);
  const ev = (await db.query('SELECT id FROM events')).rows.map(r => r.id);
  ok('anon sees only public events', ev.length === 1 && ev[0] === 'evt-pub', JSON.stringify(ev));
  const fq = (await db.query('SELECT id FROM faqs')).rows.map(r => r.id);
  ok('anon sees only published faqs', fq.length === 1 && fq[0] === 'faq-1', JSON.stringify(fq));
  await db.exec("INSERT INTO faqs (id, question, answer, is_published, asked_by) VALUES ('faq-q','Pertanyaan baru?','',false,'Tamu')");
  ok('anon can ask a FAQ question', true);
  await expectErr('anon cannot publish own FAQ', "INSERT INTO faqs (id, question, answer, is_published) VALUES ('faq-z','Pertanyaan lain?','',true)", /row-level security/);
  const asp = (await db.query('SELECT id FROM get_public_aspirasi()')).rows.map(r => r.id);
  ok('get_public_aspirasi hides private', asp.length === 1 && asp[0] === 'asp-pub', JSON.stringify(asp));
  const sid = (await db.query(`SELECT submit_form('form-open', '{"f-nip":"999","f-name":"Budi"}') AS id`)).rows[0].id;
  ok('submit_form before WIB deadline', /^sub-/.test(sid));
  await expectErr('submit_form rejects duplicate unique NIP', `SELECT submit_form('form-open', '{"f-nip":" 123 "}')`, /FORM_DUPLICATE:f-nip/);
  await db.query(`SELECT submit_form('form-open', '{"f-nip":"777"}')`);
  await expectErr('submit_form enforces quota', `SELECT submit_form('form-open', '{"f-nip":"888"}')`, /FORM_QUOTA_FULL/);
  await expectErr('submit_form rejects passed WIB deadline', `SELECT submit_form('form-late', '{}')`, /FORM_DEADLINE_PASSED/);
  const taken = (await db.query(`SELECT is_submission_value_taken('form-open','f-nip','123') t`)).rows[0].t;
  ok('is_submission_value_taken', taken === true);
  const r1 = (await db.query(`SELECT submit_rsvp('evt-pub','Citra','Hadir Onsite','', 'dept-1') id`)).rows[0].id;
  ok('submit_rsvp with department', /^rsvp-/.test(r1));
  await expectErr('submit_rsvp enforces quota', `SELECT submit_rsvp('evt-pub','Dodi','Hadir Onsite')`, /RSVP_QUOTA_FULL/);
  await expectErr('submit_rsvp hides draft events', `SELECT submit_rsvp('evt-draft','Dodi','Hadir Onsite')`, /EVENT_NOT_FOUND/);
  const att = (await db.query(`SELECT * FROM get_event_attendees('evt-pub')`)).rows;
  ok('get_event_attendees returns name/department only', att.length === 1 && att[0].department_id === 'dept-1' && !('notes' in att[0]));
  const counts = (await db.query('SELECT * FROM get_registration_counts()')).rows;
  ok('get_registration_counts', counts.some(c => c.kind === 'form' && c.ref_id === 'form-open' && c.total === 3));
  await expectErr('submit_kudos requires a core value (Akrab/Kompak/Melesat)', `SELECT submit_kudos('A','B','Inovatif','Mantap sekali')`, /INVALID_CATEGORY/);
  await expectErr('submit_kudos refuses the old AKHLAK values', `SELECT submit_kudos('A','B','Amanah','Mantap sekali')`, /INVALID_CATEGORY/);
  const kd = (await db.query(`SELECT submit_kudos('','Rekan','Akrab','Mantap sekali') id`)).rows[0].id;
  ok('submit_kudos core value', /^kd-/.test(kd));
  const oldKudos = (await db.query(`SELECT category, message FROM kudos WHERE id = 'kd-1'`)).rows[0];
  const kudosDefault = (await db.query(`SELECT column_default d FROM information_schema.columns WHERE table_name = 'kudos' AND column_name = 'category'`)).rows[0]?.d;
  ok('kudos.category defaults to Akrab', /'Akrab'/.test(kudosDefault || ''), kudosDefault);
  ok('old AKHLAK kudos moved to Akrab (row kept, message unchanged)', oldKudos?.category === 'Akrab' && oldKudos?.message === 'Terima kasih', JSON.stringify(oldKudos));
  const l1 = (await db.query(`SELECT * FROM toggle_kudos_like('kd-1','device-abc-123')`)).rows[0];
  const l2 = (await db.query(`SELECT * FROM toggle_kudos_like('kd-1','device-abc-123')`)).rows[0];
  ok('toggle_kudos_like like then unlike', l1.liked === true && l1.likes === 2 && l2.liked === false && l2.likes === 1, JSON.stringify([l1, l2]));
  const as = (await db.query(`SELECT submit_aspirasi('','Ide','Kegiatan & Event','Adakan fun run bulanan') id`)).rows[0].id;
  ok('submit_aspirasi', /^asp-/.test(as));
  // A data-protection request stays private even if the client asks for a public row
  const pr = (await db.query(`SELECT submit_aspirasi('Budi · NIP 1','Hapus data','Permintaan Data Pribadi','Mohon hapus data pendaftaran saya', true) id`)).rows[0].id;
  const pub = (await db.query('SELECT id FROM get_public_aspirasi()')).rows.map(r => r.id);
  ok('private data request never public', /^asp-/.test(pr) && !pub.includes(pr), JSON.stringify(pub));
  const tr = (await db.query(`SELECT * FROM track_submissions('sub-old')`)).rows;
  ok('track_submissions by id', tr.length === 1);
  ok('track_submissions returns no raw form data', tr.length === 1 && !('data' in tr[0]) && 'participant_name' in tr[0], JSON.stringify(Object.keys(tr[0] || {})));
  ok('track_submissions shows the name, never the NIP', tr[0]?.participant_name === 'Ana' && !JSON.stringify(tr).includes('123'), JSON.stringify(tr));
  await db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('cnt-media','submissions/cv.pdf')`);
  ok('anon can upload to submissions/', true);
  await expectErr('anon cannot upload to gallery/', `INSERT INTO storage.objects (bucket_id, name) VALUES ('cnt-media','gallery/x.png')`, /row-level security/);
  await expectErr('anon cannot upload .exe', `INSERT INTO storage.objects (bucket_id, name) VALUES ('cnt-media','submissions/x.exe')`, /row-level security/);
  await expectErr('anon cannot assign admin', `SELECT assign_admin_role('nobody@x.id','super_admin')`, /permission denied/);
});

// --- authenticated, not an admin ---
await asRole('authenticated', NOBODY, async () => {
  const n = (await db.query('SELECT count(*) n FROM submissions')).rows[0].n;
  ok('non-admin user sees 0 submissions', Number(n) === 0);
  const u = await db.query("UPDATE events SET title='hack' RETURNING id");
  ok('non-admin user cannot update events', u.rows.length === 0);
  await expectErr('non-admin cannot assign admin', `SELECT assign_admin_role('nobody@x.id','super_admin')`, /NOT_AUTHORIZED/);
});

// --- division admin (div-cm) ---
await asRole('authenticated', DIV, async () => {
  // A division admin can never take away (or touch) a super admin's access, nor raise their own role
  await expectErr('division admin cannot revoke super admin', `SELECT revoke_admin_role('${SUPER}')`, /NOT_AUTHORIZED/);
  await expectErr('division admin cannot demote super admin', `SELECT assign_admin_role('super@x.id','division_admin','div-cm')`, /NOT_AUTHORIZED/);
  await expectErr('division admin cannot promote self', `SELECT assign_admin_role('div@x.id','super_admin')`, /NOT_AUTHORIZED/);
  const del = await db.query(`DELETE FROM admin_profiles WHERE user_id = '${SUPER}' RETURNING user_id`);
  const upd = await db.query(`UPDATE admin_profiles SET role = 'super_admin', division_id = NULL WHERE user_id = '${DIV}' RETURNING user_id`);
  const seen = (await db.query('SELECT user_id FROM admin_profiles')).rows.map(r => r.user_id);
  ok('division admin cannot delete/raise admin rows directly (sees only own row)', del.rows.length === 0 && upd.rows.length === 0 && seen.length === 1 && seen[0] === DIV, JSON.stringify({ del: del.rows.length, upd: upd.rows.length, seen }));
  const ev = (await db.query('SELECT id FROM events ORDER BY id')).rows.map(r => r.id);
  ok('division admin sees draft events', ev.includes('evt-draft'));
  const u1 = await db.query("UPDATE events SET title='ok' WHERE id='evt-draft' RETURNING id");
  ok('division admin edits own-division event', u1.rows.length === 1);
  const u2 = await db.query("UPDATE events SET title='no' WHERE id='evt-pub' RETURNING id");
  ok('division admin cannot edit other division event', u2.rows.length === 0);
  const s = (await db.query('SELECT count(*) n FROM submissions')).rows[0].n;
  ok('division admin cannot see other division submissions', Number(s) === 0);
  const a = (await db.query('SELECT count(*) n FROM aspirasi')).rows[0].n;
  ok('division admin cannot read aspirasi', Number(a) === 0);
});

// --- super admin ---
await asRole('authenticated', SUPER, async () => {
  const s = (await db.query('SELECT count(*) n FROM submissions')).rows[0].n;
  ok('super admin sees all submissions', Number(s) === 3, s);
  const a = (await db.query('SELECT count(*) n FROM aspirasi')).rows[0].n;
  ok('super admin sees all aspirasi', Number(a) === 4, a);
  const priv = (await db.query("SELECT is_public FROM aspirasi WHERE category = 'Permintaan Data Pribadi'")).rows;
  ok('data request stored with is_public=false', priv.length === 1 && priv[0].is_public === false, JSON.stringify(priv));
  const u = await db.query("UPDATE kudos SET message='edited' WHERE id='kd-1' RETURNING id");
  ok('super admin edits kudos', u.rows.length === 1);
  await db.exec(`INSERT INTO lucky_draws (id, event_id, submission_id, prize_name, details) VALUES ('ld-1','evt-pub','sub-old','Hadiah','{"winnerName":"Ana"}')`);
  await expectErr('lucky draw: one win per submission per event', `INSERT INTO lucky_draws (id, event_id, submission_id) VALUES ('ld-2','evt-pub','sub-old')`, /duplicate key/);
  const uid = (await db.query(`SELECT assign_admin_role('nobody@x.id','division_admin','div-exp','Nobody') id`)).rows[0].id;
  ok('super admin assigns division admin', uid === NOBODY);
  await expectErr('super admin cannot demote self', `SELECT assign_admin_role('super@x.id','division_admin','div-exp')`, /CANNOT_DEMOTE_SELF/);
  await db.exec(`SELECT revoke_admin_role('${NOBODY}')`);
  ok('super admin revokes admin', true);
  await db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('cnt-media','gallery/x.png')`);
  ok('admin uploads to gallery/', true);
});

// --- Fase 4C-1: draw exclusion ---
await asRole('authenticated', SUPER, async () => {
  const d = (await db.query("SELECT draw_excluded, draw_excluded_at FROM submissions ORDER BY id LIMIT 1")).rows[0];
  ok('4C-1: submissions.draw_excluded defaults to false', d.draw_excluded === false && d.draw_excluded_at === null, JSON.stringify(d));
  const u = await db.query("UPDATE submissions SET draw_excluded = true, draw_excluded_at = now() WHERE id = (SELECT id FROM submissions ORDER BY id LIMIT 1) RETURNING id");
  ok('4C-1: super admin can exclude a registrant from the draw', u.rows.length === 1);
});
await asRole('anon', null, async () => {
  await expectErr('4C-1: anon cannot change draw exclusion', "UPDATE submissions SET draw_excluded = true", /permission denied/);
});

// --- Fase 4C-2: kudos moderation + rate limit ---
await db.exec(`RESET ROLE; INSERT INTO public.kudos (id, sender, recipient, category, message, status) VALUES ('kd-pend','A','C','Loyal','Menunggu tinjauan','pending'), ('kd-hid','A','D','Loyal','Disembunyikan','hidden');`);
await asRole('anon', null, async () => {
  const vis = (await db.query("SELECT id FROM kudos WHERE id IN ('kd-1','kd-pend','kd-hid') ORDER BY id")).rows.map(r => r.id);
  ok('4C-2: anon sees only published kudos', JSON.stringify(vis) === '["kd-1"]', JSON.stringify(vis));
  await expectErr('4C-2: like on a pending kudos is refused', `SELECT * FROM toggle_kudos_like('kd-pend','device-abc-123')`, /KUDOS_NOT_FOUND/);
  await expectErr('4C-2: anon cannot read the rate-limit log', 'SELECT count(*) FROM kudos_rate_log', /permission denied/);
  await db.exec(`SELECT set_config('request.headers', '{"cf-connecting-ip":"203.0.113.50"}', false)`);
  for (let i = 1; i <= 3; i++) await db.query(`SELECT submit_kudos('A','Rekan Uji','Kompak','Pesan uji rate ${i}')`);
  await expectErr('4C-2: 4th kudos from one IP within 10 minutes is rate limited', `SELECT submit_kudos('A','Rekan Uji','Kompak','Pesan uji rate 4')`, /RATE_LIMITED/);
  await db.exec(`SELECT set_config('request.headers', '{"cf-connecting-ip":"203.0.113.51"}', false)`);
  await expectErr('4C-2: same recipient + message within a day is refused', `SELECT submit_kudos('B','rekan uji ','Kompak','PESAN UJI RATE 1')`, /DUPLICATE_KUDOS/);
  await db.exec(`SELECT set_config('request.headers', '', false)`);
});
const keys = (await db.query("SELECT count(*) n, count(DISTINCT client_key) k, bool_and(client_key !~ '203\\.0\\.113') hashed FROM kudos_rate_log")).rows[0];
ok('4C-2: rate-limit log stores hashed keys only', keys.hashed === true && Number(keys.n) >= 3, JSON.stringify(keys));
await db.exec(`RESET ROLE; INSERT INTO public.page_settings (key, value) VALUES ('kudos_moderation', '{"mode":"pre"}') ON CONFLICT (key) DO UPDATE SET value = excluded.value;`);
await asRole('anon', null, async () => {
  await db.exec(`SELECT set_config('request.headers', '{"cf-connecting-ip":"203.0.113.52"}', false)`);
  const id = (await db.query(`SELECT submit_kudos('A','Rekan Pre','Melesat','Mode tinjau dulu') id`)).rows[0].id;
  const seen = (await db.query(`SELECT count(*) n FROM kudos WHERE id = '${id}'`)).rows[0].n;
  ok('4C-2: in review mode a new kudos is pending and invisible to anon', Number(seen) === 0);
  await db.exec(`SELECT set_config('request.headers', '', false)`);
});
await asRole('authenticated', SUPER, async () => {
  const n = (await db.query("SELECT count(*) n FROM kudos WHERE status = 'pending'")).rows[0].n;
  ok('4C-2: super admin sees pending kudos', Number(n) === 2, n);
  const u = await db.query("UPDATE kudos SET status = 'published', moderated_at = now() WHERE id = 'kd-pend' RETURNING id");
  ok('4C-2: super admin approves a kudos', u.rows.length === 1);
  await expectErr('4C-2: unknown kudos status is rejected', "UPDATE kudos SET status = 'bogus' WHERE id = 'kd-pend'", /kudos_status_check/);
});
await asRole('authenticated', DIV, async () => {
  const u = await db.query("UPDATE kudos SET status = 'hidden' WHERE id = 'kd-pend' RETURNING id");
  ok('4C-2: division admin cannot moderate kudos', u.rows.length === 0);
});

// --- Fase 4C-3: admin activity log ---
await db.exec('RESET ROLE; TRUNCATE public.admin_activity_log;');
await asRole('anon', null, async () => {
  await db.query(`SELECT submit_kudos('Pengunjung','Rekan Log','Kompak','Kiriman publik tidak dicatat')`);
  await expectErr('4C-3: anon cannot read the activity log', 'SELECT count(*) FROM admin_activity_log', /permission denied/);
});
ok('4C-3: public submissions are not logged', Number((await db.query('SELECT count(*) n FROM admin_activity_log')).rows[0].n) === 0);
await asRole('authenticated', SUPER, async () => {
  await db.exec("UPDATE faqs SET question = question WHERE true");
  await db.exec("UPDATE events SET title = 'Judul baru', updated_at = now() WHERE id = 'evt-pub'");
  await db.exec("UPDATE submissions SET status = 'Accepted' WHERE id = (SELECT id FROM submissions ORDER BY id LIMIT 1)");
  await db.exec("DELETE FROM kudos WHERE id = 'kd-hid'");
  const rows = (await db.query('SELECT actor_email, action, table_name, row_id, label, changed_fields FROM admin_activity_log ORDER BY id')).rows;
  ok('4C-3: no-op update is not logged; real changes are, with actor email', rows.length === 3 && rows.every(r => r.actor_email === 'super@x.id'), JSON.stringify(rows.map(r => [r.action, r.table_name])));
  ok('4C-3: update records changed field names only (not updated_at)', JSON.stringify(rows[0].changed_fields) === '["title"]' && rows[0].label === 'Judul baru', JSON.stringify(rows[0]));
  ok('4C-3: submission entry label carries no personal data', rows[1].table_name === 'submissions' && /^Pendaftaran formulir /.test(rows[1].label) && JSON.stringify(rows[1].changed_fields) === '["status"]', JSON.stringify(rows[1]));
  ok('4C-3: deletes are logged', rows[2].action === 'delete' && rows[2].row_id === 'kd-hid', JSON.stringify(rows[2]));
  await expectErr('4C-3: super admin cannot edit the log', "UPDATE admin_activity_log SET label = 'x'", /permission denied/);
  await expectErr('4C-3: super admin cannot delete the log', 'DELETE FROM admin_activity_log', /permission denied/);
});
await asRole('authenticated', DIV, async () => {
  await db.exec("UPDATE events SET title = 'Judul divisi' WHERE id IN (SELECT id FROM events WHERE division_id = 'div-cm')");
  const n = (await db.query('SELECT count(*) n FROM admin_activity_log')).rows[0].n;
  ok('4C-3: division admin actions are logged but the log is not readable by them', Number(n) === 0, n);
});
ok('4C-3: division admin change was recorded', Number((await db.query(`SELECT count(*) n FROM admin_activity_log WHERE actor_email = 'div@x.id'`)).rows[0].n) >= 1);

// --- Fase 4C-4: check-in + e-certificate ---
await db.exec(`RESET ROLE;
  INSERT INTO public.forms (id, title, fields) VALUES ('form-legacy','Townhall (format lama)',
    '[{"id":"f-nama","label":"Nama Lengkap","_isEventConnected":true,"_eventId":"evt-pub"},{"id":"f-nip","label":"Nomor Induk Pegawai (NIP)"}]');
  INSERT INTO public.submissions (id, form_id, data, status) VALUES
    ('sub-cert-1','form-legacy','{"f-nama":" Budi Santoso ","f-nip":"1990 0101 2020"}','Submitted'),
    ('sub-cert-rej','form-legacy','{"f-nama":"Ditolak","f-nip":"777788889999"}','Rejected');
  INSERT INTO public.event_rsvps (id, event_id, attendee_name) VALUES ('rsvp-cert-1','evt-pub','Tamu Rsvp');`);
await asRole('anon', null, async () => {
  await expectErr('4C-4: anon cannot check people in', `SELECT * FROM check_in_registration('evt-pub','sub-cert-1')`, /permission denied/);
  const c = (await db.query(`SELECT status, event_title FROM get_certificate('sub-cert-1')`)).rows[0];
  ok('4C-4: certificate is not issued while the event has certificates off', c?.status === 'not_enabled' && Boolean(c.event_title) && c.participant_name === undefined, JSON.stringify(c));
  const none = (await db.query(`SELECT * FROM get_certificate('sub-tidak-ada-123')`)).rows.length;
  ok('4C-4: unknown registration id returns nothing', none === 0);
});
await asRole('authenticated', DIV, async () => {
  await expectErr('4C-4: admin of another division cannot check in', `SELECT * FROM check_in_registration('evt-pub','sub-cert-1')`, /NOT_AUTHORIZED/);
});
await asRole('authenticated', SUPER, async () => {
  const q = async (code) => (await db.query(`SELECT * FROM check_in_registration('evt-pub', $1)`, [code])).rows[0];
  const a = await q('199001012020');
  ok('4C-4: check-in by NIP digits on a legacy-linked form', a.status === 'checked_in' && a.kind === 'submission' && a.registration_id === 'sub-cert-1', JSON.stringify(a));
  const b = await q('SUB-CERT-1');
  ok('4C-4: repeated check-in (by id, any case) reports "already"', b.status === 'already' && b.registration_id === 'sub-cert-1', JSON.stringify(b));
  ok('4C-4: rejected registrations are not matched', (await q('777788889999')).status === 'not_found');
  ok('4C-4: unknown code is not found', (await q('tidak-ada')).status === 'not_found');
  const r = await q('rsvp-cert-1');
  ok('4C-4: RSVP check-in by id', r.status === 'checked_in' && r.kind === 'rsvp', JSON.stringify(r));
  await db.exec(`UPDATE events SET certificate_enabled = true, certificate_signer_name = 'Ketua CNT', certificate_signer_title = 'Ketua' WHERE id = 'evt-pub'`);
});
await asRole('anon', null, async () => {
  const c = (await db.query(`SELECT status, participant_name, event_title, signer_name, checked_in_at FROM get_certificate('sub-cert-1')`)).rows[0];
  ok('4C-4: certificate issued after check-in, with the trimmed name and signer', c.status === 'issued' && c.participant_name === 'Budi Santoso' && c.signer_name === 'Ketua CNT' && c.checked_in_at, JSON.stringify(c));
  const r = (await db.query(`SELECT status, participant_name FROM get_certificate('rsvp-cert-1')`)).rows[0];
  ok('4C-4: RSVP certificate uses the attendee name', r.status === 'issued' && r.participant_name === 'Tamu Rsvp', JSON.stringify(r));
  const sig = (await db.query(`SELECT with_signature, signature_url FROM get_certificate('sub-cert-1')`)).rows[0];
  ok('certificate: existing events keep the signature line, without an image', sig.with_signature === true && sig.signature_url === '', JSON.stringify(sig));
  const rej = (await db.query(`SELECT * FROM get_certificate('sub-cert-rej')`)).rows.length;
  ok('4C-4: rejected registration gets no certificate', rej === 0);
});
const certSignature = async () => (await db.query(`SELECT with_signature, signature_url FROM get_certificate('sub-cert-1')`)).rows[0];
await asRole('authenticated', SUPER, async () => { await db.exec(`UPDATE events SET certificate_signature_url = 'https://contoh.invalid/ttd.png' WHERE id = 'evt-pub'`); });
await asRole('anon', null, async () => {
  const s = await certSignature();
  ok('certificate: signature image is returned for an issued certificate', s.with_signature === true && s.signature_url === 'https://contoh.invalid/ttd.png', JSON.stringify(s));
});
await asRole('authenticated', SUPER, async () => { await db.exec(`UPDATE events SET certificate_with_signature = false WHERE id = 'evt-pub'`); });
await asRole('anon', null, async () => {
  const s = await certSignature();
  ok('certificate: without signature the stored image is not handed out', s.with_signature === false && s.signature_url === '', JSON.stringify(s));
});
await asRole('authenticated', SUPER, async () => {
  await db.exec(`SELECT undo_check_in('evt-pub','sub-cert-1')`);
});
await asRole('anon', null, async () => {
  const c = (await db.query(`SELECT status, participant_name FROM get_certificate('sub-cert-1')`)).rows[0];
  ok('4C-4: after undo the certificate is withheld and no name is returned', c.status === 'not_checked_in' && c.participant_name === null, JSON.stringify(c));
});

// ---- 4C-5: pulse survey (eNPS) ----
await db.exec(`INSERT INTO pulse_surveys (id, title, is_open) VALUES ('pls-buka', 'Pulse Q4', true), ('pls-tutup', 'Pulse Q3', false)
  ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open, closes_at = NULL`);
await asRole('anon', null, async () => {
  const seen = (await db.query(`SELECT id FROM pulse_surveys ORDER BY id`)).rows.map(r => r.id);
  ok('4C-5: visitors see only open pulse surveys', JSON.stringify(seen) === '["pls-buka"]', JSON.stringify(seen));
  ok('4C-5: submit_pulse accepts a score', (await db.query(`SELECT submit_pulse('pls-buka', 9, ' Suasana kerja baik ', NULL, 'perangkat-uji-01') r`)).rows[0].r === 'ok');
  await expectErr('4C-5: same device cannot answer twice', `SELECT submit_pulse('pls-buka', 3, '', NULL, 'perangkat-uji-01')`, /ALREADY_RESPONDED/);
  await expectErr('4C-5: closed survey refuses answers', `SELECT submit_pulse('pls-tutup', 8, '', NULL, 'perangkat-uji-02')`, /SURVEY_CLOSED/);
  await expectErr('4C-5: score outside 0-10 is refused', `SELECT submit_pulse('pls-buka', 11, '', NULL, 'perangkat-uji-03')`, /INVALID_PAYLOAD/);
  await expectErr('4C-5: missing device id is refused', `SELECT submit_pulse('pls-buka', 5, '', NULL, 'x')`, /INVALID_PAYLOAD/);
  ok('4C-5: unknown department is dropped, not an error', (await db.query(`SELECT submit_pulse('pls-buka', 4, '', 'dept-tidak-ada', 'perangkat-uji-04') r`)).rows[0].r === 'ok');
  await expectErr('4C-5: visitors cannot read responses', `SELECT score FROM pulse_responses`, /permission denied/);
  await expectErr('4C-5: visitors cannot insert responses directly', `INSERT INTO pulse_responses (survey_id, score, respondent_key) VALUES ('pls-buka', 10, 'k')`, /permission denied/);
  await expectErr('4C-5: visitors cannot create surveys', `INSERT INTO pulse_surveys (id, title) VALUES ('pls-x', 'Survei liar')`, /permission denied|row-level security/);
});
await db.exec(`UPDATE pulse_surveys SET closes_at = now() - interval '1 minute' WHERE id = 'pls-buka'`);
await asRole('anon', null, async () => {
  await expectErr('4C-5: survey past its closing time refuses answers', `SELECT submit_pulse('pls-buka', 7, '', NULL, 'perangkat-uji-05')`, /SURVEY_CLOSED/);
});
await db.exec(`UPDATE pulse_surveys SET closes_at = NULL WHERE id = 'pls-buka'`);
await asRole('authenticated', DIV, async () => {
  const n = (await db.query(`SELECT count(*)::int n FROM pulse_responses`)).rows[0].n;
  ok('4C-5: division admins do not see responses', n === 0, String(n));
  const seen = (await db.query(`SELECT id FROM pulse_surveys`)).rows.map(r => r.id);
  ok('4C-5: division admins see only open surveys', JSON.stringify(seen) === '["pls-buka"]', JSON.stringify(seen));
  const upd = (await db.query(`UPDATE pulse_surveys SET title = 'Diubah' WHERE id = 'pls-buka' RETURNING id`)).rows.length;
  ok('4C-5: division admins cannot edit surveys', upd === 0);
});
await asRole('authenticated', SUPER, async () => {
  const rows = (await db.query(`SELECT score, comment, department_id FROM pulse_responses WHERE survey_id = 'pls-buka' ORDER BY id`)).rows;
  ok('4C-5: super admin reads anonymous responses (trimmed comment, unknown dept null)', rows.length === 2 && rows[0].score === 9 && rows[0].comment === 'Suasana kerja baik' && rows[1].department_id === null, JSON.stringify(rows));
  await expectErr('4C-5: respondent key is not readable even by super admin', `SELECT respondent_key FROM pulse_responses`, /permission denied/);
  const seen = (await db.query(`SELECT id FROM pulse_surveys ORDER BY id`)).rows.map(r => r.id);
  ok('4C-5: super admin sees closed surveys too', seen.includes('pls-tutup'));
  await db.exec(`INSERT INTO pulse_surveys (id, title) VALUES ('pls-baru', 'Pulse baru')`);
  await db.exec(`UPDATE pulse_surveys SET is_open = true WHERE id = 'pls-baru'`);
  const log = (await db.query(`SELECT action FROM admin_activity_log WHERE table_name = 'pulse_surveys' AND row_id = 'pls-baru' ORDER BY id`)).rows.map(r => r.action);
  ok('4C-5: survey changes by an admin are logged', JSON.stringify(log) === '["insert","update"]', JSON.stringify(log));
  await db.exec(`DELETE FROM pulse_surveys WHERE id = 'pls-baru'`);
});

// --- Auto check-in on the event day (4 Des 2026) ---
await db.exec(`RESET ROLE;
  INSERT INTO public.events (id, title, is_public, start_date, end_date) VALUES
    ('evt-today','Acara hari ini', true, to_char((now() AT TIME ZONE 'Asia/Jakarta') - interval '1 day','YYYY-MM-DD') || 'T09:00', to_char(now() AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD') || 'T18:00'),
    ('evt-later','Acara minggu depan', true, to_char((now() AT TIME ZONE 'Asia/Jakarta') + interval '7 day','YYYY-MM-DD') || 'T09:00', '');
  INSERT INTO public.forms (id, title, is_open, fields, event_id, is_event_connected, auto_check_in) VALUES
    ('form-auto','Absen hari ini', true, '[{"id":"f-nama","label":"Nama"}]', 'evt-today', true, true),
    ('form-auto-later','Absen minggu depan', true, '[{"id":"f-nama","label":"Nama"}]', 'evt-later', true, true),
    ('form-auto-any','Daftar = hadir', true, '[{"id":"f-nama","label":"Nama"}]', 'evt-later', true, true),
    ('form-auto-any-noevt','Kapan pun tanpa acara', true, '[{"id":"f-nama","label":"Nama"}]', NULL, false, true),
    ('form-auto-any-off','Kapan pun tapi mati', true, '[{"id":"f-nama","label":"Nama"}]', 'evt-later', true, false),
    ('form-auto-off','Daftar biasa', true, '[{"id":"f-nama","label":"Nama"}]', 'evt-today', true, false),
    ('form-auto-noevt','Tanpa acara', true, '[{"id":"f-nama","label":"Nama"}]', NULL, false, true),
    ('form-auto-legacy','Format lama', true, '[{"id":"f-nama","label":"Nama","_isEventConnected":true,"_eventId":"evt-today"}]', NULL, false, true);
  UPDATE public.forms SET auto_check_in_anytime = true WHERE id LIKE 'form-auto-any%';`);
await asRole('anon', null, async () => {
  const sub = async (f) => (await db.query(`SELECT submit_form('${f}', '{"f-nama":"Peserta"}') AS id`)).rows[0].id;
  globalThis.__auto = { on: await sub('form-auto'), later: await sub('form-auto-later'), off: await sub('form-auto-off'), noevt: await sub('form-auto-noevt'), legacy: await sub('form-auto-legacy'), any: await sub('form-auto-any'), anyNoevt: await sub('form-auto-any-noevt'), anyOff: await sub('form-auto-any-off') };
  await expectErr('auto check-in: visitors still cannot set checked_in_at themselves', `INSERT INTO submissions (id, form_id, data, checked_in_at) VALUES ('sub-x','form-auto','{}', now())`, /permission denied|row-level security/);
});
{
  const ids = globalThis.__auto;
  const at = async (id) => (await db.query(`SELECT checked_in_at FROM submissions WHERE id = $1`, [id])).rows[0]?.checked_in_at;
  ok('auto check-in: option on + event day (WIB, multi-day range) -> checked in', Boolean(await at(ids.on)));
  ok('auto check-in: option on + legacy event link -> checked in', Boolean(await at(ids.legacy)));
  ok('auto check-in: not the event day -> plain registration', (await at(ids.later)) == null);
  ok('auto check-in: option off -> plain registration', (await at(ids.off)) == null);
  ok('auto check-in: form without an event -> plain registration', (await at(ids.noevt)) == null);
  ok('auto check-in anytime: checked in before the event day', Boolean(await at(ids.any)));
  ok('auto check-in anytime: needs an event and the option itself', (await at(ids.anyNoevt)) == null && (await at(ids.anyOff)) == null);
  const tgt = async (v) => db.query(`UPDATE events SET attendance_target = ${v} WHERE id = 'evt-later'`).then(() => true, () => false);
  ok('attendance target: positive or empty only', (await tgt(150)) && !(await tgt(0)) && !(await tgt(-5)) && (await tgt('NULL')));
  const def = (await db.query(`SELECT auto_check_in FROM forms WHERE id = 'form-open'`)).rows[0]?.auto_check_in;
  ok('auto check-in: existing forms default to off', def === false);
  await db.exec(`UPDATE events SET certificate_enabled = true WHERE id = 'evt-today'`);
  const cert = async (id) => (await db.query(`SELECT status FROM get_certificate($1)`, [id])).rows[0]?.status;
  ok('auto check-in: e-certificate is issued without a QR scan', (await cert(ids.on)) === 'issued');
  ok('auto check-in: no certificate for a plain registration (not checked in)', (await cert(ids.off)) !== 'issued');
}

// "Terakhir diubah": updated_at follows real edits (trigger trg_touch_updated_at)
{
  const ts = async () => (await db.query(`SELECT updated_at FROM events WHERE id = 'evt-later'`)).rows[0].updated_at;
  await db.exec(`UPDATE events SET updated_at = '2026-01-01T00:00:00Z' WHERE id = 'evt-later'`);
  ok('updated_at: setting only updated_at keeps the given value', new Date(await ts()).toISOString() === '2026-01-01T00:00:00.000Z');
  await db.exec(`UPDATE events SET title = title WHERE id = 'evt-later'`);
  ok('updated_at: a save without changes leaves it alone', new Date(await ts()).toISOString() === '2026-01-01T00:00:00.000Z');
  await db.exec(`UPDATE events SET title = title || ' (diubah)' WHERE id = 'evt-later'`);
  ok('updated_at: an edit refreshes it to now()', new Date(await ts()) > new Date('2026-06-01'));
  await db.exec(`UPDATE forms SET updated_at = '2026-01-01T00:00:00Z' WHERE id = 'form-auto-off'`);
  await db.exec(`INSERT INTO forms (id, title, is_open, fields) VALUES ('form-auto-off', 'Daftar biasa (diubah)', true, '[]') ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`);
  const f = (await db.query(`SELECT updated_at FROM forms WHERE id = 'form-auto-off'`)).rows[0].updated_at;
  ok('updated_at: an admin upsert (insert ... on conflict update) refreshes it', new Date(f) > new Date('2026-06-01'));
  const n = (await db.query(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = 'trg_touch_updated_at'`)).rows[0].n;
  ok('updated_at: trigger installed on every table with updated_at', n >= 15, `(${n})`);
}

// ---- Nomor WhatsApp pengurus hanya untuk admin ----
await db.exec(`RESET ROLE; INSERT INTO public.members (id, name, whatsapp) VALUES ('mem-wa', 'Pengurus Uji', '081200000000') ON CONFLICT (id) DO UPDATE SET whatsapp = EXCLUDED.whatsapp;`);
await asRole('anon', null, async () => {
  const r = (await db.query(`SELECT id, name, image, motto FROM members WHERE id = 'mem-wa'`)).rows;
  ok('members: visitors still read public member columns', r.length === 1 && r[0].name === 'Pengurus Uji');
  await expectErr('members: visitors cannot read whatsapp', `SELECT whatsapp FROM members`, /permission denied/);
  await expectErr('members: visitors cannot select * (whatsapp included)', `SELECT * FROM members`, /permission denied/);
});
await asRole('authenticated', SUPER, async () => {
  const r = (await db.query(`SELECT whatsapp FROM members WHERE id = 'mem-wa'`)).rows;
  ok('members: super admin still reads whatsapp', r[0]?.whatsapp === '081200000000');
});
await db.exec(`RESET ROLE; DELETE FROM public.members WHERE id = 'mem-wa';`);

// ---- 8 Des: nilai sebelum/sesudah di log aktivitas ----
await db.exec('RESET ROLE; TRUNCATE public.admin_activity_log;');
await asRole('authenticated', SUPER, async () => {
  await db.exec("INSERT INTO faqs (id, question, answer, category) VALUES ('faq-log', 'Pertanyaan log', 'Jawaban awal', 'Umum')");
  await db.exec("UPDATE faqs SET answer = 'Jawaban baru', updated_at = now() WHERE id = 'faq-log'");
  await db.exec("DELETE FROM faqs WHERE id = 'faq-log'");
  const rows = (await db.query(`SELECT action, changed_fields, old_data, new_data FROM admin_activity_log WHERE row_id = 'faq-log' ORDER BY id`)).rows;
  ok('log values: insert stores the new row without timestamps', rows[0]?.action === 'insert' && rows[0].old_data === null && rows[0].new_data?.answer === 'Jawaban awal' && !('updated_at' in (rows[0].new_data || {})) && !('created_at' in (rows[0].new_data || {})), JSON.stringify(rows[0]));
  ok('log values: update stores only the changed columns, before and after', rows[1]?.action === 'update' && JSON.stringify(rows[1].old_data) === '{"answer":"Jawaban awal"}' && JSON.stringify(rows[1].new_data) === '{"answer":"Jawaban baru"}', JSON.stringify(rows[1]));
  ok('log values: delete stores the removed row', rows[2]?.action === 'delete' && rows[2].new_data === null && rows[2].old_data?.question === 'Pertanyaan log', JSON.stringify(rows[2]));
});
await asRole('authenticated', DIV, async () => {
  const n = (await db.query('SELECT count(*) n FROM admin_activity_log')).rows[0].n;
  ok('log values: division admins still cannot read the log', Number(n) === 0, n);
});
await asRole('anon', null, async () => {
  await expectErr('log values: anon cannot read old/new data', 'SELECT old_data FROM admin_activity_log', /permission denied/);
});

// ---- 8 Des: statistik pengunjung ----
await asRole('anon', null, async () => {
  await db.query(`SELECT track_page_view('home')`);
  await db.query(`SELECT track_page_view('home')`);
  await db.query(`SELECT track_page_view('event')`);
  await db.query(`SELECT track_page_view('admin')`);
  await db.query(`SELECT track_page_view(NULL)`);
  await expectErr('visitors: anon cannot read the counts table', 'SELECT * FROM page_view_daily', /permission denied/);
  await expectErr('visitors: anon cannot write the counts table directly', "INSERT INTO page_view_daily (day, page, views) VALUES (current_date, 'home', 999)", /permission denied/);
  await expectErr('visitors: anon cannot read the stats', 'SELECT * FROM get_page_view_stats(30)', /NOT_AUTHORIZED|permission denied/);
});
const pv = (await db.query(`SELECT page, views FROM page_view_daily ORDER BY page`)).rows;
ok('visitors: counts per page per WIB day, unknown pages ignored', JSON.stringify(pv) === '[{"page":"event","views":1},{"page":"home","views":2}]', JSON.stringify(pv));
await asRole('authenticated', DIV, async () => {
  await expectErr('visitors: division admin cannot read the stats', 'SELECT * FROM get_page_view_stats(30)', /NOT_AUTHORIZED/);
});
await asRole('authenticated', SUPER, async () => {
  const r = (await db.query(`SELECT page, views FROM get_page_view_stats(7) ORDER BY page`)).rows;
  ok('visitors: super admin reads the stats', r.length === 2 && r.find(x => x.page === 'home')?.views === 2, JSON.stringify(r));
  const clamp = (await db.query(`SELECT count(*) n FROM get_page_view_stats(100000)`)).rows[0].n;
  ok('visitors: range is clamped (no error on huge values)', Number(clamp) === 2, clamp);
});
await db.exec(`RESET ROLE; DELETE FROM public.page_view_daily;`);

// ---- 9 Des: akun Pemilik dilindungi ----
{
  const ownerMigration = migrationPaths.find((p) => p.endsWith('_owner_protection.sql'));
  // Admins were inserted after the migrations ran: running it again (as the SQL console, no JWT)
  // picks the earliest super admin
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  await db.exec(fs.readFileSync(ownerMigration, 'utf8'));
  const owners = (await db.query('SELECT user_id FROM admin_profiles WHERE is_owner')).rows.map(r => r.user_id);
  ok('owner: earliest super admin becomes the only owner', owners.length === 1 && owners[0] === SUPER, JSON.stringify(owners));
  await db.exec(fs.readFileSync(ownerMigration, 'utf8'));
  ok('owner: running the migration again keeps one owner', Number((await db.query('SELECT count(*) n FROM admin_profiles WHERE is_owner')).rows[0].n) === 1);
}
const S2 = '00000000-0000-0000-0000-0000000000d2', S3 = '00000000-0000-0000-0000-0000000000d3';
await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false); INSERT INTO auth.users VALUES ('${S2}','s2@x.id'), ('${S3}','s3@x.id');
               INSERT INTO public.admin_profiles (user_id, email, role) VALUES ('${S2}','s2@x.id','super_admin'), ('${S3}','s3@x.id','super_admin');`);
await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false);`);
await expectErr('owner: must be a super admin (constraint)', `UPDATE admin_profiles SET is_owner = true WHERE user_id = '${DIV}'`, /owner_must_be_super_admin|admin_profiles_single_owner/);
await asRole('authenticated', S2, async () => {
  // A super admin who is not the owner
  await expectErr('owner: another super admin cannot revoke the owner', `SELECT revoke_admin_role('${SUPER}')`, /OWNER_PROTECTED/);
  await expectErr('owner: another super admin cannot demote the owner', `SELECT assign_admin_role('super@x.id','division_admin','div-cm')`, /OWNER_PROTECTED/);
  await expectErr('owner: cannot delete the owner row directly', `DELETE FROM admin_profiles WHERE user_id = '${SUPER}'`, /OWNER_PROTECTED/);
  await expectErr('owner: cannot clear the owner flag', `UPDATE admin_profiles SET is_owner = false WHERE user_id = '${SUPER}'`, /OWNER_PROTECTED/);
  await expectErr('owner: cannot take the owner flag', `UPDATE admin_profiles SET is_owner = true WHERE user_id = '${S2}'`, /OWNER_FLAG_LOCKED/);
  await expectErr('owner: only the owner revokes a super admin', `SELECT revoke_admin_role('${S3}')`, /ONLY_OWNER_MANAGES_SUPER_ADMIN/);
  await expectErr('owner: only the owner demotes a super admin', `SELECT assign_admin_role('s3@x.id','division_admin','div-cm')`, /ONLY_OWNER_MANAGES_SUPER_ADMIN/);
  await expectErr('owner: only the owner demotes a super admin (direct update)', `UPDATE admin_profiles SET role = 'division_admin', division_id = 'div-cm' WHERE user_id = '${S3}'`, /ONLY_OWNER_MANAGES_SUPER_ADMIN/);
  // Division admins stay manageable by any super admin
  await db.query(`SELECT assign_admin_role('nobody@x.id','division_admin','div-exp','Nobody')`);
  await db.query(`SELECT revoke_admin_role('${NOBODY}')`);
  ok('owner: a super admin still grants and revokes division admins', Number((await db.query(`SELECT count(*) n FROM admin_profiles WHERE user_id = '${NOBODY}'`)).rows[0].n) === 0);
  const oc = (await db.query('SELECT is_owner() o')).rows[0].o;
  ok('owner: is_owner() is false for another super admin', oc === false);
});
await asRole('authenticated', SUPER, async () => {
  ok('owner: is_owner() is true for the owner', (await db.query('SELECT is_owner() o')).rows[0].o === true);
  await expectErr('owner: the owner flag cannot be given on insert', `INSERT INTO admin_profiles (user_id, email, role, is_owner) VALUES ('${NOBODY}','nobody@x.id','super_admin', true)`, /OWNER_FLAG_LOCKED/);
  await expectErr('owner: still cannot demote self', `SELECT assign_admin_role('super@x.id','division_admin','div-exp')`, /CANNOT_DEMOTE_SELF/);
  await db.query(`SELECT assign_admin_role('super@x.id','super_admin', NULL, 'Pemilik Uji')`);
  const me = (await db.query(`SELECT is_owner, display_name FROM admin_profiles WHERE user_id = '${SUPER}'`)).rows[0];
  ok('owner: renaming self keeps the owner flag', me.is_owner === true && me.display_name === 'Pemilik Uji', JSON.stringify(me));
  await db.query(`SELECT assign_admin_role('s2@x.id','division_admin','div-cm')`);
  await db.query(`SELECT revoke_admin_role('${S3}')`);
  const left = (await db.query(`SELECT user_id, role FROM admin_profiles WHERE user_id IN ('${S2}','${S3}')`)).rows;
  ok('owner: the owner demotes and revokes other super admins', left.length === 1 && left[0].role === 'division_admin', JSON.stringify(left));
});
// SQL console (no JWT) can still move ownership if ever needed
await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false); UPDATE admin_profiles SET is_owner = false WHERE user_id = '${SUPER}'; UPDATE admin_profiles SET is_owner = true WHERE user_id = '${SUPER}';`);
ok('owner: SQL console (no JWT) can change the owner flag', true);
await db.exec(`DELETE FROM admin_profiles WHERE user_id = '${S2}'; DELETE FROM auth.users WHERE id IN ('${S2}','${S3}');`);

// ---- 9 Des: pembuatan kartu Social Wellbeing tercatat (setiap kali, beserta isian kartu) ----
await asRole('anon', null, async () => {
  await expectErr('wellbeing log: anon cannot log a card', `SELECT log_wellbeing_card('condolence','download')`, /permission denied/);
});
await asRole('authenticated', NOBODY, async () => {
  await expectErr('wellbeing log: a signed-in non-admin cannot log a card', `SELECT log_wellbeing_card('condolence','download')`, /NOT_AUTHORIZED/);
});
await asRole('authenticated', DIV, async () => {
  // Old clients (2 arguments) still work; repeated downloads are each logged
  await db.query(`SELECT log_wellbeing_card('condolence','download')`);
  await db.query(`SELECT log_wellbeing_card('condolence','download')`);
  await db.query(`SELECT log_wellbeing_card('condolence','share', $1::jsonb)`, [JSON.stringify({ parentName: '  Siti   Aminah ', parentGender: 'P', employee: 'Budi', department: 'IT Dept', hack: 'x', photo: 'data:image/png;base64,AAAA' })]);
  await db.query(`SELECT log_wellbeing_card('birthday','download', $1::jsonb)`, [JSON.stringify({ role: 'GH', leaderName: 'A'.repeat(100), department: 'Harus diabaikan' })]);
  await db.query(`SELECT log_wellbeing_card('wedding','download', $1::jsonb)`, [JSON.stringify({ employee: 'Andi', spouse: 'Rina' })]);
  await db.query(`SELECT log_wellbeing_card('baby','share', $1::jsonb)`, [JSON.stringify({ babyName: 'Kecil', babyGender: 'L', employee: 'Budi' })]);
  await db.query(`SELECT log_wellbeing_card('birthday','download', '"bukan objek"'::jsonb)`);
  await expectErr('wellbeing log: unknown card type is rejected', `SELECT log_wellbeing_card('lainnya','download')`, /INVALID_INPUT/);
  await expectErr('wellbeing log: unknown channel is rejected', `SELECT log_wellbeing_card('wedding','email')`, /INVALID_INPUT/);
  await expectErr('wellbeing log: admins still cannot write the log directly', `INSERT INTO admin_activity_log (action, table_name, label) VALUES ('generate','wellbeing','palsu')`, /permission denied/);
});
await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false);`);
{
  const rows = (await db.query(`SELECT action, row_id, label, actor_email, changed_fields, old_data, new_data FROM admin_activity_log WHERE table_name = 'wellbeing' ORDER BY id`)).rows;
  ok('wellbeing log: every download/share is logged, repeats included, with the main name in the label', JSON.stringify(rows.map(r => r.label)) === JSON.stringify([
    'Ucapan duka cita · diunduh', 'Ucapan duka cita · diunduh', 'Ucapan duka cita · dibagikan · Siti Aminah',
    `Happy Birthday · diunduh · ${'A'.repeat(80)}`, 'Happy Wedding · diunduh · Andi & Rina', 'New Baby Born · dibagikan · Kecil', 'Happy Birthday · diunduh'
  ]), JSON.stringify(rows.map(r => r.label)));
  ok('wellbeing log: card inputs are kept (tidied), unknown keys and photos are dropped', JSON.stringify(rows[2].new_data) === JSON.stringify({ employee: 'Budi', department: 'IT Dept', parent_name: 'Siti Aminah', parent_gender: 'Ibunda (perempuan)' }), JSON.stringify(rows[2].new_data));
  ok('wellbeing log: names are cut at 80 characters and GH ignores a department', rows[3].new_data.leader_name.length === 80 && rows[3].new_data.position === 'Group Head' && !('department' in rows[3].new_data), JSON.stringify(rows[3].new_data).slice(0, 80));
  ok('wellbeing log: wedding and baby inputs', rows[4].new_data.spouse === 'Rina' && rows[5].new_data.baby_gender === 'Laki-laki' && rows[5].new_data.baby_name === 'Kecil', JSON.stringify([rows[4].new_data, rows[5].new_data]));
  ok('wellbeing log: no inputs → no values; never an old value or changed fields', rows[0].new_data === null && rows[6].new_data === null && rows.every(r => r.action === 'generate' && r.actor_email === 'div@x.id' && r.changed_fields.length === 0 && r.old_data === null), JSON.stringify(rows[6]));
}
await asRole('authenticated', DIV, async () => {
  for (let i = 0; i < 40; i++) await db.query(`SELECT log_wellbeing_card('baby','download')`);
});
await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false);`);
{
  const n = Number((await db.query(`SELECT count(*) n FROM admin_activity_log WHERE table_name = 'wellbeing'`)).rows[0].n);
  ok('wellbeing log: an accidental loop is capped at 30 entries per admin per minute', n === 30, n);
}
await expectErr('wellbeing log: other actions are still rejected by the check', `INSERT INTO admin_activity_log (action, table_name) VALUES ('hapus-semua','x')`, /admin_activity_log_action_check/);
await asRole('authenticated', DIV, async () => {
  const n = (await db.query(`SELECT count(*) n FROM admin_activity_log WHERE action = 'generate'`)).rows[0].n;
  ok('wellbeing log: a division admin cannot read the card entries (names stay with super admins)', Number(n) === 0, n);
});
await asRole('authenticated', SUPER, async () => {
  const n = (await db.query(`SELECT count(*) n FROM admin_activity_log WHERE action = 'generate'`)).rows[0].n;
  ok('wellbeing log: super admin reads the card entries', Number(n) === 30, n);
});

// ---- 18 Des: absen mandiri (kode QR rahasia per acara, hanya hari acara) ----
{
  const day = (offset) => `to_char(now() AT TIME ZONE 'Asia/Jakarta' + interval '${offset} day','YYYY-MM-DD')`;
  await db.exec(`
    INSERT INTO public.events (id, title, division_id, is_public, start_date, end_date) VALUES
      ('evt-sc','Acara Absen','div-cm',true, ${day(0)} || 'T09:00', ${day(0)} || 'T12:00'),
      ('evt-sc-rsvp','Acara RSVP','div-cm',true, ${day(-1)} || 'T09:00', ${day(1)} || 'T12:00'),
      ('evt-sc-next','Acara Besok','div-cm',true, ${day(1)} || 'T09:00', ${day(1)} || 'T12:00'),
      ('evt-sc-old','Acara Kemarin','div-cm',true, ${day(-1)} || 'T09:00', NULL),
      ('evt-sc-x','Divisi Lain','div-exp',true, ${day(0)} || 'T09:00', NULL);
    INSERT INTO public.forms (id, title, fields, event_id, is_event_connected) VALUES
      ('form-sc','Form Absen','[{"id":"f-n","label":"Nama Lengkap"},{"id":"f-nip","label":"NIP"},{"id":"f-tiket","label":"Nomor Tiket","isSearchIndex":true}]','evt-sc',true);
    INSERT INTO public.submissions (id, form_id, data, status) VALUES
      ('sub-sc-1','form-sc','{"f-n":"Budi Santoso","f-nip":"1234567890","f-tiket":"TIKET 7"}','Submitted'),
      ('sub-sc-2','form-sc','{"f-n":"Ana","f-nip":"99887766","f-tiket":"T-8"}','Submitted'),
      ('sub-sc-3','form-sc','{"f-n":"Doni","f-nip":"55554444","f-tiket":"T-9"}','Rejected');
    INSERT INTO public.event_rsvps (id, event_id, attendee_name) VALUES
      ('rsvp-sc-1','evt-sc-rsvp','Citra  Dewi'), ('rsvp-sc-2','evt-sc-rsvp','Eko'), ('rsvp-sc-3','evt-sc-rsvp','eko'), ('rsvp-sc-4','evt-sc','Fajar');`);
  const tok = {};
  await asRole('anon', null, async () => {
    await expectErr('self check-in: anon cannot read the QR codes', 'SELECT * FROM event_self_check_in', /permission denied/);
    await expectErr('self check-in: anon cannot manage the QR', `SELECT * FROM manage_self_check_in('evt-sc','on')`, /permission denied/);
  });
  await asRole('authenticated', NOBODY, async () => {
    await expectErr('self check-in: a signed-in non-admin cannot manage the QR', `SELECT * FROM manage_self_check_in('evt-sc','get')`, /NOT_AUTHORIZED/);
  });
  await asRole('authenticated', DIV, async () => {
    await expectErr('self check-in: admins cannot read the table directly either', 'SELECT * FROM event_self_check_in', /permission denied/);
    await expectErr('self check-in: admin of another division cannot switch it on', `SELECT * FROM manage_self_check_in('evt-sc-x','on')`, /NOT_AUTHORIZED/);
    const none = (await db.query(`SELECT * FROM manage_self_check_in('evt-sc','get')`)).rows;
    ok('self check-in: off by default', none.length === 0);
    for (const e of ['evt-sc', 'evt-sc-rsvp', 'evt-sc-next', 'evt-sc-old']) tok[e] = (await db.query(`SELECT * FROM manage_self_check_in('${e}','on')`)).rows[0].token;
    const again = (await db.query(`SELECT * FROM manage_self_check_in('evt-sc','on')`)).rows[0];
    ok('self check-in: switching on twice keeps the same code', again.token === tok['evt-sc'] && again.is_active && /^[0-9a-f]{32}$/.test(again.token));
    await expectErr('self check-in: unknown action is rejected', `SELECT * FROM manage_self_check_in('evt-sc','hapus')`, /INVALID_PAYLOAD/);
  });
  const info = async (t) => (await db.query('SELECT * FROM self_check_in_info($1)', [t])).rows[0];
  const scan = async (t, code) => (await db.query('SELECT * FROM self_check_in($1, $2)', [t, code])).rows[0];
  await asRole('anon', null, async () => {
    const i = await info(tok['evt-sc']);
    ok('self check-in: info of an open event', i.state === 'open' && i.mode === 'form' && i.event_title === 'Acara Absen' && JSON.stringify(i.key_labels) === '["NIP","Nomor Tiket"]', JSON.stringify(i.key_labels));
    const r = await info(tok['evt-sc-rsvp']);
    ok('self check-in: RSVP event, multi-day, uses names', r.state === 'open' && r.mode === 'rsvp' && r.key_labels.length === 0);
    ok('self check-in: upcoming and ended events', (await info(tok['evt-sc-next'])).state === 'upcoming' && (await info(tok['evt-sc-old'])).state === 'ended');
    ok('self check-in: the event id is not a valid code', (await info('evt-sc')) === undefined && (await info('')) === undefined);
    await expectErr('self check-in: wrong code is refused', `SELECT * FROM self_check_in('evt-sc','1234567890')`, /SELF_CHECK_IN_INVALID/);
    await expectErr('self check-in: refused before the event day', `SELECT * FROM self_check_in('${tok['evt-sc-next']}','1234567890')`, /SELF_CHECK_IN_NOT_TODAY/);
    await expectErr('self check-in: refused after the event day', `SELECT * FROM self_check_in('${tok['evt-sc-old']}','1234567890')`, /SELF_CHECK_IN_NOT_TODAY/);
    const a = await scan(tok['evt-sc'], ' 12345 67890 ');
    ok('self check-in: by NIP (spaces ignored), returns no identity', a.status === 'checked_in' && a.checked_in_at && JSON.stringify(Object.keys(a)) === '["status","checked_in_at"]', JSON.stringify(a));
    ok('self check-in: second time says already', (await scan(tok['evt-sc'], '1234567890')).status === 'already');
    ok('self check-in: by search-index field', (await scan(tok['evt-sc'], 't-8')).status === 'checked_in');
    ok('self check-in: by registration id', (await scan(tok['evt-sc'], 'SUB-SC-2')).status === 'already');
    ok('self check-in: rejected registration is not found', (await scan(tok['evt-sc'], '55554444')).status === 'not_found');
    ok('self check-in: name is not a key when a form is used', (await scan(tok['evt-sc'], 'Budi Santoso')).status === 'not_found' && (await scan(tok['evt-sc'], 'Fajar')).status === 'not_found');
    ok('self check-in: an RSVP id of the event still works', (await scan(tok['evt-sc'], 'rsvp-sc-4')).status === 'checked_in');
    ok('self check-in: too short / empty', (await scan(tok['evt-sc'], '12')).status === 'not_found' && (await scan(tok['evt-sc'], null)).status === 'not_found');
    ok('self check-in: RSVP by full name, case and spacing ignored', (await scan(tok['evt-sc-rsvp'], 'citra dewi')).status === 'checked_in');
    ok('self check-in: same RSVP name twice is ambiguous, id resolves it', (await scan(tok['evt-sc-rsvp'], 'EKO')).status === 'ambiguous' && (await scan(tok['evt-sc-rsvp'], 'rsvp-sc-2')).status === 'checked_in');
    ok('self check-in: registration of another event is not found', (await scan(tok['evt-sc-rsvp'], '1234567890')).status === 'not_found');
  });
  const marked = (await db.query(`SELECT id FROM submissions WHERE id LIKE 'sub-sc-%' AND checked_in_at IS NOT NULL UNION ALL SELECT id FROM event_rsvps WHERE id LIKE 'rsvp-sc-%' AND checked_in_at IS NOT NULL ORDER BY id`)).rows.map((x) => x.id);
  ok('self check-in: only the right rows are marked', JSON.stringify(marked) === JSON.stringify(['rsvp-sc-1', 'rsvp-sc-2', 'rsvp-sc-4', 'sub-sc-1', 'sub-sc-2']), JSON.stringify(marked));
  let rotated;
  await asRole('authenticated', DIV, async () => {
    rotated = (await db.query(`SELECT * FROM manage_self_check_in('evt-sc','rotate')`)).rows[0].token;
    const off = (await db.query(`SELECT * FROM manage_self_check_in('evt-sc-rsvp','off')`)).rows[0];
    ok('self check-in: switched off keeps its code', off.is_active === false && off.token === tok['evt-sc-rsvp']);
    const c = (await db.query(`SELECT * FROM check_in_registration('evt-sc','99887766')`)).rows[0];
    ok('self check-in: the committee scanner matches the NIP label too', c.status === 'already' && c.registration_id === 'sub-sc-2');
  });
  await asRole('anon', null, async () => {
    ok('self check-in: old QR stops working after a new code', rotated !== tok['evt-sc'] && (await info(tok['evt-sc'])) === undefined && (await info(rotated)).state === 'open');
    ok('self check-in: switched-off QR reports closed', (await info(tok['evt-sc-rsvp'])).state === 'closed');
    await expectErr('self check-in: switched-off QR refuses', `SELECT * FROM self_check_in('${tok['evt-sc-rsvp']}','Eko')`, /SELF_CHECK_IN_CLOSED/);
  });
  await db.exec(`SELECT set_config('request.jwt.claim.sub', '', false); DELETE FROM public.events WHERE id = 'evt-sc-old';`);
  ok('self check-in: deleting an event removes its code', Number((await db.query(`SELECT count(*) n FROM event_self_check_in WHERE id = 'evt-sc-old'`)).rows[0].n) === 0);
}

// ---- 18 Des: sertifikat kepengurusan & custom (isi terkunci, bisa dicabut, publik hanya lewat ID acak) ----
{
  const id = (n) => `crt-00000000-0000-4000-8000-00000000000${n}`;
  const sg = `'[{"name":"Ketua","title":"Ketua Uji","signatureUrl":""}]'`;
  const ins = (n, extra = {}) => { const v = { id: id(n), batch_id: 'batch-uji-1', kind: 'tenure', title: 'Kepengurusan Uji', heading: 'Sertifikat Penghargaan', recipient_name: 'Budi Uji', highlight: 'Ketua', ...extra };
    return `INSERT INTO certificates (${Object.keys(v).join(',')}, signers) VALUES (${Object.values(v).map((x) => (x === null ? 'NULL' : `'${x}'`)).join(',')}, ${extra.signers === undefined ? sg : extra.signers})`.replace(', signers, signers)', ', signers)'); };
  const get = async (n) => (await db.query('SELECT * FROM get_issued_certificate($1)', [n])).rows;
  await db.exec(`INSERT INTO public.tenures (id, code, title) VALUES ('ten-crt','2099','Periode Uji') ON CONFLICT DO NOTHING`);
  await asRole('anon', null, async () => {
    await expectErr('issued certificate: visitors cannot read the table', 'SELECT * FROM certificates', /permission denied/);
    await expectErr('issued certificate: visitors cannot issue', ins(1), /permission denied/);
  });
  await asRole('authenticated', DIV, async () => {
    await expectErr('issued certificate: division admins cannot issue', ins(1), /row-level security/);
  });
  await asRole('authenticated', NOBODY, async () => { await expectErr('issued certificate: a signed-in non-admin cannot issue', ins(1), /row-level security/); });
  await asRole('authenticated', SUPER, async () => {
    await db.exec(ins(1, { tenure_id: 'ten-crt' })); await db.exec(ins(2, { kind: 'custom', recipient_name: 'Ana Uji' }));
    await expectErr('issued certificate: content is locked after issuing', `UPDATE certificates SET recipient_name = 'Lain' WHERE id = '${id(1)}'`, /permission denied/);
    await expectErr('issued certificate: the issue date cannot be forged', `INSERT INTO certificates (id,batch_id,kind,title,heading,recipient_name,signers,created_at) VALUES ('${id(5)}','batch-uji-1','custom','Uji','Judul','Nama',${sg},'2020-01-01')`, /permission denied/);
    await expectErr('issued certificate: guessable ids are refused', ins(3, { id: 'crt-1' }), /check constraint/);
    await expectErr('issued certificate: empty name is refused', ins(3, { recipient_name: '  ' }), /check constraint/);
    await expectErr('issued certificate: three signers are refused', `INSERT INTO certificates (id,batch_id,kind,title,heading,recipient_name,signers) VALUES ('${id(3)}','batch-uji-1','custom','Uji','Judul','Nama','[{},{},{}]')`, /check constraint/);
    await db.exec(`DELETE FROM certificates WHERE id = '${id(1)}'`);
    ok('issued certificate: a valid certificate cannot be deleted', Number((await db.query('SELECT count(*) n FROM certificates')).rows[0].n) === 2);
  });
  await asRole('authenticated', DIV, async () => { ok('issued certificate: division admins see none', (await db.query('SELECT id FROM certificates')).rows.length === 0); });
  await asRole('anon', null, async () => {
    const [c] = await get(id(1));
    ok('issued certificate: opened with its id', c?.status === 'issued' && c.recipient_name === 'Budi Uji' && c.highlight === 'Ketua' && c.signers[0].name === 'Ketua', JSON.stringify(c));
    ok('issued certificate: no internal columns in the public answer', c && !('batch_id' in c) && !('tenure_id' in c));
    ok('issued certificate: unknown, empty and wildcard ids give nothing', !(await get(id(9))).length && !(await get('')).length && !(await get(null)).length && !(await get('crt-%')).length);
  });
  await db.exec(`DELETE FROM public.tenures WHERE id = 'ten-crt'`);
  ok('issued certificate: survives the deletion of its period', (await get(id(1)))[0]?.recipient_name === 'Budi Uji');
  await asRole('authenticated', SUPER, async () => { await db.exec(`UPDATE certificates SET revoked_at = now() WHERE id = '${id(1)}'`); });
  await asRole('anon', null, async () => { const [c] = await get(id(1)); ok('issued certificate: revoked one says so without the name', c?.status === 'revoked' && c.recipient_name === '' && c.title === '', JSON.stringify(c)); });
  await asRole('authenticated', SUPER, async () => {
    await db.exec(`UPDATE certificates SET revoked_at = NULL WHERE id = '${id(1)}'`);
    ok('issued certificate: revocation can be undone', (await get(id(1)))[0]?.status === 'issued');
    await db.exec(`UPDATE certificates SET revoked_at = now() WHERE id = '${id(1)}'; DELETE FROM certificates WHERE id = '${id(1)}'`);
    ok('issued certificate: a revoked one can be deleted', (await get(id(1))).length === 0);
  });
  ok('issued certificate: changes are in the activity log', Number((await db.query(`SELECT count(*) n FROM admin_activity_log WHERE table_name = 'certificates'`)).rows[0].n) === 6);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
