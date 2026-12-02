import { describe, expect, it } from 'vitest';
import { collectFieldErrors, passwordChangeSchema } from './schemas';

const ok = { currentPassword: 'lama-123456', newPassword: 'BaruSekali2026', confirmPassword: 'BaruSekali2026' };

describe('passwordChangeSchema', () => {
  it('accepts a valid change', () => {
    expect(collectFieldErrors(passwordChangeSchema, ok)).toEqual({});
  });
  it('requires the current password', () => {
    expect(collectFieldErrors(passwordChangeSchema, { ...ok, currentPassword: '' })).toHaveProperty('currentPassword');
  });
  it('rejects short or letter-only/digit-only passwords', () => {
    for (const p of ['Abc12345', 'hanyahurufsaja', '12345678901']) {
      expect(collectFieldErrors(passwordChangeSchema, { ...ok, newPassword: p, confirmPassword: p })).toHaveProperty('newPassword');
    }
  });
  it('rejects reusing the current password and a mismatched confirmation', () => {
    expect(collectFieldErrors(passwordChangeSchema, { ...ok, newPassword: ok.currentPassword, confirmPassword: ok.currentPassword }).newPassword).toMatch(/berbeda/);
    expect(collectFieldErrors(passwordChangeSchema, { ...ok, confirmPassword: 'lain12345678' }).confirmPassword).toMatch(/tidak sama/);
  });
});
