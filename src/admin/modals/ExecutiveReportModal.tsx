import { isKudosPublished } from '../../components/kudos/kudosStatus';
import { Printer } from 'lucide-react';
import { formatWibEventRange } from '../../utils/dateUtils';
import { Button, Dialog } from '../../ui';
import { StatusChip } from '../AdminUi';
import { useAdminPortal } from '../AdminPortalContext';

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-subtle p-4">
      <span className="text-[0.75rem] font-bold uppercase tracking-[0.06em] text-dim">{label}</span>
      <strong className="text-[1.4rem] font-extrabold leading-tight text-ink">{value}</strong>
      <span className="text-[0.8rem] text-muted">{note}</span>
    </div>
  );
}

export default function ExecutiveReportModal() {
  const {
    activeTenure,
    aspirasiList,
    divisions,
    events,
    galleries,
    kudosList,
    members,
    reportTenureId,
    setReportTenureId,
    setShowExecutiveReportModal,
    showExecutiveReportModal,
    tenures
  } = useAdminPortal();

  if (!showExecutiveReportModal) return null;

  const selectedReportTenureId = reportTenureId || activeTenure?.id || tenures[0]?.id || '';
  const selectedReportTenure = tenures.find((t: any) => t.id === selectedReportTenureId) || activeTenure || tenures[0];

  const reportEvents = events.filter((e: any) => e.tenureId === selectedReportTenureId || (!e.tenureId && divisions.find((d: any) => d.id === e.divisionId)?.tenureId === selectedReportTenureId));
  const reportMembers = members.filter((m: any) => m.tenureId === selectedReportTenureId);
  const reportGalleries = galleries.filter((g: any) => g.tenureId === selectedReportTenureId || (!g.tenureId && divisions.find((d: any) => d.id === g.divisionId || d.name === g.division)?.tenureId === selectedReportTenureId));

  const completedEvents = reportEvents.filter((e: any) => e.status === 'Completed').length;
  const eventPercent = reportEvents.length > 0 ? Math.round((completedEvents / reportEvents.length) * 100) : 0;
  const totalRab = reportEvents.reduce((acc: any, e: any) => acc + Number(e.totalRab || 0), 0);
  const coreLeaders = reportMembers.filter((m: any) => m.category === 'pembina' || m.category === 'inti' || m.category === 'pimpro');
  const realizedAspirasi = aspirasiList.filter((a: any) => a.status === 'Sudah Direalisasikan').length;
  const tenureDivCount = divisions.filter((d: any) => d.tenureId === selectedReportTenureId).length;
  const statusText = (s: string) => ({ Completed: 'Selesai', Ongoing: 'Berjalan', Upcoming: 'Akan datang' } as Record<string, string>)[s] || s || '—';

  return (
    <Dialog open onClose={() => setShowExecutiveReportModal(false)} size="xl" overlayClassName="executive-report-modal"
      eyebrow="Ringkasan eksekutif · LPJ"
      title="Laporan pertanggungjawaban Culture Network Team"
      description={<>Periode <strong className="text-ink">{selectedReportTenure?.title || selectedReportTenure?.code || 'kepengurusan'}</strong>{selectedReportTenure?.themeTagline ? ` · Tema “${selectedReportTenure.themeTagline}”` : ''}</>}>
      <div className="executive-report-container flex flex-col gap-6">
        <div className="no-print flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="report-tenure" className="text-[0.9rem] font-bold text-ink">Periode laporan</label>
            <select id="report-tenure" className="min-h-11 cursor-pointer rounded-xl border border-field-line bg-field px-3.5 text-[0.95rem] text-ink"
              value={selectedReportTenureId} onChange={(e) => setReportTenureId(e.target.value)}>
              {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
            </select>
          </div>
          <Button variant="gold" icon={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>Cetak / simpan PDF</Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Total personel" value={`${reportMembers.length} orang`}
            note={`${reportMembers.filter((m: any) => m.category === 'pembina').length} pembina · ${tenureDivCount} divisi`} />
          <Tile label="Realisasi kegiatan" value={`${completedEvents}/${reportEvents.length} (${eventPercent}%)`} note={`${reportGalleries.length} album dokumentasi`} />
          <Tile label="Total anggaran (RAB)" value={`Rp ${(totalRab / 1000000).toFixed(1)} jt`} note={`Rp ${totalRab.toLocaleString('id-ID')}`} />
          <Tile label="Partisipasi" value={`${kudosList.filter(isKudosPublished).length} kudos`} note={`${aspirasiList.length} aspirasi (${realizedAspirasi} terealisasi)`} />
        </div>

        <section aria-labelledby="report-events-title" className="flex flex-col gap-3">
          <h3 id="report-events-title" className="m-0 text-[1.05rem] font-extrabold text-ink">I. Rekap kegiatan dan RAB</h3>
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[620px] border-collapse text-left text-[0.88rem]">
              <caption className="sr-only">Rekap kegiatan periode ini beserta rencana anggaran</caption>
              <thead className="bg-subtle text-muted">
                <tr>
                  {['Kegiatan', 'Divisi', 'Jadwal', 'Peserta', 'Status'].map((h) => <th key={h} scope="col" className="border-b border-line px-3 py-2.5 font-bold">{h}</th>)}
                  <th scope="col" className="border-b border-line px-3 py-2.5 text-right font-bold">Total RAB</th>
                </tr>
              </thead>
              <tbody>
                {reportEvents.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">Belum ada kegiatan untuk periode ini.</td></tr>
                ) : reportEvents.map((evt: any) => (
                  <tr key={evt.id} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-3 py-2.5 font-bold text-ink">{evt.title}</th>
                    <td className="px-3 py-2.5 text-muted">{evt.divisionName || '—'}</td>
                    <td className="px-3 py-2.5 text-muted">{evt.date || formatWibEventRange(evt.startDate, evt.endDate)}</td>
                    <td className="px-3 py-2.5 text-muted">{evt.peserta || evt.kpi || '—'}</td>
                    <td className="px-3 py-2.5"><StatusChip tone={evt.status === 'Completed' ? 'success' : evt.status === 'Ongoing' ? 'navy' : 'gold'}>{statusText(evt.status)}</StatusChip></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold tabular-nums text-ink">Rp {Number(evt.totalRab || 0).toLocaleString('id-ID')}</td>
                  </tr>
                ))}
              </tbody>
              {reportEvents.length > 0 && (
                <tfoot>
                  <tr className="border-t border-line bg-subtle">
                    <th scope="row" colSpan={5} className="px-3 py-2.5 text-right font-bold text-ink">Total</th>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold tabular-nums text-ink">Rp {totalRab.toLocaleString('id-ID')}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        <section aria-labelledby="report-leaders-title" className="flex flex-col gap-3">
          <h3 id="report-leaders-title" className="m-0 text-[1.05rem] font-extrabold text-ink">II. Pembina, pengurus inti, dan ketua divisi</h3>
          {coreLeaders.length === 0 ? (
            <p className="m-0 rounded-2xl border border-dashed border-line p-4 text-muted">Belum ada pengurus inti pada periode ini.</p>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {coreLeaders.map((ldr: any) => (
                <li key={ldr.id} className="flex flex-col gap-0.5 rounded-2xl border border-line bg-subtle px-4 py-3">
                  <span className="text-[0.75rem] font-bold uppercase tracking-[0.06em] text-gold-ink">{ldr.role}</span>
                  <strong className="text-[0.95rem] font-extrabold text-ink">{ldr.name}</strong>
                  {ldr.title && <span className="text-[0.82rem] text-muted">{ldr.title}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
