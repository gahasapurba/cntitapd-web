// Canvas renderer for the Social Wellbeing cards. Layouts are measured from the Canva templates
// (page 793.7 × 559.37 px) and drawn at 2× (1588 × 1119 px, like Canva Pro "PNG 2×").
// Everything runs in the browser: uploaded photos never leave the device.

import {
  babyDescription, condolenceDescription, condolencePrayer, cleanName, fitParagraph, fitText,
  type BirthdayRole, type Gender, type Measure, type WellbeingKind
} from './wellbeingText';

export const PAGE_W = 793.7007874015748;
export const OUT_W = 1588;
export const OUT_H = 1119;
const S = OUT_W / PAGE_W;

const BASE = '/wellbeing/';

type FontKey = 'spartan' | 'glacial' | 'cormorant' | 'sauce' | 'patrick' | 'mali';
const FONTS: Record<FontKey, { family: string; file: string; weight: string; style: string; format?: string }> = {
  spartan: { family: 'WB League Spartan', file: 'leaguespartan-bold.woff2', weight: '700', style: 'normal' },
  glacial: { family: 'WB Glacial Indifference', file: 'GlacialIndifference-Regular.otf', format: 'opentype', weight: '400', style: 'normal' },
  cormorant: { family: 'WB Cormorant Garamond', file: 'cormorant-garamond-700-italic.woff2', weight: '700', style: 'italic' },
  sauce: { family: 'WB Open Sauce One', file: 'open-sauce-one-700.woff2', weight: '700', style: 'normal' },
  patrick: { family: 'WB Patrick Hand SC', file: 'patrick-hand-sc-400.woff2', weight: '400', style: 'normal' },
  mali: { family: 'WB Mali', file: 'mali-500.woff2', weight: '500', style: 'normal' }
};

export interface PhotoSlot { cx: number; cy: number; w: number; h: number; rotation: number; placeholder: string; placeholderText: string }

interface TextBlock {
  text: string;
  font: FontKey;
  size: number;
  minSize: number;
  color: string;
  opacity?: number;
  align: 'center' | 'left';
  /** Box left edge and width (Canva px). For centred text the line is centred in this box. */
  left: number;
  width: number;
  /** Top of the first line box, or the vertical centre of the block when `anchor` is 'middle'. */
  top: number;
  anchor?: 'top' | 'middle';
  lineHeight: number;
  /** Letter spacing in em. */
  letterSpacing?: number;
  maxLines: number;
  maxHeight?: number;
  /** 'name' keeps one line while it can shrink; 'paragraph' wraps at full size first. */
  mode: 'name' | 'paragraph';
  /** Extra stroke (Canva px) in the text colour to thicken a light font. */
  stroke?: number;
  uppercase?: boolean;
}

export interface Layout {
  background: string;
  foreground?: string;
  photo?: PhotoSlot;
  texts: TextBlock[];
}

export interface WellbeingInput {
  kind: WellbeingKind;
  // condolence
  parentName?: string; parentGender?: Gender; employee?: string; department?: string;
  // wedding
  spouse?: string;
  // baby
  babyName?: string; babyGender?: Gender;
  // birthday
  role?: BirthdayRole; leaderName?: string;
}

const WEDDING_SLOT: PhotoSlot = { cx: 66.33 + 238.59 / 2, cy: 140.59 + 313.28 / 2, w: 238.59, h: 313.28, rotation: -3.489, placeholder: '#efe6e9', placeholderText: '#bd4f83' };
// Inner photo square of the gold frame (viewBox 48..454 of 502.1), padded 1.5 px to cover anti-aliasing.
const BIRTHDAY_SLOT: PhotoSlot = { cx: 565.17, cy: 279.66, w: 257, h: 256.5, rotation: 0, placeholder: '#ffffff1f', placeholderText: '#fff2d5' };

export function buildLayout(i: WellbeingInput): Layout {
  switch (i.kind) {
    case 'condolence': {
      const g = i.parentGender || 'P';
      return {
        background: 'condolence-bg.webp',
        texts: [
          { text: cleanName(i.parentName), font: 'spartan', size: 26.96, minSize: 17, color: '#ffffff', opacity: 0.85, align: 'center', left: 119.82, width: 554.06,
            top: 226.36 + (26.96 * 1.4) / 2, anchor: 'middle', lineHeight: 1.25, letterSpacing: 0.07, maxLines: 2, maxHeight: 52, mode: 'name' },
          { text: condolenceDescription(g, i.employee || '', i.department || ''), font: 'glacial', size: 15.1, minSize: 10.5, color: '#ffffff', opacity: 0.85, align: 'center',
            left: 111.41, width: 570.88, top: 281.97, lineHeight: 1.4, maxLines: 3, maxHeight: 15.1 * 1.4 * 3 + 0.5, mode: 'name' },
          { text: condolencePrayer(g), font: 'glacial', size: 13.76, minSize: 10, color: '#ffffff', opacity: 0.85, align: 'center', left: 165.94, width: 461.81,
            top: 365.95, lineHeight: 1.4, letterSpacing: 0.063, maxLines: 6, maxHeight: 112, mode: 'paragraph' }
        ]
      };
    }
    case 'wedding':
      return {
        background: 'wedding-bg.webp', foreground: 'wedding-fg.webp', photo: WEDDING_SLOT,
        texts: [
          { text: cleanName(i.employee), font: 'cormorant', size: 29.73, minSize: 19, color: '#bd4f83', align: 'center', left: 562.6 - 170, width: 340,
            top: 202.23 + (29.73 * 0.9) / 2, anchor: 'middle', lineHeight: 0.95, maxLines: 2, maxHeight: 46, mode: 'name' },
          { text: cleanName(i.spouse), font: 'cormorant', size: 29.73, minSize: 19, color: '#bd4f83', align: 'center', left: 562.6 - 170, width: 340,
            top: 307.51 + (29.73 * 0.9) / 2, anchor: 'middle', lineHeight: 0.95, maxLines: 2, maxHeight: 46, mode: 'name' }
        ]
      };
    case 'baby': {
      const g = i.babyGender || 'L';
      return {
        background: g === 'L' ? 'baby-boy-bg.webp' : 'baby-girl-bg.webp',
        texts: [
          // Bottom of the name sits on the underline at y 236.8; long names shrink, never wrap.
          { text: cleanName(i.babyName), font: 'patrick', size: 22.38, minSize: 12, color: '#ba8233', align: 'center', left: 584 - 130, width: 260,
            top: 209.16 + (22.38 * 1.2) / 2, anchor: 'middle', lineHeight: 1.2, maxLines: 1, mode: 'name', stroke: 0.55, uppercase: true },
          // Mali is wider than Canva's "lulu": 13.1 px keeps the original line breaks; the line pitch stays 20.45 px.
          { text: babyDescription(g, i.employee || ''), font: 'mali', size: 13.1, minSize: 10, color: '#475a66', align: 'center', left: 423.42, width: 321.12,
            top: 262.74, lineHeight: 20.45 / 13.1, maxLines: 7, maxHeight: 132, mode: 'paragraph' }
        ]
      };
    }
    case 'birthday': {
      const dh = i.role === 'DH';
      const texts: TextBlock[] = [
        { text: cleanName(i.leaderName), font: 'spartan', size: 45.5, minSize: 24, color: '#fff2d5', align: 'left', left: dh ? 70.6 : 62.71, width: 320,
          top: (dh ? 263.75 : 262.87) + (45.5 * 1.2) / 2, anchor: 'middle', lineHeight: 1.02, letterSpacing: -0.02, maxLines: 2, maxHeight: 66, mode: 'name' }
      ];
      if (dh) {
        texts.push({ text: cleanName(i.department), font: 'sauce', size: 17.83, minSize: 11, color: '#ffffff', align: 'left', left: 81.58, width: 322,
          top: 368.14, lineHeight: 1.15, letterSpacing: -0.02, maxLines: 2, maxHeight: 36, mode: 'name' });
      }
      return { background: dh ? 'birthday-dh-bg.webp' : 'birthday-gh-bg.webp', foreground: dh ? 'birthday-dh-fg.webp' : 'birthday-gh-fg.webp', photo: BIRTHDAY_SLOT, texts };
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Asset loading (cached; fonts and images come from this site, so the strict CSP is unaffected)

let fontsReady: Promise<void> | null = null;
export function loadWellbeingFonts(): Promise<void> {
  if (!fontsReady) {
    fontsReady = Promise.all(Object.values(FONTS).map(async (f) => {
      const face = new FontFace(f.family, `url(${BASE}fonts/${f.file}) format("${f.format || 'woff2'}")`, { weight: f.weight, style: f.style });
      await face.load();
      document.fonts.add(face);
    })).then(() => undefined);
    fontsReady.catch(() => { fontsReady = null; });
  }
  return fontsReady;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Gagal memuat ${src}`));
      img.src = src;
    });
    imageCache.set(src, p);
    p.catch(() => imageCache.delete(src));
  }
  return p;
}

export function preloadLayout(layout: Layout): Promise<unknown> {
  return Promise.all([
    loadWellbeingFonts(),
    loadImage(BASE + layout.background),
    layout.foreground ? loadImage(BASE + layout.foreground) : null
  ]);
}

// ---------------------------------------------------------------------------------------------
// Drawing

/** Photo position inside the slot: zoom ≥ 1 (1 = just covers the slot), offsets in slot fractions. */
export interface PhotoTransform { zoom: number; x: number; y: number }
export const DEFAULT_PHOTO: PhotoTransform = { zoom: 1, x: 0, y: 0 };

/** Largest offset (in slot fractions) that keeps the slot covered at this zoom. */
export function photoBounds(slot: PhotoSlot, img: { width: number; height: number }, zoom: number) {
  const base = Math.max(slot.w / img.width, slot.h / img.height);
  const s = base * Math.max(1, zoom);
  return { maxX: Math.max(0, (img.width * s - slot.w) / 2 / slot.w), maxY: Math.max(0, (img.height * s - slot.h) / 2 / slot.h) };
}

export function clampPhoto(slot: PhotoSlot, img: { width: number; height: number }, t: PhotoTransform): PhotoTransform {
  const zoom = Math.min(4, Math.max(1, t.zoom));
  const b = photoBounds(slot, img, zoom);
  return { zoom, x: Math.min(b.maxX, Math.max(-b.maxX, t.x)), y: Math.min(b.maxY, Math.max(-b.maxY, t.y)) };
}

function fontString(key: FontKey, size: number) {
  const f = FONTS[key];
  return `${f.style} ${f.weight} ${size}px "${f.family}"`;
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

function setFont(ctx: Ctx, b: TextBlock, size: number) {
  ctx.font = fontString(b.font, size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(b.letterSpacing || 0) * size}px`;
}

function drawPhoto(ctx: Ctx, slot: PhotoSlot, photo: HTMLImageElement | ImageBitmap | null, t: PhotoTransform, showPlaceholder: boolean) {
  const rad = (slot.rotation * Math.PI) / 180;
  ctx.save();
  ctx.translate(slot.cx, slot.cy);
  ctx.rotate(rad);
  ctx.beginPath();
  ctx.rect(-slot.w / 2, -slot.h / 2, slot.w, slot.h);
  ctx.clip();
  if (photo) {
    const c = clampPhoto(slot, photo, t);
    const s = Math.max(slot.w / photo.width, slot.h / photo.height) * c.zoom;
    const w = photo.width * s; const h = photo.height * s;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, -w / 2 + c.x * slot.w, -h / 2 + c.y * slot.h, w, h);
  } else if (showPlaceholder) {
    ctx.fillStyle = slot.placeholder;
    ctx.fillRect(-slot.w / 2, -slot.h / 2, slot.w, slot.h);
    ctx.fillStyle = slot.placeholderText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontString('sauce', 15);
    ctx.fillText('Unggah foto', 0, -8);
    ctx.font = fontString('sauce', 10);
    ctx.fillText('(tidak disimpan di server)', 0, 12);
  }
  ctx.restore();
}

function drawText(ctx: Ctx, b: TextBlock) {
  const text = b.uppercase ? b.text.toLocaleUpperCase('id-ID') : b.text;
  if (!text.trim()) return;
  const measure: Measure = (t, size) => { setFont(ctx, b, size); return ctx.measureText(t).width; };
  const opts = { maxWidth: b.width, size: b.size, minSize: b.minSize, maxLines: b.maxLines, maxHeight: b.maxHeight, lineHeight: b.lineHeight };
  const fit = b.mode === 'name' ? fitText(text, measure, opts) : fitParagraph(text, measure, opts);

  setFont(ctx, b, fit.size);
  const m = ctx.measureText('Hg');
  const asc = m.fontBoundingBoxAscent ?? fit.size * 0.8;
  const desc = m.fontBoundingBoxDescent ?? fit.size * 0.2;
  const lh = fit.size * b.lineHeight;
  const blockH = lh * fit.lines.length;
  const top = b.anchor === 'middle' ? b.top - blockH / 2 : b.top;

  ctx.save();
  ctx.globalAlpha = b.opacity ?? 1;
  ctx.fillStyle = b.color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = b.align === 'center' ? 'center' : 'left';
  if (b.stroke) { ctx.strokeStyle = b.color; ctx.lineWidth = b.stroke; ctx.lineJoin = 'round'; }
  const x = b.align === 'center' ? b.left + b.width / 2 : b.left;
  fit.lines.forEach((line, n) => {
    const baseline = top + n * lh + (lh - (asc + desc)) / 2 + asc;
    // Canvas adds letter spacing after the last glyph too; shift centred lines back by half of it.
    const lsShift = b.align === 'center' ? ((b.letterSpacing || 0) * fit.size) / 2 : 0;
    if (b.stroke) ctx.strokeText(line, x + lsShift, baseline);
    ctx.fillText(line, x + lsShift, baseline);
  });
  ctx.restore();
}

export interface RenderOptions {
  photo?: HTMLImageElement | ImageBitmap | null;
  photoTransform?: PhotoTransform;
  /** Draw the "Unggah foto" placeholder when there is no photo (preview only). */
  placeholder?: boolean;
}

/** Draws the card onto `canvas` (resized to 1588 × 1119). Assets must be loaded via preloadLayout first. */
export async function renderWellbeing(canvas: HTMLCanvasElement, layout: Layout, opts: RenderOptions = {}): Promise<void> {
  const [bg, fg] = await Promise.all([loadImage(BASE + layout.background), layout.foreground ? loadImage(BASE + layout.foreground) : null, loadWellbeingFonts()]);
  if (canvas.width !== OUT_W) canvas.width = OUT_W;
  if (canvas.height !== OUT_H) canvas.height = OUT_H;
  const ctx = canvas.getContext('2d') as Ctx | null;
  if (!ctx) throw new Error('Canvas tidak tersedia di peramban ini');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, OUT_W, OUT_H);
  ctx.drawImage(bg, 0, 0, OUT_W, OUT_H);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  if (layout.photo) drawPhoto(ctx, layout.photo, opts.photo || null, opts.photoTransform || DEFAULT_PHOTO, opts.placeholder ?? true);
  if (fg) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fg, 0, 0, OUT_W, OUT_H);
    ctx.setTransform(S, 0, 0, S, 0, 0);
  }
  for (const t of layout.texts) drawText(ctx, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))), 'image/png'));
}

/** Convert a pointer drag on the preview (CSS px) into a photo offset change (slot fractions). */
export function dragToOffset(slot: PhotoSlot, dxCss: number, dyCss: number, canvasCssWidth: number): { dx: number; dy: number } {
  const k = PAGE_W / canvasCssWidth; // CSS px → Canva px
  const rad = (-slot.rotation * Math.PI) / 180;
  const ux = dxCss * k; const uy = dyCss * k;
  return { dx: (ux * Math.cos(rad) - uy * Math.sin(rad)) / slot.w, dy: (ux * Math.sin(rad) + uy * Math.cos(rad)) / slot.h };
}
