import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWaUrl, shareToWhatsApp, waText } from './shareWa';

describe('waText', () => {
  it('gallery caption has title, date and link but no description', () => {
    const t = waText.gallery({ title: 'Town Hall', dateText: '3 Des 2026', divText: 'Divisi A', url: 'https://x/?gallery=1#galeri' });
    expect(t).toContain('*Town Hall*');
    expect(t).toContain('📅 3 Des 2026 • Divisi A');
    expect(t.trim().endsWith('https://x/?gallery=1#galeri')).toBe(true);
    expect(t).not.toContain('"');
  });
  it('event caption skips missing parts', () => {
    const t = waText.event({ title: 'Fun Run', dateText: '', location: 'Plaza Mandiri', url: 'u' });
    expect(t).toContain('📍 Plaza Mandiri');
    expect(t).not.toContain('📅');
  });
  it('form caption shows the deadline', () => {
    expect(waText.form({ title: 'Panitia', deadlineText: 'Ditutup', url: 'u' })).toContain('Batas pengisian: Ditutup');
  });
  it('wa.me URL encodes the text', () => {
    expect(buildWaUrl('a b&c')).toBe('https://wa.me/?text=a%20b%26c');
  });
});

describe('shareToWhatsApp', () => {
  const open = vi.fn();
  const file = { name: 'x.jpg' } as unknown as File;
  const setEnv = (coarse: boolean, nav: Record<string, unknown>) => {
    vi.stubGlobal('window', { open, matchMedia: () => ({ matches: coarse }) });
    vi.stubGlobal('navigator', { userAgent: 'test', ...nav });
  };
  beforeEach(() => open.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it('desktop: opens wa.me and never builds the image', async () => {
    const getImage = vi.fn();
    setEnv(false, { share: vi.fn(), canShare: () => true });
    expect(await shareToWhatsApp({ key: 'd', text: 'hi', getImage })).toBe('link');
    expect(getImage).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith('https://wa.me/?text=hi', '_blank', 'noopener,noreferrer');
  });

  it('phone: shares the image with the caption', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setEnv(true, { share, canShare: () => true });
    expect(await shareToWhatsApp({ key: 'p1', text: 'hi', getImage: async () => file })).toBe('sheet');
    expect(share).toHaveBeenCalledWith({ files: [file], text: 'hi' });
    expect(open).not.toHaveBeenCalled();
  });

  it('phone: cancelling the sheet does nothing', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    setEnv(true, { share, canShare: () => true });
    expect(await shareToWhatsApp({ key: 'p2', text: 'hi', getImage: async () => file })).toBe('cancelled');
    expect(open).not.toHaveBeenCalled();
  });

  it('phone: falls back to wa.me when sharing is refused or there is no image', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    setEnv(true, { share, canShare: () => true });
    expect(await shareToWhatsApp({ key: 'p3', text: 'hi', getImage: async () => file })).toBe('link');
    expect(await shareToWhatsApp({ key: 'p4', text: 'hi', getImage: async () => null })).toBe('link');
    expect(await shareToWhatsApp({ key: 'p5', text: 'hi', getImage: async () => { throw new Error('404'); } })).toBe('link');
    expect(open).toHaveBeenCalledTimes(3);
  });
});
