import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Award, BadgeCheck, Check, Copy, FileDown, ImageDown, Lock, UserCheck } from 'lucide-react';
import { fetchCertificate, type CertificateInfo } from '../../lib/supabase';
import { useAppNavigate } from '../../lib/appNavigation';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { SignatureLoadError, certificateDateLine, certificateFileName, certificatePdf, drawCertificate, verificationUrl } from '../../utils/certificateGenerator';
import { Button, Card, Chip, Container, EmptyState, Eyebrow, Notice, Skeleton } from '../../ui';

function download(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

function Issued({ info }: { info: CertificateInfo }) {
  const [preview, setPreview] = useState('');
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState<'' | 'pdf' | 'png'>('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    drawCertificate(info)
      .then((c) => { if (!cancelled) { setCanvas(c); setPreview(c.toDataURL('image/png')); } })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof SignatureLoadError
          ? 'Gambar tanda tangan belum bisa dimuat. Periksa koneksi lalu muat ulang halaman ini.'
          : 'Pratinjau sertifikat gagal dibuat di browser ini.');
      });
    return () => { cancelled = true; };
  }, [info]);

  const savePng = () => { if (preview) download(preview, certificateFileName(info, 'png')); };
  const savePdf = async () => {
    if (!canvas) return;
    setBusy('pdf');
    try {
      const url = URL.createObjectURL(await certificatePdf(canvas));
      download(url, certificateFileName(info, 'pdf'));
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setError('PDF gagal dibuat. Coba unduh sebagai PNG.');
    } finally {
      setBusy('');
    }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(verificationUrl(info.registrationId)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };
  const attended = formatWibTimestamp(info.checkedInAt).exact;

  return (
    <div className="flex flex-col gap-6">
      <Notice tone="success" title="Sertifikat sah">
        <span id="cert-verified">
          Diterbitkan untuk <strong>{info.participantName}</strong> yang tercatat hadir pada <strong>{info.eventTitle}</strong>
          {attended ? <> (check-in {attended})</> : null}.
        </span>
      </Notice>
      <Card padding="lg" className="flex flex-col gap-5">
        <div className="overflow-hidden rounded-2xl border border-line bg-[#ffffff]">
          {preview
            ? <img src={preview} alt={`E-sertifikat kehadiran ${info.participantName} pada ${info.eventTitle}`} className="block h-auto w-full" />
            : <Skeleton className="aspect-[1.414] w-full rounded-none" />}
        </div>
        {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
        <div className="flex flex-wrap gap-2">
          <Button variant="gold" onClick={savePdf} disabled={!canvas} loading={busy === 'pdf'} icon={<FileDown size={17} aria-hidden="true" />}>Unduh PDF</Button>
          <Button variant="secondary" onClick={savePng} disabled={!preview} icon={<ImageDown size={17} aria-hidden="true" />}>Unduh PNG</Button>
          <Button variant="ghost" onClick={copyLink} icon={copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}>{copied ? 'Tautan tersalin' : 'Salin tautan verifikasi'}</Button>
        </div>
        <dl className="m-0 grid gap-3 text-[0.9rem] sm:grid-cols-3">
          <div><dt className="font-semibold text-muted">Acara</dt><dd className="m-0 font-bold text-ink">{info.eventTitle}</dd></div>
          <div><dt className="font-semibold text-muted">Waktu & tempat</dt><dd className="m-0 text-ink">{certificateDateLine(info) || '—'}</dd></div>
          <div><dt className="font-semibold text-muted">ID sertifikat</dt><dd className="m-0 break-all font-mono text-[0.84rem] text-ink">{info.registrationId}</dd></div>
        </dl>
      </Card>
    </div>
  );
}

/** Public e-certificate for one registration, which doubles as its verification page (/?sertifikat=<id>). */
export default function CertificatePage({ registrationId }: { registrationId: string }) {
  const navigateTo = useAppNavigate();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['certificate', registrationId],
    queryFn: () => fetchCertificate(registrationId),
    enabled: Boolean(registrationId),
    retry: 1
  });
  const backToForms = <Button variant="secondary" onClick={() => navigateTo('/#form')}>Ke halaman formulir</Button>;

  return (
    <Container className="flex max-w-[1040px] flex-col gap-6 pb-20 pt-8">
      <header className="flex flex-col gap-2">
        <Eyebrow className="inline-flex items-center gap-1.5"><Award size={14} aria-hidden="true" /> E-sertifikat</Eyebrow>
        <h1 id="cert-title" className="m-0 text-[clamp(1.6rem,3.5vw,2.3rem)] font-extrabold leading-tight text-ink">
          {data?.status === 'issued' ? 'Sertifikat kehadiran' : 'E-sertifikat acara'}
        </h1>
        {data?.eventTitle && <p className="m-0 text-[1rem] text-muted">{data.eventTitle}</p>}
        {data?.status === 'issued' && <p className="m-0"><Chip tone="success"><BadgeCheck size={14} aria-hidden="true" /> Terverifikasi oleh Culture Network Team</Chip></p>}
      </header>

      {isLoading && <div aria-busy="true" aria-label="Memuat sertifikat" className="flex flex-col gap-3"><Skeleton className="h-16" /><Skeleton className="aspect-[1.414] w-full" /></div>}
      {isError && (
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Sertifikat belum bisa dimuat"
          action={<Button variant="primary" onClick={() => refetch()}>Coba lagi</Button>}>
          Periksa koneksi internet Anda, lalu coba lagi.
        </EmptyState>
      )}
      {!isLoading && !isError && !data && (
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Sertifikat tidak ditemukan" action={backToForms}>
          ID <span className="break-all font-mono">{registrationId}</span> tidak terdaftar, atau pendaftarannya tidak terhubung ke acara. Periksa kembali tautan atau ID pendaftaran Anda.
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
      {data?.status === 'issued' && <Issued info={data} />}
    </Container>
  );
}
