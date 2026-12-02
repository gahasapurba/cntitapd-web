import { RotateCcw } from 'lucide-react';
import { Button, Dialog } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

export default function ResetDrawModal() {
  const { event, eventWinners, onResetLuckyDraw, resetConfirmOpen, setResetConfirmOpen } = useRegistrationStats() as Record<string, any>;
  const close = () => setResetConfirmOpen(false);
  return (
    <Dialog open={Boolean(resetConfirmOpen)} onClose={close} role="alertdialog" size="sm" eyebrow="Konfirmasi" title="Reset semua pemenang?"
      footer={<>
        <Button variant="secondary" onClick={close}>Batal</Button>
        <Button variant="danger" icon={<RotateCcw size={16} aria-hidden="true" />}
          onClick={() => { if (onResetLuckyDraw) onResetLuckyDraw(event.id); close(); }}>Ya, reset pemenang</Button>
      </>}>
      <p className="m-0 text-[0.94rem] leading-relaxed text-muted">
        Seluruh {eventWinners.length} pemenang pada acara ini akan dihapus dan semua pendaftar kembali masuk ke undian.
      </p>
    </Dialog>
  );
}
