import { describe, expect, it } from 'vitest';
import { lastDays, niceAxisMax, summarizeVisits, wibToday } from './visitorStats';

const NOW = Date.parse('2026-12-08T18:00:00Z'); // 9 Dec 01:00 WIB

describe('visitor stats', () => {
  it('uses WIB dates', () => {
    expect(wibToday(NOW)).toBe('2026-12-09');
    expect(lastDays(3, NOW)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
  });
  it('rounds the axis to a nice even number', () => {
    expect(niceAxisMax(0)).toBe(2);
    expect(niceAxisMax(3)).toBe(4);
    expect(niceAxisMax(7)).toBe(10);
    expect(niceAxisMax(130)).toBe(200);
  });
  it('zero-fills days, ranks pages and finds the busiest day', () => {
    const s = summarizeVisits([
      { day: '2026-12-07', page: 'home', views: 5 }, { day: '2026-12-09', page: 'home', views: 2 },
      { day: '2026-12-09', page: 'event', views: 4 }, { day: '2026-11-01', page: 'faq', views: 9 }
    ], 3, NOW);
    expect(s.daily).toEqual([{ day: '2026-12-07', views: 5 }, { day: '2026-12-08', views: 0 }, { day: '2026-12-09', views: 6 }]);
    expect(s.total).toBe(11);
    expect(s.busiest).toEqual({ day: '2026-12-09', views: 6 });
    expect(s.pages[0]).toEqual({ page: 'faq', views: 9 });
    expect(s.max).toBe(10);
  });
});
