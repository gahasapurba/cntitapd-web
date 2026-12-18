import QRCode from 'qrcode';
// The same file lives in cnt-it-apd-web and bapekkris-web; names, logo, fonts and colours come from posterBrand.ts.
import type { CertificateInfo } from '../lib/supabase';
import type { CertificateContent, CertificateSigner } from './issuedCertificate';
import { verificationUrl } from './certificateLink';
import { formatWibEventRange } from './dateUtils';
import { getPublicBaseUrl } from './urlUtils';
import { breakAnywhere, ellipsize, fitFont, loadImage, wrapText } from './canvasText';
import { POSTER_BRAND as BRAND } from './posterBrand';

/** A4 landscape at 300 dpi. */
export const CERT_WIDTH = 2480;
export const CERT_HEIGHT = 1754;
const { navy: NAVY, ink: INK, muted: MUTED, gold: GOLD, band: BAND, textFont: FONT, titleFont: TITLE_FONT, logo: LOGO } = BRAND;

export { verificationUrl };

/** "17 November 2026 · 09:00 – 11:00 WIB · Lokasi" (parts that are empty are left out). */
export function certificateDateLine(info: Pick<CertificateInfo, 'eventStart' | 'eventEnd' | 'eventLocation'>): string {
  return [formatWibEventRange(info.eventStart, info.eventEnd, ''), info.eventLocation].filter(Boolean).join(' · ');
}

/** The event has a signature image but it could not be fetched. */
export class SignatureLoadError extends Error {}

/** Size of the signature drawing: as large as fits in the space above the line, proportions kept. */
export function signatureBox(width: number, height: number, maxWidth = 520, maxHeight = 170): { width: number; height: number } {
  if (!(width > 0 && height > 0)) return { width: maxWidth, height: maxHeight };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

/** White A4 page with the frame, motto band, logo and spaced heading. */
async function startPage(heading: string): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  if (document.fonts?.load) {
    await Promise.all([TITLE_FONT, FONT].flatMap((f) => [500, 700, 800].map((w) => document.fonts.load(`${w} 40px ${f}`)))).catch(() => undefined);
  }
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
    const lh = BRAND.certificateLogoHeight, lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, cx - lw / 2, 170, lw, lh);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  const spaced = heading.toUpperCase().split(' ').map((w) => [...w].join(' ')).join('   ');
  fitFont(ctx, spaced, 800, 44, 22, W - 420, FONT);
  ctx.fillText(spaced, cx, 420);
  return { canvas, ctx };
}

/** "Diberikan … kepada", the name, and the gold rule under it. */
function drawRecipient(ctx: CanvasRenderingContext2D, intro: string, name: string) {
  const W = CERT_WIDTH, cx = W / 2;
  ctx.fillStyle = MUTED;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText(intro, cx, 540);
  ctx.fillStyle = NAVY;
  const nameSize = fitFont(ctx, name, 800, 132, 44, W - 520, TITLE_FONT);
  ctx.font = `800 ${nameSize}px ${TITLE_FONT}`;
  ctx.fillText(ellipsize(ctx, name, W - 320), cx, 700);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - 520, 745); ctx.lineTo(cx + 520, 745); ctx.stroke();
}

/** Signature block(s) and verification QR: one group, centred on the page. */
async function drawFooter(ctx: CanvasRenderingContext2D, id: string, withSignature: boolean, signers: CertificateSigner[]) {
  const H = CERT_HEIGHT, cx = CERT_WIDTH / 2, two = signers.length > 1;
  const url = verificationUrl(id);
  const site = getPublicBaseUrl().replace(/^https?:\/\//, '');
  const sigW = two ? 500 : 560, sigGap = 90, qrS = 260, qrGap = 36, blockGap = two ? 110 : 150, textMax = 420;
  ctx.font = `500 24px ${FONT}`;
  const idLines = breakAnywhere(ctx, `ID ${id}`, textMax); // a real id is 40 characters, too long for one line
  let textW = Math.max(...idLines.map((l) => ctx.measureText(l).width));
  ctx.font = `700 34px ${FONT}`;
  textW = Math.max(textW, ctx.measureText('Verifikasi keaslian').width);
  ctx.font = `500 28px ${FONT}`;
  textW = Math.max(textW, ctx.measureText('Pindai QR untuk memeriksa').width, ctx.measureText(`di ${site}`).width);
  const signersW = signers.length * sigW + (signers.length - 1) * sigGap;
  const start = cx - (signersW + blockGap + qrS + qrGap + textW) / 2;

  for (const [i, s] of signers.entries()) {
    const signer = s.name || BRAND.defaultSigner, signerTitle = s.title || (s.name && two ? '' : BRAND.defaultSignerTitle);
    const left = start + i * (sigW + sigGap), sigX = left + sigW / 2, sigY = H - 330;
    if (withSignature) {
      if (s.signatureUrl) {
        // A missing image must not silently become an unsigned certificate
        const sig = await loadImage(s.signatureUrl, true);
        if (!sig) throw new SignatureLoadError('Gambar tanda tangan tidak dapat dimuat');
        const box = signatureBox(sig.naturalWidth || sig.width, sig.naturalHeight || sig.height, Math.min(520, sigW));
        ctx.save();
        ctx.globalCompositeOperation = 'multiply'; // a white scan background blends into the paper
        ctx.drawImage(sig, sigX - box.width / 2, sigY - 8 - box.height, box.width, box.height);
        ctx.restore();
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(left, sigY); ctx.lineTo(left + sigW, sigY); ctx.stroke();
    } else {
      ctx.fillStyle = MUTED;
      ctx.font = `500 36px ${FONT}`;
      ctx.fillText('Diterbitkan oleh', sigX, sigY);
    }
    ctx.fillStyle = INK;
    fitFont(ctx, signer, 800, 44, 20, sigW, FONT);
    ctx.fillText(ellipsize(ctx, signer, sigW), sigX, sigY + 64);
    ctx.fillStyle = MUTED;
    const titleSize = fitFont(ctx, signerTitle, 500, 36, 28, sigW, FONT); // longer positions continue on a second line
    wrapText(ctx, signerTitle, sigW, 2).forEach((l, n) => ctx.fillText(l, sigX, sigY + 114 + n * titleSize * 1.25));
  }

  const qr = await loadImage(await QRCode.toDataURL(url, { width: 520, margin: 0, errorCorrectionLevel: 'M', color: { dark: NAVY, light: '#ffffff' } }));
  const qrX = start + signersW + blockGap, qrY = H - 470, textX = qrX + qrS + qrGap;
  if (qr) ctx.drawImage(qr, qrX, qrY, qrS, qrS);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText('Verifikasi keaslian', textX, qrY + 50);
  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText('Pindai QR untuk memeriksa', textX, qrY + 104); // the QR opens this certificate; the bare address only opens the home page
  ctx.fillText(`di ${site}`, textX, qrY + 144);
  ctx.font = `500 24px ${FONT}`;
  idLines.forEach((l, i) => ctx.fillText(l, textX, qrY + 200 + i * 34));
}

/** Draws the event certificate. Only for status 'issued'. */
export async function drawCertificate(info: CertificateInfo): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await startPage('Sertifikat kehadiran');
  const W = CERT_WIDTH, cx = W / 2;
  drawRecipient(ctx, 'Diberikan dengan hormat kepada', info.participantName || 'Peserta');

  ctx.fillStyle = MUTED;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText('atas kehadiran dan partisipasinya dalam', cx, 850);
  ctx.fillStyle = INK;
  ctx.font = `800 76px ${FONT}`;
  const titleLines = wrapText(ctx, info.eventTitle, W - 600, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, cx, 960 + i * 92));
  const afterTitle = 960 + (titleLines.length - 1) * 92;
  ctx.fillStyle = MUTED;
  ctx.font = `500 42px ${FONT}`;
  const dateLine = certificateDateLine(info);
  if (dateLine) ctx.fillText(dateLine, cx, afterTitle + 90);
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText(BRAND.certificateIssuer, cx, afterTitle + 160);

  await drawFooter(ctx, info.registrationId, info.withSignature, [{ name: info.signerName, title: info.signerTitle, signatureUrl: info.signatureUrl }]);
  return canvas;
}

/** Space for the free text: from under the gold rule to above the signatures. */
const BODY_TOP = 790, BODY_BOTTOM = 1228;

/** Draws a committee or custom certificate. The text shrinks together until it fits; nothing is cut off within CERT_LIMITS. */
export async function drawIssuedCertificate(c: CertificateContent, { watermark = '' }: { watermark?: string } = {}): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await startPage(c.heading);
  const cx = CERT_WIDTH / 2, width = CERT_WIDTH - 480;
  drawRecipient(ctx, c.intro, c.recipientName);

  const blocks = [
    { text: c.opening, weight: 500, size: 46, color: MUTED, gap: 0 },
    { text: c.highlight, weight: 800, size: 72, color: INK, gap: 22 },
    { text: c.closing, weight: 500, size: 44, color: MUTED, gap: 22 },
    { text: c.dateLine, weight: 500, size: 42, color: MUTED, gap: 22 },
    { text: BRAND.certificateIssuer, weight: 600, size: 40, color: MUTED, gap: 10 }
  ].filter((b) => b.text.trim());
  const layout = (scale: number) => {
    const lines: { text: string; font: string; color: string; y: number }[] = [];
    let y = 0;
    for (const b of blocks) {
      const size = Math.round(b.size * scale), font = `${b.weight} ${size}px ${FONT}`;
      ctx.font = font;
      if (lines.length) y += b.gap * scale;
      for (const part of b.text.split(/\n+/)) for (const text of wrapText(ctx, part, width, 20)) { y += size * 1.3; lines.push({ text, font, color: b.color, y }); }
    }
    return { lines, height: y };
  };
  let scale = 1, body = layout(scale);
  while (body.height > BODY_BOTTOM - BODY_TOP && scale > 0.4) body = layout(scale -= 0.04);
  const top = BODY_TOP + Math.max(0, (BODY_BOTTOM - BODY_TOP - body.height) / 2) - 12;
  body.lines.forEach((l) => { ctx.font = l.font; ctx.fillStyle = l.color; ctx.fillText(l.text, cx, top + l.y); });

  await drawFooter(ctx, c.id, c.withSignature, c.signers.length ? c.signers : [{ name: '', title: '', signatureUrl: '' }]);
  if (watermark) {
    ctx.save();
    ctx.translate(cx, CERT_HEIGHT / 2); ctx.rotate(-Math.PI / 8);
    ctx.globalAlpha = 0.12; ctx.fillStyle = NAVY; ctx.textAlign = 'center'; ctx.font = `800 300px ${FONT}`;
    ctx.fillText(watermark, 0, 100);
    ctx.restore();
  }
  return canvas;
}

const slug = (s: string, fallback: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || fallback;
export const issuedCertificateFileName = (c: Pick<CertificateContent, 'title' | 'recipientName'>, ext: 'png' | 'pdf') => `sertifikat-${slug(c.title, 'custom')}-${slug(c.recipientName, 'penerima')}.${ext}`;

/** One PDF with a page per certificate. Pages are drawn one at a time so a large group fits in a phone's memory. */
export async function issuedCertificatesPdf(list: CertificateContent[], onProgress?: (done: number) => void): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  for (const [i, c] of list.entries()) {
    const canvas = await drawIssuedCertificate(c);
    if (i) pdf.addPage('a4', 'landscape');
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 297, 210);
    canvas.width = canvas.height = 0; // frees the bitmap now, not at the next garbage collection
    onProgress?.(i + 1);
  }
  return pdf.output('blob');
}

export const certificateFileName = (info: CertificateInfo, ext: 'png' | 'pdf') =>
  `sertifikat-${(info.eventTitle || 'acara').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${(info.participantName || 'peserta').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.${ext}`.replace(/-+/g, '-');

export async function certificatePdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210);
  return pdf.output('blob');
}
