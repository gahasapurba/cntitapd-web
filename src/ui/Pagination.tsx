import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

/**
 * Page buttons with a "x–y dari n" summary. Long ranges collapse to 1 … around … last.
 * `noun` names the items ("album", "apresiasi").
 */
export function Pagination({ page, total, count, perPage, noun, label, onChange }: {
  page: number; total: number; count: number; perPage: number; noun: string; label: string; onChange: (page: number) => void;
}) {
  if (total <= 1) return null;
  const pages = Array.from({ length: total }, (_, i) => i + 1);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="m-0 text-[0.86rem] text-muted">{(page - 1) * perPage + 1}–{Math.min(page * perPage, count)} dari {count} {noun}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => onChange(Math.max(1, page - 1))} icon={<ChevronLeft size={14} aria-hidden="true" />} aria-label="Halaman sebelumnya" />
        {pages.map((pg) => {
          if (total > 7 && Math.abs(pg - page) > 2 && pg !== 1 && pg !== total) {
            return pg === 2 || pg === total - 1 ? <span key={pg} className="px-1 text-muted" aria-hidden="true">…</span> : null;
          }
          return (
            <Button key={pg} size="sm" variant={pg === page ? 'primary' : 'secondary'} aria-current={pg === page ? 'page' : undefined} onClick={() => onChange(pg)} className="min-w-9 px-2">{pg}</Button>
          );
        })}
        <Button size="sm" variant="secondary" disabled={page === total} onClick={() => onChange(Math.min(total, page + 1))} icon={<ChevronRight size={14} aria-hidden="true" />} aria-label="Halaman berikutnya" />
      </div>
    </nav>
  );
}
