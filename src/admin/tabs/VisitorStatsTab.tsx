import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePageViewStats } from '../../lib/analytics';
import { NAV_ITEMS } from '../../components/layout/SiteHeader';
import { formatToIndonesianDate } from '../../utils/dateUtils';
import { Button, Notice } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminPanel, AdminSelect } from '../AdminUi';
import { summarizeVisits } from '../visitors/visitorStats';

const PAGE_LABELS: Record<string, string> = Object.fromEntries([...NAV_ITEMS.map((n) => [n.id, n.label]), ['form', 'Formulir & pendaftaran']]);
const RANGES = [7, 30, 90] as const;
const nf = new Intl.NumberFormat('id-ID');
const nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const shortDate = (iso: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** Super-admin view of daily public page visits (counts only; no visitor data is collected). */
export default function VisitorStatsTab() {
  const { activeTab, isSuperAdmin } = useAdminPortal();
  const open = activeTab === 'visitors' && isSuperAdmin;
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = usePageViewStats(days, open);
  const [hovered, setHovered] = useState<number | null>(null);
  const { daily, pages, total, max, busiest } = useMemo(() => summarizeVisits(rows, days), [rows, days]);
  if (!open) return null;

  return (
    <AdminPanel id="admin-visitors" title="Statistik pengunjung"
      description="Jumlah kunjungan halaman publik per hari (WIB). Satu kunjungan dihitung sekali per halaman per sesi browser; admin yang sedang masuk tidak dihitung. Tidak ada cookie, IP, atau data pribadi yang disimpan."
      actions={(
        <div className="flex flex-wrap items-end gap-2">
          <AdminSelect id="admin-visitors-range" label="Rentang waktu" value={String(days)} onChange={(v) => setDays(Number(v) as (typeof RANGES)[number])}>
            {RANGES.map((r) => <option key={r} value={r}>{r} hari terakhir</option>)}
          </AdminSelect>
          <Button size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching} icon={<RefreshCw size={15} aria-hidden="true" />}>Muat ulang</Button>
        </div>
      )}>
      {isLoading ? <AdminEmpty>Memuat statistik…</AdminEmpty> : isError ? (
        <Notice tone="danger" title="Statistik belum bisa dimuat"><span role="alert">{(error as Error)?.message}</span></Notice>
      ) : (
        <>
          <dl className="m-0 grid gap-3 sm:grid-cols-3">
            {[
              { label: `Kunjungan (${days} hari)`, value: nf.format(total) },
              { label: 'Rata-rata per hari', value: nf1.format(total / days) },
              { label: 'Hari tersibuk', value: busiest.views > 0 ? `${shortDate(busiest.day)} · ${nf.format(busiest.views)}` : '—' }
            ].map((s) => (
              <div key={s.label} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-subtle px-4 py-3.5">
                <dt className="text-[0.8rem] font-bold uppercase tracking-wide text-muted">{s.label}</dt>
                <dd className="m-0 text-[1.6rem] font-extrabold leading-tight tabular-nums text-ink">{s.value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="admin-visits-chart-title" className="rounded-2xl border border-line bg-surface p-4">
            <h3 id="admin-visits-chart-title" className="m-0 text-[1rem] font-extrabold text-ink">Kunjungan harian</h3>
            {total === 0 ? <p className="m-0 py-10 text-center text-[0.9rem] text-muted">Belum ada kunjungan tercatat pada rentang ini.</p> : (
              <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                <div className="flex h-48 flex-col justify-between text-right text-[0.72rem] text-muted" aria-hidden="true">
                  <span>{nf.format(max)}</span><span>{nf.format(max / 2)}</span><span>0</span>
                </div>
                <div className="relative h-48">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                    <div className="border-t border-dashed border-line" /><div className="border-t border-dashed border-line" /><div className="border-t border-line" />
                  </div>
                  <ul aria-label="Kunjungan per hari" className="relative m-0 flex h-full list-none items-end gap-[2px] p-0" onMouseLeave={() => setHovered(null)}>
                    {daily.map((d, i) => (
                      <li key={d.day} tabIndex={0} aria-label={`${formatToIndonesianDate(d.day)}: ${nf.format(d.views)} kunjungan`}
                        onMouseEnter={() => setHovered(i)} onFocus={() => setHovered(i)} onBlur={() => setHovered(null)}
                        className="relative flex h-full min-w-0 flex-1 cursor-default items-end outline-none focus-visible:outline-2 focus-visible:outline-navy">
                        <div className="w-full rounded-t-[4px] bg-navy transition-opacity" style={{ height: d.views > 0 ? `max(2px, ${(d.views / max) * 100}%)` : 0, opacity: hovered === null || hovered === i ? 1 : 0.45 }} />
                        {hovered === i && (
                          <div role="tooltip" className={`pointer-events-none absolute bottom-[calc(100%+6px)] z-10 whitespace-nowrap rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[0.78rem] shadow-lg ${i > daily.length / 2 ? 'right-0' : 'left-0'}`}>
                            <span className="block font-bold text-ink">{nf.format(d.views)} kunjungan</span>
                            <span className="text-muted">{formatToIndonesianDate(d.day)}</span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
                <div />
                <div className="mt-1.5 flex justify-between text-[0.72rem] text-muted" aria-hidden="true">
                  <span>{shortDate(daily[0].day)}</span><span>{shortDate(daily[Math.floor(daily.length / 2)].day)}</span><span>{shortDate(daily[daily.length - 1].day)}</span>
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="admin-top-pages-title" className="rounded-2xl border border-line bg-surface p-4">
            <h3 id="admin-top-pages-title" className="m-0 text-[1rem] font-extrabold text-ink">Halaman terpopuler</h3>
            {pages.length === 0 ? <p className="m-0 py-6 text-center text-[0.9rem] text-muted">Belum ada data.</p> : (
              <div className="overflow-x-auto">
                <table className="mt-3 w-full border-collapse text-[0.88rem]">
                  <thead>
                    <tr className="text-left text-[0.74rem] uppercase tracking-wide text-muted">
                      <th scope="col" className="pb-2 font-bold">Halaman</th>
                      <th scope="col" className="w-1/2 pb-2 font-bold"><span className="sr-only">Proporsi</span></th>
                      <th scope="col" className="pb-2 text-right font-bold">Kunjungan</th>
                      <th scope="col" className="pb-2 pl-3 text-right font-bold">Porsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p) => (
                      <tr key={p.page} className="border-t border-line">
                        <th scope="row" className="py-2 pr-3 text-left font-semibold text-ink">{PAGE_LABELS[p.page] || p.page}</th>
                        <td className="py-2" aria-hidden="true">
                          <div className="h-2 rounded-r-[4px] bg-navy" style={{ width: `${(p.views / pages[0].views) * 100}%` }} />
                        </td>
                        <td className="py-2 text-right tabular-nums text-ink">{nf.format(p.views)}</td>
                        <td className="py-2 pl-3 text-right tabular-nums text-muted">{total ? `${Math.round((p.views / total) * 100)}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AdminPanel>
  );
}
