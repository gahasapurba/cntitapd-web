// Signs the test runner in as the super admin with E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD from .env
// (git-ignored), through the normal Supabase password login (anon key). The session is injected into the
// page's localStorage (supabase-js default storage key) so scenarios can open the portal directly, and is
// revoked with signOut() at the end. Scenarios 1–2 log in through the real login form instead.
// Nothing secret is printed or written to disk.
import { ENV, SUPABASE_URL, ANON, PROJECT_REF } from './env.mjs';

export const hasAdminCredentials = () => Boolean(ENV.E2E_ADMIN_EMAIL && ENV.E2E_ADMIN_PASSWORD);
export const adminCredentials = () => ({ email: ENV.E2E_ADMIN_EMAIL, password: ENV.E2E_ADMIN_PASSWORD });

/** Returns { storageKey, value, accessToken, userId, signOut() } for the super admin. */
export async function adminSession() {
  if (!hasAdminCredentials()) throw new Error('E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD missing in .env');
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify(adminCredentials())
  });
  const session = await res.json().catch(() => null);
  if (!res.ok || !session?.access_token) throw new Error(`admin login → ${res.status}`);
  const storageKey = `sb-${PROJECT_REF}-auth-token`;
  const value = JSON.stringify({ ...session, expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600) });
  return {
    storageKey, value, accessToken: session.access_token, userId: session.user?.id,
    /** Revokes this session only (the admin's other sessions stay signed in). */
    signOut: () => fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${session.access_token}` } }).catch(() => {})
  };
}
