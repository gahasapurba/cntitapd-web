// Wording and text layout for the Social Wellbeing greeting cards. Pure functions (no DOM),
// so the gendered wording and the shrink/wrap rules are covered by vitest.

export type Gender = 'L' | 'P';
export type WellbeingKind = 'condolence' | 'wedding' | 'baby' | 'birthday';
export type BirthdayRole = 'GH' | 'DH';

/** Trim and collapse inner whitespace; names are printed exactly as typed otherwise. */
export function cleanName(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

/** "IT Wholesale Banking Development" → "IT Wholesale Banking Development Dept." without doubling a suffix. */
export function deptLabel(raw: unknown): string {
  const name = cleanName(raw).replace(/\s*(department|dept\.?)$/i, '');
  return name ? `${name} Dept.` : '';
}

export const condolenceWords = (g: Gender) => ({
  parent: g === 'L' ? 'Ayahanda' : 'Ibunda',
  deceased: g === 'L' ? 'almarhum' : 'almarhumah'
});

export function condolenceDescription(g: Gender, employee: string, department: string): string {
  const lines = [`${condolenceWords(g).parent} dari Rekan APD kita,`, cleanName(employee)];
  const dept = deptLabel(department);
  if (dept) lines.push(`(${dept})`);
  return lines.join('\n');
}

export function condolencePrayer(g: Gender): string {
  return [
    // The Canva line ends with a space that counts when it is centred; a no-break space survives wrapping.
    'Kami turut berduka cita yang sedalam-dalamnya.\u00a0',
    `Semoga ${condolenceWords(g).deceased} mendapatkan tempat terbaik di`,
    'sisi-Nya, dan keluarga yang ditinggalkan diberikan kekuatan serta ketabahan.',
    'Amin.'
  ].join('\n');
}

export const babyAdjective = (g: Gender) => (g === 'L' ? 'handsome' : 'beautiful');

/** Same wording and breaks as the Canva templates: the boy card starts a new line after "baby!", the girl card does not. */
export function babyDescription(g: Gender, employee: string): string {
  return [
    `Congratulations to ${cleanName(employee)} and spouse on the arrival of your ${babyAdjective(g)} baby!`,
    'May this little one bring endless happiness to your family and grow up to be kind, strong, and full of love. Wishing you all a lifetime of cherished moments together.'
  ].join(g === 'L' ? '\n' : ' ');
}

/** Download name, e.g. `ucapan-duka-cita-budi-santoso.png`. */
export function wellbeingFileName(kind: WellbeingKind, name: string): string {
  const prefix = { condolence: 'ucapan-duka-cita', wedding: 'ucapan-happy-wedding', baby: 'ucapan-new-baby-born', birthday: 'ucapan-happy-birthday' }[kind];
  const slug = cleanName(name).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return `${prefix}${slug ? `-${slug}` : ''}.png`;
}

// ---------------------------------------------------------------------------------------------
// Text fitting

/** Width of `text` at font size `size` (same unit as maxWidth). */
export type Measure = (text: string, size: number) => number;

export interface FitOptions {
  maxWidth: number;
  /** Design size; text never grows above it. */
  size: number;
  /** Smallest size before giving up (the last attempt is used even if it still overflows). */
  minSize: number;
  /** Line budget for the whole text (hard breaks count). */
  maxLines: number;
  /** Optional height budget: lines × size × lineHeight must fit. */
  maxHeight?: number;
  lineHeight: number;
}

export interface FitResult { size: number; lines: string[]; overflow: boolean }

/** Greedy word wrap of each paragraph (split on \n). A single word longer than maxWidth stays on its own line. */
export function wrapText(text: string, maxWidth: number, size: number, measure: Measure): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(' ').filter((w, i, a) => w !== '' || a.length === 1);
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (!line || measure(next, size) <= maxWidth) line = next;
      else { out.push(line); line = w; }
      // A word wider than the box (e.g. a long name without spaces) is broken between characters.
      while (measure(line, size) > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && measure(line.slice(0, cut), size) > maxWidth) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line);
  }
  return out;
}

/**
 * Largest size (stepping down by 2% from `size` to `minSize`) at which the text wraps into
 * ≤ maxLines lines that each fit maxWidth and stay inside maxHeight. Prefers fewer lines:
 * a name stays on one line while it can shrink, and only then wraps.
 */
export function fitText(text: string, measure: Measure, o: FitOptions): FitResult {
  const fits = (lines: string[], s: number) =>
    lines.length <= o.maxLines
    && lines.every((l) => measure(l, s) <= o.maxWidth + 0.01)
    && (o.maxHeight === undefined || lines.length * s * o.lineHeight <= o.maxHeight + 0.01);

  const sizes: number[] = [];
  for (let s = o.size; s > o.minSize; s *= 0.98) sizes.push(s);
  sizes.push(o.minSize);

  // Pass 1: keep the natural line count (no extra wrapping) while shrinking.
  const natural = text.split('\n');
  for (const s of sizes) {
    if (fits(natural, s)) return { size: s, lines: natural, overflow: false };
  }
  // Pass 2: allow wrapping, still largest size first.
  for (const s of sizes) {
    const lines = wrapText(text, o.maxWidth, s, measure);
    if (fits(lines, s)) return { size: s, lines, overflow: false };
  }
  return lastResort(text, measure, o);
}

/**
 * Text that does not fit even at minSize (the 80-character input limit allows it) keeps shrinking
 * below minSize, wrapping as needed, so it never leaves its box or covers the next text.
 */
function lastResort(text: string, measure: Measure, o: FitOptions): FitResult {
  for (let s = o.minSize * 0.95; s >= MIN_EMERGENCY_SIZE; s *= 0.95) {
    const lines = wrapText(text, o.maxWidth, s, measure);
    const tallOk = o.maxHeight === undefined || lines.length * s * o.lineHeight <= o.maxHeight + 0.01;
    if (lines.length <= o.maxLines && tallOk && lines.every((l) => measure(l, s) <= o.maxWidth + 0.01)) return { size: s, lines, overflow: true };
  }
  const s = MIN_EMERGENCY_SIZE;
  return { size: s, lines: wrapText(text, o.maxWidth, s, measure).slice(0, o.maxLines), overflow: true };
}

const MIN_EMERGENCY_SIZE = 4;

/**
 * Like fitText but for paragraphs that are meant to wrap (descriptions): wraps at the design size,
 * then shrinks only if the wrapped block is taller than the budget.
 */
export function fitParagraph(text: string, measure: Measure, o: FitOptions): FitResult {
  const sizes: number[] = [];
  for (let s = o.size; s > o.minSize; s *= 0.98) sizes.push(s);
  sizes.push(o.minSize);
  for (const s of sizes) {
    const lines = wrapText(text, o.maxWidth, s, measure);
    const tallOk = o.maxHeight === undefined || lines.length * s * o.lineHeight <= o.maxHeight + 0.01;
    if (lines.length <= o.maxLines && tallOk && lines.every((l) => measure(l, s) <= o.maxWidth + 0.01)) return { size: s, lines, overflow: false };
  }
  return lastResort(text, measure, o);
}

export const NAME_MAX_LENGTH = 80;
