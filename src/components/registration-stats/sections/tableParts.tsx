import { Fragment, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsLeft, ChevronsRight, ChevronsUpDown } from 'lucide-react';
import { Button, cn } from '../../../ui';

type Sort = { key: string | null; direction: 'asc' | 'desc' | string };

/** Column header that sorts: a real button inside the th, with aria-sort for screen readers. */
export function SortHeader({ label, sortKey, sort, onSort }: { label: ReactNode; sortKey: string; sort: Sort; onSort: (key: string) => void }) {
  const active = sort.key === sortKey;
  return (
    <th scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-3 py-2.5 text-left">
      <button type="button" onClick={() => onSort(sortKey)}
        className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
        {label}
        {active ? (sort.direction === 'asc' ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />) : <ChevronsUpDown size={13} className="opacity-60" aria-hidden="true" />}
      </button>
    </th>
  );
}

export const tableClass = 'w-full border-collapse text-left text-[0.9rem]';
export const rowClass = 'border-t border-line';
export const selectClass = 'min-h-10 cursor-pointer rounded-xl border border-field-line bg-field px-3 text-[0.88rem] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy';

/** "x–y dari n", rows-per-page select and first/prev/pages/next/last. `pageSize` may be 'all'. */
export function TableFooter({ idPrefix, noun, total, page, pageSize, totalPages, setPage, setPageSize }: {
  idPrefix: string; noun: string; total: number; page: number; pageSize: number | 'all'; totalPages: number;
  setPage: (p: number | ((p: number) => number)) => void; setPageSize: (s: number | 'all') => void;
}) {
  const from = total > 0 ? (pageSize === 'all' ? 1 : (page - 1) * pageSize + 1) : 0;
  const to = pageSize === 'all' ? total : Math.min(page * pageSize, total);
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-3 text-[0.86rem] text-muted">
        <span>{from}–{to} dari {total} {noun}</span>
        <label htmlFor={`${idPrefix}-page-size`} className="inline-flex items-center gap-2">
          Per halaman
          <select id={`${idPrefix}-page-size`} value={pageSize} className={selectClass}
            onChange={(e) => setPageSize(e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10))}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value="all">Semua</option>
          </select>
        </label>
      </div>
      {pageSize !== 'all' && totalPages > 1 && (
        <nav aria-label={`Halaman ${noun}`} className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(1)} aria-label="Halaman pertama" icon={<ChevronsLeft size={14} aria-hidden="true" />} />
          <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Halaman sebelumnya" icon={<ChevronLeft size={14} aria-hidden="true" />} />
          {pages.map((p, i) => (
            <Fragment key={p}>
              {i > 0 && p - pages[i - 1] > 1 && <span className="px-1 text-muted" aria-hidden="true">…</span>}
              <Button size="sm" variant={p === page ? 'primary' : 'secondary'} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)} className={cn('min-w-9 px-2')}>{p}</Button>
            </Fragment>
          ))}
          <Button size="sm" variant="secondary" disabled={page === totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="Halaman berikutnya" icon={<ChevronRight size={14} aria-hidden="true" />} />
          <Button size="sm" variant="secondary" disabled={page === totalPages} onClick={() => setPage(totalPages)} aria-label="Halaman terakhir" icon={<ChevronsRight size={14} aria-hidden="true" />} />
        </nav>
      )}
    </div>
  );
}
