import { describe, expect, it } from 'vitest';
import { galleryThumbUrl, storagePathsWithThumb } from './galleryThumb';

const BASE = 'https://x.supabase.co/storage/v1/object/public/cnt-media';

describe('galleryThumbUrl', () => {
  it('maps marked gallery photos to their thumbnail', () => {
    expect(galleryThumbUrl(`${BASE}/gallery/abc_Townhall__t.jpg`)).toBe(`${BASE}/gallery/thumbs/abc_Townhall__t.jpg`);
  });
  it('keeps a query string', () => {
    expect(galleryThumbUrl(`${BASE}/gallery/abc__t.jpg?v=2`)).toBe(`${BASE}/gallery/thumbs/abc__t.jpg?v=2`);
  });
  it('leaves older photos, other folders, thumbnails and empty values alone', () => {
    for (const u of [`${BASE}/gallery/1793_IMG_0001.jpg`, `${BASE}/members/a__t.jpg`, `${BASE}/gallery/thumbs/a__t.jpg`, 'https://drive.example/x.jpg', '', null, undefined]) {
      expect(galleryThumbUrl(u as string)).toBe(u);
    }
  });
});

describe('storagePathsWithThumb', () => {
  it('adds the thumbnail for marked photos only', () => {
    expect(storagePathsWithThumb('gallery/a__t.jpg')).toEqual(['gallery/a__t.jpg', 'gallery/thumbs/a__t.jpg']);
    expect(storagePathsWithThumb('gallery/old.jpg')).toEqual(['gallery/old.jpg']);
    expect(storagePathsWithThumb('members/a__t.jpg')).toEqual(['members/a__t.jpg']);
  });
});
