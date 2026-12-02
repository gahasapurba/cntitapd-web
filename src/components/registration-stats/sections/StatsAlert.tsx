import { UserPlus, X } from 'lucide-react';
import { useRegistrationStats } from '../RegistrationStatsContext';

/** Bottom-right toast for each new registrant (queued by the hook). */
export default function StatsAlert() {
  const { activeAlert, setActiveAlert } = useRegistrationStats() as Record<string, any>;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[900] flex max-w-[calc(100vw-2rem)] justify-end">
      {activeAlert && (
        <div className="pointer-events-auto flex w-[340px] max-w-full items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-kolaboratif-tint text-kolaboratif-ink"><UserPlus size={18} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[0.78rem] font-bold uppercase tracking-[0.06em] text-kolaboratif-ink">Pendaftar baru</p>
            <p className="m-0 mt-0.5 break-words font-extrabold text-ink">Selamat datang, {activeAlert.name}!</p>
          </div>
          <button type="button" onClick={() => setActiveAlert(null)} aria-label="Tutup notifikasi"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-subtle hover:text-ink">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
