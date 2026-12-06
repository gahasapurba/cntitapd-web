// Signed-in admin pages for the portal scenarios (1–36, 81–87). Two modes:
//
//  - real: E2E_ADMIN_EMAIL/PASSWORD in .env and --writes. A real session is injected; writes go to
//    production, and scenarios create/delete only "UJI OTOMATIS" rows (see e2e/README.md).
//  - fake (default otherwise): a fake super admin. Public tables are read for real (anon key); private
//    tables answer synthetic fixtures; EVERY write is answered in the browser and kept in an in-memory
//    overlay that later reads see. So add → list → edit → delete flows run end to end and nothing ever
//    reaches the database. `ctx.writes` records them for assertions.
import { SUPABASE_URL, ANON, PROJECT_REF } from './env.mjs';
const MEMBER_PUBLIC_COLUMNS = 'id,tenure_id,division_id,role_id,name,image,motto,responsibilities,sort_order,created_at,updated_at';
import { openPage } from './browser.mjs';
import { adminSession, hasAdminCredentials } from './session.mjs';
import { buildFixtures } from '../../scripts/ui/adminSession.mjs';

export const FAKE_PASSWORD = 'UJI-OTOMATIS-benar';
const FAKE_USER = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'admin.uji@example.invalid', app_metadata: {}, user_metadata: {} };
const PRIVATE = ['submissions', 'event_rsvps', 'lucky_draws', 'aspirasi', 'kudos_likes', 'admin_activity_log', 'pulse_surveys', 'pulse_responses'];
const WRITE_RPC = /submit_|like_|pray_|check_in|undo_check|assign_|revoke_|delete_|reset_|draw/;

export function adminMode(allowWrites) { return allowWrites && hasAdminCredentials() ? 'real' : 'fake'; }

let realSession = null;
/** One real session per run; call closeAdminSessions() at the end. */
async function getRealSession() { if (!realSession) realSession = await adminSession(); return realSession; }
export async function closeAdminSessions() { if (realSession) { await realSession.signOut(); realSession = null; } }

let fixturesCache = null;
async function fixtures() {
  if (!fixturesCache) fixturesCache = await buildFixtures({ formId: 'form-1794929428146', eventId: 'evt-1794928132198' });
  return structuredClone(fixturesCache);
}

/** PostgREST filter subset used by the app: col=eq.v, col=in.(a,b), col=is.null. */
function parseFilters(url) {
  const out = [];
  for (const [k, v] of new URL(url).searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const m = v.match(/^(eq|in|is|neq)\.(.*)$/);
    if (!m) continue;
    const [, op, raw] = m;
    const vals = op === 'in' ? raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')) : [raw];
    out.push({ col: k, op, vals });
  }
  return out;
}
const matches = (row, filters) => filters.every(({ col, op, vals }) => {
  const v = row[col] === null || row[col] === undefined ? 'null' : String(row[col]);
  if (op === 'neq') return v !== vals[0];
  return vals.includes(v);
});

/**
 * Opens a signed-in admin page (or a signed-out one with { signedIn: false }) for the matrix.
 * Returns { page, errors, blocked, writes, mode, overlay }.
 */
export async function openAdminPage(browser, matrix, { mode, signedIn = true, downloadDir = null, overrideRow = null, overlay: sharedOverlay = null, seed = null } = {}) {
  if (mode === 'real') {
    const s = signedIn ? await getRealSession() : null;
    const ctx = await openPage(browser, matrix, { writes: 'allow', session: s ? { key: s.storageKey, value: s.value } : null, downloadDir });
    // The browser is shared by all matrices: a session left by an earlier page would skip the login form.
    // Signed-out pages drop it once per tab (a login made inside the tab survives reloads).
    if (!signedIn) {
      await ctx.page.evaluateOnNewDocument((k) => {
        try { if (!sessionStorage.getItem('e2e-cleared')) { localStorage.removeItem(k); sessionStorage.setItem('e2e-cleared', '1'); } } catch { /* storage blocked */ }
      }, `sb-${PROJECT_REF}-auth-token`);
    }
    return { ...ctx, mode };
  }
  // fake
  const ctx = await openPage(browser, matrix, { writes: 'allow', downloadDir, intercept: false });
  const { page } = ctx;
  const fx = await fixtures();
  // table -> { rows: Map(id -> row), deleted: [filters], patches }; shared between the pages of one matrix
  const overlay = sharedOverlay || {};
  const ov = (t) => (overlay[t] ||= { rows: new Map(), deleted: [] });
  for (const [table, rows] of Object.entries(seed || {})) for (const r of rows) ov(table).rows.set(String(r.id), r);
  const writes = ctx.writes;
  let signed = signedIn;
  const session = { access_token: 'fake-admin-token', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'fake-refresh', user: FAKE_USER };
  if (signedIn) await page.evaluateOnNewDocument((k, v) => { if (!sessionStorage.getItem('e2e-signed-out')) localStorage.setItem(k, v); }, `sb-${PROJECT_REF}-auth-token`, JSON.stringify(session));
  await page.setRequestInterception(true);
  const cors = (req) => ({ 'access-control-allow-origin': req.headers().origin || '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range' });
  const json = (req, body, status = 200) => req.respond({ status, contentType: 'application/json', headers: { ...cors(req), 'content-range': Array.isArray(body) ? `0-${Math.max(0, body.length - 1)}/${body.length}` : '*/*' }, body: JSON.stringify(body) });

  page.on('request', async (req) => {
    const url = req.url();
    if (!url.startsWith(SUPABASE_URL)) return req.continue();
    const method = req.method();
    if (method === 'OPTIONS') return req.respond({ status: 204, headers: { ...cors(req), 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' } });
    const path = url.slice(SUPABASE_URL.length).split('?')[0];
    if (path.startsWith('/auth/v1/')) {
      if (path.startsWith('/auth/v1/token')) {
        let body = {};
        try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
        if (body.refresh_token || body.password === FAKE_PASSWORD) { signed = true; return json(req, session); }
        await new Promise((r) => setTimeout(r, 400)); // visible loading state
        return json(req, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials', error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
      }
      if (path.startsWith('/auth/v1/logout')) { signed = false; writes.push('POST /auth/v1/logout'); return req.respond({ status: 204, headers: cors(req) }); }
      if (path.startsWith('/auth/v1/user')) return signed ? json(req, FAKE_USER) : json(req, { msg: 'no session' }, 401);
      return json(req, session);
    }
    if (path.startsWith('/storage/v1/object') && method !== 'GET' && method !== 'HEAD') {
      writes.push(`${method} ${path}`);
      return json(req, { Key: path.replace(/^\/storage\/v1\/object\//, ''), Id: `fake-${writes.length}` });
    }
    if (path.startsWith('/storage/v1/')) return req.continue();
    const isRpc = path.startsWith('/rest/v1/rpc/');
    const table = (path.match(/^\/rest\/v1\/([a-z_]+)/) || [])[1];
    if (isRpc) {
      const name = path.replace('/rest/v1/rpc/', '');
      if (WRITE_RPC.test(name)) { writes.push(`RPC ${name}`); return json(req, null); }
    } else if (method !== 'GET' && method !== 'HEAD') {
      let body = [];
      try { body = JSON.parse(req.postData() || '[]'); } catch { /* */ }
      const rows = Array.isArray(body) ? body : [body];
      const filters = parseFilters(url);
      writes.push(`${method} ${table}${filters.length ? ' ' + filters.map((f) => `${f.col}=${f.vals.join('|')}`).join(',') : ''}`);
      const o = ov(table);
      if (method === 'DELETE') {
        for (const [id, r] of o.rows) if (matches(r, filters)) o.rows.delete(id);
        o.deleted.push(filters);
        return json(req, [], 200);
      }
      if (method === 'PATCH') { o.patches = [...(o.patches || []), { filters, body: rows[0] }]; return json(req, [], 200); }
      const now = new Date().toISOString();
      for (const r of rows) { const id = String(r.id ?? r.key ?? `fake-${o.rows.size + 1}`); o.rows.set(id, { created_at: now, ...(o.rows.get(id) || {}), ...r }); }
      return json(req, rows.map((r) => ({ created_at: now, ...r })), 201);
    }
    if (!signed && table === 'admin_profiles') return json(req, []);
    if (table === 'admin_profiles') return json(req, [{ user_id: FAKE_USER.id, email: FAKE_USER.email, display_name: 'Admin Uji', role: 'super_admin', division_id: null, created_at: new Date().toISOString() }]);
    let rows;
    let status = 200;
    let contentType = 'application/json';
    let range = null;
    if (!isRpc && PRIVATE.includes(table)) rows = fx[table] || [];
    else {
      try {
        // members: anon may read the public columns only (migration 20261204030000, whatsapp is admin-only)
        let fetchUrl = url;
        if (table === 'members' && !isRpc && (method === 'GET' || method === 'HEAD')) {
          const u = new URL(url);
          u.searchParams.set('select', MEMBER_PUBLIC_COLUMNS);
          fetchUrl = u.toString();
        }
        const res = await fetch(fetchUrl, { method, headers: { ...req.headers(), apikey: ANON, authorization: `Bearer ${ANON}` }, body: req.postData() });
        status = res.status; contentType = res.headers.get('content-type') || contentType; range = res.headers.get('content-range');
        const text = await res.text();
        try { rows = JSON.parse(text); } catch { return req.respond({ status, contentType, headers: cors(req), body: text }); }
        if (fetchUrl !== url && Array.isArray(rows)) rows = rows.map((r) => ({ whatsapp: '', ...r }));
      } catch { return req.continue(); }
    }
    if (!isRpc && Array.isArray(rows) && table) {
      const o = overlay[table];
      const filters = parseFilters(url);
      if (o) {
        rows = rows.filter((r) => !o.deleted.some((f) => f.length && matches(r, f)));
        for (const p of o.patches || []) rows = rows.map((r) => (matches(r, p.filters) ? { ...r, ...p.body } : r));
        const byId = new Map(rows.map((r) => [String(r.id ?? r.key), r]));
        for (const [id, r] of o.rows) if (matches(r, filters)) byId.set(id, { ...(byId.get(id) || {}), ...r });
        rows = [...byId.values()];
      }
      if (overrideRow) rows = rows.map((r) => overrideRow(table, r) || r);
      return req.respond({ status, contentType: 'application/json', headers: { ...cors(req), 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` }, body: JSON.stringify(rows) });
    }
    return req.respond({ status, contentType, headers: { ...cors(req), ...(range ? { 'content-range': range } : {}) }, body: JSON.stringify(rows) });
  });
  return { ...ctx, mode, overlay, signOutLocal: () => page.evaluate(() => sessionStorage.setItem('e2e-signed-out', '1')) };
}
