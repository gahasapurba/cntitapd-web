/**
 * Gallery photos uploaded since Fase 4 are stored as `gallery/<id>_<name>__t.jpg` (compressed, max 2048 px)
 * with a 640 px copy at `gallery/thumbs/<same name>`. The `__t` marker lets the thumbnail URL be derived
 * without a database column; older photos have no marker and keep using the original.
 */
export const THUMB_MARK = '__t';
const THUMB_RE = /\/gallery\/([^/?#]+__t\.jpg)(?=$|[?#])/;
const THUMB_PATH_RE = /^gallery\/[^/]+__t\.jpg$/;

export function galleryThumbUrl<T extends string | null | undefined>(url: T): T | string {
  if (typeof url !== 'string' || !THUMB_RE.test(url)) return url;
  return url.replace(THUMB_RE, '/gallery/thumbs/$1');
}

/** Storage paths to remove for a photo: the photo itself plus its thumbnail when it has one. */
export function storagePathsWithThumb(path: string): string[] {
  return THUMB_PATH_RE.test(path) ? [path, path.replace(/^gallery\//, 'gallery/thumbs/')] : [path];
}
