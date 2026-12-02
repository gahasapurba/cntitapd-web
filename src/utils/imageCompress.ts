/**
 * Browser-side image downscaling before upload. Gallery originals used to be 3–6 MB phone photos;
 * a 2048 px JPEG at quality 0.82 is usually 300–700 KB and looks the same on screen.
 */

/** Formats worth re-encoding. GIF (animation), SVG (vector) and anything else are uploaded as-is. */
const COMPRESSIBLE = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif'];

export interface CompressOptions {
  /** Longest side in pixels after scaling (never upscales). */
  maxSide: number;
  /** JPEG quality, 0–1. */
  quality?: number;
}

export function isCompressibleImage(file: File | Blob | null | undefined): boolean {
  return Boolean(file && COMPRESSIBLE.includes((file.type || '').toLowerCase()));
}

async function decode(file: Blob): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    // imageOrientation keeps phone photos upright (EXIF rotation).
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return { width: bmp.width, height: bmp.height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h), close: () => bmp.close() };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight, draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), close: () => URL.revokeObjectURL(url) };
}

/**
 * Returns a JPEG no larger than `maxSide` on its longest side. Falls back to the original file when
 * it cannot be decoded (e.g. HEIC on browsers without support) or when re-encoding would not help.
 */
export async function compressImage(file: File, { maxSide, quality = 0.82 }: CompressOptions): Promise<File> {
  if (!isCompressibleImage(file)) return file;
  let src;
  try {
    src = await decode(file);
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
    const w = Math.max(1, Math.round(src.width * scale));
    const h = Math.max(1, Math.round(src.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    // JPEG has no alpha: paint transparent PNG areas white instead of black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    src.draw(ctx, w, h);
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) return file;
    const unchangedSize = scale === 1 && file.type === 'image/jpeg';
    if (blob.size >= file.size && (unchangedSize || blob.size > file.size * 1.05)) return file;
    const base = (file.name || 'foto').replace(/\.[^.]+$/, '');
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } finally {
    src.close();
  }
}
