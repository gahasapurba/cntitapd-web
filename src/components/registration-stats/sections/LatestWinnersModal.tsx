import { RotateCcw, Trophy } from 'lucide-react';
import { Button, Chip, Dialog, Notice } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

type R = Record<string, any>;

/** Shown right after a draw: every new winner with all of their form answers. */
export default function LatestWinnersModal() {
  const { connectedForm, drawSaveState, formSubmissions, latestWinners, prizeName, saveLatestWinners, setShowLatestWinnersModal, showLatestWinnersModal } = useRegistrationStats() as R;
  const open = Boolean(showLatestWinnersModal && latestWinners.length > 0);
  const saving = drawSaveState === 'saving';
  const failed = drawSaveState === 'error';
  // Closing while the save is still running would hide its outcome, so wait for it.
  const close = () => { if (!saving) setShowLatestWinnersModal(false); };
  const eyebrow = saving ? 'Menyimpan hasil undian…' : failed ? 'Hasil undian belum tersimpan' : 'Selamat kepada pemenang';
  return (
    <Dialog open={open} onClose={close} size="lg" eyebrow={eyebrow} title={prizeName || 'Doorprize'}
      role={failed ? 'alertdialog' : 'dialog'}
      footer={failed ? <>
        <Button variant="secondary" onClick={close}>Tutup tanpa menyimpan</Button>
        <Button variant="gold" icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => saveLatestWinners(latestWinners)}>Coba simpan lagi</Button>
      </> : <Button variant="gold" onClick={close} loading={saving} disabled={saving}>{saving ? 'Menyimpan…' : 'Tutup'}</Button>}>
      <p className="sr-only" role="status" aria-live="polite">{saving ? 'Menyimpan hasil undian' : drawSaveState === 'saved' ? 'Hasil undian tersimpan' : ''}</p>
      {failed && (
        <Notice tone="danger" title="Pemenang di bawah ini belum tercatat">
          Penyimpanan ke server gagal, jadi undian ini belum sah. Coba simpan lagi; bila tetap gagal, periksa koneksi lalu ulangi undian.
        </Notice>
      )}
      <ul className={`m-0 flex list-none flex-col gap-3 p-0 ${failed ? 'mt-4 opacity-80' : ''}`}>
        {open && latestWinners.map((w: R, idx: number) => {
          const sub = formSubmissions.find((x: R) => x.id === w.submissionId) || formSubmissions.find((x: R) => String(x.name || '').toLowerCase() === String(w.winnerName || '').toLowerCase());
          const data = w.submissionData || sub?.data || {};
          return (
            <li key={w.id || idx} className="rounded-2xl border border-line bg-subtle p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <p className="m-0 inline-flex items-center gap-2 text-[1.05rem] font-extrabold text-gold-ink"><Trophy size={18} aria-hidden="true" /> Pemenang #{w.drawNumber || idx + 1}</p>
                <Chip tone="gold">{w.prizeTitle || w.prizeName || 'Doorprize Utama'}</Chip>
              </div>
              <dl className="m-0 grid gap-2 sm:grid-cols-2">
                {(connectedForm?.fields || []).map((f: R) => (
                  <div key={f.id} className="rounded-xl bg-surface px-3 py-2">
                    <dt className="text-[0.78rem] font-semibold text-muted">{f.label}</dt>
                    <dd className="m-0 break-words font-extrabold text-ink">{String(data[f.label] ?? data[f.id] ?? (String(f.label).toLowerCase().includes('nama') ? w.winnerName : '-') ?? '-')}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
