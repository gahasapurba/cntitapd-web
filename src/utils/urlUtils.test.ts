import { describe, expect, it } from 'vitest';
import { storageDownloadUrl } from './urlUtils';

const S = 'https://x.supabase.co/storage/v1/object/public/cnt-media/submissions/123_lampiran.pdf';

describe('storageDownloadUrl', () => {
  it('adds ?download=<original name> to public storage links', () => {
    expect(storageDownloadUrl(S, 'CV Budi (final).pdf')).toBe(`${S}?download=CV%20Budi%20(final).pdf`);
  });
  it('appends with & when the link already has a query', () => {
    expect(storageDownloadUrl(`${S}?v=2`, 'a.pdf')).toBe(`${S}?v=2&download=a.pdf`);
  });
  it('keeps other links and an existing download parameter as they are', () => {
    expect(storageDownloadUrl('data:application/pdf;base64,AAA', 'a.pdf')).toBe('data:application/pdf;base64,AAA');
    expect(storageDownloadUrl('https://example.com/a.pdf', 'a.pdf')).toBe('https://example.com/a.pdf');
    expect(storageDownloadUrl(`${S}?download=x.pdf`, 'a.pdf')).toBe(`${S}?download=x.pdf`);
    expect(storageDownloadUrl(null, 'a.pdf')).toBe('');
  });
  it('no name: storage still forces a download', () => {
    expect(storageDownloadUrl(S)).toBe(`${S}?download=`);
  });
});
