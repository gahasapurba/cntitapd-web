import { describe, expect, it } from 'vitest';
import { candidateHasWon, drawStatus, filterCandidates, isRejected, submissionIdsOf } from './drawPool';

const won = new Set(['sub-1', 'budi', '0812']);
const list = [
  { id: 'sub-1', submissionId: 'sub-1', name: 'Ani', identifier: 'ani@x', department: 'Core Banking' },
  { id: 'sub-2', submissionId: 'sub-2', name: 'Budi', identifier: '-', department: 'Data' },
  { id: 'sub-3', submissionId: 'sub-3', name: 'Citra', identifier: '0812', department: 'Data' },
  { id: 'sub-4', submissionId: 'sub-4', submissionIds: ['sub-4', 'sub-9'], name: 'Dodi', identifier: 'dodi@x', department: 'IT PM 1', excluded: true },
  { id: 'sub-5', submissionId: 'sub-5', name: 'Eka', identifier: 'eka@x', department: 'IT PM 2' }
];

describe('drawPool', () => {
  it('matches winners by id, name or identifier', () => {
    expect(list.map((c) => candidateHasWon(c, won))).toEqual([true, true, true, false, false]);
  });
  it('excluded candidates leave the pool; winners stay "won" even if excluded', () => {
    expect(list.map((c) => drawStatus(c, won))).toEqual(['won', 'won', 'won', 'excluded', 'eligible']);
    expect(drawStatus({ ...list[0], excluded: true }, won)).toBe('won');
  });
  it('present-only leaves out people who are not checked in, after "won" and "excluded"', () => {
    const none = new Set<string>();
    expect(drawStatus({ id: 'a' }, none)).toBe('eligible');
    expect(drawStatus({ id: 'a' }, none, true)).toBe('absent');
    expect(drawStatus({ id: 'a', present: true }, none, true)).toBe('eligible');
    expect(drawStatus({ id: 'a', excluded: true }, none, true)).toBe('excluded');
    expect(drawStatus({ id: 'a' }, new Set(['a']), true)).toBe('won');
  });
  it('knows rejected registrations', () => {
    expect(['Rejected', 'Ditolak', 'Submitted', undefined].map(isRejected)).toEqual([true, true, false, false]);
  });
  const by = (c: (typeof list)[number]) => drawStatus(c, won);
  it('filters by status and searches name, identifier, department and the displayed value', () => {
    expect(filterCandidates(list, by, { status: 'eligible' }).map((c) => c.id)).toEqual(['sub-5']);
    expect(filterCandidates(list, by, { status: 'excluded' }).map((c) => c.id)).toEqual(['sub-4']);
    expect(filterCandidates(list, by, { query: ' data ' }).map((c) => c.id)).toEqual(['sub-2', 'sub-3']);
    expect(filterCandidates(list, by, { query: 'tiket-7', display: (c) => (c.id === 'sub-5' ? 'TIKET-7' : '') }).map((c) => c.id)).toEqual(['sub-5']);
  });
  it('collects every submission behind the candidates, once', () => {
    expect(submissionIdsOf([list[3], list[4], list[4]])).toEqual(['sub-4', 'sub-9', 'sub-5']);
  });
});
