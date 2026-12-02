import { Trash2 } from 'lucide-react';
import { Button, Dialog } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

export default function DeleteWinnerModal() {
  const { getWinnerDisplayName, onDeleteLuckyDraw, setWinnerToDelete, winnerToDelete } = useRegistrationStats() as Record<string, any>;
  const close = () => setWinnerToDelete(null);
  return (
    <Dialog open={Boolean(winnerToDelete)} onClose={close} role="alertdialog" size="sm" eyebrow="Konfirmasi" title="Hapus pemenang ini?"
      footer={<>
        <Button variant="secondary" onClick={close}>Batal</Button>
        <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />}
          onClick={() => { if (onDeleteLuckyDraw) onDeleteLuckyDraw(winnerToDelete.id); close(); }}>Ya, hapus pemenang</Button>
      </>}>
      {winnerToDelete && (
        <p className="m-0 text-[0.94rem] leading-relaxed text-muted">
          <strong className="text-ink">"{getWinnerDisplayName(winnerToDelete)}"</strong> akan kembali berstatus belum menang dan bisa diundi lagi pada sesi berikutnya.
        </p>
      )}
    </Dialog>
  );
}
