import { describe, expect, it } from 'vitest';
import { safeImageSrc, storageDownloadUrl } from './urlUtils';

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

describe('safeImageSrc', () => {
  it('keeps web, blob, image data and same-site URLs', () => {
    for (const u of ['https://x.supabase.co/a.jpg', 'http://a.b/c.png', 'blob:https://a/1', 'data:image/png;base64,AA', '/assets/logo.png']) expect(safeImageSrc(u)).toBe(u);
  });
  it('drops scripts, html data and protocol-relative URLs', () => {
    for (const u of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<b>x</b>', '//evil.example/x.png', 'vbscript:x', '', null]) expect(safeImageSrc(u)).toBe('');
  });
});
