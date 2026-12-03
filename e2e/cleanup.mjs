#!/usr/bin/env node
// Safety net after a real (--writes) run: finds rows the runner created — anything whose text contains
// "UJI OTOMATIS" — and, with --apply, deletes exactly those in one transaction (children first).
// Without --apply it only counts. Real data never matches the marker. Prints counts only, never row content.
//
//   node e2e/cleanup.mjs            # dry run: counts per table
//   node e2e/cleanup.mjs --apply    # delete them
import { sql } from './lib/env.mjs';

const M = "'%UJI OTOMATIS%'";
// table → WHERE clause (children before parents so foreign keys never block)
const TARGETS = [
  ['submissions', `data::text LIKE ${M} OR form_id IN (SELECT id FROM public.forms WHERE title LIKE ${M})`],
  ['event_rsvps', `attendee_name LIKE ${M} OR event_id IN (SELECT id FROM public.events WHERE title LIKE ${M})`],
  ['lucky_draws', `event_id IN (SELECT id FROM public.events WHERE title LIKE ${M})`],
  ['forms', `title LIKE ${M}`],
  ['galleries', `title LIKE ${M}`],
  ['events', `title LIKE ${M}`],
  ['members', `name LIKE ${M}`],
  ['tenure_roles', `name LIKE ${M}`],
  ['divisions', `name LIKE ${M}`],
  ['tenures', `title LIKE ${M}`],
  ['departments', `name LIKE ${M}`],
  ['faqs', `question LIKE ${M}`],
  ['kudos', `recipient LIKE ${M} OR sender LIKE ${M}`],
  ['aspirasi', `title LIKE ${M}`],
  ['brand_assets', `title LIKE ${M}`],
  ['pulse_surveys', `title LIKE ${M}`],
  // Activity log lines written for the test rows above
  // (RSVP lines are labelled "RSVP acara <event id>": matched through the test event's own log line)
  ['admin_activity_log', `label LIKE ${M} OR (table_name = 'event_rsvps' AND substring(label from 'evt-[0-9]+') IN (SELECT row_id FROM public.admin_activity_log WHERE table_name = 'events' AND label LIKE ${M}))`]
];

const apply = process.argv.includes('--apply');
const counts = (await sql(`SELECT ${TARGETS.map(([t, w]) => `(SELECT count(*) FROM public.${t} WHERE ${w}) AS "${t}"`).join(', ')}`))[0];
const found = Object.entries(counts).filter(([, n]) => Number(n) > 0);
console.log(found.length ? `Baris uji: ${found.map(([t, n]) => `${t} ${n}`).join(', ')}` : 'Tidak ada baris "UJI OTOMATIS".');

// Attachment files uploaded by test submissions (names only counted)
const files = await sql("SELECT count(*) AS n FROM storage.objects WHERE name LIKE '%lampiran-uji%'").catch(() => [{ n: '?' }]);
console.log(`Berkas lampiran uji di storage: ${files[0].n}${Number(files[0].n) > 0 ? ' (hapus lewat portal: hapus isian → berkasnya ikut terhapus)' : ''}`);

if (apply && found.length) {
  const stmts = TARGETS.filter(([t]) => Number(counts[t]) > 0).map(([t, w]) => `DELETE FROM public.${t} WHERE ${w};`);
  await sql(`BEGIN; ${stmts.join(' ')} COMMIT;`);
  const after = (await sql(`SELECT ${TARGETS.map(([t, w]) => `(SELECT count(*) FROM public.${t} WHERE ${w}) AS "${t}"`).join(', ')}`))[0];
  const left = Object.entries(after).filter(([, n]) => Number(n) > 0);
  console.log(left.length ? `Masih tersisa: ${left.map(([t, n]) => `${t} ${n}`).join(', ')}` : 'Semua baris uji terhapus.');
} else if (found.length) console.log('Dry run. Tambahkan --apply untuk menghapus.');
