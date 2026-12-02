import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { cn } from '../ui';

/** Bottom-right notice for admin actions (success / error). */
export default function AdminToast({ toast, onClose }: { toast: { message: string; type?: string } | null; onClose: () => void }) {
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed bottom-4 right-4 z-[1100] flex max-w-[calc(100vw-2rem)] justify-end">
      {toast && (
        <div className={cn('pointer-events-auto flex max-w-[420px] items-start gap-3 rounded-2xl border p-4 shadow-card',
          toast.type === 'error' ? 'border-loyal bg-loyal-tint text-loyal-ink' : 'border-kolaboratif bg-kolaboratif-tint text-kolaboratif-ink')}>
          {toast.type === 'error' ? <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <p className="m-0 min-w-0 flex-1 text-[0.9rem] font-semibold leading-snug">{toast.message}</p>
          <button type="button" onClick={onClose} aria-label="Tutup notifikasi"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-current hover:bg-[#00000014]">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
