// Fake super-admin session for UI tests of admin-only pages, without touching real private data.
//
// - A fake Supabase Auth session is put in localStorage, so the app believes an admin is signed in.
// - admin_profiles answers "super_admin" for that fake user.
// - Private tables (submissions, event_rsvps, lucky_draws, aspirasi) answer with SYNTHETIC rows built
//   from a real public form, so no real registrant data is ever loaded.
// - Public tables are fetched for real, with the anon key (the fake token would be rejected).
// - Every write request is aborted and recorded; tests fail if any was attempted.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const env = Object.fromEntries(readFileSync(`${REPO}/.env`, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
export const SUPABASE_URL = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const PROJECT_REF = new URL(SUPABASE_URL).hostname.split('.')[0];
const FAKE_USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };
const MEMBER_PUBLIC_COLUMNS = 'id,tenure_id,division_id,role_id,name,image,motto,responsibilities,sort_order,created_at,updated_at';
const PRIVATE = ['submissions', 'event_rsvps', 'lucky_draws', 'aspirasi', 'kudos_likes', 'admin_activity_log', 'pulse_surveys', 'pulse_responses', 'certificates'];

async function anonGet(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
  return res.json();
}

/**
 * Synthetic registrations for `formId` (connected to `eventId`). Values are obviously fake
 * ("Peserta Uji 01"); departments come from the public departments table.
 */
export async function buildFixtures({ formId, eventId, count = 14, rsvps = 5 }) {
  const [[form], departments] = await Promise.all([anonGet(`forms?id=eq.${formId}&select=*`), anonGet('departments?select=id,name')]);
  if (!form) throw new Error(`form ${formId} not found`);
  const now = Date.now();
  const submissions = Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    const data = {};
    for (const f of form.fields || []) {
      if (f.type === 'select') data[f.id] = f.source === 'departments' ? departments[i % departments.length].name : (f.options || [])[0] || 'Opsi';
      else if (f.type === 'radio') data[f.id] = (f.options || [])[i % Math.max(1, (f.options || []).length)] || 'Ya';
      else if (f.type === 'email') data[f.id] = `peserta.uji${n}@example.invalid`;
      else if (/nip/i.test(f.label || '')) data[f.id] = `UJI${n}000`;
      else data[f.id] = i === 0 && f.type === 'text' ? `Peserta Uji ${n}` : (f.type === 'text' ? `Peserta Uji ${n}` : `Isian uji ${n}`);
    }
    const created = new Date(now - (count - i) * 3600_000).toISOString();
    return { id: `sub-uji-${n}`, form_id: formId, data, files: {}, status: i % 5 === 0 ? 'Accepted' : 'Submitted', admin_notes: '', sort_order: i, created_at: created, updated_at: created, checked_in_at: null, draw_excluded: false };
  });
  const eventRsvps = Array.from({ length: rsvps }, (_, i) => ({
    id: `rsvp-uji-${i + 1}`, event_id: eventId, department_id: departments[i % departments.length].id, attendee_name: `Tamu Uji ${i + 1}`,
    attendance_mode: 'Hadir Onsite', notes: '', sort_order: i, created_at: new Date(now - i * 1800_000).toISOString(), updated_at: null
  }));
  // Synthetic activity log, newest first (the app orders by id desc): two WIB days, four actions (incl. a
  // Social Wellbeing card), two admins.
  const day = 86400_000;
  const admin_activity_log = [
    { id: 5, created_at: new Date(now - 600_000).toISOString(), actor_id: FAKE_USER.id, actor_email: FAKE_USER.email, action: 'update', table_name: 'events', row_id: eventId, label: 'Townhall IT APD', changed_fields: ['status', 'title', 'image'], old_data: { status: 'Upcoming', title: 'Townhall Uji Lama', image: 'https://example.invalid/storage/v1/object/public/uji/acara/townhall-uji-otomatis-sampul-lama.webp' }, new_data: { status: 'Completed', title: 'Townhall IT APD', image: 'https://example.invalid/storage/v1/object/public/uji/acara/townhall-uji-otomatis-sampul-baru.webp' } },
    { id: 4, created_at: new Date(now - 1200_000).toISOString(), actor_id: FAKE_USER.id, actor_email: FAKE_USER.email, action: 'delete', table_name: 'kudos', row_id: 'kd-uji', label: 'Kudos untuk Rekan Uji', changed_fields: [] },
    { id: 3, created_at: new Date(now - 1800_000).toISOString(), actor_id: null, actor_email: 'divisi.uji@example.invalid', action: 'insert', table_name: 'members', row_id: 'mem-uji', label: 'Anggota Uji', changed_fields: [] },
    { id: 2, created_at: new Date(now - 2 * day).toISOString(), actor_id: FAKE_USER.id, actor_email: FAKE_USER.email, action: 'update', table_name: 'submissions', row_id: 'sub-uji-01', label: `Pendaftaran formulir ${formId}`, changed_fields: ['draw_excluded', 'draw_excluded_at'] },
    { id: 1, created_at: new Date(now - 2 * day - 60_000).toISOString(), actor_id: FAKE_USER.id, actor_email: FAKE_USER.email, action: 'update', table_name: 'page_settings', row_id: 'kudos_moderation', label: 'Pengaturan kudos_moderation', changed_fields: ['value'], old_data: null, new_data: null },
    { id: 0, created_at: new Date(now - 2 * day - 120_000).toISOString(), actor_id: null, actor_email: 'divisi.uji@example.invalid', action: 'generate', table_name: 'wellbeing', row_id: 'condolence', label: 'Ucapan duka cita · diunduh · Orang Tua Uji', changed_fields: [], old_data: null, new_data: { department: 'Departemen Uji', employee: 'Pegawai Uji', parent_gender: 'Ibunda (perempuan)', parent_name: 'Orang Tua Uji' } },
  ];
  // Synthetic pulse surveys: one open (12 answers: 6 in the first department, 2 in the second, 4 without),
  // one closed from last month (3 answers). Scores are fixed so the expected eNPS is known.
  const pulse_surveys = [
    { id: 'pls-uji-buka', title: 'Pulse Uji Desember', question: 'Seberapa besar kemungkinan Anda merekomendasikan IT APD sebagai tempat bekerja?', comment_prompt: 'Apa alasan utama skor Anda?', is_open: true, closes_at: null, created_at: new Date(now - day).toISOString(), updated_at: null },
    { id: 'pls-uji-lama', title: 'Pulse Uji November', question: 'Seberapa besar kemungkinan Anda merekomendasikan IT APD sebagai tempat bekerja?', comment_prompt: '', is_open: false, closes_at: null, created_at: new Date(now - 30 * day).toISOString(), updated_at: null }
  ];
  const scores = [10, 9, 9, 10, 8, 3, 7, 6, 9, 10, 2, 8];
  const pulse_responses = scores.map((score, i) => ({
    id: i + 1, survey_id: 'pls-uji-buka', score, comment: i % 3 === 0 ? `Komentar uji ${i + 1}` : '',
    department_id: i < 6 ? departments[0].id : i < 8 ? departments[1].id : null, created_at: new Date(now - (12 - i) * 3600_000).toISOString()
  })).concat([4, 9, 6].map((score, i) => ({ id: 100 + i, survey_id: 'pls-uji-lama', score, comment: '', department_id: null, created_at: new Date(now - 29 * day).toISOString() })));
  return { submissions, event_rsvps: eventRsvps, lucky_draws: [], aspirasi: [], kudos_likes: [], admin_activity_log, pulse_surveys, pulse_responses };
}

/**
 * Turns `page` into a signed-in super admin. Returns { blocked, faked }: write requests that were aborted,
 * and writes answered locally as successful.
 * `overrideRow(table, row)` may adjust public rows in memory (e.g. enable lucky draw on a form).
 * `isOwner` (default true): whether the fake super admin is the Pemilik (owner) in Kelola admin.
 * `fakeWrites` lists tables (or 'storage' for file uploads) whose writes get a local success answer
 * instead of being aborted, to test success paths. Such requests never leave the browser; `faked`
 * records them ({ method, path, table, body } or { method, path, bytes, type }).
 * `fakeRpc` maps an RPC name (write or read) to a function (body) => ({ data } | { error: 'CODE' } | { abort: true }); the call is answered
 * locally and recorded in `faked` as { rpc, body }.
 */
export async function useAdminSession(page, fixtures, { overrideRow, fakeWrites = [], fakeRpc = {}, isOwner = true } = {}) {
  const blocked = [];
  const faked = [];
  const session = {
    access_token: 'fake-admin-token', token_type: 'bearer', expires_in: 3600 * 24,
    expires_at: Math.floor(Date.now() / 1000) + 3600 * 24, refresh_token: 'fake-refresh', user: FAKE_USER
  };
  await page.evaluateOnNewDocument((key, value) => localStorage.setItem(key, value), `sb-${PROJECT_REF}-auth-token`, JSON.stringify(session));
  await page.setRequestInterception(true);
  const cors = (req) => ({ 'access-control-allow-origin': req.headers().origin || '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range' });
  const json = (req, body, status = 200) => req.respond({ status, contentType: 'application/json', headers: { ...cors(req), 'content-range': Array.isArray(body) ? `0-${Math.max(0, body.length - 1)}/${body.length}` : '*/*' }, body: JSON.stringify(body) });

  page.on('request', async (req) => {
    const url = req.url();
    if (!url.startsWith(SUPABASE_URL)) return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: { ...cors(req), 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' } });
    const path = url.slice(SUPABASE_URL.length);
    if (path.startsWith('/auth/v1/')) {
      if (path.startsWith('/auth/v1/logout')) return req.respond({ status: 204, headers: cors(req) });
      return json(req, path.startsWith('/auth/v1/user') ? FAKE_USER : session);
    }
    const m = path.match(/^\/rest\/v1\/([a-z_]+)/);
    const table = m?.[1];
    const isRead = req.method() === 'GET' || req.method() === 'HEAD';
    const isRpc = path.startsWith('/rest/v1/rpc/');
    const writeRpc = isRpc && /submit_|like_|pray_|check_in|undo_check|assign_|revoke_|delete_|reset_|draw|track_|log_/.test(path);
    if (path.startsWith('/storage/v1/object') && !isRead) {
      if (fakeWrites.includes('storage')) {
        const body = req.hasPostData() ? (await req.fetchPostData()) || '' : '';
        // supabase-js sends files as multipart: the file's own type is in the part header.
        const partType = (body.slice(0, 600).match(/Content-Type: ([^\r\n]+)/i) || [])[1] || req.headers()['content-type'] || '';
        faked.push({ method: req.method(), path: path.split('?')[0], bytes: Buffer.byteLength(body, 'latin1'), partType });
        const key = path.replace(/^\/storage\/v1\/object\//, '');
        return json(req, { Key: key, Id: 'fake-' + faked.length });
      }
      blocked.push(`${req.method()} ${path}`); return req.abort();
    }
    if (path.startsWith('/storage/v1/')) return req.continue(); // public files (binary): load as-is
    if (!isRead && !isRpc && fakeWrites.includes(table)) {
      let body = [];
      try { body = JSON.parse(req.postData() || '[]'); } catch {}
      faked.push({ method: req.method(), path: path.split('?')[0], table, body });
      return json(req, Array.isArray(body) ? body : [body], 201);
    }
    const rpcName = isRpc ? path.split('?')[0].replace('/rest/v1/rpc/', '') : '';
    if (isRpc && fakeRpc[rpcName]) {
      let body = {};
      try { body = JSON.parse(req.postData() || '{}'); } catch {}
      const out = fakeRpc[rpcName](body) || {};
      // { abort: true } imitates a request the browser cancels (e.g. Safari suspending the page); not recorded
      if (out.abort) return req.abort('failed');
      faked.push({ rpc: rpcName, body });
      if (out.error) return json(req, { code: 'P0001', message: out.error, details: null, hint: null }, 400);
      return json(req, out.data ?? null);
    }
    // Reading the self check-in status is not a write: answer "not set up yet" ('on'/'off'/'rotate' stay blocked)
    if (rpcName === 'manage_self_check_in' && /"p_action":\s*"get"/.test(req.postData() || '')) return json(req, []);
    if ((!isRead && !isRpc) || writeRpc) { blocked.push(`${req.method()} ${path.split('?')[0]}`); return req.abort(); }
    if (table === 'admin_profiles') {
      // The signed-in fake super admin (Pemilik unless isOwner=false), plus another super admin and a
      // division admin for the Kelola admin list. A user_id filter (own role lookup) gets one row.
      const t = new Date().toISOString();
      const all = [
        { user_id: FAKE_USER.id, email: FAKE_USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, is_owner: isOwner, created_at: t },
        { user_id: '00000000-0000-4000-8000-0000000000e2', email: 'super.lain@example.invalid', display_name: 'Super Lain Uji', role: 'super_admin', division_id: null, is_owner: !isOwner, created_at: t },
        { user_id: '00000000-0000-4000-8000-0000000000e3', email: 'divisi@example.invalid', display_name: 'Admin Divisi Uji', role: 'division_admin', division_id: fixtures.divisions?.[0]?.id || null, is_owner: false, created_at: t }
      ];
      const uid = (new URL(url).searchParams.get('user_id') || '').replace(/^eq\./, '');
      const rows = uid ? all.filter((r) => r.user_id === uid) : all;
      if ((req.headers().accept || '').includes('vnd.pgrst.object')) return json(req, rows[0] || null);
      return json(req, rows);
    }
    if (table === 'admin_activity_log') {
      // Honour the filters the log uses: one entry by id (rincian), and the time range (created_at=gte.)
      const u = new URL(url);
      let rows = fixtures.admin_activity_log || [];
      const id = (u.searchParams.get('id') || '').replace(/^eq\./, '');
      if (id) rows = rows.filter((r) => String(r.id) === id);
      const since = (u.searchParams.get('created_at') || '').replace(/^gte\./, '');
      if (since) rows = rows.filter((r) => r.created_at >= since);
      if ((req.headers().accept || '').includes('vnd.pgrst.object')) return json(req, rows[0] || null);
      return json(req, rows);
    }
    if (PRIVATE.includes(table)) return json(req, fixtures[table] || []);
    // Real public data, fetched with the anon key instead of the fake token
    try {
      const headers = { ...req.headers(), apikey: ANON, authorization: `Bearer ${ANON}` };
      // members: anon may read the public columns only (migration 20261204030000, whatsapp is admin-only)
      let fetchUrl = url;
      if (table === 'members' && isRead) {
        const u = new URL(url);
        u.searchParams.set('select', MEMBER_PUBLIC_COLUMNS);
        fetchUrl = u.toString();
      }
      const res = await fetch(fetchUrl, { method: req.method(), headers, body: req.postData() });
      let body = await res.text();
      if (fetchUrl !== url && res.ok) {
        try { body = JSON.stringify(JSON.parse(body).map((r) => ({ whatsapp: '', ...r }))); } catch { /* not a list */ }
      }
      if (overrideRow && table && res.ok && !isRpc) {
        const rows = JSON.parse(body);
        if (Array.isArray(rows)) body = JSON.stringify(rows.map((r) => overrideRow(table, r) || r));
      }
      return req.respond({ status: res.status, contentType: res.headers.get('content-type') || 'application/json', headers: { ...cors(req), ...(res.headers.get('content-range') ? { 'content-range': res.headers.get('content-range') } : {}) }, body });
    } catch {
      return req.continue();
    }
  });
  return { blocked, faked };
}
