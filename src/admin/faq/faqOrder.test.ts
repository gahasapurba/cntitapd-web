import { describe, expect, it } from 'vitest';
import { moveFaq, orderFaqs } from './faqOrder';

const f = (id: string, sortOrder: number, createdAt = '2026-01-01', category = 'Umum') => ({ id, sortOrder, createdAt, category });

describe('FAQ order', () => {
  it('orders by sort_order then creation time', () => {
    expect(orderFaqs([f('b', 2), f('a', 1), f('c', 1, '2026-02-01')]).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });
  it('swaps with the neighbour in the visible list and renumbers only what changed', () => {
    const all = [f('a', 10), f('b', 20), f('c', 30)];
    expect(moveFaq(all, all, all[2], -1)).toEqual([{ ...all[2], sortOrder: 20 }, { ...all[1], sortOrder: 30 }]);
    expect(moveFaq(all, all, all[0], -1)).toEqual([]);
  });
  it('moves past hidden items when the list is filtered', () => {
    const all = [f('a', 10, '', 'X'), f('b', 20, '', 'Y'), f('c', 30, '', 'X')];
    const visible = all.filter((x) => x.category === 'X');
    const changed = moveFaq(all, visible, all[2], -1);
    expect(orderFaqs(all.map((x) => changed.find((c) => c.id === x.id) || x)).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('normalises legacy equal sort orders', () => {
    const all = [f('a', 0, '2026-01-01'), f('b', 0, '2026-01-02')];
    expect(moveFaq(all, all, all[1], -1).map((x) => [x.id, x.sortOrder])).toEqual([['b', 10], ['a', 20]]);
  });
});
