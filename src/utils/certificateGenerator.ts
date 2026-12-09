import QRCode from 'qrcode';
import type { CertificateInfo } from '../lib/supabase';
import { certificateUrl } from '../lib/appNavigation';
import { formatWibEventRange } from './dateUtils';
import { getPublicBaseUrl } from './urlUtils';
import { CORE_VALUE_HEX } from './coreValues';

/** A4 landscape at 300 dpi. */
export const CERT_WIDTH = 2480;
export const CERT_HEIGHT = 1754;
const NAVY = '#0a3e80';
const INK = '#16213a';
const MUTED = '#5b6478';
const GOLD = '#c8901a';
const BAND = CORE_VALUE_HEX; // motto colours Akrab, Kompak, Melesat
const FONT = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const LOGO = '/assets/CNT_IT_APD_LOGO_SUITE/main-apd-delivery-horizontal-logo.png';

export const verificationUrl = (registrationId: string) => `${getPublicBaseUrl().replace(/\/+$/, '')}${certificateUrl(registrationId)}`;

/** "17 November 2026 · 09:00 – 11:00 WIB · Lokasi" (parts that are empty are left out). */
export function certificateDateLine(info: Pick<CertificateInfo, 'eventStart' | 'eventEnd' | 'eventLocation'>): string {
  return [formatWibEventRange(info.eventStart, info.eventEnd, ''), info.eventLocation].filter(Boolean).join(' · ');
}

/** Largest font size (≤ max, ≥ min) at which `text` fits in `width`. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, min: number, width: number): number {
  let size = max;
  for (; size > min; size -= 4) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= width) break;
  }
  return size;
}

/** Splits `text` into at most `maxLines` lines no wider than `width` (the last one gets an ellipsis). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draws the certificate. Only for status 'issued'. */
export async function drawCertificate(info: CertificateInfo): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
  const canvas = document.createElement('canvas');
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  const W = CERT_WIDTH, H = CERT_HEIGHT, cx = W / 2;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  // Frame: navy outer line, thin gold inner line
  ctx.strokeStyle = NAVY; ctx.lineWidth = 18; ctx.strokeRect(70, 70, W - 140, H - 140);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(110, 110, W - 220, H - 220);
  // Motto band along the top and bottom of the frame
  const bandW = (W - 140) / BAND.length;
  BAND.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(70 + i * bandW, 70, bandW + 1, 22); ctx.fillRect(70 + i * bandW, H - 92, bandW + 1, 22); });

  const logo = await loadImage(LOGO);
  if (logo) {
    const lh = 170, lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, cx - lw / 2, 170, lw, lh);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText('S E R T I F I K A T   K E H A D I R A N', cx, 420);
  ctx.fillStyle = MUTED;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText('Diberikan dengan hormat kepada', cx, 540);

  const name = info.participantName || 'Peserta';
  ctx.fillStyle = NAVY;
  const nameSize = fitFont(ctx, name, 800, 132, 64, W - 520);
  ctx.font = `800 ${nameSize}px ${FONT}`;
  ctx.fillText(name, cx, 700);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - 520, 745); ctx.lineTo(cx + 520, 745); ctx.stroke();

  ctx.fillStyle = MUTED;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText('atas kehadiran dan partisipasinya dalam', cx, 850);
  ctx.fillStyle = INK;
  ctx.font = `800 76px ${FONT}`;
  const titleLines = wrap(ctx, info.eventTitle, W - 600, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, cx, 960 + i * 92));
  const afterTitle = 960 + (titleLines.length - 1) * 92;
  ctx.fillStyle = MUTED;
  ctx.font = `500 42px ${FONT}`;
  const dateLine = certificateDateLine(info);
  if (dateLine) ctx.fillText(dateLine, cx, afterTitle + 90);
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText('Culture Network Team · Group IT Application Delivery', cx, afterTitle + 160);

  // Signature block (left of centre) and verification QR (right)
  const sigX = cx - 380, sigY = H - 330;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(sigX - 300, sigY); ctx.lineTo(sigX + 300, sigY); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(info.signerName || 'Culture Network Team', sigX, sigY + 64);
  ctx.fillStyle = MUTED;
  ctx.font = `500 36px ${FONT}`;
  ctx.fillText(info.signerTitle || 'Group IT Application Delivery', sigX, sigY + 114);

  const url = verificationUrl(info.registrationId);
  const qr = await loadImage(await QRCode.toDataURL(url, { width: 300, margin: 1, errorCorrectionLevel: 'M', color: { dark: NAVY, light: '#ffffff' } }));
  const qrX = cx + 420, qrY = H - 470, qrS = 260;
  if (qr) ctx.drawImage(qr, qrX, qrY, qrS, qrS);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText('Verifikasi keaslian', qrX + qrS + 40, qrY + 70);
  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText('Pindai QR atau buka', qrX + qrS + 40, qrY + 120);
  ctx.fillText(getPublicBaseUrl().replace(/^https?:\/\//, ''), qrX + qrS + 40, qrY + 160);
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(`ID ${info.registrationId}`, qrX + qrS + 40, qrY + 210);
  return canvas;
}

export const certificateFileName = (info: CertificateInfo, ext: 'png' | 'pdf') =>
  `sertifikat-${(info.eventTitle || 'acara').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${(info.participantName || 'peserta').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.${ext}`.replace(/-+/g, '-');

export async function certificatePdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210);
  return pdf.output('blob');
}
