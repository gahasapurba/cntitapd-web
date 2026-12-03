// Signs the test runner in as the (single) super admin without a password and without sending email:
// the service key is fetched through the Management API and kept in memory only, a magic link is
// generated with the Admin API (generate_link does not send mail) and verified to get a session.
// The session is injected into the page's localStorage (supabase-js default storage key) and revoked
// with signOut() at the end. Nothing secret is printed or written to disk.
import { ENV, SUPABASE_URL, ANON, PROJECT_REF, sql } from './env.mjs';

let serviceKey = null;
async function getServiceKey() {
  if (serviceKey) return serviceKey;
  if (!ENV.SUPABASE_MGMT_TOKEN) throw new Error('SUPABASE_MGMT_TOKEN missing in .env');
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/api-keys?reveal=true`, { headers: { authorization: `Bearer ${ENV.SUPABASE_MGMT_TOKEN}` } });
  if (!res.ok) throw new Error(`api-keys → ${res.status}`);
  const keys = await res.json();
  const k = keys.find((x) => x.name === 'service_role') || keys.find((x) => x.type === 'secret');
  if (!k?.api_key) throw new Error('service key not available');
  serviceKey = k.api_key;
  return serviceKey;
}

/** Returns { storageKey, value, accessToken, userId, signOut() } for the super admin. */
export async function adminSession() {
  const rows = await sql("SELECT email FROM public.admin_profiles WHERE role = 'super_admin' ORDER BY created_at LIMIT 1");
  const email = rows?.[0]?.email;
  if (!email) throw new Error('no super admin profile');
  const key = await getServiceKey();
  const gen = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', email })
  });
  const link = await gen.json().catch(() => null);
  const tokenHash = link?.hashed_token || link?.properties?.hashed_token;
  if (!gen.ok || !tokenHash) throw new Error(`generate_link → ${gen.status}`);
  const ver = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', token_hash: tokenHash })
  });
  const session = await ver.json().catch(() => null);
  if (!ver.ok || !session?.access_token) throw new Error(`verify → ${ver.status}`);
  const storageKey = `sb-${PROJECT_REF}-auth-token`;
  const value = JSON.stringify({ ...session, expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600) });
  return {
    storageKey, value, accessToken: session.access_token, userId: session.user?.id,
    /** Revokes this session's refresh token (the admin's other sessions stay). */
    signOut: () => fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${session.access_token}` } }).catch(() => {})
  };
}
