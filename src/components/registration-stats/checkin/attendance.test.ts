import { describe, expect, it } from 'vitest';
import { attendanceCsv, attendanceSummary, buildAttendees, filterAttendees } from './attendance';

const subs = [
  { id: 'sub-1', status: 'Pending', checkedInAt: null, n: 'Budi' },
  { id: 'sub-2', status: 'Ditolak', checkedInAt: null, n: 'Ani' },
  { id: 'sub-3', status: 'Approved', checkedInAt: '2026-12-03T02:00:00Z', n: 'Citra' }
];
const nameOf = (s: { id: string }) => subs.find((x) => x.id === s.id)!.n;

describe('check-in attendance', () => {
  it('uses form registrations without rejected ones, else RSVPs; applies session overrides', () => {
    const a = buildAttendees(true, subs, [{ id: 'rsvp-1', attendeeName: 'X' }], nameOf, { 'sub-1': '2026-12-03T03:00:00Z', 'sub-3': null });
    expect(a.map((x) => [x.id, x.checkedInAt])).toEqual([['sub-1', '2026-12-03T03:00:00Z'], ['sub-3', null]]);
    const r = buildAttendees(false, subs, [{ id: 'rsvp-1', attendeeName: '' }], nameOf);
    expect(r).toEqual([{ id: 'rsvp-1', name: 'Peserta', checkedInAt: null }]);
  });

  it('filters by presence and query, newest check-in first', () => {
    const list = [
      { id: 'sub-a', name: 'Zaki', checkedInAt: null },
      { id: 'sub-b', name: 'Budi', checkedInAt: '2026-12-03T01:00:00Z' },
      { id: 'sub-c', name: 'Ayu', checkedInAt: '2026-12-03T02:00:00Z' },
      { id: 'sub-d', name: 'Andi', checkedInAt: null }
    ];
    expect(filterAttendees(list, '', 'all').map((x) => x.name)).toEqual(['Ayu', 'Budi', 'Andi', 'Zaki']);
    expect(filterAttendees(list, '', 'absent').map((x) => x.name)).toEqual(['Andi', 'Zaki']);
    expect(filterAttendees(list, 'SUB-B', 'present').map((x) => x.name)).toEqual(['Budi']);
    expect(attendanceSummary(list)).toEqual({ total: 4, present: 2, absent: 2, percent: 50 });
    expect(attendanceSummary([])).toEqual({ total: 0, present: 0, absent: 0, percent: 0 });
  });

  it('builds an escaped CSV with a BOM', () => {
    const csv = attendanceCsv([{ id: 'sub-1', name: 'Budi "B"', checkedInAt: 'T' }, { id: 'sub-2', name: 'Ani', checkedInAt: null }], () => '09:00 WIB');
    expect(csv.startsWith('﻿"ID Pendaftaran"')).toBe(true);
    expect(csv).toContain('"sub-1","Budi ""B""","Hadir","09:00 WIB"');
    expect(csv).toContain('"sub-2","Ani","Belum hadir",""');
  });
});
