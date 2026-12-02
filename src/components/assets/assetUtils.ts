// Helpers moved unchanged from AssetKitSection.

type Asset = Record<string, any>;
const IMAGE_FILE = /\.(png|jpe?g|svg|webp|gif|avif)($|\?)/i;
export const FALLBACK_LOGO = '/assets/CNT_IT_APD_LOGO_SUITE/01-APD Master Brand Logo.png';

/** Same-origin download/view URL: Supabase storage goes through the /storage-proxy rewrite. */
export function getAssetDownloadUrl(item: Asset): string {
  const rawUrl = String(item.fileUrl || item.previewUrl || '').trim();
  if (!rawUrl) return '';
  if (rawUrl.includes('supabase.co/storage/v1/')) {
    return rawUrl.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\//, '/storage-proxy/');
  }
  return rawUrl;
}

/** File name offered to the browser when downloading. */
export function getAssetFilename(item: Asset): string {
  const rawUrl = String(item.fileUrl || item.previewUrl || '').trim();
  const rawFilePart = rawUrl.split('/').pop()?.split('?')[0] || '';
  if (rawFilePart && rawFilePart.includes('.')) return decodeURIComponent(rawFilePart);
  const cleanBase = String(item.title || 'asset').replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '_');
  const ext = String(item.fileType || 'file').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${cleanBase}.${ext || 'png'}`;
}

const looksLikeImage = (url: string) => IMAGE_FILE.test(url) || url.startsWith('data:image/') || (!url.startsWith('http') && url.includes('/assets/'));

/** Image to preview for an asset (explicit preview first, then the file itself), or '' for a file icon. */
export function getAssetPreview(item: Asset): string {
  if (item.previewUrl && looksLikeImage(item.previewUrl)) return item.previewUrl;
  if (!item.previewUrl && item.fileUrl && looksLikeImage(item.fileUrl)) return item.fileUrl;
  return '';
}

/** White logos need a dark preview background; everything else is shown on light so navy logos stay readable. */
export function needsDarkPreview(item: Asset): boolean {
  return String(item.title || '').toLowerCase().includes('white') || String(item.badge || '').toLowerCase().includes('dark');
}
