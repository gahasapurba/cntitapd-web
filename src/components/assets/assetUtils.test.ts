import { describe, expect, it } from 'vitest';
import { getAssetDownloadUrl, getAssetFilename, getAssetPreview, needsDarkPreview } from './assetUtils';

const STORAGE = 'https://xarcxbfgeoetyhpqsick.supabase.co/storage/v1/object/public/cnt-media/assets/logo%20navy.png';

describe('asset helpers', () => {
  it('routes Supabase storage through the same-origin proxy', () => {
    expect(getAssetDownloadUrl({ fileUrl: STORAGE })).toBe('/storage-proxy/object/public/cnt-media/assets/logo%20navy.png');
    expect(getAssetDownloadUrl({ fileUrl: 'https://drive.google.com/x' })).toBe('https://drive.google.com/x');
    expect(getAssetDownloadUrl({ previewUrl: '/assets/a.png' })).toBe('/assets/a.png');
    expect(getAssetDownloadUrl({})).toBe('');
  });

  it('names the download after the file, or after the title and type', () => {
    expect(getAssetFilename({ fileUrl: STORAGE })).toBe('logo navy.png');
    expect(getAssetFilename({ title: 'Paket Logo (2026)!', fileType: 'ZIP / PNG', fileUrl: 'https://example.com/download' })).toBe('Paket_Logo_2026.zippng');
    expect(getAssetFilename({ title: 'Template' })).toBe('Template.file');
  });

  it('previews images only', () => {
    expect(getAssetPreview({ previewUrl: 'https://x/p.webp', fileUrl: 'https://x/f.zip' })).toBe('https://x/p.webp');
    expect(getAssetPreview({ fileUrl: 'https://x/f.png' })).toBe('https://x/f.png');
    expect(getAssetPreview({ fileUrl: 'https://x/f.zip' })).toBe('');
    expect(getAssetPreview({ previewUrl: 'https://x/page', fileUrl: 'https://x/f.png' })).toBe('');
  });

  it('puts white logos on a dark preview', () => {
    expect(needsDarkPreview({ title: 'Logo White Transparent' })).toBe(true);
    expect(needsDarkPreview({ title: 'Logo Navy', badge: 'Dark mode' })).toBe(true);
    expect(needsDarkPreview({ title: 'Logo Navy' })).toBe(false);
  });
});
