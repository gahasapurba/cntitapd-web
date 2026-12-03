/**
 * What each WhatsApp share sends: caption + image builder per item type
 * (gallery album → cover photo, event → agenda poster with QR, form → QR poster).
 */
import type { AppItem } from '../lib/supabase';
import { formatDeadlineWib, formatWibDateTime, formatWibEventRange, getDeadlineStatus } from './dateUtils';
import { galleryThumbUrl } from './galleryThumb';
import { generateFormQrPoster } from './qrPosterGenerator';
import { blobToFile, fetchImageFile, safeFileName, waText, type WaShareOptions } from './shareWa';
import { getEventDirectUrl, getFormDirectUrl, getGalleryShareUrl, getPublicBaseUrl } from './urlUtils';

/** Same-origin /storage-proxy so the cover can be fetched as a file without CORS trouble. */
function proxied(url: string): string {
  return url.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\//, '/storage-proxy/');
}

export function galleryShare(gal: AppItem): WaShareOptions {
  const cover = Array.isArray(gal.photos) ? gal.photos.find((p: unknown) => typeof p === 'string' && p) : null;
  return {
    key: `gallery:${gal.id}:${cover || ''}`,
    text: waText.gallery({
      title: gal.title,
      dateText: formatWibDateTime(gal.date) || '',
      divText: gal.divisionName || gal.division || 'CNT IT APD',
      url: getGalleryShareUrl(gal.id)
    }),
    getImage: cover ? () => fetchImageFile(proxied(String(galleryThumbUrl(cover))), gal.title) : undefined
  };
}

export function eventShare(evt: AppItem): WaShareOptions {
  const url = getEventDirectUrl(evt.id);
  const dateText = formatWibEventRange(evt.startDate, evt.endDate, evt.date);
  const location = evt.location || 'Plaza Mandiri';
  return {
    key: `event:${evt.id}:${evt.updatedAt || ''}`,
    text: waText.event({ title: evt.title, dateText, location, url }),
    getImage: async () => {
      const poster = await generateFormQrPoster({
        title: evt.title,
        subtitle: [dateText, location].filter(Boolean).join(' • '),
        category: evt.kategori || 'AGENDA KEGIATAN',
        formUrl: url,
        baseUrl: getPublicBaseUrl(),
        instruction: 'Untuk membuka detail acara dan konfirmasi kehadiran (RSVP)',
        filePrefix: 'agenda'
      });
      return blobToFile(poster.blob, poster.fileName);
    }
  };
}

export function formShare(form: AppItem, connectedEvent?: AppItem | null): WaShareOptions {
  const url = getFormDirectUrl(form.id);
  const dl = getDeadlineStatus(form.deadline);
  const deadlineText = !form.deadline ? 'Tanpa batas waktu' : dl.isExpired ? 'Pendaftaran ditutup' : (dl.formatted || formatDeadlineWib(form.deadline));
  return {
    key: `form:${form.id}:${form.updatedAt || ''}`,
    text: waText.form({ title: form.title, deadlineText, url }),
    getImage: async () => {
      // No description on the poster either: the default "scan the QR" line is used instead
      const poster = await generateFormQrPoster({
        title: form.title,
        category: form.category,
        deadline: form.deadline,
        event: connectedEvent || undefined,
        formUrl: url,
        baseUrl: getPublicBaseUrl()
      });
      return blobToFile(poster.blob, `${safeFileName(form.title)}.png`);
    }
  };
}
