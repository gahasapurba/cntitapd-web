import { BarChart3, Check, Copy, Download, QrCode, RotateCcw, Search, Trophy } from 'lucide-react';
import { formatWibTimestamp } from '../../../utils/dateUtils';
import { Button, Card, Chip, Container, Eyebrow, Segmented, cn, fieldClass } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';
import { SortHeader, TableFooter, rowClass, selectClass, tableClass } from './tableParts';

type R = Record<string, any>;

/** QR for walk-in registration on the venue screen (hidden once the form closes). */
function QrPanel({ s }: { s: R }) {
  const { copySuccess, event, handleCopyLink, handleGeneratePoster, isGeneratingPoster, qrCodeDataUrl } = s;
  return (
    <Card as="section" padding="lg" aria-labelledby="qr-title" className="flex flex-col items-center gap-4 text-center">
      <div>
        <Eyebrow className="inline-flex items-center gap-1.5"><QrCode size={14} aria-hidden="true" /> Pendaftaran di lokasi</Eyebrow>
        <h2 id="qr-title" className="m-0 mt-1 text-[1.25rem] font-extrabold text-ink">Pindai QR di layar</h2>
        <p className="m-0 mt-1 text-[0.88rem] text-muted">Arahkan kamera ponsel ke kode di bawah untuk mendaftar.</p>
      </div>
      <div className="aspect-square w-full max-w-[240px] rounded-2xl border border-line bg-white p-3">
        {qrCodeDataUrl
          ? <img src={qrCodeDataUrl} alt={`QR pendaftaran ${event.title}`} className="block size-full" />
          : <div className="grid size-full place-items-center text-[0.86rem] font-bold text-[#334155]">Memuat QR…</div>}
      </div>
      <p className="m-0 text-[0.84rem] text-muted">{event.location || 'Mandiri Digital Tower Jakarta'}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="secondary" onClick={handleCopyLink} icon={copySuccess ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}>
          {copySuccess ? 'Tersalin' : 'Salin tautan'}
        </Button>
        <Button size="sm" variant="secondary" loading={isGeneratingPoster} onClick={handleGeneratePoster} icon={<Download size={14} aria-hidden="true" />}>
          {isGeneratingPoster ? 'Menyiapkan…' : 'Poster HD (PNG)'}
        </Button>
      </div>
    </Card>
  );
}

/** One-series horizontal bar chart of the chosen choice field, largest first, values labelled directly. */
function Distribution({ s }: { s: R }) {
  const { activeDiagramFieldId, choiceFields, diagramData, setActiveDiagramFieldId } = s;
  const items = [...diagramData.items].sort((a: R, b: R) => b.count - a.count || String(a.label).localeCompare(String(b.label)));
  const max = Math.max(1, ...items.map((i: R) => i.count));
  return (
    <Card as="section" padding="lg" aria-labelledby="dist-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow className="inline-flex items-center gap-1.5"><BarChart3 size={14} aria-hidden="true" /> Sebaran pendaftar</Eyebrow>
          <h2 id="dist-title" className="m-0 mt-1 text-[1.25rem] font-extrabold text-ink">Menurut {String(diagramData.fieldLabel || 'pilihan').toLowerCase()}</h2>
        </div>
        <Chip tone="neutral">{diagramData.filledCount} dari {diagramData.totalCategories} pilihan terisi</Chip>
      </div>
      {choiceFields.length > 1 && (
        <Segmented label="Kolom yang dipetakan" options={choiceFields.map((cf: R) => ({ key: cf.id, label: cf.label, active: (activeDiagramFieldId || choiceFields[0]?.id) === cf.id, onClick: () => setActiveDiagramFieldId(cf.id) }))} />
      )}
      {items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label={`Jumlah pendaftar menurut ${diagramData.fieldLabel}`}>
          {items.map((item: R) => (
            <li key={item.label} title={`${item.label}: ${item.count} pendaftar (${item.percentage}%)`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1.5 py-1.5 hover:bg-subtle sm:grid-cols-[minmax(7rem,14rem)_minmax(0,1fr)_5.5rem]">
              <span className="truncate text-[0.88rem] font-semibold text-ink">{item.label}</span>
              {/* Phones: label + value on one line, bar full width below. sm+: one row. */}
              <span className="col-span-2 row-start-2 h-3 overflow-hidden rounded-full bg-line sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-hidden="true">
                <span className="block h-full rounded-full bg-amanah" style={{ width: item.count ? `${Math.max(3, (item.count / max) * 100)}%` : '0%' }} />
              </span>
              <span className="text-right text-[0.86rem] tabular-nums text-muted sm:col-start-3 sm:row-start-1"><strong className="text-ink">{item.count}</strong> · {item.percentage}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 rounded-2xl border border-dashed border-line px-4 py-6 text-center text-[0.9rem] text-muted">Belum ada jawaban untuk kolom ini.</p>
      )}
      <p className="m-0 text-[0.82rem] text-muted">Diperbarui otomatis setiap ada pendaftar baru.</p>
    </Card>
  );
}

function Registrants({ s }: { s: R }) {
  const {
    connectedForm, currentPage, dropdownFields, dropdownFilters, filteredSubmissions, formSubmissions, getDropdownOptions, handleExportCsv,
    handleHeaderSort, handleResetFilters, hasActiveFilters, isLuckyDrawEnabled, pageSize, paginatedSubmissions, searchPlaceholder, searchQuery,
    setCurrentPage, setDropdownFilters, setPageSize, setSearchQuery, setWinnerFilter, sortConfig, totalFiltered, totalPages, winnerFilter, wonIdsSet
  } = s;
  const fields: R[] = connectedForm?.fields || [];
  return (
    <Card as="section" padding="lg" aria-labelledby="registrants-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="registrants-title" className="m-0 text-[1.25rem] font-extrabold text-ink">Daftar pendaftar ({filteredSubmissions.length})</h2>
          <p className="m-0 mt-1 text-[0.88rem] text-muted">Cari, saring, dan urutkan seluruh isian formulir terhubung.</p>
        </div>
        <Button size="sm" variant="gold" onClick={handleExportCsv} disabled={formSubmissions.length === 0} icon={<Download size={14} aria-hidden="true" />}>Ekspor CSV</Button>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor="registrant-search" className="sr-only">Cari pendaftar</label>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
          <input id="registrant-search" type="search" placeholder={searchPlaceholder} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className={fieldClass(false, 'pl-10')} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dropdownFields.map((df: R) => (
            <label key={df.id} className="flex w-full items-center sm:inline-flex sm:w-auto">
              <span className="sr-only">Saring {df.label}</span>
              <select value={dropdownFilters[df.id] || 'ALL'} onChange={(e) => setDropdownFilters((prev: R) => ({ ...prev, [df.id]: e.target.value }))} className={cn(selectClass, 'w-full sm:w-auto sm:max-w-[16rem]')}>
                <option value="ALL">Semua {String(df.label).toLowerCase()}</option>
                {getDropdownOptions(df).map((opt: string, i: number) => <option key={i} value={opt}>{opt}</option>)}
              </select>
            </label>
          ))}
          {isLuckyDrawEnabled && (
            <label className="flex w-full items-center sm:inline-flex sm:w-auto">
              <span className="sr-only">Saring status undian</span>
              <select value={winnerFilter} onChange={(e) => setWinnerFilter(e.target.value)} className={cn(selectClass, 'w-full sm:w-auto')}>
                <option value="ALL">Semua peserta</option>
                <option value="WINNERS">Hanya pemenang</option>
                <option value="NOT_WINNERS">Belum menang</option>
              </select>
            </label>
          )}
          {hasActiveFilters && <Button size="sm" variant="ghost" onClick={handleResetFilters} icon={<RotateCcw size={14} aria-hidden="true" />}>Hapus filter</Button>}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className={tableClass}>
          <caption className="sr-only">Daftar pendaftar {connectedForm?.title}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-12 px-3 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted">No</th>
              {fields.map((f) => <SortHeader key={f.id} label={f.label} sortKey={f.id} sort={sortConfig} onSort={handleHeaderSort} />)}
              <SortHeader label="Waktu daftar" sortKey="createdAt" sort={sortConfig} onSort={handleHeaderSort} />
            </tr>
          </thead>
          <tbody>
            {paginatedSubmissions.length > 0 ? paginatedSubmissions.map((sub: R, idx: number) => {
              const isWinner = wonIdsSet.has(sub.id);
              const rowIndex = pageSize === 'all' ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
              const raw = sub.createdAt || sub.created_at || sub.submittedAt;
              return (
                <tr key={sub.id} className={rowClass}>
                  <td className="px-3 py-2.5 text-muted tabular-nums">{rowIndex}</td>
                  {fields.map((f, col) => (
                    <td key={f.id} className={cn('px-3 py-2.5 text-ink', col === 0 && 'font-bold')}>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {String(sub.data?.[f.label] ?? sub.data?.[f.id] ?? '-')}
                        {col === 0 && isWinner && isLuckyDrawEnabled && <Chip tone="gold" className="py-0.5! text-[0.72rem]"><Trophy size={12} aria-hidden="true" />Pemenang</Chip>}
                      </span>
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2.5 text-[0.84rem] text-muted">{formatWibTimestamp(raw).shortDate || formatWibTimestamp(raw).exact || '-'}</td>
                </tr>
              );
            }) : (
              <tr className={rowClass}>
                <td colSpan={2 + fields.length} className="px-3 py-10 text-center text-muted">
                  {hasActiveFilters ? 'Tidak ada pendaftar yang cocok dengan filter.' : 'Belum ada yang mendaftar di formulir ini.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TableFooter idPrefix="registrants" noun="pendaftar" total={totalFiltered} page={currentPage} pageSize={pageSize} totalPages={totalPages} setPage={setCurrentPage} setPageSize={setPageSize} />
    </Card>
  );
}

export default function StatsView() {
  const s = useRegistrationStats() as R;
  const { activeView, isFormClosed, isLuckyDrawEnabled } = s;
  // Falls back to statistics if the draw view is open but the draw was switched off
  if (activeView !== 'stats' && !(activeView === 'luckydraw' && !isLuckyDrawEnabled)) return null;
  return (
    <Container className="flex flex-col gap-6">
      <div className={cn('grid items-start gap-6', !isFormClosed && 'lg:grid-cols-[320px_minmax(0,1fr)]')}>
        {!isFormClosed && <QrPanel s={s} />}
        <Distribution s={s} />
      </div>
      <Registrants s={s} />
    </Container>
  );
}
