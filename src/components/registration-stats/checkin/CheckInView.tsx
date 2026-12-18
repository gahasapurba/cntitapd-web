import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Award, Camera, CameraOff, CheckCircle2, Download, RotateCcw, ScanLine, Search, UserCheck, XCircle } from 'lucide-react';
import { checkInRegistration, undoCheckIn, type CheckInResult } from '../../../lib/supabase';
import { certificateUrl } from '../../../lib/appNavigation';
import { formatWibTimestamp } from '../../../utils/dateUtils';
import { Button, Card, Chip, Container, Eyebrow, Segmented, cn, fieldClass } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';
import { TableFooter, rowClass, tableClass } from '../sections/tableParts';
import { attendanceCsv, attendanceSummary, buildAttendees, filterAttendees, type AttendanceFilter, type Attendee } from './attendance';
import QrScanner from './QrScanner';
import SelfCheckInPanel from '../../self-check-in/SelfCheckInPanel';

interface LastResult extends CheckInResult {
  code: string;
  name: string | null;
}

const timeOf = (iso: string) => formatWibTimestamp(iso).exact.split(' - ')[1] || formatWibTimestamp(iso).exact;

/**
 * Venue check-in (Fase 4C-4): scan the participant's QR (registration ID) or type the ID / NIP.
 * Attendance is written by the check_in_registration RPC; the list shows live progress, allows undo
 * of a mistaken scan, and exports a CSV.
 */
export default function CheckInView() {
  const s = useRegistrationStats() as Record<string, any>;
  const { activeView, event, connectedForm, formSubmissions, initialRsvps, extractParticipantName } = s;
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AttendanceFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(25);
  // Check-ins done in this session, applied on top of the loaded data until it refreshes
  const [overrides, setOverrides] = useState<Record<string, string | null>>({});

  const attendees = useMemo(
    () => buildAttendees(Boolean(connectedForm), formSubmissions || [], initialRsvps || [], extractParticipantName, overrides),
    [connectedForm, formSubmissions, initialRsvps, extractParticipantName, overrides]
  );
  const summary = attendanceSummary(attendees);
  const filtered = useMemo(() => filterAttendees(attendees, query, filter), [attendees, query, filter]);

  if (activeView !== 'checkin' || !event) return null;

  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, totalPages);
  const rows = pageSize === 'all' ? filtered : filtered.slice((current - 1) * pageSize, current * pageSize);
  const nameOf = (id: string | null) => (id ? attendees.find((a) => a.id === id)?.name ?? null : null);

  const runCheckIn = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code || isBusy) return;
    setIsBusy(true);
    setMessage('');
    try {
      const result = await checkInRegistration(event.id, code);
      setLastResult({ ...result, code, name: nameOf(result.registrationId) });
      if (result.registrationId && result.checkedInAt) {
        setOverrides((prev) => ({ ...prev, [result.registrationId as string]: result.checkedInAt }));
      }
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(result.status === 'checked_in' ? 80 : [60, 60, 60]);
    } catch (err) {
      setLastResult(null);
      setMessage((err as Error)?.message || 'Check-in gagal diproses. Coba lagi.');
    } finally {
      setIsBusy(false);
    }
  };

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    runCheckIn(manualCode);
    setManualCode('');
  };

  const undo = async (a: Attendee) => {
    setIsBusy(true);
    try {
      await undoCheckIn(event.id, a.id);
      setOverrides((prev) => ({ ...prev, [a.id]: null }));
      if (lastResult?.registrationId === a.id) setLastResult(null);
      setMessage(`Check-in ${a.name} dibatalkan.`);
    } catch (err) {
      setMessage((err as Error)?.message || 'Gagal membatalkan check-in.');
    } finally {
      setIsBusy(false);
    }
  };

  const exportCsv = () => {
    const blob = new Blob([attendanceCsv(filterAttendees(attendees, '', 'all'), (iso) => formatWibTimestamp(iso).exact)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kehadiran-${String(event.title || 'acara').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resultCard = lastResult && (() => {
    const ok = lastResult.status === 'checked_in';
    const already = lastResult.status === 'already';
    const Icon = ok ? CheckCircle2 : already ? AlertTriangle : XCircle;
    const title = ok ? 'Check-in berhasil' : already ? 'Sudah check-in sebelumnya' : 'Pendaftaran tidak ditemukan';
    const detail = lastResult.status === 'not_found'
      ? `Kode “${lastResult.code}” tidak cocok dengan pendaftar acara ini. Periksa kembali ID pendaftaran atau NIP.`
      : `${lastResult.name || lastResult.registrationId}${lastResult.checkedInAt ? ` · ${formatWibTimestamp(lastResult.checkedInAt).exact}` : ''}`;
    return (
      <div id="checkin-result" className={cn('flex items-start gap-3 rounded-2xl px-4 py-3',
        ok ? 'bg-green-tint text-green-ink' : already ? 'bg-amber-tint text-amber-ink' : 'bg-red-tint text-red-ink')}>
        <Icon size={24} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="m-0 text-[1.05rem] font-extrabold">{title}</p>
          <p className="m-0 mt-0.5 break-words text-[0.9rem] font-semibold">{detail}</p>
        </div>
      </div>
    );
  })();

  const counts = { all: summary.total, present: summary.present, absent: summary.absent };
  const filterLabels: Record<AttendanceFilter, string> = { all: 'Semua', present: 'Hadir', absent: 'Belum hadir' };

  return (
    <Container className="grid gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
      <Card as="section" padding="lg" aria-labelledby="checkin-title" className="flex flex-col gap-5">
        <div>
          <Eyebrow className="inline-flex items-center gap-1.5"><UserCheck size={14} aria-hidden="true" /> Kehadiran</Eyebrow>
          <h2 id="checkin-title" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Check-in peserta</h2>
          <p className="m-0 mt-1 text-[0.9rem] text-muted">Pindai QR dari halaman pendaftaran atau status peserta, atau ketik ID pendaftaran / NIP.</p>
          {connectedForm?.autoCheckIn === true && (
            <p id="checkin-auto-note" className="m-0 mt-2 rounded-md bg-subtle px-3 py-2 text-[0.85rem] text-ink">Formulir ini memakai absen otomatis: peserta yang mengisi formulir pada hari acara (WIB) langsung tercatat hadir tanpa dipindai.</p>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="m-0 text-[0.78rem] font-bold uppercase tracking-[0.06em] text-muted">Sudah hadir</p>
            <p id="checkin-progress" className="m-0 text-[1.6rem] font-extrabold leading-none tabular-nums text-ink">{summary.present}<span className="text-[1rem] text-muted"> / {summary.total}</span></p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label="Persentase kehadiran" aria-valuenow={summary.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-green transition-[width] duration-500" style={{ width: `${summary.percent}%` }} />
          </div>
        </div>

        {isCameraOpen && <QrScanner onDetected={runCheckIn} paused={isBusy} />}
        <Button variant={isCameraOpen ? 'secondary' : 'primary'} onClick={() => setIsCameraOpen((v) => !v)}
          icon={isCameraOpen ? <CameraOff size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}>
          {isCameraOpen ? 'Tutup kamera' : 'Buka kamera pemindai'}
        </Button>

        <form onSubmit={submitManual} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="checkin-code" className="mb-1.5 block text-[0.86rem] font-bold text-ink">ID pendaftaran atau NIP</label>
            <input id="checkin-code" type="text" value={manualCode} onChange={(e) => setManualCode(e.target.value)} placeholder="sub-… / rsvp-… / NIP"
              autoComplete="off" maxLength={120} className={fieldClass(false)} />
          </div>
          <Button type="submit" loading={isBusy} disabled={!manualCode.trim()} icon={<ScanLine size={16} aria-hidden="true" />}>Check-in</Button>
        </form>

        <div role="status" aria-live="assertive" className="empty:hidden">{resultCard}</div>
        <p id="checkin-message" className="m-0 text-[0.88rem] font-semibold text-muted empty:hidden" role="status" aria-live="polite">{message}</p>
        {event.certificateEnabled && (
          <p className="m-0 inline-flex items-start gap-2 text-[0.86rem] text-muted">
            <Award size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-gold-ink" />
            E-sertifikat aktif: peserta yang sudah check-in dapat mengunduh sertifikat dari halaman status pendaftarannya.
          </p>
        )}
      </Card>
      <SelfCheckInPanel event={event} hasForm={Boolean(connectedForm)} fields={connectedForm?.fields || []} />
      </div>

      <Card as="section" padding="lg" aria-labelledby="checkin-list-title" className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="checkin-list-title" className="m-0 text-[1.25rem] font-extrabold text-ink">Daftar kehadiran ({summary.total})</h2>
            <p className="m-0 mt-1 text-[0.88rem] text-muted">{connectedForm ? 'Pendaftar formulir acara (yang ditolak tidak ditampilkan).' : 'Peserta RSVP acara ini.'}</p>
          </div>
          <Button size="sm" variant="gold" onClick={exportCsv} disabled={summary.total === 0} icon={<Download size={14} aria-hidden="true" />}>Ekspor CSV</Button>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <label htmlFor="checkin-search" className="sr-only">Cari peserta</label>
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
            <input id="checkin-search" type="search" placeholder="Cari nama atau ID" value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }} className={fieldClass(false, 'pl-10')} />
          </div>
          <Segmented label="Saring kehadiran" options={(['all', 'present', 'absent'] as const).map((k) => ({
            key: k, label: `${filterLabels[k]} (${counts[k]})`, active: filter === k, onClick: () => { setFilter(k); setPage(1); }
          }))} />
        </div>

        <div className="overflow-x-auto">
          <table className={tableClass}>
            <caption className="sr-only">Daftar kehadiran peserta</caption>
            <thead>
              <tr>
                {['Peserta', 'Status'].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted">{h}</th>)}
                <th scope="col" className="px-3 py-2.5 text-right"><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((a) => (
                <tr key={a.id} className={rowClass}>
                  <td className="px-3 py-2.5">
                    <span className="block font-bold text-ink">{a.name}</span>
                    <span className="block break-all font-mono text-[0.76rem] text-muted">{a.id}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {a.checkedInAt
                      ? <Chip tone="success" title={formatWibTimestamp(a.checkedInAt).exact}>Hadir · {timeOf(a.checkedInAt)}</Chip>
                      : <Chip tone="neutral">Belum hadir</Chip>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {a.checkedInAt ? (
                      <span className="inline-flex items-center gap-1">
                        {event.certificateEnabled && (
                          <a href={certificateUrl(a.id)} target="_blank" rel="noopener noreferrer" aria-label={`Sertifikat ${a.name} (tab baru)`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[0.82rem] font-bold text-navy-ink hover:bg-subtle">
                            <Award size={15} aria-hidden="true" /> Sertifikat
                          </a>
                        )}
                        <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => undo(a)} aria-label={`Batal check-in: ${a.name}`} icon={<RotateCcw size={15} aria-hidden="true" />}>Batal</Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => runCheckIn(a.id)} aria-label={`Tandai hadir: ${a.name}`}>Tandai hadir</Button>
                    )}
                  </td>
                </tr>
              )) : (
                <tr className={rowClass}><td colSpan={3} className="px-3 py-10 text-center text-muted">{summary.total ? 'Tidak ada peserta yang cocok dengan pencarian atau filter.' : 'Belum ada pendaftar untuk acara ini.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <TableFooter idPrefix="checkin" noun="peserta" total={filtered.length} page={current} pageSize={pageSize} totalPages={totalPages} setPage={setPage}
          setPageSize={(v) => { setPageSize(v); setPage(1); }} />
      </Card>
    </Container>
  );
}
