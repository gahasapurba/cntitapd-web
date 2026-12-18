import { describe, expect, it } from 'vitest';
import { signatureBox } from './certificateGenerator';

describe('signatureBox', () => {
  it('fits wide and tall images above the line without distortion', () => {
    for (const [w, h] of [[2000, 400], [300, 900], [100, 50], [4000, 4000]]) {
      const b = signatureBox(w, h);
      expect(b.width).toBeLessThanOrEqual(520.001);
      expect(b.height).toBeLessThanOrEqual(170.001);
      expect(b.width / b.height).toBeCloseTo(w / h, 5);
    }
  });
  it('falls back to the full box when the image has no size', () => {
    expect(signatureBox(0, 0)).toEqual({ width: 520, height: 170 });
  });
});
