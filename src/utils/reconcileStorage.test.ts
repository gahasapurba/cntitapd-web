import { describe, expect, it } from 'vitest';
import { reconcile, referencedPaths } from '../../scripts/reconcile-storage.cjs';

const url = (p: string) => `"https://x.supabase.co/storage/v1/object/public/cnt-media/${p}"`;

describe('reconcile-storage', () => {
  it('reads public and proxy URLs, decoding spaces', () => {
    const refs = referencedPaths([`{"photos":[${url('gallery/a%20b.jpg')}]}`, '{"image":"/storage-proxy/object/public/cnt-media/members/m.png?x=1"}']);
    expect([...refs].sort()).toEqual(['gallery/a b.jpg', 'members/m.png']);
  });
  it('a referenced __t photo also keeps its derived thumbnail', () => {
    const refs = referencedPaths([`{"photos":[${url('gallery/abc_IMG_1__t.jpg')}]}`]);
    expect([...refs].sort()).toEqual(['gallery/abc_IMG_1__t.jpg', 'gallery/thumbs/abc_IMG_1__t.jpg']);
  });
  it('orphans wait 24 hours before they can be deleted; missing files are reported', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    const objects = [
      { name: 'gallery/a b.jpg', created_at: '2026-11-01T00:00:00Z' },
      { name: 'gallery/old.jpg', created_at: '2026-12-01T00:00:00Z' },
      { name: 'submissions/new.pdf', created_at: '2026-12-03T11:00:00Z' }
    ];
    const r = reconcile(objects, new Set(['gallery/a b.jpg', 'members/gone.png']), now);
    expect(r.orphans.map((o: { name: string }) => o.name)).toEqual(['gallery/old.jpg', 'submissions/new.pdf']);
    expect(r.deletable.map((o: { name: string }) => o.name)).toEqual(['gallery/old.jpg']);
    expect(r.missing).toEqual(['members/gone.png']);
  });
});
