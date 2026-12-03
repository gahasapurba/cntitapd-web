import { describe, expect, it } from 'vitest';
import { isMediaShared } from './mediaRefs';

const P = 'gallery/abc_IMG_1__t.jpg';
const URL = `https://x.supabase.co/storage/v1/object/public/cnt-media/${P}`;

describe('isMediaShared', () => {
  it('ignores the row being changed', () => {
    expect(isMediaShared(P, { galleries: [{ id: 'g1', photos: [URL] }] }, { table: 'galleries', id: 'g1' })).toBe(false);
  });
  it('finds another album using the same photo', () => {
    const sets = { galleries: [{ id: 'g1', photos: [URL] }, { id: 'g2', photos: ['x', URL] }] };
    expect(isMediaShared(P, sets, { table: 'galleries', id: 'g2' })).toBe(true);
  });
  it('finds the photo reused in another table (member, asset preview)', () => {
    expect(isMediaShared(P, { galleries: [{ id: 'g1', photos: [URL] }], members: [{ id: 'm1', image: URL }] }, { table: 'galleries', id: 'g1' })).toBe(true);
    expect(isMediaShared(P, { brandAssets: [{ id: 'a1', previewUrl: URL }], galleries: [] }, { table: 'galleries', id: 'gX' })).toBe(true);
  });
  it('same id in a different table is not the skipped row', () => {
    expect(isMediaShared(P, { members: [{ id: 'g1', image: URL }] }, { table: 'galleries', id: 'g1' })).toBe(true);
  });
  it('no path or no data: not shared', () => {
    expect(isMediaShared(null, { galleries: [{ id: 'g1', photos: [URL] }] }, { table: 'galleries', id: 'g9' })).toBe(false);
    expect(isMediaShared(P, { galleries: null, members: undefined }, { table: 'galleries', id: 'g1' })).toBe(false);
  });
});
