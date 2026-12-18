import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Award, BadgeCheck, Ban, Check, Copy, FileDown, ImageDown, Lock, UserCheck } from 'lucide-react';
import { fetchCertificate, type CertificateInfo } from '../../lib/supabase';
import { fetchIssuedCertificate } from '../../lib/certificates';
import { useAppNavigate } from '../../lib/appNavigation';
import { isIssuedCertificateId, type CertificateContent } from '../../utils/issuedCertificate';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { SignatureLoadError, certificateDateLine, certificateFileName, certificatePdf, drawCertificate, drawIssuedCertificate, issuedCertificateFileName, verificationUrl } from '../../utils/certificateGenerator';
import { Button, Card, Chip, Container, EmptyState, Eyebrow, Notice, Skeleton } from '../../ui';

function download(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

interface CertificateDocument {
  id: string;
  draw: () => Promise<HTMLCanvasElement>;
  fileName: (ext: 'png' | 'pdf') => string;
  alt: string;
  /** Sentence under "Sertifikat sah". */
  statement: ReactNode;
  details: [label: string, value: string][];
}

function eventDocument(info: CertificateInfo): CertificateDocument {
  const attended = formatWibTimestamp(info.checkedInAt).exact;
  return {
    id: info.registrationId,
    draw: () => drawCertificate(info),
    fileName: (ext) => certificateFileName(info, ext),
    alt: `E-sertifikat kehadiran ${info.participantName} pada ${info.eventTitle}`,
    statement: <>Diterbitkan untuk <strong>{info.participantName}</strong> yang tercatat hadir pada <strong>{info.eventTitle}</strong>{attended ? <> (check-in {attended})</> : null}.</>,
    details: [['Acara', info.eventTitle], ['Waktu & tempat', certificateDateLine(info) || '—']]
  };
}

function issuedDocument(c: CertificateContent, issuedAt: string | null): CertificateDocument {
  return {
    id: c.id,
    draw: () => drawIssuedCertificate(c),
    fileName: (ext) => issuedCertificateFileName(c, ext),
    alt: `${c.heading} untuk ${c.recipientName}`,
    statement: <>{c.heading} diterbitkan untuk <strong>{c.recipientName}</strong>{c.highlight ? <> ({c.highlight})</> : null}.</>,
    details: [['Sertifikat', c.title], ['Diterbitkan', formatWibTimestamp(issuedAt).exact || '—']]
  };
}

function Issued({ doc }: { doc: CertificateDocument }) {
  const [preview, setPreview] = useState('');
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState<'' | 'pdf' | 'png'>('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    doc.draw()
      .then((c) => { if (!cancelled) { setCanvas(c); setPreview(c.toDataURL('image/png')); } })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof SignatureLoadError
          ? 'Gambar tanda tangan belum bisa dimuat. Periksa koneksi lalu muat ulang halaman ini.'
          : 'Pratinjau sertifikat gagal dibuat di browser ini.');
      });
    return () => { cancelled = true; };
  }, [doc]);

  const savePng = () => { if (preview) download(preview, doc.fileName('png')); };
  const savePdf = async () => {
    if (!canvas) return;
    setBusy('pdf');
    try {
      const url = URL.createObjectURL(await certificatePdf(canvas));
      download(url, doc.fileName('pdf'));
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setError('PDF gagal dibuat. Coba unduh sebagai PNG.');
    } finally {
      setBusy('');
    }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(verificationUrl(doc.id)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };

  return (
    <div className="flex flex-col gap-6">
      <Notice tone="success" title="Sertifikat sah">
        <span id="cert-verified">
          {doc.statement}
        </span>
      </Notice>
      <Card padding="lg" className="flex flex-col gap-5">
        <div className="overflow-hidden rounded-2xl border border-line bg-[#ffffff]">
          {preview
            ? <img src={preview} alt={doc.alt} className="block h-auto w-full" />
            : <Skeleton className="aspect-[1.414] w-full rounded-none" />}
        </div>
        {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
        <div className="flex flex-wrap gap-2">
          <Button variant="gold" onClick={savePdf} disabled={!canvas} loading={busy === 'pdf'} icon={<FileDown size={17} aria-hidden="true" />}>Unduh PDF</Button>
          <Button variant="secondary" onClick={savePng} disabled={!preview} icon={<ImageDown size={17} aria-hidden="true" />}>Unduh PNG</Button>
          <Button variant="ghost" onClick={copyLink} icon={copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}>{copied ? 'Tautan tersalin' : 'Salin tautan verifikasi'}</Button>
        </div>
        <dl className="m-0 grid gap-3 text-[0.9rem] sm:grid-cols-3">
          {doc.details.map(([label, value]) => <div key={label} className="min-w-0"><dt className="font-semibold text-muted">{label}</dt><dd className="m-0 break-words font-semibold text-ink">{value}</dd></div>)}
          <div><dt className="font-semibold text-muted">ID sertifikat</dt><dd className="m-0 break-all font-mono text-[0.84rem] text-ink">{doc.id}</dd></div>
        </dl>
      </Card>
    </div>
  );
}

/** Public e-certificate and its verification page (/?sertifikat=<id>): of an event registration, or one issued by an admin (crt-…). */
export default function CertificatePage({ registrationId }: { registrationId: string }) {
  const navigateTo = useAppNavigate();
  const byAdmin = isIssuedCertificateId(registrationId);
  const event = useQuery({
    queryKey: ['certificate', registrationId],
    queryFn: () => fetchCertificate(registrationId),
    enabled: Boolean(registrationId) && !byAdmin,
    retry: 1
  });
  const issued = useQuery({
    queryKey: ['issued-certificate', registrationId],
    queryFn: () => fetchIssuedCertificate(registrationId),
    enabled: byAdmin,
    retry: 1
  });
  const { isLoading, isError, refetch } = byAdmin ? issued : event;
  const data = byAdmin ? null : event.data;
  const certificate = byAdmin ? issued.data : null;
  const doc = useMemo(
    () => (data?.status === 'issued' ? eventDocument(data) : certificate?.status === 'issued' ? issuedDocument(certificate.certificate, certificate.issuedAt) : null),
    [data, certificate]
  );
  const backToForms = <Button variant="secondary" onClick={() => navigateTo('/#form')}>Ke halaman formulir</Button>;
  const backHome = <Button variant="secondary" onClick={() => navigateTo('/')}>Ke beranda</Button>;

  return (
    <Container className="flex max-w-[1040px] flex-col gap-6 pb-20 pt-8">
      <header className="flex flex-col gap-2">
        <Eyebrow className="inline-flex items-center gap-1.5"><Award size={14} aria-hidden="true" /> E-sertifikat</Eyebrow>
        <h1 id="cert-title" className="m-0 text-[clamp(1.6rem,3.5vw,2.3rem)] font-extrabold leading-tight text-ink">
          {data?.status === 'issued' ? 'Sertifikat kehadiran' : certificate?.status === 'issued' ? certificate.certificate.heading : byAdmin ? 'E-sertifikat' : 'E-sertifikat acara'}
        </h1>
        {(data?.eventTitle || certificate?.certificate.title) && <p className="m-0 text-[1rem] text-muted">{data?.eventTitle || certificate?.certificate.title}</p>}
        {doc && <p className="m-0"><Chip tone="success"><BadgeCheck size={14} aria-hidden="true" /> Terverifikasi oleh Culture Network Team</Chip></p>}
      </header>

      {isLoading && <div aria-busy="true" aria-label="Memuat sertifikat" className="flex flex-col gap-3"><Skeleton className="h-16" /><Skeleton className="aspect-[1.414] w-full" /></div>}
      {isError && (
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Sertifikat belum bisa dimuat"
          action={<Button variant="primary" onClick={() => refetch()}>Coba lagi</Button>}>
          Periksa koneksi internet Anda, lalu coba lagi.
        </EmptyState>
      )}
      {!isLoading && !isError && !data && !certificate && (
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Sertifikat tidak ditemukan" action={byAdmin ? backHome : backToForms}>
          ID <span className="break-all font-mono">{registrationId}</span> {byAdmin ? 'tidak terdaftar. Periksa kembali tautan atau pindai ulang QR di sertifikat.' : 'tidak terdaftar, atau pendaftarannya tidak terhubung ke acara. Periksa kembali tautan atau ID pendaftaran Anda.'}
        </EmptyState>
      )}
      {certificate?.status === 'revoked' && (
        <EmptyState icon={<Ban size={22} aria-hidden="true" />} title="Sertifikat sudah dicabut" action={backHome}>
          Sertifikat ini tidak berlaku lagi. Bila menurut Anda ini keliru, hubungi Culture Network Team dengan menyebutkan ID <span className="break-all font-mono">{registrationId}</span>.
        </EmptyState>
      )}
      {data?.status === 'not_enabled' && (
        <EmptyState icon={<Lock size={22} aria-hidden="true" />} title="E-sertifikat belum dibuka" action={backToForms}>
          Panitia belum menerbitkan e-sertifikat untuk acara ini. Silakan cek lagi nanti.
        </EmptyState>
      )}
      {data?.status === 'not_checked_in' && (
        <EmptyState icon={<UserCheck size={22} aria-hidden="true" />} title="Kehadiran belum tercatat" action={backToForms}>
          E-sertifikat diberikan kepada peserta yang melakukan check-in di lokasi acara. Bila Anda hadir tetapi belum tercatat, hubungi panitia dengan menyebutkan ID pendaftaran Anda.
        </EmptyState>
      )}
      {doc && <Issued doc={doc} />}
    </Container>
  );
}
