// Motto/nilai Bank Mandiri yang dipakai Kudos (menggantikan AKHLAK sejak 9 Des 2026; penjelasan disetujui
// pemilik). Satu-satunya kategori Kudos yang diterima database (submit_kudos, migrasi 20261209030000).
// tone = warna palet (token --palette-*), hex = warna yang sama untuk kanvas (kartu kudos, sertifikat).
export const CORE_VALUES = [
  { value: 'Akrab', description: 'Saling mengenal, peduli, dan mendukung satu sama lain', tone: 'blue', hex: '#2f6fd6' },
  { value: 'Kompak', description: 'Solid bergerak bersama dan saling melengkapi menuju satu tujuan', tone: 'teal', hex: '#14a38b' },
  { value: 'Melesat', description: 'Terus berinovasi dan bertumbuh cepat untuk hasil terbaik', tone: 'amber', hex: '#f4b400' }
] as const;

export type CoreValueTone = (typeof CORE_VALUES)[number]['tone'];
export const DEFAULT_CORE_VALUE = 'Akrab';
export const MOTTO = CORE_VALUES.map((v) => v.value).join(', ');
export const CORE_VALUE_HEX = CORE_VALUES.map((v) => v.hex);

/** Palette tone of a value name ("Kompak" -> 'teal'); null for anything else. */
export function coreValueTone(value: string | null | undefined): CoreValueTone | null {
  return CORE_VALUES.find((v) => v.value === value)?.tone ?? null;
}
