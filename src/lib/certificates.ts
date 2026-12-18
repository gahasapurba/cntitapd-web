// Certificates issued by super admins (table `certificates`). The same file lives in cnt-it-apd-web and bapekkris-web.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CertificateContent, CertificateKind, CertificateSigner, IssuedCertificate } from '../utils/issuedCertificate';
import { supabase } from './supabase';

const db = supabase as unknown as SupabaseClient; // the table is not in the generated types

interface Row {
  id: string; batch_id: string; kind: string; tenure_id: string | null; title: string; heading: string; intro: string; recipient_name: string;
  opening: string; highlight: string; closing: string; date_line: string; with_signature: boolean; signers: unknown; sort_order: number; created_at: string; revoked_at: string | null;
}
type PublicRow = Omit<Row, 'batch_id' | 'kind' | 'tenure_id' | 'sort_order' | 'revoked_at'> & { status: string };

const signersFromDb = (v: unknown): CertificateSigner[] =>
  (Array.isArray(v) ? v : []).map((s) => ({ name: String(s?.name || ''), title: String(s?.title || ''), signatureUrl: String(s?.signatureUrl || '') }));

const contentFromDb = (r: Row | PublicRow): CertificateContent => ({
  id: r.id, title: r.title, heading: r.heading, intro: r.intro, recipientName: r.recipient_name, opening: r.opening, highlight: r.highlight,
  closing: r.closing, dateLine: r.date_line, withSignature: r.with_signature !== false, signers: signersFromDb(r.signers)
});
const fromDb = (r: Row): IssuedCertificate => ({
  ...contentFromDb(r), batchId: r.batch_id, kind: r.kind === 'tenure' ? 'tenure' : 'custom', tenureId: r.tenure_id, sortOrder: r.sort_order, createdAt: r.created_at, revokedAt: r.revoked_at
});

/** Public: one certificate by its id. null = unknown id; 'revoked' carries no name. */
export async function fetchIssuedCertificate(id: string): Promise<{ status: 'issued' | 'revoked'; certificate: CertificateContent; issuedAt: string | null } | null> {
  const { data, error } = await db.rpc('get_issued_certificate', { p_id: id });
  if (error) throw new Error(error.message);
  const r = (data as PublicRow[] | null)?.[0];
  return r ? { status: r.status === 'issued' ? 'issued' : 'revoked', certificate: contentFromDb(r), issuedAt: r.created_at } : null;
}

/** Everything issued so far, newest first (super admin). */
export async function fetchCertificates(): Promise<IssuedCertificate[]> {
  const out: IssuedCertificate[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('certificates').select('*').order('created_at', { ascending: false }).order('id').range(from, from + 999);
    if (error) throw new Error(`Gagal memuat sertifikat: ${error.message}`);
    out.push(...((data || []) as Row[]).map(fromDb));
    if (!data || data.length < 1000) return out;
  }
}

/** Issues one group. All rows are stored together, or none. */
export async function issueCertificates(list: CertificateContent[], group: { batchId: string; kind: CertificateKind; tenureId: string | null }): Promise<void> {
  const { error } = await db.from('certificates').insert(list.map((c, i) => ({
    id: c.id, batch_id: group.batchId, kind: group.kind, tenure_id: group.tenureId, title: c.title, heading: c.heading, intro: c.intro, recipient_name: c.recipientName,
    opening: c.opening, highlight: c.highlight, closing: c.closing, date_line: c.dateLine, with_signature: c.withSignature, signers: c.signers, sort_order: i
  })));
  if (error) throw new Error(`Gagal menerbitkan sertifikat: ${error.message}`);
}

/** Revokes one certificate, or makes a revoked one valid again. Returns the stored date. */
export async function setCertificateRevoked(id: string, revoked: boolean): Promise<string | null> {
  const revokedAt = revoked ? new Date().toISOString() : null;
  const { error } = await db.from('certificates').update({ revoked_at: revokedAt }).eq('id', id);
  if (error) throw new Error(`Gagal mengubah sertifikat: ${error.message}`);
  return revokedAt;
}

/** Only revoked certificates can be deleted (enforced by the database). */
export async function deleteCertificate(id: string): Promise<void> {
  const { error } = await db.from('certificates').delete().eq('id', id);
  if (error) throw new Error(`Gagal menghapus sertifikat: ${error.message}`);
}
