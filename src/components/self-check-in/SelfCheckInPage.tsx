import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, CheckCircle2, QrCode, UserCheck } from 'lucide-react';
import { fetchSelfCheckInInfo, RpcError, selfCheckIn, type SelfCheckInStatus } from '../../lib/supabase';
import { useAppNavigate } from '../../lib/appNavigation';
import { formatWibEventRange, formatWibTimestamp } from '../../utils/dateUtils';
import { Button, Card, Container, EmptyState, Eyebrow, Notice, Skeleton, fieldClass } from '../../ui';
import { checkInKeyLabel } from './selfCheckInText';

interface Result { status: SelfCheckInStatus; checkedInAt: string | null }

/**
 * Self check-in (/?absen=<code>): a participant who is already registered scans the QR at the venue
 * and types their NIP / registration ID (form) or full name (RSVP). The database only accepts it on the
 * event day and never sends back who the registration belongs to.
 */
export default function SelfCheckInPage({ token }: { token: string }) {
  const navigateTo = useAppNavigate();
  const { data: info, isLoading, isError, refetch } = useQuery({
    queryKey: ['self-check-in', token],
    queryFn: () => fetchSelfCheckInInfo(token),
    enabled: Boolean(token),
    retry: 1
  });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');

  const keyLabel = info ? checkInKeyLabel(info) : '';
  const when = info ? formatWibEventRange(info.eventStart, info.eventEnd) : '';
  const done = result?.status === 'checked_in' || result?.status === 'already';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setResult(null);
    if (code.trim().length < 3) { setError(`Isi ${keyLabel}.`); return; }
    setError('');
    setBusy(true);
    try {
      setResult(await selfCheckIn(token, code));
    } catch (err) {
      const known = err instanceof RpcError && err.code;
      setError(known ? (err as Error).message : 'Absen belum terkirim. Periksa koneksi internet Anda, lalu coba lagi.');
      // The QR was replaced, switched off, or the day has passed: show the current state
      if (known) refetch();
    } finally {
      setBusy(false);
    }
  };
  const again = () => { setResult(null); setCode(''); setError(''); };
  const toEvents = <Button variant="secondary" onClick={() => navigateTo('/#event')}>Lihat daftar acara</Button>;

  const closed = info && info.state !== 'open' ? {
    upcoming: { title: 'Absen belum dibuka', text: `Absen mandiri dibuka pada hari acara${when ? `, ${when}` : ''}.` },
    ended: { title: 'Acara sudah selesai', text: 'Absen mandiri hanya bisa dilakukan pada hari acara. Bila Anda hadir tetapi belum tercatat, hubungi panitia.' },
    closed: { title: 'Absen mandiri ditutup', text: 'Panitia sedang menutup absen mandiri untuk acara ini. Tunjukkan QR pendaftaran Anda kepada panitia.' }
  }[info.state] : null;
  const failure = result?.status === 'not_found'
    ? { title: 'Pendaftaran tidak ditemukan', text: `Periksa kembali ${keyLabel} Anda; isinya harus sama persis seperti saat mendaftar. Bila belum mendaftar, hubungi panitia.` }
    : result?.status === 'ambiguous'
      ? { title: 'Ada beberapa peserta dengan nama itu', text: 'Masukkan ID pendaftaran Anda (rsvp-…), atau minta panitia menandai kehadiran Anda.' }
      : null;

  return (
    <Container className="flex max-w-[640px] flex-col gap-6 pb-20 pt-8">
      <header className="flex flex-col gap-2">
        <Eyebrow className="inline-flex items-center gap-1.5"><UserCheck size={14} aria-hidden="true" /> Absen mandiri</Eyebrow>
        <h1 id="absen-title" className="m-0 break-words text-[clamp(1.6rem,3.5vw,2.3rem)] font-extrabold leading-tight text-ink">{info?.eventTitle || 'Absen acara'}</h1>
        {info && <p className="m-0 text-[0.95rem] text-muted">{[when, info.eventLocation].filter(Boolean).join(' · ')}</p>}
      </header>

      {isLoading && <div aria-busy="true" aria-label="Memuat absen"><Skeleton className="h-56" /></div>}
      {isError && (
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Halaman absen belum bisa dimuat"
          action={<Button variant="primary" onClick={() => refetch()}>Coba lagi</Button>}>
          Periksa koneksi internet Anda, lalu coba lagi.
        </EmptyState>
      )}
      {!isLoading && !isError && !info && (
        <EmptyState icon={<QrCode size={22} aria-hidden="true" />} title="QR absen tidak berlaku" action={toEvents}>
          QR ini salah atau sudah diganti panitia. Pindai QR terbaru di lokasi acara.
        </EmptyState>
      )}
      {closed && !done && <EmptyState icon={<CalendarClock size={22} aria-hidden="true" />} title={closed.title} action={toEvents}>{closed.text}</EmptyState>}

      <div role="status" aria-live="polite" className="empty:hidden">
        {done && (
          <Card padding="lg" id="absen-done" className="flex flex-col items-center gap-4 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-green-tint text-green-ink"><CheckCircle2 size={32} aria-hidden="true" /></span>
            <div>
              <h2 className="m-0 text-[1.5rem] font-extrabold text-ink">{result?.status === 'already' ? 'Anda sudah tercatat hadir' : 'Anda tercatat hadir'}</h2>
              {result?.checkedInAt && <p className="m-0 mt-1 text-[0.95rem] text-muted">{formatWibTimestamp(result.checkedInAt).exact}</p>}
            </div>
            <Button variant="secondary" onClick={again}>Absen peserta lain</Button>
          </Card>
        )}
      </div>

      {info?.state === 'open' && !done && (
        <Card padding="lg">
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <div>
              <label htmlFor="absen-code" className="mb-1.5 block break-words text-[0.95rem] font-bold text-ink">{keyLabel}</label>
              <input id="absen-code" type="text" value={code} onChange={(e) => { setCode(e.target.value); setError(''); setResult(null); }} autoComplete="off" maxLength={120}
                aria-invalid={error || failure ? true : undefined} aria-describedby={error ? 'absen-error' : 'absen-hint'} className={fieldClass(Boolean(error || failure))} />
              <p id="absen-hint" className="m-0 mt-1.5 text-[0.86rem] text-muted">Untuk peserta yang sudah mendaftar. Isi sama seperti saat mendaftar.</p>
            </div>
            {error && <Notice tone="danger"><span id="absen-error" role="alert">{error}</span></Notice>}
            {failure && <Notice tone="warning" title={failure.title}><span id="absen-failure" role="alert">{failure.text}</span></Notice>}
            <Button type="submit" variant="primary" size="lg" loading={busy} icon={<UserCheck size={18} aria-hidden="true" />}>Catat kehadiran saya</Button>
          </form>
        </Card>
      )}
    </Container>
  );
}
