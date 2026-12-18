// Admin > Sertifikat: certificates for the committee and free-text ones. Super admins only.
// The same file lives in cnt-it-apd-web and bapekkris-web; looks come from ./kit, wording from posterBrand.ts.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Ban, ChevronDown, ChevronLeft, ChevronRight, Copy, Eye, FileDown, MessageCircle, Plus, RefreshCw, RotateCcw, Trash2, Upload, Users, X } from 'lucide-react';
import { deleteCertificate, fetchCertificates, issueCertificates, setCertificateRevoked } from '../../lib/certificates';
import { deleteMediaFromCloud, uploadMediaToCloud } from '../../lib/supabase';
import { SignatureLoadError, drawIssuedCertificate, issuedCertificateFileName, issuedCertificatesPdf } from '../../utils/certificateGenerator';
import { verificationUrl } from '../../utils/certificateLink';
import { formatToIndonesianDate, toWibIsoDate } from '../../utils/dateUtils';
import {
  CERT_LIMITS, SIGNER_LIMITS, certificateFor, draftProblem, groupBatches, nameKey, newBatchId, newCertificateId, parseRecipients, tenureRecipients,
  type CertificateBatch, type CertificateContent, type CertificateDraft, type CertificateKind, type CertificateSigner, type IssuedCertificate, type Recipient
} from '../../utils/issuedCertificate';
import { POSTER_BRAND } from '../../utils/posterBrand';
import { useAdminPortal } from '../AdminPortalContext';
import { AreaField, BOX, Button, ButtonLink, Empty, ErrorNote, FilePick, Panel, RowInput, STRONG, SelectField, Tag, TextField, cn, formatWaPhone, useConfirm } from './kit';

interface SignerDraft { name: string; title: string; signatureUrl: string; file: File | null; /** Object URL of `file`, or the stored address. */ preview: string }
interface Draft extends Omit<CertificateDraft, 'signers'> { kind: CertificateKind; tenureId: string; signers: SignerDraft[]; pasted: string }
interface TenureLike { id: string; title: string; code?: string | null; isActive?: boolean }
interface MemberLike { id: string; name: string; tenureId?: string | null; roleId?: string | null; divisionId?: string | null; sortOrder?: number; whatsapp?: string | null }

const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;
const blankSigner = (): SignerDraft => ({ name: '', title: '', signatureUrl: '', file: null, preview: '' });
const dateLabel = (iso: string) => formatToIndonesianDate(toWibIsoDate(new Date(iso)));

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function CertificatesTab() {
  const { activeTab, isSuperAdmin } = useAdminPortal();
  return activeTab === 'certificates' && isSuperAdmin ? <Certificates /> : null;
}

function Certificates() {
  const portal = useAdminPortal();
  const { showToast } = portal;
  const tenures = (portal.tenures || []) as TenureLike[];
  const members = (portal.members || []) as MemberLike[];
  const [list, setList] = useState<IssuedCertificate[]>([]);
  const [state, setState] = useState<'loading' | 'idle' | 'error'>('loading');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openBatch, setOpenBatch] = useState('');
  const [busy, setBusy] = useState<{ batchId: string; done: number; total: number } | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    setState('loading');
    try {
      setList(await fetchCertificates());
      setState('idle');
    } catch (err) {
      setError((err as Error).message);
      setState('error');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const batches = useMemo(() => groupBatches(list), [list]);
  const phones = useMemo(() => new Map(members.filter((m) => m.whatsapp).map((m) => [nameKey(m.name), formatWaPhone(m.whatsapp || '')])), [members]);
  const issuedNames = (tenureId: string) => new Set(list.filter((c) => c.kind === 'tenure' && c.tenureId === tenureId && !c.revokedAt).map((c) => nameKey(c.recipientName)));

  const tenureFields = (tenureId: string) => {
    const t = tenures.find((x) => x.id === tenureId);
    const period = t?.code || t?.title || '';
    return {
      tenureId, title: t?.title || 'Kepengurusan', closing: period ? `pada masa kepengurusan ${period}` : '',
      recipients: tenureRecipients(tenureId, members, portal.tenureRoles as never[], portal.divisions as never[], issuedNames(tenureId))
    };
  };
  const start = (kind: CertificateKind) => {
    // The last signer is usually the next one too
    const last = batches[0]?.items[0];
    const signers = last?.signers.map((s) => ({ ...s, file: null, preview: s.signatureUrl })) || [];
    const base = { kind, intro: 'Diberikan dengan hormat kepada', dateLine: formatToIndonesianDate(toWibIsoDate()), withSignature: last?.withSignature ?? true, signers: signers.length ? signers : [blankSigner()], pasted: '' };
    if (kind === 'custom') setDraft({ ...base, tenureId: '', title: '', heading: '', opening: '', highlight: '', closing: '', recipients: [] });
    else setDraft({ ...base, heading: 'Sertifikat penghargaan', opening: POSTER_BRAND.tenureOpening, highlight: '', ...tenureFields((tenures.find((t) => t.isActive) || tenures[0])?.id || '') });
  };

  const discard = async () => {
    if (await confirm({ title: 'Tutup tanpa menerbitkan?', message: 'Isian yang belum diterbitkan akan hilang.', confirmLabel: 'Ya, tutup', danger: true })) setDraft(null);
  };

  const issue = async (d: Draft): Promise<void> => {
    const chosen = d.recipients.filter((r) => r.selected);
    if (!await confirm({
      title: `Terbitkan ${chosen.length} sertifikat?`,
      message: 'Setelah terbit, isinya tidak bisa diubah. Bila ada yang keliru, sertifikat itu dicabut lalu diterbitkan lagi.',
      confirmLabel: 'Terbitkan'
    })) return;
    const uploaded: string[] = [];
    try {
      const signers: CertificateSigner[] = [];
      for (const s of d.signers) {
        let signatureUrl = s.signatureUrl;
        if (d.withSignature && s.file) { signatureUrl = await uploadMediaToCloud(s.file, 'assets'); uploaded.push(signatureUrl); }
        signers.push({ name: s.name, title: s.title, signatureUrl });
      }
      const batchId = newBatchId();
      await issueCertificates(chosen.map((r) => certificateFor({ ...d, signers }, r, newCertificateId())), { batchId, kind: d.kind, tenureId: d.tenureId || null });
      setDraft(null);
      setOpenBatch(batchId);
      showToast(`${chosen.length} sertifikat berhasil diterbitkan.`);
      await load();
    } catch (err) {
      uploaded.forEach((url) => { deleteMediaFromCloud(url); }); // nothing refers to them
      throw err;
    }
  };

  const fail = (err: unknown) => showToast(err instanceof SignatureLoadError ? 'Gambar tanda tangan belum bisa dimuat. Periksa koneksi lalu coba lagi.' : (err as Error).message || 'Gagal. Coba lagi.', 'error');

  const downloadBatch = async (b: CertificateBatch) => {
    const valid = b.items.filter((c) => !c.revokedAt);
    setBusy({ batchId: b.id, done: 0, total: valid.length });
    try {
      const blob = await issuedCertificatesPdf(valid, (done) => setBusy({ batchId: b.id, done, total: valid.length }));
      saveBlob(blob, issuedCertificateFileName({ title: b.title, recipientName: 'semua' }, 'pdf'));
    } catch (err) { fail(err); } finally { setBusy(null); }
  };
  const downloadOne = async (c: IssuedCertificate) => {
    try { saveBlob(await issuedCertificatesPdf([c]), issuedCertificateFileName(c, 'pdf')); } catch (err) { fail(err); }
  };
  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); showToast(done); } catch { showToast('Browser menolak menyalin. Coba lagi.', 'error'); }
  };

  const revoke = async (c: IssuedCertificate) => {
    const next = !c.revokedAt;
    if (next && !await confirm({ title: 'Cabut sertifikat ini?', message: `Tautan dan QR sertifikat ${c.recipientName} akan menyatakan sertifikat tidak berlaku. Pencabutan bisa dibatalkan.`, confirmLabel: 'Ya, cabut', danger: true })) return;
    try {
      const revokedAt = await setCertificateRevoked(c.id, next);
      setList((prev) => prev.map((x) => (x.id === c.id ? { ...x, revokedAt } : x)));
      showToast(next ? 'Sertifikat dicabut.' : 'Sertifikat berlaku kembali.');
    } catch (err) { fail(err); }
  };
  const remove = async (c: IssuedCertificate) => {
    if (!await confirm({ title: 'Hapus sertifikat ini?', message: `Sertifikat ${c.recipientName} (${c.title}) dihapus permanen dan tautannya tidak dikenal lagi.`, confirmLabel: 'Ya, hapus', danger: true })) return;
    try {
      await deleteCertificate(c.id);
      const rest = list.filter((x) => x.id !== c.id);
      setList(rest);
      const inUse = new Set(rest.flatMap((x) => x.signers.map((s) => s.signatureUrl)));
      c.signers.forEach((s) => { if (s.signatureUrl && !inUse.has(s.signatureUrl)) deleteMediaFromCloud(s.signatureUrl); });
      showToast('Sertifikat dihapus.');
    } catch (err) { fail(err); }
  };

  return (
    <Panel id="admin-certificates" title="Sertifikat"
      description="Terbitkan sertifikat untuk pengurus satu periode, atau sertifikat custom dengan tulisan bebas. Penerima membuka tautannya tanpa login, lalu mengunduh PDF atau PNG. Sertifikat kehadiran acara diatur di form acara."
      actions={<Button size="sm" variant="secondary" onClick={load} loading={state === 'loading'} icon={<RefreshCw size={15} aria-hidden="true" />}>Muat ulang</Button>}>
      {confirmDialog}
      {state === 'error' && <ErrorNote>{error}</ErrorNote>}

      {draft ? (
        <Composer draft={draft} setDraft={setDraft as (next: (d: Draft) => Draft) => void} tenures={tenures} onTenure={(id) => setDraft({ ...draft, ...tenureFields(id) })} onIssue={issue} onClose={discard} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <StartCard icon={<Users size={20} aria-hidden="true" />} title="Sertifikat kepengurusan" text="Nama dan jabatan terisi dari data pengurus periode yang dipilih." disabled={state !== 'idle' || tenures.length === 0} onClick={() => start('tenure')} />
          <StartCard icon={<Plus size={20} aria-hidden="true" />} title="Sertifikat custom" text="Tulisan bebas, untuk satu orang atau satu daftar nama sekaligus." disabled={state !== 'idle'} onClick={() => start('custom')} />
        </div>
      )}

      <section aria-labelledby="admin-cert-list" className="flex flex-col gap-3">
        <h3 id="admin-cert-list" className={cn('m-0 text-[1.02rem] text-ink', STRONG)}>Sudah terbit ({list.filter((c) => !c.revokedAt).length})</h3>
        {batches.length === 0 && state !== 'error' && <Empty>{state === 'loading' ? 'Memuat sertifikat…' : 'Belum ada sertifikat yang diterbitkan.'}</Empty>}
        {batches.map((b) => {
          const valid = b.items.filter((c) => !c.revokedAt);
          const open = openBatch === b.id;
          return (
            <div key={b.id} data-batch={b.id} className={cn('border border-line', BOX)}>
              <div className="flex flex-col gap-3 p-4">
                <div className="min-w-0">
                  <p className={cn('m-0 break-words text-ink', STRONG)}>{b.title}</p>
                  <p className="m-0 mt-1 text-[0.84rem] text-muted">{b.kind === 'tenure' ? 'Kepengurusan' : 'Custom'} · terbit {dateLabel(b.createdAt)} · {valid.length} berlaku{valid.length < b.items.length ? ` · ${b.items.length - valid.length} dicabut` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpenBatch(open ? '' : b.id)} icon={<ChevronDown size={15} aria-hidden="true" className={open ? 'rotate-180' : undefined} />}>{open ? 'Tutup daftar' : 'Lihat penerima'}</Button>
                  <Button size="sm" variant="secondary" disabled={!valid.length || Boolean(busy)} onClick={() => downloadBatch(b)} icon={<FileDown size={15} aria-hidden="true" />}>{busy?.batchId === b.id ? `Membuat ${busy.done}/${busy.total}…` : 'PDF semua'}</Button>
                  <Button size="sm" variant="secondary" disabled={!valid.length} onClick={() => copy(valid.map((c) => `${c.recipientName}\t${verificationUrl(c.id)}`).join('\n'), `${valid.length} nama dan tautan disalin. Bisa ditempel ke Excel.`)} icon={<Copy size={15} aria-hidden="true" />}>Salin semua tautan</Button>
                </div>
              </div>
              {open && (
                <ul aria-label={`Penerima ${b.title}`} className="m-0 flex list-none flex-col divide-y divide-line border-t border-line p-0">
                  {b.items.map((c) => {
                    const link = verificationUrl(c.id);
                    const text = `Halo ${c.recipientName}, berikut sertifikat Anda: ${c.title}.\n${link}`;
                    return (
                      <li key={c.id} className="flex flex-col gap-2 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0">
                          <p className={cn('m-0 flex flex-wrap items-center gap-2 break-words text-ink', STRONG)}>{c.recipientName}{c.revokedAt && <Tag tone="danger">Dicabut</Tag>}</p>
                          {c.highlight && <p className="m-0 text-[0.84rem] text-muted">{c.highlight}</p>}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          {c.revokedAt ? (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => revoke(c)} aria-label={`Batalkan pencabutan ${c.recipientName}`} icon={<RotateCcw size={15} aria-hidden="true" />}>Batalkan pencabutan</Button>
                              <Button size="sm" variant="ghost" onClick={() => remove(c)} aria-label={`Hapus sertifikat ${c.recipientName}`} icon={<Trash2 size={15} aria-hidden="true" />}>Hapus</Button>
                            </>
                          ) : (
                            <>
                              <ButtonLink size="sm" variant="ghost" href={link} target="_blank" rel="noopener noreferrer" aria-label={`Buka sertifikat ${c.recipientName}`} icon={<Eye size={15} aria-hidden="true" />}>Buka</ButtonLink>
                              <Button size="sm" variant="ghost" onClick={() => downloadOne(c)} aria-label={`PDF ${c.recipientName}`} icon={<FileDown size={15} aria-hidden="true" />}>PDF</Button>
                              <Button size="sm" variant="ghost" onClick={() => copy(link, 'Tautan disalin.')} aria-label={`Salin tautan ${c.recipientName}`} icon={<Copy size={15} aria-hidden="true" />}>Tautan</Button>
                              <ButtonLink size="sm" variant="ghost" href={`https://wa.me/${(c.kind === 'tenure' && phones.get(nameKey(c.recipientName))) || ''}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" aria-label={`Kirim lewat WhatsApp ke ${c.recipientName}`} icon={<MessageCircle size={15} aria-hidden="true" />}>WhatsApp</ButtonLink>
                              <Button size="sm" variant="ghost" onClick={() => revoke(c)} aria-label={`Cabut sertifikat ${c.recipientName}`} icon={<Ban size={15} aria-hidden="true" />}>Cabut</Button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </section>
    </Panel>
  );
}

function StartCard({ icon, title, text, disabled, onClick }: { icon: React.ReactNode; title: string; text: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cn('flex cursor-pointer items-start gap-3 border border-line bg-surface p-4 text-left [font:inherit] text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:opacity-55', BOX)}>
      <span className="mt-0.5 shrink-0 text-muted">{icon}</span>
      <span className="min-w-0"><span className={cn('block', STRONG)}>{title}</span><span className="mt-0.5 block text-[0.86rem] leading-snug text-muted">{text}</span></span>
    </button>
  );
}

function Composer({ draft, setDraft, tenures, onTenure, onIssue, onClose }: {
  draft: Draft; setDraft: (next: (d: Draft) => Draft) => void; tenures: TenureLike[]; onTenure: (id: string) => void; onIssue: (d: Draft) => Promise<void>; onClose: () => void;
}) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [at, setAt] = useState(0);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setSigner = (i: number, patch: Partial<SignerDraft>) => setDraft((d) => ({ ...d, signers: d.signers.map((s, n) => (n === i ? { ...s, ...patch } : s)) }));
  const setRecipient = (key: string, patch: Partial<Recipient>) => setDraft((d) => ({ ...d, recipients: d.recipients.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const tenure = draft.kind === 'tenure';
  const chosen = draft.recipients.filter((r) => r.selected);
  const duplicates = useMemo(() => (tenure ? 0 : parseRecipients(draft.pasted).duplicates), [tenure, draft.pasted]);
  const index = Math.min(at, Math.max(0, chosen.length - 1));
  const person: Recipient = chosen[index] || { key: '', name: 'Nama Penerima', highlight: tenure ? 'Jabatan' : '', selected: true };
  const preview = certificateFor({ ...draft, signers: draft.signers.map((s) => ({ name: s.name, title: s.title, signatureUrl: s.preview })) }, person, 'crt-00000000-0000-4000-8000-000000000000');

  const pickSignature = (i: number, file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setError('Gambar tanda tangan harus PNG, JPG, atau WebP.'); return; }
    if (file.size > MAX_SIGNATURE_BYTES) { setError('Ukuran gambar tanda tangan maksimal 2 MB.'); return; }
    setError('');
    setSigner(i, { file, preview: URL.createObjectURL(file) });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = draftProblem(draft);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try { await onIssue(draft); } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };
  const legend = cn('mb-3 p-0 text-[0.95rem] text-ink', STRONG);
  const group = cn('m-0 min-w-0 border border-line bg-surface p-4', BOX);

  return (
    <form onSubmit={submit} noValidate aria-label={tenure ? 'Sertifikat kepengurusan baru' : 'Sertifikat custom baru'} className={cn('flex min-w-0 flex-col gap-5 border border-line bg-subtle p-4 sm:p-5', BOX)}>
      <div className="flex items-center justify-between gap-3">
        <h3 className={cn('m-0 text-[1.05rem] text-ink', STRONG)}>{tenure ? 'Sertifikat kepengurusan baru' : 'Sertifikat custom baru'}</h3>
        <Button size="sm" variant="ghost" onClick={onClose} disabled={saving} icon={<X size={16} aria-hidden="true" />}>Tutup</Button>
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className={group}>
            <legend className="sr-only">Isi sertifikat</legend>
            <p className={legend} aria-hidden="true">1. Isi sertifikat</p>
            <div className="grid gap-4">
              {tenure && (
                <SelectField id="cert-tenure" label="Periode kepengurusan" value={draft.tenureId} onChange={(id) => { onTenure(id); setAt(0); }}>
                  {tenures.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </SelectField>
              )}
              <TextField id="cert-title" label="Nama kelompok" required hint="Untuk daftar di bawah dan judul halaman sertifikat. Tidak dicetak." placeholder="Mis. Pemenang Lomba Yel-yel 2026" maxLength={CERT_LIMITS.title} value={draft.title} onChange={(title) => set({ title })} />
              <TextField id="cert-heading" label="Judul sertifikat" required placeholder="Mis. Sertifikat Penghargaan" maxLength={CERT_LIMITS.heading} value={draft.heading} onChange={(heading) => set({ heading })} />
              <TextField id="cert-intro" label="Teks di atas nama" maxLength={CERT_LIMITS.intro} value={draft.intro} onChange={(intro) => set({ intro })} />
              <AreaField id="cert-opening" label="Kalimat pembuka" placeholder="Mis. atas prestasinya sebagai" maxLength={CERT_LIMITS.opening} value={draft.opening} onChange={(opening) => set({ opening })} />
              {tenure
                ? <p className="m-0 text-[0.86rem] text-muted">Setelah kalimat pembuka, jabatan tiap orang dicetak besar. Jabatan bisa diubah di daftar penerima.</p>
                : <TextField id="cert-highlight" label="Teks besar" placeholder="Mis. Juara 1 Lomba Yel-yel" maxLength={CERT_LIMITS.highlight} value={draft.highlight} onChange={(highlight) => set({ highlight })} />}
              <AreaField id="cert-closing" label="Kalimat penutup" maxLength={CERT_LIMITS.closing} value={draft.closing} onChange={(closing) => set({ closing })} />
              <TextField id="cert-date" label="Tanggal" hint="Bebas ditulis, mis. Jakarta, 31 Desember 2026" maxLength={CERT_LIMITS.dateLine} value={draft.dateLine} onChange={(dateLine) => set({ dateLine })} />
            </div>
          </fieldset>

          <fieldset className={group}>
            <legend className="sr-only">Penanda tangan</legend>
            <p className={legend} aria-hidden="true">2. Penanda tangan</p>
            <div className="grid gap-4">
              <SelectField id="cert-mode" label="Tanda tangan di sertifikat" value={draft.withSignature ? 'with' : 'without'} onChange={(v) => set({ withSignature: v === 'with' })}
                hint={draft.withSignature ? 'Tanpa gambar, garis dibiarkan kosong untuk ditandatangani manual.' : 'Tanpa garis tanda tangan. Keaslian dibuktikan lewat QR verifikasi.'}>
                <option value="with">Pakai tanda tangan</option>
                <option value="without">Tanpa tanda tangan</option>
              </SelectField>
              {draft.signers.map((s, i) => (
                <div key={i} className={cn('grid gap-3', i > 0 && 'border-t border-line pt-4')}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField id={`cert-signer-${i}`} label={`${draft.withSignature ? 'Nama penanda tangan' : 'Nama penerbit'}${draft.signers.length > 1 ? ` ${i + 1}` : ''}`} required={draft.withSignature}
                      hint={draft.withSignature ? undefined : `Kosongkan untuk memakai “${POSTER_BRAND.defaultSigner}”`} maxLength={SIGNER_LIMITS.name} value={s.name} onChange={(name) => setSigner(i, { name })} />
                    <TextField id={`cert-signer-title-${i}`} label={`Jabatan${draft.signers.length > 1 ? ` ${i + 1}` : ''}`} maxLength={SIGNER_LIMITS.title} value={s.title} onChange={(title) => setSigner(i, { title })} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {draft.withSignature && s.preview && <img src={s.preview} alt={`Pratinjau tanda tangan ${i + 1}`} className={cn('h-14 w-auto max-w-40 border border-line bg-[#ffffff] object-contain p-1', BOX)} />}
                    {draft.withSignature && <FilePick label={s.preview ? `Ganti gambar ${i + 1}` : `Unggah tanda tangan ${i + 1}`} icon={<Upload size={15} aria-hidden="true" />} onChange={(e) => { pickSignature(i, e.target.files?.[0]); e.target.value = ''; }} />}
                    {draft.withSignature && s.preview && <Button size="sm" variant="ghost" onClick={() => setSigner(i, { file: null, preview: '', signatureUrl: '' })}>Hapus gambar {i + 1}</Button>}
                    {i > 0 && <Button size="sm" variant="ghost" onClick={() => set({ signers: draft.signers.slice(0, 1) })} icon={<Trash2 size={15} aria-hidden="true" />}>Hapus penanda tangan 2</Button>}
                  </div>
                </div>
              ))}
              {draft.signers.length < 2 && <div><Button size="sm" variant="secondary" onClick={() => set({ signers: [...draft.signers, blankSigner()] })} icon={<Plus size={15} aria-hidden="true" />}>Tambah penanda tangan kedua</Button></div>}
            </div>
          </fieldset>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className={group}>
            <legend className="sr-only">Penerima</legend>
            <p className={legend} aria-hidden="true">3. Penerima ({chosen.length})</p>
            {tenure ? (
              draft.recipients.length === 0 ? <Empty>Periode ini belum punya data pengurus.</Empty> : (
                <div className="grid gap-3">
                  <p className="m-0 text-[0.86rem] text-muted">Hilangkan centang untuk orang yang tidak diberi. Yang sudah punya sertifikat periode ini tidak dicentang. Perubahan di sini tidak mengubah data pengurus.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => set({ recipients: draft.recipients.map((r) => ({ ...r, selected: true })) })}>Pilih semua</Button>
                    <Button size="sm" variant="secondary" onClick={() => set({ recipients: draft.recipients.map((r) => ({ ...r, selected: false })) })}>Kosongkan pilihan</Button>
                  </div>
                  <ul aria-label="Daftar penerima" className={cn('m-0 flex max-h-[30rem] list-none flex-col divide-y divide-line overflow-y-auto border border-line p-0', BOX)}>
                    {draft.recipients.map((r, i) => (
                      <li key={r.key} className="flex items-start gap-3 px-3 py-3">
                        <input type="checkbox" checked={r.selected} onChange={(e) => setRecipient(r.key, { selected: e.target.checked })} aria-label={`Terbitkan untuk penerima ${i + 1}: ${r.name}`} className="mt-3 size-[18px] shrink-0 cursor-pointer" />
                        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
                          <RowInput label={`Nama penerima ${i + 1}`} value={r.name} maxLength={CERT_LIMITS.recipientName} disabled={!r.selected} onChange={(name) => setRecipient(r.key, { name })} />
                          <RowInput label={`Jabatan penerima ${i + 1}`} value={r.highlight} maxLength={CERT_LIMITS.highlight} disabled={!r.selected} onChange={(highlight) => setRecipient(r.key, { highlight })} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            ) : (
              <AreaField id="cert-recipients" label="Daftar penerima" required rows={7} value={draft.pasted} placeholder={'Satu nama per baris'}
                hint={`Satu nama per baris, bisa ditempel dari Excel. Bila teks besarnya berbeda tiap orang, tulis: Nama | teks besar.${duplicates ? ` ${duplicates} baris ganda dilewati.` : ''}`}
                onChange={(pasted) => set({ pasted, recipients: parseRecipients(pasted).recipients })} />
            )}
          </fieldset>

          <section aria-label="Pratinjau" className={group}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className={cn('m-0 text-[0.95rem] text-ink', STRONG)}>4. Pratinjau</p>
              {chosen.length > 1 && (
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" aria-label="Penerima sebelumnya" disabled={index === 0} onClick={() => setAt(index - 1)} icon={<ChevronLeft size={16} aria-hidden="true" />} />
                  <span className="text-[0.84rem] tabular-nums text-muted">{index + 1} dari {chosen.length}</span>
                  <Button size="sm" variant="ghost" aria-label="Penerima berikutnya" disabled={index >= chosen.length - 1} onClick={() => setAt(index + 1)} icon={<ChevronRight size={16} aria-hidden="true" />} />
                </div>
              )}
            </div>
            <Preview content={preview} />
          </section>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={saving}>Terbitkan {chosen.length || ''} sertifikat</Button>
        <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
      </div>
    </form>
  );
}

/** Redraws shortly after typing stops; an older drawing never replaces a newer one. */
function Preview({ content }: { content: CertificateContent }) {
  const key = JSON.stringify(content);
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const canvas = await drawIssuedCertificate(JSON.parse(key) as CertificateContent, { watermark: 'PRATINJAU' });
        if (!cancelled) { setSrc(canvas.toDataURL('image/jpeg', 0.8)); setError(''); }
        canvas.width = canvas.height = 0;
      } catch (err) {
        if (!cancelled) setError(err instanceof SignatureLoadError ? 'Gambar tanda tangan belum bisa dimuat.' : 'Pratinjau gagal dibuat di browser ini.');
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [key]);
  return (
    <>
      <div className={cn('aspect-[1.414] overflow-hidden border border-line bg-[#ffffff]', BOX)}>
        {src && <img src={src} alt={`Pratinjau sertifikat ${content.recipientName}`} className="block h-full w-full object-contain" />}
      </div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
    </>
  );
}
