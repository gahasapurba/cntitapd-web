import type { SelfCheckInInfo } from '../../lib/supabase';

/** What the participant types to check in, e.g. "NIP atau ID pendaftaran". */
export function checkInKeyLabel(info: Pick<SelfCheckInInfo, 'mode' | 'keyLabels'>): string {
  if (info.mode === 'rsvp') return 'Nama lengkap saat RSVP atau ID pendaftaran';
  return [...info.keyLabels, 'ID pendaftaran'].join(' atau ');
}

/** Labels of the form questions whose answer works as a check-in key (same rule as the database). */
export function checkInKeyFields(fields: Array<{ label?: string; isSearchIndex?: unknown }> | null | undefined): string[] {
  const labels = (fields || [])
    .filter((f) => f.label && (f.isSearchIndex === true || f.isSearchIndex === 'true' || /\bnip\b|nomor induk/i.test(f.label)))
    .map((f) => String(f.label));
  return [...new Set(labels)].sort();
}
