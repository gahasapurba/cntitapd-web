import { Award, Download, Gift, RotateCcw, Search, Sparkles, Timer, Trash2, Trophy } from 'lucide-react';
import { formatWibTimestamp } from '../../../utils/dateUtils';
import { AkhlakBand, Button, Card, Chip, Container, Eyebrow, cn, fieldClass } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';
import { SortHeader, TableFooter, rowClass, selectClass, tableClass } from './tableParts';

type R = Record<string, any>;
const labelClass = 'mb-2 block text-[0.88rem] font-bold text-ink';

function PoolTile({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={cn('rounded-2xl px-4 py-3 text-center', tone)}>
      <p className="m-0 text-[0.74rem] font-bold uppercase tracking-[0.06em]">{label}</p>
      <p className="m-0 mt-0.5 text-[1.5rem] font-extrabold leading-none tabular-nums">{value}</p>
    </div>
  );
}

/** Prize name, number of winners, displayed field, and the navy stage that runs the draw. */
function DrawControls({ s }: { s: R }) {
  const { allCandidates, connectedForm, countdown, drawCount, eligiblePool, eventWinners, handleDrawCountChange, handleRunLuckyDraw, isRolling, prizeName, rollingName, selectedDrawFieldId, setPrizeName, setSelectedDrawFieldId } = s;
  const noneLeft = eligiblePool.length === 0;
  return (
    <Card as="section" padding="lg" aria-labelledby="draw-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Eyebrow className="inline-flex items-center gap-1.5"><Trophy size={14} aria-hidden="true" /> Undian doorprize</Eyebrow>
          <h2 id="draw-title" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Undi pemenang</h2>
          <p className="m-0 mt-1 text-[0.9rem] text-muted">Kandidat hanya diambil dari pendaftar formulir acara yang sah.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <PoolTile label="Pendaftar" value={allCandidates.length} tone="bg-subtle text-ink" />
          <PoolTile label="Sudah menang" value={eventWinners.length} tone="bg-adaptif-tint text-adaptif-ink" />
          <PoolTile label="Siap diundi" value={eligiblePool.length} tone="bg-kolaboratif-tint text-kolaboratif-ink" />
        </div>
      </div>

      <div className="grid gap-4 rounded-2xl border border-line bg-subtle p-4 md:grid-cols-3">
        <div>
          <label htmlFor="draw-prize" className={labelClass}>Nama hadiah / sesi</label>
          <input id="draw-prize" type="text" value={prizeName} onChange={(e) => setPrizeName(e.target.value)} placeholder="Mis. Hadiah utama, smart watch" className={fieldClass(false)} />
        </div>
        <div>
          <label htmlFor="draw-count" className={labelClass}>Jumlah pemenang</label>
          <input id="draw-count" type="number" min={1} max={Math.max(1, eligiblePool.length)} value={drawCount} onChange={(e) => handleDrawCountChange(e.target.value)}
            aria-describedby="draw-count-hint" className={fieldClass(false)} />
          <p id="draw-count-hint" className="m-0 mt-1.5 text-[0.82rem] text-muted">Maksimal {eligiblePool.length} (yang belum menang)</p>
        </div>
        <div>
          <label htmlFor="draw-field" className={labelClass}>Kolom yang ditampilkan</label>
          <select id="draw-field" value={selectedDrawFieldId} onChange={(e) => setSelectedDrawFieldId(e.target.value)} aria-describedby="draw-field-hint" className={fieldClass(false, 'cursor-pointer')}>
            {(connectedForm?.fields || []).map((f: R) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <p id="draw-field-hint" className="m-0 mt-1.5 text-[0.82rem] text-muted">Nilai kolom ini diacak di layar saat mengundi.</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-[24px] bg-hero text-center text-hero-ink">
        <div className="flex flex-col items-center gap-3 px-6 py-10" aria-live="polite">
          {isRolling ? (
            <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hero-tile px-4 py-1.5 text-[0.9rem] font-bold text-gold">
              <Timer size={16} aria-hidden="true" /> Mengacak · {countdown} detik
            </p>
          ) : (
            <p className="m-0 inline-flex items-center gap-2 text-[0.82rem] font-bold uppercase tracking-[0.1em] text-hero-muted"><Gift size={15} aria-hidden="true" /> {prizeName || 'Doorprize'}</p>
          )}
          <p className={cn('m-0 min-h-[1.2em] break-words text-[clamp(1.8rem,5vw,3.2rem)] font-extrabold leading-tight', isRolling && 'text-gold')}>
            {isRolling ? rollingName : (noneLeft ? 'Semua pendaftar sudah menang' : 'Siap mengundi')}
          </p>
          <p className="m-0 text-[0.92rem] text-hero-muted">{eligiblePool.length} kandidat siap diundi</p>
          <Button variant="gold" size="lg" className="mt-3" disabled={isRolling || noneLeft} loading={isRolling} onClick={handleRunLuckyDraw}
            icon={<Sparkles size={18} aria-hidden="true" />}>
            {isRolling ? `Mengundi (${countdown} dtk)…` : `Undi ${drawCount} pemenang`}
          </Button>
        </div>
        <AkhlakBand thickness={5} />
      </div>
    </Card>
  );
}

function Winners({ s }: { s: R }) {
  const {
    connectedForm, dropdownFields, eventWinners, filteredWinners, getDropdownOptions, handleExportWinnersCsv, handleResetWinnerFilters, handleWinnerHeaderSort,
    hasActiveWinnerFilters, paginatedWinners, setResetConfirmOpen, setWinnerCurrentPage, setWinnerDropdownFilters, setWinnerPageSize, setWinnerPrizeFilter,
    setWinnerSearchQuery, setWinnerToDelete, totalFilteredWinners, totalWinnerPages, uniquePrizeNames, winnerCurrentPage, winnerDropdownFilters, winnerPageSize,
    winnerPrizeFilter, winnerSearchPlaceholder, winnerSearchQuery, winnerSortConfig
  } = s;
  const fields: R[] = connectedForm?.fields || [];
  return (
    <Card as="section" padding="lg" aria-labelledby="winners-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="winners-title" className="m-0 inline-flex items-center gap-2 text-[1.25rem] font-extrabold text-ink"><Award size={20} className="text-gold-ink" aria-hidden="true" /> Pemenang ({filteredWinners.length})</h2>
          <p className="m-0 mt-1 text-[0.88rem] text-muted">Cari, saring per hadiah, dan urutkan pemenang yang sah.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="gold" onClick={handleExportWinnersCsv} disabled={eventWinners.length === 0} icon={<Download size={14} aria-hidden="true" />}>Ekspor CSV</Button>
          {eventWinners.length > 0 && <Button size="sm" variant="secondary" onClick={() => setResetConfirmOpen(true)} icon={<RotateCcw size={14} aria-hidden="true" />}>Reset semua</Button>}
        </div>
      </div>

      {eventWinners.length === 0 ? (
        <p className="m-0 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-[0.92rem] text-muted">
          Belum ada pemenang untuk acara ini. Tekan <strong className="text-ink">Undi pemenang</strong> untuk memulai.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <label htmlFor="winner-search" className="sr-only">Cari pemenang</label>
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
              <input id="winner-search" type="search" placeholder={winnerSearchPlaceholder} value={winnerSearchQuery} onChange={(e) => setWinnerSearchQuery(e.target.value)} className={fieldClass(false, 'pl-10')} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {uniquePrizeNames.length > 1 && (
                <label className="w-full sm:w-auto"><span className="sr-only">Saring hadiah</span>
                  <select value={winnerPrizeFilter} onChange={(e) => setWinnerPrizeFilter(e.target.value)} className={cn(selectClass, 'w-full sm:w-auto')}>
                    <option value="ALL">Semua hadiah</option>
                    {uniquePrizeNames.map((p: string, i: number) => <option key={i} value={p}>{p}</option>)}
                  </select>
                </label>
              )}
              {dropdownFields.map((df: R) => (
                <label key={df.id} className="w-full sm:w-auto"><span className="sr-only">Saring {df.label}</span>
                  <select value={winnerDropdownFilters[df.id] || 'ALL'} onChange={(e) => setWinnerDropdownFilters((prev: R) => ({ ...prev, [df.id]: e.target.value }))} className={cn(selectClass, 'w-full sm:w-auto sm:max-w-[16rem]')}>
                    <option value="ALL">Semua {String(df.label).toLowerCase()}</option>
                    {getDropdownOptions(df).map((opt: string, i: number) => <option key={i} value={opt}>{opt}</option>)}
                  </select>
                </label>
              ))}
              {hasActiveWinnerFilters && <Button size="sm" variant="ghost" onClick={handleResetWinnerFilters} icon={<RotateCcw size={14} aria-hidden="true" />}>Hapus filter</Button>}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">Pemenang undian</caption>
              <thead>
                <tr>
                  <SortHeader label="No undian" sortKey="drawNumber" sort={winnerSortConfig} onSort={handleWinnerHeaderSort} />
                  {fields.map((f) => <SortHeader key={f.id} label={f.label} sortKey={f.id} sort={winnerSortConfig} onSort={handleWinnerHeaderSort} />)}
                  <SortHeader label="Hadiah" sortKey="prizeName" sort={winnerSortConfig} onSort={handleWinnerHeaderSort} />
                  <SortHeader label="Waktu menang" sortKey="drawnAt" sort={winnerSortConfig} onSort={handleWinnerHeaderSort} />
                  <th scope="col" className="px-3 py-2.5 text-center text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedWinners.length > 0 ? paginatedWinners.map((winner: R, idx: number) => {
                  const subData = winner.submissionData || {};
                  const raw = winner.drawnAt || winner.created_at || winner.createdAt;
                  const name = String(subData[fields[0]?.label] ?? subData[fields[0]?.id] ?? winner.winnerName ?? 'pemenang');
                  return (
                    <tr key={winner.id || idx} className={rowClass}>
                      <td className="whitespace-nowrap px-3 py-2.5 font-extrabold text-gold-ink tabular-nums">#{winner.drawNumber || idx + 1}</td>
                      {fields.map((f, col) => (
                        <td key={f.id} className={cn('px-3 py-2.5 text-ink', col === 0 && 'font-bold')}>{String(subData[f.label] ?? subData[f.id] ?? (col === 0 ? winner.winnerName : '-') ?? '-')}</td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-2.5"><Chip tone="gold">{winner.prizeTitle || winner.prizeName || 'Doorprize Utama'}</Chip></td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[0.84rem] text-muted">{formatWibTimestamp(raw).shortDate || formatWibTimestamp(raw).exact || '-'}</td>
                      <td className="px-3 py-2.5 text-center">
                        <button type="button" onClick={() => setWinnerToDelete(winner)} aria-label={`Hapus ${name} dari daftar pemenang`} title="Hapus pemenang ini (peserta bisa diundi lagi)"
                          className="grid size-9 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-loyal-ink hover:bg-loyal-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr className={rowClass}>
                    <td colSpan={4 + fields.length} className="px-3 py-10 text-center text-muted">
                      {hasActiveWinnerFilters ? 'Tidak ada pemenang yang cocok dengan filter.' : 'Belum ada pemenang untuk acara ini.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TableFooter idPrefix="winners" noun="pemenang" total={totalFilteredWinners} page={winnerCurrentPage} pageSize={winnerPageSize} totalPages={totalWinnerPages} setPage={setWinnerCurrentPage} setPageSize={setWinnerPageSize} />
        </>
      )}
    </Card>
  );
}

export default function LuckyDrawView() {
  const s = useRegistrationStats() as R;
  if (!s.isLuckyDrawEnabled || s.activeView !== 'luckydraw') return null;
  return (
    <Container className="flex flex-col gap-6">
      <DrawControls s={s} />
      <Winners s={s} />
    </Container>
  );
}
