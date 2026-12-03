/**
 * Share to WhatsApp with an image attached.
 *
 * WhatsApp's wa.me link can only carry text, so on phones/tablets we use the Web Share API with a file:
 * the share sheet sends the picture plus a short caption (title, date, link; no description).
 * On desktop, or when the browser can't share files, we fall back to wa.me with the same caption;
 * WhatsApp then shows the link preview image from the og-preview edge function.
 *
 * Browsers only allow navigator.share right after a tap, so images are prepared ahead
 * (`prepareWaShareImage` on pointerdown/focus) and cached; slow preparation is cut off by a timeout.
 */

export interface WaShareOptions {
  /** Stable key for the image cache, e.g. `gallery:<id>`. */
  key: string;
  /** Caption sent with the image (and the whole message on the wa.me fallback). */
  text: string;
  /** Builds the image to attach; return null when there is none. */
  getImage?: () => Promise<File | null>;
}

const IMAGE_TIMEOUT_MS = 4000;
const cache = new Map<string, Promise<File | null>>();

export function buildWaUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Touch-first devices (phones/tablets), where the system share sheet lists WhatsApp. */
export function prefersShareSheet(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}

/** Start building (and cache) the image so the tap that follows can share without waiting. */
export function prepareWaShareImage({ key, getImage }: Pick<WaShareOptions, 'key' | 'getImage'>): Promise<File | null> {
  if (!getImage || !prefersShareSheet()) return Promise.resolve(null);
  let p = cache.get(key);
  if (!p) {
    p = getImage().catch(() => null);
    cache.set(key, p);
    p.then((f) => { if (!f) cache.delete(key); });
  }
  return p;
}

function openWa(text: string) {
  window.open(buildWaUrl(text), '_blank', 'noopener,noreferrer');
}

/**
 * Returns how the message went out: 'sheet' (share sheet with image), 'cancelled' (user closed the sheet)
 * or 'link' (wa.me text fallback).
 */
export async function shareToWhatsApp(opts: WaShareOptions): Promise<'sheet' | 'cancelled' | 'link'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (!opts.getImage || !prefersShareSheet() || !nav?.share || !nav.canShare) {
    openWa(opts.text);
    return 'link';
  }
  const file = await withTimeout(prepareWaShareImage(opts), IMAGE_TIMEOUT_MS);
  if (!file || !nav.canShare({ files: [file] })) {
    openWa(opts.text);
    return 'link';
  }
  try {
    await nav.share({ files: [file], text: opts.text });
    return 'sheet';
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'cancelled';
    // NotAllowedError (tap expired while the image loaded) or anything else: send the text instead.
    // The image stays cached, so the next tap shares it immediately.
    openWa(opts.text);
    return 'link';
  }
}

/** Fetch an image URL (e.g. a gallery cover) into a File for sharing. */
export async function fetchImageFile(url: string, baseName: string): Promise<File | null> {
  if (!url) return null;
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) return null;
  const blob = await res.blob();
  if (!blob.type.startsWith('image/')) return null;
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], `${safeFileName(baseName)}.${ext}`, { type: blob.type });
}

export function safeFileName(s: string): string {
  return String(s || 'cnt').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'cnt';
}

export function blobToFile(blob: Blob | null, name: string): File | null {
  return blob ? new File([blob], name, { type: blob.type || 'image/png' }) : null;
}

/** Caption builders: title, when, and the link. Descriptions are left out on purpose. */
export const waText = {
  gallery: (g: { title: string; dateText?: string; divText?: string; url: string }) =>
    `📸 *Dokumentasi Kegiatan CNT IT APD*\n*${g.title}*\n${g.dateText ? `📅 ${g.dateText}${g.divText ? ` • ${g.divText}` : ''}\n` : ''}\nLihat foto selengkapnya:\n${g.url}`,
  event: (e: { title: string; dateText?: string; location?: string; url: string }) =>
    `🎉 *Agenda Kegiatan CNT IT APD*\n*${e.title}*\n${[e.dateText && `📅 ${e.dateText}`, e.location && `📍 ${e.location}`].filter(Boolean).join(' • ')}\n\nKonfirmasi kehadiran (RSVP):\n${e.url}`,
  form: (f: { title: string; deadlineText: string; url: string }) =>
    `📋 *Formulir Registrasi CNT IT APD*\n*${f.title}*\n⏳ Batas pengisian: ${f.deadlineText}\n\nIsi formulir di:\n${f.url}`
};
