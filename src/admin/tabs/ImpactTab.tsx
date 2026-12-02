import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { formatWibEventRange } from '../../utils/dateUtils';
import { Button } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminPanel, AdminSelect, StatusChip } from '../AdminUi';
import { OTHER_DEPARTMENT, computeImpact } from '../impact/impactStats';

const STATUS_LABEL: Record<string, string> = { Upcoming: 'Akan datang', Ongoing: 'Berjalan', Completed: 'Selesai' };
const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-subtle px-4 py-3.5">
      <dt className="text-[0.8rem] font-bold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="m-0 text-[1.6rem] font-extrabold leading-tight tabular-nums text-ink">{value}</dd>
      {note && <dd className="m-0 text-[0.82rem] text-muted">{note}</dd>}
    </div>
  );
}

/** "Dampak program": reach and cost of the period's events, from registrations and RSVPs. */
export default function ImpactTab() {
  const { activeTab, activeTenure, departments, divisions, eventRsvps, events, forms, submissions, tenures } = useAdminPortal();
  const [tenureId, setTenureId] = useState<string>(activeTenure?.id || tenures?.[0]?.id || '');
  const impact = useMemo(() => computeImpact({
    events: events || [], forms: forms || [], submissions: submissions || [], eventRsvps: eventRsvps || [],
    departments: departments || [], divisions: divisions || [], tenureId
  }), [events, forms, submissions, eventRsvps, departments, divisions, tenureId]);
  if (activeTab !== 'impact') return null;

  const { totals } = impact;
  const tenure = (tenures || []).find((t: any) => t.id === tenureId);
  const tenureName = tenure ? `periode ${tenure.code || tenure.title}` : 'periode ini';
  const max = Math.max(1, ...impact.perDepartment.map((d) => d.count));
  const dateOf = (e: { date: string; startDate: string; endDate: string }) => e.date || formatWibEventRange(e.startDate, e.endDate, '—');

  const exportCsv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Acara', 'Tanggal', 'Status', 'Sumber data', 'Peserta', 'RAB (Rp)', 'RAB per peserta (Rp)'].map(q).join(','),
      ...impact.events.map((e) => [e.title, dateOf(e), STATUS_LABEL[e.status] || e.status, e.source, e.participants, e.rab, e.rabPerParticipant ?? ''].map(q).join(',')),
      '',
      ['Departemen', 'Peserta'].map(q).join(','),
      ...impact.perDepartment.map((d) => [d.name, d.count].map(q).join(','))
    ];
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dampak-${tenureName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6">
      <AdminPanel id="impact" title="Dampak program"
        description="Jangkauan dan biaya acara per periode, dihitung dari pendaftar formulir yang terhubung ke acara (atau RSVP bila tidak ada formulir)."
        actions={<div className="flex flex-wrap items-center gap-2">
          <AdminSelect id="impact-tenure" label="Periode kepengurusan" value={tenureId} onChange={setTenureId}>
            {(tenures || []).map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!impact.events.length} icon={<Download size={15} aria-hidden="true" />}>Unduh CSV</Button>
        </div>}>
        <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Acara selesai" value={`${totals.completed} / ${totals.events}`} note={totals.events ? `${totals.events - totals.completed} belum selesai` : 'Belum ada acara'} />
          <Kpi label="Total peserta" value={totals.participants.toLocaleString('id-ID')} note="Pendaftar dan RSVP" />
          <Kpi label="Departemen terjangkau" value={`${totals.departmentsReached} / ${totals.departmentsTotal}`}
            note={totals.departmentsTotal ? `${Math.round((totals.departmentsReached / totals.departmentsTotal) * 100)}% departemen ikut serta` : undefined} />
          <Kpi label="RAB per peserta" value={totals.rabPerParticipant === null ? '—' : rupiah(totals.rabPerParticipant)} note={totals.rabCounted === totals.totalRab ? `Total RAB ${rupiah(totals.totalRab)}` : `Dari RAB ${rupiah(totals.rabCounted)} acara yang punya data peserta (total ${rupiah(totals.totalRab)})`} />
        </dl>
      </AdminPanel>

      <AdminPanel id="impact-dept" title="Partisipasi per departemen" description={`Jumlah peserta dari tiap departemen di ${tenureName}. Departemen yang belum ikut tetap ditampilkan.`}>
        {impact.perDepartment.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label={`Jumlah peserta per departemen, ${tenureName}`}>
            {impact.perDepartment.map((d) => {
              const pct = totals.participants ? Math.round((d.count / totals.participants) * 100) : 0;
              return (
                <li key={d.name} title={`${d.name}: ${d.count} peserta (${pct}%)`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1.5 py-1.5 hover:bg-subtle sm:grid-cols-[minmax(7rem,16rem)_minmax(0,1fr)_5.5rem]">
                  <span className={`truncate text-[0.88rem] font-semibold ${d.name === OTHER_DEPARTMENT ? 'text-muted' : 'text-ink'}`}>{d.name}</span>
                  <span className="col-span-2 row-start-2 h-3 overflow-hidden rounded-full bg-line sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-hidden="true">
                    <span className="block h-full rounded-full bg-amanah" style={{ width: d.count ? `${Math.max(3, (d.count / max) * 100)}%` : '0%' }} />
                  </span>
                  <span className="text-right text-[0.86rem] tabular-nums text-muted sm:col-start-3 sm:row-start-1"><strong className="text-ink">{d.count}</strong> · {pct}%</span>
                </li>
              );
            })}
          </ul>
        ) : <AdminEmpty>Belum ada data departemen. Tambahkan departemen di tab Departemen.</AdminEmpty>}
      </AdminPanel>

      <AdminPanel id="impact-events" title="Rincian per acara">
        {impact.events.length ? (
          <div className="overflow-x-auto rounded-2xl border border-line" tabIndex={0} role="region" aria-label="Tabel rincian per acara (bisa digeser)">
            <table className="w-full min-w-[44rem] border-collapse text-left text-[0.88rem]">
              <caption className="sr-only">Peserta dan RAB tiap acara di {tenureName}</caption>
              <thead className="bg-subtle text-[0.8rem] uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="border-b border-line px-3 py-2.5 font-bold">Acara</th>
                  <th scope="col" className="border-b border-line px-3 py-2.5 font-bold">Tanggal</th>
                  <th scope="col" className="border-b border-line px-3 py-2.5 font-bold">Status</th>
                  <th scope="col" className="border-b border-line px-3 py-2.5 text-right font-bold">Peserta</th>
                  <th scope="col" className="border-b border-line px-3 py-2.5 text-right font-bold">RAB</th>
                  <th scope="col" className="border-b border-line px-3 py-2.5 text-right font-bold">RAB / peserta</th>
                </tr>
              </thead>
              <tbody>
                {impact.events.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-3 py-2.5 font-bold text-ink">{e.title}<span className="block text-[0.78rem] font-normal text-muted">Sumber: {e.source}</span></th>
                    <td className="px-3 py-2.5 text-muted">{dateOf(e)}</td>
                    <td className="px-3 py-2.5"><StatusChip tone={e.status === 'Completed' ? 'success' : e.status === 'Ongoing' ? 'navy' : 'gold'}>{STATUS_LABEL[e.status] || e.status || '—'}</StatusChip></td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">{e.participants}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink">{rupiah(e.rab)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink">{e.rabPerParticipant === null ? '—' : rupiah(e.rabPerParticipant)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <AdminEmpty>Belum ada acara di {tenureName}.</AdminEmpty>}
      </AdminPanel>
    </div>
  );
}
