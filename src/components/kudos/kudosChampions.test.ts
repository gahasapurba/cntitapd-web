import { describe, expect, it } from 'vitest';
import { allTimeChampions, monthKeyWib, monthLabel, monthlyChampions } from './kudosChampions';

const k = (recipient: string, createdAt: string, category = 'Akrab', likes = 1) => ({ recipient, createdAt, category, likes });

describe('monthKeyWib', () => {
  it('uses WIB, so 30 Nov 18:00 UTC is already December', () => {
    expect(monthKeyWib('2026-11-30T18:00:00Z')).toBe('2026-12');
    expect(monthKeyWib('2026-11-30T16:59:00Z')).toBe('2026-11');
  });
  it('labels months in Indonesian', () => {
    expect(monthLabel('2026-12')).toBe('Desember 2026');
  });
});

describe('monthlyChampions', () => {
  const now = new Date('2026-12-15T05:00:00Z');
  const list = [
    k('Ani', '2026-12-01T02:00:00Z', 'Kompak'), k('Budi', '2026-12-02T02:00:00Z', 'Melesat', 9), k('Ani', '2026-12-03T02:00:00Z', 'Kompak'),
    k('Citra', '2026-11-10T02:00:00Z'), k('Dodi', '2026-10-10T02:00:00Z'), k(' ', '2026-12-04T02:00:00Z')
  ];
  it('picks the recipient with most kudos this month (likes only break ties)', () => {
    const m = monthlyChampions(list, now);
    expect(m.current).toMatchObject({ key: '2026-12', label: 'Desember 2026', total: 4 });
    expect(m.current.champion).toMatchObject({ name: 'Ani', count: 2, topCategory: 'Kompak' });
  });
  it('lists previous months newest first', () => {
    expect(monthlyChampions(list, now).history.map((h) => [h.label, h.champion.name])).toEqual([['November 2026', 'Citra'], ['Oktober 2026', 'Dodi']]);
  });
  it('has no champion in a month without kudos', () => {
    expect(monthlyChampions(list, new Date('2027-01-05T00:00:00Z')).current.champion).toBeNull();
  });
});

describe('allTimeChampions', () => {
  it('ranks by appreciation and reports the most frequent value', () => {
    const list = [k('Ani', '2026-12-01T00:00:00Z', 'Melesat'), k('Ani', '2026-12-02T00:00:00Z', 'Kompak'), k('Ani', '2026-12-03T00:00:00Z', 'Kompak'), k('Budi', '2026-12-01T00:00:00Z', 'Akrab', 10)];
    const top = allTimeChampions(list);
    expect(top[0].name).toBe('Budi');
    expect(top[1]).toMatchObject({ name: 'Ani', count: 3, topCategory: 'Kompak' });
  });
});
