import type { ActivityEntry } from '../../lib/supabase';

/** Indonesian names for the logged tables and the most common columns. */
export const TABLE_LABELS: Record<string, string> = {
  tenures: 'Periode', tenure_roles: 'Jabatan', departments: 'Departemen', divisions: 'Divisi', members: 'Pengurus', events: 'Acara',
  galleries: 'Galeri', kudos: 'Kudos', aspirasi: 'Aspirasi', forms: 'Formulir', submissions: 'Pendaftaran', lucky_draws: 'Undian',
  event_rsvps: 'RSVP', faqs: 'FAQ', brand_assets: 'Aset', page_settings: 'Pengaturan', admin_profiles: 'Akun admin', pulse_surveys: 'Pulse survey',
  wellbeing: 'Social Wellbeing', event_self_check_in: 'Absen mandiri', certificates: 'Sertifikat'
};
export const ACTION_LABELS: Record<ActivityEntry['action'], string> = { insert: 'Tambah', update: 'Ubah', delete: 'Hapus', generate: 'Buat kartu' };
const FIELD_LABELS: Record<string, string> = {
  title: 'judul', name: 'nama', is_active: 'nyala/mati', token: 'kode QR', status: 'status', description: 'deskripsi', sort_order: 'urutan', is_open: 'buka/tutup',
  photos: 'foto', fields: 'pertanyaan', admin_notes: 'catatan', message: 'pesan', image: 'foto', role: 'peran', value: 'nilai',
  revoked_at: 'waktu pencabutan', recipient_name: 'penerima', start_date: 'tanggal mulai', end_date: 'tanggal selesai', total_rab: 'RAB', deadline: 'tenggat', draw_excluded: 'pengecualian undian', draw_excluded_at: 'waktu pengecualian', admin_reply: 'tanggapan', is_public: 'publik',
  is_published: 'terbit', answer: 'jawaban', question: 'pertanyaan', likes: 'apresiasi', moderated_at: 'waktu moderasi',
  // Isian kartu Social Wellbeing
  parent_name: 'nama orang tua', parent_gender: 'orang tua', employee: 'nama pegawai', department: 'departemen', spouse: 'nama pasangan',
  baby_name: 'nama bayi', baby_gender: 'jenis kelamin bayi', position: 'jabatan', leader_name: 'nama'
};
/** Order of the card inputs in the log detail (jsonb does not keep key order). */
const CARD_INPUT_ORDER = ['position', 'leader_name', 'parent_name', 'parent_gender', 'baby_name', 'baby_gender', 'employee', 'spouse', 'department'];
export const fieldLabel = (f: string) => FIELD_LABELS[f] || f.replace(/_/g, ' ');

export interface ActivityFilter { table?: string; action?: string; actor?: string; query?: string }

export function filterActivity(list: ActivityEntry[], { table = 'all', action = 'all', actor = 'all', query = '' }: ActivityFilter): ActivityEntry[] {
  const q = query.trim().toLowerCase();
  return list.filter((e) =>
    (table === 'all' || e.table === table) &&
    (action === 'all' || e.action === action) &&
    (actor === 'all' || e.actorEmail === actor) &&
    (!q || [e.label, e.rowId, e.actorEmail, TABLE_LABELS[e.table] || e.table].some((v) => String(v).toLowerCase().includes(q))));
}

/** Calendar day in WIB (UTC+7, no DST) used to group the list. */
export function wibDayKey(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
  return d.toISOString().slice(0, 10);
}

export function groupByWibDay(list: ActivityEntry[]): { day: string; items: ActivityEntry[] }[] {
  const groups: { day: string; items: ActivityEntry[] }[] = [];
  for (const e of list) {
    const day = wibDayKey(e.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(e); else groups.push({ day, items: [e] });
  }
  return groups;
}

/** Time ranges offered by the log (days; 0 = all time). */
export const ACTIVITY_RANGES = [
  { days: 1, label: '24 jam terakhir' }, { days: 7, label: '7 hari terakhir' }, { days: 30, label: '30 hari terakhir' },
  { days: 90, label: '90 hari terakhir' }, { days: 0, label: 'Semua waktu' }
] as const;

/** ISO start of a range, or null for all time. */
export function rangeStart(days: number, now = Date.now()): string | null {
  return days > 0 ? new Date(now - days * 86_400_000).toISOString() : null;
}

/** Columns that only add noise to a change summary. */
const HIDDEN_COLUMNS = new Set(['updated_at', 'created_at']);

/** A logged value as short readable text. */
export function formatLogValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (Array.isArray(value) && value.length === 0) return '—';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return text.length > 220 ? `${text.slice(0, 217)}…` : text;
}

export interface DetailRow { column: string; before?: unknown; after?: unknown }

/** Rows of the before/after table: changed columns for an update, filled columns for an insert/delete. */
export function detailRows(entry: Pick<ActivityEntry, 'action' | 'changedFields'>, detail: { oldData: Record<string, unknown> | null; newData: Record<string, unknown> | null }): DetailRow[] {
  if (entry.action === 'update') {
    return entry.changedFields.map((column) => ({ column, before: detail.oldData?.[column], after: detail.newData?.[column] }));
  }
  const isNew = entry.action === 'insert' || entry.action === 'generate';
  const source = (isNew ? detail.newData : detail.oldData) || {};
  const rows = Object.entries(source)
    .filter(([c, v]) => !HIDDEN_COLUMNS.has(c) && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
    .map(([column, value]) => (isNew ? { column, after: value } : { column, before: value }));
  if (entry.action === 'generate') {
    const rank = (c: string) => { const i = CARD_INPUT_ORDER.indexOf(c); return i < 0 ? CARD_INPUT_ORDER.length : i; };
    rows.sort((a, b) => rank(a.column) - rank(b.column));
  }
  return rows;
}
