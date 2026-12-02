import { describe, expect, it } from 'vitest';
import { fieldLabel, filterActivity, groupByWibDay, wibDayKey } from './activityLog';
import type { ActivityEntry } from '../../lib/supabase';

const e = (id: number, createdAt: string, extra: Partial<ActivityEntry> = {}): ActivityEntry =>
  ({ id, createdAt, actorEmail: 'a@x.id', action: 'update', table: 'events', rowId: `r${id}`, label: `Acara ${id}`, changedFields: [], ...extra });
const list = [
  e(4, '2026-12-03T01:00:00Z', { action: 'delete', table: 'kudos', label: 'Kudos untuk Ani' }),
  e(3, '2026-12-02T17:30:00Z', { actorEmail: 'b@x.id' }),
  e(2, '2026-12-02T16:59:00Z', { table: 'members', label: 'Budi' }),
  e(1, '2026-12-01T10:00:00Z', { action: 'insert' })
];

describe('activity log helpers', () => {
  it('groups by WIB calendar day (17:00 UTC is midnight WIB)', () => {
    expect(wibDayKey('2026-12-02T16:59:00Z')).toBe('2026-12-02');
    expect(wibDayKey('2026-12-02T17:00:00Z')).toBe('2026-12-03');
    expect(groupByWibDay(list).map((g) => [g.day, g.items.map((i) => i.id)])).toEqual([['2026-12-03', [4, 3]], ['2026-12-02', [2]], ['2026-12-01', [1]]]);
  });
  it('filters by table, action, actor and text (incl. the Indonesian table name)', () => {
    expect(filterActivity(list, { table: 'kudos' }).map((x) => x.id)).toEqual([4]);
    expect(filterActivity(list, { action: 'insert' }).map((x) => x.id)).toEqual([1]);
    expect(filterActivity(list, { actor: 'b@x.id' }).map((x) => x.id)).toEqual([3]);
    expect(filterActivity(list, { query: 'pengurus' }).map((x) => x.id)).toEqual([2]);
    expect(filterActivity(list, { query: 'ani' }).map((x) => x.id)).toEqual([4]);
  });
  it('names fields in Indonesian, falling back to spaced column names', () => {
    expect([fieldLabel('title'), fieldLabel('draw_excluded'), fieldLabel('hero_headline')]).toEqual(['judul', 'pengecualian undian', 'hero headline']);
  });
});
