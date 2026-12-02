/** Pure helpers for the venue check-in view (Fase 4C-4). */

export const REJECTED_STATUSES = ['Rejected', 'Ditolak'];

export interface Attendee {
  id: string;
  name: string;
  checkedInAt: string | null;
}

export type AttendanceFilter = 'all' | 'present' | 'absent';

interface SubmissionLike { id: string; status?: string; checkedInAt?: string | null }
interface RsvpLike { id: string; attendeeName?: string; checkedInAt?: string | null }

/**
 * Who can check in: registrations through the connected form (rejected ones left out), otherwise the
 * event's direct RSVPs. `overrides` holds check-ins done in this session (null = undone) until the
 * data refreshes.
 */
export function buildAttendees(
  hasForm: boolean,
  submissions: SubmissionLike[],
  rsvps: RsvpLike[],
  nameOf: (s: SubmissionLike) => string,
  overrides: Record<string, string | null> = {}
): Attendee[] {
  const base: Attendee[] = hasForm
    ? submissions.filter((s) => !REJECTED_STATUSES.includes(String(s.status || ''))).map((s) => ({ id: s.id, name: nameOf(s) || 'Peserta', checkedInAt: s.checkedInAt || null }))
    : rsvps.map((r) => ({ id: r.id, name: r.attendeeName || 'Peserta', checkedInAt: r.checkedInAt || null }));
  return base.map((a) => (Object.prototype.hasOwnProperty.call(overrides, a.id) ? { ...a, checkedInAt: overrides[a.id] } : a));
}

/** Search (name or id) + presence filter; most recent check-ins first, then the rest by name. */
export function filterAttendees(list: Attendee[], query: string, filter: AttendanceFilter): Attendee[] {
  const q = query.trim().toLowerCase();
  return list
    .filter((a) => (filter === 'present' ? Boolean(a.checkedInAt) : filter === 'absent' ? !a.checkedInAt : true))
    .filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
    .sort((a, b) => (b.checkedInAt || '').localeCompare(a.checkedInAt || '') || a.name.localeCompare(b.name, 'id'));
}

export function attendanceSummary(list: Attendee[]) {
  const present = list.filter((a) => a.checkedInAt).length;
  return { total: list.length, present, absent: list.length - present, percent: list.length ? Math.round((present / list.length) * 100) : 0 };
}

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

/** CSV text (with BOM for Excel) of the attendance list. */
export function attendanceCsv(list: Attendee[], formatTime: (iso: string) => string): string {
  const rows = [['ID Pendaftaran', 'Nama', 'Status', 'Waktu Check-in (WIB)'],
    ...list.map((a) => [a.id, a.name, a.checkedInAt ? 'Hadir' : 'Belum hadir', a.checkedInAt ? formatTime(a.checkedInAt) : ''])];
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
}
