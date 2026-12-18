import QRCode from 'qrcode';
import type { AppItem } from '../lib/supabase';
import { ellipsize, fitFont, loadImage, wrapText } from './canvasText';
import { formatDeadlineWib } from './dateUtils';
import { POSTER_BRAND as BRAND } from './posterBrand';
import { getPublicBaseUrl } from './urlUtils';

/**
 * Printable QR poster (PNG), in the style of the e-certificate: white paper, navy frame, thin gold line
 * and a colour band. Colours are fixed, so it looks the same in the light and dark theme.
 * The same file lives in cnt-it-apd-web and bapekkris-web; logo, fonts and colours come from posterBrand.ts.
 */
export interface QrPoster {
  dataUrl: string;
  blob: Blob | null;
  fileName: string;
  filename: string;
  formUrl: string;
}

export const POSTER_WIDTH = 1200;
export const POSTER_HEIGHT = 1700;
/** Drawn at twice the layout size: about 290 dpi on A4. */
const SCALE = 2;
const PAPER = '#ffffff';
const GREEN = '#0b6b4f'; // attendance posters, so they are not mistaken for the registration poster

/** Accepts either `{ form, event, baseUrl }` or the form fields directly (`title`, `formUrl`, ...). */
export async function generateFormQrPoster(options: Record<string, any> = {}): Promise<QrPoster> {
  const form: AppItem = options.form || {
    id: options.id || options.formId || '',
    title: options.title || 'Formulir Pendaftaran',
    subtitle: options.subtitle || options.description || '',
    category: options.category || '',
    deadline: options.deadline || ''
  };
  const baseUrl = options.baseUrl || getPublicBaseUrl();
  const formUrl: string = options.formUrl || (form.id ? `${baseUrl.replace(/\/+$/, '')}/?form=${encodeURIComponent(form.id)}#form` : baseUrl);
  const attendance = options.kind === 'attendance';

  if (document.fonts?.load) {
    await Promise.all([BRAND.titleFont, BRAND.textFont].flatMap((f) => [500, 700, 800].map((w) => document.fonts.load(`${w} 40px ${f}`)))).catch(() => undefined);
  }
  const canvas = document.createElement('canvas');
  canvas.width = POSTER_WIDTH * SCALE;
  canvas.height = POSTER_HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas context');
  ctx.scale(SCALE, SCALE);
  const W = POSTER_WIDTH, H = POSTER_HEIGHT, cx = W / 2;
  const { navy, ink, muted, gold, goldInk } = BRAND;

  // Paper, frame and colour band, as on the certificate
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = navy; ctx.lineWidth = 12; ctx.strokeRect(42, 42, W - 84, H - 84);
  ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.strokeRect(72, 72, W - 144, H - 144);
  const bandW = (W - 84) / BRAND.band.length;
  BRAND.band.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(42 + i * bandW, 42, bandW + 0.5, 15); ctx.fillRect(42 + i * bandW, H - 57, bandW + 0.5, 15); });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const logo = await loadImage(BRAND.logo);
  if (logo) {
    const h = BRAND.logoHeight, w = (logo.width / logo.height) * h;
    ctx.drawImage(logo, cx - w / 2, 112, w, h);
  }

  // The content is a stack of blocks; spare height is shared between them so short and long texts both fill the page.
  const blocks: Array<{ height: number; draw: (top: number) => void }> = [];
  const label = String(form.category || 'Formulir pendaftaran').toUpperCase();
  if (attendance) {
    const size = fitFont(ctx, label, 800, 34, 20, 820, BRAND.textFont);
    const w = ctx.measureText(label).width + 72;
    const font = ctx.font;
    blocks.push({ height: 68, draw: (y) => {
      ctx.fillStyle = GREEN;
      ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, 68, 34); ctx.fill();
      ctx.fillStyle = PAPER; ctx.font = font;
      ctx.fillText(label, cx, y + 34 + size * 0.36);
    } });
  } else {
    const spaced = label.split(/\s+/).map((w) => w.split('').join(' ')).join('   ');
    const size = fitFont(ctx, spaced, 800, 28, 16, 940, BRAND.textFont);
    const font = ctx.font;
    blocks.push({ height: size, draw: (y) => { ctx.fillStyle = goldInk; ctx.font = font; ctx.fillText(spaced, cx, y + size * 0.9); } });
  }

  const title = String(form.title || 'Formulir Pendaftaran');
  let titleSize = 76;
  let titleLines: string[] = [];
  // One line when it fits at a good size, otherwise two or three
  const oneLine = fitFont(ctx, title, 800, 76, 60, 960, BRAND.titleFont);
  if (ctx.measureText(title).width <= 960) titleSize = oneLine;
  for (; titleSize >= 44; titleSize -= 2) {
    ctx.font = `800 ${titleSize}px ${BRAND.titleFont}`;
    titleLines = wrapText(ctx, title, 960, titleSize > 60 ? 2 : 3);
    if (!titleLines.some((l) => l.endsWith('…'))) break;
  }
  titleSize = Math.max(44, titleSize);
  const titleFont = ctx.font, lead = titleSize * 1.18;
  blocks.push({ height: titleLines.length * lead + 22, draw: (y) => {
    ctx.fillStyle = navy; ctx.font = titleFont;
    titleLines.forEach((l, i) => ctx.fillText(l, cx, y + titleSize * 0.88 + i * lead));
    const line = y + titleLines.length * lead + 20;
    ctx.strokeStyle = gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 260, line); ctx.lineTo(cx + 260, line); ctx.stroke();
  } });

  const eventName = String(options.event?.title || (typeof form.event === 'object' ? form.event?.title : '') || form.eventTitle || '').trim();
  const subtitle = String(form.subtitle || form.description || '').trim();
  const subFont = `500 ${fitFont(ctx, subtitle, 500, 30, 26, 940, BRAND.textFont)}px ${BRAND.textFont}`, eventFont = `700 30px ${BRAND.textFont}`;
  ctx.font = subFont;
  const subLines = wrapText(ctx, subtitle, 940, 2);
  ctx.font = eventFont;
  const eventLine = eventName && eventName !== title ? ellipsize(ctx, `Acara: ${eventName}`, 900) : '';
  const details = subLines.length + (eventLine ? 1 : 0);
  if (details) {
    blocks.push({ height: details * 42, draw: (y) => {
      ctx.fillStyle = muted; ctx.font = subFont;
      subLines.forEach((l, i) => ctx.fillText(l, cx, y + 31 + i * 42));
      if (eventLine) { ctx.fillStyle = ink; ctx.font = eventFont; ctx.fillText(eventLine, cx, y + 31 + subLines.length * 42); }
    } });
  }

  const qr = await loadImage(await QRCode.toDataURL(formUrl, { width: 1100, margin: 0, errorCorrectionLevel: 'H', color: { dark: navy, light: PAPER } }));
  if (!qr) throw new Error('QR tidak dapat digambar');
  const box = 620, pad = 46;
  blocks.push({ height: box, draw: (y) => {
    ctx.strokeStyle = attendance ? GREEN : navy; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(cx - box / 2, y, box, box, 30); ctx.stroke();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, cx - box / 2 + pad, y + pad, box - pad * 2, box - pad * 2);
    ctx.imageSmoothingEnabled = true;
  } });

  const instruction = String(options.instruction || 'Untuk membuka dan mengisi formulir pendaftaran');
  const urlText = formUrl.replace(/^https?:\/\//, '');
  blocks.push({ height: 128, draw: (y) => {
    ctx.fillStyle = ink; ctx.font = `800 36px ${BRAND.textFont}`;
    ctx.fillText('Arahkan kamera HP ke QR di atas', cx, y + 34);
    ctx.fillStyle = muted;
    fitFont(ctx, instruction, 500, 28, 20, 940, BRAND.textFont);
    ctx.fillText(instruction, cx, y + 78);
    fitFont(ctx, urlText, 500, 24, 16, 960, BRAND.textFont);
    ctx.fillText(ellipsize(ctx, urlText, 960), cx, y + 122);
  } });

  if (form.deadline) {
    const text = `Batas pengisian: ${formatDeadlineWib(form.deadline)}`;
    ctx.font = `700 27px ${BRAND.textFont}`;
    const w = ctx.measureText(text).width + 64;
    blocks.push({ height: 60, draw: (y) => {
      ctx.fillStyle = BRAND.goldTint; ctx.strokeStyle = gold; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, 60, 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle = goldInk; ctx.font = `700 27px ${BRAND.textFont}`;
      ctx.fillText(text, cx, y + 40);
    } });
  }

  const top = 112 + BRAND.logoHeight + 24, bottom = H - 150;
  const gap = Math.max(12, Math.min(58, (bottom - top - blocks.reduce((s, b) => s + b.height, 0)) / (blocks.length + 1)));
  const used = blocks.reduce((s, b) => s + b.height, 0) + gap * (blocks.length - 1);
  let y = top + Math.max(0, (bottom - top - used) / 2);
  for (const b of blocks) { b.draw(y); y += b.height + gap; }

  ctx.fillStyle = muted;
  fitFont(ctx, BRAND.organisation, 600, 25, 16, 960, BRAND.textFont);
  ctx.fillText(BRAND.organisation, cx, H - 104);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  const safeTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30);
  const fileName = `${options.filePrefix || 'poster-qr'}-${safeTitle}.png`;
  return { dataUrl, blob, fileName, filename: fileName, formUrl };
}
