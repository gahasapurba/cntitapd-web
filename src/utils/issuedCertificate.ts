/**
 * Certificates issued by a super admin: for the committee ('tenure') and free text ('custom').
 * The same file lives in cnt-it-apd-web and bapekkris-web. The wording per site is in posterBrand.ts.
 */
export interface CertificateSigner {
  name: string;
  title: string;
  /** Uploaded signature image; empty = blank line to sign by hand. */
  signatureUrl: string;
}

/** Everything printed on one certificate. */
export interface CertificateContent {
  id: string;
  /** Group name in the admin list and the page title, e.g. "Kepengurusan 2027". Not printed. */
  title: string;
  heading: string;
  intro: string;
  recipientName: string;
  opening: string;
  /** The large line, e.g. the position held. */
  highlight: string;
  closing: string;
  dateLine: string;
  /** false: no signature line, the verification QR alone proves authenticity. */
  withSignature: boolean;
  signers: CertificateSigner[];
}

export type CertificateKind = 'tenure' | 'custom';
export interface IssuedCertificate extends CertificateContent {
  batchId: string;
  kind: CertificateKind;
  tenureId: string | null;
  sortOrder: number;
  createdAt: string;
  revokedAt: string | null;
}

/** Same limits as the CHECKs in the database. */
export const CERT_LIMITS = { title: 120, heading: 60, intro: 80, recipientName: 80, opening: 120, highlight: 140, closing: 180, dateLine: 80 } as const;
/** Longest signer name and position that still print in full next to a second signer. */
export const SIGNER_LIMITS = { name: 40, title: 60 } as const;
export const MAX_RECIPIENTS = 300;
const ID_PREFIX = 'crt-';

/** Issued certificates and event certificates share one address; the id tells them apart. */
export const isIssuedCertificateId = (id: string) => id.startsWith(ID_PREFIX);

function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID(); // missing on plain http
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
/** Random and unguessable: whoever has the id can open the certificate. */
export const newCertificateId = () => `${ID_PREFIX}${uuid()}`;
export const newBatchId = () => `batch-${uuid()}`;

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Two spellings of one person: case and spacing do not matter. */
export const nameKey = (name: string) => squash(name).toLowerCase();

/** "A", "A dan B", "A, B, dan C" */
export const joinAnd = (items: string[]) =>
  items.length < 3 ? items.join(' dan ') : `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;

export interface Recipient { key: string; name: string; highlight: string; selected: boolean }

interface MemberLike { id: string; name: string; tenureId?: string | null; roleId?: string | null; divisionId?: string | null; sortOrder?: number }
interface RoleLike { id: string; name: string; level?: string | number | null; sortOrder?: number | null }
interface DivisionLike { id: string; name: string }

/**
 * One entry per person of a period, highest position first; someone with two positions gets one certificate
 * that names both. People who already hold a valid certificate of this period start unticked.
 */
export function tenureRecipients(tenureId: string, members: MemberLike[], roles: RoleLike[], divisions: DivisionLike[], issuedNames: ReadonlySet<string> = new Set()): Recipient[] {
  const role = new Map(roles.map((r) => [String(r.id), r]));
  const division = new Map(divisions.map((d) => [String(d.id), squash(d.name)]));
  const rank = (m: MemberLike) => Number(role.get(String(m.roleId))?.level ?? 99) || 99;
  const people = new Map<string, { name: string; positions: string[] }>();
  members
    .filter((m) => m.tenureId === tenureId && squash(m.name || ''))
    .sort((a, b) => rank(a) - rank(b)
      || Number(role.get(String(a.roleId))?.sortOrder ?? 0) - Number(role.get(String(b.roleId))?.sortOrder ?? 0)
      || (division.get(String(a.divisionId)) || '').localeCompare(division.get(String(b.divisionId)) || '', 'id')
      || Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
    .forEach((m) => {
      const position = squash([role.get(String(m.roleId))?.name || 'Pengurus', division.get(String(m.divisionId)) || ''].join(' '));
      const key = nameKey(m.name);
      const person = people.get(key) || { name: squash(m.name), positions: [] };
      if (!person.positions.includes(position)) person.positions.push(position);
      people.set(key, person);
    });
  return [...people].map(([key, p]) => ({ key, name: p.name, highlight: joinAnd(p.positions), selected: !issuedNames.has(key) }));
}

/**
 * Pasted list, one recipient per line. A second column (after a tab, "|" or ";", so a copy from Excel works)
 * replaces the large line for that person. Repeated lines are dropped and counted.
 */
export function parseRecipients(text: string): { recipients: Recipient[]; duplicates: number } {
  const seen = new Set<string>();
  const recipients: Recipient[] = [];
  let duplicates = 0;
  for (const line of text.split(/\r?\n/)) {
    const [first, ...rest] = line.split(/[\t|;]/);
    const name = squash(first || '');
    if (!name) continue;
    const highlight = squash(rest.join(' '));
    const key = `${nameKey(name)}|${highlight.toLowerCase()}`;
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    recipients.push({ key, name, highlight, selected: true });
  }
  return { recipients, duplicates };
}

export interface CertificateDraft extends Omit<CertificateContent, 'id' | 'recipientName'> { recipients: Recipient[] }

/** First problem that would make the database refuse the batch or print a broken certificate, or ''. */
export function draftProblem(d: CertificateDraft): string {
  const chosen = d.recipients.filter((r) => r.selected);
  if (squash(d.title).length < 3) return 'Isi nama kelompok sertifikat (minimal 3 karakter).';
  if (squash(d.heading).length < 3) return 'Isi judul sertifikat (minimal 3 karakter).';
  if (!chosen.length) return 'Pilih atau isi minimal satu penerima.';
  if (chosen.length > MAX_RECIPIENTS) return `Maksimal ${MAX_RECIPIENTS} penerima sekali terbit. Bagi menjadi beberapa kelompok.`;
  for (const r of chosen) {
    const name = squash(r.name);
    if (name.length < 2) return 'Ada penerima yang namanya kosong.';
    if (name.length > CERT_LIMITS.recipientName) return `Nama terlalu panjang (maksimal ${CERT_LIMITS.recipientName} karakter): ${name.slice(0, 40)}…`;
    if ((r.highlight || d.highlight).length > CERT_LIMITS.highlight) return `Teks besar untuk ${name} terlalu panjang (maksimal ${CERT_LIMITS.highlight} karakter).`;
    if (!squash(d.opening) && !squash(r.highlight || d.highlight) && !squash(d.closing)) return `Isi sertifikat untuk ${name} masih kosong.`;
  }
  if (d.withSignature && d.signers.some((s) => !squash(s.name))) return 'Isi nama setiap penanda tangan, atau pilih "Tanpa tanda tangan".';
  return '';
}

/** The content for one recipient, tidied the way it is stored. */
export function certificateFor(d: CertificateDraft, r: Recipient, id: string): CertificateContent {
  return {
    id, title: squash(d.title), heading: squash(d.heading), intro: squash(d.intro), recipientName: squash(r.name),
    opening: d.opening.trim(), highlight: squash(r.highlight || d.highlight), closing: d.closing.trim(), dateLine: squash(d.dateLine),
    withSignature: d.withSignature,
    signers: d.signers.map((s) => ({ name: squash(s.name), title: squash(s.title), signatureUrl: d.withSignature ? s.signatureUrl : '' }))
  };
}

export interface CertificateBatch { id: string; title: string; kind: CertificateKind; createdAt: string; items: IssuedCertificate[] }

/** Groups the list by issuance, newest first, keeping the order within a group. */
export function groupBatches(list: IssuedCertificate[]): CertificateBatch[] {
  const out = new Map<string, CertificateBatch>();
  for (const c of list) {
    const b = out.get(c.batchId) || { id: c.batchId, title: c.title, kind: c.kind, createdAt: c.createdAt, items: [] };
    b.items.push(c);
    out.set(c.batchId, b);
  }
  return [...out.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((b) => ({ ...b, items: b.items.slice().sort((x, y) => x.sortOrder - y.sortOrder) }));
}
