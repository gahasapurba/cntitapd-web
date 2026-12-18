import { describe, expect, it } from 'vitest';
import { checkInKeyFields, checkInKeyLabel } from './selfCheckInText';

describe('self check-in text', () => {
  it('names what the participant has to type', () => {
    expect(checkInKeyLabel({ mode: 'rsvp', keyLabels: [] })).toBe('Nama lengkap saat RSVP atau ID pendaftaran');
    expect(checkInKeyLabel({ mode: 'form', keyLabels: ['NIP'] })).toBe('NIP atau ID pendaftaran');
    expect(checkInKeyLabel({ mode: 'form', keyLabels: [] })).toBe('ID pendaftaran');
  });
  it('finds NIP and search-index questions', () => {
    expect(checkInKeyFields([{ label: 'Nama' }, { label: 'NIP Pegawai' }, { label: 'Email', isSearchIndex: true }, { label: 'Panitipan' }])).toEqual(['Email', 'NIP Pegawai']);
    expect(checkInKeyFields(null)).toEqual([]);
  });
});
