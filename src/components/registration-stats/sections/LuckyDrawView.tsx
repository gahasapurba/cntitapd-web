import { useEffect, useMemo, useState } from 'react';
import { Award, Download, Gift, RotateCcw, Search, Sparkles, Timer, Trash2, Trophy, UserCheck, UserMinus, Users } from 'lucide-react';
import { formatWibTimestamp } from '../../../utils/dateUtils';
import { ValueBand, Button, Card, Chip, Container, Eyebrow, Segmented, cn, fieldClass } from '../../../ui';
import type { ChipTone } from '../../../ui';
import { filterCandidates, type DrawStatus } from '../drawPool';
import { Switch } from '../../../admin/AdminUi';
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
  const { allCandidates, connectedForm, countdown, drawCount, eligiblePool, eventWinners, excludedCandidates, handleDrawCountChange, handleRunLuckyDraw, isRolling, presentOnly, prizeName, rollingName, selectedDrawFieldId, setPresentOnly, setPrizeName, setSelectedDrawFieldId } = s;
  const noneLeft = eligiblePool.length === 0;
  return (
    <Card as="section" padding="lg" aria-labelledby="draw-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Eyebrow className="inline-flex items-center gap-1.5"><Trophy size={14} aria-hidden="true" /> Undian doorprize</Eyebrow>
          <h2 id="draw-title" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Undi pemenang</h2>
          <p className="m-0 mt-1 text-[0.9rem] text-muted">Kandidat hanya diambil dari pendaftar formulir acara yang sah. Peserta yang ditolak atau dikecualikan tidak ikut diundi.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <PoolTile label="Pendaftar" value={allCandidates.length} tone="bg-subtle text-ink" />
          <PoolTile label="Dikecualikan" value={excludedCandidates.length} tone="bg-subtle text-muted" />
          <PoolTile label="Sudah menang" value={eventWinners.length} tone="bg-violet-tint text-violet-ink" />
          <PoolTile label="Siap diundi" value={eligiblePool.length} tone="bg-green-tint text-green-ink" />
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
          <p id="draw-count-hint" className="m-0 mt-1.5 text-[0.82rem] text-muted">Maksimal {eligiblePool.length} {presentOnly ? '(sudah hadir, belum menang, tidak dikecualikan)' : '(belum menang dan tidak dikecualikan)'}</p>
        </div>
        <div>
          <label htmlFor="draw-field" className={labelClass}>Kolom yang ditampilkan</label>
          <select id="draw-field" value={selectedDrawFieldId} onChange={(e) => setSelectedDrawFieldId(e.target.value)} aria-describedby="draw-field-hint" className={fieldClass(false, 'cursor-pointer')}>
            {(connectedForm?.fields || []).map((f: R) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <p id="draw-field-hint" className="m-0 mt-1.5 text-[0.82rem] text-muted">Nilai kolom ini diacak di layar saat mengundi.</p>
        </div>
      </div>

      <Switch checked={Boolean(presentOnly)} disabled={isRolling} onChange={setPresentOnly} label="Hanya undi yang sudah hadir"
        description="Peserta yang belum check-in tidak ikut diundi. Matikan untuk mengundi semua pendaftar." />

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
            {isRolling ? rollingName : (noneLeft ? (presentOnly ? 'Belum ada peserta hadir yang bisa diundi' : excludedCandidates.length || !allCandidates.length ? 'Tidak ada kandidat tersisa' : 'Semua pendaftar sudah menang') : 'Siap mengundi')}
          </p>
          <p className="m-0 text-[0.92rem] text-hero-muted">{eligiblePool.length} kandidat siap diundi</p>
          <Button variant="gold" size="lg" className="mt-3" disabled={isRolling || noneLeft} loading={isRolling} onClick={handleRunLuckyDraw}
            icon={<Sparkles size={18} aria-hidden="true" />}>
            {isRolling ? `Mengundi (${countdown} dtk)…` : `Undi ${drawCount} pemenang`}
          </Button>
        </div>
        <ValueBand thickness={5} />
      </div>
    </Card>
  );
}

const STATUS_META: Record<DrawStatus, { label: string; tone: ChipTone }> = {
  eligible: { label: 'Siap diundi', tone: 'green' },
  absent: { label: 'Belum hadir', tone: 'neutral' },
  excluded: { label: 'Dikecualikan', tone: 'neutral' },
  won: { label: 'Sudah menang', tone: 'gold' }
};

/** Registrants of the draw; the committee can exclude people (e.g. organisers, absentees) so they are not drawn. */
function Participants({ s }: { s: R }) {
  const { allCandidates, candidateStatus, canExclude, exclusionSaving, getCandidateDrawDisplay, isRolling, presentOnly, setDrawExclusion } = s;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<DrawStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(10);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');

  const statusOf = (c: R): DrawStatus => candidateStatus(c);
  const counts = useMemo(() => {
    const c = { all: allCandidates.length, eligible: 0, absent: 0, excluded: 0, won: 0 } as Record<string, number>;
    allCandidates.forEach((x: R) => { c[candidateStatus(x)] += 1; });
    return c;
  }, [allCandidates, candidateStatus]);
  const filtered = useMemo(() => filterCandidates(allCandidates, candidateStatus, { query, status, display: getCandidateDrawDisplay }),
    [allCandidates, candidateStatus, status, query, getCandidateDrawDisplay]);
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, totalPages);
  const rows = pageSize === 'all' ? filtered : filtered.slice((current - 1) * pageSize, current * pageSize);
  const selectable = rows.filter((c: R) => statusOf(c) !== 'won');
  const pickedList = allCandidates.filter((c: R) => selected.has(c.id));
  const busy = exclusionSaving || isRolling || !canExclude;
  const allOnPage = selectable.length > 0 && selectable.every((c: R) => selected.has(c.id));

  const toggle = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const togglePage = () => setSelected((prev) => {
    const n = new Set(prev);
    selectable.forEach((c: R) => (allOnPage ? n.delete(c.id) : n.add(c.id)));
    return n;
  });
  const apply = async (list: R[], excluded: boolean) => {
    const targets = list.filter((c) => (excluded ? ['eligible', 'absent'] : ['excluded']).includes(statusOf(c)));
    if (!targets.length) { setMessage(excluded ? 'Peserta terpilih sudah dikecualikan.' : 'Peserta terpilih sudah ikut undian.'); return; }
    const ok = await setDrawExclusion(targets, excluded);
    if (ok) {
      setSelected(new Set());
      setMessage(excluded ? `${targets.length} peserta dikecualikan dari undian.` : `${targets.length} peserta diikutkan lagi dalam undian.`);
    } else {
      setMessage('Perubahan belum tersimpan. Periksa koneksi lalu coba lagi.');
    }
  };
  const resetPage = () => setPage(1);
  useEffect(() => { if (!presentOnly) setStatus((v) => (v === 'absent' ? 'all' : v)); }, [presentOnly]);

  return (
    <Card as="section" padding="lg" aria-labelledby="draw-people-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="draw-people-title" className="m-0 inline-flex items-center gap-2 text-[1.25rem] font-extrabold text-ink"><Users size={20} className="text-navy-ink" aria-hidden="true" /> Peserta undian ({allCandidates.length})</h2>
          <p className="m-0 mt-1 text-[0.88rem] text-muted">Pilih peserta yang tidak boleh ikut diundi (mis. panitia atau yang tidak hadir). Jumlah yang siap diundi langsung berkurang.</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor="draw-people-search" className="sr-only">Cari peserta undian</label>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
          <input id="draw-people-search" type="search" placeholder="Cari nama, departemen, atau identitas" value={query}
            onChange={(e) => { setQuery(e.target.value); resetPage(); }} className={fieldClass(false, 'pl-10')} />
        </div>
        <Segmented label="Saring status peserta" options={(['all', 'eligible', 'absent', 'excluded', 'won'] as const).filter((k) => k !== 'absent' || presentOnly).map((k) => ({
          key: k, label: `${k === 'all' ? 'Semua' : STATUS_META[k].label} (${counts[k]})`, active: status === k, onClick: () => { setStatus(k); resetPage(); }
        }))} />
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-navy-ink/30 bg-subtle px-3 py-2.5" role="group" aria-label="Aksi untuk peserta terpilih">
          <strong className="mr-1 text-[0.9rem] text-ink">{selected.size} dipilih</strong>
          <Button size="sm" variant="danger" disabled={busy} loading={exclusionSaving} onClick={() => apply(pickedList, true)} icon={<UserMinus size={15} aria-hidden="true" />}>Kecualikan dari undian</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => apply(pickedList, false)} icon={<UserCheck size={15} aria-hidden="true" />}>Ikutkan lagi</Button>
          <Button size="sm" variant="ghost" disabled={exclusionSaving} onClick={() => setSelected(new Set())}>Batal pilih</Button>
        </div>
      )}
      <p className="m-0 text-[0.86rem] text-muted empty:hidden" role="status" aria-live="polite">{message}</p>

      <div className="overflow-x-auto">
        <table className={tableClass}>
          <caption className="sr-only">Peserta undian beserta statusnya</caption>
          <thead>
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5">
                <input type="checkbox" checked={allOnPage} disabled={!selectable.length || busy} onChange={togglePage}
                  aria-label="Pilih semua peserta di halaman ini" className="size-4 cursor-pointer accent-[#0a3e80]" />
              </th>
              {['Peserta', 'Departemen', 'Status'].map((h) => <th key={h} scope="col" className={cn('px-3 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted', h === 'Departemen' && 'max-sm:hidden')}>{h}</th>)}
              <th scope="col" className="px-3 py-2.5 text-right text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted"><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((c: R) => {
              const st = statusOf(c);
              const shown = getCandidateDrawDisplay(c);
              return (
                <tr key={c.id} className={cn(rowClass, st === 'excluded' && 'bg-subtle')}>
                  <td className="px-3 py-2.5">
                    {st !== 'won' && <input type="checkbox" checked={selected.has(c.id)} disabled={busy} onChange={() => toggle(c.id)}
                      aria-label={`Pilih ${c.name}`} className="size-4 cursor-pointer accent-[#0a3e80]" />}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={cn('block font-bold', st === 'excluded' ? 'text-muted line-through' : 'text-ink')}>{c.name}</span>
                    {(() => {
                      const extra = [shown !== c.name ? shown : '', c.identifier !== '-' ? c.identifier : ''].filter(Boolean).join(' · ');
                      return extra ? <span className="block text-[0.8rem] text-muted">{extra}</span> : null;
                    })()}
                  </td>
                  <td className="px-3 py-2.5 text-muted max-sm:hidden">{c.department}</td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <Chip tone={STATUS_META[st].tone}>{STATUS_META[st].label}</Chip>
                    {st === 'excluded' && c.excludedAt && (
                      <span className="mt-1 block whitespace-normal text-[0.76rem] text-muted">sejak {formatWibTimestamp(c.excludedAt).exact}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {(st === 'eligible' || st === 'absent') && <Button size="sm" variant="ghost" disabled={busy} onClick={() => apply([c], true)} aria-label={`Kecualikan ${c.name} dari undian`} icon={<UserMinus size={15} aria-hidden="true" />}><span className="max-sm:hidden">Kecualikan</span></Button>}
                    {st === 'excluded' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => apply([c], false)} aria-label={`Ikutkan lagi ${c.name} dalam undian`} icon={<UserCheck size={15} aria-hidden="true" />}><span className="max-sm:hidden">Ikutkan lagi</span></Button>}
                  </td>
                </tr>
              );
            }) : (
              <tr className={rowClass}><td colSpan={5} className="px-3 py-10 text-center text-muted">{allCandidates.length ? 'Tidak ada peserta yang cocok dengan pencarian atau filter.' : 'Belum ada pendaftar.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <TableFooter idPrefix="draw-people" noun="peserta" total={filtered.length} page={current} pageSize={pageSize} totalPages={totalPages} setPage={setPage}
        setPageSize={(v) => { setPageSize(v); resetPage(); }} />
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
                          className="grid size-9 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-red-ink hover:bg-red-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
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
      <Participants s={s} />
      <Winners s={s} />
    </Container>
  );
}
