import { ArrowLeft, ExternalLink, Lock } from 'lucide-react';
import { Button, Container } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

/** Back link, live-sync indicator and a shortcut to the connected form. */
export default function StatsHeader() {
  const { connectedForm, isFormClosed, onBack, onNavigateForm } = useRegistrationStats();
  return (
    <Container className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="ghost" size="sm" onClick={onBack} icon={<ArrowLeft size={16} aria-hidden="true" />}>Kembali ke kalender acara</Button>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-kolaboratif-tint px-3 py-1.5 text-[0.8rem] font-bold text-kolaboratif-ink">
          <span aria-hidden="true" className="size-2 rounded-full bg-kolaboratif motion-safe:animate-pulse" /> Pembaruan langsung aktif
        </span>
        {connectedForm && (
          <Button size="sm" variant="secondary" disabled={isFormClosed}
            onClick={() => { if (!isFormClosed && onNavigateForm) onNavigateForm(connectedForm.id); }}
            icon={isFormClosed ? <Lock size={14} aria-hidden="true" /> : <ExternalLink size={14} aria-hidden="true" />}
            title={isFormClosed ? 'Formulir sudah ditutup' : 'Buka formulir pendaftaran'}>
            {isFormClosed ? 'Formulir ditutup' : 'Buka formulir'}
          </Button>
        )}
      </div>
    </Container>
  );
}
