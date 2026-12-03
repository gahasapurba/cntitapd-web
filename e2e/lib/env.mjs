// Reads the public Supabase settings from .env (never prints them). Secrets stay in memory.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');

function readEnv() {
  const out = {};
  try {
    for (const line of readFileSync(`${REPO}/.env`, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch { /* no .env: only read-only public checks against the site work */ }
  return { ...out, ...process.env };
}

export const ENV = readEnv();
export const SUPABASE_URL = ENV.VITE_SUPABASE_URL;
export const ANON = ENV.VITE_SUPABASE_ANON_KEY;
export const PROJECT_REF = (SUPABASE_URL || '').replace(/^https:\/\//, '').split('.')[0];

/** Anonymous REST read (what any visitor can see). */
export async function anonGet(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: ANON, authorization: `Bearer ${ANON}` } });
  if (!res.ok) throw new Error(`anon GET ${path.split('?')[0]} → ${res.status}`);
  return res.json();
}

/** SQL through the Management API (needs SUPABASE_MGMT_TOKEN in .env). Used for counts and test cleanup. */
export async function sql(query) {
  if (!ENV.SUPABASE_MGMT_TOKEN) throw new Error('SUPABASE_MGMT_TOKEN missing in .env');
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST', headers: { authorization: `Bearer ${ENV.SUPABASE_MGMT_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query })
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`SQL failed: ${body?.message || res.status}`);
  return body;
}
