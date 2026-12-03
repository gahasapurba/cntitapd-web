import { describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: {}, from: () => ({}), channel: () => ({}) }) }));
const { MEMBER_PUBLIC_COLUMNS, withoutWhatsapp } = await import('./supabase');

describe('privasi nomor WhatsApp pengurus', () => {
  it('kolom publik tidak memuat whatsapp', () => {
    expect(MEMBER_PUBLIC_COLUMNS.split(',')).not.toContain('whatsapp');
    expect(MEMBER_PUBLIC_COLUMNS.split(',')).toEqual(expect.arrayContaining(['id', 'name', 'image', 'role_id', 'division_id', 'tenure_id']));
  });
  it('salinan cache membuang whatsapp tanpa mengubah kolom lain', () => {
    const row = { id: 'm1', name: 'A', whatsapp: '0812', motto: 'x' };
    expect(withoutWhatsapp(row as never)).toEqual({ id: 'm1', name: 'A', motto: 'x' });
  });
});
