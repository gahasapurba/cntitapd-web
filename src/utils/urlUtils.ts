/**
 * Utility to get the public base URL for sharing (Salin Link, WhatsApp, QR Poster).
 * If running on localhost or a local development environment, it automatically
 * resolves to the official production URL (https://cntitapd.netlify.app)
 * so that shared links and printed QR codes can be opened by anyone.
 */
export function getPublicBaseUrl(): string {
  if (typeof window === 'undefined') return 'https://cntitapd.netlify.app';
  const hostname = window.location.hostname;
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.local')
  ) {
    return 'https://cntitapd.netlify.app';
  }
  return window.location.origin;
}

/**
 * URL safe to use as an <img> src: https/http, blob:, data:image/…, or a same-site path.
 * Anything else (javascript:, data:text/html, odd schemes) returns '' so it is never rendered.
 */
export function safeImageSrc(url: unknown): string {
  const u = typeof url === 'string' ? url.trim() : '';
  if (!u) return '';
  if (/^(https?:|blob:)/i.test(u) || /^data:image\/(png|jpe?g|gif|webp|avif);/i.test(u)) return u;
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  return '';
}

/** Direct links used by "Salin tautan", WhatsApp shares and QR posters. */
export const getEventDirectUrl = (id: unknown): string => `${getPublicBaseUrl()}/?event=${encodeURIComponent(String(id))}#event`;
export const getFormDirectUrl = (id: unknown): string => `${getPublicBaseUrl()}/?form=${encodeURIComponent(String(id))}#form`;
export const getGalleryShareUrl = (id: unknown): string => `${getPublicBaseUrl()}/?gallery=${encodeURIComponent(String(id))}#galeri`;

/**
 * Link that downloads a Supabase Storage file under its original name. Browsers ignore the
 * `download` attribute for cross-origin links, so a public storage URL would only open in a new tab
 * (and save as "<random>_name"); Storage's `?download=<name>` answers with Content-Disposition:
 * attachment instead. Other URLs (data:, same-origin, external) are returned unchanged.
 */
export function storageDownloadUrl(url: string | null | undefined, fileName?: string | null): string {
  if (!url) return '';
  if (!/\/storage\/v1\/object\/public\//.test(url) || /[?&]download=/.test(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}download=${encodeURIComponent(fileName || '')}`;
}
