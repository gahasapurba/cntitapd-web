import { describe, expect, it } from 'vitest';
import { certificateFor, draftProblem, groupBatches, isIssuedCertificateId, joinAnd, newCertificateId, parseRecipients, tenureRecipients, type CertificateDraft, type IssuedCertificate } from './issuedCertificate';

const roles = [{ id: 'r1', name: 'Ketua', level: '1' }, { id: 'r5', name: 'Anggota Divisi', level: 5 }];
const divisions = [{ id: 'd1', name: 'Media' }, { id: 'd2', name: 'Acara' }];
const draft = (extra: Partial<CertificateDraft> = {}): CertificateDraft => ({
  title: 'Kelompok', heading: 'Sertifikat', intro: '', opening: 'atas', highlight: '', closing: '', dateLine: '', withSignature: true,
  signers: [{ name: 'A', title: '', signatureUrl: 'u' }], recipients: [{ key: 'a', name: ' Budi  Uji ', highlight: '', selected: true }], ...extra
});

describe('tenureRecipients', () => {
  const members = [
    { id: '1', name: 'Ana', tenureId: 't', roleId: 'r5', divisionId: 'd1' },
    { id: '2', name: 'Budi', tenureId: 't', roleId: 'r1', divisionId: null },
    { id: '3', name: ' ana ', tenureId: 't', roleId: 'r5', divisionId: 'd2' },
    { id: '4', name: 'Lain', tenureId: 'x', roleId: 'r1' },
    { id: '5', name: 'Tanpa Role', tenureId: 't', roleId: null }
  ];
  it('gives one entry per person, highest position first, with every position', () => {
    const r = tenureRecipients('t', members, roles, divisions);
    expect(r.map((x) => [x.name, x.highlight])).toEqual([['Budi', 'Ketua'], ['ana', 'Anggota Divisi Acara dan Anggota Divisi Media'], ['Tanpa Role', 'Pengurus']]);
  });
  it('unticks people who already hold one', () => {
    expect(tenureRecipients('t', members, roles, divisions, new Set(['ana'])).map((x) => x.selected)).toEqual([true, false, true]);
  });
});

describe('parseRecipients', () => {
  it('reads names, a second column, and drops blanks and repeats', () => {
    const { recipients, duplicates } = parseRecipients('Ana\r\n\n Budi | Juara 1 \nana\nCitra\tJuara 2\nBudi;Juara 3');
    expect(recipients.map((r) => [r.name, r.highlight])).toEqual([['Ana', ''], ['Budi', 'Juara 1'], ['Citra', 'Juara 2'], ['Budi', 'Juara 3']]);
    expect(duplicates).toBe(1);
  });
});

describe('draftProblem', () => {
  it('accepts a complete draft and names the first problem otherwise', () => {
    expect(draftProblem(draft())).toBe('');
    expect(draftProblem(draft({ recipients: [] }))).toMatch(/penerima/);
    expect(draftProblem(draft({ opening: ' ' }))).toMatch(/masih kosong/);
    expect(draftProblem(draft({ signers: [{ name: '', title: '', signatureUrl: '' }] }))).toMatch(/penanda tangan/);
    expect(draftProblem(draft({ withSignature: false, signers: [{ name: '', title: '', signatureUrl: '' }] }))).toBe('');
    expect(draftProblem(draft({ recipients: [{ key: 'a', name: 'x'.repeat(81), highlight: '', selected: true }] }))).toMatch(/terlalu panjang/);
    expect(draftProblem(draft({ recipients: Array.from({ length: 301 }, (_, i) => ({ key: `${i}`, name: `N ${i}`, highlight: '', selected: true })) }))).toMatch(/Maksimal 300/);
  });
});

describe('certificateFor', () => {
  it('tidies names, prefers the personal text and drops signatures when they are off', () => {
    const c = certificateFor(draft({ withSignature: false, highlight: 'Umum' }), { key: 'a', name: ' Budi  Uji ', highlight: 'Juara 1', selected: true }, 'crt-x');
    expect([c.recipientName, c.highlight, c.signers[0].signatureUrl]).toEqual(['Budi Uji', 'Juara 1', '']);
  });
});

describe('ids, words and groups', () => {
  it('makes ids the database accepts', () => {
    expect(newCertificateId()).toMatch(/^crt-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect([isIssuedCertificateId('crt-1'), isIssuedCertificateId('sub-1')]).toEqual([true, false]);
  });
  it('joins with "dan"', () => {
    expect([joinAnd(['A']), joinAnd(['A', 'B']), joinAnd(['A', 'B', 'C'])]).toEqual(['A', 'A dan B', 'A, B, dan C']);
  });
  it('groups by issuance, newest first', () => {
    const c = (id: string, batchId: string, createdAt: string, sortOrder: number) => ({ id, batchId, createdAt, sortOrder, title: batchId, kind: 'custom' }) as IssuedCertificate;
    const g = groupBatches([c('1', 'a', '2026-01-01', 1), c('2', 'b', '2026-02-01', 0), c('3', 'a', '2026-01-01', 0)]);
    expect(g.map((b) => [b.id, b.items.map((i) => i.id)])).toEqual([['b', ['2']], ['a', ['3', '1']]]);
  });
});
