import QRCode from 'qrcode';
// The same file lives in cnt-it-apd-web and bapekkris-web; names, logo, fonts and colours come from posterBrand.ts.
import type { CertificateInfo } from '../lib/supabase';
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

/** Draws the certificate. Only for status 'issued'. */
export async function drawCertificate(info: CertificateInfo): Promise<HTMLCanvasElement> {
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
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText('S E R T I F I K A T   K E H A D I R A N', cx, 420);
  ctx.fillStyle = MUTED;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText('Diberikan dengan hormat kepada', cx, 540);

  const name = info.participantName || 'Peserta';
  ctx.fillStyle = NAVY;
  const nameSize = fitFont(ctx, name, 800, 132, 64, W - 520, TITLE_FONT);
  ctx.font = `800 ${nameSize}px ${TITLE_FONT}`;
  ctx.fillText(name, cx, 700);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - 520, 745); ctx.lineTo(cx + 520, 745); ctx.stroke();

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

  // Signature block and verification QR: one group, centred on the page
  const url = verificationUrl(info.registrationId);
  const site = getPublicBaseUrl().replace(/^https?:\/\//, '');
  const signer = info.signerName || BRAND.defaultSigner, signerTitle = info.signerTitle || BRAND.defaultSignerTitle;
  const sigW = 560, qrS = 260, qrGap = 36, blockGap = 150, textMax = 420;
  ctx.font = `500 24px ${FONT}`;
  const idLines = breakAnywhere(ctx, `ID ${info.registrationId}`, textMax); // a real id is 40 characters, too long for one line
  let textW = Math.max(...idLines.map((l) => ctx.measureText(l).width));
  ctx.font = `700 34px ${FONT}`;
  textW = Math.max(textW, ctx.measureText('Verifikasi keaslian').width);
  ctx.font = `500 28px ${FONT}`;
  textW = Math.max(textW, ctx.measureText('Pindai QR untuk memeriksa').width, ctx.measureText(`di ${site}`).width);
  const left = cx - (sigW + blockGap + qrS + qrGap + textW) / 2;

  const sigX = left + sigW / 2, sigY = H - 330;
  if (info.withSignature) {
    if (info.signatureUrl) {
      // A missing image must not silently become an unsigned certificate
      const sig = await loadImage(info.signatureUrl, true);
      if (!sig) throw new SignatureLoadError('Gambar tanda tangan tidak dapat dimuat');
      const box = signatureBox(sig.naturalWidth || sig.width, sig.naturalHeight || sig.height);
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
  fitFont(ctx, signer, 800, 44, 26, sigW, FONT);
  ctx.fillText(ellipsize(ctx, signer, sigW), sigX, sigY + 64);
  ctx.fillStyle = MUTED;
  fitFont(ctx, signerTitle, 500, 36, 22, sigW, FONT);
  ctx.fillText(ellipsize(ctx, signerTitle, sigW), sigX, sigY + 114);

  const qr = await loadImage(await QRCode.toDataURL(url, { width: 520, margin: 0, errorCorrectionLevel: 'M', color: { dark: NAVY, light: '#ffffff' } }));
  const qrX = left + sigW + blockGap, qrY = H - 470, textX = qrX + qrS + qrGap;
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
