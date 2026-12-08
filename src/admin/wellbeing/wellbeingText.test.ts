import { describe, expect, it } from 'vitest';
import {
  babyDescription, cleanName, condolenceDescription, condolencePrayer, deptLabel, fitParagraph, fitText, wellbeingFileName, wrapText, type Measure
} from './wellbeingText';

// Monospace stand-in: every character is 0.5 em wide.
const mono: Measure = (t, size) => t.length * size * 0.5;

describe('wording', () => {
  it('condolence uses Ayahanda/almarhum for fathers and Ibunda/almarhumah for mothers', () => {
    expect(condolenceDescription('L', ' Budi  Santoso ', 'IT Core Banking Development')).toBe(
      'Ayahanda dari Rekan APD kita,\nBudi Santoso\n(IT Core Banking Development Dept.)'
    );
    expect(condolenceDescription('P', 'Budi', 'IT PM 1').startsWith('Ibunda dari Rekan APD kita,')).toBe(true);
    expect(condolencePrayer('L')).toContain('Semoga almarhum mendapatkan');
    expect(condolencePrayer('P')).toContain('Semoga almarhumah mendapatkan');
    expect(condolencePrayer('L')).not.toContain('almarhumah');
  });

  it('does not double the Dept. suffix and drops an empty department line', () => {
    expect(deptLabel('IT Risk & Compliance Development Department')).toBe('IT Risk & Compliance Development Dept.');
    expect(deptLabel('Data Dept.')).toBe('Data Dept.');
    expect(condolenceDescription('P', 'Ani', '   ').split('\n')).toHaveLength(2);
  });

  it('baby text says handsome for boys and beautiful for girls', () => {
    expect(babyDescription('L', 'Rina')).toContain('your handsome baby!');
    expect(babyDescription('P', 'Rina')).toContain('your beautiful baby!');
    expect(babyDescription('P', ' Rina ').startsWith('Congratulations to Rina and spouse')).toBe(true);
  });

  it('cleans names and builds safe file names', () => {
    expect(cleanName('  Nama\t  Contoh  ')).toBe('Nama Contoh');
    expect(cleanName(undefined)).toBe('');
    expect(wellbeingFileName('condolence', 'Siti Ṡalamah')).toBe('ucapan-duka-cita-siti-salamah.png');
    expect(wellbeingFileName('birthday', '')).toBe('ucapan-happy-birthday.png');
    expect(wellbeingFileName('wedding', 'A / B')).toBe('ucapan-happy-wedding-a-b.png');
  });
});

describe('fitting', () => {
  it('wraps greedily per paragraph and keeps hard breaks', () => {
    expect(wrapText('aa bb cc\ndd', 5, 2, mono)).toEqual(['aa bb', 'cc', 'dd']);
    // A word wider than the box is broken between characters instead of running out of it.
    expect(wrapText('superlongword x', 3, 2, mono)).toEqual(['sup', 'erl', 'ong', 'wor', 'd x']);
  });

  it('keeps a short name at full size on one line', () => {
    const r = fitText('Nama Pendek', mono, { maxWidth: 200, size: 20, minSize: 10, maxLines: 2, lineHeight: 1.2 });
    expect(r).toEqual({ size: 20, lines: ['Nama Pendek'], overflow: false });
  });

  it('shrinks a long name before wrapping it', () => {
    // 22 chars × 10 = 220 at size 20 → must shrink to ≤ 18.18 to fit 200 on one line.
    const r = fitText('Nama Yang Agak Panjang', mono, { maxWidth: 200, size: 20, minSize: 16, maxLines: 2, lineHeight: 1.2 });
    expect(r.lines).toHaveLength(1);
    expect(r.size).toBeLessThanOrEqual(200 / 11);
    expect(r.size).toBeGreaterThan(16);
  });

  it('wraps to two lines when shrinking to the minimum is not enough', () => {
    const name = 'Nama Sangat Panjang Sekali Untuk Satu Baris';
    const r = fitText(name, mono, { maxWidth: 200, size: 20, minSize: 16, maxLines: 2, lineHeight: 1.2 });
    expect(r.lines).toHaveLength(2);
    expect(r.overflow).toBe(false);
    expect(r.lines.every((l) => mono(l, r.size) <= 200)).toBe(true);
  });

  it('respects the height budget and reports overflow when nothing fits', () => {
    const r = fitText('a b c d e f g h', mono, { maxWidth: 10, size: 20, minSize: 18, maxLines: 2, maxHeight: 30, lineHeight: 1.2 });
    expect(r.overflow).toBe(true);
    expect(r.size).toBeLessThan(18);
    expect(r.lines.length).toBeLessThanOrEqual(2);
  });

  it('an 80-character input always ends up inside its box, even as a single word', () => {
    const scaled: Measure = (t, size) => t.length * size * 0.6;
    const o = { maxWidth: 320, size: 45.5, minSize: 24, maxLines: 2, maxHeight: 66, lineHeight: 1.02 };
    for (const text of ['A'.repeat(80), 'Nama Sangat Panjang '.repeat(4).trim().slice(0, 80)]) {
      for (const r of [fitText(text, scaled, o), fitParagraph(text, scaled, o)]) {
        expect(r.lines.length).toBeLessThanOrEqual(o.maxLines);
        expect(r.lines.length * r.size * o.lineHeight).toBeLessThanOrEqual(o.maxHeight + 0.01);
        r.lines.forEach((l) => expect(scaled(l, r.size)).toBeLessThanOrEqual(o.maxWidth + 0.01));
        expect(r.lines.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''));
      }
    }
  });

  it('paragraphs wrap at full size and shrink only when too tall', () => {
    const text = 'kata '.repeat(30).trim();
    const roomy = fitParagraph(text, mono, { maxWidth: 100, size: 10, minSize: 6, maxLines: 20, lineHeight: 1.4 });
    expect(roomy.size).toBe(10);
    const tight = fitParagraph(text, mono, { maxWidth: 100, size: 10, minSize: 6, maxLines: 20, maxHeight: 60, lineHeight: 1.4 });
    expect(tight.size).toBeLessThan(10);
    expect(tight.lines.length * tight.size * 1.4).toBeLessThanOrEqual(60.01);
  });
});
