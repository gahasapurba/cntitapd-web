import { describe, expect, it } from 'vitest';
import { byDepartment, distribution, enpsVerdict, groupOf, isSurveyOpen, summarize } from './enps';

describe('eNPS', () => {
  it('groups scores the standard way (0-6 / 7-8 / 9-10)', () => {
    expect([0, 6, 7, 8, 9, 10].map(groupOf)).toEqual(['detractor', 'detractor', 'passive', 'passive', 'promoter', 'promoter']);
  });

  it('computes eNPS = %promoters - %detractors, rounded, and the average', () => {
    expect(summarize([10, 9, 9, 8, 7, 3, 0])).toEqual({ total: 7, promoters: 3, passives: 2, detractors: 2, enps: 14, average: 6.6 });
    expect(summarize([10, 10])).toMatchObject({ enps: 100 });
    expect(summarize([2, 5])).toMatchObject({ enps: -100 });
    expect(summarize([])).toEqual({ total: 0, promoters: 0, passives: 0, detractors: 0, enps: null, average: null });
  });

  it('counts each score 0..10', () => {
    expect(distribution([0, 10, 10, 7])).toEqual([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2]);
  });

  it('describes the value in words', () => {
    expect([null, -5, 0, 20, 50].map(enpsVerdict)).toEqual(['Belum ada jawaban', 'Perlu perhatian', 'Cukup', 'Baik', 'Sangat baik']);
  });

  it('hides departments with fewer than 5 answers and keeps unassigned answers together', () => {
    const rows = byDepartment([
      ...Array.from({ length: 5 }, () => ({ score: 10, departmentId: 'dept-a' })),
      { score: 3, departmentId: 'dept-b' },
      { score: 9, departmentId: null }, { score: 8, departmentId: null }
    ]);
    expect(rows.map((r) => [r.departmentId, r.summary.total, r.hidden])).toEqual([['dept-a', 5, false], [null, 2, true], ['dept-b', 1, true]]);
    expect(rows[0].summary.enps).toBe(100);
  });

  it('treats a survey as open only before its closing time', () => {
    const now = Date.parse('2026-12-03T00:00:00Z');
    expect(isSurveyOpen({ isOpen: true, closesAt: null }, now)).toBe(true);
    expect(isSurveyOpen({ isOpen: true, closesAt: '2026-12-02T23:59:00Z' }, now)).toBe(false);
    expect(isSurveyOpen({ isOpen: false, closesAt: '2027-01-01T00:00:00Z' }, now)).toBe(false);
  });
});
