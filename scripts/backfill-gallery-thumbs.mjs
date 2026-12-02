// One-off (Fase 4, approved by the owner on 3 Dec 2026): give gallery photos uploaded before Fase 4 the
// same treatment as new uploads — a compressed copy (max 2048 px, JPEG q82) at
// gallery/<uuid>_<name>__t.jpg plus a 640 px thumbnail at gallery/thumbs/<same name> — and point
// galleries.photos at the new files. Originals are NEVER deleted; they stay in storage.
//
//   npm i --no-save sharp
//   node scripts/backfill-gallery-thumbs.mjs                 # dry run: shows what would change
//   node scripts/backfill-gallery-thumbs.mjs --apply --log <file.json>
//
// Needs SUPABASE_MGMT_TOKEN in .env (the service key is fetched through the Management API, kept in
// memory, never printed). The --log file records old → new URLs per album for a manual rollback.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const require = createRequire(REPO + '/');
const sharp = require('sharp');
const REF = 'xarcxbfgeoetyhpqsick';
const URL_BASE = `https://${REF}.supabase.co`;
const BUCKET = 'cnt-media';
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const LOG = args.includes('--log') ? args[args.indexOf('--log') + 1] : null;
if (APPLY && !LOG) { console.error('--apply needs --log <file.json> for rollback.'); process.exit(1); }

const env = Object.fromEntries(readFileSync(`${REPO}/.env`, 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const keys = await (await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${env.SUPABASE_MGMT_TOKEN}` } })).json();
const SERVICE = (Array.isArray(keys) ? keys : []).find(k => k.name === 'service_role')?.api_key;
if (!SERVICE) { console.error('Could not obtain the service key through the Management API.'); process.exit(1); }
const auth = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };

const PUBLIC_PREFIX = `${URL_BASE}/storage/v1/object/public/${BUCKET}/`;
const isOld = (u) => typeof u === 'string' && u.startsWith(`${PUBLIC_PREFIX}gallery/`) && !/__t\.jpg$/.test(u) && !u.includes('/gallery/thumbs/');
const baseOf = (u) => decodeURIComponent(u.split('/').pop()).replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(-40) || 'foto';

async function upload(path, buf) {
  const res = await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'cache-control': 'max-age=31536000' }, body: buf
  });
  if (!res.ok) throw new Error(`upload ${path}: ${res.status} ${await res.text()}`);
}

const galleries = await (await fetch(`${URL_BASE}/rest/v1/galleries?select=id,title,photos&order=id`, { headers: auth })).json();
const log = [];
let before = 0, afterFull = 0, afterThumb = 0, count = 0;
for (const g of galleries) {
  const photos = Array.isArray(g.photos) ? g.photos : [];
  if (!photos.some(isOld)) continue;
  const next = [];
  const changes = [];
  for (const url of photos) {
    if (!isOld(url)) { next.push(url); continue; }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download ${url}: ${res.status}`);
    const orig = Buffer.from(await res.arrayBuffer());
    const full = await sharp(orig).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    const thumb = await sharp(orig).rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
    const name = `${randomUUID()}_${baseOf(url)}__t.jpg`;
    const newUrl = `${PUBLIC_PREFIX}gallery/${name}`;
    before += orig.length; afterFull += full.length; afterThumb += thumb.length; count++;
    console.log(`${g.id}  ${decodeURIComponent(url.split('/').pop())}  ${(orig.length / 1024).toFixed(0)} KB → ${(full.length / 1024).toFixed(0)} KB + thumb ${(thumb.length / 1024).toFixed(0)} KB`);
    if (APPLY) {
      await upload(`gallery/thumbs/${name}`, thumb);
      await upload(`gallery/${name}`, full);
    }
    next.push(newUrl);
    changes.push({ from: url, to: newUrl });
  }
  if (APPLY) {
    const res = await fetch(`${URL_BASE}/rest/v1/galleries?id=eq.${encodeURIComponent(g.id)}`, {
      method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ photos: next })
    });
    if (!res.ok) throw new Error(`update ${g.id}: ${res.status} ${await res.text()}`);
  }
  log.push({ id: g.id, title: g.title, before: photos, after: next, changes });
  if (APPLY) writeFileSync(LOG, JSON.stringify(log, null, 2)); // after every album, so a failure leaves an accurate log
}
const mb = (b) => (b / 1048576).toFixed(1);
console.log(`\n${APPLY ? 'APPLIED' : 'DRY RUN'}: ${count} photos in ${log.length} albums — ${mb(before)} MB → ${mb(afterFull)} MB (+ ${mb(afterThumb)} MB thumbnails). Originals untouched.`);
